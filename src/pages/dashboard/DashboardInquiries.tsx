import React from 'react';
import { Link } from 'react-router-dom';
import { supabaseService } from '../../services/supabaseService';
import { propertyService } from '../../services/propertyService';
import { useAsync } from '../../hooks/useAsync';
import { EmptyBlock, ErrorBlock, LoadingBlock, StatusPill } from '../../components/common/AsyncState';
import { getTimeAgo } from '../../utils/format';

export const DashboardInquiries: React.FC = () => {
  const { data, loading, error, reload } = useAsync(() => supabaseService.getMyInquiries(), []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-forest">My Inquiries</h2>
        <p className="text-xs text-mutedGray mt-0.5">Inquiries you have sent to listing agents.</p>
      </div>

      {loading && <LoadingBlock />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && data.length === 0 && <EmptyBlock title="You haven't sent any inquiries yet" />}
      {data && data.length > 0 && (
        <div className="space-y-3">
          {data.map((inq) => {
            const prop = propertyService.getPropertyById(inq.propertyId);
            return (
              <div key={inq.id} className="bg-white rounded-2xl p-5 border border-neutral-200/80 shadow-subtle space-y-2">
                <div className="flex items-center justify-between gap-3">
                  {prop ? (
                    <Link to={`/property/${prop.id}`} className="font-bold text-sm text-forest hover:text-gold truncate">
                      {prop.title}
                    </Link>
                  ) : (
                    <span className="font-bold text-sm text-forest">Property no longer listed</span>
                  )}
                  <StatusPill status={inq.status} />
                </div>
                <p className="text-xs text-charcoal/80 font-light">“{inq.message}”</p>
                <div className="text-[11px] text-mutedGray">{getTimeAgo(inq.createdAt)}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DashboardInquiries;
