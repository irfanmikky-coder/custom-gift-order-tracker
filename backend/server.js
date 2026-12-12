require('dotenv').config();

const express = require('express');
const crypto = require('node:crypto');
const { applicationDefault, cert, getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const PORT = Number(process.env.PORT || 5000);
const STATUSES = ['Design Received', 'Client Approval', 'Printing/Engraving', 'Packaging', 'Quality Check', 'Dispatch', 'Delivered'];

function initializeFirebaseAdmin() {
  if (getApps().length) return;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (raw) {
    const serviceAccount = JSON.parse(raw);
    if (serviceAccount.private_key) serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    initializeApp({ credential: cert(serviceAccount) });
    return;
  }
  initializeApp({ credential: applicationDefault() });
}

function createApp(options = {}) {
  if (!options.db || !options.auth) initializeFirebaseAdmin();
  const app = express();
  const db = options.db || getFirestore();
  const auth = options.auth || getAuth();

  app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map((v) => v.trim()).filter(Boolean);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cache-Control', 'no-store');
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  } else if (origin) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '20kb', strict: true }));

function rateLimit({ windowMs, max, keyPrefix }) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = keyPrefix + ':' + (req.ip || req.socket.remoteAddress || 'unknown');
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - bucket.count)));
    if (bucket.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    if (buckets.size > 10000) {
      for (const [entryKey, entry] of buckets) if (entry.resetAt <= now) buckets.delete(entryKey);
    }
    next();
  };
}

const publicWriteLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 8, keyPrefix: 'create' });
const trackingLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'track' });
const adminAuthLimit = rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: 'admin-auth' });
const adminReadLimit = rateLimit({ windowMs: 60 * 1000, max: 120, keyPrefix: 'admin' });
const ADMIN_UIDS = new Set((process.env.ADMIN_UIDS || '').split(',').map((v) => v.trim()).filter(Boolean));

async function requireAdmin(req, res, next) {
  const match = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ error: 'Authentication required.' });
  try {
    const decoded = await auth.verifyIdToken(match[1], true);
    if (!ADMIN_UIDS.has(decoded.uid)) return res.status(403).json({ error: 'Administrator access required.' });
    req.admin = { uid: decoded.uid };
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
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

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/api/orders', publicWriteLimit, async (req, res, next) => {
  try {
    const body = req.body || {};
    const customerName = cleanText(body.customerName, 100);
    const phoneNumber = cleanText(body.phoneNumber, 30);
    const email = cleanText(body.customerEmail, 254).toLowerCase();
    const productType = cleanText(body.product, 120);
    const designNotes = cleanText(body.designNotes, 2000);
    const additionalNotes = cleanText(body.additionalNotes, 2000);
    const estimatedDeliveryDate = cleanText(body.deliveryDate, 10);

    if (!customerName || !phoneNumber || !productType || !estimatedDeliveryDate) {
      return res.status(400).json({ error: 'Name, phone, product and delivery date are required.' });
    }
    if (!/^[0-9+()\-\s]{7,30}$/.test(phoneNumber) || (phoneNumber.match(/[0-9]/g) || []).length < 7) return res.status(400).json({ error: 'Enter a valid phone number.' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    const parsedDeliveryDate = new Date(estimatedDeliveryDate + 'T00:00:00.000Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(estimatedDeliveryDate) ||
        Number.isNaN(parsedDeliveryDate.getTime()) ||
        parsedDeliveryDate.toISOString().slice(0, 10) !== estimatedDeliveryDate) {
      return res.status(400).json({ error: 'Enter a valid delivery date.' });
    }

    const trackingCode = crypto.randomBytes(32).toString('base64url');
    const trackingCodeHash = crypto.createHash('sha256').update(trackingCode).digest('hex');
    const orderId = 'GFT-' + crypto.randomBytes(5).toString('hex').toUpperCase();
    const now = new Date().toISOString();
    const newOrder = {
      orderId, customerName, phoneNumber, email, productType,
      status: 'Design Received', estimatedDeliveryDate, designNotes, additionalNotes,
      trackingCodeHash, createdAt: now, updatedAt: now,
      history: [{ status: 'Design Received', timestamp: now }]
    };
    const ref = await db.collection('orders').add(newOrder);
    return res.status(201).json({ success: true, data: { id: ref.id, orderId, trackingCode, status: newOrder.status, estimatedDeliveryDate } });
  } catch (error) {
    next(error);
  }
});

app.post('/api/track', trackingLimit, async (req, res, next) => {
  try {
    const code = cleanText(req.body?.code, 100);
    if (!/^[A-Za-z0-9_-]{40,50}$/.test(code)) return res.status(404).json({ error: 'Order not found.' });
    const hash = crypto.createHash('sha256').update(code).digest('hex');
    const snapshot = await db.collection('orders').where('trackingCodeHash', '==', hash).limit(1).get();
    if (snapshot.empty) return res.status(404).json({ error: 'Order not found.' });
    const doc = snapshot.docs[0];
    const data = doc.data();
    const history = (Array.isArray(data.history) ? data.history : []).map((entry) => ({
      status: STATUSES.includes(entry.status) ? entry.status : data.status,
      timestamp: entry.timestamp || null
    }));
    return res.json({ success: true, data: {
      orderId: data.orderId || doc.id,
      product: data.productType || data.product || '',
      status: data.status || 'Design Received',
      estimatedDeliveryDate: data.estimatedDeliveryDate || data.deliveryDate || '',
      createdAt: data.createdAt || '',
      history
    } });
  } catch (error) {
    next(error);
  }
});

app.get('/api/admin/session', adminAuthLimit, requireAdmin, adminReadLimit, (req, res) => {
  res.json({ success: true, data: { uid: req.admin.uid, role: 'admin' } });
});

app.get('/api/admin/orders', adminAuthLimit, requireAdmin, adminReadLimit, async (_req, res, next) => {
  try {
    const snapshot = await db.collection('orders').orderBy('createdAt', 'desc').limit(500).get();
    res.json({ success: true, data: snapshot.docs.map((doc) => toUiOrder(doc.id, doc.data())) });
  } catch (error) { next(error); }
});

app.get('/api/admin/orders/:id', adminAuthLimit, requireAdmin, adminReadLimit, async (req, res, next) => {
  try {
    const doc = await db.collection('orders').doc(req.params.id).get();
    if (!doc.exists) return res.status(404).json({ error: 'Order not found.' });
    res.json({ success: true, data: toUiOrder(doc.id, doc.data()) });
  } catch (error) { next(error); }
});

app.patch('/api/admin/orders/:id/status', adminAuthLimit, requireAdmin, adminReadLimit, async (req, res, next) => {
  try {
    const status = cleanText(req.body?.status, 40);
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid order status.' });
    const ref = db.collection('orders').doc(req.params.id);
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
      const previousHistory = Array.isArray(current.history) ? current.history : [];
      const history = [...previousHistory.slice(-99), {
        status, timestamp: now, message: 'Status changed from ' + oldStatus + ' to ' + status
      }];
      transaction.update(ref, { status, updatedAt: now, history });
      updated = toUiOrder(snapshot.id, { ...current, status, updatedAt: now, history });
    });
    res.json({ success: true, data: updated });
  } catch (error) { next(error); }
});

app.use((error, _req, res, _next) => {
  console.error('API error:', error.message);
  const status = Number(error.status) || 500;
  res.status(status).json({ error: status === 500 ? 'An unexpected server error occurred.' : error.message });
});

  return app;
}

if (require.main === module) {
  const app = createApp();
  app.listen(PORT, () => console.log('Gift order API listening on port ' + PORT));
}

module.exports = { createApp };
