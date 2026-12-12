const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { createApp } = require('../server');

const projectId = process.env.GCLOUD_PROJECT || 'demo-gift-order-tracker';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';

if (!process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error('Integration tests must run through Firebase Auth and Firestore emulators.');
}

let firebaseApp;
let auth;
let db;
let server;
let baseUrl;
let adminToken;
let customerToken;

async function signIn(email, password) {
  const response = await fetch(
    'http://' + authHost + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    }
  );
  const payload = await response.json();
  assert.equal(response.status, 200, JSON.stringify(payload));
  return payload.idToken;
}

before(async () => {
  process.env.ADMIN_UIDS = '';
  process.env.ALLOWED_ORIGINS = 'http://localhost:5173';

  firebaseApp = initializeApp({ projectId }, 'gift-tracker-emulator-tests');
  auth = getAuth(firebaseApp);
  db = getFirestore(firebaseApp);

  const adminEmail = 'admin-' + Date.now() + '@example.test';
  const customerEmail = 'customer-' + Date.now() + '@example.test';
  const password = 'Emulator-Test-Password-123!';

  const adminUser = await auth.createUser({ email: adminEmail, password });
  const customerUser = await auth.createUser({ email: customerEmail, password });
  process.env.ADMIN_UIDS = adminUser.uid;

  adminToken = await signIn(adminEmail, password);
  customerToken = await signIn(customerEmail, password);

  server = createServer(createApp({ db, auth }));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  if (firebaseApp) await firebaseApp.delete();
});

async function request(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(baseUrl + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
}

test('Firebase Auth emulator tokens are verified and admin allowlist is enforced', async () => {
  assert.equal((await request('/api/admin/session')).status, 401);
  assert.equal((await request('/api/admin/session', { token: customerToken })).status, 403);
  const accepted = await request('/api/admin/session', { token: adminToken });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.data.role, 'admin');
});

test('customer order is persisted in Firestore and tracking exposes no private details', async () => {
  const created = await request('/api/orders', {
    method: 'POST',
    body: {
      customerName: 'Emulator Customer',
      phoneNumber: '+91 9876543210',
      customerEmail: 'private@example.test',
      product: 'Engraved Gift',
      deliveryDate: '2027-02-15',
      designNotes: 'Private design instructions',
      additionalNotes: 'Private customer note'
    }
  });
  assert.equal(created.status, 201);

  const stored = await db.collection('orders').doc(created.body.data.id).get();
  assert.equal(stored.exists, true);
  assert.ok(stored.data().trackingCodeHash);
  assert.equal(stored.data().trackingCode, undefined);

  const tracked = await request('/api/track', {
    method: 'POST',
    body: { code: created.body.data.trackingCode }
  });
  assert.equal(tracked.status, 200);
  assert.equal(tracked.body.data.orderId, created.body.data.orderId);
  for (const field of ['customerName', 'phoneNumber', 'customerEmail', 'designNotes', 'additionalNotes', 'trackingCodeHash']) {
    assert.equal(Object.hasOwn(tracked.body.data, field), false, field + ' must not be returned');
  }

  const directRead = await fetch(
    'http://' + firestoreHost + '/v1/projects/' + projectId +
    '/databases/(default)/documents/orders/' + created.body.data.id
  );
  assert.equal(directRead.status, 403, 'Firestore rules must deny unauthenticated browser reads');

  const directWrite = await fetch(
    'http://' + firestoreHost + '/v1/projects/' + projectId +
    '/databases/(default)/documents/orders?documentId=unauthorized-browser-write',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { attempt: { stringValue: 'must be denied' } } })
    }
  );
  assert.equal(directWrite.status, 403, 'Firestore rules must deny unauthenticated browser writes');
});

test('administrator can update an order through the backend and persist status history', async () => {
  const created = await request('/api/orders', {
    method: 'POST',
    body: {
      customerName: 'Status Test',
      phoneNumber: '9876543210',
      product: 'Custom Mug',
      deliveryDate: '2027-03-01'
    }
  });
  assert.equal(created.status, 201);

  const updated = await request('/api/admin/orders/' + created.body.data.id + '/status', {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'Packaging' }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.status, 'Packaging');

  const stored = await db.collection('orders').doc(created.body.data.id).get();
  assert.equal(stored.data().status, 'Packaging');
  assert.equal(stored.data().history.at(-1).status, 'Packaging');
});

test('invalid tracking code is indistinguishable from an unknown order', async () => {
  const response = await request('/api/track', {
    method: 'POST',
    body: { code: 'not-a-valid-tracking-code' }
  });
  assert.equal(response.status, 404);
  assert.equal(response.body.error, 'Order not found.');
});
