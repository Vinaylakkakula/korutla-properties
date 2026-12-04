import {
  ActivityLogEntry,
  AdminStats,
  AdminUserRow,
  AgentInfo,
  AgentNotification,
  Inquiry,
  Property,
  Review,
  Visit,
} from '../types/property';
import { LocalityInfo } from '../data/locations';
import {
  FALLBACK_CARD_IMAGE,
  PLACEHOLDER_PHOTO,
  sanitizeImageUrl,
} from './images';

/** Columns the anonymous role may read (matches the column grants in migration 001). */
export const PUBLIC_PROPERTY_COLUMNS =
  'id,title,description,price,price_formatted,price_unit,listing_type,property_type,category,city,locality,lat,lng,' +
  'bedrooms,bathrooms,area,area_unit,facing,floor,total_floors,furnishing,parking,amenities,cover_image,' +
  'is_verified,is_featured,is_premium,is_new,agent_id,status,deposit,available_from,tenant_preference,' +
  'created_at,updated_at,publish_status';

export const PUBLIC_AGENT_COLUMNS = 'id,name,photo,is_verified,experience,languages,areas_covered,about,created_at';

type Row = Record<string, any>;

export function mapAgent(row: Row | null | undefined): AgentInfo {
  const r = row ?? {};
  return {
    id: r.id ?? '',
    name: r.name ?? 'Korutla Properties Agent',
    // phone/email are only returned to signed-in users; empty string = hidden by the database
    phone: r.phone ?? '',
    email: r.email ?? '',
    photo: sanitizeImageUrl(r.photo, PLACEHOLDER_PHOTO),
    isVerified: Boolean(r.is_verified),
    experience: r.experience ?? undefined,
    languages: Array.isArray(r.languages) ? r.languages : [],
    areasCovered: Array.isArray(r.areas_covered) ? r.areas_covered : [],
    about: r.about ?? undefined,
    officeLocation: r.office_location ?? undefined,
    lat: r.lat != null ? Number(r.lat) : undefined,
    lng: r.lng != null ? Number(r.lng) : undefined,
    status: r.status ?? undefined,
  };
}

export function mapProperty(row: Row): Property {
  const locality = row.locality || 'Korutla Town';
  const city = row.city || 'Korutla';
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    price: Number(row.price),
    priceFormatted: row.price_formatted,
    priceUnit: row.price_unit ?? 'total',
    listingType: row.listing_type,
    propertyType: row.property_type,
    category: row.category,
    location: {
      city,
      state: 'Telangana',
      locality,
      // Street address is hidden from anonymous users by the database.
      address: row.address || `${locality}, ${city}`,
      lat: row.lat != null ? Number(row.lat) : undefined,
      lng: row.lng != null ? Number(row.lng) : undefined,
    },
    bedrooms: row.bedrooms != null ? Number(row.bedrooms) : undefined,
    bathrooms: row.bathrooms != null ? Number(row.bathrooms) : undefined,
    area: Number(row.area),
    areaUnit: row.area_unit ?? 'sqft',
    facing: row.facing ?? undefined,
    floor: row.floor != null ? Number(row.floor) : undefined,
    totalFloors: row.total_floors != null ? Number(row.total_floors) : undefined,
    furnishing: row.furnishing ?? undefined,
    parking: row.parking != null ? Number(row.parking) : undefined,
    amenities: Array.isArray(row.amenities) ? row.amenities : [],
    images: Array.isArray(row.images) && row.images.length > 0
      ? row.images.map((img: string) => sanitizeImageUrl(img))
      : [sanitizeImageUrl(row.cover_image)],
    coverImage: sanitizeImageUrl(row.cover_image),
    isVerified: Boolean(row.is_verified),
    isFeatured: Boolean(row.is_featured),
    isPremium: Boolean(row.is_premium),
    isNew: Boolean(row.is_new),
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? undefined,
    agent: mapAgent(row.agent ?? { id: row.agent_id }),
    plotDetails: row.plot_details ?? undefined,
    status: row.status ?? 'available',
    publishStatus: row.publish_status ?? 'published',
    createdBy: row.created_by ?? undefined,
    rejectionReason: row.rejection_reason ?? undefined,
    plotArea: row.plot_area != null ? Number(row.plot_area) : undefined,
    builtUpArea: row.built_up_area != null ? Number(row.built_up_area) : undefined,
    deposit: row.deposit != null ? Number(row.deposit) : undefined,
    availableFrom: row.available_from ?? undefined,
    tenantPreference: row.tenant_preference ?? undefined,
  };
}

/** Property -> DB row (only columns that exist; undefined values are omitted). */
export function propertyToRow(p: Partial<Property>): Row {
  const row: Row = {
    title: p.title,
    description: p.description,
    price: p.price,
    price_formatted: p.priceFormatted,
    price_unit: p.priceUnit,
    listing_type: p.listingType,
    property_type: p.propertyType,
    category: p.category,
    city: p.location?.city,
    locality: p.location?.locality,
    address: p.location?.address,
    lat: p.location?.lat,
    lng: p.location?.lng,
    bedrooms: p.bedrooms ?? null,
    bathrooms: p.bathrooms ?? null,
    area: p.area,
    area_unit: p.areaUnit,
    facing: p.facing ?? null,
    floor: p.floor ?? null,
    total_floors: p.totalFloors ?? null,
    furnishing: p.furnishing ?? null,
    parking: p.parking ?? null,
    amenities: p.amenities,
    images: p.images,
    cover_image: p.coverImage,
    is_verified: p.isVerified,
    is_featured: p.isFeatured,
    is_premium: p.isPremium,
    is_new: p.isNew,
    agent_id: p.agent?.id || undefined,
    status: p.status,
    publish_status: p.publishStatus,
    rejection_reason: p.rejectionReason,
    plot_area: p.plotArea,
    built_up_area: p.builtUpArea,
    plot_details: p.plotDetails,
    deposit: p.deposit ?? null,
    available_from: p.availableFrom ?? null,
    tenant_preference: p.tenantPreference ?? null,
  };
  if (p.location) {
    row.location = { city: p.location.city, state: p.location.state, locality: p.location.locality, address: p.location.address };
  }
  Object.keys(row).forEach((k) => row[k] === undefined && delete row[k]);
  return row;
}

export function mapInquiry(r: Row): Inquiry {
  return {
    id: r.id,
    propertyId: r.property_id,
    userId: r.user_id ?? '',
    userName: r.user_name,
    userEmail: r.user_email,
    userPhone: r.user_phone,
    message: r.message,
    status: r.status,
    agentId: r.agent_id ?? undefined,
    adminNotes: r.admin_notes ?? undefined,
    agentNotes: r.agent_notes ?? undefined,
    followUpAt: r.follow_up_at ?? undefined,
    createdAt: r.created_at,
  };
}

export function mapVisit(r: Row): Visit {
  return {
    id: r.id,
    propertyId: r.property_id,
    userId: r.user_id ?? '',
    userName: r.user_name,
    userPhone: r.user_phone,
    scheduledDate: r.scheduled_date,
    scheduledTime: r.scheduled_time,
    status: r.status,
    agentId: r.agent_id ?? undefined,
    adminNotes: r.admin_notes ?? undefined,
    agentNotes: r.agent_notes ?? undefined,
    notes: r.notes ?? undefined,
    createdAt: r.created_at,
  };
}

export function mapNotification(r: Row, agentName = ''): AgentNotification {
  return {
    id: r.id,
    agentId: r.agent_id ?? '',
    agentName,
    type: r.type,
    title: r.title,
    message: r.message ?? '',
    propertyId: r.property_id ?? '',
    propertyTitle: r.property_title ?? '',
    customerName: r.customer_name ?? '',
    customerPhone: r.customer_phone ?? '',
    customerEmail: r.customer_email ?? undefined,
    scheduledDate: r.scheduled_date ?? undefined,
    scheduledTime: r.scheduled_time ?? undefined,
    isRead: Boolean(r.is_read),
    createdAt: r.created_at,
  };
}

export function mapLocality(r: Row, propertyCount = 0): LocalityInfo {
  return {
    name: r.name,
    slug: r.slug,
    city: r.city,
    propertyCount,
    description: r.description ?? '',
    avgPrice: r.avg_price ?? '',
    image: sanitizeImageUrl(r.image, FALLBACK_CARD_IMAGE),
    highlights: Array.isArray(r.highlights) ? r.highlights : [],
  };
}

export function mapReview(r: Row): Review {
  return {
    id: r.id,
    propertyId: r.property_id,
    userId: r.user_id ?? '',
    userName: r.user_name,
    userPhoto: sanitizeImageUrl(r.user_photo, PLACEHOLDER_PHOTO),
    rating: Number(r.rating),
    comment: r.comment,
    createdAt: r.created_at,
    isApproved: Boolean(r.is_approved),
  };
}

export function mapAdminUser(r: Row): AdminUserRow {
  return {
    id: r.id,
    name: r.name,
    email: r.email ?? '',
    phone: r.phone ?? '',
    role: r.role,
    isActive: Boolean(r.is_active),
    photo: sanitizeImageUrl(r.photo, PLACEHOLDER_PHOTO),
    createdAt: r.created_at,
    lastSignInAt: r.last_sign_in_at ?? undefined,
    emailConfirmed: Boolean(r.email_confirmed),
    phoneConfirmed: Boolean(r.phone_confirmed),
    inquiryCount: Number(r.inquiry_count ?? 0),
    savedCount: Number(r.saved_count ?? 0),
    visitCount: Number(r.visit_count ?? 0),
  };
}

export function mapStats(s: Row): AdminStats {
  const n = (k: string) => Number(s?.[k] ?? 0);
  const series = (k: string) =>
    (Array.isArray(s?.[k]) ? s[k] : []).map((d: Row) => ({ day: String(d.day), count: Number(d.count) }));
  return {
    propertiesTotal: n('properties_total'),
    propertiesAvailable: n('properties_available'),
    propertiesSold: n('properties_sold'),
    propertiesRented: n('properties_rented'),
    propertiesFeatured: n('properties_featured'),
    propertiesPending: n('properties_pending'),
    usersTotal: n('users_total'),
    usersActive: n('users_active'),
    agentsTotal: n('agents_total'),
    inquiriesTotal: n('inquiries_total'),
    inquiriesPending: n('inquiries_pending'),
    visitsScheduled: n('visits_scheduled'),
    visitsCompleted: n('visits_completed'),
    visitsCancelled: n('visits_cancelled'),
    reviewsPending: n('reviews_pending'),
    inquiriesByDay: series('inquiries_by_day'),
    usersByDay: series('users_by_day'),
  };
}

export function mapActivity(r: Row): ActivityLogEntry {
  return {
    id: Number(r.id),
    actorId: r.actor_id ?? undefined,
    action: r.action,
    entity: r.entity,
    entityId: r.entity_id ?? undefined,
    summary: r.summary ?? undefined,
    createdAt: r.created_at,
  };
}
