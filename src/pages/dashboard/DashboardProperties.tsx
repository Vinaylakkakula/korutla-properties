import React from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { useAsync } from '../../hooks/useAsync';
import { EmptyBlock, ErrorBlock, LoadingBlock, StatusPill } from '../../components/common/AsyncState';
import Button from '../../components/ui/Button';

export const DashboardProperties: React.FC = () => {
  const { data, loading, error, reload } = useAsync(() => supabaseService.getMyProperties(), []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-bold text-forest">My Listings</h2>
          <p className="text-xs text-mutedGray mt-0.5">Properties you submitted. New listings are reviewed before they go live.</p>
        </div>
        <Button to="/sell" variant="primary" size="sm" leftIcon={<PlusCircle className="w-4 h-4" />}>
          List a Property
        </Button>
      </div>

      {loading && <LoadingBlock />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && data.length === 0 && <EmptyBlock title="You haven't listed any properties yet" />}
      {data && data.length > 0 && (
        <div className="space-y-3">
          {data.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl p-4 border border-neutral-200/80 shadow-subtle flex items-center gap-4">
              <img src={p.coverImage} alt="" className="w-20 h-16 rounded-xl object-cover bg-neutral-100 shrink-0" />
              <div className="min-w-0 flex-1">
                {p.publishStatus === 'published' ? (
                  <Link to={`/property/${p.id}`} className="font-bold text-sm text-forest hover:text-gold truncate block">
                    {p.title}
                  </Link>
                ) : (
                  <span className="font-bold text-sm text-forest truncate block">{p.title}</span>
                )}
                <div className="text-xs text-mutedGray">
                  {p.priceFormatted} • {p.location.locality}
                </div>
                {p.publishStatus === 'rejected' && p.rejectionReason && (
                  <div className="text-[11px] text-red-600 mt-0.5">Reason: {p.rejectionReason}</div>
                )}
              </div>
              <div className="flex flex-col items-end gap-1">
                <StatusPill status={p.publishStatus ?? 'pending'} />
                <StatusPill status={p.status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default DashboardProperties;
