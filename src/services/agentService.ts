import { AgentInfo, Property, Review } from '../types/property';
import { propertyService } from './propertyService';
import { supabase } from '../lib/supabase';
import { mapAgent } from '../lib/mappers';

export const agentService = {
  getAllAgents: (): AgentInfo[] => propertyService.getAgents(),

  getAgentById: (id: string): AgentInfo | undefined => propertyService.getAgents().find((a) => a.id === id),

  getAgentProperties: (agentId: string): Property[] =>
    propertyService.getAllProperties().filter((p) => p.agent.id === agentId),

  /** Approved reviews written about this agent's properties. */
  getAgentReviews: (agentId: string): Review[] => {
    const ids = new Set(agentService.getAgentProperties(agentId).map((p) => p.id));
    return propertyService.getReviews().filter((r) => ids.has(r.propertyId));
  },

  /** Phone/email are hidden from anonymous users by the database; signed-in users get them here. */
  async loadContact(agentId: string): Promise<AgentInfo | null> {
    const { data, error } = await supabase.from('agents').select('*').eq('id', agentId).maybeSingle();
    if (error) throw error;
    return data ? mapAgent(data) : null;
  },
};
