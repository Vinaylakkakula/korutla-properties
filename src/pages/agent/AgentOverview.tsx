import React from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { supabaseService } from '../../services/supabaseService';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, PageHeader } from '../../components/admin/kit';
import type { AgentContext } from './AgentLayout';

export const AgentOverview: React.FC = () => {
  const { agent } = useOutletContext<AgentContext>();
  const { data, loading, error, reload } = useAsync(async () => {
    const [inquiries, visits, listings] = await Promise.all([
      supabaseService.getAgentInquiries(agent.id),
      supabaseService.getAgentVisits(agent.id),
      supabaseService.getAgentProperties(agent.id),
    ]);
    return { inquiries, visits, listings };
  }, [agent.id]);

  if (loading) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? 'Could not load your data.'} onRetry={reload} />;

  const today = new Date().toISOString().slice(0, 10);
  const stats = [
    { label: 'New inquiries', value: data.inquiries.filter((i) => i.status === 'pending').length, to: '/agent/inquiries' },
    { label: 'Visits awaiting approval', value: data.visits.filter((v) => v.status === 'pending').length, to: '/agent/visits' },
    { label: 'Upcoming approved visits', value: data.visits.filter((v) => v.status === 'approved' && v.scheduledDate >= today).length, to: '/agent/visits' },
    { label: 'My listings', value: data.listings.length, to: '/agent/listings' },
  ];

  return (
    <div>
      <PageHeader title={`Welcome, ${agent.name}`} subtitle="Only the inquiries, visits and listings assigned to you appear here." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <Link key={s.label} to={s.to}>
            <Card className="p-5 hover:border-forest transition-colors">
              <div className="text-3xl font-bold text-forest tabular-nums">{s.value}</div>
              <div className="text-xs text-mutedGray mt-1">{s.label}</div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
};

export default AgentOverview;
