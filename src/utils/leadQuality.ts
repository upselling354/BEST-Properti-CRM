import { Lead, LeadQualityCategory } from "../types";

export type ResolvedLeadQuality = LeadQualityCategory | "Progressed";

export const NQ_REASON_PRESETS = [
  "SLIK / BI Checking",
  "Budget / DP Belum Masuk",
  "Lokasi Kurang Cocok",
  "Cari Rumah Subsidi",
  "Menunda / Tidak Jadi Beli",
  "Lainnya",
] as const;

export const SPAM_REASON_PRESETS = [
  "Spam Promosi / Bot",
  "Tidak Jelas / Ngaco",
  "Salah Sambung",
  "Nomor Tidak Aktif / Blokir",
] as const;

const SPAM_KEYWORDS = [
  "spam",
  "promosi",
  "penipuan",
  "judi",
  "slot",
  "pinjol",
  "bot",
  "salah sambung",
  "tidak jelas",
  "ga jelas",
  "gak jelas",
  "ngaco",
  "iseng",
  "nomor tidak aktif",
  "no tidak aktif",
  "nomor mati",
  "blokir",
  "fake",
];

const PROGRESSED_STATUS_TOKENS = [
  "warm",
  "hot",
  "rencana",
  "survey",
  "survei",
  "negosiasi",
  "booking",
  "refund",
  "closing",
  "akad",
];

function buildSearchableText(lead: Lead): string {
  const historyText = (lead.followUpHistory || [])
    .map((h) => `${h?.status || ""} ${h?.note || ""}`)
    .join(" ");
  return `${lead.nqReason || ""} ${lead.catatan || ""} ${historyText}`.toLowerCase();
}

export function hasSpamKeywordSignal(lead: Lead): boolean {
  const text = buildSearchableText(lead);
  return SPAM_KEYWORDS.some((kw) => text.includes(kw));
}

export function isProgressedPipelineStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  const st = status.trim().toLowerCase();
  if (!st || st.includes("cold") || st.includes("not qualified") || st === "nq") {
    return false;
  }
  return PROGRESSED_STATUS_TOKENS.some((token) => st.includes(token));
}

/**
 * Resolves a lead's 2nd-layer quality classification while keeping full backward
 * compatibility with historical records that predate `leadQuality`.
 *
 * Precedence:
 * 1. If the lead has already progressed into Warm / Hot / Survey / Negosiasi / Booking / Closing / Refund,
 *    treat it as "Progressed" so promoted leads are never misclassified by stale flags.
 * 2. Respect explicit `lead.leadQuality` ("Suspect" | "Spam" | "NQ").
 * 3. Fallback inference for historical Cold Leads & Not Qualified (NQ) leads.
 */
export function resolveLeadQuality(lead: Lead): ResolvedLeadQuality {
  if (!lead) return "Suspect";

  if (isProgressedPipelineStatus(lead.status)) {
    return "Progressed";
  }

  if (lead.leadQuality === "Spam" || lead.leadQuality === "Suspect" || lead.leadQuality === "NQ") {
    return lead.leadQuality;
  }

  const st = (lead.status || "").trim().toLowerCase();
  if (st.includes("not qualified") || st === "nq" || st.includes("reject")) {
    return hasSpamKeywordSignal(lead) ? "Spam" : "NQ";
  }

  if (hasSpamKeywordSignal(lead)) {
    return "Spam";
  }

  return "Suspect";
}

export function isSpamLead(lead: Lead): boolean {
  return resolveLeadQuality(lead) === "Spam";
}

export function isSuspectLead(lead: Lead): boolean {
  return resolveLeadQuality(lead) === "Suspect";
}

export function isNqQualityLead(lead: Lead): boolean {
  return resolveLeadQuality(lead) === "NQ";
}

export interface LeadQualityBreakdownSummary {
  totalGross: number;
  spamCount: number;
  spamPct: number;
  suspectCount: number;
  suspectPct: number;
  nqCount: number;
  nqPct: number;
  progressedCount: number;
  progressedPct: number;
  validNetCount: number;
  validNetPct: number;
  spamLeads: Lead[];
  suspectLeads: Lead[];
  nqLeads: Lead[];
  progressedLeads: Lead[];
  validNetLeads: Lead[];
}

export function computeLeadQualityBreakdown(leads: Lead[]): LeadQualityBreakdownSummary {
  const spamLeads: Lead[] = [];
  const suspectLeads: Lead[] = [];
  const nqLeads: Lead[] = [];
  const progressedLeads: Lead[] = [];
  const validNetLeads: Lead[] = [];

  for (const lead of leads || []) {
    if (!lead) continue;
    const q = resolveLeadQuality(lead);
    if (q === "Spam") {
      spamLeads.push(lead);
    } else {
      validNetLeads.push(lead);
      if (q === "Suspect") {
        suspectLeads.push(lead);
      } else if (q === "NQ") {
        nqLeads.push(lead);
      } else {
        progressedLeads.push(lead);
      }
    }
  }

  const totalGross = (leads || []).filter(Boolean).length;
  const pct = (n: number) => (totalGross > 0 ? Number(((n / totalGross) * 100).toFixed(1)) : 0);

  return {
    totalGross,
    spamCount: spamLeads.length,
    spamPct: pct(spamLeads.length),
    suspectCount: suspectLeads.length,
    suspectPct: pct(suspectLeads.length),
    nqCount: nqLeads.length,
    nqPct: pct(nqLeads.length),
    progressedCount: progressedLeads.length,
    progressedPct: pct(progressedLeads.length),
    validNetCount: validNetLeads.length,
    validNetPct: pct(validNetLeads.length),
    spamLeads,
    suspectLeads,
    nqLeads,
    progressedLeads,
    validNetLeads,
  };
}
