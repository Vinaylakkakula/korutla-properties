import React, { useEffect, useMemo, useState } from 'react';
import { Mail, MessageCircle, Phone, Trash2, StickyNote } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { supabaseService } from '../../services/supabaseService';
import { Inquiry } from '../../types/property';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, ConfirmDialog, FilterSelect, PageHeader, Pagination, Pill, SearchBox, Table, Td, formatDateTime, paginate, statusTone } from '../../components/admin/kit';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Textarea from '../../components/ui/Textarea';

const PAGE_SIZE = 10;

export const AdminInquiries: React.FC = () => {
  const { addToast } = useToast();
  const [params] = useSearchParams();
  const { data, loading, error, reload } = useAsync(async () => {
    const [inquiries, properties, agents] = await Promise.all([
      supabaseService.getInquiries(),
      supabaseService.getProperties(),
      supabaseService.getAgents(),
    ]);
    return { inquiries, properties, agents };
  }, []);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(params.get('status') ?? 'all');
  const [agentFilter, setAgentFilter] = useState('all');
  const [propertyFilter, setPropertyFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [del, setDel] = useState<Inquiry | null>(null);
  const [notesFor, setNotesFor] = useState<Inquiry | null>(null);
  const [notes, setNotes] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [saving, setSaving] = useState(false);

  const propTitle = (id: string) => data?.properties.find((p) => p.id === id)?.title ?? 'Removed property';
  const inquiries = data?.inquiries ?? [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inquiries.filter((i) => {
      if (q && !`${i.userName} ${i.userEmail} ${i.userPhone} ${i.message}`.toLowerCase().includes(q)) return false;
      if (status !== 'all' && i.status !== status) return false;
      if (agentFilter !== 'all' && (i.agentId ?? '') !== (agentFilter === 'none' ? '' : agentFilter)) return false;
      if (propertyFilter !== 'all' && i.propertyId !== propertyFilter) return false;
      return true;
    });
  }, [inquiries, search, status, agentFilter, propertyFilter]);
  useEffect(() => setPage(1), [search, status, agentFilter, propertyFilter]);

  const update = async (i: Inquiry, patch: Parameters<typeof supabaseService.updateInquiry>[1], ok: string) => {
    setBusyId(i.id);
    try {
      await supabaseService.updateInquiry(i.id, patch);
      addToast(ok, 'success');
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openNotes = (i: Inquiry) => {
    setNotesFor(i);
    setNotes(i.adminNotes ?? '');
    setFollowUp(i.followUpAt ? i.followUpAt.slice(0, 10) : '');
  };

  const saveNotes = async () => {
    if (!notesFor) return;
    setSaving(true);
    try {
      await supabaseService.updateInquiry(notesFor.id, {
        adminNotes: notes,
        followUpAt: followUp ? new Date(followUp).toISOString() : null,
      });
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
      await supabaseService.deleteInquiry(del.id);
      addToast('Inquiry deleted.', 'success');
      setDel(null);
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Delete failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? 'Could not load inquiries.'} onRetry={reload} />;

  const digits = (s: string) => s.replace(/\D/g, '');

  return (
    <div>
      <PageHeader title="Inquiries" subtitle={`${filtered.length} of ${inquiries.length} inquiries`} />
      <Card>
        <div className="flex flex-wrap gap-2 p-4 border-b border-neutral-100">
          <SearchBox value={search} onChange={setSearch} placeholder="Search name, contact, message…" />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={[
            { value: 'all', label: 'All statuses' }, { value: 'pending', label: 'Pending' }, { value: 'responded', label: 'Responded' }, { value: 'closed', label: 'Closed' },
          ]} />
          <FilterSelect label="Agent" value={agentFilter} onChange={setAgentFilter} options={[
            { value: 'all', label: 'All agents' }, { value: 'none', label: 'Unassigned' },
            ...data.agents.map((a) => ({ value: a.id, label: a.name })),
          ]} />
          <FilterSelect label="Property" value={propertyFilter} onChange={setPropertyFilter} options={[
            { value: 'all', label: 'All properties' },
            ...data.properties.map((p) => ({ value: p.id, label: p.title.slice(0, 40) })),
          ]} />
        </div>
        <Table head={['Customer', 'Property', 'Message', 'Agent', 'Status', 'Received', 'Actions']} isEmpty={filtered.length === 0} empty="No inquiries found.">
          {paginate(filtered, page, PAGE_SIZE).map((i) => (
            <tr key={i.id} className="hover:bg-neutral-50/60 align-top">
              <Td>
                <div className="min-w-40">
                  <div className="font-medium">{i.userName}</div>
                  <div className="text-xs text-mutedGray">{i.userPhone}</div>
                  <div className="text-xs text-mutedGray">{i.userEmail}</div>
                </div>
              </Td>
              <Td className="max-w-44"><span className="line-clamp-2 text-xs">{propTitle(i.propertyId)}</span></Td>
              <Td><p className="max-w-xs line-clamp-3 text-sm">{i.message}</p>
                {i.followUpAt && <p className="text-[11px] text-amber-700 mt-1">Follow up: {new Date(i.followUpAt).toLocaleDateString('en-IN')}</p>}
              </Td>
              <Td>
                <select value={i.agentId ?? ''} disabled={busyId === i.id} aria-label="Assign agent"
                  onChange={(e) => update(i, { agentId: e.target.value || null }, 'Agent assignment saved.')}
                  className="text-xs rounded-md border border-neutral-200 px-1.5 py-1 bg-white max-w-32">
                  <option value="">Unassigned</option>
                  {data.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Td>
              <Td>
                <select value={i.status} disabled={busyId === i.id} aria-label="Status"
                  onChange={(e) => update(i, { status: e.target.value as Inquiry['status'] }, 'Status updated.')}
                  className="text-xs rounded-md border border-neutral-200 px-1.5 py-1 bg-white">
                  <option value="pending">pending</option><option value="responded">responded</option><option value="closed">closed</option>
                </select>
                <div className="mt-1"><Pill tone={statusTone(i.status)}>{i.status}</Pill></div>
              </Td>
              <Td className="text-xs whitespace-nowrap">{formatDateTime(i.createdAt)}</Td>
              <Td>
                <div className="flex gap-0.5">
                  {i.userPhone && <a href={`tel:${i.userPhone}`} aria-label="Call" title="Call" className="p-1.5 rounded-md hover:bg-neutral-100"><Phone className="w-4 h-4" /></a>}
                  {i.userPhone && <a href={`https://wa.me/${digits(i.userPhone)}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" title="WhatsApp" className="p-1.5 rounded-md hover:bg-neutral-100 text-emerald-600"><MessageCircle className="w-4 h-4" /></a>}
                  {i.userEmail && <a href={`mailto:${i.userEmail}`} aria-label="Email" title="Email" className="p-1.5 rounded-md hover:bg-neutral-100"><Mail className="w-4 h-4" /></a>}
                  <button aria-label="Notes and follow-up" title="Notes and follow-up" onClick={() => openNotes(i)} className={`p-1.5 rounded-md hover:bg-neutral-100 cursor-pointer ${i.adminNotes ? 'text-amber-600' : ''}`}><StickyNote className="w-4 h-4" /></button>
                  <button aria-label="Delete" title="Delete" onClick={() => setDel(i)} className="p-1.5 rounded-md hover:bg-neutral-100 text-red-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
        <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
      </Card>

      <Modal isOpen={Boolean(notesFor)} onClose={() => setNotesFor(null)} title="Internal notes" size="md">
        <div className="space-y-4">
          <p className="text-xs text-mutedGray">Only administrators can see these notes.</p>
          <Textarea label="Notes" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div>
            <label htmlFor="follow-up" className="text-xs font-semibold uppercase tracking-wider text-charcoal/80 block mb-1.5">Follow-up date</label>
            <input id="follow-up" type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} className="border border-neutral-200 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setNotesFor(null)}>Cancel</Button>
            <Button variant="primary" size="sm" isLoading={saving} onClick={saveNotes}>Save</Button>
          </div>
        </div>
      </Modal>
      <ConfirmDialog open={Boolean(del)} title="Delete inquiry" message="Permanently delete this inquiry?" confirmLabel="Delete" danger busy={busyId === del?.id} onConfirm={confirmDelete} onCancel={() => setDel(null)} />
    </div>
  );
};

export default AdminInquiries;
