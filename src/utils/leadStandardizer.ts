/**
 * Utility function to standardize lead sources.
 * Maps common import variations to standard options used in the BEST Property CRM app.
 */
export const standardizeSumberLeads = (raw: string | undefined | null): string => {
  if (!raw) return "Canvasing";
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();

  // 0. WhatsApp / Fonnte
  if (
    lower === "whatsapp / fonnte" ||
    lower === "whatsapp" ||
    lower === "fonnte" ||
    lower === "wa" ||
    lower === "chat wa" ||
    lower === "wa fonnte" ||
    lower === "fonnte wa" ||
    lower === "wa langsung" ||
    lower === "whatsapp langsung" ||
    lower.includes("wa langsung") ||
    lower.includes("fonnte") ||
    lower.includes("whatsapp")
  ) {
    return "WhatsApp / Fonnte";
  }

  // 1. Meta Ads Facebook
  if (
    lower === "meta ads facebook" ||
    lower === "facebook ads" ||
    lower === "facebook" ||
    lower === "fb ads" ||
    lower === "fb" ||
    lower === "meta ads" ||
    lower === "meta facebook" ||
    lower === "meta ctwa" ||
    lower === "ctwa" ||
    lower.includes("meta ctwa") ||
    lower.includes("ctwa") ||
    lower.includes("meta ads") ||
    lower.includes("facebook ads")
  ) {
    return "Meta Ads Facebook";
  }

  // 2. Hunter Instagram
  if (
    lower === "hunter instagram" ||
    lower === "instagram" ||
    lower === "ig" ||
    lower === "dm ig" ||
    lower === "instagram ads" ||
    lower === "ig ads" ||
    lower === "hunter ig" ||
    lower.includes("instagram") ||
    lower.includes("hunter ig") ||
    lower === "ig story" ||
    lower === "dm instagram"
  ) {
    return "Hunter Instagram";
  }

  // 3. Hunter TikTok
  if (
    lower === "hunter tiktok" ||
    lower === "tiktok" ||
    lower === "tik tok" ||
    lower === "tt ads" ||
    lower === "hunter tt" ||
    lower === "tiktok ads"
  ) {
    return "Hunter TikTok";
  }

  // 4. Live TikTok
  if (
    lower === "live tiktok" ||
    lower === "live tt" ||
    lower === "tiktok live" ||
    lower === "live"
  ) {
    return "Live TikTok";
  }

  // 5. Affiliate Agen
  if (
    lower === "affiliate agen" ||
    lower === "affiliate" ||
    lower === "afiliasi" ||
    lower === "agen affiliate" ||
    lower === "agent" ||
    lower === "agen" ||
    lower.includes("affiliate")
  ) {
    return "Affiliate Agen";
  }

  // 6. Referral Client
  if (
    lower === "referral client" ||
    lower === "referral" ||
    lower === "referensi" ||
    lower === "rekomendasi" ||
    lower === "client referral" ||
    lower.includes("referral")
  ) {
    return "Referral Client";
  }

  // 7. Stand Event Mall
  if (
    lower === "stand event mall" ||
    lower === "stand" ||
    lower === "event" ||
    lower === "mall" ||
    lower === "exhibition" ||
    lower === "pameran" ||
    lower === "stand mall" ||
    lower === "pameran mall" ||
    lower.includes("pameran") ||
    lower.includes("event mall")
  ) {
    return "Stand Event Mall";
  }

  // 8. Canvasing
  if (
    lower === "canvasing" ||
    lower === "canvas" ||
    lower === "canvassing" ||
    lower === "flyering" ||
    lower === "flyer" ||
    lower === "sebar brosur" ||
    lower === "brosur"
  ) {
    return "Canvasing";
  }

  // Default to Title Case of the trimmed string
  if (trimmed.length > 0) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }

  return "Canvasing";
};
