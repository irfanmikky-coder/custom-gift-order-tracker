import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { Toaster, toast } from 'react-hot-toast';
import { LayoutDashboard, PlusCircle, List, LogOut } from 'lucide-react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from './firebase';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import CreateOrder from './pages/CreateOrder';
import OrdersList from './pages/OrdersList';
import OrderDetails from './pages/OrderDetails';

function Sidebar({ user }) {
  const location = useLocation();

  const navItems = [
    { path: '/', label: 'Dashboard', icon: <LayoutDashboard size={20} /> },
    { path: '/orders/create', label: 'Create Order', icon: <PlusCircle size={20} /> },
    { path: '/orders', label: 'Orders List', icon: <List size={20} /> },
  ];

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('GiftTrack sign-out failed:', error);
      toast.error('Could not sign out. Please try again.');
    }
  };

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
        <span className="sidebar-email" title={user?.email || ''}>{user?.email || 'Administrator'}</span>
        <button type="button" className="nav-link signout-link" onClick={handleSignOut}>
          <LogOut size={20} />
          Sign out
        </button>
      </div>
    </aside>
  );
}

function App() {
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser || null);
    });
    return unsubscribe;
  }, []);

  return (
    <>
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
      {user === undefined ? (
        <main className="auth-loading">Checking secure session…</main>
      ) : user ? (
        <Router>
          <div className="app-container">
            <Sidebar user={user} />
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
                <p>Custom Gift Order Fulfillment &amp; Design Status Tracker - Paper Plane Internship Project</p>
              </footer>
            </main>
          </div>
        </Router>
      ) : (
        <Login />
      )}
    </>
  );
}

export default App;
