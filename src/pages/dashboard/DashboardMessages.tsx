import React from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { propertyService } from '../../services/propertyService';
import { useAsync } from '../../hooks/useAsync';
import { EmptyBlock, ErrorBlock, LoadingBlock, StatusPill } from '../../components/common/AsyncState';
import { generateCallLink, generateWhatsAppLink, getTimeAgo } from '../../utils/format';

/** Conversations = your inquiries with the listing agent's contact options. */
export const DashboardMessages: React.FC = () => {
  const { data, loading, error, reload } = useAsync(async () => {
    const [inquiries, agents] = await Promise.all([supabaseService.getMyInquiries(), supabaseService.getAgents()]);
    return { inquiries, agents };
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-forest">Messages</h2>
        <p className="text-xs text-mutedGray mt-0.5">Your conversations with listing agents, based on your inquiries.</p>
      </div>

      {loading && <LoadingBlock />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && data.inquiries.length === 0 && <EmptyBlock title="No conversations yet" hint="Send an inquiry from a property page to start one." />}
      {data &&
        data.inquiries.map((inq) => {
          const prop = propertyService.getPropertyById(inq.propertyId);
          const agent = data.agents.find((a) => a.id === (inq.agentId ?? prop?.agent.id));
          return (
            <div key={inq.id} className="bg-white rounded-2xl p-5 border border-neutral-200/80 shadow-subtle space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-sm text-forest truncate">{prop?.title ?? 'Property'}</div>
                  <div className="text-[11px] text-mutedGray">
                    {agent ? `Agent: ${agent.name}` : 'Agent not assigned'} • {getTimeAgo(inq.createdAt)}
                  </div>
                </div>
                <StatusPill status={inq.status} />
              </div>
              <p className="text-xs text-charcoal/80 bg-ivory-100 rounded-xl p-3 font-light">You: {inq.message}</p>
              {agent?.phone && (
                <div className="flex flex-wrap gap-2">
                  <a href={generateCallLink(agent.phone)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest text-white text-xs font-semibold">
                    <Phone className="w-3.5 h-3.5" /> Call
                  </a>
                  <a
                    href={generateWhatsAppLink(agent.phone, `Hello, regarding "${prop?.title ?? 'your listing'}"`)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                  </a>
                </div>
              )}
            </div>
          );
        })}
    </div>
  );
};

export default DashboardMessages;
