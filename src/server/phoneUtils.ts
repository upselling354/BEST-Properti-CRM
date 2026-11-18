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
 * Checks if raw input is a WhatsApp LID / group / non-personal chat JID or non-phone ID
 */
export function isWhatsAppLidOrNonPhoneJid(rawPhone: any): boolean {
  const raw = String(rawPhone || "").toLowerCase().trim();
  if (!raw) return true;
  if (raw.includes("@lid") || raw.includes("@g.us") || raw.includes("@broadcast") || raw.includes("@newsletter")) {
    return true;
  }
  return false;
}

/**
 * Validates whether a phone number fits standard Indonesian mobile number formats
 */
export function isValidIndonesianPhone(phone: string): boolean {
  if (isWhatsAppLidOrNonPhoneJid(phone)) return false;
  const normalized = normalizePhone(phone);
  // Indonesian mobile numbers usually start with 628 and have 10-15 digits total
  return /^628\d{7,12}$/.test(normalized);
}

/**
 * Validates whether raw phone input looks like a real Indonesian or international phone number
 * (rejects WhatsApp @lid privacy identifiers such as 217926774878406, 204088356696160, 99845289332917)
 */
export function isLikelyRealPhoneNumber(rawPhone: any): boolean {
  if (isWhatsAppLidOrNonPhoneJid(rawPhone)) return false;
  const normalized = normalizePhone(rawPhone);
  if (!normalized || normalized.length < 9 || normalized.length > 15) return false;

  // Indonesian mobile (628...) or Indonesian landline (62[2-7]...)
  if (/^628\d{7,12}$/.test(normalized)) return true;
  if (/^62[2-7]\d{6,9}$/.test(normalized)) return true;

  // Common recognized international mobile E.164 formats
  if (/^601\d{7,9}$/.test(normalized)) return true;     // Malaysia
  if (/^65[689]\d{7}$/.test(normalized)) return true;    // Singapore
  if (/^673\d{7}$/.test(normalized)) return true;      // Brunei
  if (/^614\d{8}$/.test(normalized)) return true;      // Australia
  if (/^1[2-9]\d{9}$/.test(normalized)) return true;   // US / Canada
  if (/^447\d{9}$/.test(normalized)) return true;      // UK
  if (/^9665\d{8}$/.test(normalized)) return true;     // Saudi Arabia
  if (/^9715\d{8}$/.test(normalized)) return true;     // UAE
  if (/^81[789]0\d{8}$/.test(normalized)) return true; // Japan
  if (/^8210\d{7,8}$/.test(normalized)) return true;   // South Korea
  if (/^8869\d{8}$/.test(normalized)) return true;     // Taiwan
  if (/^852[569]\d{7}$/.test(normalized)) return true; // Hong Kong

  return false;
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
