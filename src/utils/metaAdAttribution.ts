import { Lead, MetaAdHistoryEntry } from "../types";
import { normalizePhone } from "../server/phoneUtils";
import { resolveLeadQuality } from "./leadQuality";

/**
 * Dynamic Meta Ads tag regex (no fixed whitelist, supports any length >= 1, case-insensitive).
 * Matches [META:UNJE], [META:BRSE], [META:DSTK], [META:LLK], [META:RRJ], [META:XYZ123], [META:PROMO_2026], etc.
 * Allows optional whitespace inside brackets around the code while rejecting plain text mentioning "Meta".
 */
export const META_AD_TAG_REGEX = /\[META:\s*([A-Z0-9_-]+)\s*\]/i;
const META_AD_TAG_GLOBAL_REGEX = /\[META:\s*([A-Z0-9_-]+)\s*\]/gi;

/** Defensive volumetric limits to keep Firestore lead documents fast and well under 1MB */
export const MAX_META_AD_CODE_LENGTH = 64;
export const MAX_META_AD_HISTORY_ENTRIES = 50;

export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const INDONESIAN_MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

/**
 * Extract the first dynamic Meta Ads tag code from an incoming WhatsApp message.
 * - Dynamic: no hardcoded whitelist (works for UNJE, BRSE, DSTK, LLK, RRJ, XYZ123, etc.)
 * - Does not restrict length to 3 or 4 chars and never truncates characters
 * - Case-insensitive input, normalized to trimmed UPPERCASE output
 * - Returns null if no valid [META:KODE] tag exists (plain text mentioning "Meta" returns null)
 */
export function extractMetaAdCode(text: string | null | undefined): string | null {
  if (!text || typeof text !== "string") return null;
  const match = text.match(META_AD_TAG_REGEX);
  if (!match || !match[1]) return null;
  const cleaned = match[1].trim().toUpperCase();
  if (cleaned.length === 0 || cleaned.length > MAX_META_AD_CODE_LENGTH) return null;
  return cleaned;
}

/**
 * Extract all unique dynamic Meta Ads tag codes appearing in a message in order of appearance.
 */
export function extractAllMetaAdCodes(text: string | null | undefined): string[] {
  if (!text || typeof text !== "string") return [];
  const results: string[] = [];
  const seen = new Set<string>();
  const regex = new RegExp(META_AD_TAG_GLOBAL_REGEX.source, "gi");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const cleaned = (match[1] || "").trim().toUpperCase();
    if (cleaned && cleaned.length <= MAX_META_AD_CODE_LENGTH && !seen.has(cleaned)) {
      seen.add(cleaned);
      results.push(cleaned);
    }
  }
  return results;
}

/**
 * Neutralize spreadsheet formula prefixes (=, +, -, @) for safe CSV export.
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string | number {
  if (typeof value === "number") return value;
  const str = String(value ?? "");
  return /^[=+\-@]/.test(str) ? `'${str}` : str;
}

/**
 * Detect official Meta Click-to-WhatsApp (CTWA) default greeting templates when an ad
 * does not include a custom [META:KODE] tag. Kept strictly matched to official Meta CTWA
 * default phrasing so normal organic chats are never misclassified.
 */
export function isMetaCtwaDefaultGreeting(text: string | null | undefined): boolean {
  if (!text || typeof text !== "string") return false;
  const normalized = text.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return false;
  return (
    normalized.includes("bisakah saya mendapatkan info selengkapnya tentang ini") ||
    normalized.includes("bisakah saya mendapatkan informasi selengkapnya tentang ini") ||
    normalized.includes("can i get more info on this") ||
    normalized.includes("could i get more info on this")
  );
}

/**
 * Extract unique WIB dates (YYYY-MM-DD) strictly AFTER a lead's initial entry date (createdAt WIB)
 * where the lead re-entered via a verified Meta Ads touch (e.g. metaAdHistory, metaAdLastSeenAt,
 * or lastInboundAt with a Meta Ads lastInboundSource).
 */
export function getLeadMetaRepeatDatesWib(lead: Lead): string[] {
  if (!lead) return [];
  const createdWib = toWibDateString(lead.createdAt);
  const dates = new Set<string>();

  const addIfRepeat = (rawTs: unknown) => {
    const dWib = toWibDateString(rawTs);
    if (dWib && (!createdWib || dWib > createdWib)) {
      dates.add(dWib);
    }
  };

  if (Array.isArray(lead.metaAdHistory)) {
    for (const entry of lead.metaAdHistory) {
      if (entry?.code && entry?.detectedAt) {
        addIfRepeat(entry.detectedAt);
      }
    }
  }

  if (lead.metaAdLastSeenAt && (lead.latestMetaAdCode || lead.metaAdCode)) {
    addIfRepeat(lead.metaAdLastSeenAt);
  }

  if (lead.lastInboundAt) {
    const lastSrc = (lead.lastInboundSource || "").toLowerCase();
    const isLastSrcMeta =
      lastSrc.includes("meta") ||
      lastSrc.includes("facebook") ||
      lastSrc.includes("instagram") ||
      lastSrc.includes("ads");
    if (isLastSrcMeta) {
      addIfRepeat(lead.lastInboundAt);
    }
  }

  return Array.from(dates).sort();
}

/**
 * Sanitize optional message text stored in metaAdHistory (short snippet only).
 */
export function sanitizeMetaAdMessageSnippet(text: string | null | undefined, maxLength = 180): string | undefined {
  if (!text || typeof text !== "string") return undefined;
  const compact = text.replace(/\s+/g, " ").trim();
  if (!compact) return undefined;
  return compact.length > maxLength ? `${compact.slice(0, maxLength - 3)}...` : compact;
}

/**
 * Parse various timestamp representations (ISO string, Firestore Timestamp, epoch ms/s) into epoch ms.
 */
export function parseAnyTimestampMs(raw: unknown): number {
  if (raw === null || raw === undefined || raw === "") return 0;
  if (typeof (raw as any)?.toDate === "function") {
    try {
      return (raw as any).toDate().getTime();
    } catch {
      return 0;
    }
  }
  if (typeof (raw as any)?.seconds === "number" && Number.isFinite((raw as any).seconds)) {
    return (raw as any).seconds * 1000;
  }
  if (raw instanceof Date) {
    return isNaN(raw.getTime()) ? 0 : raw.getTime();
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 1_000_000_000_000 ? raw * 1000 : raw;
  }
  const str = String(raw).trim();
  if (!str) return 0;
  if (/^\d{9,15}$/.test(str)) {
    const n = Number(str);
    return n < 1_000_000_000_000 ? n * 1000 : n;
  }
  const parsed = Date.parse(str);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Return current date (or given Date) formatted as YYYY-MM-DD in Asia/Jakarta (WIB, UTC+7).
 */
export function getWibDateString(now: Date = new Date()): string {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const d = String(wib.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Convert any timestamp (ISO, Firestore Timestamp, epoch, or YYYY-MM-DD) into YYYY-MM-DD in WIB (Asia/Jakarta).
 * Preserves date-only strings (YYYY-MM-DD) directly without timezone shift.
 */
export function toWibDateString(rawTimestamp: unknown): string {
  if (rawTimestamp === null || rawTimestamp === undefined || rawTimestamp === "") return "";
  if (typeof rawTimestamp === "string") {
    const trimmed = rawTimestamp.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
  }
  const ms = parseAnyTimestampMs(rawTimestamp);
  if (!ms) return "";
  return getWibDateString(new Date(ms));
}

/**
 * Compute an inclusive rolling date range in WIB (Asia/Jakarta).
 * Example: days = 1 -> { startDate: today, endDate: today }
 * Example: days = 7 -> { startDate: today - 6 days, endDate: today } (7 inclusive calendar days)
 */
export function getWibRollingDateRange(
  days: number,
  now: Date = new Date()
): { startDate: string; endDate: string } {
  const safeDays = Math.max(1, Math.floor(days));
  const endDate = getWibDateString(now);
  const startRef = new Date(now.getTime() - (safeDays - 1) * 24 * 60 * 60 * 1000);
  const startDate = getWibDateString(startRef);
  return { startDate, endDate };
}

/**
 * Compute the current calendar month range (1st to last day) in WIB (Asia/Jakarta).
 */
export function getWibCurrentMonthRange(
  now: Date = new Date()
): { startDate: string; endDate: string; monthLabel: string } {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const y = wib.getUTCFullYear();
  const mIdx = wib.getUTCMonth();
  const m = String(mIdx + 1).padStart(2, "0");
  const lastDay = new Date(Date.UTC(y, mIdx + 1, 0)).getUTCDate();
  return {
    startDate: `${y}-${m}-01`,
    endDate: `${y}-${m}-${String(lastDay).padStart(2, "0")}`,
    monthLabel: `${INDONESIAN_MONTHS_SHORT[mIdx]} ${y}`,
  };
}

/**
 * Format YYYY-MM-DD to readable Indonesian short date (e.g. "19 Nov 2026").
 */
export function formatWibDateDisplay(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || "-";
  const [y, m, d] = dateStr.split("-");
  const mIdx = parseInt(m, 10) - 1;
  return `${parseInt(d, 10)} ${INDONESIAN_MONTHS_SHORT[mIdx] || m} ${y}`;
}

/**
 * Inclusive WIB date range check: never misses leads on the first or last day of the range.
 */
export function isWibDateInRange(
  wibDateStr: string,
  startDate?: string,
  endDate?: string
): boolean {
  if (!wibDateStr) return false;
  if (startDate && wibDateStr < startDate) return false;
  if (endDate && wibDateStr > endDate) return false;
  return true;
}

/**
 * Determine whether an existing lead source is generic/placeholder and safe to upgrade to Meta Ads.
 * Preserves already-specific valid sources (e.g., "Meta Ads Instagram", "Referral Client", "Walk-In", etc.).
 */
export function isGenericUpgradeableLeadSource(sumberLeads: string | null | undefined): boolean {
  if (!sumberLeads || !sumberLeads.trim()) return true;
  const s = sumberLeads.trim().toLowerCase();
  return (
    s === "whatsapp / fonnte" ||
    s === "whatsapp" ||
    s === "fonnte" ||
    s === "canvasing" ||
    s === "lain-lain" ||
    s === "lainnya" ||
    s === "unknown"
  );
}

export interface MetaAdAttributionFields {
  metaAdCode: string;
  latestMetaAdCode: string;
  metaAdHistory: MetaAdHistoryEntry[];
  metaAdFirstSeenAt: string;
  metaAdLastSeenAt: string;
}

export interface MergeMetaAdInput {
  code: string;
  detectedAt: string;
  providerMessageId: string;
  messageText?: string;
}

/**
 * Pure, idempotent merge for Meta Ads attribution fields on a Lead.
 * - Preserves existing first-touch `metaAdCode` and `metaAdFirstSeenAt`
 * - Updates `latestMetaAdCode` and `metaAdLastSeenAt` when a new/later event arrives
 * - Prevents duplicate `metaAdHistory` entries by `providerMessageId` or identical (code + detectedAt)
 */
export function mergeMetaAdAttribution(
  existing: Partial<Pick<Lead, "metaAdCode" | "latestMetaAdCode" | "metaAdHistory" | "metaAdFirstSeenAt" | "metaAdLastSeenAt">> | null | undefined,
  incomingEvents: MergeMetaAdInput[]
): { fields: MetaAdAttributionFields | null; changed: boolean; addedHistoryCount: number } {
  const existingHistory: MetaAdHistoryEntry[] = Array.isArray(existing?.metaAdHistory)
    ? existing!.metaAdHistory
        .filter((h) => h && typeof h.code === "string" && h.code.trim().length > 0)
        .map((h) => ({
          code: h.code.trim().toUpperCase(),
          detectedAt: h.detectedAt || new Date().toISOString(),
          providerMessageId: h.providerMessageId || "",
          ...(h.messageText ? { messageText: h.messageText } : {}),
          ...(h.source ? { source: h.source } : {}),
          ...(h.performedBy ? { performedBy: h.performedBy } : {}),
        }))
    : [];

  const mergedHistory: MetaAdHistoryEntry[] = [...existingHistory];
  const seenMsgIds = new Set<string>();
  const seenCodeTimeKeys = new Set<string>();

  for (const h of existingHistory) {
    if (h.providerMessageId) seenMsgIds.add(h.providerMessageId);
    seenCodeTimeKeys.add(`${h.code}|${h.detectedAt}`);
  }

  let addedHistoryCount = 0;

  // Sort incoming events chronologically so earliest becomes first-touch when existing has none
  const sortedIncoming = [...incomingEvents]
    .filter((ev) => ev && typeof ev.code === "string" && ev.code.trim().length > 0)
    .sort((a, b) => parseAnyTimestampMs(a.detectedAt) - parseAnyTimestampMs(b.detectedAt));

  for (const ev of sortedIncoming) {
    const cleanCode = ev.code.trim().toUpperCase();
    const detectedAt = ev.detectedAt || new Date().toISOString();
    const providerMessageId = (ev.providerMessageId || "").trim();
    const codeTimeKey = `${cleanCode}|${detectedAt}`;

    if ((providerMessageId && seenMsgIds.has(providerMessageId)) || seenCodeTimeKeys.has(codeTimeKey)) {
      continue;
    }

    const snippet = sanitizeMetaAdMessageSnippet(ev.messageText);
    const entry: MetaAdHistoryEntry = {
      code: cleanCode,
      detectedAt,
      providerMessageId: providerMessageId || `meta-${cleanCode}-${parseAnyTimestampMs(detectedAt) || Date.now()}`,
      ...(snippet ? { messageText: snippet } : {}),
    };

    mergedHistory.push(entry);
    if (providerMessageId) seenMsgIds.add(providerMessageId);
    seenCodeTimeKeys.add(codeTimeKey);
    addedHistoryCount++;
  }

  const existingFirstCode = existing?.metaAdCode?.trim().toUpperCase() || "";
  if (!existingFirstCode && mergedHistory.length === 0) {
    return { fields: null, changed: false, addedHistoryCount: 0 };
  }

  // Sort merged history chronologically for accurate first/last resolution
  const fullChronoHistory = [...mergedHistory].sort(
    (a, b) => parseAnyTimestampMs(a.detectedAt) - parseAnyTimestampMs(b.detectedAt)
  );

  // Rule: ALWAYS preserve existing first-touch metaAdCode & metaAdFirstSeenAt if already present
  const firstEntry = fullChronoHistory[0];
  const lastEntry = fullChronoHistory[fullChronoHistory.length - 1];

  // Bound persisted history length to protect Firestore 1MB document limit while preserving first-touch + latest entries
  const chronoHistory =
    fullChronoHistory.length > MAX_META_AD_HISTORY_ENTRIES
      ? [fullChronoHistory[0], ...fullChronoHistory.slice(-(MAX_META_AD_HISTORY_ENTRIES - 1))]
      : fullChronoHistory;

  const metaAdCode = existingFirstCode || firstEntry.code;
  const metaAdFirstSeenAt = existing?.metaAdFirstSeenAt || firstEntry?.detectedAt || new Date().toISOString();

  // Last-touch: choose latest timestamp between existing lastSeenAt and latest history entry
  const existingLastCode = existing?.latestMetaAdCode?.trim().toUpperCase() || existingFirstCode;
  const existingLastMs = parseAnyTimestampMs(existing?.metaAdLastSeenAt);
  const lastEntryMs = parseAnyTimestampMs(lastEntry?.detectedAt);

  let latestMetaAdCode = existingLastCode || metaAdCode;
  let metaAdLastSeenAt = existing?.metaAdLastSeenAt || metaAdFirstSeenAt;

  if (lastEntry && (!existing?.latestMetaAdCode || lastEntryMs >= existingLastMs)) {
    latestMetaAdCode = lastEntry.code;
    metaAdLastSeenAt = lastEntry.detectedAt;
  }

  const fields: MetaAdAttributionFields = {
    metaAdCode,
    latestMetaAdCode,
    metaAdHistory: chronoHistory,
    metaAdFirstSeenAt,
    metaAdLastSeenAt,
  };

  const changed =
    addedHistoryCount > 0 ||
    (existing?.metaAdCode || "") !== fields.metaAdCode ||
    (existing?.latestMetaAdCode || "") !== fields.latestMetaAdCode ||
    (existing?.metaAdFirstSeenAt || "") !== fields.metaAdFirstSeenAt ||
    (existing?.metaAdLastSeenAt || "") !== fields.metaAdLastSeenAt;

  return { fields, changed, addedHistoryCount };
}

/**
 * Normalize a manually entered Meta Ads code to match dynamic tag conventions:
 * uppercase, stripped of spaces, only A-Z / 0-9 / _ / -, max 64 characters.
 */
export function sanitizeManualMetaAdCode(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, MAX_META_AD_CODE_LENGTH);
}

/**
 * Collect distinct existing Meta Ads codes from loaded leads (sorted by frequency desc).
 */
export function getExistingMetaAdCodes(leads: Lead[]): string[] {
  const counts = new Map<string, number>();
  for (const lead of leads || []) {
    const first = (lead?.metaAdCode || "").trim().toUpperCase();
    const last = (lead?.latestMetaAdCode || "").trim().toUpperCase();
    if (first) counts.set(first, (counts.get(first) || 0) + 1);
    if (last && last !== first) counts.set(last, (counts.get(last) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code]) => code);
}

/**
 * Determine whether a lead's current first-touch `metaAdCode` originated from manual tagging.
 */
export function isLeadMetaAdManual(lead: Lead | null | undefined): boolean {
  if (!lead) return false;
  const activeCode = (lead.metaAdCode || "").trim().toUpperCase();
  if (!activeCode || !Array.isArray(lead.metaAdHistory)) return false;
  const matching = lead.metaAdHistory.filter(
    (h) => h && typeof h.code === "string" && h.code.trim().toUpperCase() === activeCode
  );
  if (matching.length === 0) return false;
  const newest = [...matching].sort(
    (a, b) => parseAnyTimestampMs(b.detectedAt) - parseAnyTimestampMs(a.detectedAt)
  )[0];
  return newest.source === "manual" || (newest.providerMessageId || "").startsWith("manual-");
}

/**
 * Build a safe updated Lead object when assigning, changing, or clearing a manual Meta Ads code.
 * Never alters status, createdAt, assignedSalesId, catatan, or sumberLeads.
 * Returns null if no change is needed (prevents redundant Firestore writes).
 */
export function buildManualMetaAdLeadUpdate(
  lead: Lead,
  rawCode: string,
  performedBy?: string,
  nowIso: string = new Date().toISOString()
): Lead | null {
  const cleanCode = sanitizeManualMetaAdCode(rawCode);
  const currentFirst = (lead.metaAdCode || "").trim().toUpperCase();
  const currentLast = (lead.latestMetaAdCode || "").trim().toUpperCase();

  // No-op guard
  if (cleanCode === currentFirst) {
    return null;
  }

  const actor = (performedBy || "Tim Marketing").trim() || "Tim Marketing";
  const prevHistory: MetaAdHistoryEntry[] = Array.isArray(lead.metaAdHistory)
    ? [...lead.metaAdHistory]
    : [];

  // Clearing tag: overwrite with empty strings so merge:true in Firestore persists removal cleanly
  if (!cleanCode) {
    const remainingAutoHistory = prevHistory.filter(
      (h) => h && h.source !== "manual" && !(h.providerMessageId || "").startsWith("manual-")
    );
    return {
      ...lead,
      metaAdCode: "",
      latestMetaAdCode: "",
      metaAdFirstSeenAt: "",
      metaAdLastSeenAt: "",
      metaAdHistory: remainingAutoHistory,
    };
  }

  // Assign or update code
  const shouldSyncLastTouch = !currentLast || currentLast === currentFirst;
  const nextEntry: MetaAdHistoryEntry = {
    code: cleanCode,
    detectedAt: nowIso,
    providerMessageId: `manual-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    messageText: `Input manual oleh ${actor}`,
    source: "manual",
    performedBy: actor,
  };

  const fullHistory = [...prevHistory, nextEntry];
  const boundedHistory =
    fullHistory.length > MAX_META_AD_HISTORY_ENTRIES
      ? [fullHistory[0], ...fullHistory.slice(-(MAX_META_AD_HISTORY_ENTRIES - 1))]
      : fullHistory;

  return {
    ...lead,
    metaAdCode: cleanCode,
    latestMetaAdCode: shouldSyncLastTouch ? cleanCode : currentLast,
    metaAdFirstSeenAt: lead.metaAdFirstSeenAt || lead.createdAt || nowIso,
    metaAdLastSeenAt: shouldSyncLastTouch ? nowIso : (lead.metaAdLastSeenAt || nowIso),
    metaAdHistory: boundedHistory,
  };
}

export type MetaAdAttributionMode = "first_touch" | "last_touch";

export interface MetaAdCodeRow {
  code: string;
  totalLeads: number;
  todayLeads: number;
  spam: number;
  suspect: number;
  nq: number;
  validLeads: number;
  validRatePct: number;
  survey: number;
  booking: number;
  closing: number;
  sharePct: number;
  surveyRatePct: number;
  closingRatePct: number;
  leads: Lead[];
}

export interface MetaAdCodePerformanceReport {
  startDate: string;
  endDate: string;
  todayWib: string;
  attributionMode: MetaAdAttributionMode;
  rows: MetaAdCodeRow[];
  totals: {
    totalLeads: number;
    todayLeads: number;
    spam: number;
    suspect: number;
    nq: number;
    validLeads: number;
    survey: number;
    booking: number;
    closing: number;
  };
  /** Count of unique leads within period that have a different last-touch code vs first-touch code */
  multiTouchLeadCount: number;
}

/**
 * Pipeline stage classifiers based on current lead status (consistent with ReportingView).
 * Note: Lead status reflects the lead's current stage at report generation time,
 * while date filtering uses the lead's entry date (`createdAt`, WIB Asia/Jakarta).
 */
export function isLeadAtOrPastSurvey(status: string | null | undefined): boolean {
  if (!status) return false;
  const st = status.trim().toLowerCase();
  if (
    st.includes("rencana") ||
    st.includes("cold") ||
    st.includes("warm") ||
    st.includes("hot") ||
    st.includes("not qualified") ||
    st.includes("nq") ||
    st.includes("refund")
  ) {
    return false;
  }
  return (
    st === "survey" ||
    st === "survei" ||
    st === "negosiasi" ||
    st === "booking" ||
    st === "closing" ||
    st.includes("closing") ||
    st.includes("akad")
  );
}

export function isLeadAtOrPastBooking(status: string | null | undefined): boolean {
  if (!status) return false;
  const st = status.trim().toLowerCase();
  if (st.includes("refund")) return false;
  return st === "booking" || st === "closing" || st.includes("closing") || st.includes("akad");
}

export function isLeadClosed(status: string | null | undefined): boolean {
  if (!status) return false;
  const st = status.trim().toLowerCase();
  return st === "closing" || st.includes("closing") || st.includes("akad");
}

/**
 * Unified calculation engine shared by ReportingView AND WaAutomationService.
 * Guarantees 100% numeric parity between Dashboard/Reporting and WhatsApp reports.
 *
 * Rules:
 * - Dynamic codes only (NO fixed whitelist — UNJE, BRSE, DSTK, LLK, RRJ, XYZ123, etc. appear automatically)
 * - Uses structured attribution fields ONLY (`metaAdCode` or `latestMetaAdCode`), never free-text search
 * - Deduplicates strictly by canonical WA phone (1 WA number = 1 unique lead, never double counted)
 * - Filters by lead entry date (`createdAt`) in WIB (Asia/Jakarta) inclusively
 */
export function computeMetaAdCodePerformance(
  leads: Lead[],
  options: {
    startDate?: string;
    endDate?: string;
    attributionMode?: MetaAdAttributionMode;
    now?: Date;
    excludeSimulation?: boolean;
  } = {}
): MetaAdCodePerformanceReport {
  const now = options.now || new Date();
  const todayWib = getWibDateString(now);
  const startDate = options.startDate || "";
  const endDate = options.endDate || "";
  const attributionMode: MetaAdAttributionMode = options.attributionMode || "first_touch";
  const excludeSimulation = options.excludeSimulation !== false;

  // Step 1: Deduplicate leads by canonical phone so 1 WA number is NEVER counted more than once.
  // If duplicate docs exist for the same canonical phone, keep the earliest createdAt record
  // while merging attribution availability if needed.
  const uniqueLeadMap = new Map<string, Lead>();
  const sortedLeads = [...(leads || [])].sort(
    (a, b) => parseAnyTimestampMs(a.createdAt) - parseAnyTimestampMs(b.createdAt)
  );

  for (const lead of sortedLeads) {
    if (!lead || !lead.id) continue;
    if (excludeSimulation) {
      if (lead.isSimulation === true || lead.id === "lead-7") continue;
      if ((lead.sumberLeads || "").toLowerCase().includes("simulasi")) continue;
    }

    const canonicalPhone = normalizePhone(lead.nomorWa || lead.noWhatsapp || "");
    const dedupKey = canonicalPhone || `id:${lead.id}`;

    if (!uniqueLeadMap.has(dedupKey)) {
      uniqueLeadMap.set(dedupKey, lead);
    } else {
      // If earliest doc lacked metaAdCode but a later duplicate doc has it, preserve attribution without double-counting
      const existing = uniqueLeadMap.get(dedupKey)!;
      if (!existing.metaAdCode && lead.metaAdCode) {
        uniqueLeadMap.set(dedupKey, {
          ...existing,
          metaAdCode: lead.metaAdCode,
          latestMetaAdCode: lead.latestMetaAdCode || lead.metaAdCode,
          metaAdFirstSeenAt: lead.metaAdFirstSeenAt,
          metaAdLastSeenAt: lead.metaAdLastSeenAt,
        });
      }
    }
  }

  // Step 2: Filter to WIB date range and aggregate by structured attribution field
  const bucketMap = new Map<
    string,
    {
      code: string;
      totalLeads: number;
      todayLeads: number;
      spam: number;
      suspect: number;
      nq: number;
      validLeads: number;
      survey: number;
      booking: number;
      closing: number;
      leads: Lead[];
    }
  >();

  let multiTouchLeadCount = 0;

  for (const lead of uniqueLeadMap.values()) {
    const firstCode = (lead.metaAdCode || "").trim().toUpperCase();
    const lastCode = (lead.latestMetaAdCode || firstCode).trim().toUpperCase();
    const activeCode = attributionMode === "last_touch" ? lastCode : firstCode;

    // Strictly use structured attribution field (never free-text fallback)
    if (!activeCode) continue;

    const leadWibDate = toWibDateString(lead.createdAt);
    if (!isWibDateInRange(leadWibDate, startDate || undefined, endDate || undefined)) {
      continue;
    }

    if (firstCode && lastCode && firstCode !== lastCode) {
      multiTouchLeadCount++;
    }

    let bucket = bucketMap.get(activeCode);
    if (!bucket) {
      bucket = {
        code: activeCode,
        totalLeads: 0,
        todayLeads: 0,
        spam: 0,
        suspect: 0,
        nq: 0,
        validLeads: 0,
        survey: 0,
        booking: 0,
        closing: 0,
        leads: [],
      };
      bucketMap.set(activeCode, bucket);
    }

    bucket.totalLeads += 1;
    if (leadWibDate === todayWib) {
      bucket.todayLeads += 1;
    }
    const q = resolveLeadQuality(lead);
    if (q === "Spam") {
      bucket.spam += 1;
    } else {
      bucket.validLeads += 1;
      if (q === "Suspect") bucket.suspect += 1;
      else if (q === "NQ") bucket.nq += 1;
    }
    if (isLeadAtOrPastSurvey(lead.status)) {
      bucket.survey += 1;
    }
    if (isLeadAtOrPastBooking(lead.status)) {
      bucket.booking += 1;
    }
    if (isLeadClosed(lead.status)) {
      bucket.closing += 1;
    }
    bucket.leads.push(lead);
  }

  const rawRows = Array.from(bucketMap.values());
  const totals = rawRows.reduce(
    (acc, r) => ({
      totalLeads: acc.totalLeads + r.totalLeads,
      todayLeads: acc.todayLeads + r.todayLeads,
      spam: acc.spam + r.spam,
      suspect: acc.suspect + r.suspect,
      nq: acc.nq + r.nq,
      validLeads: acc.validLeads + r.validLeads,
      survey: acc.survey + r.survey,
      booking: acc.booking + r.booking,
      closing: acc.closing + r.closing,
    }),
    { totalLeads: 0, todayLeads: 0, spam: 0, suspect: 0, nq: 0, validLeads: 0, survey: 0, booking: 0, closing: 0 }
  );

  const rows: MetaAdCodeRow[] = rawRows
    .map((r) => ({
      ...r,
      validRatePct: r.totalLeads > 0 ? Number(((r.validLeads / r.totalLeads) * 100).toFixed(1)) : 0,
      sharePct: totals.totalLeads > 0 ? Number(((r.totalLeads / totals.totalLeads) * 100).toFixed(1)) : 0,
      surveyRatePct: r.totalLeads > 0 ? Number(((r.survey / r.totalLeads) * 100).toFixed(1)) : 0,
      closingRatePct: r.totalLeads > 0 ? Number(((r.closing / r.totalLeads) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.totalLeads - a.totalLeads || b.closing - a.closing || a.code.localeCompare(b.code));

  return {
    startDate,
    endDate,
    todayWib,
    attributionMode,
    rows,
    totals,
    multiTouchLeadCount,
  };
}

/**
 * Format Meta Ads performance report for WhatsApp delivery via WaAutomationService.
 * Dynamically prints every detected code in the period (zero fixed whitelist).
 */
export function formatMetaAdsWaReport(
  report: MetaAdCodePerformanceReport,
  options: { isManualTest?: boolean; periodLabel?: string } = {}
): string {
  const prefix = options.isManualTest ? "[TES] " : "";
  const rangeDetail =
    report.startDate && report.endDate
      ? `${formatWibDateDisplay(report.startDate)} – ${formatWibDateDisplay(report.endDate)}`
      : "Semua Periode";
  const periodLine = options.periodLabel
    ? `${options.periodLabel} (${rangeDetail})`
    : `7 Hari Terakhir (${rangeDetail})`;

  const codeBlocks =
    report.rows.length > 0
      ? report.rows
          .map(
            (r) =>
              `*${r.code}*\n` +
              `- Leads: ${r.totalLeads}${r.todayLeads > 0 ? ` (${r.todayLeads} hari ini)` : ""} | Valid: ${r.validLeads} (${r.validRatePct}%)${r.spam > 0 ? ` | Spam: ${r.spam}` : ""}${r.suspect > 0 ? ` | Suspect: ${r.suspect}` : ""}\n` +
              `- Survei: ${r.survey}\n` +
              `- Booking: ${r.booking}\n` +
              `- Closing: ${r.closing}`
          )
          .join("\n\n")
      : "_Belum ada leads bertag [META:KODE] pada periode ini._";

  return (
    `📊 *${prefix}LAPORAN META ADS — BEST CRM*\n\n` +
    `Periode: ${periodLine}\n\n` +
    `${codeBlocks}\n\n` +
    `*TOTAL*\n` +
    `- Leads: ${report.totals.totalLeads} (Valid: ${report.totals.validLeads} | Spam: ${report.totals.spam} | Suspect: ${report.totals.suspect})\n` +
    `- Survei: ${report.totals.survey}\n` +
    `- Booking: ${report.totals.booking}\n` +
    `- Closing: ${report.totals.closing}`
  );
}
