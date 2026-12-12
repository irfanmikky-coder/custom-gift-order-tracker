import { auth } from '../firebase';

const API_BASE = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api')).replace(/\/$/, '');

async function request(path, options = {}, authenticated = false) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (authenticated) {
    const user = auth.currentUser;
    if (!user) throw new Error('Please sign in as an administrator.');
    headers.Authorization = 'Bearer ' + await user.getIdToken();
  }
  const response = await fetch(API_BASE + path, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'The request could not be completed.');
  return payload;
}

export const api = {
  createOrder: (data) => request('/orders', { method: 'POST', body: JSON.stringify(data) }),
  trackOrder: (code) => request('/track', { method: 'POST', body: JSON.stringify({ code: code.trim() }) }),
  verifyAdmin: () => request('/admin/session', {}, true),
  getOrders: () => request('/admin/orders', {}, true),
  getOrderById: (id) => request('/admin/orders/' + encodeURIComponent(id), {}, true),
  updateOrderStatus: (id, status) => request('/admin/orders/' + encodeURIComponent(id) + '/status', {
    method: 'PATCH',
    body: JSON.stringify({ status })
  }, true)
};
