import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isSupabaseConfigured } from '../../lib/supabase';
import { Card, PageHeader } from '../../components/admin/kit';

const Row: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="flex items-center justify-between gap-4 py-3 border-b border-neutral-100 last:border-0 text-sm">
    <span className="text-mutedGray">{label}</span>
    <span className="font-medium text-charcoal text-right break-all">{value}</span>
  </div>
);

export const AdminSettings: React.FC = () => {
  const { user, session } = useAuth();
  const configured = isSupabaseConfigured();
  const host = (() => {
    try { return new URL(import.meta.env.VITE_SUPABASE_URL as string).host; } catch { return '—'; }
  })();

  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" subtitle="Your administrator account and environment status" />
      <div className="space-y-5">
        <Card title="Administrator account">
          <div className="px-5">
            <Row label="Name" value={user?.name || '—'} />
            <Row label="Email" value={user?.email || '—'} />
            <Row label="Phone" value={user?.phone || '—'} />
            <Row label="Role" value={user?.role} />
            <Row label="Session expires" value={session?.expires_at ? new Date(session.expires_at * 1000).toLocaleString('en-IN') : '—'} />
          </div>
        </Card>
        <Card title="Environment">
          <div className="px-5">
            <Row label="Supabase configured" value={configured ? <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="w-4 h-4" />Yes</span> : <span className="inline-flex items-center gap-1 text-red-600"><XCircle className="w-4 h-4" />No</span>} />
            <Row label="Project host" value={configured ? host : '—'} />
          </div>
        </Card>
        <p className="text-xs text-mutedGray">
          Authentication providers, SMTP, SMS and email templates are configured in the Supabase dashboard. No secrets are shown or stored here.
        </p>
      </div>
    </div>
  );
};

export default AdminSettings;
