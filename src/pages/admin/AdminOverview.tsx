import React from 'react';
import { Link } from 'react-router-dom';
import {
  Building,
  Calendar,
  CheckCircle2,
  Clock,
  MessageSquare,
  PlusCircle,
  Star,
  UserCog,
  Users,
  XCircle,
  Home,
  KeyRound,
  Sparkles,
} from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, PageHeader, Pill, formatDate, formatDateTime, statusTone } from '../../components/admin/kit';
import { AdminStats } from '../../types/property';

const Stat: React.FC<{ label: string; value: number; icon: React.ReactNode; to?: string; tone?: string }> = ({
  label,
  value,
  icon,
  to,
  tone = 'text-forest bg-forest/10',
}) => {
  const body = (
    <div className="bg-white border border-neutral-200 rounded-xl p-4 shadow-sm hover:shadow transition h-full">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${tone}`}>{icon}</div>
      <div className="text-2xl font-bold text-charcoal tabular-nums">{value}</div>
      <div className="text-xs text-mutedGray mt-0.5">{label}</div>
    </div>
  );
  return to ? (
    <Link to={to} className="block">
      {body}
    </Link>
  ) : (
    body
  );
};

/** Minimal dependency-free bar chart. */
const BarChart: React.FC<{ data: { day: string; count: number }[]; color: string; label: string }> = ({ data, color, label }) => {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((s, d) => s + d.count, 0);
  return (
    <div>
      <div className="flex items-baseline justify-between mb-3">
        <span className="text-xs text-mutedGray">{label}</span>
        <span className="text-sm font-semibold tabular-nums">{total} total</span>
      </div>
      <svg viewBox={`0 0 ${data.length * 20} 80`} className="w-full h-28" role="img" aria-label={`${label}, last ${data.length} days, ${total} total`}>
        {data.map((d, i) => {
          const h = (d.count / max) * 70;
          return (
            <g key={d.day}>
              <title>{`${formatDate(d.day)}: ${d.count}`}</title>
              <rect x={i * 20 + 3} y={75 - h} width={14} height={Math.max(h, 1.5)} rx={2} fill={color} opacity={d.count === 0 ? 0.25 : 1} />
            </g>
          );
        })}
      </svg>
      <div className="flex justify-between text-[10px] text-mutedGray mt-1">
        <span>{data[0] ? formatDate(data[0].day) : ''}</span>
        <span>{data.length ? formatDate(data[data.length - 1].day) : ''}</span>
      </div>
    </div>
  );
};

export const AdminOverview: React.FC = () => {
  const { data, loading, error, reload } = useAsync(async () => {
    const [stats, props, users, inquiries, visits, activity] = await Promise.all([
      supabaseService.getAdminStats(),
      supabaseService.getProperties(),
      supabaseService.getAdminUsers(),
      supabaseService.getInquiries(),
      supabaseService.getVisits(),
      supabaseService.getActivityLog(8),
    ]);
    return { stats, props, users, inquiries, visits, activity };
  }, []);

  if (loading) return <LoadingBlock label="Loading live statistics…" />;
  if (error || !data) return <ErrorBlock message={error ?? 'Could not load the dashboard.'} onRetry={reload} />;

  const s: AdminStats = data.stats;
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = data.visits
    .filter((v) => ['pending', 'approved', 'scheduled'].includes(v.status) && v.scheduledDate >= today)
    .slice(0, 5);
  const titleOf = (id: string) => data.props.find((p) => p.id === id)?.title ?? id;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Live figures from your Supabase database."
        actions={
          <>
            <Link to="/admin/properties?new=1" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-forest text-white text-sm font-medium hover:bg-forest-900">
              <PlusCircle className="w-4 h-4" /> Add property
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 mb-3">
        <Stat label="Total properties" value={s.propertiesTotal} icon={<Building className="w-4 h-4" />} to="/admin/properties" />
        <Stat label="Available" value={s.propertiesAvailable} icon={<CheckCircle2 className="w-4 h-4" />} tone="text-emerald-700 bg-emerald-50" to="/admin/properties" />
        <Stat label="Sold" value={s.propertiesSold} icon={<Home className="w-4 h-4" />} tone="text-neutral-700 bg-neutral-100" to="/admin/properties" />
        <Stat label="Rented" value={s.propertiesRented} icon={<KeyRound className="w-4 h-4" />} tone="text-blue-700 bg-blue-50" to="/admin/properties" />
        <Stat label="Featured" value={s.propertiesFeatured} icon={<Sparkles className="w-4 h-4" />} tone="text-amber-700 bg-amber-50" to="/admin/properties" />
        <Stat label="Pending approval" value={s.propertiesPending} icon={<Clock className="w-4 h-4" />} tone="text-amber-700 bg-amber-50" to="/admin/properties?publish=pending" />
        <Stat label="Pending reviews" value={s.reviewsPending} icon={<Star className="w-4 h-4" />} tone="text-purple-700 bg-purple-50" to="/admin/reviews" />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 mb-6">
        <Stat label="Registered users" value={s.usersTotal} icon={<Users className="w-4 h-4" />} to="/admin/users" />
        <Stat label="Active users (30 days)" value={s.usersActive} icon={<Users className="w-4 h-4" />} tone="text-emerald-700 bg-emerald-50" to="/admin/users" />
        <Stat label="Agents" value={s.agentsTotal} icon={<UserCog className="w-4 h-4" />} to="/admin/agents" />
        <Stat label="Inquiries" value={s.inquiriesTotal} icon={<MessageSquare className="w-4 h-4" />} to="/admin/inquiries" />
        <Stat label="Pending inquiries" value={s.inquiriesPending} icon={<Clock className="w-4 h-4" />} tone="text-amber-700 bg-amber-50" to="/admin/inquiries?status=pending" />
        <Stat label="Scheduled visits" value={s.visitsScheduled} icon={<Calendar className="w-4 h-4" />} tone="text-purple-700 bg-purple-50" to="/admin/visits" />
        <Stat label="Completed / cancelled" value={s.visitsCompleted} icon={<XCircle className="w-4 h-4" />} tone="text-neutral-700 bg-neutral-100" to="/admin/visits" />
      </div>
      <p className="text-[11px] text-mutedGray -mt-4 mb-6">
        Completed visits: {s.visitsCompleted} • Cancelled or rejected visits: {s.visitsCancelled}
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        <Card title="Inquiries — last 14 days" className="p-0">
          <div className="p-5">
            <BarChart data={s.inquiriesByDay} color="#183D34" label="New inquiries per day" />
          </div>
        </Card>
        <Card title="New registrations — last 14 days">
          <div className="p-5">
            <BarChart data={s.usersByDay} color="#B79A68" label="New users per day" />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-5">
        <Card title="Recent properties" action={<Link to="/admin/properties" className="text-xs text-forest font-medium">View all</Link>}>
          <ul className="divide-y divide-neutral-100">
            {data.props.slice(0, 5).map((p) => (
              <li key={p.id} className="px-5 py-3 flex items-center gap-3">
                <img src={p.coverImage} alt="" className="w-12 h-10 rounded-md object-cover bg-neutral-100" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{p.title}</div>
                  <div className="text-xs text-mutedGray">{p.priceFormatted}</div>
                </div>
                <Pill tone={statusTone(p.publishStatus ?? 'published')}>{p.publishStatus ?? 'published'}</Pill>
              </li>
            ))}
            {data.props.length === 0 && <li className="px-5 py-8 text-sm text-mutedGray text-center">No properties yet.</li>}
          </ul>
        </Card>

        <Card title="Recent registrations" action={<Link to="/admin/users" className="text-xs text-forest font-medium">View all</Link>}>
          <ul className="divide-y divide-neutral-100">
            {data.users.slice(0, 5).map((u) => (
              <li key={u.id} className="px-5 py-3 flex items-center gap-3">
                <img src={u.photo} alt="" className="w-8 h-8 rounded-full object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{u.name}</div>
                  <div className="text-xs text-mutedGray truncate">{u.email || u.phone}</div>
                </div>
                <span className="text-[11px] text-mutedGray">{formatDate(u.createdAt)}</span>
              </li>
            ))}
            {data.users.length === 0 && <li className="px-5 py-8 text-sm text-mutedGray text-center">No users yet.</li>}
          </ul>
        </Card>

        <Card title="Recent inquiries" action={<Link to="/admin/inquiries" className="text-xs text-forest font-medium">View all</Link>}>
          <ul className="divide-y divide-neutral-100">
            {data.inquiries.slice(0, 5).map((i) => (
              <li key={i.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium truncate">{i.userName}</span>
                  <Pill tone={statusTone(i.status)}>{i.status}</Pill>
                </div>
                <div className="text-xs text-mutedGray truncate">{titleOf(i.propertyId)}</div>
              </li>
            ))}
            {data.inquiries.length === 0 && <li className="px-5 py-8 text-sm text-mutedGray text-center">No inquiries yet.</li>}
          </ul>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card title="Upcoming site visits" action={<Link to="/admin/visits" className="text-xs text-forest font-medium">View all</Link>}>
          <ul className="divide-y divide-neutral-100">
            {upcoming.map((v) => (
              <li key={v.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{titleOf(v.propertyId)}</div>
                  <div className="text-xs text-mutedGray">
                    {v.userName} • {formatDate(v.scheduledDate)} {v.scheduledTime}
                  </div>
                </div>
                <Pill tone={statusTone(v.status)}>{v.status}</Pill>
              </li>
            ))}
            {upcoming.length === 0 && <li className="px-5 py-8 text-sm text-mutedGray text-center">No upcoming visits.</li>}
          </ul>
        </Card>

        <Card title="Recent administrative activity">
          <ul className="divide-y divide-neutral-100">
            {data.activity.map((a) => (
              <li key={a.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm truncate">
                    <span className="font-medium capitalize">{a.action.toLowerCase()}</span> {a.entity.replace('_', ' ')}
                    {a.summary ? ` — ${a.summary}` : ''}
                  </div>
                </div>
                <span className="text-[11px] text-mutedGray whitespace-nowrap">{formatDateTime(a.createdAt)}</span>
              </li>
            ))}
            {data.activity.length === 0 && <li className="px-5 py-8 text-sm text-mutedGray text-center">No activity recorded yet.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
};

export default AdminOverview;
