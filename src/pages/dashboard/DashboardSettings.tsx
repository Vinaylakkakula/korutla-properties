import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import Button from '../../components/ui/Button';

export const DashboardSettings: React.FC = () => {
  const { user, signOut } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut();
      addToast('You have been signed out.', 'success');
      navigate('/', { replace: true });
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not sign out.', 'error');
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-10 border border-neutral-200/80 shadow-subtle space-y-8">
      <div>
        <h2 className="font-serif text-2xl font-bold text-forest">Account Settings</h2>
        <p className="text-xs text-mutedGray mt-0.5">Security and session information for your account.</p>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-neutral-100">
          <ShieldCheck className="w-4 h-4 text-forest" />
          <h3 className="font-serif text-lg font-bold text-forest">Sign-in</h3>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <dt className="text-mutedGray">Sign-in method</dt>
            <dd className="font-semibold text-charcoal">
              {user?.email ? 'Email one-time code' : user?.phone ? 'Phone one-time code' : 'One-time code'}
            </dd>
          </div>
          <div>
            <dt className="text-mutedGray">Verified contact</dt>
            <dd className="font-semibold text-charcoal">{user?.email || user?.phone || '—'}</dd>
          </div>
          <div>
            <dt className="text-mutedGray">Account role</dt>
            <dd className="font-semibold text-charcoal capitalize">{user?.role}</dd>
          </div>
          <div>
            <dt className="text-mutedGray">Member since</dt>
            <dd className="font-semibold text-charcoal">
              {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-mutedGray">
          There is no password to manage. Each sign-in is verified with a one-time code sent to the address above.
        </p>
      </div>

      <div>
        <Button variant="outline" size="md" onClick={handleSignOut} isLoading={busy} leftIcon={<LogOut className="w-4 h-4" />}>
          Sign out
        </Button>
      </div>
    </div>
  );
};

export default DashboardSettings;
