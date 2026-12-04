import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const FullPageSpinner: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3" role="status">
    <div className="w-10 h-10 border-4 border-forest/20 border-t-forest rounded-full animate-spin" />
    <span className="text-xs text-mutedGray">{label}</span>
  </div>
);

/**
 * Route guard: signed-in users pass straight through (no repeated OTP while the Supabase
 * session is valid). Everyone else is sent to /signin with the exact URL they asked for,
 * so after OTP verification they land back on it — also after refresh or direct links.
 * This is a UX guard; protected data is enforced by database policies, not by this component.
 */
export const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner label="Checking your session…" />;
  if (!isAuthenticated) {
    const redirect = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/signin?redirect=${encodeURIComponent(redirect)}`} replace />;
  }
  return <>{children}</>;
};

export default RequireAuth;
