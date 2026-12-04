import { AgentInfo, Property, PropertyCategory, Review, SearchFilters } from '../types/property';
import { supabase, unwrap } from '../lib/supabase';
import { mapAgent, mapProperty, mapReview, PUBLIC_AGENT_COLUMNS, PUBLIC_PROPERTY_COLUMNS } from '../lib/mappers';
import { supabaseService } from './supabaseService';

/**
 * In-memory catalogue of PUBLIC listing data loaded from Supabase (published properties,
 * public agent columns, approved reviews). Sensitive fields (street address, gallery,
 * agent phone/email) are not readable by anonymous users at the database level, so they
 * are only merged in by loadDetails() for signed-in users.
 *
 * There is no demo/seed fallback: if loading fails, init() rejects and the UI shows an error.
 */
let cachedProperties: Property[] = [];
let cachedAgents: AgentInfo[] = [];
let cachedReviews: Review[] = [];
let initPromise: Promise<void> | null = null;

async function loadCatalog(): Promise<void> {
  const [propRes, agentRes, reviewRes] = await Promise.all([
    supabase
      .from('properties')
      .select(`${PUBLIC_PROPERTY_COLUMNS}, agent:agents(${PUBLIC_AGENT_COLUMNS})`)
      .eq('publish_status', 'published')
      .order('created_at', { ascending: false }),
    supabase.from('agents').select(PUBLIC_AGENT_COLUMNS).order('created_at', { ascending: true }),
    supabase
      .from('reviews')
      .select('id,property_id,user_name,user_photo,rating,comment,created_at,is_approved')
      .eq('is_approved', true)
      .order('created_at', { ascending: false }),
  ]);
  cachedProperties = (unwrap(propRes) as any[]).map(mapProperty);
  cachedAgents = (unwrap(agentRes) as any[]).map(mapAgent);
  cachedReviews = (unwrap(reviewRes) as any[]).map(mapReview);
}

export const propertyService = {
  /** Load the catalogue once; later calls reuse the same promise unless refresh() is used. */
  init(): Promise<void> {
    if (!initPromise) {
      initPromise = loadCatalog().catch((e) => {
        initPromise = null; // allow retry
        throw e;
      });
    }
    return initPromise;
  },

  async refresh(): Promise<void> {
    initPromise = null;
    await this.init();
  },

  getAgents: (): AgentInfo[] => cachedAgents,

  getReviews: (): Review[] => cachedReviews,

  /**
   * Fetch the protected detail record (street address, gallery, agent contact) for a signed-in
   * user. Throws if the database refuses (e.g. no valid session) — it never fabricates data.
   */
  async loadDetails(id: string): Promise<Property | null> {
    const full = await supabaseService.getPropertyDetails(id);
    if (!full) return null;
    const idx = cachedProperties.findIndex((p) => p.id === id);
    if (idx >= 0 && full.publishStatus === 'published') cachedProperties[idx] = full;
    return full;
  },

  getAllProperties: (): Property[] => {
    return cachedProperties;
  },

  getPropertyById: (id: string): Property | undefined => {
    return cachedProperties.find((p) => p.id === id);
  },

  getPropertiesByCategory: (category: PropertyCategory): Property[] => {
    return cachedProperties.filter((p) => p.category === category || p.propertyType === category);
  },

  getFeaturedProperties: (): Property[] => {
    return cachedProperties.filter((p) => p.isFeatured);
  },

  getNewProperties: (): Property[] => {
    return cachedProperties.filter((p) => p.isNew);
  },

  getPremiumProperties: (): Property[] => {
    return cachedProperties.filter((p) => p.isPremium);
  },

  getSaleProperties: (): Property[] => {
    return cachedProperties.filter((p) => p.listingType === 'sale');
  },

  getRentProperties: (): Property[] => {
    return cachedProperties.filter((p) => p.listingType === 'rent');
  },

  getPropertiesByCity: (city: string): Property[] => {
    const cleanCity = city.toLowerCase().replace(/-/g, ' ');
    return cachedProperties.filter(
      (p) => p.location.city.toLowerCase() === cleanCity || p.location.city.toLowerCase().includes(cleanCity)
    );
  },

  getPropertiesByLocality: (locality: string): Property[] => {
    const cleanLoc = locality.toLowerCase().replace(/-/g, ' ');
    return cachedProperties.filter(
      (p) => p.location.locality.toLowerCase() === cleanLoc || p.location.locality.toLowerCase().includes(cleanLoc)
    );
  },

  getRelatedProperties: (property: Property, limit: number = 4): Property[] => {
    return cachedProperties
      .filter(
        (p) =>
          p.id !== property.id &&
          (p.category === property.category ||
            p.location.locality === property.location.locality ||
            p.location.city === property.location.city)
      )
      .slice(0, limit);
  },

  filterProperties: (filters: SearchFilters): Property[] => {
    let result = [...cachedProperties];

    if (filters.query) {
      const q = filters.query.toLowerCase().trim();
      result = result.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.location.locality.toLowerCase().includes(q) ||
          p.location.city.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }

    if (filters.city) {
      const c = filters.city.toLowerCase();
      result = result.filter((p) => p.location.city.toLowerCase() === c || p.location.city.toLowerCase().includes(c));
    }

    if (filters.locality) {
      const loc = filters.locality.toLowerCase();
      result = result.filter(
        (p) => p.location.locality.toLowerCase() === loc || p.location.locality.toLowerCase().includes(loc)
      );
    }

    if (filters.listingType) {
      result = result.filter((p) => p.listingType === filters.listingType);
    }

    if (filters.propertyType) {
      result = result.filter((p) => p.propertyType === filters.propertyType || p.category === filters.propertyType);
    }

    if (filters.minPrice !== undefined && filters.minPrice > 0) {
      result = result.filter((p) => p.price >= (filters.minPrice ?? 0));
    }

    if (filters.maxPrice !== undefined && filters.maxPrice > 0) {
      result = result.filter((p) => p.price <= (filters.maxPrice ?? Infinity));
    }

    if (filters.minBedrooms !== undefined && filters.minBedrooms > 0) {
      result = result.filter((p) => (p.bedrooms ?? 0) >= (filters.minBedrooms ?? 0));
    }

    if (filters.minBathrooms !== undefined && filters.minBathrooms > 0) {
      result = result.filter((p) => (p.bathrooms ?? 0) >= (filters.minBathrooms ?? 0));
    }

    if (filters.furnishing) {
      result = result.filter((p) => p.furnishing === filters.furnishing);
    }

    if (filters.facing) {
      result = result.filter((p) => p.facing === filters.facing);
    }

    if (filters.isVerified) {
      result = result.filter((p) => p.isVerified);
    }

    if (filters.isFeatured) {
      result = result.filter((p) => p.isFeatured);
    }

    // Sort
    if (filters.sortBy === 'price-low') {
      result.sort((a, b) => a.price - b.price);
    } else if (filters.sortBy === 'price-high') {
      result.sort((a, b) => b.price - a.price);
    } else if (filters.sortBy === 'popular') {
      result.sort((a, b) => (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0));
    } else {
      // default: newest
      result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    return result;
  },

  /** Submit a new listing. Non-admin submissions are stored as "pending" until approved. */
  async addProperty(property: Omit<Property, 'id' | 'createdAt'>): Promise<Property> {
    return supabaseService.createProperty(property);
  },
};
