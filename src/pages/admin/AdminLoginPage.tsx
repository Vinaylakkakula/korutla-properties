import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Home, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { safeRedirect } from '../../lib/validation';
import OtpSignIn from '../../components/auth/OtpSignIn';
import { FullPageSpinner } from '../../components/auth/RequireAuth';

/**
 * Administrator sign-in. Uses the same genuine Supabase OTP flow as the public site, but:
 *  - never creates new accounts (shouldCreateUser: false)
 *  - after verification, access is granted only if profiles.role = 'admin' in the database
 * There are no PINs, shared passwords or demo shortcuts.
 */
export const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isAdmin, loading, user, signOut } = useAuth();
  const [verified, setVerified] = useState(false);

  const from = safeRedirect((location.state as { from?: string } | null)?.from, '/admin');
  const denied = Boolean((location.state as { denied?: boolean } | null)?.denied);

  if (loading) return <FullPageSpinner label="Checking your session…" />;
  if (isAuthenticated && isAdmin) return <Navigate to={from.startsWith('/admin') ? from : '/admin'} replace />;

  const showNotAdmin = isAuthenticated && !isAdmin && (verified || denied);

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl border border-neutral-200 shadow-lg p-7 sm:p-9">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-forest text-gold flex items-center justify-center mx-auto mb-3">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-charcoal">Administrator sign-in</h1>
          <p className="text-xs text-mutedGray mt-1">Korutla Properties management console</p>
        </div>

        {showNotAdmin ? (
          <div className="space-y-4" role="alert">
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {user?.email || user?.phone} is signed in, but this account does not have administrator access.
              </span>
            </div>
            <button
              onClick={async () => {
                try {
                  await signOut();
                  setVerified(false);
                } catch {
                  /* state is cleared by the auth listener */
                }
              }}
              className="w-full py-2.5 rounded-xl border border-neutral-300 text-sm font-semibold hover:bg-neutral-50 cursor-pointer"
            >
              Sign out and use another account
            </button>
          </div>
        ) : (
          <OtpSignIn
            allowSignUp={false}
            allowPhone
            submitLabel="Send admin OTP"
            onSuccess={() => {
              setVerified(true);
              navigate(from.startsWith('/admin') ? from : '/admin', { replace: true });
            }}
          />
        )}

        <div className="mt-6 pt-5 border-t border-neutral-100 text-center">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-mutedGray hover:text-forest">
            <Home className="w-3.5 h-3.5" /> Back to website
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AdminLoginPage;
