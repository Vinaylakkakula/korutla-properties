import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { FullPageSpinner } from './RequireAuth';

/**
 * Admin route guard. `isAdmin` comes from the database profile (role = 'admin').
 * Even if someone bypassed this component in the browser, every admin query is
 * rejected by Row Level Security unless public.is_admin() is true for their JWT.
 */
export const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner label="Verifying administrator access…" />;
  if (!isAuthenticated) {
    return <Navigate to="/admin/login" state={{ from: location.pathname + location.search }} replace />;
  }
  if (!isAdmin) {
    return <Navigate to="/admin/login" state={{ from: location.pathname + location.search, denied: true }} replace />;
  }
  return <>{children}</>;
};

export default RequireAdmin;
