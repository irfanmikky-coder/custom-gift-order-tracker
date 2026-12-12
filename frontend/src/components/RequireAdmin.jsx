import { useEffect, useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function RequireAdmin() {
  const { user, loading, signOut } = useAuth();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let active = true;
    async function verifyAdmin() {
      if (!user) {
        setChecking(false);
        setAllowed(false);
        return;
      }
      setChecking(true);
      try {
        await api.getOrders();
        if (active) setAllowed(true);
      } catch (error) {
        if (active) {
          setAllowed(false);
          await signOut().catch(() => {});
          toast.error(error.message || 'Administrator access denied.');
        }
      } finally {
        if (active) setChecking(false);
      }
    }
    if (!loading) verifyAdmin();
    return () => { active = false; };
  }, [user, loading, signOut]);

  if (loading || checking) return <main className="main-content">Verifying administrator access...</main>;
  return user && allowed ? <Outlet /> : <Navigate to="/admin/login" replace />;
}
