import type { SyntheticEvent } from 'react';

export const PLACEHOLDER_PHOTO =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&q=80';

export const FALLBACK_PROPERTY_IMAGE =
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&q=80';

export const FALLBACK_CARD_IMAGE =
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800&q=80';

const BROKEN_IMAGE_REPLACEMENTS: Record<string, string> = {
  'photo-1564013799919-ab11bef89d57': 'photo-1600607687939-ce8a6c25118c',
  'photo-1613490493576-7fcdde59107f': 'photo-1512917774080-9991f1c4c750',
  'photo-1625244724120-1fd1d34d00f5': 'photo-1500076656116-558758c991c1',
  'photo-1560448204771-d5438e01b9b1': 'photo-1600210492486-724fe5c67fb0',
  'photo-1560440021016-11148af33886': 'photo-1616486338812-3dadae4b4ace',
};

/** Rewrites known broken image IDs and falls back when a URL is missing or blank. */
export function sanitizeImageUrl(
  url: string | null | undefined,
  fallback = FALLBACK_PROPERTY_IMAGE
): string {
  if (!url || !url.trim()) return fallback;
  let fixed = url.trim();
  for (const [brokenId, replacementId] of Object.entries(BROKEN_IMAGE_REPLACEMENTS)) {
    if (fixed.includes(brokenId)) {
      fixed = fixed.replace(brokenId, replacementId);
      break;
    }
  }
  return fixed;
}

/** Returns an onError handler that swaps broken images to a safe fallback once. */
export function handleImageError(fallback = FALLBACK_PROPERTY_IMAGE) {
  return (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    img.onerror = null;
    if (img.src !== fallback) {
      img.src = fallback;
    }
  };
}
