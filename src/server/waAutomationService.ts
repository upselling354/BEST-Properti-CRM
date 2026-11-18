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
} from "firebase/firestore";
import { Lead, TeamMember } from "../types";
import { LeadService } from "./leadService";
import { normalizePhone, isLikelyRealPhoneNumber } from "./phoneUtils";

export type FuStageKey = "1" | "2" | "3" | "4" | "5";

export interface FuStageSchedule {
  enabled: boolean;
  delayValue: number;
  delayUnit: "hours" | "days";
}

export interface FuRunResult {
  success: boolean;
  sentCount: number;
  leadsReminded: number;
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

export interface WaAutomationConfig {
  cronSecret: string;
  // Feature 1: Reminder Follow-Up 1-5
  fuReminderEnabled: boolean;
  fuActiveHoursStart: string; // HH:mm WIB
  fuActiveHoursEnd: string;   // HH:mm WIB
  fuSchedules: Record<FuStageKey, FuStageSchedule>;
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

export function createDefaultAutomationConfig(cronSecret?: string): WaAutomationConfig {
  return {
    cronSecret: cronSecret || crypto.randomBytes(16).toString("hex"),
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
  const unitLabel = schedule.delayUnit === "hours" ? "jam" : "hari";
  return `${schedule.delayValue} ${unitLabel}`;
}

function formatOverdueDuration(elapsedMs: number): string {
  const hours = Math.max(1, Math.floor(elapsedMs / 3_600_000));
  if (hours < 24) return `${hours} jam`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days} hari ${remHours} jam` : `${days} hari`;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function sanitizeSchedules(input: any): Record<FuStageKey, FuStageSchedule> {
  const keys: FuStageKey[] = ["1", "2", "3", "4", "5"];
  const result = {} as Record<FuStageKey, FuStageSchedule>;
  for (const k of keys) {
    const def = DEFAULT_FU_SCHEDULES[k];
    const item = input?.[k];
    const unit = item?.delayUnit === "hours" || item?.delayUnit === "days" ? item.delayUnit : def.delayUnit;
    const rawVal = Number(item?.delayValue);
    const val = Number.isFinite(rawVal) && rawVal >= 1 ? Math.min(365, Math.round(rawVal)) : def.delayValue;
    result[k] = {
      enabled: typeof item?.enabled === "boolean" ? item.enabled : def.enabled,
      delayValue: val,
      delayUnit: unit,
    };
  }
  return result;
}

export class WaAutomationService {
  private static readonly CONFIG_DOC_ID = "wa_automation_config";

  /**
   * Load or auto-initialize automation configuration from Firestore
   */
  static async getConfig(db: Firestore): Promise<WaAutomationConfig> {
    const ref = doc(db, "settings", this.CONFIG_DOC_ID);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const data = snap.data() as Partial<WaAutomationConfig>;
      const defaults = createDefaultAutomationConfig(data.cronSecret || undefined);
      const merged: WaAutomationConfig = {
        ...defaults,
        ...data,
        cronSecret: data.cronSecret && data.cronSecret.trim().length >= 8 ? data.cronSecret.trim() : defaults.cronSecret,
        fuSchedules: sanitizeSchedules(data.fuSchedules),
        fuActiveHoursStart: data.fuActiveHoursStart || defaults.fuActiveHoursStart,
        fuActiveHoursEnd: data.fuActiveHoursEnd || defaults.fuActiveHoursEnd,
        dailyRecapTime: data.dailyRecapTime || defaults.dailyRecapTime,
        dailyRecapAdminPhone: typeof data.dailyRecapAdminPhone === "string" ? data.dailyRecapAdminPhone : "",
      };

      // Persist generated cronSecret once if it was missing
      if (!data.cronSecret) {
        await setDoc(ref, { cronSecret: merged.cronSecret, updatedAt: new Date().toISOString() }, { merge: true });
      }
      return merged;
    }

    const fresh = createDefaultAutomationConfig();
    await setDoc(ref, fresh);
    return fresh;
  }

  /**
   * Save updated automation configuration from Admin Settings UI
   */
  static async saveConfig(
    db: Firestore,
    updates: Partial<WaAutomationConfig> & { regenerateSecret?: boolean }
  ): Promise<WaAutomationConfig> {
    const current = await this.getConfig(db);
    const nextConfig: WaAutomationConfig = {
      ...current,
      cronSecret: updates.regenerateSecret
        ? crypto.randomBytes(16).toString("hex")
        : current.cronSecret,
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
      updatedAt: new Date().toISOString(),
    };

    await setDoc(doc(db, "settings", this.CONFIG_DOC_ID), nextConfig, { merge: true });
    return nextConfig;
  }

  /**
   * Fetch recent real leads cleanly (capped at 300 docs to protect Firestore quota)
   */
  private static async fetchRecentRealLeads(db: Firestore): Promise<Array<Lead & { fuRemindersSent?: Record<string, string> }>> {
    const snap = await getDocs(query(collection(db, "leads"), orderBy("createdAt", "desc"), limit(300)));
    const result: Array<Lead & { fuRemindersSent?: Record<string, string> }> = [];
    for (const d of snap.docs) {
      const data = { id: d.id, ...d.data() } as Lead & { fuRemindersSent?: Record<string, string> };
      if (!data || !data.id) continue;
      if (data.isSimulation === true || data.id === "lead-7") continue;
      result.push(data);
    }
    return result;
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

      const startMin = parseHHmmToMinutes(config.fuActiveHoursStart, 8 * 60);
      const endMin = parseHHmmToMinutes(config.fuActiveHoursEnd, 20 * 60);
      if (wib.minutesOfDay < startMin || wib.minutesOfDay > endMin) {
        return {
          success: true,
          sentCount: 0,
          leadsReminded: 0,
          timestamp: nowIso,
          summary: `Di luar jam aktif kirim (${config.fuActiveHoursStart} - ${config.fuActiveHoursEnd} WIB, saat ini ${wib.timeStr} WIB).`,
          skippedReason: "outside_active_hours",
        };
      }
    }

    const [recentLeads, teamMembers] = await Promise.all([
      this.fetchRecentRealLeads(db),
      LeadService.getActiveTeamMembers(db),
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

    interface DueLeadItem {
      lead: Lead & { fuRemindersSent?: Record<string, string> };
      stage: FuStageKey;
      schedule: FuStageSchedule;
      elapsedMs: number;
    }

    const dueBySalesId = new Map<string, { member: TeamMember; items: DueLeadItem[] }>();

    for (const lead of recentLeads) {
      if (TERMINAL_LEAD_STATUSES.has(lead.status)) continue;
      const stageNum = Math.round(Number(lead.followUpStage || 1));
      if (stageNum < 1 || stageNum > 5) continue;
      const stageKey = String(stageNum) as FuStageKey;
      const schedule = config.fuSchedules[stageKey];
      if (!schedule || !schedule.enabled) continue;

      // Skip already-reminded stage during real cron runs
      if (!options.isManualTest && lead.fuRemindersSent && lead.fuRemindersSent[stageKey]) {
        continue;
      }

      const refMs =
        stageNum === 1
          ? parseTimestampMs(lead.createdAt)
          : parseTimestampMs(lead.lastFollowUpDate) || parseTimestampMs(lead.updatedAt) || parseTimestampMs(lead.createdAt);
      if (!refMs) continue;

      const thresholdMs =
        Math.max(1, Number(schedule.delayValue || 1)) *
        (schedule.delayUnit === "hours" ? 3_600_000 : 86_400_000);
      const elapsedMs = now.getTime() - refMs;

      if (elapsedMs >= thresholdMs) {
        const member = resolveMember(lead);
        if (!member || !member.phone) continue;
        if (options.targetSalesId && member.id !== options.targetSalesId) continue;

        const existing = dueBySalesId.get(member.id) || { member, items: [] };
        existing.items.push({ lead, stage: stageKey, schedule, elapsedMs });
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
          timestamp: nowIso,
          summary: "Tidak ada anggota tim dengan nomor WhatsApp valid untuk uji kirim.",
          errors: ["Nomor WA Sales belum terisi"],
        };
      }

      const sampleLeads = recentLeads
        .filter((l) => !TERMINAL_LEAD_STATUSES.has(l.status) && (l.assignedSalesId === fallbackMember.id || l.assignedSalesName === fallbackMember.name))
        .slice(0, 3);

      const sampleLines =
        sampleLeads.length > 0
          ? sampleLeads.map((l, idx) => {
              const st = Math.min(5, Math.max(1, Number(l.followUpStage || 1))) as number;
              const cleanWa = normalizePhone(l.nomorWa);
              return `${idx + 1}. *${l.nama}* (Tahap FU ${st})\n   Proyek: ${l.namaProyek || "-"} | wa.me/${cleanWa}`;
            })
          : [
              `1. *Contoh Prospek (Simulasi Format)* (Target: FU 1 - jadwal ${formatDelayLabel(config.fuSchedules["1"])})\n   Proyek: Arcadia Townhouse | wa.me/6281234567890`,
            ];

      const targetPhone = normalizePhone(fallbackMember.phone);
      const testMsg =
        `⏰ *[TES] REMINDER FOLLOW-UP 1-5 (BEST CRM)*\n` +
        `Tanggal: ${wib.displayDate} • ${wib.timeStr} WIB\n\n` +
        `Halo *${fallbackMember.name}*, saat ini belum ada prospek yang melewati batas waktu FU 1-5.\n` +
        `Berikut contoh tampilan pesan pengingat otomatis Anda:\n\n` +
        `${sampleLines.join("\n")}\n\n` +
        `✅ Koneksi Reminder FU otomatis via Fonnte berjalan lancar!`;

      const sendRes = await sendFn({ phone: targetPhone, text: testMsg });
      const testResult: FuRunResult = {
        success: sendRes.success,
        sentCount: sendRes.success ? 1 : 0,
        leadsReminded: sampleLeads.length,
        timestamp: nowIso,
        summary: sendRes.success
          ? `Tes Reminder FU berhasil terkirim ke ${fallbackMember.name} (+${targetPhone}).`
          : `Tes Reminder FU ke ${fallbackMember.name} gagal: ${sendRes.error || "Error Fonnte"}`,
        errors: sendRes.success ? [] : [sendRes.error || "Error Fonnte"],
      };
      await setDoc(
        doc(db, "settings", this.CONFIG_DOC_ID),
        { fuLastRunAt: nowIso, fuLastResult: testResult },
        { merge: true }
      );
      return testResult;
    }

    if (dueBySalesId.size === 0) {
      const idleRes: FuRunResult = {
        success: true,
        sentCount: 0,
        leadsReminded: 0,
        timestamp: nowIso,
        summary: `Pengecekan ${wib.timeStr} WIB: belum ada prospek baru yang jatuh tempo FU 1-5.`,
      };
      await setDoc(doc(db, "settings", this.CONFIG_DOC_ID), { fuLastRunAt: nowIso }, { merge: true });
      return idleRes;
    }

    let sentCount = 0;
    let leadsReminded = 0;
    const errors: string[] = [];

    const entries = Array.from(dueBySalesId.values());
    for (let i = 0; i < entries.length; i++) {
      const { member, items } = entries[i];
      const targetPhone = normalizePhone(member.phone);
      if (!isLikelyRealPhoneNumber(targetPhone)) continue;

      // Sort by stage ascending (FU 1 first) then most overdue first
      items.sort((a, b) => Number(a.stage) - Number(b.stage) || b.elapsedMs - a.elapsedMs);

      const shown = items.slice(0, 10);
      const remaining = items.length - shown.length;
      const listLines = shown.map((item, idx) => {
        const cleanWa = normalizePhone(item.lead.nomorWa);
        const proj = item.lead.namaProyek ? ` | ${item.lead.namaProyek}` : "";
        return (
          `${idx + 1}. *${item.lead.nama}* (FU ${item.stage} • lewat ${formatOverdueDuration(item.elapsedMs)})\n` +
          `   Status: ${item.lead.status}${proj}\n` +
          `   👉 wa.me/${cleanWa}`
        );
      });

      const headerPrefix = options.isManualTest ? "[TES] " : "";
      const footerExtra = remaining > 0 ? `\n...dan ${remaining} prospek lainnya di BEST CRM.\n` : "\n";
      const digestText =
        `⏰ *${headerPrefix}REMINDER FOLLOW-UP 1-5 (BEST CRM)*\n` +
        `Tanggal: ${wib.displayDate} • ${wib.timeStr} WIB\n\n` +
        `Halo *${member.name}*, ada *${items.length} prospek* yang sudah jatuh tempo Follow-Up:\n\n` +
        `${listLines.join("\n\n")}` +
        `${footerExtra}\n` +
        `Mohon segera lakukan follow-up & perbarui tahapan FU di BEST CRM. Semangat closing! 💪`;

      const sendRes = await sendFn({ phone: targetPhone, text: digestText });
      if (sendRes.success) {
        sentCount++;
        leadsReminded += items.length;

        // Mark reminded stages on leads only during real automated runs (prevents duplicate reminders)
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
        }
      } else {
        errors.push(`${member.name} (+${targetPhone}): ${sendRes.error || "Gagal kirim"}`);
      }

      if (i < entries.length - 1) {
        await sleep(600);
      }
    }

    const finalRes: FuRunResult = {
      success: errors.length === 0,
      sentCount,
      leadsReminded,
      timestamp: nowIso,
      summary:
        sentCount > 0
          ? `${options.isManualTest ? "[Tes] " : ""}Terkirim ${sentCount} pesan WA reminder untuk ${leadsReminded} prospek jatuh tempo FU 1-5.`
          : `Gagal mengirim reminder FU: ${errors.join("; ")}`,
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

    const [recentLeads, teamMembers] = await Promise.all([
      this.fetchRecentRealLeads(db),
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
        followedUpCount: 0,
        waitingFuCount: 0,
        sourceCounts: {},
      });
    }

    for (const lead of todayLeads) {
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
          followedUpCount: 0,
          waitingFuCount: 0,
          sourceCounts: {},
        });
      }

      const bucket = statsMap.get(key)!;
      bucket.leads.push(lead);
      const isFollowedUp = Number(lead.followUpStage || 1) > 1;
      if (isFollowedUp) bucket.followedUpCount++;
      else bucket.waitingFuCount++;

      const src = lead.sumberLeads || "Lainnya";
      bucket.sourceCounts[src] = (bucket.sourceCounts[src] || 0) + 1;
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
        if (!options.isManualTest && config.dailyRecapSkipZeroLeads && st.leads.length === 0) {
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

        const salesMsg =
          `📊 *${prefix}REKAP LEADS HARIAN - ${wib.displayDate}*\n` +
          `Waktu: ${wib.timeStr} WIB\n\n` +
          `Halo *${st.salesName}*, berikut rekap perolehan prospek Anda hari ini:\n` +
          `• Total Leads Masuk: *${st.leads.length} prospek*\n` +
          `• Sudah di-Follow Up (>T1): *${st.followedUpCount}*\n` +
          `• Menunggu Follow Up (T1): *${st.waitingFuCount}*\n` +
          (sourceSummary ? `• Sumber: ${sourceSummary}\n` : "") +
          `\n*Daftar Prospek Hari Ini:*\n${leadLines}\n\n` +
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
          .filter((s) => s.member || s.leads.length > 0)
          .map(
            (s, idx) =>
              `${idx + 1}. *${s.salesName}*: *${s.leads.length} lead* (FU: ${s.followedUpCount} | T1: ${s.waitingFuCount})`
          );

        const adminMsg =
          `📈 *${prefix}RINGKASAN LEADS HARIAN TIM (BEST CRM)*\n` +
          `Tanggal: ${wib.displayDate} • ${wib.timeStr} WIB\n\n` +
          `• Total Leads Masuk Hari Ini: *${todayLeads.length} prospek*\n` +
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
   * Master Cron Runner invoked by cron-job.org / GitHub Actions
   */
  static async runScheduledAutomation(db: Firestore, sendFn: WaSendFn) {
    const nowIso = new Date().toISOString();
    const config = await this.getConfig(db);

    await setDoc(
      doc(db, "settings", this.CONFIG_DOC_ID),
      { lastCronPingAt: nowIso },
      { merge: true }
    );

    const fuResult = await this.runFollowUpReminders(db, sendFn, { config });
    const recapResult = await this.runDailyLeadsRecap(db, sendFn, { config });

    return {
      success: true,
      executedAt: nowIso,
      wibTime: getWibParts(new Date()),
      followUpReminder: fuResult,
      dailyRecap: recapResult,
    };
  }
}
