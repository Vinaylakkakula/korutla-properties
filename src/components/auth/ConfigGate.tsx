import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { isSupabaseConfigured } from '../../lib/supabase';
import { propertyService } from '../../services/propertyService';
import { FullPageSpinner } from './RequireAuth';

/**
 * Blocks the public app until (1) Supabase is configured and (2) the public catalogue loaded.
 * On failure it shows an accurate error — it never falls back to mock data.
 */
export const ConfigGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const configured = isSupabaseConfigured();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(configured ? 'loading' : 'ready');
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    setState('loading');
    propertyService
      .init()
      .then(() => setState('ready'))
      .catch((e: unknown) => {
        setMessage(e instanceof Error ? e.message : 'Unknown error');
        setState('error');
      });
  }, []);

  useEffect(() => {
    if (configured) load();
  }, [configured, load]);

  if (!configured) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ivory px-4">
        <div className="max-w-lg bg-white rounded-2xl border border-amber-200 p-8 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-amber-700 font-semibold">
            <AlertTriangle className="w-5 h-5" /> Supabase is not configured
          </div>
          <p className="text-sm text-charcoal">
            Create a <code className="bg-neutral-100 px-1 rounded">.env</code> file with{' '}
            <code className="bg-neutral-100 px-1 rounded">VITE_SUPABASE_URL</code> and{' '}
            <code className="bg-neutral-100 px-1 rounded">VITE_SUPABASE_ANON_KEY</code>, then restart the dev server.
            See <code className="bg-neutral-100 px-1 rounded">supabase/README.md</code>.
          </p>
        </div>
      </div>
    );
  }
  if (state === 'loading') return <FullPageSpinner label="Loading Korutla Properties…" />;
  if (state === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-ivory px-4">
        <div className="max-w-lg bg-white rounded-2xl border border-red-200 p-8 shadow-sm space-y-4 text-center">
          <div className="flex items-center justify-center gap-2 text-red-700 font-semibold">
            <AlertTriangle className="w-5 h-5" /> Could not load properties
          </div>
          <p className="text-sm text-charcoal break-words">{message}</p>
          <p className="text-xs text-mutedGray">
            Check your connection, and that the database migration in supabase/migrations has been applied.
          </p>
          <button
            onClick={load}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-forest text-white text-sm cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" /> Retry
          </button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
};

export default ConfigGate;
