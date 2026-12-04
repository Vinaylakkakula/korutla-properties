/** Small shared building blocks for the admin application (consistent tables, filters, dialogs). */
import React from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';

export const PageHeader: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode }> = ({
  title,
  subtitle,
  actions,
}) => (
  <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
    <div>
      <h1 className="text-xl sm:text-2xl font-bold text-charcoal tracking-tight">{title}</h1>
      {subtitle && <p className="text-sm text-mutedGray mt-0.5">{subtitle}</p>}
    </div>
    {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
  </div>
);

export const Card: React.FC<{ children: React.ReactNode; className?: string; title?: string; action?: React.ReactNode }> = ({
  children,
  className = '',
  title,
  action,
}) => (
  <section className={`bg-white border border-neutral-200 rounded-xl shadow-sm ${className}`}>
    {title && (
      <header className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-100">
        <h2 className="text-sm font-semibold text-charcoal">{title}</h2>
        {action}
      </header>
    )}
    {children}
  </section>
);

export const SearchBox: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}> = ({ value, onChange, placeholder = 'Search…' }) => (
  <div className="relative">
    <Search className="w-4 h-4 text-mutedGray absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="w-full sm:w-64 pl-9 pr-3 py-2 text-sm rounded-lg border border-neutral-200 bg-white focus:outline-none focus:border-forest focus:ring-2 focus:ring-forest/10"
    />
  </div>
);

export const FilterSelect: React.FC<{
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  label: string;
}> = ({ value, onChange, options, label }) => (
  <select
    value={value}
    onChange={(e) => onChange(e.target.value)}
    aria-label={label}
    className="px-3 py-2 text-sm rounded-lg border border-neutral-200 bg-white text-charcoal focus:outline-none focus:border-forest focus:ring-2 focus:ring-forest/10"
  >
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
);

export const Table: React.FC<{ head: string[]; children: React.ReactNode; empty?: string; isEmpty?: boolean }> = ({
  head,
  children,
  empty = 'Nothing to show.',
  isEmpty,
}) => (
  <div className="overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-neutral-200 bg-neutral-50/70 text-[11px] uppercase tracking-wide text-mutedGray">
          {head.map((h) => (
            <th key={h} className="px-4 py-2.5 font-semibold whitespace-nowrap">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-neutral-100">{children}</tbody>
    </table>
    {isEmpty && <div className="py-12 text-center text-sm text-mutedGray">{empty}</div>}
  </div>
);

export const Td: React.FC<React.TdHTMLAttributes<HTMLTableCellElement>> = ({ className = '', ...rest }) => (
  <td className={`px-4 py-3 align-middle ${className}`} {...rest} />
);

export const Pagination: React.FC<{
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}> = ({ page, pageSize, total, onPage }) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-neutral-100 text-xs text-mutedGray">
      <span>
        {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="p-1.5 rounded-md border border-neutral-200 disabled:opacity-40 hover:bg-neutral-50 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="px-2">
          {page} / {pages}
        </span>
        <button
          onClick={() => onPage(page + 1)}
          disabled={page >= pages}
          aria-label="Next page"
          className="p-1.5 rounded-md border border-neutral-200 disabled:opacity-40 hover:bg-neutral-50 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export const Pill: React.FC<{ tone?: 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'purple' | 'gold'; children: React.ReactNode }> = ({
  tone = 'gray',
  children,
}) => {
  const tones = {
    green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    gray: 'bg-neutral-100 text-neutral-600 border-neutral-200',
    purple: 'bg-purple-50 text-purple-700 border-purple-200',
    gold: 'bg-amber-50 text-amber-800 border-amber-300',
  };
  return (
    <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-md border capitalize whitespace-nowrap ${tones[tone]}`}>
      {children}
    </span>
  );
};

export const statusTone = (status: string): 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'purple' => {
  switch (status) {
    case 'published':
    case 'available':
    case 'approved':
    case 'completed':
    case 'responded':
      return 'green';
    case 'pending':
      return 'amber';
    case 'rejected':
    case 'cancelled':
      return 'red';
    case 'scheduled':
      return 'purple';
    case 'rented':
      return 'blue';
    default:
      return 'gray';
  }
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, message, confirmLabel = 'Confirm', danger, busy, onConfirm, onCancel }) => (
  <Modal isOpen={open} onClose={onCancel} title={title} size="sm">
    <p className="text-sm text-charcoal/80 mb-6">{message}</p>
    <div className="flex justify-end gap-2">
      <Button variant="secondary" size="sm" onClick={onCancel} disabled={busy}>
        Cancel
      </Button>
      <Button
        variant="primary"
        size="sm"
        onClick={onConfirm}
        isLoading={busy}
        className={danger ? '!bg-red-600 hover:!bg-red-700' : ''}
      >
        {confirmLabel}
      </Button>
    </div>
  </Modal>
);

/** Slice helper for client-side paging. */
export function paginate<T>(items: T[], page: number, pageSize: number): T[] {
  return items.slice((page - 1) * pageSize, page * pageSize);
}

export const formatDate = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const formatDateTime = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};
