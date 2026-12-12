import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';

export default function TrackOrder() {
  const { code: routeCode } = useParams();
  const [code, setCode] = useState(routeCode || '');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const lookup = useCallback(async (value) => {
    if (!value.trim()) return;
    setLoading(true);
    setError('');
    setOrder(null);
    try {
      const result = await api.trackOrder(value);
      setOrder(result.data);
    } catch (err) {
      setError(err.message || 'Order not found.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (routeCode) lookup(routeCode);
  }, [routeCode, lookup]);

  function handleSubmit(event) {
    event.preventDefault();
    lookup(code);
  }

  return (
    <main className="main-content" style={{ maxWidth: 760, margin: '3rem auto' }}>
      <h1>Track Your Gift Order</h1>
      <p>Enter the private tracking code you received when you placed your order.</p>
      <div className="glass-card">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="tracking-code">Private tracking code</label>
            <input id="tracking-code" className="form-input" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" required placeholder="Paste your tracking code" />
          </div>
          <button className="btn btn-primary" type="submit" disabled={loading}>{loading ? 'Checking...' : 'Track order'}</button>
        </form>
      </div>
      {error && <p role="alert" style={{ color: '#ef4444', marginTop: '1rem' }}>{error}</p>}
      {order && (
        <section className="glass-card" style={{ marginTop: '1.5rem' }}>
          <h2>{order.orderId}</h2>
          <p><strong>Product:</strong> {order.product}</p>
          <p><strong>Current status:</strong> {order.status}</p>
          <p><strong>Estimated delivery:</strong> {order.estimatedDeliveryDate || 'Not set'}</p>
          <h3 style={{ marginTop: '1.5rem' }}>Status history</h3>
          {order.history.length ? <ol>{order.history.map((entry, index) => (
            <li key={index}>{entry.status}{entry.timestamp ? ' — ' + new Date(entry.timestamp).toLocaleString() : ''}</li>
          ))}</ol> : <p>No status updates yet.</p>}
          <p style={{ marginTop: '1rem', color: 'var(--text-secondary)' }}>For privacy, this page does not display customer contact details or private order notes.</p>
        </section>
      )}
      <p style={{ marginTop: '1.5rem' }}><Link to="/">Place another order</Link></p>
    </main>
  );
}
