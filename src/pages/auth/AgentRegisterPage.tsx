import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { supabaseService } from '../../services/supabaseService';
import { useAsync } from '../../hooks/useAsync';
import { normalizePhone } from '../../lib/validation';
import Logo from '../../components/ui/Logo';
import OtpSignIn from '../../components/auth/OtpSignIn';
import { FullPageSpinner } from '../../components/auth/RequireAuth';
import { ErrorBlock } from '../../components/common/AsyncState';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Textarea from '../../components/ui/Textarea';

const Shell: React.FC<{ title: string; subtitle?: string; children: React.ReactNode }> = ({ title, subtitle, children }) => (
  <div className="min-h-screen pt-24 pb-16 flex items-center justify-center bg-white px-4">
    <div className="w-full max-w-lg bg-white rounded-3xl p-7 sm:p-10 border border-neutral-200/80 shadow-floating">
      <div className="flex justify-center mb-6"><Logo variant="dark" /></div>
      <div className="text-center mb-7">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-forest mb-1.5">{title}</h1>
        {subtitle && <p className="text-xs text-mutedGray">{subtitle}</p>}
      </div>
      {children}
    </div>
  </div>
);

/** Step 1: verify email with a code. Step 2: agent details -> instant Agent Portal access. */
export const AgentRegisterPage: React.FC = () => {
  const { isAuthenticated, loading, user, refreshProfile } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const { data: agent, loading: agentLoading, error, reload } = useAsync(
    async () => (isAuthenticated ? await supabaseService.getMyAgent() : null),
    [isAuthenticated]
  );

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [experience, setExperience] = useState('');
  const [areas, setAreas] = useState('');
  const [about, setAbout] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  if (loading || (isAuthenticated && agentLoading)) return <FullPageSpinner label="Loading…" />;

  if (!isAuthenticated) {
    return (
      <Shell title="Create your agent account" subtitle="Step 1 of 2 · Verify your email with a one-time code to register directly.">
        <OtpSignIn allowSignUp allowPhone={false} onSuccess={() => { /* auth state change re-renders this page */ }} />
        <p className="text-center text-xs text-mutedGray mt-6">
          Looking for property instead? <Link to="/signin" className="text-forest underline">Sign in as Buyer / Seller</Link>
        </p>
      </Shell>
    );
  }

  if (error) return <Shell title="Agent account"><ErrorBlock message={error} onRetry={reload} /></Shell>;

  if (user?.role === 'admin') {
    return <Shell title="Administrator account"><p className="text-sm text-center text-charcoal/80">Administrator accounts can't also be agents. Use a different email for an agent account.</p></Shell>;
  }

  if (agent?.status === 'approved' && user?.role === 'agent') return <Navigate to="/agent" replace />;

  if (agent?.status === 'approved') {
    return (
      <Shell title="You're approved">
        <p className="text-sm text-center text-charcoal/80 mb-5">Your agent account is approved. Sign out and sign in again to open the agent portal.</p>
        <div className="flex justify-center"><Button variant="primary" size="sm" onClick={() => refreshProfile().then(() => navigate('/agent'))}>Open agent portal</Button></div>
      </Shell>
    );
  }

  if (agent?.status === 'pending') {
    return (
      <Shell title="Application received">
        <div className="flex flex-col items-center text-center gap-3">
          <Clock className="w-10 h-10 text-gold" />
          <p className="text-sm text-charcoal/80">Thanks, {agent.name}. An administrator will review your application. Once approved, "Agent Portal" appears in the menu and you can manage your inquiries, visits and listings.</p>
          <Link to="/" className="text-sm text-forest underline">Back to website</Link>
        </div>
      </Shell>
    );
  }

  if (agent?.status === 'rejected') {
    return (
      <Shell title="Application not approved">
        <div className="flex flex-col items-center text-center gap-3">
          <XCircle className="w-10 h-10 text-red-500" />
          <p className="text-sm text-charcoal/80">Your application wasn't approved. Please contact Korutla Properties if you think this is a mistake.</p>
        </div>
      </Shell>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizePhone(phone);
    if (name.trim().length < 2) return setFormError('Enter your full name.');
    if (!normalized) return setFormError('Enter a valid mobile number.');
    setFormError('');
    setSaving(true);
    try {
      await supabaseService.registerAsAgent({
        name: name.trim(),
        phone: normalized,
        experience: experience.trim(),
        areas: areas.split(',').map((a) => a.trim()).filter(Boolean),
        about: about.trim(),
      });
      await refreshProfile();
      addToast('Agent account activated! Welcome to the Agent Portal.', 'success');
      navigate('/agent', { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not submit your application.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Shell title="Complete your agent profile" subtitle="Step 2 of 2 · Enter your details to activate your Agent Portal immediately.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="flex items-center gap-2 text-xs text-forest bg-forest/5 border border-forest/10 rounded-xl px-3 py-2">
          <CheckCircle2 className="w-4 h-4 text-gold shrink-0" /> Verified email: {user?.email}
        </div>
        {formError && <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{formError}</div>}
        <Input label="Full name *" value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="Mobile number *" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
        <Input label="Experience" value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="e.g. 5 years" />
        <Input label="Areas you cover (comma separated)" value={areas} onChange={(e) => setAreas(e.target.value)} placeholder="Korutla Town, Metpally" />
        <Textarea label="About you" rows={3} value={about} onChange={(e) => setAbout(e.target.value)} />
        <Button type="submit" variant="primary" className="w-full" isLoading={saving}>Activate agent account</Button>
      </form>
    </Shell>
  );
};

export default AgentRegisterPage;
