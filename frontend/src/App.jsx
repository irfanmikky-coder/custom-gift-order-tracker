import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { LayoutDashboard, PlusCircle, List, LogOut, Package } from 'lucide-react';
import { auth } from './firebase';
import Dashboard from './pages/Dashboard';
import CreateOrder from './pages/CreateOrder';
import OrdersList from './pages/OrdersList';
import OrderDetails from './pages/OrderDetails';

const AUTHORIZED_EMAIL = 'irfanmikky@gmail.com';

function Sidebar({ user, onSignOut }) {
  const location = useLocation();

  const navItems = [
    { path: '/', label: 'Dashboard', icon: <LayoutDashboard size={20} /> },
    { path: '/orders/create', label: 'Create Order', icon: <PlusCircle size={20} /> },
    { path: '/orders', label: 'Orders List', icon: <List size={20} /> },
  ];

  return (
    <aside className="sidebar">
      <div>
        <h2 style={{ background: 'var(--accent-gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontSize: '1.75rem', marginBottom: '2rem' }}>
          GiftTrack
        </h2>
      </div>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {navItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={`nav-link ${location.pathname === item.path || (item.path !== '/' && location.pathname.startsWith(item.path)) ? 'active' : ''}`}
          >
            {item.icon}
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="sidebar-account">
        <span className="sidebar-account-label">Signed in as</span>
        <span className="sidebar-account-email" title={user.email}>{user.email}</span>
        <button type="button" className="nav-link sidebar-sign-out" onClick={onSignOut}>
          <LogOut size={20} />
          Sign out
        </button>
      </div>
    </aside>
  );
}

function SignIn({ error, onSignIn, signingIn }) {
  return (
    <main className="auth-screen">
      <section className="glass-card auth-card">
        <div className="auth-brand-icon"><Package size={28} /></div>
        <p className="auth-eyebrow">Private order workspace</p>
        <h1>Welcome to GiftTrack</h1>
        <p className="auth-description">Sign in with {AUTHORIZED_EMAIL} to view and manage customer orders.</p>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button type="button" className="btn btn-primary auth-sign-in" onClick={onSignIn} disabled={signingIn}>
          {signingIn ? 'Opening Google sign in…' : 'Continue with Google'}
        </button>
      </section>
    </main>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => onAuthStateChanged(auth, async (currentUser) => {
    if (!currentUser) {
      setUser(null);
      setAuthReady(true);
      return;
    }

    if (currentUser.email?.toLowerCase() !== AUTHORIZED_EMAIL || !currentUser.emailVerified) {
      setUser(null);
      setAuthError(`This Google account is not authorized. Sign in as ${AUTHORIZED_EMAIL}.`);
      await signOut(auth);
      setAuthReady(true);
      return;
    }

    setAuthError('');
    setUser(currentUser);
    setAuthReady(true);
  }), []);

  const handleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (error) {
      if (error.code === 'auth/unauthorized-domain') {
        setAuthError('This website is not authorized for Firebase sign in. Contact the GiftTrack administrator.');
      } else if (error.code !== 'auth/popup-closed-by-user') {
        setAuthError('Google sign in failed. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  if (!authReady) {
    return <main className="auth-screen"><p className="auth-loading">Checking secure session…</p></main>;
  }

  if (!user) {
    return <SignIn error={authError} onSignIn={handleSignIn} signingIn={signingIn} />;
  }

  return (
    <Router>
      <div className="app-container">
        <Sidebar user={user} onSignOut={() => signOut(auth)} />
        <main className="main-content" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="animate-fade-in" style={{ flex: 1 }}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/orders/create" element={<CreateOrder />} />
              <Route path="/orders/:id" element={<OrderDetails />} />
              <Route path="/orders" element={<OrdersList />} />
            </Routes>
          </div>
          <footer className="no-print" style={{ marginTop: '4rem', paddingTop: '2rem', borderTop: '1px solid var(--border-color)', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            <p>Custom Gift Order Fulfillment & Design Status Tracker - Paper Plane Internship Project</p>
          </footer>
        </main>
      </div>
      <Toaster 
        position="bottom-right" 
        toastOptions={{ 
          style: { 
            background: 'var(--bg-glass)', 
            backdropFilter: 'blur(10px)',
            color: 'var(--text-primary)', 
            border: '1px solid rgba(255,255,255,0.1)' 
          } 
        }} 
      />
    </Router>
  );
}

export default App;

