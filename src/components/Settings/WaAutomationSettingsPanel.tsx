import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BarChart3,
  Clock,
  Copy,
  Check,
  CheckCircle,
  XCircle,
  RefreshCw,
  Zap,
  Save,
  ExternalLink,
  CalendarClock,
  AlertTriangle,
  Info,
  MessageSquareText,
  Eye,
  EyeOff,
  Calendar,
} from "lucide-react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../../firebase";
import { TeamMember } from "../../types";
import { crmApiFetch } from "../../lib/authFetch";
import { useCRM } from "../../context/CRMContext";

type FuStageKey = "1" | "2" | "3" | "4" | "5";
type FuLeadDateScope = "all" | "this_month" | "month" | "custom_range" | "rolling_days";

interface FuStageSchedule {
  enabled: boolean;
  delayValue: number;
  delayUnit: "minutes" | "hours" | "days";
}

interface AutomationConfigState {
  cronSecret: string;

  autoReplyEnabled: boolean;
  autoReplyMode: "new_lead_only" | "cooldown";
  autoReplyCooldownHours: number;
  autoReplyTemplate: string;
  autoReplySaveToChat: boolean;
  autoReplyReInquiryEnabled: boolean;
  autoReplyReInquiryTemplate: string;
  reInquirySessionHours: number;
  notifySalesOnReInquiry: boolean;
  autoReplyLastResult?: {
    success: boolean;
    leadName: string;
    targetPhone: string;
    mode: "new_lead_only" | "cooldown" | "re_inquiry" | "manual_test";
    timestamp: string;
    summary: string;
    previewText?: string;
    error?: string | null;
  } | null;

  fuReminderEnabled: boolean;
  fuActiveHoursStart: string;
  fuActiveHoursEnd: string;
  fuSchedules: Record<FuStageKey, FuStageSchedule>;
  fuIncludePrefilledScript: boolean;
  fuStageScripts: Record<FuStageKey, string>;
  surveyReminderEnabled: boolean;
  slaEscalationEnabled: boolean;
  slaFu1Hours: number;
  slaHotLeadHours: number;
  slaAdminPhone: string;
  fuLeadDateScope: FuLeadDateScope;
  fuLeadMonth: string;
  fuLeadStartDate: string;
  fuLeadEndDate: string;
  fuLeadRollingDays: number;
  fuSurveyIgnoreDateFilter: boolean;
  fuLastRunAt?: string;
  fuLastResult?: {
    success: boolean;
    sentCount: number;
    leadsReminded: number;
    surveyReminded?: number;
    slaEscalated?: number;
    timestamp: string;
    summary: string;
    errors?: string[];
  } | null;

  dailyRecapEnabled: boolean;
  dailyRecapTime: string;
  dailyRecapSendToSales: boolean;
  dailyRecapSendToAdmin: boolean;
  dailyRecapAdminPhone: string;
  dailyRecapSkipZeroLeads: boolean;
  lastDailyRecapDate?: string;
  dailyRecapLastResult?: {
    success: boolean;
    date: string;
    totalLeadsToday: number;
    salesNotified: number;
    adminNotified: boolean;
    timestamp: string;
    summary: string;
    errors?: string[];
  } | null;

  metaAdsReportEnabled: boolean;
  metaAdsReportTime: string;
  metaAdsReportAdminPhone: string;
  lastMetaAdsReportDate?: string;
  metaAdsReportLastResult?: {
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
  } | null;

  lastCronPingAt?: string;
  updatedAt?: string;
}

const DEFAULT_AUTO_REPLY_TEMPLATE =
  "Halo {name}! Terima kasih telah menghubungi kami. Pesan Anda sudah kami terima dan akan segera dibantu oleh tim marketing kami ({sales}). Mohon ditunggu sebentar ya 🙏";

const DEFAULT_REINQUIRY_AUTO_REPLY_TEMPLATE =
  "Halo Kak {name}! Terima kasih telah menghubungi kami kembali mengenai {proyek}. Tim konsultan kami ({sales}) akan segera membantu memberikan info terbarunya ya 🙏";

const DEFAULT_FU_STAGE_SCRIPTS: Record<FuStageKey, string> = {
  "1": "Halo Kak {name}, saya {sales} dari {proyek}. Terima kasih sudah menghubungi kami. Boleh info tipe unit yang diminati & rencana pembayarannya (KPR atau Cash) supaya saya kirimkan rincian promo terbaiknya?",
  "2": "Halo Kak {name}, izin follow up info {proyek} ya. Bulan ini masih ada promo menarik & simulasi cicilan KPR ringan. Boleh saya bantu hitungkan estimasi angsurannya sesuai budget Kakak?",
  "3": "Halo Kak {name}, bagaimana rencana hunian di {proyek}? Kalau ada waktu luang minggu ini, yuk saya bantu jadwalkan survei lokasi supaya bisa lihat langsung unit contoh & lingkungannya. Enaknya hari apa Kak?",
  "4": "Halo Kak {name}, sekadar update untuk {proyek} saat ini unit promo semakin terbatas & progres lapangan terus berjalan. Mumpung harga belum naik, apakah Kakak tertarik saya kunci jadwal kunjungan lokasinya?",
  "5": "Halo Kak {name}, izin konfirmasi terakhir terkait rencana unit di {proyek}. Apakah ada kendala di DP, lokasi, atau skema KPR yang bisa saya bantu carikan solusinya? Kabari saja ya Kak, dengan senang hati saya bantu.",
};

const DEFAULT_STATE: AutomationConfigState = {
  cronSecret: "",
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
    "1": { enabled: true, delayValue: 2, delayUnit: "hours" },
    "2": { enabled: true, delayValue: 1, delayUnit: "days" },
    "3": { enabled: true, delayValue: 3, delayUnit: "days" },
    "4": { enabled: true, delayValue: 5, delayUnit: "days" },
    "5": { enabled: true, delayValue: 7, delayUnit: "days" },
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
};

const FU_STAGE_KEYS: FuStageKey[] = ["1", "2", "3", "4", "5"];

const ID_SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

function getWibTodayStr(): string {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())}`;
}

function getFuDateFilterPreviewText(cfg: AutomationConfigState): string {
  const todayStr = getWibTodayStr();
  const fmtDay = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    return `${d} ${ID_SHORT_MONTHS[(m || 1) - 1] || m} ${y}`;
  };
  if (cfg.fuLeadDateScope === "this_month") {
    const [y, m] = todayStr.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `1 ${ID_SHORT_MONTHS[m - 1]} ${y} s/d ${lastDay} ${ID_SHORT_MONTHS[m - 1]} ${y} (WIB)`;
  }
  if (cfg.fuLeadDateScope === "month") {
    const ym = /^\d{4}-\d{2}$/.test(cfg.fuLeadMonth) ? cfg.fuLeadMonth : todayStr.slice(0, 7);
    const [y, m] = ym.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `1 ${ID_SHORT_MONTHS[m - 1]} ${y} s/d ${lastDay} ${ID_SHORT_MONTHS[m - 1]} ${y} (WIB)`;
  }
  if (cfg.fuLeadDateScope === "custom_range") {
    let s = cfg.fuLeadStartDate;
    let e = cfg.fuLeadEndDate;
    if (s && e && s > e) [s, e] = [e, s];
    if (s && e) return `${fmtDay(s)} s/d ${fmtDay(e)} (WIB)`;
    if (s) return `Mulai ${fmtDay(s)} s/d sekarang (WIB)`;
    if (e) return `Semua leads hingga ${fmtDay(e)} (WIB)`;
    return "Pilih minimal tanggal mulai atau tanggal akhir";
  }
  if (cfg.fuLeadDateScope === "rolling_days") {
    const days = Math.max(1, Math.min(365, Number(cfg.fuLeadRollingDays) || 30));
    return `${days} hari terakhir s/d hari ini (WIB)`;
  }
  return "Semua prospek aktif terbaru (tanpa filter tanggal)";
}

interface WaAutomationSettingsPanelProps {
  effectiveOrigin: string;
  fonnteStatus: "CONNECTED" | "DISCONNECTED" | "NOT_CONFIGURED" | "ERROR" | null;
  activeTeamMembers: TeamMember[];
}

export const WaAutomationSettingsPanel: React.FC<WaAutomationSettingsPanelProps> = ({
  effectiveOrigin,
  fonnteStatus,
  activeTeamMembers,
}) => {
  const { isQuotaExceeded } = useCRM();
  const [config, setConfig] = useState<AutomationConfigState>(DEFAULT_STATE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingAutoReply, setTestingAutoReply] = useState(false);
  const [testingFu, setTestingFu] = useState(false);
  const [testingRecap, setTestingRecap] = useState(false);
  const [testingMetaReport, setTestingMetaReport] = useState(false);
  const [metaReportPreview, setMetaReportPreview] = useState<string>("");
  const [runningCronNow, setRunningCronNow] = useState(false);
  const [copiedCronUrl, setCopiedCronUrl] = useState(false);
  const [showCronSecret, setShowCronSecret] = useState(false);
  const [selectedTestSalesId, setSelectedTestSalesId] = useState<string>("");
  const [showFuScriptsEditor, setShowFuScriptsEditor] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const isDirtyRef = useRef(false);

  const updateDraftConfig = (updater: (prev: AutomationConfigState) => AutomationConfigState) => {
    isDirtyRef.current = true;
    setHasUnsavedChanges(true);
    setConfig(updater);
  };

  const salesOptions = useMemo(
    () => activeTeamMembers.filter((m) => m.role === "Sales" || m.role === "CS"),
    [activeTeamMembers]
  );

  const fallbackAdminMember = useMemo(
    () => activeTeamMembers.find((m) => m.role === "Admin" || m.role === "Owner" || m.role === "Manager"),
    [activeTeamMembers]
  );

  const cronUrl = useMemo(() => {
    const cleanOrigin = effectiveOrigin.replace(/\/$/, "");
    const keyPart = config.cronSecret ? `?key=${config.cronSecret}` : "";
    return `${cleanOrigin}/api/automation/run-cron${keyPart}`;
  }, [effectiveOrigin, config.cronSecret]);

  // Load via backend API (auto-generates cronSecret if first time) + subscribe real-time to Firestore
  useEffect(() => {
    let mounted = true;

    const loadInitial = async () => {
      try {
        const res = await crmApiFetch("/api/automation/config");
        if (res.ok && res.headers.get("content-type")?.includes("application/json")) {
          const data = await res.json();
          if (mounted && data?.config) {
            setConfig((prev) => ({
              ...prev,
              ...data.config,
              cronSecret: data.config.cronSecret || prev.cronSecret,
              fuSchedules: { ...DEFAULT_STATE.fuSchedules, ...(data.config.fuSchedules || {}) },
              fuStageScripts: { ...DEFAULT_FU_STAGE_SCRIPTS, ...(data.config.fuStageScripts || {}) },
            }));
          }
        }
      } catch (err) {
        console.warn("Could not fetch /api/automation/config:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadInitial();

    if (isQuotaExceeded) {
      return () => {
        mounted = false;
      };
    }

    let unsub: (() => void) | undefined;
    const timer = setTimeout(() => {
      if (!mounted) return;
      unsub = onSnapshot(
        doc(db, "settings", "wa_automation_config"),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as Partial<AutomationConfigState>;
          setConfig((prev) => {
            // If Admin is currently editing fields, preserve their unsaved draft and only merge live status/log updates
            if (isDirtyRef.current) {
              return {
                ...prev,
                cronSecret: data.cronSecret || prev.cronSecret,
                lastCronPingAt: data.lastCronPingAt ?? prev.lastCronPingAt,
                autoReplyLastResult: data.autoReplyLastResult ?? prev.autoReplyLastResult,
                fuLastRunAt: data.fuLastRunAt ?? prev.fuLastRunAt,
                fuLastResult: data.fuLastResult ?? prev.fuLastResult,
                lastDailyRecapDate: data.lastDailyRecapDate ?? prev.lastDailyRecapDate,
                dailyRecapLastResult: data.dailyRecapLastResult ?? prev.dailyRecapLastResult,
                lastMetaAdsReportDate: data.lastMetaAdsReportDate ?? prev.lastMetaAdsReportDate,
                metaAdsReportLastResult: data.metaAdsReportLastResult ?? prev.metaAdsReportLastResult,
              };
            }
            return {
              ...prev,
              ...data,
              fuSchedules: { ...DEFAULT_STATE.fuSchedules, ...(data.fuSchedules || {}) },
              fuStageScripts: { ...DEFAULT_FU_STAGE_SCRIPTS, ...(data.fuStageScripts || {}) },
            };
          });
          setLoading(false);
        },
        (err) => {
          console.warn("Firestore wa_automation_config listener notice:", err);
        }
      );
    }, 0);

    return () => {
      mounted = false;
      clearTimeout(timer);
      if (unsub) unsub();
    };
  }, [isQuotaExceeded]);

  const handleSaveConfig = async (override?: Partial<AutomationConfigState> & { regenerateSecret?: boolean }) => {
    setSaving(true);
    setSaveFeedback(null);
    const merged: AutomationConfigState = {
      ...config,
      ...(override || {}),
      updatedAt: new Date().toISOString(),
    };
    setConfig(merged);

    try {
      const res = await crmApiFetch("/api/automation/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autoReplyEnabled: merged.autoReplyEnabled,
          autoReplyMode: merged.autoReplyMode,
          autoReplyCooldownHours: merged.autoReplyCooldownHours,
          autoReplyTemplate: merged.autoReplyTemplate,
          autoReplySaveToChat: merged.autoReplySaveToChat,
          autoReplyReInquiryEnabled: merged.autoReplyReInquiryEnabled,
          autoReplyReInquiryTemplate: merged.autoReplyReInquiryTemplate,
          reInquirySessionHours: merged.reInquirySessionHours,
          notifySalesOnReInquiry: merged.notifySalesOnReInquiry,
          fuReminderEnabled: merged.fuReminderEnabled,
          fuActiveHoursStart: merged.fuActiveHoursStart,
          fuActiveHoursEnd: merged.fuActiveHoursEnd,
          fuSchedules: merged.fuSchedules,
          fuIncludePrefilledScript: merged.fuIncludePrefilledScript,
          fuStageScripts: merged.fuStageScripts,
          surveyReminderEnabled: merged.surveyReminderEnabled,
          slaEscalationEnabled: merged.slaEscalationEnabled,
          slaFu1Hours: merged.slaFu1Hours,
          slaHotLeadHours: merged.slaHotLeadHours,
          slaAdminPhone: merged.slaAdminPhone,
          fuLeadDateScope: merged.fuLeadDateScope,
          fuLeadMonth: merged.fuLeadMonth,
          fuLeadStartDate: merged.fuLeadStartDate,
          fuLeadEndDate: merged.fuLeadEndDate,
          fuLeadRollingDays: merged.fuLeadRollingDays,
          fuSurveyIgnoreDateFilter: merged.fuSurveyIgnoreDateFilter,
          dailyRecapEnabled: merged.dailyRecapEnabled,
          dailyRecapTime: merged.dailyRecapTime,
          dailyRecapSendToSales: merged.dailyRecapSendToSales,
          dailyRecapSendToAdmin: merged.dailyRecapSendToAdmin,
          dailyRecapAdminPhone: merged.dailyRecapAdminPhone,
          dailyRecapSkipZeroLeads: merged.dailyRecapSkipZeroLeads,
          metaAdsReportEnabled: merged.metaAdsReportEnabled,
          metaAdsReportTime: merged.metaAdsReportTime,
          metaAdsReportAdminPhone: merged.metaAdsReportAdminPhone,
          regenerateSecret: Boolean(override?.regenerateSecret),
        }),
      });

      if (res.ok && res.headers.get("content-type")?.includes("application/json")) {
        const data = await res.json();
        if (data?.config) {
          setConfig((prev) => ({
            ...prev,
            ...data.config,
            cronSecret: data.config.cronSecret || prev.cronSecret,
          }));
        }
        isDirtyRef.current = false;
        setHasUnsavedChanges(false);
        setSaveFeedback({ ok: true, text: "Pengaturan Otomatisasi WA Fonnte berhasil disimpan!" });
      } else {
        // Direct Firestore fallback
        await setDoc(doc(db, "settings", "wa_automation_config"), merged, { merge: true });
        isDirtyRef.current = false;
        setHasUnsavedChanges(false);
        setSaveFeedback({ ok: true, text: "Pengaturan berhasil disimpan ke Firestore!" });
      }
    } catch (err: any) {
      try {
        await setDoc(doc(db, "settings", "wa_automation_config"), merged, { merge: true });
        isDirtyRef.current = false;
        setHasUnsavedChanges(false);
        setSaveFeedback({ ok: true, text: "Pengaturan tersimpan ke Firestore!" });
      } catch (fbErr: any) {
        setSaveFeedback({ ok: false, text: `Gagal menyimpan: ${fbErr?.message || err?.message || "Error"}` });
      }
    } finally {
      setSaving(false);
      setTimeout(() => setSaveFeedback(null), 4000);
    }
  };

  const handleUpdateFuStage = (stage: FuStageKey, patch: Partial<FuStageSchedule>) => {
    updateDraftConfig((prev) => ({
      ...prev,
      fuSchedules: {
        ...prev.fuSchedules,
        [stage]: {
          ...prev.fuSchedules[stage],
          ...patch,
        },
      },
    }));
  };

  const handleInsertVariable = (token: string) => {
    updateDraftConfig((prev) => ({
      ...prev,
      autoReplyTemplate: `${prev.autoReplyTemplate}${prev.autoReplyTemplate.endsWith(" ") || !prev.autoReplyTemplate ? "" : " "}${token}`,
    }));
  };

  const handleTestAutoReply = async () => {
    setTestingAutoReply(true);
    setSaveFeedback(null);
    try {
      const res = await crmApiFetch("/api/automation/test-auto-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          salesId: selectedTestSalesId || undefined,
          template: config.autoReplyTemplate,
        }),
      });
      const data = await res.json();
      setSaveFeedback({
        ok: Boolean(data?.success),
        text: data?.summary || data?.error || "Uji kirim Auto-Reply selesai.",
      });
    } catch (err: any) {
      setSaveFeedback({ ok: false, text: `Gagal uji Auto-Reply: ${err?.message || err}` });
    } finally {
      setTestingAutoReply(false);
    }
  };

  const autoReplyPreviewText = useMemo(() => {
    const sampleSales =
      (selectedTestSalesId ? salesOptions.find((m) => m.id === selectedTestSalesId)?.name : null) ||
      salesOptions[0]?.name ||
      "Wanda";
    return (config.autoReplyTemplate || DEFAULT_AUTO_REPLY_TEMPLATE)
      .replace(/\{name\}|\{nama\}/gi, "Budi")
      .replace(/\{sales\}|\{cs\}/gi, sampleSales)
      .replace(/\{proyek\}|\{project\}/gi, "Arcadia Townhouse");
  }, [config.autoReplyTemplate, selectedTestSalesId, salesOptions]);

  const handleTestFuReminder = async () => {
    setTestingFu(true);
    setSaveFeedback(null);
    try {
      const res = await crmApiFetch("/api/automation/test-fu-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          salesId: selectedTestSalesId || undefined,
          fuLeadDateScope: config.fuLeadDateScope,
          fuLeadMonth: config.fuLeadMonth,
          fuLeadStartDate: config.fuLeadStartDate,
          fuLeadEndDate: config.fuLeadEndDate,
          fuLeadRollingDays: config.fuLeadRollingDays,
          fuSurveyIgnoreDateFilter: config.fuSurveyIgnoreDateFilter,
        }),
      });
      const data = await res.json();
      setSaveFeedback({
        ok: Boolean(data?.success),
        text: data?.summary || data?.error || "Uji kirim Reminder FU selesai.",
      });
    } catch (err: any) {
      setSaveFeedback({ ok: false, text: `Gagal uji Reminder FU: ${err?.message || err}` });
    } finally {
      setTestingFu(false);
    }
  };

  const handleTestDailyRecap = async () => {
    setTestingRecap(true);
    setSaveFeedback(null);
    try {
      const res = await crmApiFetch("/api/automation/test-daily-recap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ salesId: selectedTestSalesId || undefined }),
      });
      const data = await res.json();
      setSaveFeedback({
        ok: Boolean(data?.success),
        text: data?.summary || data?.error || "Uji kirim Rekap Harian selesai.",
      });
    } catch (err: any) {
      setSaveFeedback({ ok: false, text: `Gagal uji Rekap Harian: ${err?.message || err}` });
    } finally {
      setTestingRecap(false);
    }
  };

  const handleTestMetaAdsReport = async (previewOnly: boolean) => {
    setTestingMetaReport(true);
    setSaveFeedback(null);
    try {
      const res = await crmApiFetch("/api/automation/test-meta-ads-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          previewOnly,
          targetPhone: config.metaAdsReportAdminPhone || config.dailyRecapAdminPhone || undefined,
        }),
      });
      const data = await res.json();
      if (data?.previewText) {
        setMetaReportPreview(data.previewText);
      }
      setSaveFeedback({
        ok: Boolean(data?.success),
        text: data?.summary || data?.error || "Uji Laporan Meta Ads WA selesai.",
      });
    } catch (err: any) {
      setSaveFeedback({ ok: false, text: `Gagal uji Laporan Meta Ads: ${err?.message || err}` });
    } finally {
      setTestingMetaReport(false);
    }
  };

  const handleRunCronNow = async () => {
    if (!config.cronSecret) return;
    setRunningCronNow(true);
    setSaveFeedback(null);
    try {
      const res = await crmApiFetch("/api/automation/run-cron", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Cron-Secret": config.cronSecret,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        const fuSum = data.followUpReminder?.summary || "";
        const recapSum = data.dailyRecap?.summary || "";
        setSaveFeedback({
          ok: true,
          text: `Cron berjalan normal (${data.wibTime?.timeStr || ""} WIB). FU: ${fuSum} | Rekap: ${recapSum}`,
        });
      } else {
        setSaveFeedback({ ok: false, text: data?.error || "Cron gagal dijalankan." });
      }
    } catch (err: any) {
      setSaveFeedback({ ok: false, text: `Gagal menjalankan cron: ${err?.message || err}` });
    } finally {
      setRunningCronNow(false);
    }
  };

  const handleCopyCronUrl = () => {
    navigator.clipboard.writeText(cronUrl);
    setCopiedCronUrl(true);
    setTimeout(() => setCopiedCronUrl(false), 2500);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4.5 h-4.5 text-emerald-600" />
          <div>
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
              Otomatisasi WA Fonnte: Auto-Reply Lead Baru, Reminder FU 1–5 & Rekap Harian
            </h3>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
              Balas otomatis prospek baru secara real-time, kirim pengingat Follow-Up 1 s/d 5 terjadwal, & laporan total leads harian ke WA Sales/Admin (WIB).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasUnsavedChanges && (
            <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
              Belum disimpan
            </span>
          )}
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => handleSaveConfig()}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Save className={`w-3.5 h-3.5 ${saving ? "animate-spin" : ""}`} />
            <span>{saving ? "Menyimpan..." : "Simpan Pengaturan"}</span>
          </button>
        </div>
      </div>

      {fonnteStatus && fonnteStatus !== "CONNECTED" && (
        <div className="px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10.5px] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Pastikan Token Fonnte di atas sudah tersimpan & status perangkat <strong>CONNECTED</strong> agar pesan otomatis terkirim ke WA tim & prospek.
          </span>
        </div>
      )}

      {saveFeedback && (
        <div
          className={`px-3 py-2 rounded-lg border text-[11px] font-medium flex items-center gap-2 ${
            saveFeedback.ok
              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
          }`}
        >
          {saveFeedback.ok ? <CheckCircle className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
          <span>{saveFeedback.text}</span>
        </div>
      )}

      {/* Optional Target Sales selector for Uji Kirim */}
      {salesOptions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 text-[11px]">
          <span className="text-slate-600 dark:text-slate-300 font-medium flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-blue-500" />
            <span>Target WA untuk tombol <strong>Tes Kirim</strong> (tidak mengganggu antrean):</span>
          </span>
          <select
            value={selectedTestSalesId}
            onChange={(e) => setSelectedTestSalesId(e.target.value)}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-200 font-medium outline-none"
          >
            <option value="">Otomatis (Sales Pertama Aktif)</option>
            {salesOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.phone || "No. WA kosong"})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* BLOCK 1: Real-Time Auto-Reply Lead Baru via Webhook */}
      <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/60 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span className="font-bold text-xs text-slate-800 dark:text-slate-100">
              1. Auto-Reply Lead Baru Otomatis (Real-Time via Webhook Fonnte)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[9.5px] font-bold">
              REAL-TIME (Tanpa Cron)
            </span>
            <button
              type="button"
              disabled={testingAutoReply}
              onClick={handleTestAutoReply}
              className="px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Zap className={`w-3 h-3 ${testingAutoReply ? "animate-pulse" : ""}`} />
              <span>{testingAutoReply ? "Mengirim Tes..." : "Tes Kirim Auto-Reply"}</span>
            </button>
          </div>
        </div>

        <p className="text-[10.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
          Menggantikan fitur <em>Autoreply</em> bawaan Fonnte (yang otomatis dinonaktifkan Fonnte saat Webhook CRM aktif). Prospek baru langsung mendapat balasan otomatis dalam hitungan detik tanpa mengganggu obrolan CS.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-800 dark:text-slate-100">
            <input
              type="checkbox"
              checked={config.autoReplyEnabled}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, autoReplyEnabled: e.target.checked }))}
              className="rounded text-indigo-600 focus:ring-0 cursor-pointer"
            />
            <span>Aktifkan Balasan Otomatis (Auto-Reply) saat Lead Masuk</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer text-[10.5px] text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={config.autoReplySaveToChat}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, autoReplySaveToChat: e.target.checked }))}
              className="rounded text-indigo-600 focus:ring-0 cursor-pointer"
            />
            <span>Catat balasan otomatis di ruang Chat CRM</span>
          </label>
        </div>

        {/* Mode Selector (Anti-Spam) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
          <label
            className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
              config.autoReplyMode === "new_lead_only"
                ? "bg-white dark:bg-slate-900 border-indigo-400 dark:border-indigo-600"
                : "bg-white/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800"
            }`}
          >
            <input
              type="radio"
              name="autoReplyMode"
              checked={config.autoReplyMode === "new_lead_only"}
              onChange={() => updateDraftConfig((prev) => ({ ...prev, autoReplyMode: "new_lead_only" }))}
              className="mt-0.5 text-indigo-600 focus:ring-0 cursor-pointer"
            />
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                Hanya Lead Baru (1x Sapaan Pertama — Direkomendasikan)
              </div>
              <div className="text-[10px] text-slate-500">
                Hanya membalas 1x saat prospek baru pertama kali chat. Paling hemat kuota & tidak mengganggu saat CS sedang berdialog.
              </div>
            </div>
          </label>

          <label
            className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
              config.autoReplyMode === "cooldown"
                ? "bg-white dark:bg-slate-900 border-indigo-400 dark:border-indigo-600"
                : "bg-white/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800"
            }`}
          >
            <input
              type="radio"
              name="autoReplyMode"
              checked={config.autoReplyMode === "cooldown"}
              onChange={() => updateDraftConfig((prev) => ({ ...prev, autoReplyMode: "cooldown" }))}
              className="mt-0.5 text-indigo-600 focus:ring-0 cursor-pointer"
            />
            <div className="flex-1 space-y-1">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                Lead Baru + Balas Lagi Setelah Jeda (Anti-Spam)
              </div>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-500 flex-wrap">
                <span>Balas lagi jika prospek lama chat setelah jeda</span>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={config.autoReplyCooldownHours}
                  onChange={(e) =>
                    updateDraftConfig((prev) => ({
                      ...prev,
                      autoReplyCooldownHours: Math.max(1, Math.min(720, Number(e.target.value) || 24)),
                    }))
                  }
                  className="w-14 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 outline-none"
                />
                <span>jam</span>
              </div>
            </div>
          </label>
        </div>

        {/* Template Textarea & Quick Variable Chips */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              Isi Pesan Balasan Otomatis:
            </span>
            <div className="flex flex-wrap items-center gap-1 text-[10px]">
              <span className="text-slate-500">Sisipkan variabel:</span>
              <button
                type="button"
                onClick={() => handleInsertVariable("{name}")}
                className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-300 font-mono hover:bg-indigo-50 cursor-pointer"
              >
                {"{name}"}
              </button>
              <button
                type="button"
                onClick={() => handleInsertVariable("{sales}")}
                className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-300 font-mono hover:bg-indigo-50 cursor-pointer"
              >
                {"{sales}"}
              </button>
              <button
                type="button"
                onClick={() => handleInsertVariable("{proyek}")}
                className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-300 font-mono hover:bg-indigo-50 cursor-pointer"
              >
                {"{proyek}"}
              </button>
            </div>
          </div>
          <textarea
            rows={3}
            value={config.autoReplyTemplate}
            onChange={(e) => updateDraftConfig((prev) => ({ ...prev, autoReplyTemplate: e.target.value }))}
            placeholder={DEFAULT_AUTO_REPLY_TEMPLATE}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11.5px] text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500 leading-relaxed"
          />
          <div className="px-3 py-2 rounded-lg bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 text-[10.5px] text-slate-600 dark:text-slate-300">
            <div className="font-semibold text-slate-500 dark:text-slate-400 text-[9.5px] uppercase tracking-wider mb-0.5">
              Pratinjau Pesan ke Prospek Baru:
            </div>
            <div className="whitespace-pre-wrap leading-relaxed">{autoReplyPreviewText}</div>
          </div>
        </div>

        {/* Sub-Panel: Returning Old Lead (Re-Inquiry / Repeat) */}
        <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/90 dark:border-amber-800/60 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
              🔁 Lead Lama Masuk Kembali (Re-Inquiry / Database Naik Otomatis)
            </span>
            <div className="flex items-center gap-1.5 text-[10.5px] text-amber-900/80 dark:text-amber-300">
              <span>Jeda sesi hitung ulang:</span>
              <input
                type="number"
                min={1}
                max={720}
                value={config.reInquirySessionHours}
                onChange={(e) =>
                  updateDraftConfig((prev) => ({
                    ...prev,
                    reInquirySessionHours: Math.max(1, Math.min(720, Number(e.target.value) || 24)),
                  }))
                }
                className="w-14 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 outline-none"
              />
              <span>jam</span>
            </div>
          </div>

          <p className="text-[10px] text-amber-900/80 dark:text-amber-200/80 leading-relaxed">
            Jika prospek database lama menghubungi WA lagi setelah jeda sesi di atas, posisinya otomatis naik ke urutan teratas Leads Management dengan label <strong>Masuk WA 2x, 3x, dst.</strong> tanpa membuat data ganda dan tanpa mengubah tanggal daftar asli.
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-5 text-[11px]">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800 dark:text-slate-100">
              <input
                type="checkbox"
                checked={config.autoReplyReInquiryEnabled}
                onChange={(e) =>
                  updateDraftConfig((prev) => ({ ...prev, autoReplyReInquiryEnabled: e.target.checked }))
                }
                className="rounded text-amber-600 focus:ring-0 cursor-pointer"
              />
              <span>Balas Auto-Reply khusus saat Lead Lama masuk kembali</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800 dark:text-slate-100">
              <input
                type="checkbox"
                checked={config.notifySalesOnReInquiry}
                onChange={(e) =>
                  updateDraftConfig((prev) => ({ ...prev, notifySalesOnReInquiry: e.target.checked }))
                }
                className="rounded text-amber-600 focus:ring-0 cursor-pointer"
              />
              <span>Kirim Notifikasi WA ke Sales pemegangnya</span>
            </label>
          </div>

          {config.autoReplyReInquiryEnabled && (
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold text-slate-700 dark:text-slate-200">
                  Template Auto-Reply khusus Lead Lama (variabel: {"{name}"}, {"{sales}"}, {"{proyek}"}, {"{kali}"}):
                </span>
              </div>
              <textarea
                rows={2}
                value={config.autoReplyReInquiryTemplate}
                onChange={(e) =>
                  updateDraftConfig((prev) => ({ ...prev, autoReplyReInquiryTemplate: e.target.value }))
                }
                placeholder={DEFAULT_REINQUIRY_AUTO_REPLY_TEMPLATE}
                className="w-full px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-[11px] text-slate-800 dark:text-slate-100 outline-none focus:border-amber-500 leading-relaxed"
              />
            </div>
          )}
        </div>

        {config.autoReplyLastResult && (
          <div
            className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] flex items-center gap-1.5 ${
              config.autoReplyLastResult.success
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
            }`}
          >
            {config.autoReplyLastResult.success ? (
              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              <strong>Status Auto-Reply Terakhir:</strong> {config.autoReplyLastResult.summary} (
              {new Date(config.autoReplyLastResult.timestamp).toLocaleString("id-ID")})
            </span>
          </div>
        )}
      </div>

      {/* BLOCK 2: Reminder Follow-Up 1-5 */}
      <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-600" />
            <span className="font-bold text-xs text-slate-800 dark:text-slate-100">
              2. Reminder Follow-Up 1 – 5 via WA (Mode Rekap Hemat Kuota)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={testingFu}
              onClick={handleTestFuReminder}
              className="px-2.5 py-1 rounded-lg border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Zap className={`w-3 h-3 ${testingFu ? "animate-pulse" : ""}`} />
              <span>{testingFu ? "Mengirim Tes..." : "Tes Kirim Reminder FU"}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={config.fuReminderEnabled}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, fuReminderEnabled: e.target.checked }))}
              className="rounded text-blue-600 focus:ring-0 cursor-pointer"
            />
            <span>Aktifkan Pengingat Otomatis Follow-Up 1 s/d 5 ke Sales PIC</span>
          </label>

          <div className="flex items-center gap-2 text-[10.5px] text-slate-600 dark:text-slate-300">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Jam Aktif (WIB):</span>
            <input
              type="time"
              value={config.fuActiveHoursStart}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, fuActiveHoursStart: e.target.value }))}
              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono"
            />
            <span>s/d</span>
            <input
              type="time"
              value={config.fuActiveHoursEnd}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, fuActiveHoursEnd: e.target.value }))}
              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono"
            />
          </div>
        </div>

        {/* Grid 5 Follow-Up Stages */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-1">
          {FU_STAGE_KEYS.map((stageKey) => {
            const sched = config.fuSchedules[stageKey];
            return (
              <div
                key={stageKey}
                className={`p-2.5 rounded-lg border space-y-2 transition-colors ${
                  sched.enabled
                    ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                    : "bg-slate-100/70 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800 opacity-65"
                }`}
              >
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-[11px] text-slate-800 dark:text-slate-100">
                    Follow-Up {stageKey}
                  </span>
                  <input
                    type="checkbox"
                    checked={sched.enabled}
                    onChange={(e) => handleUpdateFuStage(stageKey, { enabled: e.target.checked })}
                    className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                  />
                </label>
                <div className="text-[9.5px] text-slate-500 dark:text-slate-400">
                  {stageKey === "1" ? "Setelah lead masuk:" : `Setelah FU ${Number(stageKey) - 1}:`}
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    disabled={!sched.enabled}
                    value={sched.delayValue}
                    onChange={(e) =>
                      handleUpdateFuStage(stageKey, { delayValue: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-14 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 outline-none"
                  />
                    <select
                    disabled={!sched.enabled}
                    value={sched.delayUnit}
                    onChange={(e) =>
                      handleUpdateFuStage(stageKey, { delayUnit: e.target.value as "minutes" | "hours" | "days" })
                    }
                    className="flex-1 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-700 dark:text-slate-200 outline-none"
                  >
                    <option value="minutes">Menit</option>
                    <option value="hours">Jam</option>
                    <option value="days">Hari</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        {/* Filter Periode Leads Masuk (Opsional — Hemat Kuota & Fokus Follow-Up per Bulan/Rentang Tanggal) */}
        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
                Filter Periode Leads Masuk (Opsional)
              </span>
              {config.fuLeadDateScope !== "all" && (
                <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[9.5px] font-semibold">
                  Aktif: {getFuDateFilterPreviewText(config)}
                </span>
              )}
            </div>
            {config.fuLeadDateScope !== "all" && (
              <button
                type="button"
                onClick={() =>
                  updateDraftConfig((prev) => ({
                    ...prev,
                    fuLeadDateScope: "all",
                  }))
                }
                className="text-[10px] font-semibold text-slate-500 hover:text-blue-600 underline cursor-pointer"
              >
                Reset ke Semua Periode
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <select
              value={config.fuLeadDateScope}
              onChange={(e) => {
                const nextScope = e.target.value as FuLeadDateScope;
                const wibToday = getWibTodayStr();
                updateDraftConfig((prev) => ({
                  ...prev,
                  fuLeadDateScope: nextScope,
                  fuLeadMonth:
                    nextScope === "month" && !prev.fuLeadMonth
                      ? wibToday.slice(0, 7)
                      : prev.fuLeadMonth,
                  fuLeadStartDate:
                    nextScope === "custom_range" && !prev.fuLeadStartDate
                      ? `${wibToday.slice(0, 7)}-01`
                      : prev.fuLeadStartDate,
                  fuLeadEndDate:
                    nextScope === "custom_range" && !prev.fuLeadEndDate
                      ? wibToday
                      : prev.fuLeadEndDate,
                }));
              }}
              aria-label="Pilih mode filter periode leads masuk"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
            >
              <option value="all">Semua Leads Terbaru (Default — 300 Leads Terakhir)</option>
              <option value="this_month">Hanya Leads Bulan Ini (WIB)</option>
              <option value="month">Pilih Bulan Tertentu (Contoh: Nov 2026)</option>
              <option value="custom_range">Rentang Tanggal Masuk (Dari – Sampai)</option>
              <option value="rolling_days">N Hari Terakhir (Rolling)</option>
            </select>

            {config.fuLeadDateScope === "month" && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] text-slate-500">Bulan:</span>
                <input
                  type="month"
                  value={config.fuLeadMonth || getWibTodayStr().slice(0, 7)}
                  onChange={(e) =>
                    updateDraftConfig((prev) => ({ ...prev, fuLeadMonth: e.target.value }))
                  }
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                />
              </div>
            )}

            {config.fuLeadDateScope === "custom_range" && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] text-slate-500">Dari:</span>
                <input
                  type="date"
                  value={config.fuLeadStartDate}
                  onChange={(e) =>
                    updateDraftConfig((prev) => ({ ...prev, fuLeadStartDate: e.target.value }))
                  }
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                />
                <span className="text-[10.5px] text-slate-500">s/d</span>
                <input
                  type="date"
                  value={config.fuLeadEndDate}
                  onChange={(e) =>
                    updateDraftConfig((prev) => ({ ...prev, fuLeadEndDate: e.target.value }))
                  }
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                />
              </div>
            )}

            {config.fuLeadDateScope === "rolling_days" && (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={config.fuLeadRollingDays}
                  onChange={(e) =>
                    updateDraftConfig((prev) => ({
                      ...prev,
                      fuLeadRollingDays: Math.max(1, Math.min(365, Number(e.target.value) || 30)),
                    }))
                  }
                  className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                />
                <span className="text-[10.5px] text-slate-600 dark:text-slate-300">hari terakhir</span>
              </div>
            )}
          </div>

          {config.fuLeadDateScope !== "all" ? (
            <label className="flex items-center gap-2 cursor-pointer text-[10.5px] text-slate-600 dark:text-slate-300 pt-0.5">
              <input
                type="checkbox"
                checked={config.fuSurveyIgnoreDateFilter}
                onChange={(e) =>
                  updateDraftConfig((prev) => ({
                    ...prev,
                    fuSurveyIgnoreDateFilter: e.target.checked,
                  }))
                }
                className="rounded text-blue-600 focus:ring-0 cursor-pointer"
              />
              <span>
                <strong>Jadwal Survei H-1 & Hari-H</strong> tetap dicek untuk semua periode (agar janji survei prospek bulan sebelumnya tidak terlewat).
              </span>
            </label>
          ) : (
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              Tips: Gunakan filter bulan atau rentang tanggal jika ingin Sales fokus menindaklanjuti database bulan tertentu (misal: leads bulan November) tanpa tercampur leads periode lain.
            </p>
          )}
        </div>

        {/* High-Conversion Enhancements: Prefilled Scripts (A) + Survey Reminder (C) + SLA Escalation (D) */}
        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-blue-200/80 dark:border-blue-900/50 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
              🚀 Penguat Konversi (Prioritas Hot/Repeat, Script 1-Klik, Survei & SLA)
            </span>
            <button
              type="button"
              onClick={() => setShowFuScriptsEditor((prev) => !prev)}
              className="px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[10px] font-semibold hover:bg-blue-100 cursor-pointer"
            >
              {showFuScriptsEditor ? "Tutup Editor Script FU 1–5" : "Edit Script Chat FU 1–5"}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
            <label className="flex items-start gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={config.fuIncludePrefilledScript}
                onChange={(e) =>
                  updateDraftConfig((prev) => ({ ...prev, fuIncludePrefilledScript: e.target.checked }))
                }
                className="mt-0.5 rounded text-blue-600 focus:ring-0 cursor-pointer"
              />
              <span>
                <strong>Script WA Siap Kirim 1-Klik</strong>
                <span className="block text-[10px] text-slate-500">
                  Link wa.me otomatis mengisi teks follow-up sesuai tahap FU 1–5 agar Sales tinggal klik Kirim.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={config.surveyReminderEnabled}
                onChange={(e) =>
                  updateDraftConfig((prev) => ({ ...prev, surveyReminderEnabled: e.target.checked }))
                }
                className="mt-0.5 rounded text-blue-600 focus:ring-0 cursor-pointer"
              />
              <span>
                <strong>Pengingat Jadwal Survei (H-1 & Hari-H)</strong>
                <span className="block text-[10px] text-slate-500">
                  Otomatis tampil di blok atas WA Sales beserta link konfirmasi kehadiran konsumen.
                </span>
              </span>
            </label>
          </div>

          {/* Collapsible Script Editor per Stage */}
          {showFuScriptsEditor && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="text-[10px] text-slate-500">
                Variabel tersedia: <code className="font-mono text-blue-600">{"{name}"}</code>,{" "}
                <code className="font-mono text-blue-600">{"{sales}"}</code>,{" "}
                <code className="font-mono text-blue-600">{"{proyek}"}</code>
              </div>
              {FU_STAGE_KEYS.map((stageKey) => (
                <div key={`script-${stageKey}`} className="space-y-0.5">
                  <label className="text-[10px] font-bold text-slate-700 dark:text-slate-300">
                    Script Chat FU {stageKey}:
                  </label>
                  <textarea
                    rows={2}
                    value={config.fuStageScripts?.[stageKey] ?? DEFAULT_FU_STAGE_SCRIPTS[stageKey]}
                    onChange={(e) =>
                      updateDraftConfig((prev) => ({
                        ...prev,
                        fuStageScripts: {
                          ...DEFAULT_FU_STAGE_SCRIPTS,
                          ...(prev.fuStageScripts || {}),
                          [stageKey]: e.target.value,
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[10.5px] text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
              ))}
            </div>
          )}

          {/* SLA Escalation Row */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-800 dark:text-slate-100">
              <input
                type="checkbox"
                checked={config.slaEscalationEnabled}
                onChange={(e) =>
                  updateDraftConfig((prev) => ({ ...prev, slaEscalationEnabled: e.target.checked }))
                }
                className="rounded text-rose-600 focus:ring-0 cursor-pointer"
              />
              <span>🚨 Aktifkan Peringatan SLA ke WA Koordinator/Admin jika Lead Terbengkalai</span>
            </label>

            {config.slaEscalationEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10.5px] pl-5">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-600 dark:text-slate-300">Batas FU 1:</span>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={config.slaFu1Hours}
                    onChange={(e) =>
                      updateDraftConfig((prev) => ({
                        ...prev,
                        slaFu1Hours: Math.max(1, Math.min(168, Number(e.target.value) || 4)),
                      }))
                    }
                    className="w-14 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono font-bold text-slate-800 dark:text-slate-100 outline-none"
                  />
                  <span className="text-slate-500">jam</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-600 dark:text-slate-300">Batas Hot/Survei:</span>
                  <input
                    type="number"
                    min={1}
                    max={336}
                    value={config.slaHotLeadHours}
                    onChange={(e) =>
                      updateDraftConfig((prev) => ({
                        ...prev,
                        slaHotLeadHours: Math.max(1, Math.min(336, Number(e.target.value) || 24)),
                      }))
                    }
                    className="w-14 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono font-bold text-slate-800 dark:text-slate-100 outline-none"
                  />
                  <span className="text-slate-500">jam</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={config.slaAdminPhone}
                    onChange={(e) =>
                      updateDraftConfig((prev) => ({ ...prev, slaAdminPhone: e.target.value }))
                    }
                    placeholder="No. WA Koordinator (opsional)"
                    className="w-full px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[10.5px] text-slate-800 dark:text-slate-100 outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="text-[10px] text-slate-500 dark:text-slate-400">
          * Sistem mengelompokkan seluruh prospek jatuh tempo & jadwal survei milik 1 Sales ke dalam <strong>1 pesan WA ringkas</strong> dengan prioritas <strong>🔥 Hot/Survei & 🔁 Repeat paling atas</strong>, dan otomatis mengecualikan prospek Closing/Booking/NQ.
        </p>

        {config.fuLastResult && (
          <div
            className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] flex items-center gap-1.5 ${
              config.fuLastResult.success
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
            }`}
          >
            {config.fuLastResult.success ? (
              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              <strong>Status FU Terakhir:</strong> {config.fuLastResult.summary} (
              {new Date(config.fuLastResult.timestamp).toLocaleString("id-ID")})
            </span>
          </div>
        )}
      </div>

      {/* BLOCK 2: Daily Leads Recap per Sales */}
      <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-600" />
            <span className="font-bold text-xs text-slate-800 dark:text-slate-100">
              3. Rekap Total Leads Harian per Sales via WA
            </span>
          </div>
          <button
            type="button"
            disabled={testingRecap}
            onClick={handleTestDailyRecap}
            className="px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Zap className={`w-3 h-3 ${testingRecap ? "animate-pulse" : ""}`} />
            <span>{testingRecap ? "Mengirim Tes..." : "Tes Kirim Rekap Harian"}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={config.dailyRecapEnabled}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, dailyRecapEnabled: e.target.checked }))}
              className="rounded text-emerald-600 focus:ring-0 cursor-pointer"
            />
            <span>Aktifkan Pengiriman Rekap Leads Harian Otomatis (1x/hari)</span>
          </label>

          <div className="flex items-center gap-2 text-[10.5px] text-slate-600 dark:text-slate-300">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Jam Kirim (WIB):</span>
            <input
              type="time"
              value={config.dailyRecapTime}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, dailyRecapTime: e.target.value }))}
              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono font-bold"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-[11px]">
          <label className="flex items-start gap-2 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={config.dailyRecapSendToSales}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, dailyRecapSendToSales: e.target.checked }))}
              className="mt-0.5 rounded text-emerald-600 focus:ring-0 cursor-pointer"
            />
            <div>
              <div className="font-semibold text-slate-700 dark:text-slate-200">Kirim ke WA Masing-Masing Sales</div>
              <div className="text-[10px] text-slate-500">Berisi total leads hari ini, jumlah sudah di-FU vs T1, dan daftar nama prospeknya.</div>
            </div>
          </label>

          <label className="flex items-start gap-2 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={config.dailyRecapSkipZeroLeads}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, dailyRecapSkipZeroLeads: e.target.checked }))}
              className="mt-0.5 rounded text-emerald-600 focus:ring-0 cursor-pointer"
            />
            <div>
              <div className="font-semibold text-slate-700 dark:text-slate-200">Lewati Sales dengan 0 Lead Hari Ini</div>
              <div className="text-[10px] text-slate-500">Menghemat kuota WA Fonnte jika Sales belum mendapat lead hari ini.</div>
            </div>
          </label>

          <div className="md:col-span-2 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.dailyRecapSendToAdmin}
                onChange={(e) => updateDraftConfig((prev) => ({ ...prev, dailyRecapSendToAdmin: e.target.checked }))}
                className="rounded text-emerald-600 focus:ring-0 cursor-pointer"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Kirim Ringkasan Total Seluruh Tim ke WA Admin / Manager
              </span>
            </label>
            {config.dailyRecapSendToAdmin && (
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <span className="text-[10.5px] text-slate-500">No. WA Admin Penerima (opsional):</span>
                <input
                  type="text"
                  placeholder={fallbackAdminMember?.phone ? `Otomatis: ${fallbackAdminMember.phone}` : "Contoh: 6285199313354"}
                  value={config.dailyRecapAdminPhone}
                  onChange={(e) => updateDraftConfig((prev) => ({ ...prev, dailyRecapAdminPhone: e.target.value }))}
                  className="flex-1 min-w-[200px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono text-slate-700 dark:text-slate-200 outline-none"
                />
              </div>
            )}
          </div>
        </div>

        {config.dailyRecapLastResult && (
          <div
            className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] flex items-center gap-1.5 ${
              config.dailyRecapLastResult.success
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
            }`}
          >
            {config.dailyRecapLastResult.success ? (
              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              <strong>Status Rekap Terakhir:</strong> {config.dailyRecapLastResult.summary} (
              {new Date(config.dailyRecapLastResult.timestamp).toLocaleString("id-ID")})
            </span>
          </div>
        )}
      </div>

      {/* BLOCK 3: Meta Ads 7-Day Performance WA Report (Default OFF until manual test verified) */}
      <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span className="font-bold text-xs text-slate-800 dark:text-slate-100">
              4. Laporan Meta Ads per Kode Iklan (7 Hari Terakhir) via WA
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={testingMetaReport}
              onClick={() => handleTestMetaAdsReport(true)}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10.5px] font-semibold cursor-pointer disabled:opacity-50"
            >
              Pratinjau Pesan
            </button>
            <button
              type="button"
              disabled={testingMetaReport}
              onClick={() => handleTestMetaAdsReport(false)}
              className="px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Zap className={`w-3 h-3 ${testingMetaReport ? "animate-pulse" : ""}`} />
              <span>{testingMetaReport ? "Memproses..." : "Tes Kirim WA"}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={config.metaAdsReportEnabled}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, metaAdsReportEnabled: e.target.checked }))}
              className="rounded text-indigo-600 focus:ring-0 cursor-pointer"
            />
            <span>Aktifkan Pengiriman Otomatis via Cron (1x/hari, nonaktif default sebelum uji manual)</span>
          </label>

          <div className="flex items-center gap-2 text-[10.5px] text-slate-600 dark:text-slate-300">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Jam Kirim (WIB):</span>
            <input
              type="time"
              value={config.metaAdsReportTime}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, metaAdsReportTime: e.target.value }))}
              className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono font-bold"
            />
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10.5px] text-slate-500">No. WA Penerima Laporan Meta Ads (opsional, pisahkan koma jika &gt;1):</span>
            <input
              type="text"
              placeholder={
                config.dailyRecapAdminPhone
                  ? `Default Admin: ${config.dailyRecapAdminPhone}`
                  : fallbackAdminMember?.phone
                    ? `Otomatis: ${fallbackAdminMember.phone}`
                    : "Contoh: 6285199313354"
              }
              value={config.metaAdsReportAdminPhone}
              onChange={(e) => updateDraftConfig((prev) => ({ ...prev, metaAdsReportAdminPhone: e.target.value }))}
              className="flex-1 min-w-[200px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono text-slate-700 dark:text-slate-200 outline-none"
            />
          </div>
          <p className="text-[10px] text-slate-500">
            Menggunakan data langsung dari Firestore BEST CRM dan perhitungan identik dengan tabel <strong>PERFORMA META ADS BERDASARKAN KODE IKLAN</strong>. Berjalan otomatis melalui cron <code>/api/automation/run-cron</code> yang sudah ada (1x/hari dengan proteksi anti-duplikat).
          </p>
        </div>

        {metaReportPreview && (
          <pre className="p-3 rounded-lg bg-slate-900 text-emerald-200 text-[10.5px] font-mono whitespace-pre-wrap border border-slate-700 max-h-52 overflow-y-auto">
            {metaReportPreview}
          </pre>
        )}

        {config.metaAdsReportLastResult && (
          <div
            className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] flex items-center gap-1.5 ${
              config.metaAdsReportLastResult.success
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
            }`}
          >
            {config.metaAdsReportLastResult.success ? (
              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              <strong>Status Laporan Meta Ads Terakhir:</strong> {config.metaAdsReportLastResult.summary} (
              {new Date(config.metaAdsReportLastResult.timestamp).toLocaleString("id-ID")})
            </span>
          </div>
        )}
      </div>

      {/* BLOCK 4: Penjadwal Otomatis (cron-job.org) */}
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" />
            <span className="font-bold text-xs text-white">
              5. Penjadwal Otomatis untuk Reminder FU, Rekap Harian & Laporan Meta Ads (cron-job.org — Gratis 100%)
            </span>
          </div>
          <div className="flex items-center gap-2">
            {config.lastCronPingAt && (
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono">
                Cron Aktif: {new Date(config.lastCronPingAt).toLocaleString("id-ID")}
              </span>
            )}
            <button
              type="button"
              disabled={runningCronNow || !config.cronSecret}
              onClick={handleRunCronNow}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${runningCronNow ? "animate-spin" : ""}`} />
              <span>{runningCronNow ? "Mengecek..." : "Uji Jalankan Cron"}</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[10.5px] text-slate-400">
            Salin <strong>Cron URL</strong> di bawah ini (sudah termasuk kunci pengaman rahasia) lalu tempel ke{" "}
            <a
              href="https://cron-job.org"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 hover:underline inline-flex items-center gap-0.5 font-semibold"
            >
              cron-job.org <ExternalLink className="w-2.5 h-2.5" />
            </a>
            :
          </div>
          <div className="flex items-center gap-2">
            <input
              type={showCronSecret ? "text" : "password"}
              readOnly
              value={cronUrl}
              aria-label="Cron URL"
              className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-mono text-emerald-300 outline-none select-all"
            />
            <button
              type="button"
              onClick={() => setShowCronSecret((v) => !v)}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer shrink-0"
              title={showCronSecret ? "Sembunyikan kunci cron" : "Tampilkan kunci cron"}
            >
              {showCronSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleCopyCronUrl}
              className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedCronUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCronUrl ? "Tersalin!" : "Salin Cron URL"}</span>
            </button>
          </div>
        </div>

        <ol className="list-decimal list-inside space-y-1 text-[10.5px] text-slate-300 leading-relaxed pt-1 border-t border-slate-800">
          <li>
            Daftar gratis di <strong className="text-white">cron-job.org</strong> lalu klik tombol <strong className="text-white">Create cronjob</strong>.
          </li>
          <li>
            Isi <strong>Title</strong>: <code className="text-emerald-300">BEST CRM Auto WA</code>, lalu <strong>Paste</strong> Cron URL di atas pada kolom <strong>URL</strong>.
          </li>
          <li>
            Pada bagian <strong>Execution schedule</strong>, pilih <strong className="text-emerald-300">Every 15 minutes</strong>.
          </li>
          <li>
            Klik <strong className="text-white">CREATE</strong>. Setelah terpasang sekali, Anda cukup mengubah jam kirim atau jadwal FU 1–5 langsung dari halaman ini kapan saja!
          </li>
        </ol>
      </div>
    </div>
  );
};
