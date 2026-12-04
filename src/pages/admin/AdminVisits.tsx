import React, { useEffect, useMemo, useState } from 'react';
import { Check, StickyNote, Trash2, X } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { Visit } from '../../types/property';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, ConfirmDialog, FilterSelect, PageHeader, Pagination, Pill, SearchBox, Table, Td, formatDate, paginate, statusTone } from '../../components/admin/kit';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Textarea from '../../components/ui/Textarea';

const PAGE_SIZE = 10;

export const AdminVisits: React.FC = () => {
  const { addToast } = useToast();
  const { data, loading, error, reload } = useAsync(async () => {
    const [visits, properties, agents] = await Promise.all([
      supabaseService.getVisits(),
      supabaseService.getProperties(),
      supabaseService.getAgents(),
    ]);
    return { visits, properties, agents };
  }, []);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [propertyFilter, setPropertyFilter] = useState('all');
  const [date, setDate] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [del, setDel] = useState<Visit | null>(null);
  const [notesFor, setNotesFor] = useState<Visit | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const visits = data?.visits ?? [];
  const propTitle = (id: string) => data?.properties.find((p) => p.id === id)?.title ?? 'Removed property';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visits.filter((v) => {
      if (q && !`${v.userName} ${v.userPhone}`.toLowerCase().includes(q)) return false;
      if (status !== 'all' && v.status !== status) return false;
      if (propertyFilter !== 'all' && v.propertyId !== propertyFilter) return false;
      if (date && v.scheduledDate !== date) return false;
      return true;
    });
  }, [visits, search, status, propertyFilter, date]);
  useEffect(() => setPage(1), [search, status, propertyFilter, date]);

  const update = async (v: Visit, patch: Parameters<typeof supabaseService.updateVisit>[1], ok: string) => {
    setBusyId(v.id);
    try {
      await supabaseService.updateVisit(v.id, patch);
      addToast(ok, 'success');
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const saveNotes = async () => {
    if (!notesFor) return;
    setSaving(true);
    try {
      await supabaseService.updateVisit(notesFor.id, { adminNotes: notes });
      addToast('Notes saved.', 'success');
      setNotesFor(null);
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not save notes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!del) return;
    setBusyId(del.id);
    try {
      await supabaseService.deleteVisit(del.id);
      addToast('Visit deleted.', 'success');
      setDel(null);
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Delete failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? 'Could not load visits.'} onRetry={reload} />;

  return (
    <div>
      <PageHeader title="Site visits" subtitle={`${filtered.length} of ${visits.length} requests`} />
      <Card>
        <div className="flex flex-wrap items-center gap-2 p-4 border-b border-neutral-100">
          <SearchBox value={search} onChange={setSearch} placeholder="Search visitor…" />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={[
            { value: 'all', label: 'All statuses' }, { value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' }, { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' },
          ]} />
          <FilterSelect label="Property" value={propertyFilter} onChange={setPropertyFilter} options={[
            { value: 'all', label: 'All properties' }, ...data.properties.map((p) => ({ value: p.id, label: p.title.slice(0, 40) })),
          ]} />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Visit date" className="border border-neutral-200 rounded-lg px-3 py-2 text-sm bg-white" />
          {date && <button onClick={() => setDate('')} className="text-xs text-forest underline cursor-pointer">Clear date</button>}
        </div>
        <Table head={['Visitor', 'Property', 'When', 'Agent', 'Status', 'Actions']} isEmpty={filtered.length === 0} empty="No visit requests found.">
          {paginate(filtered, page, PAGE_SIZE).map((v) => (
            <tr key={v.id} className="hover:bg-neutral-50/60">
              <Td><div className="font-medium">{v.userName}</div><div className="text-xs text-mutedGray">{v.userPhone}</div></Td>
              <Td className="max-w-48"><span className="line-clamp-2 text-xs">{propTitle(v.propertyId)}</span></Td>
              <Td className="whitespace-nowrap text-sm">{formatDate(v.scheduledDate)}<div className="text-xs text-mutedGray">{v.scheduledTime}</div></Td>
              <Td>
                <select value={v.agentId ?? ''} disabled={busyId === v.id} aria-label="Assign agent"
                  onChange={(e) => update(v, { agentId: e.target.value || null }, 'Agent assignment saved.')}
                  className="text-xs rounded-md border border-neutral-200 px-1.5 py-1 bg-white max-w-32">
                  <option value="">Unassigned</option>
                  {data.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Td>
              <Td><Pill tone={statusTone(v.status)}>{v.status}</Pill></Td>
              <Td>
                <div className="flex gap-0.5">
                  {v.status === 'pending' && (
                    <>
                      <button aria-label="Approve" title="Approve" disabled={busyId === v.id} onClick={() => update(v, { status: 'approved' }, 'Visit approved.')} className="p-1.5 rounded-md hover:bg-neutral-100 text-emerald-600 cursor-pointer"><Check className="w-4 h-4" /></button>
                      <button aria-label="Reject" title="Reject" disabled={busyId === v.id} onClick={() => update(v, { status: 'rejected' }, 'Visit rejected.')} className="p-1.5 rounded-md hover:bg-neutral-100 text-red-600 cursor-pointer"><X className="w-4 h-4" /></button>
                    </>
                  )}
                  {v.status === 'approved' && (
                    <button disabled={busyId === v.id} onClick={() => update(v, { status: 'completed' }, 'Marked completed.')} className="text-xs px-2 py-1 rounded-md border border-neutral-200 hover:bg-neutral-50 cursor-pointer">Complete</button>
                  )}
                  <button aria-label="Notes" title="Notes" onClick={() => { setNotesFor(v); setNotes(v.adminNotes ?? ''); }} className={`p-1.5 rounded-md hover:bg-neutral-100 cursor-pointer ${v.adminNotes ? 'text-amber-600' : ''}`}><StickyNote className="w-4 h-4" /></button>
                  <button aria-label="Delete" title="Delete" onClick={() => setDel(v)} className="p-1.5 rounded-md hover:bg-neutral-100 text-red-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
        <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
      </Card>
      <Modal isOpen={Boolean(notesFor)} onClose={() => setNotesFor(null)} title="Internal notes" size="md">
        <div className="space-y-4">
          <Textarea label="Notes (admin only)" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setNotesFor(null)}>Cancel</Button>
            <Button variant="primary" size="sm" isLoading={saving} onClick={saveNotes}>Save</Button>
          </div>
        </div>
      </Modal>
      <ConfirmDialog open={Boolean(del)} title="Delete visit" message="Permanently delete this visit request?" confirmLabel="Delete" danger busy={busyId === del?.id} onConfirm={confirmDelete} onCancel={() => setDel(null)} />
    </div>
  );
};

export default AdminVisits;
