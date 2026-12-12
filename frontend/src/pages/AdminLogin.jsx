import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

export default function AdminLogin() {
  const { loading, signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await signIn(email.trim(), password);
      await api.getOrders(); // Backend verifies the UID allowlist.
      toast.success('Administrator signed in.');
      navigate('/admin', { replace: true });
    } catch (error) {
      await signOut().catch(() => {});
      toast.error(error.message || 'Administrator sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="main-content" style={{ maxWidth: 520, margin: '4rem auto' }}>
      <h1>Administrator Login</h1>
      <p>Sign in to manage customer orders.</p>
      <div className="glass-card">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="admin-email">Email</label>
            <input id="admin-email" className="form-input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="admin-password">Password</label>
            <input id="admin-password" className="form-input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy || loading}>{busy ? 'Signing in...' : 'Sign in'}</button>
        </form>
      </div>
      <p style={{ marginTop: '1rem' }}><Link to="/">Customer order form</Link></p>
    </main>
  );
}
