/**
 * Centralized Phone Normalization Utility for BEST CRM
 * Enforces canonical Indonesian format: 628xxxxxxxxxx
 */

/**
 * Normalizes any phone number string/number into canonical Indonesian format (628xxxxxxxxxx)
 * Strips all non-digit characters, leading +, spaces, dashes, etc.
 */
export function normalizePhone(rawPhone: any): string {
  if (!rawPhone && rawPhone !== 0) return "";
  let digits = String(rawPhone).replace(/\D/g, "");
  if (!digits) return "";

  // 0812... -> 62812...
  if (digits.startsWith("0")) {
    digits = "62" + digits.slice(1);
  } else if (digits.startsWith("8")) {
    // 812... -> 62812...
    digits = "62" + digits;
  } else if (digits.startsWith("620")) {
    // 620812... -> 62812...
    digits = "62" + digits.slice(3);
  }

  return digits;
}

/**
 * Validates whether a phone number fits standard Indonesian mobile number formats
 */
export function isValidIndonesianPhone(phone: string): boolean {
  const normalized = normalizePhone(phone);
  // Indonesian mobile numbers usually start with 628 and have 10-15 digits total
  return /^628\d{8,13}$/.test(normalized);
}

/**
 * Returns possible database representation variations for backward-compatible lookups
 */
export function getPhoneLookupVariations(phone: string): string[] {
  const canonical = normalizePhone(phone);
  if (!canonical) return [];

  const variations = new Set<string>();
  variations.add(canonical);

  if (canonical.startsWith("62")) {
    // 08...
    variations.add("0" + canonical.slice(2));
    // +628...
    variations.add("+" + canonical);
  }

  return Array.from(variations);
}
