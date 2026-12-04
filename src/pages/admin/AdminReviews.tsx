import React, { useEffect, useMemo, useState } from 'react';
import { Check, EyeOff, Star, Trash2 } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { propertyService } from '../../services/propertyService';
import { Review } from '../../types/property';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, ConfirmDialog, FilterSelect, PageHeader, Pagination, Pill, SearchBox, Table, Td, formatDate, paginate } from '../../components/admin/kit';

const PAGE_SIZE = 10;

export const AdminReviews: React.FC = () => {
  const { addToast } = useToast();
  const { data, loading, error, reload } = useAsync(() => supabaseService.getAllReviews(), []);
  const [search, setSearch] = useState('');
  const [state, setState] = useState('all');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [del, setDel] = useState<Review | null>(null);

  const reviews = data ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (q && !`${r.userName} ${r.comment}`.toLowerCase().includes(q)) return false;
      if (state === 'approved' && !r.isApproved) return false;
      if (state === 'pending' && r.isApproved) return false;
      return true;
    });
  }, [reviews, search, state]);
  useEffect(() => setPage(1), [search, state]);

  const refreshPublic = () => void propertyService.refresh().catch((e) => console.warn('Public refresh failed', e));

  const setApproved = async (r: Review, approved: boolean) => {
    setBusyId(r.id);
    try {
      await supabaseService.setReviewApproved(r.id, approved);
      addToast(approved ? 'Review approved and visible on the site.' : 'Review hidden from the site.', 'success');
      reload();
      refreshPublic();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not update review.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!del) return;
    setBusyId(del.id);
    try {
      await supabaseService.deleteReview(del.id);
      addToast('Review deleted.', 'success');
      setDel(null);
      reload();
      refreshPublic();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not delete review.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorBlock message={error} onRetry={reload} />;

  return (
    <div>
      <PageHeader title="Reviews" subtitle="Moderate what visitors see on the public site" />
      <Card>
        <div className="flex flex-wrap gap-2 p-4 border-b border-neutral-100">
          <SearchBox value={search} onChange={setSearch} placeholder="Search reviews…" />
          <FilterSelect label="Moderation state" value={state} onChange={setState} options={[
            { value: 'all', label: 'All reviews' }, { value: 'pending', label: 'Awaiting approval' }, { value: 'approved', label: 'Approved' },
          ]} />
        </div>
        <Table head={['Reviewer', 'Rating', 'Comment', 'Date', 'State', 'Actions']} isEmpty={filtered.length === 0} empty="No reviews yet.">
          {paginate(filtered, page, PAGE_SIZE).map((r) => (
            <tr key={r.id} className="hover:bg-neutral-50/60">
              <Td className="font-medium whitespace-nowrap">{r.userName || 'Anonymous'}</Td>
              <Td><span className="inline-flex items-center gap-1 text-amber-600"><Star className="w-3.5 h-3.5 fill-current" />{r.rating}</span></Td>
              <Td><p className="max-w-md line-clamp-3 text-sm">{r.comment}</p></Td>
              <Td className="text-xs whitespace-nowrap">{formatDate(r.createdAt)}</Td>
              <Td><Pill tone={r.isApproved ? 'green' : 'amber'}>{r.isApproved ? 'approved' : 'pending'}</Pill></Td>
              <Td>
                <div className="flex gap-1">
                  {r.isApproved ? (
                    <button aria-label="Hide review" title="Hide" disabled={busyId === r.id} onClick={() => setApproved(r, false)} className="p-1.5 rounded-md hover:bg-neutral-100 cursor-pointer"><EyeOff className="w-4 h-4" /></button>
                  ) : (
                    <button aria-label="Approve review" title="Approve" disabled={busyId === r.id} onClick={() => setApproved(r, true)} className="p-1.5 rounded-md hover:bg-neutral-100 text-emerald-600 cursor-pointer"><Check className="w-4 h-4" /></button>
                  )}
                  <button aria-label="Delete review" title="Delete" onClick={() => setDel(r)} className="p-1.5 rounded-md hover:bg-neutral-100 text-red-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
        <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
      </Card>
      <ConfirmDialog open={Boolean(del)} title="Delete review" message="Permanently delete this review?" confirmLabel="Delete" danger busy={busyId === del?.id} onConfirm={confirmDelete} onCancel={() => setDel(null)} />
    </div>
  );
};

export default AdminReviews;
