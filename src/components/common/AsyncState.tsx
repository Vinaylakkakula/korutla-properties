import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export const LoadingBlock: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <div className="flex flex-col items-center justify-center py-16 gap-3" role="status">
    <div className="w-8 h-8 border-4 border-forest/20 border-t-forest rounded-full animate-spin" />
    <span className="text-xs text-mutedGray">{label}</span>
  </div>
);

export const ErrorBlock: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center space-y-3">
    <div className="flex items-center justify-center gap-2 text-red-700 text-sm font-semibold">
      <AlertCircle className="w-4 h-4" /> Something went wrong
    </div>
    <p className="text-xs text-red-700/90 break-words">{message}</p>
    {onRetry && (
      <button
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-700 cursor-pointer hover:bg-red-100"
      >
        <RefreshCw className="w-3.5 h-3.5" /> Retry
      </button>
    )}
  </div>
);

export const EmptyBlock: React.FC<{ title: string; hint?: string; action?: React.ReactNode }> = ({
  title,
  hint,
  action,
}) => (
  <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-10 text-center space-y-2">
    <Inbox className="w-8 h-8 text-neutral-300 mx-auto" />
    <p className="text-sm font-semibold text-charcoal">{title}</p>
    {hint && <p className="text-xs text-mutedGray">{hint}</p>}
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const StatusPill: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    responded: 'bg-blue-50 text-blue-700 border-blue-200',
    closed: 'bg-neutral-100 text-neutral-600 border-neutral-200',
    approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    scheduled: 'bg-purple-50 text-purple-700 border-purple-200',
    completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    cancelled: 'bg-red-50 text-red-700 border-red-200',
    rejected: 'bg-red-50 text-red-700 border-red-200',
    published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    draft: 'bg-neutral-100 text-neutral-600 border-neutral-200',
    available: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    sold: 'bg-neutral-100 text-neutral-700 border-neutral-300',
    rented: 'bg-blue-50 text-blue-700 border-blue-200',
  };
  return (
    <span
      className={`inline-block text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded border ${
        map[status] ?? 'bg-neutral-100 text-neutral-600 border-neutral-200'
      }`}
    >
      {status}
    </span>
  );
};
