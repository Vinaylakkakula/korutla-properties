/**
 * Central data-access layer. Every function talks to the real Supabase backend through
 * the official client and THROWS on failure — there is no localStorage fallback, no demo
 * data and no silent error swallowing. Callers show the error; they must not report success
 * unless the promise resolved.
 *
 * Authorization is enforced by Row Level Security in the database (see
 * supabase/migrations/001_secure_auth_and_rls.sql). Nothing here is a security boundary.
 */
import { supabase, toError, unwrap } from '../lib/supabase';
import {
  mapActivity,
  mapAdminUser,
  mapAgent,
  mapInquiry,
  mapLocality,
  mapNotification,
  mapProperty,
  mapReview,
  mapStats,
  mapVisit,
  propertyToRow,
} from '../lib/mappers';
import {
  ActivityLogEntry,
  AdminStats,
  AdminUserRow,
  AgentInfo,
  AgentNotification,
  Inquiry,
  Property,
  Review,
  User,
  Visit,
} from '../types/property';
import { LocalityInfo } from '../data/locations';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('Your session has expired. Please sign in again.');
  return data.user.id;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function agentToRow(a: Partial<AgentInfo>): Record<string, unknown> {
  const row: Record<string, unknown> = {
    name: a.name,
    phone: a.phone,
    email: a.email,
    photo: a.photo,
    is_verified: a.isVerified,
    experience: a.experience,
    languages: a.languages,
    areas_covered: a.areasCovered,
    about: a.about,
  };
  Object.keys(row).forEach((k) => row[k] === undefined && delete row[k]);
  return row;
}

export const supabaseService = {
  // ───────────────────────── Properties ─────────────────────────

  /** All properties visible to the caller (administrators: every status, incl. drafts). */
  async getProperties(): Promise<Property[]> {
    const rows = unwrap(
      await supabase.from('properties').select('*, agent:agents(*)').order('created_at', { ascending: false })
    );
    return (rows as any[]).map(mapProperty);
  },

  /** Properties created by the signed-in user (any publish status). */
  async getMyProperties(): Promise<Property[]> {
    const uid = await currentUserId();
    const rows = unwrap(
      await supabase
        .from('properties')
        .select('*, agent:agents(*)')
        .eq('created_by', uid)
        .order('created_at', { ascending: false })
    );
    return (rows as any[]).map(mapProperty);
  },

  /** Full detail row incl. street address, gallery and agent contact. Requires a signed-in user. */
  async getPropertyDetails(id: string): Promise<Property | null> {
    const { data, error } = await supabase.from('properties').select('*, agent:agents(*)').eq('id', id).maybeSingle();
    if (error) throw toError(error);
    return data ? mapProperty(data) : null;
  },

  async createProperty(property: Omit<Property, 'id' | 'createdAt'>): Promise<Property> {
    const row = propertyToRow(property);
    const created = unwrap(await supabase.from('properties').insert(row).select('*, agent:agents(*)').single());
    return mapProperty(created);
  },

  async updateProperty(id: string, updates: Partial<Property>): Promise<Property> {
    const row = propertyToRow(updates);
    if (Object.keys(row).length === 0) throw new Error('Nothing to update.');
    const { data, error } = await supabase
      .from('properties')
      .update(row)
      .eq('id', id)
      .select('*, agent:agents(*)');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Property was not updated. You may not have permission.');
    return mapProperty(data[0]);
  },

  async deleteProperty(id: string): Promise<void> {
    const { data, error } = await supabase.from('properties').delete().eq('id', id).select('id');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Property was not deleted. You may not have permission.');
  },

  /**
   * Upload one image to the property-images bucket.
   *  - folder "properties": administrators only
   *  - folder "submissions" / "agents": any signed-in user, stored under their own user id
   * Enforced by storage RLS (migrations 001 and 004), not by this code.
   */
  async uploadPropertyImage(file: File, folder: 'properties' | 'submissions' | 'agents' = 'properties'): Promise<string> {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) throw new Error('Only JPG, PNG or WebP images are allowed.');
    if (file.size > MAX_IMAGE_BYTES) throw new Error('Each image must be 5 MB or smaller.');
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const prefix = folder === 'properties' ? 'properties' : `${folder}/${await currentUserId()}`;
    const path = `${prefix}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('property-images').upload(path, file, {
      cacheControl: '31536000',
      upsert: false,
      contentType: file.type,
    });
    if (error) throw toError(error, 'Image upload failed.');
    return supabase.storage.from('property-images').getPublicUrl(path).data.publicUrl;
  },

  /** Best-effort removal of an uploaded image (only touches files in our own bucket). */
  async deletePropertyImage(publicUrl: string): Promise<void> {
    const marker = '/property-images/';
    const idx = publicUrl.indexOf(marker);
    if (idx === -1) return;
    const path = publicUrl.slice(idx + marker.length);
    const { error } = await supabase.storage.from('property-images').remove([path]);
    if (error) throw toError(error);
  },

  // ───────────────────────── Inquiries ─────────────────────────

  async submitInquiry(
    inquiry: Pick<Inquiry, 'propertyId' | 'userName' | 'userEmail' | 'userPhone' | 'message'>
  ): Promise<Inquiry> {
    const uid = await currentUserId();
    const row = unwrap(
      await supabase
        .from('inquiries')
        .insert({
          property_id: inquiry.propertyId,
          user_id: uid,
          user_name: inquiry.userName,
          user_email: inquiry.userEmail,
          user_phone: inquiry.userPhone,
          message: inquiry.message,
        })
        .select('*')
        .single()
    );
    return mapInquiry(row);
  },

  async getInquiries(): Promise<Inquiry[]> {
    const rows = unwrap(await supabase.from('inquiries').select('*').order('created_at', { ascending: false }));
    return (rows as any[]).map(mapInquiry);
  },

  async getMyInquiries(): Promise<Inquiry[]> {
    const uid = await currentUserId();
    const rows = unwrap(
      await supabase.from('inquiries').select('*').eq('user_id', uid).order('created_at', { ascending: false })
    );
    return (rows as any[]).map(mapInquiry);
  },

  async updateInquiry(
    id: string,
    patch: { status?: Inquiry['status']; adminNotes?: string; agentNotes?: string; followUpAt?: string | null; agentId?: string | null }
  ): Promise<Inquiry> {
    const row: Record<string, unknown> = {};
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.adminNotes !== undefined) row.admin_notes = patch.adminNotes;
    if (patch.agentNotes !== undefined) row.agent_notes = patch.agentNotes;
    if (patch.followUpAt !== undefined) row.follow_up_at = patch.followUpAt;
    if (patch.agentId !== undefined) row.agent_id = patch.agentId;
    const { data, error } = await supabase.from('inquiries').update(row).eq('id', id).select('*');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Inquiry was not updated. You may not have permission.');
    return mapInquiry(data[0]);
  },

  async updateInquiryStatus(id: string, status: Inquiry['status']): Promise<void> {
    await this.updateInquiry(id, { status });
  },

  async deleteInquiry(id: string): Promise<void> {
    const { data, error } = await supabase.from('inquiries').delete().eq('id', id).select('id');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Inquiry was not deleted. You may not have permission.');
  },

  // ───────────────────────── Visits ─────────────────────────

  async scheduleVisit(
    visit: Pick<Visit, 'propertyId' | 'userName' | 'userPhone' | 'scheduledDate' | 'scheduledTime' | 'notes'>
  ): Promise<Visit> {
    const uid = await currentUserId();
    const row = unwrap(
      await supabase
        .from('property_visits')
        .insert({
          property_id: visit.propertyId,
          user_id: uid,
          user_name: visit.userName,
          user_phone: visit.userPhone,
          scheduled_date: visit.scheduledDate,
          scheduled_time: visit.scheduledTime,
          notes: visit.notes ?? null,
        })
        .select('*')
        .single()
    );
    return mapVisit(row);
  },

  async getVisits(): Promise<Visit[]> {
    const rows = unwrap(
      await supabase.from('property_visits').select('*').order('scheduled_date', { ascending: true })
    );
    return (rows as any[]).map(mapVisit);
  },

  async getMyVisits(): Promise<Visit[]> {
    const uid = await currentUserId();
    const rows = unwrap(
      await supabase.from('property_visits').select('*').eq('user_id', uid).order('scheduled_date', { ascending: true })
    );
    return (rows as any[]).map(mapVisit);
  },

  async updateVisit(
    id: string,
    patch: { status?: Visit['status']; agentId?: string | null; adminNotes?: string; agentNotes?: string }
  ): Promise<Visit> {
    const row: Record<string, unknown> = {};
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.agentId !== undefined) row.agent_id = patch.agentId;
    if (patch.adminNotes !== undefined) row.admin_notes = patch.adminNotes;
    if (patch.agentNotes !== undefined) row.agent_notes = patch.agentNotes;
    const { data, error } = await supabase.from('property_visits').update(row).eq('id', id).select('*');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Visit was not updated. You may not have permission.');
    return mapVisit(data[0]);
  },

  async updateVisitStatus(id: string, status: Visit['status']): Promise<void> {
    await this.updateVisit(id, { status });
  },

  async deleteVisit(id: string): Promise<void> {
    const { data, error } = await supabase.from('property_visits').delete().eq('id', id).select('id');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Visit was not deleted. You may not have permission.');
  },

  // ───────────────────────── Agents (administration) ─────────────────────────

  /** Full agent records incl. phone/email (signed-in users only; anon gets no contact columns). */
  async getAgents(): Promise<AgentInfo[]> {
    const rows = unwrap(await supabase.from('agents').select('*').order('created_at', { ascending: true }));
    return (rows as any[]).map(mapAgent);
  },

  // ── Agent accounts ───────────────────────────────────────────────────────
  /** The agent record linked to the signed-in login (null when none). */
  async getMyAgent(): Promise<AgentInfo | null> {
    const uid = await currentUserId();
    const { data, error } = await supabase.from('agents').select('*').eq('user_id', uid).maybeSingle();
    if (error) throw toError(error);
    return data ? mapAgent(data) : null;
  },

  async getAgentInquiries(agentId: string): Promise<Inquiry[]> {
    const rows = unwrap(await supabase.from('inquiries').select('*').eq('agent_id', agentId).order('created_at', { ascending: false }));
    return (rows as any[]).map(mapInquiry);
  },

  async getAgentVisits(agentId: string): Promise<Visit[]> {
    const rows = unwrap(await supabase.from('property_visits').select('*').eq('agent_id', agentId).order('scheduled_date', { ascending: true }));
    return (rows as any[]).map(mapVisit);
  },

  /** Listings assigned to the agent plus ones they created themselves (any publish state). */
  async getAgentProperties(agentId: string): Promise<Property[]> {
    const uid = await currentUserId();
    const rows = unwrap(
      await supabase
        .from('properties')
        .select('*, agent:agents(*)')
        .or(`agent_id.eq.${agentId},created_by.eq.${uid}`)
        .order('created_at', { ascending: false })
    );
    return (rows as any[]).map(mapProperty);
  },

  /** Direct self-registration: creates an approved agent account for the signed-in user. */
  async registerAsAgent(input: {
    name: string;
    phone: string;
    experience: string;
    areas: string[];
    about: string;
    photo?: string;
    officeLocation?: string;
    lat?: number;
    lng?: number;
  }): Promise<void> {
    const { error } = await supabase.rpc('register_as_agent', {
      p_name: input.name,
      p_phone: input.phone,
      p_experience: input.experience,
      p_areas: input.areas,
      p_about: input.about,
      p_photo: input.photo ?? '',
      p_office_location: input.officeLocation ?? '',
      p_lat: input.lat ?? null,
      p_lng: input.lng ?? null,
    });
    if (error) throw toError(error);
  },

  /** Admin: approve / reject / reset an agent application. */
  async setAgentStatus(agentId: string, status: 'pending' | 'approved' | 'rejected'): Promise<void> {
    const { error } = await supabase.rpc('admin_set_agent_status', { p_agent: agentId, p_status: status });
    if (error) throw toError(error);
  },

  /** Admin: which agent records already have a login linked. */
  async getAgentLinks(): Promise<Record<string, boolean>> {
    const rows = unwrap(await supabase.from('agents').select('id, user_id'));
    return Object.fromEntries((rows as any[]).map((r) => [r.id, Boolean(r.user_id)]));
  },

  async createAgent(agent: AgentInfo): Promise<AgentInfo> {
    const row = unwrap(
      await supabase
        .from('agents')
        .insert({ id: `agent-${crypto.randomUUID().slice(0, 8)}`, ...agentToRow(agent) })
        .select('*')
        .single()
    );
    return mapAgent(row);
  },

  async updateAgent(id: string, updates: Partial<AgentInfo>): Promise<AgentInfo[]> {
    const { data, error } = await supabase.from('agents').update(agentToRow(updates)).eq('id', id).select('id');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Agent was not updated. You may not have permission.');
    return this.getAgents();
  },

  async deleteAgent(id: string): Promise<void> {
    const { data, error } = await supabase.from('agents').delete().eq('id', id).select('id');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Agent was not deleted. You may not have permission.');
  },

  // ───────────────────────── Notifications (created by database triggers) ─────────────────────────

  async getNotifications(agentId?: string): Promise<AgentNotification[]> {
    let q = supabase
      .from('notifications')
      .select('*, agent:agents(name)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (agentId) q = q.eq('agent_id', agentId);
    const rows = unwrap(await q);
    return (rows as any[]).map((r) => mapNotification(r, r.agent?.name ?? ''));
  },

  async markNotificationAsRead(id: string): Promise<void> {
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    if (error) throw toError(error);
  },

  async markAllNotificationsAsRead(agentId?: string): Promise<void> {
    let q = supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    if (agentId) q = q.eq('agent_id', agentId);
    const { error } = await q;
    if (error) throw toError(error);
  },

  // ───────────────────────── Localities ─────────────────────────

  async getLocalities(): Promise<LocalityInfo[]> {
    const [locRes, propRes] = await Promise.all([
      supabase.from('localities').select('*').order('name', { ascending: true }),
      supabase.from('properties').select('locality').eq('publish_status', 'published'),
    ]);
    const rows = unwrap(locRes) as any[];
    const counts = new Map<string, number>();
    ((unwrap(propRes) as any[]) ?? []).forEach((p) => {
      const key = String(p.locality ?? '').toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return rows.map((r) => mapLocality(r, counts.get(String(r.name).toLowerCase()) ?? 0));
  },

  async createLocality(loc: LocalityInfo): Promise<LocalityInfo> {
    const slug = loc.slug?.trim() || slugify(loc.name);
    if (!slug) throw new Error('Locality name is required.');
    const row = unwrap(
      await supabase
        .from('localities')
        .insert({
          slug,
          name: loc.name,
          city: loc.city,
          description: loc.description,
          avg_price: loc.avgPrice,
          image: loc.image,
          highlights: loc.highlights,
        })
        .select('*')
        .single()
    );
    return mapLocality(row);
  },

  async updateLocality(slug: string, updates: Partial<LocalityInfo>): Promise<LocalityInfo> {
    const row: Record<string, unknown> = {
      name: updates.name,
      city: updates.city,
      description: updates.description,
      avg_price: updates.avgPrice,
      image: updates.image,
      highlights: updates.highlights,
    };
    Object.keys(row).forEach((k) => row[k] === undefined && delete row[k]);
    const { data, error } = await supabase.from('localities').update(row).eq('slug', slug).select('*');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Locality was not updated. You may not have permission.');
    return mapLocality(data[0]);
  },

  async deleteLocality(slug: string): Promise<void> {
    const { data, error } = await supabase.from('localities').delete().eq('slug', slug).select('slug');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Locality was not deleted. You may not have permission.');
  },

  // ───────────────────────── Saved properties ─────────────────────────

  async getSavedPropertyIds(): Promise<string[]> {
    const uid = await currentUserId();
    const rows = unwrap(await supabase.from('saved_properties').select('property_id').eq('user_id', uid));
    return (rows as any[]).map((r) => r.property_id);
  },

  async saveProperty(propertyId: string): Promise<void> {
    const uid = await currentUserId();
    const { error } = await supabase
      .from('saved_properties')
      .upsert({ user_id: uid, property_id: propertyId }, { onConflict: 'user_id,property_id', ignoreDuplicates: true });
    if (error) throw toError(error);
  },

  async unsaveProperty(propertyId: string): Promise<void> {
    const uid = await currentUserId();
    const { error } = await supabase.from('saved_properties').delete().eq('user_id', uid).eq('property_id', propertyId);
    if (error) throw toError(error);
  },

  // ───────────────────────── Reviews ─────────────────────────

  async getApprovedReviews(): Promise<Review[]> {
    const rows = unwrap(
      await supabase
        .from('reviews')
        .select('id,property_id,user_name,user_photo,rating,comment,created_at,is_approved')
        .eq('is_approved', true)
        .order('created_at', { ascending: false })
    );
    return (rows as any[]).map(mapReview);
  },

  async getAllReviews(): Promise<Review[]> {
    const rows = unwrap(await supabase.from('reviews').select('*').order('created_at', { ascending: false }));
    return (rows as any[]).map(mapReview);
  },

  async submitReview(review: { propertyId: string; userName: string; rating: number; comment: string }): Promise<void> {
    const uid = await currentUserId();
    const { error } = await supabase.from('reviews').insert({
      property_id: review.propertyId,
      user_id: uid,
      user_name: review.userName,
      rating: review.rating,
      comment: review.comment,
    });
    if (error) throw toError(error);
  },

  async setReviewApproved(id: string, approved: boolean): Promise<void> {
    const { data, error } = await supabase.from('reviews').update({ is_approved: approved }).eq('id', id).select('id');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Review was not updated. You may not have permission.');
  },

  async deleteReview(id: string): Promise<void> {
    const { data, error } = await supabase.from('reviews').delete().eq('id', id).select('id');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Review was not deleted. You may not have permission.');
  },

  // ───────────────────────── Administration ─────────────────────────

  async getAdminStats(): Promise<AdminStats> {
    const { data, error } = await supabase.rpc('admin_dashboard_stats');
    if (error) throw toError(error);
    return mapStats(data as Record<string, any>);
  },

  async getAdminUsers(): Promise<AdminUserRow[]> {
    const { data, error } = await supabase.rpc('admin_list_users');
    if (error) throw toError(error);
    return ((data as any[]) ?? []).map(mapAdminUser);
  },

  async setUserRole(userId: string, role: Exclude<User['role'], 'admin'>): Promise<void> {
    const { error } = await supabase.rpc('admin_set_user_role', { target: userId, new_role: role });
    if (error) throw toError(error);
  },

  async setUserActive(userId: string, active: boolean): Promise<void> {
    const { error } = await supabase.rpc('admin_set_user_active', { target: userId, active });
    if (error) throw toError(error);
  },

  async updateUserProfile(userId: string, patch: { name?: string; phone?: string }): Promise<void> {
    const { data, error } = await supabase.from('profiles').update(patch).eq('id', userId).select('id');
    if (error) throw toError(error);
    if (!data || data.length === 0) throw new Error('Profile was not updated. You may not have permission.');
  },

  async getActivityLog(limit = 25): Promise<ActivityLogEntry[]> {
    const rows = unwrap(
      await supabase.from('admin_activity_log').select('*').order('created_at', { ascending: false }).limit(limit)
    );
    return (rows as any[]).map(mapActivity);
  },
};
