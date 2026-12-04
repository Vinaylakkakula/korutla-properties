import React, { useMemo, useState } from 'react';
import { Mail, MessageCircle, Phone, StickyNote } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { supabaseService } from '../../services/supabaseService';
import { propertyService } from '../../services/propertyService';
import { Inquiry } from '../../types/property';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, FilterSelect, PageHeader, Pill, SearchBox, Table, Td, formatDateTime, statusTone } from '../../components/admin/kit';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Textarea from '../../components/ui/Textarea';
import type { AgentContext } from './AgentLayout';

export const AgentInquiries: React.FC = () => {
  const { agent } = useOutletContext<AgentContext>();
  const { addToast } = useToast();
  const { data, loading, error, reload } = useAsync(() => supabaseService.getAgentInquiries(agent.id), [agent.id]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notesFor, setNotesFor] = useState<Inquiry | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((i) => (status === 'all' || i.status === status) && (!q || `${i.userName} ${i.userPhone} ${i.message}`.toLowerCase().includes(q)));
  }, [data, search, status]);

  const title = (id: string) => propertyService.getPropertyById(id)?.title ?? 'Property';

  const setStatusFor = async (i: Inquiry, next: Inquiry['status']) => {
    setBusyId(i.id);
    try {
      await supabaseService.updateInquiry(i.id, { status: next });
      addToast('Status updated.', 'success');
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
      await supabaseService.updateInquiry(notesFor.id, { agentNotes: notes });
      addToast('Notes saved.', 'success');
      setNotesFor(null);
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not save notes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorBlock message={error} onRetry={reload} />;
  const digits = (s: string) => s.replace(/\D/g, '');

  return (
    <div>
      <PageHeader title="My inquiries" subtitle={`${list.length} of ${data?.length ?? 0}`} />
      <Card>
        <div className="flex flex-wrap gap-2 p-4 border-b border-neutral-100">
          <SearchBox value={search} onChange={setSearch} placeholder="Search customer or message…" />
          <FilterSelect label="Status" value={status} onChange={setStatus} options={[
            { value: 'all', label: 'All statuses' }, { value: 'pending', label: 'Pending' }, { value: 'responded', label: 'Responded' }, { value: 'closed', label: 'Closed' },
          ]} />
        </div>
        <Table head={['Customer', 'Property', 'Message', 'Status', 'Received', 'Actions']} isEmpty={list.length === 0} empty="No inquiries assigned to you yet.">
          {list.map((i) => (
            <tr key={i.id} className="align-top hover:bg-neutral-50/60">
              <Td><div className="font-medium">{i.userName}</div><div className="text-xs text-mutedGray">{i.userPhone}</div><div className="text-xs text-mutedGray">{i.userEmail}</div></Td>
              <Td className="max-w-44 text-xs"><span className="line-clamp-2">{title(i.propertyId)}</span></Td>
              <Td><p className="max-w-xs text-sm line-clamp-3">{i.message}</p>{i.agentNotes && <p className="text-[11px] text-amber-700 mt-1">Your note: {i.agentNotes}</p>}</Td>
              <Td>
                <select value={i.status} disabled={busyId === i.id} aria-label="Status" onChange={(e) => setStatusFor(i, e.target.value as Inquiry['status'])} className="text-xs rounded-md border border-neutral-200 px-1.5 py-1 bg-white">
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
                  <button aria-label="Notes" title="Notes" onClick={() => { setNotesFor(i); setNotes(i.agentNotes ?? ''); }} className="p-1.5 rounded-md hover:bg-neutral-100 cursor-pointer"><StickyNote className="w-4 h-4" /></button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Modal isOpen={Boolean(notesFor)} onClose={() => setNotesFor(null)} title="My notes" size="md">
        <div className="space-y-4">
          <Textarea label="Notes about this customer" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setNotesFor(null)}>Cancel</Button>
            <Button variant="primary" size="sm" isLoading={saving} onClick={saveNotes}>Save</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AgentInquiries;
