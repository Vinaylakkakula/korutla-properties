import React from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { safeRedirect } from '../../lib/validation';
import Logo from '../../components/ui/Logo';
import OtpSignIn from '../../components/auth/OtpSignIn';
import { FullPageSpinner } from '../../components/auth/RequireAuth';

export const SignInPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, loading } = useAuth();

  const hasRedirect = Boolean(searchParams.get('redirect'));
  const redirectTo = safeRedirect(searchParams.get('redirect'), '/dashboard');
  const isPropertyTarget = redirectTo.startsWith('/property/') || redirectTo.startsWith('/schedule-visit/');

  if (loading) return <FullPageSpinner label="Checking your session…" />;
  // Already signed in: never ask for an OTP again, go straight to the requested page.
  if (isAuthenticated) return <Navigate to={redirectTo} replace />;

  return (
    <div className="min-h-screen pt-24 pb-16 flex items-center justify-center bg-white px-4">
      <div className="w-full max-w-md bg-white rounded-3xl p-7 sm:p-10 border border-neutral-200/80 shadow-floating">
        <div className="flex justify-center mb-6">
          <Logo variant="dark" />
        </div>

        <div className="text-center mb-7">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-forest mb-1.5">Sign in to continue</h1>
          <p className="text-xs text-mutedGray">
            {isPropertyTarget
              ? 'Verify with a one-time code to view full property details and contact information.'
              : 'Verify with a one-time code to access your saved properties, inquiries and visits.'}
          </p>
        </div>

        {hasRedirect && isPropertyTarget && (
          <div className="mb-5 flex items-center gap-2 text-[11px] text-forest bg-forest/5 border border-forest/10 rounded-xl px-3 py-2">
            <Lock className="w-3.5 h-3.5 text-gold shrink-0" />
            You'll be taken straight to the property after verification.
          </div>
        )}

        <OtpSignIn onSuccess={() => navigate(redirectTo, { replace: true })} />

        <p className="text-center text-xs text-mutedGray mt-6">
          Are you a property agent?{' '}
          <Link to="/agent/register" className="text-forest font-semibold underline">Create an agent account</Link>
        </p>
      </div>
    </div>
  );
};

export default SignInPage;
