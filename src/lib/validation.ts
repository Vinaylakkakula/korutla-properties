export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

/**
 * Normalise a phone number to E.164.
 *  - 10-digit Indian mobile (starts 6-9)            -> +91XXXXXXXXXX
 *  - 91XXXXXXXXXX / 0XXXXXXXXXX                       -> +91XXXXXXXXXX
 *  - already international (+ and 8-15 digits)        -> unchanged
 * Returns null when the number is not valid.
 */
export function normalizePhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
  }
  const digits = cleaned.replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`;
  return null;
}

/** Only allow same-site relative paths as post-login destinations (prevents open redirects). */
export function safeRedirect(target: string | null | undefined, fallback = '/dashboard'): string {
  if (!target) return fallback;
  if (!target.startsWith('/') || target.startsWith('//') || target.includes('\\')) return fallback;
  return target;
}
