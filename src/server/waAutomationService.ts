import crypto from "crypto";
import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  orderBy,
  limit,
  where,
} from "firebase/firestore";
import { Lead, TeamMember } from "../types";
import { LeadService } from "./leadService";
import { normalizePhone, isLikelyRealPhoneNumber } from "./phoneUtils";
import {
  computeMetaAdCodePerformance,
  formatMetaAdsWaReport,
  getWibRollingDateRange,
} from "../utils/metaAdAttribution";
import { isSpamLead } from "../utils/leadQuality";

export type FuStageKey = "1" | "2" | "3" | "4" | "5";

export type FuLeadDateScope =
  | "all"
  | "this_month"
  | "month"
  | "custom_range"
  | "rolling_days";

export interface FuLeadDateWindow {
  scope: FuLeadDateScope;
  startMs: number | null;
  endMs: number | null;
  label: string;
}

export interface FuStageSchedule {
  enabled: boolean;
  delayValue: number;
  delayUnit: "minutes" | "hours" | "days";
}

export interface FuRunResult {
  success: boolean;
  sentCount: number;
  leadsReminded: number;
  surveyReminded?: number;
  slaEscalated?: number;
  timestamp: string;
  summary: string;
  errors?: string[];
}

export interface DailyRecapRunResult {
  success: boolean;
  date: string;
  totalLeadsToday: number;
  salesNotified: number;
  adminNotified: boolean;
  timestamp: string;
  summary: string;
  errors?: string[];
}

export interface AutoReplyRunResult {
  success: boolean;
  leadName: string;
  targetPhone: string;
  mode: "new_lead_only" | "cooldown" | "re_inquiry" | "manual_test";
  timestamp: string;
  summary: string;
  previewText?: string;
  error?: string | null;
}

export interface MetaAdsReportRunResult {
  success: boolean;
  date: string;
  startDate: string;
  endDate: string;
  totalLeads: number;
  totalSurvey: number;
  totalBooking: number;
  totalClosing: number;
  codesCount: number;
  sentTo: string[];
  timestamp: string;
  summary: string;
  previewText?: string;
  errors?: string[];
}

export interface WaAutomationConfig {
  cronSecret: string;

  // Feature 0: Auto-Reply Lead Baru & Re-Inquiry via Webhook (Replaces Fonnte Native Autoreply)
  autoReplyEnabled: boolean;
  autoReplyMode: "new_lead_only" | "cooldown";
  autoReplyCooldownHours: number;
  autoReplyTemplate: string;
  autoReplySaveToChat: boolean;
  autoReplyReInquiryEnabled: boolean;
  autoReplyReInquiryTemplate: string;
  reInquirySessionHours: number;
  notifySalesOnReInquiry: boolean;
  autoReplyLastResult?: AutoReplyRunResult | null;

  // Feature 1: Reminder Follow-Up 1-5 + High-Conversion Enhancements (A/B/C/D)
  fuReminderEnabled: boolean;
  fuActiveHoursStart: string; // HH:mm WIB
  fuActiveHoursEnd: string;   // HH:mm WIB
  fuSchedules: Record<FuStageKey, FuStageSchedule>;
  fuIncludePrefilledScript: boolean;
  fuStageScripts: Record<FuStageKey, string>;
  surveyReminderEnabled: boolean;
  slaEscalationEnabled: boolean;
  slaFu1Hours: number;
  slaHotLeadHours: number;
  slaAdminPhone: string;
  fuLeadDateScope: FuLeadDateScope;
  fuLeadMonth: string; // YYYY-MM
  fuLeadStartDate: string; // YYYY-MM-DD
  fuLeadEndDate: string; // YYYY-MM-DD
  fuLeadRollingDays: number;
  fuSurveyIgnoreDateFilter: boolean;
  fuLastRunAt?: string;
  fuLastResult?: FuRunResult | null;

  // Feature 2: Daily Leads Recap per Sales
  dailyRecapEnabled: boolean;
  dailyRecapTime: string; // HH:mm WIB
  dailyRecapSendToSales: boolean;
  dailyRecapSendToAdmin: boolean;
  dailyRecapAdminPhone: string;
  dailyRecapSkipZeroLeads: boolean;
  lastDailyRecapDate?: string; // YYYY-MM-DD WIB
  dailyRecapLastResult?: DailyRecapRunResult | null;

  // Feature 3: Meta Ads Performance WA Report (7 Hari Terakhir — default OFF until manual test succeeds)
  metaAdsReportEnabled: boolean;
  metaAdsReportTime: string; // HH:mm WIB
  metaAdsReportAdminPhone: string;
  lastMetaAdsReportDate?: string; // YYYY-MM-DD WIB
  metaAdsReportLastResult?: MetaAdsReportRunResult | null;

  lastCronPingAt?: string;
  updatedAt?: string;
}

export type WaSendFn = (options: {
  phone: string;
  text: string;
}) => Promise<{ success: boolean; providerMessageId: string; error?: string }>;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const TERMINAL_LEAD_STATUSES = new Set([
  "Closing",
  "Booking",
  "Refund",
  "Not Qualified (NQ)",
]);
const INDONESIAN_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

export const DEFAULT_FU_SCHEDULES: Record<FuStageKey, FuStageSchedule> = {
  "1": { enabled: true, delayValue: 2, delayUnit: "hours" },
  "2": { enabled: true, delayValue: 1, delayUnit: "days" },
  "3": { enabled: true, delayValue: 3, delayUnit: "days" },
  "4": { enabled: true, delayValue: 5, delayUnit: "days" },
  "5": { enabled: true, delayValue: 7, delayUnit: "days" },
};

export const DEFAULT_FU_STAGE_SCRIPTS: Record<FuStageKey, string> = {
  "1": "Halo Kak {name}, saya {sales} dari {proyek}. Terima kasih sudah menghubungi kami. Boleh info tipe unit yang diminati & rencana pembayarannya (KPR atau Cash) supaya saya kirimkan rincian promo terbaiknya?",
  "2": "Halo Kak {name}, izin follow up info {proyek} ya. Bulan ini masih ada promo menarik & simulasi cicilan KPR ringan. Boleh saya bantu hitungkan estimasi angsurannya sesuai budget Kakak?",
  "3": "Halo Kak {name}, bagaimana rencana hunian di {proyek}? Kalau ada waktu luang minggu ini, yuk saya bantu jadwalkan survei lokasi supaya bisa lihat langsung unit contoh & lingkungannya. Enaknya hari apa Kak?",
  "4": "Halo Kak {name}, sekadar update untuk {proyek} saat ini unit promo semakin terbatas & progres lapangan terus berjalan. Mumpung harga belum naik, apakah Kakak tertarik saya kunci jadwal kunjungan lokasinya?",
  "5": "Halo Kak {name}, izin konfirmasi terakhir terkait rencana unit di {proyek}. Apakah ada kendala di DP, lokasi, atau skema KPR yang bisa saya bantu carikan solusinya? Kabari saja ya Kak, dengan senang hati saya bantu.",
};

const HIGH_INTENT_STATUSES = new Set([
  "Hot Leads",
  "Rencana Survei",
  "Survey",
  "Negosiasi",
]);

export const DEFAULT_AUTO_REPLY_TEMPLATE =
  "Halo {name}! Terima kasih telah menghubungi kami. Pesan Anda sudah kami terima dan akan segera dibantu oleh tim marketing kami ({sales}). Mohon ditunggu sebentar ya 🙏";

export const DEFAULT_REINQUIRY_AUTO_REPLY_TEMPLATE =
  "Halo Kak {name}! Terima kasih telah menghubungi kami kembali mengenai {proyek}. Tim konsultan kami ({sales}) akan segera membantu memberikan info terbarunya ya 🙏";

// Short-term in-memory anti-duplicate guard (prevents double reply if Fonnte retries webhook rapidly)
const recentAutoReplyLock = new Map<string, number>();

export function renderAutoReplyTemplate(
  template: string,
  vars: { leadName?: string; salesName?: string; projectName?: string; inboundCount?: number }
): string {
  const rawName = String(vars.leadName || "").trim();
  const isGenericName =
    !rawName ||
    /^whatsapp\s+\d+/i.test(rawName) ||
    /^prospek\s+(wa\s+)?[\d(]/i.test(rawName) ||
    /^[\d+\-\s~._]+$/.test(rawName);
  const safeName = isGenericName ? "Bapak/Ibu" : rawName;
  const safeSales = String(vars.salesName || "").trim() || "Tim Marketing Kami";
  const safeProject = String(vars.projectName || "").trim() || "Properti Kami";
  const safeCount = String(vars.inboundCount && vars.inboundCount >= 1 ? vars.inboundCount : 1);

  return String(template || DEFAULT_AUTO_REPLY_TEMPLATE)
    .replace(/\{name\}|\{nama\}/gi, safeName)
    .replace(/\{sales\}|\{cs\}/gi, safeSales)
    .replace(/\{proyek\}|\{project\}/gi, safeProject)
    .replace(/\{count\}|\{kali\}/gi, safeCount)
    .trim();
}

export function createDefaultAutomationConfig(cronSecret?: string): WaAutomationConfig {
  return {
    cronSecret: cronSecret || crypto.randomBytes(16).toString("hex"),

    autoReplyEnabled: false,
    autoReplyMode: "new_lead_only",
    autoReplyCooldownHours: 24,
    autoReplyTemplate: DEFAULT_AUTO_REPLY_TEMPLATE,
    autoReplySaveToChat: true,
    autoReplyReInquiryEnabled: true,
    autoReplyReInquiryTemplate: DEFAULT_REINQUIRY_AUTO_REPLY_TEMPLATE,
    reInquirySessionHours: 24,
    notifySalesOnReInquiry: true,
    autoReplyLastResult: null,

    fuReminderEnabled: false,
    fuActiveHoursStart: "08:00",
    fuActiveHoursEnd: "20:00",
    fuSchedules: {
      "1": { ...DEFAULT_FU_SCHEDULES["1"] },
      "2": { ...DEFAULT_FU_SCHEDULES["2"] },
      "3": { ...DEFAULT_FU_SCHEDULES["3"] },
      "4": { ...DEFAULT_FU_SCHEDULES["4"] },
      "5": { ...DEFAULT_FU_SCHEDULES["5"] },
    },
    fuIncludePrefilledScript: true,
    fuStageScripts: { ...DEFAULT_FU_STAGE_SCRIPTS },
    surveyReminderEnabled: true,
    slaEscalationEnabled: true,
    slaFu1Hours: 4,
    slaHotLeadHours: 24,
    slaAdminPhone: "",
    fuLeadDateScope: "all",
    fuLeadMonth: "",
    fuLeadStartDate: "",
    fuLeadEndDate: "",
    fuLeadRollingDays: 30,
    fuSurveyIgnoreDateFilter: true,
    fuLastRunAt: "",
    fuLastResult: null,

    dailyRecapEnabled: false,
    dailyRecapTime: "17:00",
    dailyRecapSendToSales: true,
    dailyRecapSendToAdmin: true,
    dailyRecapAdminPhone: "",
    dailyRecapSkipZeroLeads: true,
    lastDailyRecapDate: "",
    dailyRecapLastResult: null,

    metaAdsReportEnabled: false,
    metaAdsReportTime: "18:00",
    metaAdsReportAdminPhone: "",
    lastMetaAdsReportDate: "",
    metaAdsReportLastResult: null,

    lastCronPingAt: "",
    updatedAt: new Date().toISOString(),
  };
}

function parseTimestampMs(raw: any): number {
  if (raw === null || raw === undefined || raw === "") return 0;
  if (typeof raw?.toDate === "function") {
    try {
      return raw.toDate().getTime();
    } catch {
      return 0;
    }
  }
  if (typeof raw?.seconds === "number" && Number.isFinite(raw.seconds)) {
    return raw.seconds * 1000;
  }
  if (raw instanceof Date) {
    return isNaN(raw.getTime()) ? 0 : raw.getTime();
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 1_000_000_000_000 ? raw * 1000 : raw;
  }
  const str = String(raw).trim();
  if (/^\d{9,15}$/.test(str)) {
    const n = Number(str);
    return n < 1_000_000_000_000 ? n * 1000 : n;
  }
  const parsed = Date.parse(str);
  return isNaN(parsed) ? 0 : parsed;
}

export function getWibParts(now: Date = new Date()) {
  const wibDate = new Date(now.getTime() + WIB_OFFSET_MS);
  const year = wibDate.getUTCFullYear();
  const monthIdx = wibDate.getUTCMonth();
  const day = wibDate.getUTCDate();
  const hours = wibDate.getUTCHours();
  const minutes = wibDate.getUTCMinutes();

  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    dateStr: `${year}-${pad(monthIdx + 1)}-${pad(day)}`,
    timeStr: `${pad(hours)}:${pad(minutes)}`,
    minutesOfDay: hours * 60 + minutes,
    displayDate: `${day} ${INDONESIAN_MONTHS[monthIdx]} ${year}`,
  };
}

function toWibDateStr(rawTimestamp: any): string {
  const ms = parseTimestampMs(rawTimestamp);
  if (!ms) return "";
  return getWibParts(new Date(ms)).dateStr;
}

function parseHHmmToMinutes(hhmm: string | undefined, fallbackMinutes: number): number {
  if (!hhmm || typeof hhmm !== "string") return fallbackMinutes;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallbackMinutes;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}

function formatDelayLabel(schedule: FuStageSchedule): string {
  const unitLabel =
    schedule.delayUnit === "minutes" ? "menit" : schedule.delayUnit === "hours" ? "jam" : "hari";
  return `${schedule.delayValue} ${unitLabel}`;
}

function formatOverdueDuration(elapsedMs: number): string {
  const mins = Math.max(1, Math.floor(elapsedMs / 60_000));
  if (mins < 60) return `${mins} menit`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days} hari ${remHours} jam` : `${days} hari`;
}

function buildWaMeLink(
  cleanWa: string,
  includePrefilledScript: boolean,
  scriptTemplate: string,
  vars: { leadName?: string; salesName?: string; projectName?: string }
): string {
  if (!includePrefilledScript || !scriptTemplate.trim()) {
    return `https://wa.me/${cleanWa}`;
  }
  const rendered = renderAutoReplyTemplate(scriptTemplate, vars);
  return `https://wa.me/${cleanWa}?text=${encodeURIComponent(rendered)}`;
}

function extractIsoDay(rawDate: any): string {
  if (!rawDate) return "";
  const str = String(rawDate).trim();
  const directMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (directMatch) return directMatch[1];
  return toWibDateStr(rawDate);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function sanitizeSchedules(input: any): Record<FuStageKey, FuStageSchedule> {
  const keys: FuStageKey[] = ["1", "2", "3", "4", "5"];
  const result = {} as Record<FuStageKey, FuStageSchedule>;
  for (const k of keys) {
    const def = DEFAULT_FU_SCHEDULES[k];
    const item = input?.[k];
    const unit =
      item?.delayUnit === "minutes" || item?.delayUnit === "hours" || item?.delayUnit === "days"
        ? item.delayUnit
        : def.delayUnit;
    const rawVal = Number(item?.delayValue);
    const maxVal = unit === "minutes" ? 1440 : 365;
    const val = Number.isFinite(rawVal) && rawVal >= 1 ? Math.min(maxVal, Math.round(rawVal)) : def.delayValue;
    result[k] = {
      enabled: typeof item?.enabled === "boolean" ? item.enabled : def.enabled,
      delayValue: val,
      delayUnit: unit,
    };
  }
  return result;
}

function sanitizeStageScripts(input: any): Record<FuStageKey, string> {
  const keys: FuStageKey[] = ["1", "2", "3", "4", "5"];
  const result = {} as Record<FuStageKey, string>;
  for (const k of keys) {
    const raw = input?.[k];
    result[k] =
      typeof raw === "string" && raw.trim().length > 0
        ? raw.trim().slice(0, 1000)
        : DEFAULT_FU_STAGE_SCRIPTS[k];
  }
  return result;
}

const VALID_FU_DATE_SCOPES = new Set<FuLeadDateScope>([
  "all",
  "this_month",
  "month",
  "custom_range",
  "rolling_days",
]);

function sanitizeFuLeadDateScope(raw: any): FuLeadDateScope {
  return typeof raw === "string" && VALID_FU_DATE_SCOPES.has(raw as FuLeadDateScope)
    ? (raw as FuLeadDateScope)
    : "all";
}

function sanitizeYearMonth(raw: any): string {
  if (typeof raw !== "string") return "";
  const match = raw.trim().match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  return match ? `${match[1]}-${match[2]}` : "";
}

function sanitizeIsoDate(raw: any): string {
  if (typeof raw !== "string") return "";
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return "";
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function sanitizeRollingDays(raw: any, fallback = 30): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(365, Math.round(n));
}

function wibStartOfDayMs(isoDay: string): number {
  const [y, m, d] = isoDay.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 0, 0, 0, 0) - WIB_OFFSET_MS;
}

function wibEndOfDayMs(isoDay: string): number {
  const [y, m, d] = isoDay.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 23, 59, 59, 999) - WIB_OFFSET_MS;
}

function formatWibDayLabel(isoDay: string): string {
  const [y, m, d] = isoDay.split("-").map(Number);
  return `${d} ${INDONESIAN_MONTHS[m - 1] || m} ${y}`;
}

export function resolveFuLeadDateWindow(
  config: Pick<
    WaAutomationConfig,
    "fuLeadDateScope" | "fuLeadMonth" | "fuLeadStartDate" | "fuLeadEndDate" | "fuLeadRollingDays"
  >,
  now: Date = new Date()
): FuLeadDateWindow {
  const scope = sanitizeFuLeadDateScope(config.fuLeadDateScope);
  const wibToday = getWibParts(now).dateStr;
  const pad = (n: number) => String(n).padStart(2, "0");

  if (scope === "this_month") {
    const [y, m] = wibToday.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const startDay = `${y}-${pad(m)}-01`;
    const endDay = `${y}-${pad(m)}-${pad(lastDay)}`;
    return {
      scope,
      startMs: wibStartOfDayMs(startDay),
      endMs: wibEndOfDayMs(endDay),
      label: `Bulan Ini (${INDONESIAN_MONTHS[m - 1]} ${y})`,
    };
  }

  if (scope === "month") {
    const ym = sanitizeYearMonth(config.fuLeadMonth) || wibToday.slice(0, 7);
    const [y, m] = ym.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const startDay = `${y}-${pad(m)}-01`;
    const endDay = `${y}-${pad(m)}-${pad(lastDay)}`;
    return {
      scope,
      startMs: wibStartOfDayMs(startDay),
      endMs: wibEndOfDayMs(endDay),
      label: `Bulan ${INDONESIAN_MONTHS[m - 1]} ${y}`,
    };
  }

  if (scope === "custom_range") {
    let startDay = sanitizeIsoDate(config.fuLeadStartDate);
    let endDay = sanitizeIsoDate(config.fuLeadEndDate);
    if (startDay && endDay && startDay > endDay) {
      const tmp = startDay;
      startDay = endDay;
      endDay = tmp;
    }
    if (!startDay && !endDay) {
      return {
        scope: "all",
        startMs: null,
        endMs: null,
        label: "Semua Periode",
      };
    }
    const startMs = startDay ? wibStartOfDayMs(startDay) : null;
    const endMs = endDay ? wibEndOfDayMs(endDay) : null;
    const label =
      startDay && endDay
        ? `${formatWibDayLabel(startDay)} s/d ${formatWibDayLabel(endDay)}`
        : startDay
          ? `Mulai ${formatWibDayLabel(startDay)}`
          : `Sampai ${formatWibDayLabel(endDay)}`;
    return { scope, startMs, endMs, label };
  }

  if (scope === "rolling_days") {
    const days = sanitizeRollingDays(config.fuLeadRollingDays, 30);
    const [y, m, d] = wibToday.split("-").map(Number);
    const startUtcDate = new Date(Date.UTC(y, m - 1, d - (days - 1)));
    const startDay = `${startUtcDate.getUTCFullYear()}-${pad(startUtcDate.getUTCMonth() + 1)}-${pad(startUtcDate.getUTCDate())}`;
    return {
      scope,
      startMs: wibStartOfDayMs(startDay),
      endMs: null,
      label: `${days} Hari Terakhir`,
    };
  }

  return {
    scope: "all",
    startMs: null,
    endMs: null,
    label: "Semua Periode",
  };
}

export class WaAutomationService {
  private static readonly CONFIG_DOC_ID = "wa_automation_config";
  private static readonly CONFIG_CACHE_TTL_MS = 30_000;
  private static cachedConfig: WaAutomationConfig | null = null;
  private static cachedConfigAt = 0;

  /**
   * Load or auto-initialize automation configuration from Firestore (with 30s in-memory hot cache)
   */
  static async getConfig(db: Firestore, forceFresh = false): Promise<WaAutomationConfig> {
    const nowMs = Date.now();
    if (!forceFresh && this.cachedConfig && nowMs - this.cachedConfigAt < this.CONFIG_CACHE_TTL_MS) {
      return this.cachedConfig;
    }

    const ref = doc(db, "settings", this.CONFIG_DOC_ID);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const data = snap.data() as Partial<WaAutomationConfig>;
      const defaults = createDefaultAutomationConfig(data.cronSecret || undefined);
      const merged: WaAutomationConfig = {
        ...defaults,
        ...data,
        cronSecret: data.cronSecret && data.cronSecret.trim().length >= 8 ? data.cronSecret.trim() : defaults.cronSecret,
        autoReplyEnabled: Boolean(data.autoReplyEnabled),
        autoReplyMode: data.autoReplyMode === "cooldown" ? "cooldown" : "new_lead_only",
        autoReplyCooldownHours:
          Number.isFinite(Number(data.autoReplyCooldownHours)) && Number(data.autoReplyCooldownHours) >= 1
            ? Math.min(720, Math.round(Number(data.autoReplyCooldownHours)))
            : defaults.autoReplyCooldownHours,
        autoReplyTemplate:
          typeof data.autoReplyTemplate === "string" && data.autoReplyTemplate.trim().length > 0
            ? data.autoReplyTemplate
            : defaults.autoReplyTemplate,
        autoReplySaveToChat:
          typeof data.autoReplySaveToChat === "boolean" ? data.autoReplySaveToChat : defaults.autoReplySaveToChat,
        autoReplyReInquiryEnabled:
          typeof data.autoReplyReInquiryEnabled === "boolean"
            ? data.autoReplyReInquiryEnabled
            : defaults.autoReplyReInquiryEnabled,
        autoReplyReInquiryTemplate:
          typeof data.autoReplyReInquiryTemplate === "string" && data.autoReplyReInquiryTemplate.trim().length > 0
            ? data.autoReplyReInquiryTemplate
            : defaults.autoReplyReInquiryTemplate,
        reInquirySessionHours:
          Number.isFinite(Number(data.reInquirySessionHours)) && Number(data.reInquirySessionHours) >= 1
            ? Math.min(720, Math.round(Number(data.reInquirySessionHours)))
            : defaults.reInquirySessionHours,
        notifySalesOnReInquiry:
          typeof data.notifySalesOnReInquiry === "boolean"
            ? data.notifySalesOnReInquiry
            : defaults.notifySalesOnReInquiry,
        fuSchedules: sanitizeSchedules(data.fuSchedules),
        fuIncludePrefilledScript:
          typeof data.fuIncludePrefilledScript === "boolean"
            ? data.fuIncludePrefilledScript
            : defaults.fuIncludePrefilledScript,
        fuStageScripts: sanitizeStageScripts(data.fuStageScripts),
        surveyReminderEnabled:
          typeof data.surveyReminderEnabled === "boolean"
            ? data.surveyReminderEnabled
            : defaults.surveyReminderEnabled,
        slaEscalationEnabled:
          typeof data.slaEscalationEnabled === "boolean"
            ? data.slaEscalationEnabled
            : defaults.slaEscalationEnabled,
        slaFu1Hours:
          Number.isFinite(Number(data.slaFu1Hours)) && Number(data.slaFu1Hours) >= 1
            ? Math.min(168, Math.round(Number(data.slaFu1Hours)))
            : defaults.slaFu1Hours,
        slaHotLeadHours:
          Number.isFinite(Number(data.slaHotLeadHours)) && Number(data.slaHotLeadHours) >= 1
            ? Math.min(336, Math.round(Number(data.slaHotLeadHours)))
            : defaults.slaHotLeadHours,
        slaAdminPhone: typeof data.slaAdminPhone === "string" ? data.slaAdminPhone : "",
        fuLeadDateScope: sanitizeFuLeadDateScope(data.fuLeadDateScope),
        fuLeadMonth: sanitizeYearMonth(data.fuLeadMonth),
        fuLeadStartDate: sanitizeIsoDate(data.fuLeadStartDate),
        fuLeadEndDate: sanitizeIsoDate(data.fuLeadEndDate),
        fuLeadRollingDays: sanitizeRollingDays(data.fuLeadRollingDays, defaults.fuLeadRollingDays),
        fuSurveyIgnoreDateFilter:
          typeof data.fuSurveyIgnoreDateFilter === "boolean"
            ? data.fuSurveyIgnoreDateFilter
            : defaults.fuSurveyIgnoreDateFilter,
        fuActiveHoursStart: data.fuActiveHoursStart || defaults.fuActiveHoursStart,
        fuActiveHoursEnd: data.fuActiveHoursEnd || defaults.fuActiveHoursEnd,
        dailyRecapTime: data.dailyRecapTime || defaults.dailyRecapTime,
        dailyRecapAdminPhone: typeof data.dailyRecapAdminPhone === "string" ? data.dailyRecapAdminPhone : "",
        metaAdsReportEnabled: Boolean(data.metaAdsReportEnabled),
        metaAdsReportTime: data.metaAdsReportTime || defaults.metaAdsReportTime,
        metaAdsReportAdminPhone: typeof data.metaAdsReportAdminPhone === "string" ? data.metaAdsReportAdminPhone : "",
      };

      // Persist generated cronSecret once if it was missing
      if (!data.cronSecret) {
        await setDoc(ref, { cronSecret: merged.cronSecret, updatedAt: new Date().toISOString() }, { merge: true });
      }
      this.cachedConfig = merged;
      this.cachedConfigAt = nowMs;
      return merged;
    }

    const fresh = createDefaultAutomationConfig();
    await setDoc(ref, fresh);
    this.cachedConfig = fresh;
    this.cachedConfigAt = nowMs;
    return fresh;
  }

  /**
   * Save updated automation configuration from Admin Settings UI
   */
  static async saveConfig(
    db: Firestore,
    updates: Partial<WaAutomationConfig> & { regenerateSecret?: boolean }
  ): Promise<WaAutomationConfig> {
    const current = await this.getConfig(db, true);
    const parsedCooldown = Number(updates.autoReplyCooldownHours);
    const parsedReInquiryHours = Number(updates.reInquirySessionHours);
    const nextConfig: WaAutomationConfig = {
      ...current,
      cronSecret: updates.regenerateSecret
        ? crypto.randomBytes(16).toString("hex")
        : current.cronSecret,
      autoReplyEnabled:
        updates.autoReplyEnabled !== undefined ? Boolean(updates.autoReplyEnabled) : current.autoReplyEnabled,
      autoReplyMode:
        updates.autoReplyMode === "cooldown" || updates.autoReplyMode === "new_lead_only"
          ? updates.autoReplyMode
          : current.autoReplyMode,
      autoReplyCooldownHours:
        updates.autoReplyCooldownHours !== undefined && Number.isFinite(parsedCooldown) && parsedCooldown >= 1
          ? Math.min(720, Math.round(parsedCooldown))
          : current.autoReplyCooldownHours,
      autoReplyTemplate:
        typeof updates.autoReplyTemplate === "string"
          ? updates.autoReplyTemplate.trim().slice(0, 2000) || DEFAULT_AUTO_REPLY_TEMPLATE
          : current.autoReplyTemplate,
      autoReplySaveToChat:
        updates.autoReplySaveToChat !== undefined ? Boolean(updates.autoReplySaveToChat) : current.autoReplySaveToChat,
      autoReplyReInquiryEnabled:
        updates.autoReplyReInquiryEnabled !== undefined
          ? Boolean(updates.autoReplyReInquiryEnabled)
          : current.autoReplyReInquiryEnabled,
      autoReplyReInquiryTemplate:
        typeof updates.autoReplyReInquiryTemplate === "string"
          ? updates.autoReplyReInquiryTemplate.trim().slice(0, 2000) || DEFAULT_REINQUIRY_AUTO_REPLY_TEMPLATE
          : current.autoReplyReInquiryTemplate,
      reInquirySessionHours:
        updates.reInquirySessionHours !== undefined && Number.isFinite(parsedReInquiryHours) && parsedReInquiryHours >= 1
          ? Math.min(720, Math.round(parsedReInquiryHours))
          : current.reInquirySessionHours,
      notifySalesOnReInquiry:
        updates.notifySalesOnReInquiry !== undefined
          ? Boolean(updates.notifySalesOnReInquiry)
          : current.notifySalesOnReInquiry,
      fuReminderEnabled:
        updates.fuReminderEnabled !== undefined ? Boolean(updates.fuReminderEnabled) : current.fuReminderEnabled,
      fuActiveHoursStart:
        typeof updates.fuActiveHoursStart === "string" && /^\d{1,2}:\d{2}$/.test(updates.fuActiveHoursStart)
          ? updates.fuActiveHoursStart
          : current.fuActiveHoursStart,
      fuActiveHoursEnd:
        typeof updates.fuActiveHoursEnd === "string" && /^\d{1,2}:\d{2}$/.test(updates.fuActiveHoursEnd)
          ? updates.fuActiveHoursEnd
          : current.fuActiveHoursEnd,
      fuSchedules: updates.fuSchedules ? sanitizeSchedules(updates.fuSchedules) : current.fuSchedules,
      fuIncludePrefilledScript:
        updates.fuIncludePrefilledScript !== undefined
          ? Boolean(updates.fuIncludePrefilledScript)
          : current.fuIncludePrefilledScript,
      fuStageScripts: updates.fuStageScripts ? sanitizeStageScripts(updates.fuStageScripts) : current.fuStageScripts,
      surveyReminderEnabled:
        updates.surveyReminderEnabled !== undefined
          ? Boolean(updates.surveyReminderEnabled)
          : current.surveyReminderEnabled,
      slaEscalationEnabled:
        updates.slaEscalationEnabled !== undefined
          ? Boolean(updates.slaEscalationEnabled)
          : current.slaEscalationEnabled,
      slaFu1Hours:
        updates.slaFu1Hours !== undefined && Number.isFinite(Number(updates.slaFu1Hours)) && Number(updates.slaFu1Hours) >= 1
          ? Math.min(168, Math.round(Number(updates.slaFu1Hours)))
          : current.slaFu1Hours,
      slaHotLeadHours:
        updates.slaHotLeadHours !== undefined && Number.isFinite(Number(updates.slaHotLeadHours)) && Number(updates.slaHotLeadHours) >= 1
          ? Math.min(336, Math.round(Number(updates.slaHotLeadHours)))
          : current.slaHotLeadHours,
      slaAdminPhone:
        updates.slaAdminPhone !== undefined ? String(updates.slaAdminPhone).trim() : current.slaAdminPhone,
      fuLeadDateScope:
        updates.fuLeadDateScope !== undefined
          ? sanitizeFuLeadDateScope(updates.fuLeadDateScope)
          : current.fuLeadDateScope,
      fuLeadMonth:
        updates.fuLeadMonth !== undefined
          ? sanitizeYearMonth(updates.fuLeadMonth)
          : current.fuLeadMonth,
      fuLeadStartDate:
        updates.fuLeadStartDate !== undefined
          ? sanitizeIsoDate(updates.fuLeadStartDate)
          : current.fuLeadStartDate,
      fuLeadEndDate:
        updates.fuLeadEndDate !== undefined
          ? sanitizeIsoDate(updates.fuLeadEndDate)
          : current.fuLeadEndDate,
      fuLeadRollingDays:
        updates.fuLeadRollingDays !== undefined
          ? sanitizeRollingDays(updates.fuLeadRollingDays, current.fuLeadRollingDays)
          : current.fuLeadRollingDays,
      fuSurveyIgnoreDateFilter:
        updates.fuSurveyIgnoreDateFilter !== undefined
          ? Boolean(updates.fuSurveyIgnoreDateFilter)
          : current.fuSurveyIgnoreDateFilter,
      dailyRecapEnabled:
        updates.dailyRecapEnabled !== undefined ? Boolean(updates.dailyRecapEnabled) : current.dailyRecapEnabled,
      dailyRecapTime:
        typeof updates.dailyRecapTime === "string" && /^\d{1,2}:\d{2}$/.test(updates.dailyRecapTime)
          ? updates.dailyRecapTime
          : current.dailyRecapTime,
      dailyRecapSendToSales:
        updates.dailyRecapSendToSales !== undefined ? Boolean(updates.dailyRecapSendToSales) : current.dailyRecapSendToSales,
      dailyRecapSendToAdmin:
        updates.dailyRecapSendToAdmin !== undefined ? Boolean(updates.dailyRecapSendToAdmin) : current.dailyRecapSendToAdmin,
      dailyRecapAdminPhone:
        updates.dailyRecapAdminPhone !== undefined ? String(updates.dailyRecapAdminPhone).trim() : current.dailyRecapAdminPhone,
      dailyRecapSkipZeroLeads:
        updates.dailyRecapSkipZeroLeads !== undefined ? Boolean(updates.dailyRecapSkipZeroLeads) : current.dailyRecapSkipZeroLeads,
      metaAdsReportEnabled:
        updates.metaAdsReportEnabled !== undefined ? Boolean(updates.metaAdsReportEnabled) : current.metaAdsReportEnabled,
      metaAdsReportTime:
        typeof updates.metaAdsReportTime === "string" && /^\d{1,2}:\d{2}$/.test(updates.metaAdsReportTime)
          ? updates.metaAdsReportTime
          : current.metaAdsReportTime,
      metaAdsReportAdminPhone:
        updates.metaAdsReportAdminPhone !== undefined
          ? String(updates.metaAdsReportAdminPhone).trim()
          : current.metaAdsReportAdminPhone,
      updatedAt: new Date().toISOString(),
    };

    await setDoc(doc(db, "settings", this.CONFIG_DOC_ID), nextConfig, { merge: true });
    this.cachedConfig = nextConfig;
    this.cachedConfigAt = Date.now();
    return nextConfig;
  }

  /**
   * Feature 0: Real-Time Auto-Reply for Inbound WhatsApp Leads (via Webhook)
   * Safe & non-blocking: never breaks lead creation, Chat CRM, or Sales Rotator.
   */
  static async handleInboundAutoReply(
    db: Firestore,
    sendFn: WaSendFn,
    params: {
      phone: string;
      leadId?: string;
      leadName?: string;
      leadAction?: string;
      conversationId?: string;
      assignedSalesName?: string;
      deviceId?: string;
      isSimulation?: boolean;
      isReInquirySession?: boolean;
      inboundCount?: number;
    }
  ): Promise<{ sent: boolean; skippedReason?: string; error?: string; providerMessageId?: string }> {
    try {
      if (params.isSimulation) {
        return { sent: false, skippedReason: "simulation_ignored" };
      }

      const cleanPhone = normalizePhone(params.phone);
      if (!isLikelyRealPhoneNumber(cleanPhone)) {
        return { sent: false, skippedReason: "invalid_phone" };
      }

      // Guard against self-reply loop if sender matches Fonnte device phone
      if (params.deviceId && normalizePhone(params.deviceId) === cleanPhone) {
        return { sent: false, skippedReason: "self_device" };
      }

      const config = await this.getConfig(db);
      if (!config.autoReplyEnabled) {
        return { sent: false, skippedReason: "disabled" };
      }

      const isBrandNewLead = params.leadAction === "created";
      const isReturningLeadSession =
        params.leadAction === "updated_existing" && Boolean(params.isReInquirySession);
      const useReInquiryFlow = isReturningLeadSession && config.autoReplyReInquiryEnabled;

      const template = useReInquiryFlow
        ? (config.autoReplyReInquiryTemplate || config.autoReplyTemplate || "").trim()
        : (config.autoReplyTemplate || "").trim();
      if (!template) {
        return { sent: false, skippedReason: "empty_template" };
      }

      // Short-term in-memory anti-duplicate guard (60 seconds per phone)
      const nowMs = Date.now();
      const lastMemMs = recentAutoReplyLock.get(cleanPhone) || 0;
      if (nowMs - lastMemMs < 60_000) {
        return { sent: false, skippedReason: "recent_memory_lock" };
      }

      // Mode 1: Reply on brand-new leads OR returning old leads in a fresh session (when enabled)
      if (config.autoReplyMode === "new_lead_only" && !isBrandNewLead && !useReInquiryFlow) {
        return { sent: false, skippedReason: "existing_lead_new_only_mode" };
      }

      // Inspect lead doc for project name & lastAutoReplyAt (needed for cooldown & anti-duplicate)
      let projectName = "";
      let lastAutoReplyMs = 0;
      if (params.leadId) {
        try {
          const leadSnap = await getDoc(doc(db, "leads", params.leadId));
          if (leadSnap.exists()) {
            const leadData = leadSnap.data() as any;
            projectName = String(leadData.namaProyek || "").trim();
            lastAutoReplyMs = parseTimestampMs(leadData.lastAutoReplyAt);
          }
        } catch (leadReadErr) {
          console.warn("[WaAutomation] Non-fatal error reading lead for auto-reply:", leadReadErr);
        }
      }

      // Anti-duplicate persistent guard (even across serverless cold starts)
      if (lastAutoReplyMs > 0) {
        if (useReInquiryFlow) {
          const reInquiryCooldownMs = Math.max(1, config.reInquirySessionHours || config.autoReplyCooldownHours || 24) * 3_600_000;
          if (nowMs - lastAutoReplyMs < reInquiryCooldownMs) {
            return { sent: false, skippedReason: "reinquiry_cooldown_active" };
          }
        } else if (config.autoReplyMode === "new_lead_only") {
          return { sent: false, skippedReason: "already_replied_lead" };
        } else {
          const cooldownMs = Math.max(1, config.autoReplyCooldownHours || 24) * 3_600_000;
          if (nowMs - lastAutoReplyMs < cooldownMs) {
            return { sent: false, skippedReason: "cooldown_active" };
          }
        }
      }

      // Lock phone in memory before outbound HTTP call
      recentAutoReplyLock.set(cleanPhone, nowMs);
      if (recentAutoReplyLock.size > 500) {
        const oldestKey = recentAutoReplyLock.keys().next().value;
        if (oldestKey) recentAutoReplyLock.delete(oldestKey);
      }

      const replyText = renderAutoReplyTemplate(template, {
        leadName: params.leadName,
        salesName: params.assignedSalesName,
        projectName,
        inboundCount: params.inboundCount,
      });

      const sendRes = await sendFn({ phone: cleanPhone, text: replyText });
      const nowIso = new Date().toISOString();

      if (sendRes.success) {
        // Persist outbound auto-reply in Chat CRM (keeps unreadCount intact so Sales still sees unread badge!)
        if (config.autoReplySaveToChat) {
          try {
            const targetConvId = params.conversationId || `conv-${cleanPhone}`;
            const autoMsgId = `msg-auto-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
            await setDoc(doc(db, "chat_messages", autoMsgId), {
              id: autoMsgId,
              conversationId: targetConvId,
              providerMessageId: sendRes.providerMessageId || autoMsgId,
              direction: "outbound",
              text: replyText,
              status: "sent",
              createdAt: nowIso,
              senderName: "Auto-Reply CRM",
            });
            await setDoc(
              doc(db, "chat_conversations", targetConvId),
              {
                lastAutoReplyAt: nowIso,
                updatedAt: nowIso,
              },
              { merge: true }
            );
          } catch (chatErr) {
            console.warn("[WaAutomation] Notice saving auto-reply to Chat CRM:", chatErr);
          }
        }

        if (params.leadId) {
          try {
            await setDoc(doc(db, "leads", params.leadId), { lastAutoReplyAt: nowIso }, { merge: true });
          } catch (leadMarkErr) {
            console.warn("[WaAutomation] Notice marking lastAutoReplyAt on lead:", leadMarkErr);
          }
        }
      }

      const logEntry: AutoReplyRunResult = {
        success: Boolean(sendRes.success),
        leadName: params.leadName || `+${cleanPhone}`,
        targetPhone: cleanPhone,
        mode: useReInquiryFlow ? "re_inquiry" : config.autoReplyMode,
        timestamp: nowIso,
        summary: sendRes.success
          ? `Auto-Reply${useReInquiryFlow ? ` (Lead Lama ke-${params.inboundCount || 2}x)` : ""} berhasil terkirim ke ${params.leadName || cleanPhone} (+${cleanPhone}).`
          : `Auto-Reply ke ${params.leadName || cleanPhone} (+${cleanPhone}) gagal: ${sendRes.error || "Error Fonnte"}`,
        previewText: replyText.slice(0, 180),
        error: sendRes.success ? null : sendRes.error || "Error Fonnte",
      };

      try {
        await setDoc(doc(db, "settings", this.CONFIG_DOC_ID), { autoReplyLastResult: logEntry }, { merge: true });
      } catch (cfgErr) {
        console.warn("[WaAutomation] Notice saving autoReplyLastResult:", cfgErr);
      }

      return {
        sent: Boolean(sendRes.success),
        providerMessageId: sendRes.providerMessageId,
        error: sendRes.success ? undefined : sendRes.error,
      };
    } catch (err: any) {
      console.warn("[WaAutomation] Safe catch in handleInboundAutoReply:", err?.message || err);
      return { sent: false, error: err?.message || String(err) };
    }
  }

  /**
   * Manual 1-click preview test for Auto-Reply Lead Baru (sends to chosen Sales/Admin number, never touches leads/chats)
   */
  static async testAutoReply(
    db: Firestore,
    sendFn: WaSendFn,
    options: { targetPhone?: string; targetSalesId?: string; templateOverride?: string }
  ): Promise<AutoReplyRunResult> {
    const nowIso = new Date().toISOString();
    const config = await this.getConfig(db);

    const hasExplicitPhone = typeof options.targetPhone === "string" && options.targetPhone.trim().length > 0;
    let resolvedPhone = hasExplicitPhone ? normalizePhone(options.targetPhone || "") : "";
    let sampleSalesName = "Tim Marketing";
    let recipientLabel = resolvedPhone ? `+${resolvedPhone}` : "";

    if (!hasExplicitPhone) {
      const teamMembers = await LeadService.getActiveTeamMembers(db);
      const chosenMember =
        (options.targetSalesId ? teamMembers.find((m) => m.id === options.targetSalesId) : null) ||
        teamMembers.find((m) => (m.role === "Sales" || m.role === "CS") && isLikelyRealPhoneNumber(m.phone)) ||
        teamMembers.find((m) => isLikelyRealPhoneNumber(m.phone));

      if (chosenMember && chosenMember.phone) {
        resolvedPhone = normalizePhone(chosenMember.phone);
        sampleSalesName = chosenMember.name || sampleSalesName;
        recipientLabel = `${chosenMember.name} (+${resolvedPhone})`;
      }
    }

    if (!isLikelyRealPhoneNumber(resolvedPhone)) {
      return {
        success: false,
        leadName: "Tes Auto-Reply",
        targetPhone: "",
        mode: "manual_test",
        timestamp: nowIso,
        summary: "Nomor WA tujuan uji coba belum valid. Pilih Sales atau masukkan nomor WA tujuan terlebih dahulu.",
        error: "Nomor WA tujuan tidak valid",
      };
    }

    const templateToUse =
      typeof options.templateOverride === "string" && options.templateOverride.trim().length > 0
        ? options.templateOverride.trim()
        : config.autoReplyTemplate;

    const rendered = renderAutoReplyTemplate(templateToUse, {
      leadName: "Budi (Contoh Prospek)",
      salesName: sampleSalesName,
      projectName: "Arcadia Townhouse",
    });

    const testMessage = `🤖 *[TES AUTO-REPLY LEAD BARU - BEST CRM]*\n\n${rendered}`;
    const sendRes = await sendFn({ phone: resolvedPhone, text: testMessage });

    const result: AutoReplyRunResult = {
      success: Boolean(sendRes.success),
      leadName: recipientLabel || `+${resolvedPhone}`,
      targetPhone: resolvedPhone,
      mode: "manual_test",
      timestamp: nowIso,
      summary: sendRes.success
        ? `Tes Auto-Reply berhasil terkirim ke ${recipientLabel}.`
        : `Tes Auto-Reply ke ${recipientLabel} gagal: ${sendRes.error || "Error Fonnte"}`,
      previewText: rendered.slice(0, 180),
      error: sendRes.success ? null : sendRes.error || "Error Fonnte",
    };

    try {
      await setDoc(doc(db, "settings", this.CONFIG_DOC_ID), { autoReplyLastResult: result }, { merge: true });
    } catch {}

    return result;
  }

  /**
   * Fetch recent real leads cleanly (capped at 300 docs to protect Firestore quota)
   * Optionally scoped by createdAt WIB date window (single-field query, no composite index needed).
   */
  private static async fetchRecentRealLeads(
    db: Firestore,
    dateWindow?: FuLeadDateWindow
  ): Promise<
    Array<
      Lead & {
        fuRemindersSent?: Record<string, string>;
        surveyRemindersSent?: Record<string, string>;
        slaEscalatedStages?: Record<string, string>;
      }
    >
  > {
    const constraints: any[] = [];
    // Add 12h UTC safety buffer on Firestore query bounds so manual/imported Z vs WIB timestamps
    // near midnight boundary are never clipped before the exact in-memory WIB check runs.
    if (dateWindow && dateWindow.startMs !== null) {
      constraints.push(where("createdAt", ">=", new Date(dateWindow.startMs - 43_200_000).toISOString()));
    }
    if (dateWindow && dateWindow.endMs !== null) {
      constraints.push(where("createdAt", "<=", new Date(dateWindow.endMs + 43_200_000).toISOString()));
    }
    constraints.push(orderBy("createdAt", "desc"));
    constraints.push(limit(300));

    const snap = await getDocs(query(collection(db, "leads"), ...constraints));
    const result: Array<
      Lead & {
        fuRemindersSent?: Record<string, string>;
        surveyRemindersSent?: Record<string, string>;
        slaEscalatedStages?: Record<string, string>;
      }
    > = [];
    for (const d of snap.docs) {
      const data = { id: d.id, ...d.data() } as Lead & {
        fuRemindersSent?: Record<string, string>;
        surveyRemindersSent?: Record<string, string>;
        slaEscalatedStages?: Record<string, string>;
      };
      if (!data || !data.id) continue;
      if (data.isSimulation === true || data.id === "lead-7") continue;

      if (dateWindow && (dateWindow.startMs !== null || dateWindow.endMs !== null)) {
        const createdMs = parseTimestampMs(data.createdAt);
        if (!createdMs) continue;
        if (dateWindow.startMs !== null && createdMs < dateWindow.startMs) continue;
        if (dateWindow.endMs !== null && createdMs > dateWindow.endMs) continue;
      }

      result.push(data);
    }
    return result;
  }

  /**
   * Fetch leads with survey appointments scheduled today or tomorrow (single-field surveyDate query)
   * so survey reminders remain active even when FU 1-5 is scoped to a historical month/date range.
   */
  private static async fetchUpcomingSurveyLeads(
    db: Firestore,
    todayWib: string,
    tomorrowWib: string
  ): Promise<
    Array<
      Lead & {
        fuRemindersSent?: Record<string, string>;
        surveyRemindersSent?: Record<string, string>;
        slaEscalatedStages?: Record<string, string>;
      }
    >
  > {
    try {
      const snap = await getDocs(
        query(
          collection(db, "leads"),
          where("surveyDate", ">=", todayWib),
          where("surveyDate", "<=", `${tomorrowWib}\uf8ff`),
          limit(100)
        )
      );
      const result: Array<
        Lead & {
          fuRemindersSent?: Record<string, string>;
          surveyRemindersSent?: Record<string, string>;
          slaEscalatedStages?: Record<string, string>;
        }
      > = [];
      for (const d of snap.docs) {
        const data = { id: d.id, ...d.data() } as Lead & {
          fuRemindersSent?: Record<string, string>;
          surveyRemindersSent?: Record<string, string>;
          slaEscalatedStages?: Record<string, string>;
        };
        if (!data || !data.id || data.isSimulation === true || data.id === "lead-7") continue;
        const surveyDay = extractIsoDay(data.surveyDate);
        if (surveyDay === todayWib || surveyDay === tomorrowWib) {
          result.push(data);
        }
      }
      return result;
    } catch {
      return [];
    }
  }

  /**
   * Fetch returning (re-inquiry) old leads that contacted WA today without mixing into brand-new lead counts (Cara A)
   */
  private static async fetchTodayReInquiryLeads(db: Firestore, wibDateStr: string): Promise<Lead[]> {
    try {
      const snap = await getDocs(query(collection(db, "leads"), orderBy("lastInboundAt", "desc"), limit(100)));
      const result: Lead[] = [];
      for (const d of snap.docs) {
        const data = { id: d.id, ...d.data() } as Lead;
        if (!data || !data.id || data.isSimulation === true || data.id === "lead-7") continue;
        if (
          data.lastInboundAt &&
          toWibDateStr(data.lastInboundAt) === wibDateStr &&
          toWibDateStr(data.createdAt) !== wibDateStr
        ) {
          result.push(data);
        }
      }
      return result;
    } catch {
      return [];
    }
  }

  /**
   * Feature 1: Run Follow-Up 1-5 Reminder (Digest Mode per Sales — Quota & Anti-Spam Friendly)
   */
  static async runFollowUpReminders(
    db: Firestore,
    sendFn: WaSendFn,
    options: { isManualTest?: boolean; targetSalesId?: string; config?: WaAutomationConfig } = {}
  ): Promise<FuRunResult & { skippedReason?: string }> {
    const now = new Date();
    const nowIso = now.toISOString();
    const wib = getWibParts(now);
    const config = options.config || (await this.getConfig(db));

    if (!options.isManualTest) {
      if (!config.fuReminderEnabled) {
        return {
          success: true,
          sentCount: 0,
          leadsReminded: 0,
          timestamp: nowIso,
          summary: "Reminder Follow-Up 1-5 sedang nonaktif.",
          skippedReason: "disabled",
        };
      }

      const hasAnyEnabledStage = (["1", "2", "3", "4", "5"] as FuStageKey[]).some(
        (k) => Boolean(config.fuSchedules?.[k]?.enabled)
      );
      if (!hasAnyEnabledStage && !config.surveyReminderEnabled && !config.slaEscalationEnabled) {
        return {
          success: true,
          sentCount: 0,
          leadsReminded: 0,
          surveyReminded: 0,
          slaEscalated: 0,
          timestamp: nowIso,
          summary: "Semua tahap Reminder Follow-Up 1-5 sedang dinonaktifkan.",
          skippedReason: "all_stages_disabled",
        };
      }

      const startMin = parseHHmmToMinutes(config.fuActiveHoursStart, 8 * 60);
      const endMin = parseHHmmToMinutes(config.fuActiveHoursEnd, 20 * 60);
      if (wib.minutesOfDay < startMin || wib.minutesOfDay > endMin) {
        return {
          success: true,
          sentCount: 0,
          leadsReminded: 0,
          surveyReminded: 0,
          slaEscalated: 0,
          timestamp: nowIso,
          summary: `Di luar jam aktif kirim (${config.fuActiveHoursStart} - ${config.fuActiveHoursEnd} WIB, saat ini ${wib.timeStr} WIB).`,
          skippedReason: "outside_active_hours",
        };
      }
    }

    const dateWindow = resolveFuLeadDateWindow(config, now);
    const hasActiveDateFilter = dateWindow.scope !== "all" && (dateWindow.startMs !== null || dateWindow.endMs !== null);
    const todayWib = wib.dateStr;
    const tomorrowWib = getWibParts(new Date(now.getTime() + 86_400_000)).dateStr;
    const shouldFetchSeparateSurveys =
      hasActiveDateFilter && config.surveyReminderEnabled && config.fuSurveyIgnoreDateFilter;

    const [recentLeads, teamMembers, upcomingSurveyLeads] = await Promise.all([
      this.fetchRecentRealLeads(db, hasActiveDateFilter ? dateWindow : undefined),
      LeadService.getActiveTeamMembers(db),
      shouldFetchSeparateSurveys
        ? this.fetchUpcomingSurveyLeads(db, todayWib, tomorrowWib)
        : Promise.resolve([]),
    ]);

    const memberById = new Map<string, TeamMember>();
    const memberByName = new Map<string, TeamMember>();
    for (const m of teamMembers) {
      memberById.set(m.id, m);
      if (m.name) memberByName.set(m.name.trim().toLowerCase(), m);
    }

    const resolveMember = (lead: Lead): TeamMember | null => {
      if (lead.assignedSalesId && memberById.has(lead.assignedSalesId)) {
        return memberById.get(lead.assignedSalesId)!;
      }
      if (lead.assignedSalesName) {
        const byName = memberByName.get(lead.assignedSalesName.trim().toLowerCase());
        if (byName) return byName;
      }
      return null;
    };

    type RichLead = Lead & {
      fuRemindersSent?: Record<string, string>;
      surveyRemindersSent?: Record<string, string>;
      slaEscalatedStages?: Record<string, string>;
    };

    interface DueLeadItem {
      lead: RichLead;
      stage: FuStageKey;
      schedule: FuStageSchedule;
      elapsedMs: number;
      priorityScore: number;
      isHighIntent: boolean;
      isRepeat: boolean;
    }

    interface DueSurveyItem {
      lead: RichLead;
      surveyDay: string;
      timingKey: string;
      timingLabel: "HARI INI" | "BESOK (H-1)";
    }

    interface SlaEscalationItem {
      lead: RichLead;
      salesName: string;
      stageKey: string;
      reason: string;
      elapsedMs: number;
    }

    const dueBySalesId = new Map<
      string,
      { member: TeamMember; items: DueLeadItem[]; surveys: DueSurveyItem[] }
    >();
    const slaEscalations: SlaEscalationItem[] = [];

    const slaFu1Ms = Math.max(1, config.slaFu1Hours || 4) * 3_600_000;
    const slaHotMs = Math.max(1, config.slaHotLeadHours || 24) * 3_600_000;
    const queuedSurveyKeys = new Set<string>();

    const enqueueSurveyIfDue = (lead: RichLead, member: TeamMember | null, isValidMemberForRun: boolean) => {
      if (!config.surveyReminderEnabled || !lead.surveyDate || !isValidMemberForRun || !member) return;
      const surveyDay = extractIsoDay(lead.surveyDate);
      if (surveyDay !== todayWib && surveyDay !== tomorrowWib) return;
      const isToday = surveyDay === todayWib;
      const timingKey = `${surveyDay}_${isToday ? "H0" : "H1"}`;
      const dedupeKey = `${lead.id}::${timingKey}`;
      if (queuedSurveyKeys.has(dedupeKey)) return;
      const alreadySentSurvey = Boolean(
        !options.isManualTest && lead.surveyRemindersSent && lead.surveyRemindersSent[timingKey]
      );
      if (alreadySentSurvey) return;
      queuedSurveyKeys.add(dedupeKey);
      const existing = dueBySalesId.get(member.id) || { member, items: [], surveys: [] };
      existing.surveys.push({
        lead,
        surveyDay,
        timingKey,
        timingLabel: isToday ? "HARI INI" : "BESOK (H-1)",
      });
      dueBySalesId.set(member.id, existing);
    };

    for (const extraSurveyLead of upcomingSurveyLeads) {
      if (TERMINAL_LEAD_STATUSES.has(extraSurveyLead.status) || isSpamLead(extraSurveyLead)) continue;
      const member = resolveMember(extraSurveyLead);
      const isValidMemberForRun = Boolean(
        member && member.phone && (!options.targetSalesId || member.id === options.targetSalesId)
      );
      enqueueSurveyIfDue(extraSurveyLead, member, isValidMemberForRun);
    }

    for (const lead of recentLeads) {
      if (TERMINAL_LEAD_STATUSES.has(lead.status) || isSpamLead(lead)) continue;

      const member = resolveMember(lead);
      const isValidMemberForRun = Boolean(
        member && member.phone && (!options.targetSalesId || member.id === options.targetSalesId)
      );

      // (C) Check Survey Schedule Reminder (H-0 today & H-1 tomorrow)
      enqueueSurveyIfDue(lead, member, isValidMemberForRun);

      // (A & B) Check FU 1-5 Due Items
      const stageNum = Math.round(Number(lead.followUpStage || 1));
      if (stageNum < 1 || stageNum > 5) continue;
      const stageKey = String(stageNum) as FuStageKey;
      const schedule = config.fuSchedules[stageKey];

      const refMs =
        stageNum === 1
          ? Math.max(parseTimestampMs(lead.createdAt), parseTimestampMs(lead.lastInboundAt))
          : parseTimestampMs(lead.lastFollowUpDate) || parseTimestampMs(lead.updatedAt) || parseTimestampMs(lead.createdAt);
      if (!refMs) continue;

      const elapsedMs = now.getTime() - refMs;
      const isHighIntent = HIGH_INTENT_STATUSES.has(lead.status);
      const isRepeat = (Number(lead.inboundCount) || 1) >= 2;

      // (D) SLA Escalation Check (only for leads already reminded at this stage that remain untouched past SLA)
      if (!options.isManualTest && config.slaEscalationEnabled) {
        const wasRemindedAtStage = Boolean(lead.fuRemindersSent && lead.fuRemindersSent[stageKey]);
        const alreadyEscalatedAtStage = Boolean(lead.slaEscalatedStages && lead.slaEscalatedStages[stageKey]);
        if (wasRemindedAtStage && !alreadyEscalatedAtStage) {
          const isFu1SlaBreach = stageNum === 1 && elapsedMs >= slaFu1Ms;
          const isHotSlaBreach = isHighIntent && elapsedMs >= slaHotMs;
          if (isFu1SlaBreach || isHotSlaBreach) {
            slaEscalations.push({
              lead,
              salesName: member?.name || lead.assignedSalesName || "Belum Ditugaskan",
              stageKey,
              reason: isFu1SlaBreach
                ? `FU 1 belum direspons (${formatOverdueDuration(elapsedMs)})`
                : `${lead.status} (FU ${stageNum}) belum disentuh (${formatOverdueDuration(elapsedMs)})`,
              elapsedMs,
            });
          }
        }
      }

      if (!schedule || !schedule.enabled) continue;

      // Skip already-reminded stage during real cron runs
      if (!options.isManualTest && lead.fuRemindersSent && lead.fuRemindersSent[stageKey]) {
        continue;
      }

      const unitMultiplier =
        schedule.delayUnit === "minutes"
          ? 60_000
          : schedule.delayUnit === "hours"
            ? 3_600_000
            : 86_400_000;
      const thresholdMs = Math.max(1, Number(schedule.delayValue || 1)) * unitMultiplier;

      if (elapsedMs >= thresholdMs && isValidMemberForRun && member) {
        // High-conversion priority score: Hot/Survey/Negotiation & Repeat first, then FU1, then Warm, then Cold
        let priorityScore = 10;
        if (isHighIntent || isRepeat) priorityScore = 100;
        else if (stageNum === 1) priorityScore = 70;
        else if (lead.status === "Warm Leads") priorityScore = 40;
        if (isHighIntent && isRepeat) priorityScore = 120;

        const existing = dueBySalesId.get(member.id) || { member, items: [], surveys: [] };
        existing.items.push({
          lead,
          stage: stageKey,
          schedule,
          elapsedMs,
          priorityScore,
          isHighIntent,
          isRepeat,
        });
        dueBySalesId.set(member.id, existing);
      }
    }

    // In Manual Test mode: guarantee immediate visual proof even if 0 leads are currently overdue
    if (options.isManualTest && dueBySalesId.size === 0) {
      const salesPool = teamMembers.filter((m) => (m.role === "Sales" || m.role === "CS") && isLikelyRealPhoneNumber(m.phone));
      const fallbackMember =
        (options.targetSalesId ? teamMembers.find((m) => m.id === options.targetSalesId) : null) ||
        salesPool[0] ||
        teamMembers.find((m) => isLikelyRealPhoneNumber(m.phone));

      if (!fallbackMember || !fallbackMember.phone) {
        return {
          success: false,
          sentCount: 0,
          leadsReminded: 0,
          surveyReminded: 0,
          slaEscalated: 0,
          timestamp: nowIso,
          summary: "Tidak ada anggota tim dengan nomor WhatsApp valid untuk uji kirim.",
          errors: ["Nomor WA Sales belum terisi"],
        };
      }

      const sampleLeads = recentLeads
        .filter((l) => !TERMINAL_LEAD_STATUSES.has(l.status) && !isSpamLead(l) && (l.assignedSalesId === fallbackMember.id || l.assignedSalesName === fallbackMember.name))
        .slice(0, 3);

      const sampleLines =
        sampleLeads.length > 0
          ? sampleLeads.map((l, idx) => {
              const st = String(Math.min(5, Math.max(1, Number(l.followUpStage || 1)))) as FuStageKey;
              const cleanWa = normalizePhone(l.nomorWa);
              const link = buildWaMeLink(cleanWa, config.fuIncludePrefilledScript, config.fuStageScripts[st], {
                leadName: l.nama,
                salesName: fallbackMember.name,
                projectName: l.namaProyek,
              });
              const badge = HIGH_INTENT_STATUSES.has(l.status) ? "🔥 " : st === "1" ? "⚡ " : "";
              return `${idx + 1}. ${badge}*${l.nama}* (Tahap FU ${st})\n   Status: ${l.status}${l.namaProyek ? ` | ${l.namaProyek}` : ""}\n   👉 ${link}`;
            })
          : [
              `1. ⚡ *Contoh Prospek (Simulasi Format)* (Target: FU 1 - jadwal ${formatDelayLabel(config.fuSchedules["1"])})\n   Proyek: Arcadia Townhouse\n   👉 ${buildWaMeLink("6281234567890", config.fuIncludePrefilledScript, config.fuStageScripts["1"], { leadName: "Budi", salesName: fallbackMember.name, projectName: "Arcadia Townhouse" })}`,
            ];

      const targetPhone = normalizePhone(fallbackMember.phone);
      const periodLine = hasActiveDateFilter ? `Filter Leads: ${dateWindow.label}\n` : "";
      const testMsg =
        `⏰ *[TES] REMINDER FOLLOW-UP & SURVEI (BEST CRM)*\n` +
        `Tanggal: ${wib.displayDate} • ${wib.timeStr} WIB\n` +
        `${periodLine}\n` +
        `Halo *${fallbackMember.name}*, saat ini belum ada prospek${hasActiveDateFilter ? ` di periode *${dateWindow.label}*` : ""} yang melewati batas waktu FU 1-5.\n` +
        `Berikut contoh tampilan pesan pengingat otomatis (dengan script siap kirim 1-klik):\n\n` +
        `${sampleLines.join("\n\n")}\n\n` +
        `✅ Koneksi Reminder FU otomatis via Fonnte berjalan lancar!`;

      const sendRes = await sendFn({ phone: targetPhone, text: testMsg });
      const periodTag = hasActiveDateFilter ? ` [${dateWindow.label}]` : "";
      const testResult: FuRunResult = {
        success: sendRes.success,
        sentCount: sendRes.success ? 1 : 0,
        leadsReminded: sampleLeads.length,
        surveyReminded: 0,
        slaEscalated: 0,
        timestamp: nowIso,
        summary: sendRes.success
          ? `Tes Reminder FU${periodTag} berhasil terkirim ke ${fallbackMember.name} (+${targetPhone}).`
          : `Tes Reminder FU${periodTag} ke ${fallbackMember.name} gagal: ${sendRes.error || "Error Fonnte"}`,
        errors: sendRes.success ? [] : [sendRes.error || "Error Fonnte"],
      };
      await setDoc(
        doc(db, "settings", this.CONFIG_DOC_ID),
        { fuLastRunAt: nowIso, fuLastResult: testResult },
        { merge: true }
      );
      return testResult;
    }

    if (dueBySalesId.size === 0 && slaEscalations.length === 0) {
      const periodNote = hasActiveDateFilter ? ` (Filter: ${dateWindow.label})` : "";
      const idleRes: FuRunResult = {
        success: true,
        sentCount: 0,
        leadsReminded: 0,
        surveyReminded: 0,
        slaEscalated: 0,
        timestamp: nowIso,
        summary: `Pengecekan ${wib.timeStr} WIB${periodNote}: belum ada prospek baru yang jatuh tempo FU 1-5 atau jadwal survei.`,
      };
      await setDoc(doc(db, "settings", this.CONFIG_DOC_ID), { fuLastRunAt: nowIso }, { merge: true });
      return idleRes;
    }

    let sentCount = 0;
    let leadsReminded = 0;
    let surveyReminded = 0;
    let slaEscalated = 0;
    const errors: string[] = [];

    const entries = Array.from(dueBySalesId.values());
    for (let i = 0; i < entries.length; i++) {
      const { member, items, surveys } = entries[i];
      const targetPhone = normalizePhone(member.phone);
      if (!isLikelyRealPhoneNumber(targetPhone)) continue;

      // (B) Sort by High-Conversion priority first, then stage ascending, then most overdue
      items.sort(
        (a, b) =>
          b.priorityScore - a.priorityScore ||
          Number(a.stage) - Number(b.stage) ||
          b.elapsedMs - a.elapsedMs
      );

      // Sort surveys: HARI INI first, then BESOK (H-1)
      surveys.sort((a, b) => (a.timingLabel === "HARI INI" ? -1 : 1) - (b.timingLabel === "HARI INI" ? -1 : 1));

      const sections: string[] = [];

      // (C) Survey Reminder Block (Top priority if present!)
      if (surveys.length > 0) {
        const surveyLines = surveys.slice(0, 6).map((s, idx) => {
          const cleanWa = normalizePhone(s.lead.nomorWa);
          const surveyScript =
            s.timingLabel === "HARI INI"
              ? "Halo Kak {name}, mengingatkan jadwal survei lokasi {proyek} hari ini ya. Apakah waktunya masih sesuai? Saya siap menyambut di lokasi 🙏"
              : "Halo Kak {name}, izin konfirmasi rencana survei lokasi {proyek} besok ya. Apakah waktunya masih sesuai? Supaya saya siapkan unit contohnya 🙏";
          const link = buildWaMeLink(cleanWa, config.fuIncludePrefilledScript, surveyScript, {
            leadName: s.lead.nama,
            salesName: member.name,
            projectName: s.lead.namaProyek,
          });
          const proj = s.lead.namaProyek ? ` | ${s.lead.namaProyek}` : "";
          return (
            `${idx + 1}. 📅 *[${s.timingLabel}] ${s.lead.nama}* (${s.surveyDay})${proj}\n` +
            `   Konfirmasi kehadiran 👉 ${link}`
          );
        });
        sections.push(`*📅 JADWAL SURVEI (${surveys.length} prospek):*\n${surveyLines.join("\n\n")}`);
      }

      // (A & B) FU 1-5 Prioritized Block with 1-Click Prefilled Scripts
      if (items.length > 0) {
        const shown = items.slice(0, 10);
        const remaining = items.length - shown.length;
        const listLines = shown.map((item, idx) => {
          const cleanWa = normalizePhone(item.lead.nomorWa);
          const proj = item.lead.namaProyek ? ` | ${item.lead.namaProyek}` : "";
          const badgeParts: string[] = [];
          if (item.isHighIntent) badgeParts.push("🔥");
          if (item.isRepeat) badgeParts.push(`🔁${item.lead.inboundCount}x`);
          if (!item.isHighIntent && !item.isRepeat && item.stage === "1") badgeParts.push("⚡");
          const badgePrefix = badgeParts.length > 0 ? `${badgeParts.join(" ")} ` : "";
          const waLink = buildWaMeLink(
            cleanWa,
            config.fuIncludePrefilledScript,
            config.fuStageScripts[item.stage],
            {
              leadName: item.lead.nama,
              salesName: member.name,
              projectName: item.lead.namaProyek,
            }
          );
          return (
            `${idx + 1}. ${badgePrefix}*${item.lead.nama}* (FU ${item.stage} • lewat ${formatOverdueDuration(item.elapsedMs)})\n` +
            `   Status: ${item.lead.status}${proj}\n` +
            `   👉 ${waLink}`
          );
        });
        const extraNote = remaining > 0 ? `\n...dan ${remaining} prospek lainnya di BEST CRM.` : "";
        sections.push(`*🎯 FOLLOW-UP JATUH TEMPO (${items.length} prospek):*\n${listLines.join("\n\n")}${extraNote}`);
      }

      const headerPrefix = options.isManualTest ? "[TES] " : "";
      const periodLine = hasActiveDateFilter ? `Filter Leads: ${dateWindow.label}\n` : "";
      const scriptHint = config.fuIncludePrefilledScript
        ? "\n💡 _Klik link wa.me untuk langsung buka chat dengan teks FU siap kirim._"
        : "";
      const digestText =
        `⏰ *${headerPrefix}REMINDER FOLLOW-UP & SURVEI (BEST CRM)*\n` +
        `Tanggal: ${wib.displayDate} • ${wib.timeStr} WIB\n` +
        `${periodLine}\n` +
        `Halo *${member.name}*, berikut prioritas prospek yang perlu segera ditindaklanjuti:\n\n` +
        `${sections.join("\n\n━━━━━━━━━━━━━━\n\n")}\n\n` +
        `Mohon segera lakukan follow-up & perbarui tahapan FU di BEST CRM. Semangat closing! 💪${scriptHint}`;

      const sendRes = await sendFn({ phone: targetPhone, text: digestText });
      if (sendRes.success) {
        sentCount++;
        leadsReminded += items.length;
        surveyReminded += surveys.length;

        // Mark reminded stages & surveys on leads only during real automated runs (prevents duplicate reminders)
        if (!options.isManualTest) {
          for (const item of items) {
            try {
              const prevMap = item.lead.fuRemindersSent || {};
              await setDoc(
                doc(db, "leads", item.lead.id),
                {
                  fuRemindersSent: {
                    ...prevMap,
                    [item.stage]: nowIso,
                  },
                },
                { merge: true }
              );
            } catch (markErr) {
              console.warn(`[WaAutomation] Failed marking fuRemindersSent on ${item.lead.id}:`, markErr);
            }
          }
          for (const surv of surveys) {
            try {
              const prevSurvMap = surv.lead.surveyRemindersSent || {};
              await setDoc(
                doc(db, "leads", surv.lead.id),
                {
                  surveyRemindersSent: {
                    ...prevSurvMap,
                    [surv.timingKey]: nowIso,
                  },
                },
                { merge: true }
              );
            } catch (survErr) {
              console.warn(`[WaAutomation] Failed marking surveyRemindersSent on ${surv.lead.id}:`, survErr);
            }
          }
        }
      } else {
        errors.push(`${member.name} (+${targetPhone}): ${sendRes.error || "Gagal kirim"}`);
      }

      if (i < entries.length - 1) {
        await sleep(600);
      }
    }

    // (D) Send Consolidated SLA Escalation Alert to Coordinator / Admin (non-blocking & quota-friendly)
    if (!options.isManualTest && config.slaEscalationEnabled && slaEscalations.length > 0) {
      try {
        let adminPhone = normalizePhone(config.slaAdminPhone || config.dailyRecapAdminPhone || "");
        if (!isLikelyRealPhoneNumber(adminPhone)) {
          try {
            const attSnap = await getDoc(doc(db, "settings", "attendance_config"));
            if (attSnap.exists()) {
              const firstCoord = String((attSnap.data() as any)?.coordinatorPhone || "").split(/[,;\n]+/)[0] || "";
              const cleanedCoord = normalizePhone(firstCoord.trim());
              if (isLikelyRealPhoneNumber(cleanedCoord)) adminPhone = cleanedCoord;
            }
          } catch {}
        }
        if (!isLikelyRealPhoneNumber(adminPhone)) {
          const fallbackAdmin = teamMembers.find(
            (m) => (m.role === "Admin" || m.role === "Owner" || m.role === "Manager") && isLikelyRealPhoneNumber(m.phone)
          );
          if (fallbackAdmin?.phone) adminPhone = normalizePhone(fallbackAdmin.phone);
        }

        if (isLikelyRealPhoneNumber(adminPhone)) {
          slaEscalations.sort((a, b) => b.elapsedMs - a.elapsedMs);
          const shownSla = slaEscalations.slice(0, 10);
          const remSla = slaEscalations.length - shownSla.length;
          const slaLines = shownSla.map((s, idx) => {
            const cleanWa = normalizePhone(s.lead.nomorWa);
            const proj = s.lead.namaProyek ? ` | ${s.lead.namaProyek}` : "";
            return (
              `${idx + 1}. *${s.lead.nama}* — PIC: *${s.salesName}*\n` +
              `   ⚠️ ${s.reason}${proj}\n` +
              `   👉 https://wa.me/${cleanWa}`
            );
          });

          const slaMsg =
            `🚨 *PERINGATAN SLA FOLLOW-UP (BEST CRM)*\n` +
            `Tanggal: ${wib.displayDate} • ${wib.timeStr} WIB\n\n` +
            `Halo Admin/Koordinator, ada *${slaEscalations.length} prospek* yang belum di-update melewati batas SLA:\n\n` +
            `${slaLines.join("\n\n")}` +
            (remSla > 0 ? `\n\n...dan ${remSla} prospek lainnya di BEST CRM.` : "") +
            `\n\nMohon bantu ingatkan Sales PIC atau alihkan ke Sales lain agar prospek tidak hangus.`;

          const slaRes = await sendFn({ phone: adminPhone, text: slaMsg });
          if (slaRes.success) {
            sentCount++;
            slaEscalated = slaEscalations.length;
            for (const s of slaEscalations) {
              try {
                const prevEsc = s.lead.slaEscalatedStages || {};
                await setDoc(
                  doc(db, "leads", s.lead.id),
                  {
                    slaEscalatedStages: {
                      ...prevEsc,
                      [s.stageKey]: nowIso,
                    },
                  },
                  { merge: true }
                );
              } catch {}
            }
          } else {
            errors.push(`Eskalasi SLA Admin (+${adminPhone}): ${slaRes.error || "Gagal kirim"}`);
          }
        }
      } catch (slaErr: any) {
        console.warn("[WaAutomation] Safe catch SLA escalation:", slaErr?.message || slaErr);
      }
    }

    const summaryParts: string[] = [];
    if (leadsReminded > 0) summaryParts.push(`${leadsReminded} prospek jatuh tempo FU 1-5`);
    if (surveyReminded > 0) summaryParts.push(`${surveyReminded} jadwal survei`);
    if (slaEscalated > 0) summaryParts.push(`${slaEscalated} eskalasi SLA ke Admin`);
    const periodTag = hasActiveDateFilter ? ` [${dateWindow.label}]` : "";

    const finalRes: FuRunResult = {
      success: errors.length === 0,
      sentCount,
      leadsReminded,
      surveyReminded,
      slaEscalated,
      timestamp: nowIso,
      summary:
        sentCount > 0
          ? `${options.isManualTest ? "[Tes] " : ""}Terkirim ${sentCount} pesan WA${periodTag} (${summaryParts.join(" + ") || "selesai"}).`
          : `Gagal mengirim reminder FU${periodTag}: ${errors.join("; ")}`,
      errors,
    };

    await setDoc(
      doc(db, "settings", this.CONFIG_DOC_ID),
      { fuLastRunAt: nowIso, fuLastResult: finalRes },
      { merge: true }
    );

    return finalRes;
  }

  /**
   * Feature 2: Run Daily Leads Recap per Sales (plus optional Admin/Manager Team Summary)
   */
  static async runDailyLeadsRecap(
    db: Firestore,
    sendFn: WaSendFn,
    options: { isManualTest?: boolean; targetSalesId?: string; sendAdminOnly?: boolean; config?: WaAutomationConfig } = {}
  ): Promise<DailyRecapRunResult & { skippedReason?: string }> {
    const now = new Date();
    const nowIso = now.toISOString();
    const wib = getWibParts(now);
    const config = options.config || (await this.getConfig(db));

    if (!options.isManualTest) {
      if (!config.dailyRecapEnabled) {
        return {
          success: true,
          date: wib.dateStr,
          totalLeadsToday: 0,
          salesNotified: 0,
          adminNotified: false,
          timestamp: nowIso,
          summary: "Rekap Leads Harian sedang nonaktif.",
          skippedReason: "disabled",
        };
      }

      if (config.lastDailyRecapDate === wib.dateStr) {
        return {
          success: true,
          date: wib.dateStr,
          totalLeadsToday: config.dailyRecapLastResult?.totalLeadsToday || 0,
          salesNotified: 0,
          adminNotified: false,
          timestamp: nowIso,
          summary: `Rekap harian untuk ${wib.displayDate} sudah terkirim sebelumnya.`,
          skippedReason: "already_sent_today",
        };
      }

      const targetMin = parseHHmmToMinutes(config.dailyRecapTime, 17 * 60);
      if (wib.minutesOfDay < targetMin) {
        return {
          success: true,
          date: wib.dateStr,
          totalLeadsToday: 0,
          salesNotified: 0,
          adminNotified: false,
          timestamp: nowIso,
          summary: `Belum waktunya rekap harian (jadwal ${config.dailyRecapTime} WIB, saat ini ${wib.timeStr} WIB).`,
          skippedReason: "before_scheduled_time",
        };
      }
    }

    const [recentLeads, todayRepeatLeads, teamMembers] = await Promise.all([
      this.fetchRecentRealLeads(db),
      this.fetchTodayReInquiryLeads(db, wib.dateStr),
      LeadService.getActiveTeamMembers(db),
    ]);

    const todayLeads = recentLeads.filter((l) => toWibDateStr(l.createdAt) === wib.dateStr);

    const salesMembers = teamMembers.filter((m) => m.role === "Sales" || m.role === "CS");
    const memberById = new Map<string, TeamMember>();
    const memberByName = new Map<string, TeamMember>();
    for (const m of teamMembers) {
      memberById.set(m.id, m);
      if (m.name) memberByName.set(m.name.trim().toLowerCase(), m);
    }

    interface SalesDailyStats {
      member: TeamMember | null;
      salesKey: string;
      salesName: string;
      phone: string;
      leads: Lead[];
      repeatLeads: Lead[];
      followedUpCount: number;
      waitingFuCount: number;
      sourceCounts: Record<string, number>;
    }

    const statsMap = new Map<string, SalesDailyStats>();

    // Seed all active sales so 0-lead members appear in team leaderboard
    for (const s of salesMembers) {
      statsMap.set(s.id, {
        member: s,
        salesKey: s.id,
        salesName: s.name,
        phone: normalizePhone(s.phone),
        leads: [],
        repeatLeads: [],
        followedUpCount: 0,
        waitingFuCount: 0,
        sourceCounts: {},
      });
    }

    const ensureSalesBucket = (lead: Lead): SalesDailyStats => {
      const matchedMember =
        (lead.assignedSalesId && memberById.get(lead.assignedSalesId)) ||
        (lead.assignedSalesName && memberByName.get(lead.assignedSalesName.trim().toLowerCase())) ||
        null;

      const key = matchedMember?.id || lead.assignedSalesId || lead.assignedSalesName || "unassigned";
      const name = matchedMember?.name || lead.assignedSalesName || "Belum Ditugaskan";
      const phone = matchedMember?.phone ? normalizePhone(matchedMember.phone) : "";

      if (!statsMap.has(key)) {
        statsMap.set(key, {
          member: matchedMember,
          salesKey: key,
          salesName: name,
          phone,
          leads: [],
          repeatLeads: [],
          followedUpCount: 0,
          waitingFuCount: 0,
          sourceCounts: {},
        });
      }
      return statsMap.get(key)!;
    };

    for (const lead of todayLeads) {
      const bucket = ensureSalesBucket(lead);
      bucket.leads.push(lead);
      const isFollowedUp = Number(lead.followUpStage || 1) > 1;
      if (isFollowedUp) bucket.followedUpCount++;
      else bucket.waitingFuCount++;

      const src = lead.sumberLeads || "Lainnya";
      bucket.sourceCounts[src] = (bucket.sourceCounts[src] || 0) + 1;
    }

    for (const repeatLead of todayRepeatLeads) {
      const bucket = ensureSalesBucket(repeatLead);
      bucket.repeatLeads.push(repeatLead);
    }

    const allStats = Array.from(statsMap.values()).sort((a, b) => b.leads.length - a.leads.length);
    const errors: string[] = [];
    let salesNotified = 0;
    let adminNotified = false;
    const prefix = options.isManualTest ? "[TES] " : "";

    // 1. Send individual recap to each Sales
    if (config.dailyRecapSendToSales && !options.sendAdminOnly) {
      const recipients = options.targetSalesId
        ? allStats.filter((s) => s.salesKey === options.targetSalesId)
        : options.isManualTest
          ? allStats.filter((s) => isLikelyRealPhoneNumber(s.phone)).slice(0, 1) // On manual test without specific salesId, test 1 sales to avoid spamming whole team
          : allStats;

      for (let i = 0; i < recipients.length; i++) {
        const st = recipients[i];
        if (!isLikelyRealPhoneNumber(st.phone)) continue;
        if (!options.isManualTest && config.dailyRecapSkipZeroLeads && st.leads.length === 0 && st.repeatLeads.length === 0) {
          continue;
        }

        const sourceSummary = Object.entries(st.sourceCounts)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ");

        const leadLines =
          st.leads.length > 0
            ? st.leads
                .slice(0, 8)
                .map((l, idx) => `${idx + 1}. ${l.nama} (${l.status} • T${l.followUpStage || 1})`)
                .join("\n") + (st.leads.length > 8 ? `\n...dan ${st.leads.length - 8} prospek lainnya.` : "")
            : "_Belum ada prospek baru masuk hari ini._";

        const repeatBlock =
          st.repeatLeads.length > 0
            ? `\n\n*🔁 Lead Lama Masuk Kembali (${st.repeatLeads.length}):*\n` +
              st.repeatLeads
                .slice(0, 5)
                .map((l, idx) => `${idx + 1}. ${l.nama} (Masuk ${l.inboundCount || 2}x • ${l.status})`)
                .join("\n") +
              (st.repeatLeads.length > 5 ? `\n...dan ${st.repeatLeads.length - 5} lainnya.` : "")
            : "";

        const salesMsg =
          `📊 *${prefix}REKAP LEADS HARIAN - ${wib.displayDate}*\n` +
          `Waktu: ${wib.timeStr} WIB\n\n` +
          `Halo *${st.salesName}*, berikut rekap perolehan prospek Anda hari ini:\n` +
          `• Total Leads Baru: *${st.leads.length} prospek*\n` +
          (st.repeatLeads.length > 0 ? `• Lead Lama Masuk Ulang (Repeat): *${st.repeatLeads.length} prospek*\n` : "") +
          `• Sudah di-Follow Up (>T1): *${st.followedUpCount}*\n` +
          `• Menunggu Follow Up (T1): *${st.waitingFuCount}*\n` +
          (sourceSummary ? `• Sumber: ${sourceSummary}\n` : "") +
          `\n*Daftar Prospek Baru Hari Ini:*\n${leadLines}${repeatBlock}\n\n` +
          `Tetap semangat follow-up & closing! 💪`;

        const sendRes = await sendFn({ phone: st.phone, text: salesMsg });
        if (sendRes.success) {
          salesNotified++;
        } else {
          errors.push(`Sales ${st.salesName} (+${st.phone}): ${sendRes.error || "Gagal kirim"}`);
        }

        if (i < recipients.length - 1) {
          await sleep(600);
        }
      }
    }

    // 2. Send consolidated Team Recap to Admin / Manager
    if (config.dailyRecapSendToAdmin) {
      const explicitAdminPhone = normalizePhone(config.dailyRecapAdminPhone);
      const fallbackAdmin = teamMembers.find(
        (m) => (m.role === "Admin" || m.role === "Owner" || m.role === "Manager") && isLikelyRealPhoneNumber(m.phone)
      );
      const adminPhone = isLikelyRealPhoneNumber(explicitAdminPhone)
        ? explicitAdminPhone
        : fallbackAdmin
          ? normalizePhone(fallbackAdmin.phone)
          : "";

      if (adminPhone) {
        const totalFuDone = todayLeads.filter((l) => Number(l.followUpStage || 1) > 1).length;
        const totalWaiting = todayLeads.length - totalFuDone;
        const breakdownLines = allStats
          .filter((s) => s.member || s.leads.length > 0 || s.repeatLeads.length > 0)
          .map(
            (s, idx) =>
              `${idx + 1}. *${s.salesName}*: *${s.leads.length} baru*${s.repeatLeads.length > 0 ? ` + *${s.repeatLeads.length} repeat*` : ""} (FU: ${s.followedUpCount} | T1: ${s.waitingFuCount})`
          );

        const adminMsg =
          `📈 *${prefix}RINGKASAN LEADS HARIAN TIM (BEST CRM)*\n` +
          `Tanggal: ${wib.displayDate} • ${wib.timeStr} WIB\n\n` +
          `• Total Leads Baru Hari Ini: *${todayLeads.length} prospek*\n` +
          (todayRepeatLeads.length > 0 ? `• Lead Lama Masuk Ulang (Repeat): *${todayRepeatLeads.length} prospek*\n` : "") +
          `• Sudah di-Follow Up (>T1): *${totalFuDone}*\n` +
          `• Masih Tahap 1 (Belum FU): *${totalWaiting}*\n\n` +
          `*Perolehan per Sales:*\n` +
          (breakdownLines.length > 0 ? breakdownLines.join("\n") : "_Belum ada data sales aktif._") +
          `\n\nLaporan otomatis oleh BEST Properti CRM.`;

        const adminRes = await sendFn({ phone: adminPhone, text: adminMsg });
        if (adminRes.success) {
          adminNotified = true;
        } else {
          errors.push(`Admin (+${adminPhone}): ${adminRes.error || "Gagal kirim"}`);
        }
      } else {
        errors.push("No. WA Admin belum terisi di Pengaturan atau Manajemen Tim.");
      }
    }

    const recapResult: DailyRecapRunResult = {
      success: errors.length === 0 && (salesNotified > 0 || adminNotified || todayLeads.length === 0),
      date: wib.dateStr,
      totalLeadsToday: todayLeads.length,
      salesNotified,
      adminNotified,
      timestamp: nowIso,
      summary:
        errors.length === 0
          ? `${prefix}Rekap ${wib.displayDate} (${todayLeads.length} lead) terkirim ke ${salesNotified} Sales${adminNotified ? " & Admin" : ""}.`
          : `${prefix}Sebagian/gagal kirim rekap: ${errors.join("; ")}`,
      errors,
    };

    const updateDoc: Record<string, any> = {
      dailyRecapLastResult: recapResult,
    };
    if (!options.isManualTest && (salesNotified > 0 || adminNotified || (todayLeads.length === 0 && config.dailyRecapSkipZeroLeads && !config.dailyRecapSendToAdmin))) {
      updateDoc.lastDailyRecapDate = wib.dateStr;
    }

    await setDoc(doc(db, "settings", this.CONFIG_DOC_ID), updateDoc, { merge: true });
    return recapResult;
  }

  /**
   * Feature 3: Meta Ads Performance WhatsApp Report (7 Hari Terakhir, WIB)
   * Uses the exact same Firestore data and calculation engine as ReportingView.
   * Disabled by default until Admin confirms manual test passes.
   */
  static async runMetaAdsReport(
    db: Firestore,
    sendFn: WaSendFn,
    options: { isManualTest?: boolean; previewOnly?: boolean; targetPhone?: string; config?: WaAutomationConfig } = {}
  ): Promise<MetaAdsReportRunResult & { skippedReason?: string }> {
    const now = new Date();
    const nowIso = now.toISOString();
    const wib = getWibParts(now);
    const { startDate, endDate } = getWibRollingDateRange(7, now);
    const config = options.config || (await this.getConfig(db));

    if (!options.isManualTest && !options.previewOnly) {
      if (!config.metaAdsReportEnabled) {
        return {
          success: true,
          date: wib.dateStr,
          startDate,
          endDate,
          totalLeads: 0,
          totalSurvey: 0,
          totalBooking: 0,
          totalClosing: 0,
          codesCount: 0,
          sentTo: [],
          timestamp: nowIso,
          summary: "Laporan WA Meta Ads (7 Hari Terakhir) sedang nonaktif.",
          skippedReason: "disabled",
        };
      }

      if (config.lastMetaAdsReportDate === wib.dateStr) {
        return {
          success: true,
          date: wib.dateStr,
          startDate,
          endDate,
          totalLeads: config.metaAdsReportLastResult?.totalLeads || 0,
          totalSurvey: config.metaAdsReportLastResult?.totalSurvey || 0,
          totalBooking: config.metaAdsReportLastResult?.totalBooking || 0,
          totalClosing: config.metaAdsReportLastResult?.totalClosing || 0,
          codesCount: config.metaAdsReportLastResult?.codesCount || 0,
          sentTo: [],
          timestamp: nowIso,
          summary: `Laporan Meta Ads untuk ${wib.displayDate} sudah terkirim sebelumnya (proteksi anti-duplikat).`,
          skippedReason: "already_sent_today",
        };
      }

      const targetMin = parseHHmmToMinutes(config.metaAdsReportTime, 18 * 60);
      if (wib.minutesOfDay < targetMin) {
        return {
          success: true,
          date: wib.dateStr,
          startDate,
          endDate,
          totalLeads: 0,
          totalSurvey: 0,
          totalBooking: 0,
          totalClosing: 0,
          codesCount: 0,
          sentTo: [],
          timestamp: nowIso,
          summary: `Belum waktunya kirim laporan Meta Ads (jadwal ${config.metaAdsReportTime} WIB, saat ini ${wib.timeStr} WIB).`,
          skippedReason: "before_scheduled_time",
        };
      }
    }

    // Efficient date-bounded Firestore read for the 7-day Meta Ads window (with 1-day UTC safety margin)
    // Falls back gracefully to fetchRecentRealLeads if needed; skips teamMembers read entirely on previewOnly
    const fetchWindowLeads = async (): Promise<Lead[]> => {
      try {
        const lowerBoundMs = now.getTime() - 8 * 24 * 60 * 60 * 1000;
        const lowerBoundIso = new Date(lowerBoundMs).toISOString();
        const snap = await getDocs(
          query(
            collection(db, "leads"),
            where("createdAt", ">=", lowerBoundIso),
            orderBy("createdAt", "desc"),
            limit(1000)
          )
        );
        const rows: Lead[] = [];
        for (const d of snap.docs) {
          const data = { id: d.id, ...d.data() } as Lead;
          if (!data || !data.id) continue;
          if (data.isSimulation === true || data.id === "lead-7") continue;
          rows.push(data);
        }
        return rows;
      } catch {
        return await this.fetchRecentRealLeads(db);
      }
    };

    const [recentLeads, teamMembers] = await Promise.all([
      fetchWindowLeads(),
      options.previewOnly ? Promise.resolve([] as TeamMember[]) : LeadService.getActiveTeamMembers(db),
    ]);

    const perfReport = computeMetaAdCodePerformance(recentLeads, {
      startDate,
      endDate,
      attributionMode: "first_touch",
      now,
      excludeSimulation: true,
    });

    const messageText = formatMetaAdsWaReport(perfReport, {
      isManualTest: Boolean(options.isManualTest),
      periodLabel: "7 Hari Terakhir",
    });

    if (options.previewOnly) {
      return {
        success: true,
        date: wib.dateStr,
        startDate,
        endDate,
        totalLeads: perfReport.totals.totalLeads,
        totalSurvey: perfReport.totals.survey,
        totalBooking: perfReport.totals.booking,
        totalClosing: perfReport.totals.closing,
        codesCount: perfReport.rows.length,
        sentTo: [],
        timestamp: nowIso,
        summary: `Pratinjau Laporan Meta Ads (${perfReport.rows.length} kode, ${perfReport.totals.totalLeads} leads).`,
        previewText: messageText,
      };
    }

    // Resolve recipient phone(s)
    const rawTargets = (
      options.targetPhone ||
      config.metaAdsReportAdminPhone ||
      config.dailyRecapAdminPhone ||
      ""
    ).trim();

    const targetPhones: string[] = [];
    if (rawTargets) {
      for (const part of rawTargets.split(/[,;\n]+/)) {
        const cleaned = normalizePhone(part.trim());
        if (isLikelyRealPhoneNumber(cleaned) && !targetPhones.includes(cleaned)) {
          targetPhones.push(cleaned);
        }
      }
    }

    if (targetPhones.length === 0) {
      const fallbackAdmin = teamMembers.find(
        (m) => (m.role === "Admin" || m.role === "Owner" || m.role === "Manager") && isLikelyRealPhoneNumber(m.phone)
      );
      if (fallbackAdmin?.phone) {
        targetPhones.push(normalizePhone(fallbackAdmin.phone));
      }
    }

    const errors: string[] = [];
    const sentTo: string[] = [];

    if (targetPhones.length === 0) {
      errors.push("No. WA Admin penerima laporan Meta Ads belum terisi di Pengaturan atau Manajemen Tim.");
    } else {
      for (let i = 0; i < targetPhones.length; i++) {
        const phone = targetPhones[i];
        const sendRes = await sendFn({ phone, text: messageText });
        if (sendRes.success) {
          sentTo.push(phone);
        } else {
          errors.push(`+${phone}: ${sendRes.error || "Gagal kirim"}`);
        }
        if (i < targetPhones.length - 1) {
          await sleep(600);
        }
      }
    }

    const prefix = options.isManualTest ? "[TES] " : "";
    const runResult: MetaAdsReportRunResult = {
      success: errors.length === 0 && sentTo.length > 0,
      date: wib.dateStr,
      startDate,
      endDate,
      totalLeads: perfReport.totals.totalLeads,
      totalSurvey: perfReport.totals.survey,
      totalBooking: perfReport.totals.booking,
      totalClosing: perfReport.totals.closing,
      codesCount: perfReport.rows.length,
      sentTo,
      timestamp: nowIso,
      summary:
        sentTo.length > 0 && errors.length === 0
          ? `${prefix}Laporan Meta Ads 7 hari (${perfReport.rows.length} kode, ${perfReport.totals.totalLeads} leads) terkirim ke ${sentTo.length} nomor.`
          : `${prefix}Gagal/sebagian kirim laporan Meta Ads: ${errors.join("; ")}`,
      previewText: messageText,
      errors,
    };

    const updateDoc: Record<string, any> = {
      metaAdsReportLastResult: runResult,
    };
    if (!options.isManualTest && sentTo.length > 0) {
      updateDoc.lastMetaAdsReportDate = wib.dateStr;
    }

    await setDoc(doc(db, "settings", this.CONFIG_DOC_ID), updateDoc, { merge: true });
    return runResult;
  }

  /**
   * Master Cron Runner invoked by cron-job.org / GitHub Actions
   */
  static async runScheduledAutomation(db: Firestore, sendFn: WaSendFn) {
    const nowIso = new Date().toISOString();
    const config = await this.getConfig(db, true);

    await setDoc(
      doc(db, "settings", this.CONFIG_DOC_ID),
      { lastCronPingAt: nowIso },
      { merge: true }
    );

    const safeRun = async <T,>(label: string, fn: () => Promise<T>): Promise<T | { success: false; error: string }> => {
      try {
        return await fn();
      } catch (err: any) {
        console.error(`[WaAutomation Cron] ${label} failed:`, err);
        return { success: false, error: err?.message || `Gagal menjalankan ${label}` };
      }
    };

    const fuResult = await safeRun("followUpReminder", () => this.runFollowUpReminders(db, sendFn, { config }));
    const recapResult = await safeRun("dailyRecap", () => this.runDailyLeadsRecap(db, sendFn, { config }));
    const metaAdsReportResult = await safeRun("metaAdsReport", () => this.runMetaAdsReport(db, sendFn, { config }));

    return {
      success: true,
      executedAt: nowIso,
      wibTime: getWibParts(new Date()),
      followUpReminder: fuResult,
      dailyRecap: recapResult,
      metaAdsReport: metaAdsReportResult,
    };
  }
}
