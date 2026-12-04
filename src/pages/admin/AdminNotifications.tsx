import React, { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, FilterSelect, PageHeader, formatDateTime } from '../../components/admin/kit';
import Button from '../../components/ui/Button';

export const AdminNotifications: React.FC = () => {
  const { addToast } = useToast();
  const { data, loading, error, reload } = useAsync(() => supabaseService.getNotifications(), []);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);

  const list = (data ?? []).filter((n) => (filter === 'unread' ? !n.isRead : filter === 'all' ? true : n.type === filter));
  const unread = (data ?? []).filter((n) => !n.isRead).length;

  const markOne = async (id: string) => {
    try {
      await supabaseService.markNotificationAsRead(id);
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not update notification.', 'error');
    }
  };
  const markAll = async () => {
    setBusy(true);
    try {
      await supabaseService.markAllNotificationsAsRead();
      addToast('All notifications marked as read.', 'success');
      reload();
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not update notifications.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorBlock message={error} onRetry={reload} />;

  return (
    <div>
      <PageHeader title="Notifications" subtitle={`${unread} unread`}
        actions={<Button variant="secondary" size="sm" disabled={unread === 0} isLoading={busy} onClick={markAll} leftIcon={<CheckCheck className="w-4 h-4" />}>Mark all read</Button>} />
      <div className="mb-4">
        <FilterSelect label="Filter" value={filter} onChange={setFilter} options={[
          { value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }, { value: 'inquiry', label: 'Inquiries' },
          { value: 'visit', label: 'Visits' }, { value: 'listing', label: 'Listings' }, { value: 'registration', label: 'Registrations' },
        ]} />
      </div>
      {list.length === 0 ? (
        <EmptyBlock title="No notifications" hint="New inquiries, visit requests and submitted listings appear here." />
      ) : (
        <Card>
          <ul className="divide-y divide-neutral-100">
            {list.map((n) => (
              <li key={n.id} className={`flex gap-3 p-4 ${n.isRead ? '' : 'bg-forest/5'}`}>
                <Bell className={`w-4 h-4 mt-1 shrink-0 ${n.isRead ? 'text-mutedGray' : 'text-forest'}`} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{n.title}</div>
                  <p className="text-sm text-charcoal/80">{n.message}</p>
                  <div className="text-xs text-mutedGray mt-1">{formatDateTime(n.createdAt)}</div>
                </div>
                {!n.isRead && <button onClick={() => markOne(n.id)} className="text-xs text-forest underline self-start cursor-pointer">Mark read</button>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
};

export default AdminNotifications;
