import React from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';
import { Card, PageHeader, Pill, Table, Td, statusTone } from '../../components/admin/kit';
import Button from '../../components/ui/Button';
import type { AgentContext } from './AgentLayout';

export const AgentListings: React.FC = () => {
  const { agent } = useOutletContext<AgentContext>();
  const { data, loading, error, reload } = useAsync(() => supabaseService.getAgentProperties(agent.id), [agent.id]);

  if (loading) return <LoadingBlock />;
  if (error) return <ErrorBlock message={error} onRetry={reload} />;
  const list = data ?? [];

  return (
    <div>
      <PageHeader
        title="My listings"
        subtitle="Listings you add are reviewed by an administrator before they appear on the website."
        actions={<Button to="/sell" variant="primary" size="sm" leftIcon={<PlusCircle className="w-4 h-4" />}>Add listing</Button>}
      />
      <Card>
        <Table head={['Property', 'Price', 'Publish status', 'Availability']} isEmpty={list.length === 0} empty="No listings yet.">
          {list.map((p) => {
            const ps = p.publishStatus ?? 'published';
            return (
              <tr key={p.id} className="hover:bg-neutral-50/60">
                <Td>
                  <div className="flex items-center gap-3 min-w-56">
                    {p.coverImage && <img src={p.coverImage} alt="" className="w-14 h-11 rounded-md object-cover bg-neutral-100 shrink-0" />}
                    <div className="min-w-0">
                      {ps === 'published' ? <Link to={`/property/${p.id}`} className="font-medium hover:text-forest truncate block max-w-64">{p.title}</Link> : <div className="font-medium truncate max-w-64">{p.title}</div>}
                      <div className="text-xs text-mutedGray">{p.location.locality}, {p.location.city}</div>
                      {ps === 'rejected' && p.rejectionReason && <div className="text-xs text-red-600 mt-0.5">Rejected: {p.rejectionReason}</div>}
                    </div>
                  </div>
                </Td>
                <Td className="whitespace-nowrap">{p.priceFormatted}</Td>
                <Td><Pill tone={statusTone(ps)}>{ps}</Pill></Td>
                <Td className="capitalize">{p.status}</Td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </div>
  );
};

export default AgentListings;
