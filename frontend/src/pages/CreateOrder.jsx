import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { Save, Copy } from 'lucide-react';
import toast from 'react-hot-toast';

function CreateOrder() {
  const [formData, setFormData] = useState({
    customerName: '', phoneNumber: '', customerEmail: '', product: '',
    designNotes: '', additionalNotes: '', deliveryDate: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    try {
      const result = await api.createOrder(formData);
      setCreated(result.data);
      toast.success('Order created. Save your private tracking code now.');
    } catch (err) {
      setError(err.message || 'Failed to create order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (created) {
    return (
      <main className="main-content" style={{ maxWidth: 800, margin: '3rem auto' }}>
        <div className="glass-card">
          <h1>Order received!</h1>
          <p>Your order reference is <strong>{created.orderId}</strong>.</p>
          <p>Save this private tracking code. It is shown only once and cannot be recovered if lost.</p>
          <div className="form-group">
            <label className="form-label" htmlFor="created-tracking-code">Your private tracking code</label>
            <textarea id="created-tracking-code" className="form-input" readOnly value={created.trackingCode} rows={3} />
          </div>
          <button className="btn btn-primary" type="button" onClick={() => { navigator.clipboard?.writeText(created.trackingCode); toast.success('Tracking code copied.'); }}><Copy size={18} /> Copy tracking code</button>
          <p style={{ marginTop: '1rem' }}><Link to={'/track/' + created.trackingCode}>Track this order</Link></p>
          <p style={{ color: 'var(--text-secondary)' }}>Anyone with this code can view limited order progress. Keep it private.</p>
          <button className="btn btn-secondary" type="button" onClick={() => { setCreated(null); setFormData({ customerName: '', phoneNumber: '', customerEmail: '', product: '', designNotes: '', additionalNotes: '', deliveryDate: '' }); }}>Place another order</button>
        </div>
      </main>
    );
  }

  return (
    <main className="main-content" style={{ maxWidth: 800, margin: '3rem auto' }}>
      <h1>Place a Custom Gift Order</h1>
      <p>Share your gift details. You can track progress with the private code provided after submission.</p>
      <div className="glass-card">
        {error && <div role="alert" style={{ color: '#ef4444', marginBottom: '1rem' }}>{error}</div>}
        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div className="form-group"><label className="form-label" htmlFor="customerName">Customer Name *</label><input id="customerName" name="customerName" className="form-input" value={formData.customerName} onChange={handleChange} required maxLength={100} /></div>
            <div className="form-group"><label className="form-label" htmlFor="phoneNumber">Phone Number *</label><input id="phoneNumber" name="phoneNumber" className="form-input" value={formData.phoneNumber} onChange={handleChange} required maxLength={30} /></div>
            <div className="form-group"><label className="form-label" htmlFor="customerEmail">Email</label><input id="customerEmail" name="customerEmail" type="email" className="form-input" value={formData.customerEmail} onChange={handleChange} maxLength={254} /></div>
            <div className="form-group"><label className="form-label" htmlFor="product">Product Type *</label><input id="product" name="product" className="form-input" value={formData.product} onChange={handleChange} required maxLength={120} /></div>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}><label className="form-label" htmlFor="deliveryDate">Estimated Delivery Date *</label><input id="deliveryDate" name="deliveryDate" type="date" className="form-input" value={formData.deliveryDate} onChange={handleChange} required /></div>
          </div>
          <div className="form-group"><label className="form-label" htmlFor="designNotes">Personalization Details</label><textarea id="designNotes" name="designNotes" className="form-input" style={{ minHeight: 100, resize: 'vertical' }} value={formData.designNotes} onChange={handleChange} maxLength={2000} /></div>
          <div className="form-group"><label className="form-label" htmlFor="additionalNotes">Additional Notes</label><textarea id="additionalNotes" name="additionalNotes" className="form-input" style={{ minHeight: 100, resize: 'vertical' }} value={formData.additionalNotes} onChange={handleChange} maxLength={2000} /></div>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}><Save size={18} />{isSubmitting ? 'Submitting...' : 'Submit Order'}</button>
        </form>
      </div>
      <p style={{ marginTop: '1rem' }}><Link to="/track">Already have a tracking code?</Link> · <Link to="/admin/login">Administrator login</Link></p>
    </main>
  );
}

export default CreateOrder;
