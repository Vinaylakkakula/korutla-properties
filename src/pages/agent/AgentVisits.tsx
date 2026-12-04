import React, { useMemo, useState } from 'react';
import { Check, StickyNote, X } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { supabaseService } from '../../services/supabaseService';
import { propertyService } from '../../services/propertyService';
import { Visit } from '../../types/property';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, FilterSelect, PageHeader, Pill, Table, Td, formatDate, statusTone } from '../../components/admin/kit';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Textarea from '../../components/ui/Textarea';
import type { AgentContext } from './AgentLayout';

export const AgentVisits: React.FC = () => {
  const { agent } = useOutletContext<AgentContext>();
  const { addToast } = useToast();
  const { data, loading, error, reload } = useAsync(() => supabaseService.getAgentVisits(agent.id), [agent.id]);
  const [status, setStatus] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notesFor, setNotesFor] = useState<Visit | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const list = useMemo(() => (data ?? []).filter((v) => status === 'all' || v.status === status), [data, status]);
  const title = (id: string) => propertyService.getPropertyById(id)?.title ?? 'Property';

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
      await supabaseService.updateVisit(notesFor.id, { agentNotes: notes });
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

  return (
    <div>
      <PageHeader title="My visits" subtitle={`${list.length} of ${data?.length ?? 0}`} />
      <Card>
        <div className="p-4 border-b border-neutral-100">
          <FilterSelect label="Status" value={status} onChange={setStatus} options={[
            { value: 'all', label: 'All statuses' }, { value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' },
          ]} />
        </div>
        <Table head={['Visitor', 'Property', 'When', 'Status', 'Actions']} isEmpty={list.length === 0} empty="No visits assigned to you yet.">
          {list.map((v) => (
            <tr key={v.id} className="hover:bg-neutral-50/60 align-top">
              <Td><div className="font-medium">{v.userName}</div><div className="text-xs text-mutedGray">{v.userPhone}</div></Td>
              <Td className="max-w-48 text-xs"><span className="line-clamp-2">{title(v.propertyId)}</span></Td>
              <Td className="whitespace-nowrap text-sm">{formatDate(v.scheduledDate)}<div className="text-xs text-mutedGray">{v.scheduledTime}</div>{v.agentNotes && <div className="text-[11px] text-amber-700 mt-1">Note: {v.agentNotes}</div>}</Td>
              <Td><Pill tone={statusTone(v.status)}>{v.status}</Pill></Td>
              <Td>
                <div className="flex gap-0.5 items-center">
                  {v.status === 'pending' && (
                    <>
                      <button aria-label="Approve" title="Approve" disabled={busyId === v.id} onClick={() => update(v, { status: 'approved' }, 'Visit approved.')} className="p-1.5 rounded-md hover:bg-neutral-100 text-emerald-600 cursor-pointer"><Check className="w-4 h-4" /></button>
                      <button aria-label="Reject" title="Reject" disabled={busyId === v.id} onClick={() => update(v, { status: 'rejected' }, 'Visit rejected.')} className="p-1.5 rounded-md hover:bg-neutral-100 text-red-600 cursor-pointer"><X className="w-4 h-4" /></button>
                    </>
                  )}
                  {v.status === 'approved' && <button disabled={busyId === v.id} onClick={() => update(v, { status: 'completed' }, 'Marked completed.')} className="text-xs px-2 py-1 rounded-md border border-neutral-200 hover:bg-neutral-50 cursor-pointer">Complete</button>}
                  <button aria-label="Notes" title="Notes" onClick={() => { setNotesFor(v); setNotes(v.agentNotes ?? ''); }} className="p-1.5 rounded-md hover:bg-neutral-100 cursor-pointer"><StickyNote className="w-4 h-4" /></button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Modal isOpen={Boolean(notesFor)} onClose={() => setNotesFor(null)} title="My notes" size="md">
        <div className="space-y-4">
          <Textarea label="Notes about this visit" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setNotesFor(null)}>Cancel</Button>
            <Button variant="primary" size="sm" isLoading={saving} onClick={saveNotes}>Save</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AgentVisits;
