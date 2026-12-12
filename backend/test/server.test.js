const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { createApp } = require('../server');

class MemoryFirestore {
  constructor() {
    this.orders = new Map();
    this.nextId = 1;
  }

  collection(name) {
    assert.equal(name, 'orders');
    const database = this;
    return {
      async add(data) {
        const id = String(database.nextId++);
        database.orders.set(id, structuredClone(data));
        return { id };
      },
      where(field, operator, value) {
        assert.equal(operator, '==');
        let limit = Infinity;
        return {
          limit(count) { limit = count; return this; },
          async get() {
            const docs = [...database.orders.entries()]
              .filter(([, data]) => data[field] === value)
              .slice(0, limit)
              .map(([id, data]) => ({ id, data: () => structuredClone(data) }));
            return { empty: docs.length === 0, docs };
          }
        };
      },
      orderBy(field, direction) {
        let limit = Infinity;
        return {
          limit(count) { limit = count; return this; },
          async get() {
            const docs = [...database.orders.entries()]
              .sort((a, b) => String(a[1][field]).localeCompare(String(b[1][field])) * (direction === 'desc' ? -1 : 1))
              .slice(0, limit)
              .map(([id, data]) => ({ id, data: () => structuredClone(data) }));
            return { docs };
          }
        };
      },
      doc(id) {
        return {
          id,
          async get() {
            const data = database.orders.get(id);
            return { id, exists: Boolean(data), data: () => data ? structuredClone(data) : undefined };
          }
        };
      }
    };
  }

  async runTransaction(callback) {
    const transaction = {
      get: async (ref) => {
        const data = this.orders.get(ref.id);
        return { id: ref.id, exists: Boolean(data), data: () => data ? structuredClone(data) : undefined };
      },
      update: (ref, changes) => {
        const current = this.orders.get(ref.id);
        this.orders.set(ref.id, { ...current, ...structuredClone(changes) });
      }
    };
    return callback(transaction);
  }
}

let server;
let baseUrl;
let database;

before(async () => {
  process.env.ADMIN_UIDS = 'admin-1';
  process.env.ALLOWED_ORIGINS = 'http://localhost:5173';
  database = new MemoryFirestore();
  const auth = {
    async verifyIdToken(token, checkRevoked) {
      assert.equal(checkRevoked, true);
      if (token === 'admin-token') return { uid: 'admin-1' };
      if (token === 'user-token') return { uid: 'ordinary-user' };
      throw new Error('Invalid token');
    }
  };
  server = createServer(createApp({ db: database, auth }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = 'http://127.0.0.1:' + server.address().port;
});

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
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

test('health endpoint responds without Firebase credentials', async () => {
  const response = await request('/api/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'ok');
});

test('admin endpoints reject missing and non-admin authentication', async () => {
  assert.equal((await request('/api/admin/session')).status, 401);
  assert.equal((await request('/api/admin/session', { token: 'user-token' })).status, 403);
});

test('allowlisted administrator can verify their session', async () => {
  const response = await request('/api/admin/session', { token: 'admin-token' });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data, { uid: 'admin-1', role: 'admin' });
});

test('customer order creation validates required fields', async () => {
  const response = await request('/api/orders', { method: 'POST', body: { customerName: 'A' } });
  assert.equal(response.status, 400);
});

test('customer can create an order and track it without exposing personal data', async () => {
  const created = await request('/api/orders', {
    method: 'POST',
    body: {
      customerName: 'Private Customer',
      phoneNumber: '+91 9876543210',
      customerEmail: 'customer@example.com',
      product: 'Custom Photo Frame',
      deliveryDate: '2027-01-20',
      designNotes: 'Private design notes',
      additionalNotes: 'Private additional notes'
    }
  });
  assert.equal(created.status, 201);
  assert.match(created.body.data.trackingCode, /^[A-Za-z0-9_-]{40,50}$/);

  const stored = database.orders.get(created.body.data.id);
  assert.ok(stored.trackingCodeHash);
  assert.equal(stored.trackingCode, undefined);
  assert.notEqual(stored.trackingCodeHash, created.body.data.trackingCode);

  const tracked = await request('/api/track', {
    method: 'POST',
    body: { code: created.body.data.trackingCode }
  });
  assert.equal(tracked.status, 200);
  assert.equal(tracked.body.data.orderId, created.body.data.orderId);
  for (const privateField of ['customerName', 'phoneNumber', 'customerEmail', 'designNotes', 'additionalNotes', 'trackingCodeHash']) {
    assert.equal(Object.hasOwn(tracked.body.data, privateField), false, privateField + ' must not be exposed');
  }
});

test('invalid tracking codes return the same not-found response', async () => {
  const response = await request('/api/track', { method: 'POST', body: { code: 'not-a-valid-code' } });
  assert.equal(response.status, 404);
  assert.equal(response.body.error, 'Order not found.');
});

test('administrator can update status and status history transactionally', async () => {
  const order = [...database.orders.entries()][0];
  const response = await request('/api/admin/orders/' + order[0] + '/status', {
    method: 'PATCH',
    token: 'admin-token',
    body: { status: 'Packaging' }
  });
  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, 'Packaging');
  assert.equal(response.body.data.history.at(-1).status, 'Packaging');
});

test('administrator cannot set an unsupported status', async () => {
  const order = [...database.orders.keys()][0];
  const response = await request('/api/admin/orders/' + order + '/status', {
    method: 'PATCH',
    token: 'admin-token',
    body: { status: 'Hacked' }
  });
  assert.equal(response.status, 400);
});
