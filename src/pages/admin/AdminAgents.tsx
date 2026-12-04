import React, { useMemo, useState } from 'react';
import { BadgeCheck, Check, Mail, Pencil, Phone, PlusCircle, Trash2, X } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { propertyService } from '../../services/propertyService';
import { AgentInfo } from '../../types/property';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, ConfirmDialog, PageHeader, Pill, SearchBox, Table, Td } from '../../components/admin/kit';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Textarea from '../../components/ui/Textarea';

interface Form {
  name: string; phone: string; email: string; photo: string; experience: string;
  languages: string; areas: string; about: string; isVerified: boolean;
}
const EMPTY: Form = { name: '', phone: '', email: '', photo: '', experience: '', languages: '', areas: '', about: '', isVerified: false };
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export const AdminAgents: React.FC = () => {
  const { addToast } = useToast();
  const { data, loading, error, reload } = useAsync(async () => {
    const [agents, inquiries, visits, properties, links] = await Promise.all([
      supabaseService.getAgents(), supabaseService.getInquiries(), supabaseService.getVisits(), supabaseService.getProperties(), supabaseService.getAgentLinks(),
    ]);
    return { agents, inquiries, visits, properties, links };
  }, []);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<AgentInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rank = (a: AgentInfo) => (a.status === 'pending' ? 0 : 1);
    return (data?.agents ?? [])
      .filter((a) => !q || `${a.name} ${a.email} ${a.phone}`.toLowerCase().includes(q))
      .sort((a, b) => rank(a) - rank(b));
  }, [data, search]);

  const refreshPublic = () => void propertyService.refresh().catch((e) => console.warn('Public refresh failed', e));

  const openNew = () => { setEditId(null); setForm(EMPTY); setFormError(''); setOpen(true); };
  const openEdit = (a: AgentInfo) => {
    setEditId(a.id);
    setForm({ name: a.name, phone: a.phone, email: a.email, photo: a.photo, experience: a.experience ?? '', languages: (a.languages ?? []).join(', '), areas: (a.areasCovered ?? []).join(', '), about: a.about ?? '', isVerified: a.isVerified });
    setFormError('');
    setOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return setFormError('Name is required.');
    if (!/^\+?[0-9\s-]{10,15}$/.test(form.phone.trim())) return setFormError('Enter a valid phone number.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setFormError('A valid email is required. It must be the email the agent signs in with.');
    setFormError('');
    const payload: AgentInfo = {
      id: editId ?? '', name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim(), photo: form.photo.trim(),
      isVerified: form.isVerified, experience: form.experience.trim() || undefined, languages: list(form.languages),
      areasCovered: list(form.areas), about: form.about.trim() || undefined,
    };
    setSaving(true);
    try {
      if (editId) await supabaseService.updateAgent(editId, payload);
      else await supabaseService.createAgent(payload);
      addToast(editId ? 'Agent updated.' : 'Agent created.', 'success');
      setOpen(false);
      reload();
      refreshPublic();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save agent.');
    } finally {
      setSaving(false);
    }
  };

  const decide = async (a: AgentInfo, status: 'approved' | 'rejected') => {
    setDecidingId(a.id);
    try {
      await supabaseService.setAgentStatus(a.id, status);
      addToast(status === 'approved' ? `${a.name} approved. They now have agent access.` : `${a.name} rejected.`, 'success');
      reload();
      refreshPublic();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not update the application.', 'error');
    } finally {
      setDecidingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!del) return;
    setBusy(true);
    try {
      await supabaseService.deleteAgent(del.id);
      addToast('Agent deleted.', 'success');
      setDel(null);
      reload();
      refreshPublic();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? 'Could not load agents.'} onRetry={reload} />;

  return (
    <div>
      <PageHeader title="Agents" subtitle={`${data.agents.length} agents`} actions={<Button variant="primary" size="sm" onClick={openNew} leftIcon={<PlusCircle className="w-4 h-4" />}>Add agent</Button>} />
      <Card>
        <div className="p-4 border-b border-neutral-100"><SearchBox value={search} onChange={setSearch} placeholder="Search agents…" /></div>
        <Table head={['Agent', 'Contact', 'Listings', 'Inquiries', 'Visits', 'Account', 'Status', 'Actions']} isEmpty={filtered.length === 0} empty="No agents yet.">
          {filtered.map((a) => (
            <tr key={a.id} className="hover:bg-neutral-50/60">
              <Td>
                <div className="flex items-center gap-3 min-w-44">
                  {a.photo ? <img src={a.photo} alt="" className="w-9 h-9 rounded-full object-cover bg-neutral-100" /> : <div className="w-9 h-9 rounded-full bg-forest/10 text-forest grid place-items-center text-sm font-semibold">{a.name.charAt(0)}</div>}
                  <div><div className="font-medium">{a.name}</div><div className="text-xs text-mutedGray">{a.experience}</div></div>
                </div>
              </Td>
              <Td className="text-xs"><div className="flex items-center gap-1"><Phone className="w-3 h-3" />{a.phone}</div><div className="flex items-center gap-1"><Mail className="w-3 h-3" />{a.email || '—'}</div></Td>
              <Td>{data.properties.filter((p) => p.agent.id === a.id).length}</Td>
              <Td>{data.inquiries.filter((i) => i.agentId === a.id).length}</Td>
              <Td>{data.visits.filter((v) => v.agentId === a.id).length}</Td>
              <Td>{a.status === 'pending' ? <Pill tone="amber">awaiting approval</Pill> : a.status === 'rejected' ? <Pill tone="red">rejected</Pill> : data.links[a.id] ? <Pill tone="green">login linked</Pill> : <Pill tone="gray">waiting for sign-in</Pill>}</Td>
              <Td>{a.isVerified ? <Pill tone="green"><span className="inline-flex items-center gap-1"><BadgeCheck className="w-3 h-3" />verified</span></Pill> : <Pill tone="gray">unverified</Pill>}</Td>
              <Td>
                <div className="flex gap-1">
                  {a.status !== 'approved' && (
                    <button aria-label="Approve agent" title="Approve agent" disabled={decidingId === a.id} onClick={() => decide(a, 'approved')} className="p-1.5 rounded-md hover:bg-neutral-100 text-emerald-600 cursor-pointer"><Check className="w-4 h-4" /></button>
                  )}
                  {a.status !== 'rejected' && (
                    <button aria-label={a.status === 'pending' ? 'Reject agent' : 'Suspend agent'} title={a.status === 'pending' ? 'Reject' : 'Suspend / reject agent'} disabled={decidingId === a.id} onClick={() => decide(a, 'rejected')} className="p-1.5 rounded-md hover:bg-neutral-100 text-red-600 cursor-pointer"><X className="w-4 h-4" /></button>
                  )}
                  <button aria-label="Edit" title="Edit" onClick={() => openEdit(a)} className="p-1.5 rounded-md hover:bg-neutral-100 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                  <button aria-label="Delete" title="Delete" onClick={() => setDel(a)} className="p-1.5 rounded-md hover:bg-neutral-100 text-red-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>

      <Modal isOpen={open} onClose={() => !saving && setOpen(false)} title={editId ? 'Edit agent' : 'Add agent'} size="lg">
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{formError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Name *" value={form.name} onChange={(e) => set('name', e.target.value)} />
            <Input label="Phone *" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+91XXXXXXXXXX" />
            <Input label="Login email *" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
            <Input label="Experience" value={form.experience} onChange={(e) => set('experience', e.target.value)} placeholder="8 years" />
            <Input label="Photo URL" value={form.photo} onChange={(e) => set('photo', e.target.value)} />
            <Input label="Languages (comma separated)" value={form.languages} onChange={(e) => set('languages', e.target.value)} />
          </div>
          <Input label="Areas covered (comma separated)" value={form.areas} onChange={(e) => set('areas', e.target.value)} />
          <p className="text-xs text-mutedGray">The agent gets their own portal by signing in at /signin with an email code for this exact address. The login links automatically on first sign-in.</p>
          <Textarea label="About" rows={3} value={form.about} onChange={(e) => set('about', e.target.value)} />
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={form.isVerified} onChange={(e) => set('isVerified', e.target.checked)} className="rounded text-forest" />Verified agent</label>
          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
            <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>{editId ? 'Save changes' : 'Create agent'}</Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog open={Boolean(del)} title="Delete agent" message={`Delete ${del?.name}? Their properties, inquiries and visits will become unassigned.`} confirmLabel="Delete" danger busy={busy} onConfirm={confirmDelete} onCancel={() => setDel(null)} />
    </div>
  );
};

export default AdminAgents;
