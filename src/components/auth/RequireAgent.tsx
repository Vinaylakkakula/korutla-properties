import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { FullPageSpinner } from './RequireAuth';

/**
 * Agent route guard (UX only). The database enforces what an agent can read or
 * change: RLS only returns rows assigned to the agent linked to this login.
 */
export const RequireAgent: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner label="Checking your agent account…" />;
  if (!isAuthenticated) {
    return <Navigate to={`/signin?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  if (user?.role !== 'agent') {
    return (
      <div className="min-h-screen grid place-items-center bg-ivory-100 px-4">
        <div className="max-w-md bg-white border border-neutral-200 rounded-2xl p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-charcoal mb-2">This area is for agent accounts</h1>
          <p className="text-sm text-charcoal/70 mb-6">
            Your account ({user?.email || user?.phone}) is not an approved agent account yet. Apply below, or ask the administrator to add you under Agents with the email you sign in with.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Link to="/agent/register" className="inline-block px-5 py-2.5 rounded-xl bg-forest text-white text-sm font-semibold">Create / check agent application</Link>
            <Link to="/" className="inline-block px-5 py-2.5 rounded-xl border border-neutral-200 text-sm">Back to website</Link>
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
};

export default RequireAgent;
