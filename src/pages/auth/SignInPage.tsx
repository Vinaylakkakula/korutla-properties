import React, { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Briefcase, Lock, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { safeRedirect } from '../../lib/validation';
import Logo from '../../components/ui/Logo';
import OtpSignIn from '../../components/auth/OtpSignIn';
import { FullPageSpinner } from '../../components/auth/RequireAuth';

type AccountOption = 'buyer' | 'agent';

export const SignInPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, loading, user } = useAuth();

  const hasRedirect = Boolean(searchParams.get('redirect'));
  const redirectTo = safeRedirect(searchParams.get('redirect'), '/dashboard');
  const isPropertyTarget = redirectTo.startsWith('/property/') || redirectTo.startsWith('/schedule-visit/');
  const defaultOption: AccountOption =
    searchParams.get('role') === 'agent' || redirectTo.startsWith('/agent') ? 'agent' : 'buyer';
  const [accountOption, setAccountOption] = useState<AccountOption>(defaultOption);

  if (loading) return <FullPageSpinner label="Checking your session…" />;
  // Already signed in: route according to the selected option (agent vs buyer/seller).
  if (isAuthenticated) {
    if (accountOption === 'agent') {
      if (user?.role === 'agent') return <Navigate to="/agent" replace />;
      if (user?.role === 'admin') return <Navigate to="/admin" replace />;
      return <Navigate to="/agent/register" replace />;
    }
    return <Navigate to={redirectTo} replace />;
  }

  return (
    <div className="min-h-screen pt-24 pb-16 flex items-center justify-center bg-white px-4">
      <div className="w-full max-w-md bg-white rounded-3xl p-7 sm:p-10 border border-neutral-200/80 shadow-floating">
        <div className="flex justify-center mb-6">
          <Logo variant="dark" />
        </div>

        <div className="text-center mb-5">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-forest mb-1.5">
            {accountOption === 'agent' ? 'Agent sign in & registration' : 'Sign in to continue'}
          </h1>
          <p className="text-xs text-mutedGray">
            {accountOption === 'agent'
              ? 'Verify your email with a one-time code to open your Agent Portal or register directly.'
              : isPropertyTarget
                ? 'Verify with a one-time code to view full property details and contact information.'
                : 'Verify with a one-time code to access your saved properties, inquiries and visits.'}
          </p>
        </div>

        {/* Two registration / sign-in options right on /signin */}
        <div className="grid grid-cols-2 gap-2.5 mb-6" role="radiogroup" aria-label="Account type">
          <button
            type="button"
            role="radio"
            aria-checked={accountOption === 'buyer'}
            onClick={() => setAccountOption('buyer')}
            className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
              accountOption === 'buyer'
                ? 'border-forest bg-forest/5 ring-1 ring-forest/20'
                : 'border-neutral-200 hover:border-neutral-300 bg-white'
            }`}
          >
            <div className="flex items-center gap-2 mb-0.5">
              <User className={`w-4 h-4 ${accountOption === 'buyer' ? 'text-forest' : 'text-mutedGray'}`} />
              <span className={`text-xs font-semibold ${accountOption === 'buyer' ? 'text-forest' : 'text-charcoal'}`}>
                Buyer / Seller
              </span>
            </div>
            <p className="text-[11px] text-mutedGray leading-snug">Save, inquire &amp; list property</p>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={accountOption === 'agent'}
            onClick={() => setAccountOption('agent')}
            className={`text-left rounded-2xl border p-3 transition-all cursor-pointer ${
              accountOption === 'agent'
                ? 'border-forest bg-forest/5 ring-1 ring-forest/20'
                : 'border-neutral-200 hover:border-neutral-300 bg-white'
            }`}
          >
            <div className="flex items-center gap-2 mb-0.5">
              <Briefcase className={`w-4 h-4 ${accountOption === 'agent' ? 'text-forest' : 'text-mutedGray'}`} />
              <span className={`text-xs font-semibold ${accountOption === 'agent' ? 'text-forest' : 'text-charcoal'}`}>
                Property Agent
              </span>
            </div>
            <p className="text-[11px] text-mutedGray leading-snug">Register directly or sign in</p>
          </button>
        </div>

        {accountOption === 'buyer' && hasRedirect && isPropertyTarget && (
          <div className="mb-5 flex items-center gap-2 text-[11px] text-forest bg-forest/5 border border-forest/10 rounded-xl px-3 py-2">
            <Lock className="w-3.5 h-3.5 text-gold shrink-0" />
            You'll be taken straight to the property after verification.
          </div>
        )}

        <OtpSignIn
          key={accountOption}
          allowPhone={accountOption === 'buyer'}
          onSuccess={() => {
            if (accountOption === 'buyer') {
              navigate(redirectTo, { replace: true });
            }
          }}
        />
      </div>
    </div>
  );
};

export default SignInPage;
