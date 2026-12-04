import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, ShieldAlert, UserCheck, UserX } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { AdminUserRow, User } from '../../types/property';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import {
  Card, ConfirmDialog, FilterSelect, PageHeader, Pagination, Pill, SearchBox, Table, Td, formatDate, formatDateTime, paginate,
} from '../../components/admin/kit';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';

const PAGE_SIZE = 10;
type EditableRole = Exclude<User['role'], 'admin'>;

export const AdminUsers: React.FC = () => {
  const { user: me } = useAuth();
  const { addToast } = useToast();
  const { data, loading, error, reload } = useAsync(() => supabaseService.getAdminUsers(), []);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [active, setActive] = useState('all');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toggle, setToggle] = useState<AdminUserRow | null>(null);
  const [edit, setEdit] = useState<AdminUserRow | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const users = data ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (q && !`${u.name} ${u.email} ${u.phone}`.toLowerCase().includes(q)) return false;
      if (role !== 'all' && u.role !== role) return false;
      if (active !== 'all' && String(u.isActive) !== active) return false;
      return true;
    });
  }, [users, search, role, active]);
  useEffect(() => setPage(1), [search, role, active]);

  const changeRole = async (u: AdminUserRow, next: EditableRole) => {
    setBusyId(u.id);
    try {
      await supabaseService.setUserRole(u.id, next);
      addToast(`Role changed to ${next}.`, 'success');
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not change role.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmToggle = async () => {
    if (!toggle) return;
    setBusyId(toggle.id);
    try {
      await supabaseService.setUserActive(toggle.id, !toggle.isActive);
      addToast(toggle.isActive ? 'User disabled.' : 'User enabled.', 'success');
      setToggle(null);
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not update user.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setSaving(true);
    try {
      await supabaseService.updateUserProfile(edit.id, { name: name.trim(), phone: phone.trim() });
      addToast('Profile updated.', 'success');
      setEdit(null);
      reload();
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Could not update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorBlock message={error} onRetry={reload} />;

  return (
    <div>
      <PageHeader title="Users" subtitle={`${filtered.length} of ${users.length} accounts`} />
      <div className="mb-4 flex items-start gap-2 text-xs text-charcoal/80 bg-amber-50 border border-amber-200 rounded-lg p-3">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        Administrator access cannot be granted from this screen. Admin accounts are created directly in the database (see supabase/README.md).
      </div>
      <Card>
        <div className="flex flex-wrap gap-2 p-4 border-b border-neutral-100">
          <SearchBox value={search} onChange={setSearch} placeholder="Search name, email, phone…" />
          <FilterSelect label="Role" value={role} onChange={setRole} options={[
            { value: 'all', label: 'All roles' }, { value: 'buyer', label: 'Buyer' }, { value: 'seller', label: 'Seller' },
            { value: 'agent', label: 'Agent' }, { value: 'admin', label: 'Admin' },
          ]} />
          <FilterSelect label="Account status" value={active} onChange={setActive} options={[
            { value: 'all', label: 'All accounts' }, { value: 'true', label: 'Active' }, { value: 'false', label: 'Disabled' },
          ]} />
        </div>
        <Table head={['User', 'Role', 'Status', 'Activity', 'Joined', 'Last sign-in', 'Actions']} isEmpty={filtered.length === 0} empty="No users found.">
          {paginate(filtered, page, PAGE_SIZE).map((u) => {
            const isSelf = u.id === me?.id;
            const locked = u.role === 'admin' || isSelf;
            return (
              <tr key={u.id} className="hover:bg-neutral-50/60">
                <Td>
                  <div className="min-w-48">
                    <div className="font-medium">{u.name || '—'}{isSelf && <span className="text-xs text-mutedGray"> (you)</span>}</div>
                    <div className="text-xs text-mutedGray">{u.email || u.phone || 'No contact'}</div>
                  </div>
                </Td>
                <Td>
                  {locked ? (
                    <Pill tone={u.role === 'admin' ? 'gold' : 'gray'}>{u.role}</Pill>
                  ) : (
                    <select value={u.role} disabled={busyId === u.id} aria-label={`Role of ${u.name || u.email}`}
                      onChange={(e) => changeRole(u, e.target.value as EditableRole)}
                      className="text-xs rounded-md border border-neutral-200 px-1.5 py-1 bg-white capitalize">
                      <option value="buyer">buyer</option><option value="seller">seller</option><option value="agent">agent</option>
                    </select>
                  )}
                </Td>
                <Td><Pill tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'active' : 'disabled'}</Pill></Td>
                <Td className="text-xs text-mutedGray whitespace-nowrap">{u.inquiryCount} inquiries · {u.visitCount} visits · {u.savedCount} saved</Td>
                <Td className="text-xs whitespace-nowrap">{formatDate(u.createdAt)}</Td>
                <Td className="text-xs whitespace-nowrap">{u.lastSignInAt ? formatDateTime(u.lastSignInAt) : '—'}</Td>
                <Td>
                  <div className="flex gap-1">
                    <button aria-label="Edit profile" title="Edit profile" onClick={() => { setEdit(u); setName(u.name); setPhone(u.phone); }}
                      className="p-1.5 rounded-md hover:bg-neutral-100 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                    {!locked && (
                      <button aria-label={u.isActive ? 'Disable user' : 'Enable user'} title={u.isActive ? 'Disable user' : 'Enable user'}
                        onClick={() => setToggle(u)} className={`p-1.5 rounded-md hover:bg-neutral-100 cursor-pointer ${u.isActive ? 'text-red-600' : 'text-emerald-600'}`}>
                        {u.isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                      </button>
                    )}
                  </div>
                </Td>
              </tr>
            );
          })}
        </Table>
        <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
      </Card>

      <ConfirmDialog open={Boolean(toggle)} title={toggle?.isActive ? 'Disable user' : 'Enable user'}
        message={toggle?.isActive ? `Disable ${toggle?.name || toggle?.email}? They will be signed out and blocked from signing in.` : `Re-enable ${toggle?.name || toggle?.email}?`}
        confirmLabel={toggle?.isActive ? 'Disable' : 'Enable'} danger={toggle?.isActive} busy={busyId === toggle?.id}
        onConfirm={confirmToggle} onCancel={() => setToggle(null)} />

      <Modal isOpen={Boolean(edit)} onClose={() => setEdit(null)} title="Edit profile" size="sm">
        <form onSubmit={saveEdit} className="space-y-4">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91XXXXXXXXXX" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => setEdit(null)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" isLoading={saving}>Save</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AdminUsers;
