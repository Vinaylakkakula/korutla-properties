import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Ban,
  BadgeCheck,
  Check,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Pencil,
  PlusCircle,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { propertyService } from '../../services/propertyService';
import { AgentInfo, FacingType, FurnishingType, Property, PropertyCategory, PublishStatus } from '../../types/property';
import { LocalityInfo } from '../../data/locations';
import { formatPrice } from '../../utils/format';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import {
  Card,
  ConfirmDialog,
  FilterSelect,
  PageHeader,
  Pagination,
  Pill,
  SearchBox,
  Table,
  Td,
  paginate,
  statusTone,
} from '../../components/admin/kit';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';

const PAGE_SIZE = 10;

const CATEGORIES: { value: PropertyCategory; label: string }[] = [
  { value: 'independent-house', label: 'Independent House' },
  { value: 'villa', label: 'Villa' },
  { value: 'apartment', label: 'Apartment' },
  { value: 'gated-community-apartment', label: 'Gated Community Apartment' },
  { value: 'residential-plot', label: 'Residential Plot' },
  { value: 'open-plot', label: 'Open Plot' },
  { value: 'commercial-property', label: 'Commercial Property' },
  { value: 'commercial-plot', label: 'Commercial Plot' },
  { value: 'farm-land', label: 'Farm Land' },
  { value: 'agricultural-land', label: 'Agricultural Land' },
];
const LAND = ['residential-plot', 'open-plot', 'apartment-development-plot', 'commercial-plot', 'farm-land', 'agricultural-land'];
const FACINGS: FacingType[] = ['north', 'south', 'east', 'west', 'north-east', 'north-west', 'south-east', 'south-west'];
const FURNISHING: FurnishingType[] = ['furnished', 'semi-furnished', 'unfurnished'];

interface FormState {
  title: string;
  description: string;
  price: string;
  listingType: 'sale' | 'rent';
  category: PropertyCategory;
  bedrooms: string;
  bathrooms: string;
  builtUpArea: string;
  plotArea: string;
  area: string;
  areaUnit: Property['areaUnit'];
  facing: string;
  floor: string;
  totalFloors: string;
  furnishing: string;
  parking: string;
  amenities: string;
  address: string;
  locality: string;
  city: string;
  lat: string;
  lng: string;
  agentId: string;
  images: string[];
  status: Property['status'];
  publishStatus: PublishStatus;
  isFeatured: boolean;
  isPremium: boolean;
  isVerified: boolean;
  deposit: string;
}

const EMPTY: FormState = {
  title: '',
  description: '',
  price: '',
  listingType: 'sale',
  category: 'independent-house',
  bedrooms: '',
  bathrooms: '',
  builtUpArea: '',
  plotArea: '',
  area: '',
  areaUnit: 'sqft',
  facing: '',
  floor: '',
  totalFloors: '',
  furnishing: '',
  parking: '',
  amenities: '',
  address: '',
  locality: 'Korutla Town',
  city: 'Korutla',
  lat: '',
  lng: '',
  agentId: '',
  images: [],
  status: 'available',
  publishStatus: 'published',
  isFeatured: false,
  isPremium: false,
  isVerified: false,
  deposit: '',
};

const num = (v: string): number | undefined => (v.trim() === '' || Number.isNaN(Number(v)) ? undefined : Number(v));

function toForm(p: Property): FormState {
  return {
    title: p.title,
    description: p.description,
    price: String(p.price),
    listingType: p.listingType,
    category: p.category,
    bedrooms: p.bedrooms != null ? String(p.bedrooms) : '',
    bathrooms: p.bathrooms != null ? String(p.bathrooms) : '',
    builtUpArea: p.builtUpArea != null ? String(p.builtUpArea) : '',
    plotArea: p.plotArea != null ? String(p.plotArea) : '',
    area: String(p.area),
    areaUnit: p.areaUnit,
    facing: p.facing ?? '',
    floor: p.floor != null ? String(p.floor) : '',
    totalFloors: p.totalFloors != null ? String(p.totalFloors) : '',
    furnishing: p.furnishing ?? '',
    parking: p.parking != null ? String(p.parking) : '',
    amenities: p.amenities.join(', '),
    address: p.location.address,
    locality: p.location.locality,
    city: p.location.city,
    lat: p.location.lat != null ? String(p.location.lat) : '',
    lng: p.location.lng != null ? String(p.location.lng) : '',
    agentId: p.agent.id,
    images: p.images,
    status: p.status,
    publishStatus: p.publishStatus ?? 'published',
    isFeatured: p.isFeatured,
    isPremium: p.isPremium,
    isVerified: p.isVerified,
    deposit: p.deposit != null ? String(p.deposit) : '',
  };
}

function validate(f: FormState): string | null {
  if (f.title.trim().length < 5) return 'Title must be at least 5 characters.';
  if (f.description.trim().length < 20) return 'Description must be at least 20 characters.';
  const price = num(f.price);
  if (!price || price <= 0) return 'Enter a valid price greater than 0.';
  const area = num(f.area);
  if (!area || area <= 0) return 'Enter a valid area greater than 0.';
  if (!f.locality.trim() || !f.city.trim()) return 'City and locality are required.';
  if (!f.address.trim()) return 'Address is required.';
  if (f.images.length === 0) return 'Upload at least one image.';
  const lat = num(f.lat);
  const lng = num(f.lng);
  if (f.lat && (lat === undefined || lat < -90 || lat > 90)) return 'Latitude must be between -90 and 90.';
  if (f.lng && (lng === undefined || lng < -180 || lng > 180)) return 'Longitude must be between -180 and 180.';
  if (!LAND.includes(f.category)) {
    if (f.bedrooms && (num(f.bedrooms) === undefined || Number(f.bedrooms) < 0)) return 'Bedrooms must be a positive number.';
    if (f.bathrooms && (num(f.bathrooms) === undefined || Number(f.bathrooms) < 0)) return 'Bathrooms must be a positive number.';
  }
  return null;
}

type SortKey = 'newest' | 'price-asc' | 'price-desc' | 'title';

export const AdminProperties: React.FC = () => {
  const { addToast } = useToast();
  const [params, setParams] = useSearchParams();
  const fileRef = useRef<HTMLInputElement>(null);

  const { data, loading, error, reload } = useAsync(async () => {
    const [properties, agents, localities] = await Promise.all([
      supabaseService.getProperties(),
      supabaseService.getAgents(),
      supabaseService.getLocalities(),
    ]);
    return { properties, agents, localities };
  }, []);

  const [search, setSearch] = useState(params.get('q') ?? '');
  const [publishFilter, setPublishFilter] = useState(params.get('publish') ?? 'all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [listingFilter, setListingFilter] = useState('all');
  const [sort, setSort] = useState<SortKey>('newest');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Property | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<Property | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const properties = data?.properties ?? [];
  const agents: AgentInfo[] = data?.agents ?? [];
  const localities: LocalityInfo[] = data?.localities ?? [];

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const openNew = useCallback(() => {
    setEditingId(null);
    setForm({ ...EMPTY, agentId: agents[0]?.id ?? '' });
    setFormError('');
    setFormOpen(true);
  }, [agents]);

  // "?new=1" (from the dashboard quick action) opens the form once data is ready.
  useEffect(() => {
    if (data && params.get('new') === '1') {
      openNew();
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const openEdit = (p: Property) => {
    setEditingId(p.id);
    setForm(toForm(p));
    setFormError('');
    setFormOpen(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = properties.filter((p) => {
      if (q && !`${p.title} ${p.location.locality} ${p.location.city} ${p.id}`.toLowerCase().includes(q)) return false;
      if (publishFilter !== 'all' && (p.publishStatus ?? 'published') !== publishFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (listingFilter !== 'all' && p.listingType !== listingFilter) return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      switch (sort) {
        case 'price-asc':
          return a.price - b.price;
        case 'price-desc':
          return b.price - a.price;
        case 'title':
          return a.title.localeCompare(b.title);
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
    return list;
  }, [properties, search, publishFilter, statusFilter, listingFilter, sort]);

  useEffect(() => setPage(1), [search, publishFilter, statusFilter, listingFilter, sort]);

  /** Run one update; report success only after the database confirmed it. */
  const patch = async (p: Property, updates: Partial<Property>, okMessage: string) => {
    setBusyId(p.id);
    try {
      await supabaseService.updateProperty(p.id, updates);
      addToast(okMessage, 'success');
      reload();
      void propertyService.refresh().catch((e) => console.warn('Public catalogue refresh failed', e));
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      try {
        urls.push(await supabaseService.uploadPropertyImage(file));
      } catch (e) {
        addToast(`${file.name}: ${e instanceof Error ? e.message : 'upload failed'}`, 'error');
      }
    }
    if (urls.length) {
      setForm((f) => ({ ...f, images: [...f.images, ...urls] }));
      addToast(`Uploaded ${urls.length} image${urls.length > 1 ? 's' : ''}.`, 'success');
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const removeImage = (idx: number) => setForm((f) => ({ ...f, images: f.images.filter((_, i) => i !== idx) }));
  const makeCover = (idx: number) =>
    setForm((f) => {
      const imgs = [...f.images];
      const [picked] = imgs.splice(idx, 1);
      return { ...f, images: [picked, ...imgs] };
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate(form);
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError('');
    const price = Number(form.price);
    const agent = agents.find((a) => a.id === form.agentId);
    const isLand = LAND.includes(form.category);
    const payload: Omit<Property, 'id' | 'createdAt'> = {
      title: form.title.trim(),
      description: form.description.trim(),
      price,
      priceFormatted: formatPrice(price, form.listingType === 'rent' ? 'monthly' : 'total'),
      priceUnit: form.listingType === 'rent' ? 'monthly' : 'total',
      listingType: form.listingType,
      propertyType: form.category,
      category: form.category,
      location: {
        city: form.city.trim(),
        state: 'Telangana',
        locality: form.locality.trim(),
        address: form.address.trim(),
        lat: num(form.lat),
        lng: num(form.lng),
      },
      bedrooms: isLand ? undefined : num(form.bedrooms),
      bathrooms: isLand ? undefined : num(form.bathrooms),
      area: Number(form.area),
      areaUnit: form.areaUnit,
      builtUpArea: num(form.builtUpArea),
      plotArea: num(form.plotArea),
      facing: (form.facing || undefined) as FacingType | undefined,
      floor: isLand ? undefined : num(form.floor),
      totalFloors: isLand ? undefined : num(form.totalFloors),
      furnishing: (form.furnishing || undefined) as FurnishingType | undefined,
      parking: num(form.parking),
      amenities: form.amenities.split(',').map((a) => a.trim()).filter(Boolean),
      images: form.images,
      coverImage: form.images[0],
      isVerified: form.isVerified,
      isFeatured: form.isFeatured,
      isPremium: form.isPremium,
      isNew: true,
      agent: agent ?? { id: '', name: '', phone: '', email: '', photo: '', isVerified: false },
      status: form.status,
      publishStatus: form.publishStatus,
      deposit: form.listingType === 'rent' ? num(form.deposit) : undefined,
    };
    setSaving(true);
    try {
      if (editingId) {
        // isNew is not reset on edit
        const { isNew: _ignored, ...rest } = payload;
        await supabaseService.updateProperty(editingId, rest);
        addToast('Property updated.', 'success');
      } else {
        await supabaseService.createProperty(payload);
        addToast('Property created.', 'success');
      }
      setFormOpen(false);
      reload();
      void propertyService.refresh().catch((err) => console.warn('Public catalogue refresh failed', err));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save the property.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await supabaseService.deleteProperty(deleteTarget.id);
      addToast('Property deleted.', 'success');
      setDeleteTarget(null);
      reload();
      void propertyService.refresh().catch((e) => console.warn('Public catalogue refresh failed', e));
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const confirmReject = async () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      addToast('Please give a reason so the owner knows what to fix.', 'error');
      return;
    }
    await patch(rejectTarget, { publishStatus: 'rejected', rejectionReason: rejectReason.trim() }, 'Property rejected.');
    setRejectTarget(null);
    setRejectReason('');
  };

  if (loading) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? 'Could not load properties.'} onRetry={reload} />;

  const iconBtn = 'p-1.5 rounded-md hover:bg-neutral-100 text-charcoal/70 hover:text-forest disabled:opacity-40 cursor-pointer';
  const isLand = LAND.includes(form.category);

  return (
    <div>
      <PageHeader
        title="Properties"
        subtitle={`${filtered.length} of ${properties.length} properties`}
        actions={
          <Button variant="primary" size="sm" onClick={openNew} leftIcon={<PlusCircle className="w-4 h-4" />}>
            Add property
          </Button>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 p-4 border-b border-neutral-100">
          <SearchBox value={search} onChange={setSearch} placeholder="Search title, locality, ID…" />
          <FilterSelect
            label="Publish status"
            value={publishFilter}
            onChange={setPublishFilter}
            options={[
              { value: 'all', label: 'All publish states' },
              { value: 'published', label: 'Published' },
              { value: 'pending', label: 'Pending approval' },
              { value: 'draft', label: 'Draft' },
              { value: 'rejected', label: 'Rejected' },
            ]}
          />
          <FilterSelect
            label="Availability"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All availability' },
              { value: 'available', label: 'Available' },
              { value: 'sold', label: 'Sold' },
              { value: 'rented', label: 'Rented' },
            ]}
          />
          <FilterSelect
            label="Listing type"
            value={listingFilter}
            onChange={setListingFilter}
            options={[
              { value: 'all', label: 'Sale & rent' },
              { value: 'sale', label: 'For sale' },
              { value: 'rent', label: 'For rent' },
            ]}
          />
          <FilterSelect
            label="Sort"
            value={sort}
            onChange={(v) => setSort(v as SortKey)}
            options={[
              { value: 'newest', label: 'Newest first' },
              { value: 'price-asc', label: 'Price: low to high' },
              { value: 'price-desc', label: 'Price: high to low' },
              { value: 'title', label: 'Title A–Z' },
            ]}
          />
        </div>

        <Table
          head={['Property', 'Price', 'Type', 'Publish', 'Availability', 'Flags', 'Actions']}
          isEmpty={filtered.length === 0}
          empty="No properties match your filters."
        >
          {paginate(filtered, page, PAGE_SIZE).map((p) => {
            const ps = p.publishStatus ?? 'published';
            const busy = busyId === p.id;
            return (
              <tr key={p.id} className="hover:bg-neutral-50/60">
                <Td>
                  <div className="flex items-center gap-3 min-w-56">
                    <img src={p.coverImage} alt="" className="w-14 h-11 rounded-md object-cover bg-neutral-100 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-medium truncate max-w-64">{p.title}</div>
                      <div className="text-xs text-mutedGray truncate">
                        {p.location.locality}, {p.location.city}
                      </div>
                    </div>
                  </div>
                </Td>
                <Td className="whitespace-nowrap tabular-nums">{p.priceFormatted}</Td>
                <Td className="capitalize">{p.listingType}</Td>
                <Td>
                  <Pill tone={statusTone(ps)}>{ps}</Pill>
                </Td>
                <Td>
                  <select
                    value={p.status}
                    disabled={busy}
                    aria-label={`Availability of ${p.title}`}
                    onChange={(e) => patch(p, { status: e.target.value as Property['status'] }, `Marked as ${e.target.value}.`)}
                    className="text-xs rounded-md border border-neutral-200 px-1.5 py-1 bg-white capitalize"
                  >
                    <option value="available">available</option>
                    <option value="sold">sold</option>
                    <option value="rented">rented</option>
                  </select>
                </Td>
                <Td>
                  <div className="flex gap-1">
                    <button
                      title={p.isFeatured ? 'Remove featured' : 'Mark featured'}
                      disabled={busy}
                      onClick={() => patch(p, { isFeatured: !p.isFeatured }, p.isFeatured ? 'Removed from featured.' : 'Marked as featured.')}
                      className={`${iconBtn} ${p.isFeatured ? '!text-amber-600 bg-amber-50' : ''}`}
                      aria-pressed={p.isFeatured}
                      aria-label="Toggle featured"
                    >
                      <Star className="w-4 h-4" />
                    </button>
                    <button
                      title={p.isPremium ? 'Remove premium' : 'Mark premium'}
                      disabled={busy}
                      onClick={() => patch(p, { isPremium: !p.isPremium }, p.isPremium ? 'Removed premium.' : 'Marked as premium.')}
                      className={`${iconBtn} ${p.isPremium ? '!text-purple-600 bg-purple-50' : ''}`}
                      aria-pressed={p.isPremium}
                      aria-label="Toggle premium"
                    >
                      <Crown className="w-4 h-4" />
                    </button>
                    <button
                      title={p.isVerified ? 'Remove verified' : 'Mark verified'}
                      disabled={busy}
                      onClick={() => patch(p, { isVerified: !p.isVerified }, p.isVerified ? 'Verification removed.' : 'Marked as verified.')}
                      className={`${iconBtn} ${p.isVerified ? '!text-emerald-600 bg-emerald-50' : ''}`}
                      aria-pressed={p.isVerified}
                      aria-label="Toggle verified"
                    >
                      <BadgeCheck className="w-4 h-4" />
                    </button>
                  </div>
                </Td>
                <Td>
                  <div className="flex items-center gap-0.5">
                    {ps === 'pending' && (
                      <>
                        <button
                          title="Approve & publish"
                          aria-label="Approve and publish"
                          disabled={busy}
                          onClick={() => patch(p, { publishStatus: 'published', rejectionReason: '' }, 'Property approved and published.')}
                          className={`${iconBtn} !text-emerald-600`}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          title="Reject"
                          aria-label="Reject"
                          disabled={busy}
                          onClick={() => setRejectTarget(p)}
                          className={`${iconBtn} !text-red-600`}
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    {ps === 'published' && (
                      <button
                        title="Unpublish"
                        aria-label="Unpublish"
                        disabled={busy}
                        onClick={() => patch(p, { publishStatus: 'draft' }, 'Property unpublished.')}
                        className={iconBtn}
                      >
                        <EyeOff className="w-4 h-4" />
                      </button>
                    )}
                    {(ps === 'draft' || ps === 'rejected') && (
                      <button
                        title="Publish"
                        aria-label="Publish"
                        disabled={busy}
                        onClick={() => patch(p, { publishStatus: 'published', rejectionReason: '' }, 'Property published.')}
                        className={`${iconBtn} !text-emerald-600`}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    )}
                    <Link to={`/property/${p.id}`} target="_blank" title="View on website" aria-label="View on website" className={iconBtn}>
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                    <button title="Edit" aria-label="Edit" onClick={() => openEdit(p)} className={iconBtn}>
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button title="Delete" aria-label="Delete" onClick={() => setDeleteTarget(p)} className={`${iconBtn} !text-red-600`}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </Td>
              </tr>
            );
          })}
        </Table>
        <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
      </Card>

      {/* Add / edit form */}
      <Modal isOpen={formOpen} onClose={() => !saving && setFormOpen(false)} title={editingId ? 'Edit property' : 'Add property'} size="xl">
        <form onSubmit={handleSave} className="space-y-5" noValidate>
          {formError && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {formError}
            </div>
          )}

          <Input label="Title *" value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={140} />
          <Textarea label="Description *" rows={4} value={form.description} onChange={(e) => set('description', e.target.value)} />

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Select label="Listing type" value={form.listingType} onChange={(e) => set('listingType', e.target.value as 'sale' | 'rent')}>
              <option value="sale">For sale</option>
              <option value="rent">For rent</option>
            </Select>
            <Select label="Category" value={form.category} onChange={(e) => set('category', e.target.value as PropertyCategory)}>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
            <Input
              label={form.listingType === 'rent' ? 'Rent per month (₹) *' : 'Price (₹) *'}
              type="number"
              min={0}
              value={form.price}
              onChange={(e) => set('price', e.target.value)}
            />
            {form.listingType === 'rent' && <Input label="Deposit (₹)" type="number" min={0} value={form.deposit} onChange={(e) => set('deposit', e.target.value)} />}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Input label="Area *" type="number" min={0} value={form.area} onChange={(e) => set('area', e.target.value)} />
            <Select label="Area unit" value={form.areaUnit} onChange={(e) => set('areaUnit', e.target.value as Property['areaUnit'])}>
              <option value="sqft">sq.ft</option>
              <option value="sqyd">sq.yd</option>
              <option value="acres">acres</option>
              <option value="guntas">guntas</option>
            </Select>
            <Input label="Built-up area" type="number" min={0} value={form.builtUpArea} onChange={(e) => set('builtUpArea', e.target.value)} />
            <Input label="Plot area" type="number" min={0} value={form.plotArea} onChange={(e) => set('plotArea', e.target.value)} />
          </div>

          {!isLand && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <Input label="Bedrooms" type="number" min={0} value={form.bedrooms} onChange={(e) => set('bedrooms', e.target.value)} />
              <Input label="Bathrooms" type="number" min={0} value={form.bathrooms} onChange={(e) => set('bathrooms', e.target.value)} />
              <Input label="Floor" type="number" min={0} value={form.floor} onChange={(e) => set('floor', e.target.value)} />
              <Input label="Total floors" type="number" min={0} value={form.totalFloors} onChange={(e) => set('totalFloors', e.target.value)} />
              <Select label="Furnishing" value={form.furnishing} onChange={(e) => set('furnishing', e.target.value)}>
                <option value="">—</option>
                {FURNISHING.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Select label="Facing" value={form.facing} onChange={(e) => set('facing', e.target.value)}>
              <option value="">—</option>
              {FACINGS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </Select>
            <Input label="Parking spaces" type="number" min={0} value={form.parking} onChange={(e) => set('parking', e.target.value)} />
            <div className="col-span-2">
              <Input label="Amenities (comma separated)" value={form.amenities} onChange={(e) => set('amenities', e.target.value)} placeholder="Borewell, CCTV, Power backup" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input label="Address *" value={form.address} onChange={(e) => set('address', e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-charcoal/80 block mb-1.5" htmlFor="loc-select">
                  Locality *
                </label>
                <input
                  id="loc-select"
                  list="locality-options"
                  value={form.locality}
                  onChange={(e) => set('locality', e.target.value)}
                  className="w-full bg-white border border-neutral-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-forest focus:ring-2 focus:ring-forest/10"
                />
                <datalist id="locality-options">
                  {localities.map((l) => (
                    <option key={l.slug} value={l.name} />
                  ))}
                </datalist>
              </div>
              <Input label="City *" value={form.city} onChange={(e) => set('city', e.target.value)} />
            </div>
            <Input label="Latitude" value={form.lat} onChange={(e) => set('lat', e.target.value)} placeholder="18.8208" />
            <Input label="Longitude" value={form.lng} onChange={(e) => set('lng', e.target.value)} placeholder="78.7118" />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Select label="Assigned agent" value={form.agentId} onChange={(e) => set('agentId', e.target.value)}>
              <option value="">Unassigned</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            <Select label="Availability" value={form.status} onChange={(e) => set('status', e.target.value as Property['status'])}>
              <option value="available">Available</option>
              <option value="sold">Sold</option>
              <option value="rented">Rented</option>
            </Select>
            <Select label="Publish status" value={form.publishStatus} onChange={(e) => set('publishStatus', e.target.value as PublishStatus)}>
              <option value="published">Published</option>
              <option value="pending">Pending approval</option>
              <option value="draft">Draft</option>
              <option value="rejected">Rejected</option>
            </Select>
          </div>

          <div className="flex flex-wrap gap-5 text-sm">
            {([
              ['isFeatured', 'Featured', Sparkles],
              ['isPremium', 'Premium', Crown],
              ['isVerified', 'Verified', BadgeCheck],
            ] as const).map(([key, label, Icon]) => (
              <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form[key]} onChange={(e) => set(key, e.target.checked)} className="rounded text-forest" />
                <Icon className="w-4 h-4 text-gold" /> {label}
              </label>
            ))}
          </div>

          {/* Gallery */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-charcoal/80">Gallery * (first image is the cover)</span>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest hover:text-gold disabled:opacity-50 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" /> {uploading ? 'Uploading…' : 'Upload images'}
              </button>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => handleUpload(e.target.files)} />
            </div>
            {form.images.length === 0 ? (
              <div className="rounded-lg border border-dashed border-neutral-300 py-8 text-center text-xs text-mutedGray">
                No images yet. JPG, PNG or WebP, up to 5 MB each.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {form.images.map((src, i) => (
                  <div key={src + i} className="relative group aspect-[4/3] rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100">
                    <img src={src} alt={`Gallery ${i + 1}`} className="w-full h-full object-cover" />
                    {i === 0 && <span className="absolute top-1 left-1 text-[10px] bg-gold text-white px-1.5 py-0.5 rounded">Cover</span>}
                    <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/55 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition p-1">
                      {i !== 0 ? (
                        <button type="button" onClick={() => makeCover(i)} className="text-[10px] text-white px-1 cursor-pointer">
                          Set cover
                        </button>
                      ) : (
                        <span />
                      )}
                      <button type="button" aria-label="Remove image" onClick={() => removeImage(i)} className="text-white cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
            <Button type="button" variant="secondary" size="sm" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving} disabled={uploading}>
              {editingId ? 'Save changes' : 'Create property'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete property"
        message={`Permanently delete “${deleteTarget?.title}”? Related inquiries, visits and saved entries for it will also be removed. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal isOpen={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} title="Reject property" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-charcoal/80">Tell the owner why “{rejectTarget?.title}” was rejected.</p>
          <Textarea label="Reason" rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={confirmReject} className="!bg-red-600 hover:!bg-red-700">
              Reject
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminProperties;
