import React from 'react';
import { Link } from 'react-router-dom';
import { Building, CheckCircle2, Clock, MessageSquare, Calendar, Heart, PlusCircle } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { propertyService } from '../../services/propertyService';
import { useAuth } from '../../context/AuthContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useAsync } from '../../hooks/useAsync';
import { EmptyBlock, ErrorBlock, LoadingBlock, StatusPill } from '../../components/common/AsyncState';
import Button from '../../components/ui/Button';

export const DashboardOverview: React.FC = () => {
  const { user } = useAuth();
  const { favorites } = useFavorites();

  const { data, loading, error, reload } = useAsync(async () => {
    const [myProps, inquiries, visits] = await Promise.all([
      supabaseService.getMyProperties(),
      supabaseService.getMyInquiries(),
      supabaseService.getMyVisits(),
    ]);
    return { myProps, inquiries, visits };
  }, []);

  if (loading) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? 'Could not load your dashboard.'} onRetry={reload} />;

  const { myProps, inquiries, visits } = data;
  const published = myProps.filter((p) => p.publishStatus === 'published').length;
  const pending = myProps.filter((p) => p.publishStatus === 'pending').length;
  const upcoming = visits.filter((v) => ['pending', 'approved', 'scheduled'].includes(v.status));

  const stats = [
    { label: 'My Listings', count: myProps.length, icon: <Building className="w-5 h-5 text-forest" /> },
    { label: 'Published', count: published, icon: <CheckCircle2 className="w-5 h-5 text-emerald-600" /> },
    { label: 'Pending Approval', count: pending, icon: <Clock className="w-5 h-5 text-amber-600" /> },
    { label: 'My Inquiries', count: inquiries.length, icon: <MessageSquare className="w-5 h-5 text-blue-600" /> },
    { label: 'Upcoming Visits', count: upcoming.length, icon: <Calendar className="w-5 h-5 text-purple-600" /> },
    { label: 'Saved', count: favorites.length, icon: <Heart className="w-5 h-5 text-rose-600" /> },
  ];

  const title = (id: string) => propertyService.getPropertyById(id)?.title ?? 'Property';

  return (
    <div className="space-y-8">
      <div className="bg-gradient-to-r from-forest to-forest-900 rounded-3xl p-6 sm:p-8 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-card">
        <div>
          <span className="text-xs uppercase tracking-widest text-gold font-bold block mb-1">Overview</span>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold">
            Welcome{user?.name && user.name !== 'Member' ? `, ${user.name.split(' ')[0]}` : ''}
          </h2>
          <p className="text-xs sm:text-sm text-ivory-300 font-light mt-1">
            Track inquiries, saved properties and upcoming site visits.
          </p>
        </div>
        <Button to="/sell" variant="gold" size="md" leftIcon={<PlusCircle className="w-4 h-4" />} className="shrink-0">
          List a Property
        </Button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {stats.map((st) => (
          <div key={st.label} className="bg-white rounded-2xl p-4 border border-neutral-200/80 shadow-subtle">
            <div className="p-2 rounded-xl bg-ivory-100 w-fit mb-3">{st.icon}</div>
            <div className="text-2xl font-bold text-forest">{st.count}</div>
            <h4 className="text-xs font-semibold text-charcoal mt-0.5">{st.label}</h4>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl p-6 border border-neutral-200/80 shadow-subtle space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
            <h3 className="font-serif text-lg font-bold text-forest">Recent Inquiries</h3>
            <Link to="/dashboard/inquiries" className="text-xs font-bold text-forest hover:text-gold">
              View all &rarr;
            </Link>
          </div>
          {inquiries.length === 0 ? (
            <EmptyBlock title="No inquiries yet" hint="Use “Send Inquiry” on a property page." />
          ) : (
            inquiries.slice(0, 3).map((inq) => (
              <div key={inq.id} className="p-3.5 rounded-xl bg-ivory-100 border border-neutral-200/60 space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-bold text-forest truncate">{title(inq.propertyId)}</span>
                  <StatusPill status={inq.status} />
                </div>
                <p className="text-xs text-charcoal/80 line-clamp-2 font-light">“{inq.message}”</p>
              </div>
            ))
          )}
        </div>

        <div className="bg-white rounded-3xl p-6 border border-neutral-200/80 shadow-subtle space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
            <h3 className="font-serif text-lg font-bold text-forest">Upcoming Visits</h3>
            <Link to="/dashboard/visits" className="text-xs font-bold text-forest hover:text-gold">
              View all &rarr;
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <EmptyBlock title="No upcoming visits" hint="Book a visit from any property page." />
          ) : (
            upcoming.slice(0, 3).map((v) => (
              <div key={v.id} className="p-3.5 rounded-xl bg-ivory-100 border border-neutral-200/60 space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-bold text-forest truncate">{title(v.propertyId)}</span>
                  <StatusPill status={v.status} />
                </div>
                <div className="text-xs text-charcoal flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-forest" />
                  {v.scheduledDate} • {v.scheduledTime}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default DashboardOverview;
