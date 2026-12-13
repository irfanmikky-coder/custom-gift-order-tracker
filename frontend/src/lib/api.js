import { db } from '../firebase';
import {
  collection,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  doc,
  deleteDoc
} from 'firebase/firestore';

const ordersCollection = collection(db, 'orders');

const mapToUI = (docId, data) => ({
  id: docId,
  orderId: data.orderId || docId,
  customerName: data.customerName || '',
  phoneNumber: data.phoneNumber || '',
  customerEmail: data.email || data.customerEmail || '',
  product: data.productType || data.product || '',
  status: data.status || 'Design Received',
  deliveryDate: normalizeDate(data.estimatedDeliveryDate || data.deliveryDate),
  designNotes: data.designNotes || '',
  additionalNotes: data.additionalNotes || '',
  createdAt: normalizeDate(data.createdAt),
  updatedAt: normalizeDate(data.updatedAt),
  history: Array.isArray(data.history) ? data.history : []
});

const normalizeDate = (value) => {\n  if (!value) return '';\n  if (typeof value?.toDate === 'function') return value.toDate().toISOString();\n  const date = new Date(value);\n  return Number.isFinite(date.getTime()) ? date.toISOString() : '';\n};\n\nconst toTimestamp = (value) => {
  if (!value) return 0;
  if (typeof value?.toDate === 'function') return value.toDate().getTime();
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const firebaseError = (action, err) => {
  console.error(`Firebase error while ${action}:`, err);
  const code = err?.code ? ` (${err.code})` : '';
  const message = err?.message || 'Unknown Firebase error';
  return new Error(`${action}: ${message}${code}`, { cause: err });
};

export const api = {
  async getOrders() {
    try {
      // Sort in the client so older documents without createdAt are not silently omitted.
      const snapshot = await getDocs(ordersCollection);
      const data = snapshot.docs
        .map((item) => mapToUI(item.id, item.data()))
        .sort((a, b) => toTimestamp(b.createdAt) - toTimestamp(a.createdAt));
      return { success: true, data };
    } catch (err) {
      throw firebaseError('Failed to fetch orders from Firestore', err);
    }
  },

  async getOrderById(id) {
    try {
      const docRef = doc(db, 'orders', id);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) throw new Error('Order not found');
      return { success: true, data: mapToUI(docSnap.id, docSnap.data()) };
    } catch (err) {
      throw firebaseError('Failed to fetch order', err);
    }
  },

  async createOrder(orderData) {
    try {
      const now = new Date().toISOString();
      const newOrder = {
        orderId: `ORD-${Date.now().toString(36).toUpperCase()}`,
        customerName: orderData.customerName.trim(),
        phoneNumber: orderData.phoneNumber.trim(),
        email: (orderData.customerEmail || '').trim(),
        productType: orderData.product.trim(),
        status: 'Design Received',
        estimatedDeliveryDate: orderData.deliveryDate,
        designNotes: (orderData.designNotes || '').trim(),
        additionalNotes: (orderData.additionalNotes || '').trim(),
        createdAt: now,
        updatedAt: now,
        history: [{ status: 'Design Received', timestamp: now, message: 'Order created' }]
      };

      const docRef = await addDoc(ordersCollection, newOrder);
      return { success: true, data: mapToUI(docRef.id, newOrder) };
    } catch (err) {
      throw firebaseError('Failed to create order', err);
    }
  },

  async updateOrderStatus(id, status) {
    try {
      const docRef = doc(db, 'orders', id);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) throw new Error('Order not found');

      const currentData = docSnap.data();
      const oldStatus = currentData.status || 'Unknown';
      const now = new Date().toISOString();
      const history = Array.isArray(currentData.history) ? currentData.history : [];
      const updates = {
        status,
        history: [
          ...history,
          { status, timestamp: now, message: `Status changed from ${oldStatus} to ${status}` }
        ],
        updatedAt: now
      };

      await updateDoc(docRef, updates);
      return {
        success: true,
        data: mapToUI(docSnap.id, { ...currentData, ...updates })
      };
    } catch (err) {
      throw firebaseError('Failed to update order status', err);
    }
  },

  async deleteOrder(id) {
    try {
      await deleteDoc(doc(db, 'orders', id));
      return { success: true };
    } catch (err) {
      throw firebaseError('Failed to delete order', err);
    }
  }
};
