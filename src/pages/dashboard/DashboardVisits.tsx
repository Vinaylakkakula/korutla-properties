import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { propertyService } from '../../services/propertyService';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { EmptyBlock, ErrorBlock, LoadingBlock, StatusPill } from '../../components/common/AsyncState';

export const DashboardVisits: React.FC = () => {
  const { addToast } = useToast();
  const { data, loading, error, reload } = useAsync(() => supabaseService.getMyVisits(), []);
  const [busy, setBusy] = useState<string | null>(null);

  const cancel = async (id: string) => {
    setBusy(id);
    try {
      await supabaseService.updateVisitStatus(id, 'cancelled');
      addToast('Visit cancelled.', 'success');
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not cancel this visit.', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-forest">My Site Visits</h2>
        <p className="text-xs text-mutedGray mt-0.5">Requested and confirmed property visits.</p>
      </div>

      {loading && <LoadingBlock />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && data.length === 0 && <EmptyBlock title="No visits booked yet" />}
      {data && data.length > 0 && (
        <div className="space-y-3">
          {data.map((v) => {
            const prop = propertyService.getPropertyById(v.propertyId);
            const cancellable = ['pending', 'approved', 'scheduled'].includes(v.status);
            return (
              <div key={v.id} className="bg-white rounded-2xl p-5 border border-neutral-200/80 shadow-subtle flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  {prop ? (
                    <Link to={`/property/${prop.id}`} className="font-bold text-sm text-forest hover:text-gold block truncate">
                      {prop.title}
                    </Link>
                  ) : (
                    <span className="font-bold text-sm text-forest">Property no longer listed</span>
                  )}
                  <div className="text-xs text-charcoal flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-forest" />
                    {v.scheduledDate} • {v.scheduledTime}
                  </div>
                  {v.notes && <p className="text-[11px] text-mutedGray italic line-clamp-1">{v.notes}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <StatusPill status={v.status} />
                  {cancellable && (
                    <button
                      onClick={() => cancel(v.id)}
                      disabled={busy === v.id}
                      className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {busy === v.id ? 'Cancelling…' : 'Cancel'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DashboardVisits;
