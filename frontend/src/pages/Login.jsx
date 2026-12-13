import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import toast from 'react-hot-toast';
import { LockKeyhole, Gift } from 'lucide-react';
import { auth } from '../firebase';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      console.error('GiftTrack sign-in failed:', error);
      const message = error?.code === 'auth/too-many-requests'
        ? 'Too many attempts. Please wait and try again.'
        : error?.code === 'auth/network-request-failed'
          ? 'Network error. Check your internet connection.'
          : 'Sign-in failed. Check your email and password, then try again.';
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <span className="login-brand-icon"><Gift size={24} /></span>
          <span>GiftTrack</span>
        </div>
        <div className="login-heading-icon"><LockKeyhole size={22} /></div>
        <h1>Admin sign in</h1>
        <p className="login-description">Sign in with the administrator account created for this GiftTrack project.</p>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="gifttrack-email">Email address</label>
            <input
              id="gifttrack-email"
              className="form-input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="admin@example.com"
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="gifttrack-password">Password</label>
            <input
              id="gifttrack-password"
              className="form-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
            />
          </div>
          <button className="btn btn-primary login-submit" type="submit" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in securely'}
          </button>
        </form>
        <p className="login-footnote">Access is restricted to administrator accounts approved in Firebase.</p>
      </section>
    </main>
  );
}

export default Login;
