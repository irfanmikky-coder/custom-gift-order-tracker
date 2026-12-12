import { BrowserRouter as Router, Routes, Route, Link, useLocation, Navigate, Outlet } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { LayoutDashboard, List, LogOut } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import CreateOrder from './pages/CreateOrder';
import OrdersList from './pages/OrdersList';
import OrderDetails from './pages/OrderDetails';
import AdminLogin from './pages/AdminLogin';
import TrackOrder from './pages/TrackOrder';
import RequireAdmin from './components/RequireAdmin';
import { AuthProvider, useAuth } from './context/AuthContext';

function AdminSidebar() {
  const location = useLocation();
  const { signOut } = useAuth();
  const items = [
    { path: '/admin', label: 'Dashboard', icon: <LayoutDashboard size={20} /> },
    { path: '/admin/orders', label: 'Orders', icon: <List size={20} /> }
  ];
  return (
    <aside className="sidebar">
      <h2 style={{ background: 'var(--accent-gradient)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontSize: '1.75rem', marginBottom: '2rem' }}>GiftTrack Admin</h2>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {items.map((item) => <Link key={item.path} to={item.path} className={'nav-link ' + (location.pathname === item.path || (item.path !== '/admin' && location.pathname.startsWith(item.path)) ? 'active' : '')}>{item.icon}{item.label}</Link>)}
      </nav>
      <button className="nav-link" style={{ marginTop: 'auto', background: 'transparent', border: 0, cursor: 'pointer', textAlign: 'left' }} onClick={() => signOut()}><LogOut size={20} /> Sign out</button>
    </aside>
  );
}

function AdminLayout() {
  return <div className="app-container"><AdminSidebar /><main className="main-content" style={{ display: 'flex', flexDirection: 'column' }}><div className="animate-fade-in" style={{ flex: 1 }}><Outlet /></div><footer className="no-print" style={{ marginTop: '4rem', paddingTop: '2rem', borderTop: '1px solid var(--border-color)', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Custom Gift Order Tracker — Administrator</footer></main></div>;
}

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/" element={<CreateOrder />} />
          <Route path="/track" element={<TrackOrder />} />
          <Route path="/track/:code" element={<TrackOrder />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="orders" element={<OrdersList />} />
              <Route path="orders/:id" element={<OrderDetails />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster position="bottom-right" toastOptions={{ style: { background: 'var(--bg-glass)', backdropFilter: 'blur(10px)', color: 'var(--text-primary)', border: '1px solid rgba(255,255,255,0.1)' } }} />
      </Router>
    </AuthProvider>
  );
}
