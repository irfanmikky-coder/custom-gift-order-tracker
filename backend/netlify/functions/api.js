'use strict';

const crypto = require('node:crypto');
const { applicationDefault, cert, getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const STATUSES = ['Design Received', 'Client Approval', 'Printing/Engraving', 'Packaging', 'Quality Check', 'Dispatch', 'Delivered'];
const buckets = new Map();

function firebaseServices() {
  if (!getApps().length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (raw) {
      const serviceAccount = JSON.parse(raw);
      if (serviceAccount.private_key) serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
      initializeApp({ credential: cert(serviceAccount) });
    } else {
      initializeApp({ credential: applicationDefault() });
    }
  }
  return { db: getFirestore(), auth: getAuth() };
}

const cleanText = (value, max) => typeof value === 'string' ? value.trim().replace(/\u0000/g, '').slice(0, max) : '';

function toUiOrder(id, data) {
  return {
    id,
    orderId: data.orderId || id,
    customerName: data.customerName || '',
    phoneNumber: data.phoneNumber || '',
    customerEmail: data.email || data.customerEmail || '',
    product: data.productType || data.product || '',
    status: data.status || 'Design Received',
    deliveryDate: data.estimatedDeliveryDate || data.deliveryDate || '',
    designNotes: data.designNotes || '',
    additionalNotes: data.additionalNotes || '',
    createdAt: data.createdAt || '',
    updatedAt: data.updatedAt || '',
    history: Array.isArray(data.history) ? data.history : []
  };
}

function rateLimited(key, max, windowMs) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  if (buckets.size > 10000) {
    for (const [entryKey, entry] of buckets) if (entry.resetAt <= now) buckets.delete(entryKey);
  }
  return bucket.count > max ? Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) : 0;
}

function createHandler(options = {}) {
  const env = options.env || process.env;
  let services = options.db && options.auth ? { db: options.db, auth: options.auth } : null;

  return async function handler(event) {
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
    };
    const origin = event.headers?.origin || event.headers?.Origin;
    const allowedOrigins = (env.ALLOWED_ORIGINS || '').split(',').map((v) => v.trim()).filter(Boolean);
    if (origin) {
      if (!allowedOrigins.includes(origin)) return response(403, { error: 'Origin not allowed' }, headers);
      headers['Access-Control-Allow-Origin'] = origin;
      headers.Vary = 'Origin';
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, PATCH, OPTIONS';
    }
    if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };

    const ip = event.headers?.['x-nf-client-connection-ip'] || event.headers?.['x-forwarded-for']?.split(',')[0] || 'unknown';
    const rawPath = event.path || new URL(event.rawUrl).pathname;
    const functionPrefix = '/.netlify/functions/api';
    const path = rawPath.startsWith(functionPrefix) ? '/api' + rawPath.slice(functionPrefix.length) : rawPath;
    const method = event.httpMethod || 'GET';

    try {
      if (path === '/api/health' && method === 'GET') return response(200, { status: 'ok' }, headers);

      const rateKey = (prefix, max, windowMs) => rateLimited(prefix + ':' + ip, max, windowMs);
      const limited = (seconds) => seconds ? response(429, { error: 'Too many requests. Please try again later.' }, { ...headers, 'Retry-After': String(seconds) }) : null;
      const rawBody = event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : '';
      if (Buffer.byteLength(rawBody, 'utf8') > 20 * 1024) return response(413, { error: 'Request body is too large.' }, headers);
      let body = {};
      if (rawBody) {
        try { body = JSON.parse(rawBody); }
        catch { return response(400, { error: 'Invalid JSON request body.' }, headers); }
        if (!body || typeof body !== 'object') return response(400, { error: 'Invalid JSON request body.' }, headers);
      }

      if (path === '/api/orders' && method === 'POST') {
        const blocked = limited(rateKey('create', 8, 15 * 60 * 1000));
        if (blocked) return blocked;
        const { db } = services || (services = firebaseServices());
        const customerName = cleanText(body.customerName, 100);
        const phoneNumber = cleanText(body.phoneNumber, 30);
        const email = cleanText(body.customerEmail, 254).toLowerCase();
        const productType = cleanText(body.product, 120);
        const designNotes = cleanText(body.designNotes, 2000);
        const additionalNotes = cleanText(body.additionalNotes, 2000);
        const estimatedDeliveryDate = cleanText(body.deliveryDate, 10);
        if (!customerName || !phoneNumber || !productType || !estimatedDeliveryDate) return response(400, { error: 'Name, phone, product and delivery date are required.' }, headers);
        if (!/^[0-9+()\-\s]{7,30}$/.test(phoneNumber) || (phoneNumber.match(/[0-9]/g) || []).length < 7) return response(400, { error: 'Enter a valid phone number.' }, headers);
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return response(400, { error: 'Enter a valid email address.' }, headers);
        const parsedDate = new Date(estimatedDeliveryDate + 'T00:00:00.000Z');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(estimatedDeliveryDate) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== estimatedDeliveryDate) {
          return response(400, { error: 'Enter a valid delivery date.' }, headers);
        }
        const trackingCode = crypto.randomBytes(32).toString('base64url');
        const trackingCodeHash = crypto.createHash('sha256').update(trackingCode).digest('hex');
        const orderId = 'GFT-' + crypto.randomBytes(5).toString('hex').toUpperCase();
        const now = new Date().toISOString();
        const order = {
          orderId, customerName, phoneNumber, email, productType, status: 'Design Received',
          estimatedDeliveryDate, designNotes, additionalNotes, trackingCodeHash, createdAt: now,
          updatedAt: now, history: [{ status: 'Design Received', timestamp: now }]
        };
        const ref = await db.collection('orders').add(order);
        return response(201, { success: true, data: { id: ref.id, orderId, trackingCode, status: order.status, estimatedDeliveryDate } }, headers);
      }

      if (path === '/api/track' && method === 'POST') {
        const blocked = limited(rateKey('track', 30, 15 * 60 * 1000));
        if (blocked) return blocked;
        const code = cleanText(body.code, 100);
        if (!/^[A-Za-z0-9_-]{40,50}$/.test(code)) return response(404, { error: 'Order not found.' }, headers);
        const { db } = services || (services = firebaseServices());
        const hash = crypto.createHash('sha256').update(code).digest('hex');
        const snapshot = await db.collection('orders').where('trackingCodeHash', '==', hash).limit(1).get();
        if (snapshot.empty) return response(404, { error: 'Order not found.' }, headers);
        const doc = snapshot.docs[0];
        const data = doc.data();
        const history = (Array.isArray(data.history) ? data.history : []).map((entry) => ({
          status: STATUSES.includes(entry.status) ? entry.status : data.status,
          timestamp: entry.timestamp || null
        }));
        return response(200, { success: true, data: {
          orderId: data.orderId || doc.id, product: data.productType || data.product || '',
          status: data.status || 'Design Received',
          estimatedDeliveryDate: data.estimatedDeliveryDate || data.deliveryDate || '',
          createdAt: data.createdAt || '', history
        } }, headers);
      }

      if (path.startsWith('/api/admin/')) {
        const authBlocked = limited(rateKey('admin-auth', 30, 60 * 1000));
        if (authBlocked) return authBlocked;
        const authorization = event.headers?.authorization || event.headers?.Authorization || '';
        const match = authorization.match(/^Bearer\s+(.+)$/i);
        if (!match) return response(401, { error: 'Authentication required.' }, headers);
        const { db, auth } = services || (services = firebaseServices());
        let decoded;
        try { decoded = await auth.verifyIdToken(match[1], true); }
        catch { return response(401, { error: 'Invalid or expired authentication token.' }, headers); }
        const adminUIDs = new Set((env.ADMIN_UIDS || '').split(',').map((v) => v.trim()).filter(Boolean));
        if (!adminUIDs.has(decoded.uid)) return response(403, { error: 'Administrator access required.' }, headers);
        const readBlocked = limited(rateKey('admin', 120, 60 * 1000));
        if (readBlocked) return readBlocked;

        if (path === '/api/admin/session' && method === 'GET') return response(200, { success: true, data: { uid: decoded.uid, role: 'admin' } }, headers);
        if (path === '/api/admin/orders' && method === 'GET') {
          const snapshot = await db.collection('orders').orderBy('createdAt', 'desc').limit(500).get();
          return response(200, { success: true, data: snapshot.docs.map((doc) => toUiOrder(doc.id, doc.data())) }, headers);
        }
        const detail = path.match(/^\/api\/admin\/orders\/([^/]+)$/);
        if (detail && method === 'GET') {
          const id = decodeURIComponent(detail[1]);
          const doc = await db.collection('orders').doc(id).get();
          if (!doc.exists) return response(404, { error: 'Order not found.' }, headers);
          return response(200, { success: true, data: toUiOrder(doc.id, doc.data()) }, headers);
        }
        const update = path.match(/^\/api\/admin\/orders\/([^/]+)\/status$/);
        if (update && method === 'PATCH') {
          const status = cleanText(body.status, 40);
          if (!STATUSES.includes(status)) return response(400, { error: 'Invalid order status.' }, headers);
          const ref = db.collection('orders').doc(decodeURIComponent(update[1]));
          let updated;
          await db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            if (!snapshot.exists) {
              const error = new Error('Order not found.');
              error.status = 404;
              throw error;
            }
            const current = snapshot.data();
            const now = new Date().toISOString();
            const oldStatus = current.status || 'Design Received';
            const history = [...(Array.isArray(current.history) ? current.history : []).slice(-99), {
              status, timestamp: now, message: 'Status changed from ' + oldStatus + ' to ' + status
            }];
            transaction.update(ref, { status, updatedAt: now, history });
            updated = toUiOrder(snapshot.id, { ...current, status, updatedAt: now, history });
          });
          return response(200, { success: true, data: updated }, headers);
        }
        return response(404, { error: 'Not found.' }, headers);
      }

      return response(404, { error: 'Not found.' }, headers);
    } catch (error) {
      console.error('GiftTrack function error:', error.message);
      const status = Number(error.status) || 500;
      return response(status, { error: status === 500 ? 'An unexpected server error occurred.' : error.message }, headers);
    }
  };
}

function response(statusCode, payload, headers) {
  return { statusCode, headers, body: JSON.stringify(payload) };
}

exports.createHandler = createHandler;
exports.handler = createHandler();
