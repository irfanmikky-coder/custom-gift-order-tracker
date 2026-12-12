const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHandler } = require('../netlify/functions/api');

class MemoryFirestore {
  constructor() { this.orders = new Map(); this.nextId = 1; }
  collection(name) {
    assert.equal(name, 'orders');
    const db = this;
    return {
      async add(data) {
        const id = String(db.nextId++);
        db.orders.set(id, structuredClone(data));
        return { id };
      },
      where(field, operator, value) {
        assert.equal(operator, '==');
        let max = Infinity;
        return {
          limit(count) { max = count; return this; },
          async get() {
            const docs = [...db.orders.entries()].filter(([, data]) => data[field] === value).slice(0, max)
              .map(([id, data]) => ({ id, data: () => structuredClone(data) }));
            return { empty: docs.length === 0, docs };
          }
        };
      },
      orderBy(field, direction) {
        let max = Infinity;
        return {
          limit(count) { max = count; return this; },
          async get() {
            const docs = [...db.orders.entries()].sort((a, b) => String(a[1][field]).localeCompare(String(b[1][field])) * (direction === 'desc' ? -1 : 1)).slice(0, max)
              .map(([id, data]) => ({ id, data: () => structuredClone(data) }));
            return { docs };
          }
        };
      },
      doc(id) {
        return {
          id,
          async get() {
            const data = db.orders.get(id);
            return { id, exists: Boolean(data), data: () => data ? structuredClone(data) : undefined };
          }
        };
      }
    };
  }
  async runTransaction(callback) {
    const tx = {
      get: async (ref) => {
        const data = this.orders.get(ref.id);
        return { id: ref.id, exists: Boolean(data), data: () => data ? structuredClone(data) : undefined };
      },
      update: (ref, changes) => this.orders.set(ref.id, { ...this.orders.get(ref.id), ...structuredClone(changes) })
    };
    return callback(tx);
  }
}

function event(path, { method = 'GET', body, rawBody, token, origin = 'https://gifttrack.example.netlify.app' } = {}) {
  return {
    path: '/.netlify/functions/api' + path,
    httpMethod: method,
    headers: {
      origin,
      ...(token ? { authorization: 'Bearer ' + token } : {})
    },
    body: rawBody !== undefined ? rawBody : (body === undefined ? null : JSON.stringify(body)),
    isBase64Encoded: false
  };
}

test('Netlify function health endpoint is public', async () => {
  const handler = createHandler({ env: { ALLOWED_ORIGINS: 'https://gifttrack.example.netlify.app' } });
  const result = await handler(event('/health'));
  assert.equal(result.statusCode, 200);
  assert.equal(JSON.parse(result.body).status, 'ok');
});

test('Netlify function rejects unapproved browser origins', async () => {
  const handler = createHandler({ env: { ALLOWED_ORIGINS: 'https://gifttrack.example.netlify.app' } });
  const result = await handler(event('/health', { origin: 'https://attacker.example' }));
  assert.equal(result.statusCode, 403);
});

test('Netlify function validates order input before database access', async () => {
  const handler = createHandler({
    db: new MemoryFirestore(),
    auth: {},
    env: { ALLOWED_ORIGINS: 'https://gifttrack.example.netlify.app' }
  });
  const result = await handler(event('/orders', { method: 'POST', body: { customerName: 'Only a name' } }));
  assert.equal(result.statusCode, 400);
});

test('Netlify function creates a private tracking code and returns only public progress', async () => {
  const db = new MemoryFirestore();
  const handler = createHandler({
    db,
    auth: {},
    env: { ALLOWED_ORIGINS: 'https://gifttrack.example.netlify.app' }
  });
  const created = await handler(event('/orders', {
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
  }));
  assert.equal(created.statusCode, 201);
  const createPayload = JSON.parse(created.body);
  const code = createPayload.data.trackingCode;
  assert.match(code, /^[A-Za-z0-9_-]{40,50}$/);
  const stored = db.orders.get(createPayload.data.id);
  assert.ok(stored.trackingCodeHash);
  assert.equal(stored.trackingCode, undefined);

  const tracked = await handler(event('/track', { method: 'POST', body: { code } }));
  assert.equal(tracked.statusCode, 200);
  const publicData = JSON.parse(tracked.body).data;
  for (const field of ['customerName', 'phoneNumber', 'customerEmail', 'designNotes', 'additionalNotes', 'trackingCodeHash']) {
    assert.equal(Object.hasOwn(publicData, field), false);
  }
});

test('Netlify function protects administrator routes and checks the UID allowlist', async () => {
  const db = new MemoryFirestore();
  const auth = {
    async verifyIdToken(token, checkRevoked) {
      assert.equal(checkRevoked, true);
      if (token === 'admin-token') return { uid: 'admin-uid' };
      if (token === 'user-token') return { uid: 'ordinary-uid' };
      throw new Error('bad token');
    }
  };
  const handler = createHandler({
    db, auth,
    env: { ADMIN_UIDS: 'admin-uid', ALLOWED_ORIGINS: 'https://gifttrack.example.netlify.app' }
  });
  assert.equal((await handler(event('/admin/session'))).statusCode, 401);
  assert.equal((await handler(event('/admin/session', { token: 'user-token' }))).statusCode, 403);
  const ok = await handler(event('/admin/session', { token: 'admin-token' }));
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(JSON.parse(ok.body).data, { uid: 'admin-uid', role: 'admin' });
});

test('Netlify function rejects malformed and oversized JSON bodies', async () => {
  const handler = createHandler({
    db: new MemoryFirestore(),
    auth: {},
    env: { ALLOWED_ORIGINS: 'https://gifttrack.example.netlify.app' }
  });
  const malformed = await handler(event('/orders', { method: 'POST', rawBody: '{' }));
  assert.equal(malformed.statusCode, 400);
  const oversized = await handler(event('/orders', { method: 'POST', rawBody: 'x'.repeat(20 * 1024 + 1) }));
  assert.equal(oversized.statusCode, 413);
});
