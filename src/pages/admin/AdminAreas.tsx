import React, { useState } from 'react';
import { MapPin, Pencil, PlusCircle, Trash2 } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { propertyService } from '../../services/propertyService';
import { LocalityInfo } from '../../data/locations';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, ConfirmDialog, PageHeader, Table, Td } from '../../components/admin/kit';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Textarea from '../../components/ui/Textarea';

const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export const AdminAreas: React.FC = () => {
  const { addToast } = useToast();
  const { data, loading, error, reload } = useAsync(() => supabaseService.getLocalities(), []);
  const [open, setOpen] = useState(false);
  const [origSlug, setOrigSlug] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [city, setCity] = useState('Korutla');
  const [avgPrice, setAvgPrice] = useState('');
  const [image, setImage] = useState('');
  const [description, setDescription] = useState('');
  const [highlights, setHighlights] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<LocalityInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const openNew = () => {
    setOrigSlug(null); setName(''); setSlug(''); setCity('Korutla'); setAvgPrice(''); setImage(''); setDescription(''); setHighlights(''); setFormError(''); setOpen(true);
  };
  const openEdit = (l: LocalityInfo) => {
    setOrigSlug(l.slug); setName(l.name); setSlug(l.slug); setCity(l.city); setAvgPrice(l.avgPrice); setImage(l.image); setDescription(l.description); setHighlights(l.highlights.join(', ')); setFormError(''); setOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setFormError('Area name is required.');
    if (!slug.trim()) return setFormError('A URL slug is required.');
    setFormError('');
    const payload: LocalityInfo = {
      name: name.trim(), slug: slug.trim(), city: city.trim() || 'Korutla', avgPrice: avgPrice.trim(), image: image.trim(),
      description: description.trim(), highlights: highlights.split(',').map((h) => h.trim()).filter(Boolean), propertyCount: 0,
    };
    setSaving(true);
    try {
      if (origSlug) await supabaseService.updateLocality(origSlug, payload);
      else await supabaseService.createLocality(payload);
      addToast(origSlug ? 'Location updated.' : 'Location created.', 'success');
      setOpen(false);
      reload();
      void propertyService.refresh().catch((er) => console.warn('Public refresh failed', er));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save location.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!del) return;
    setBusy(true);
    try {
      await supabaseService.deleteLocality(del.slug);
      addToast('Location deleted.', 'success');
      setDel(null);
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? 'Could not load locations.'} onRetry={reload} />;

  return (
    <div>
      <PageHeader title="Locations" subtitle={`${data.length} localities`} actions={<Button variant="primary" size="sm" onClick={openNew} leftIcon={<PlusCircle className="w-4 h-4" />}>Add location</Button>} />
      <Card>
        <Table head={['Locality', 'City', 'Avg. price', 'Properties', 'Highlights', 'Actions']} isEmpty={data.length === 0} empty="No locations yet.">
          {data.map((l) => (
            <tr key={l.slug} className="hover:bg-neutral-50/60">
              <Td><div className="flex items-center gap-2 font-medium"><MapPin className="w-4 h-4 text-forest" />{l.name}</div><div className="text-xs text-mutedGray">/{l.slug}</div></Td>
              <Td>{l.city}</Td>
              <Td className="text-sm">{l.avgPrice || '—'}</Td>
              <Td>{l.propertyCount}</Td>
              <Td className="text-xs text-mutedGray max-w-56"><span className="line-clamp-2">{l.highlights.join(', ')}</span></Td>
              <Td>
                <div className="flex gap-1">
                  <button aria-label="Edit" title="Edit" onClick={() => openEdit(l)} className="p-1.5 rounded-md hover:bg-neutral-100 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                  <button aria-label="Delete" title="Delete" onClick={() => setDel(l)} className="p-1.5 rounded-md hover:bg-neutral-100 text-red-600 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>

      <Modal isOpen={open} onClose={() => !saving && setOpen(false)} title={origSlug ? 'Edit location' : 'Add location'} size="lg">
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{formError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Name *" value={name} onChange={(e) => { setName(e.target.value); if (!origSlug) setSlug(slugify(e.target.value)); }} />
            <Input label="URL slug *" value={slug} onChange={(e) => setSlug(slugify(e.target.value))} disabled={Boolean(origSlug)} />
            <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label="Average price" value={avgPrice} onChange={(e) => setAvgPrice(e.target.value)} placeholder="₹35 Lakhs" />
          </div>
          <Input label="Image URL" value={image} onChange={(e) => setImage(e.target.value)} />
          <Textarea label="Description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          <Input label="Highlights (comma separated)" value={highlights} onChange={(e) => setHighlights(e.target.value)} />
          <p className="text-xs text-mutedGray">The property count is calculated automatically from published listings.</p>
          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
            <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>{origSlug ? 'Save changes' : 'Create location'}</Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog open={Boolean(del)} title="Delete location" message={`Delete ${del?.name}? Listings keep their address text.`} confirmLabel="Delete" danger busy={busy} onConfirm={confirmDelete} onCancel={() => setDel(null)} />
    </div>
  );
};

export default AdminAreas;
