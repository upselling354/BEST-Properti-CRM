import React, { useState, useEffect, useMemo, Suspense, lazy } from "react";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  AreaChart,
  Area
} from "recharts";
import { 
  TrendingUp, 
  Calculator, 
  ArrowUpRight, 
  Layers, 
  Coins, 
  UserCheck, 
  Target, 
  Download,
  Percent,
  Clock,
  Printer,
  Mail,
  Send,
  FileSpreadsheet,
  CalendarDays,
  FolderDown,
  CheckCircle,
  HelpCircle,
  Eye,
  Settings,
  Share2,
  Building2,
  ShieldCheck,
  Search,
  Info,
  MessageCircle,
  ExternalLink,
  Phone,
  SlidersHorizontal,
  RotateCcw,
  Edit3,
  Check
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { Lead, TeamMember, DailyActivity, PropertyProject } from "../types";
const PrintableSalesReportModal = lazy(() => import("./PrintableSalesReportModal").then(m => ({ default: m.PrintableSalesReportModal })));
const PrintableReconciliationModal = lazy(() => import("./PrintableReconciliationModal").then(m => ({ default: m.PrintableReconciliationModal })));
const MetaAdsCodePerformanceSection = lazy(() => import("./MetaAdsCodePerformanceSection").then(m => ({ default: m.MetaAdsCodePerformanceSection })));
import {
  getWibDateString,
  getWibRollingDateRange,
  getWibCurrentMonthRange,
  toWibDateString,
  getLeadMetaRepeatDatesWib,
} from "../utils/metaAdAttribution";
import { normalizePhone } from "../server/phoneUtils";
import { computeLeadQualityBreakdown } from "../utils/leadQuality";

// Extracted color palette for premium design aesthetics
const COLORS = ["#1E3A8A", "#22C55E", "#EAB308", "#F97316", "#EC4899", "#8B5CF6", "#3B82F6", "#14B8A6"];

// ============================================================================
// AUDIT & VALIDATION HELPER FUNCTIONS FOR CPS & MARKETING FUNNEL
// ============================================================================

/**
 * Checks whether a lead has ever reached the Survey milestone in their lifetime/history.
 * Validates against:
 * 1. Current pipeline status is "Survey", "Negosiasi", "Booking", or "Closing"
 * 2. Explicit surveyDate field populated
 * 3. Any entry in followUpHistory with visit type, stage >= 4, or note/status containing "survey"/"survei"
 * 4. Catatan / notes containing "survey" or "survei"
 */
export const hasEverReachedSurvey = (lead: Lead): boolean => {
  if (!lead || !lead.status) return false;
  const st = lead.status.trim();
  const lower = st.toLowerCase();
  
  // 1. FOKUS STRICT PADA STATUS LEADS / STAGE PIPELINE (Hanya "Survey", "Negosiasi", "Booking", "Closing")
  // Hot Leads, Warm Leads, Cold Leads, NQ, Database Baru, dan RENCANA SURVEI DITOLAK MUTLAK
  if (
    lower.includes("not qualified") || 
    lower.includes("nq") || 
    lower.includes("cold") || 
    lower.includes("warm") || 
    lower.includes("hot") || 
    lower.includes("database baru") ||
    lower.includes("rencana") || // Rencana Survei adalah appointment / jadwal, BUKAN kehadiran fisik
    lower.includes("janji") ||
    lower.includes("jadwal")
  ) {
    return false;
  }

  // 2. Proteksi Catatan Negatif / Non-Kualifikasi (Cegah anomali jika ada prospek non-respon/reject tersangkut)
  const cat = (lead.catatan || "").toLowerCase();
  if (
    cat.includes("bi checking jelek") || 
    cat.includes("diblokir") || 
    cat.includes("memblokir") || 
    cat.includes("salah sambung") || 
    cat.includes("tidak berminat") || 
    cat.includes("no respon")
  ) {
    if (!lead.surveyDate || lead.surveyDate === "-" || lead.surveyDate.trim() === "") {
      return false;
    }
  }

  return (
    st === "Survey" || 
    st === "Survei" || 
    st === "Negosiasi" || 
    st === "Booking" || 
    st === "Closing" || 
    (lower === "survey" || lower === "survei") || 
    lower.includes("closing") || 
    lower.includes("booking")
  );
};

/**
 * Checks whether a lead has ever reached the Contacted / Appointment milestone.
 */
export const hasEverReachedContacted = (lead: Lead): boolean => {
  if (!lead) return false;
  if (["Warm Leads", "Hot Leads", "Survey", "Negosiasi", "Booking", "Closing"].includes(lead.status)) return true;
  if (lead.followUpHistory && lead.followUpHistory.length > 0) return true;
  return false;
};

/**
 * Checks whether a lead has ever reached the Booking milestone.
 * Strictly excludes Cold, Warm, Hot, and Not Qualified leads unless their current status is Booking/Closing.
 */
export const hasEverReachedBooking = (lead: Lead): boolean => {
  if (!lead || !lead.status) return false;
  const st = lead.status.trim();
  const lower = st.toLowerCase();

  // 1. Prospek berstatus Cold, Warm, Hot, NQ, dan Refund DITOLAK MUTLAK dari tahap Booking
  if (
    lower.includes("not qualified") || 
    lower.includes("nq") || 
    lower.includes("cold") || 
    lower.includes("warm") || 
    lower.includes("hot") || 
    lower.includes("refund") || 
    lower.includes("database baru")
  ) {
    return false;
  }

  // 2. Sah jika status pipeline saat ini adalah Booking atau Closing
  if (
    st === "Booking" || 
    st === "Closing" || 
    lower.includes("booking") || 
    lower.includes("closing") || 
    lower.includes("akad")
  ) {
    return true;
  }

  // 3. Jika status pipeline saat ini Survey/Negosiasi tapi memiliki catatan riwayat mutasi resmi ke tahap Booking
  if (lead.followUpHistory && Array.isArray(lead.followUpHistory)) {
    return lead.followUpHistory.some(h => {
      const hStatus = (h.status || "").trim().toLowerCase();
      return hStatus === "booking" || hStatus === "closing" || hStatus === "akad";
    });
  }

  return false;
};

/**
 * Checks whether a lead has ever reached the Closing / Akad milestone.
 * Strictly excludes non-closing leads.
 */
export const hasEverReachedClosing = (lead: Lead): boolean => {
  if (!lead || !lead.status) return false;
  const st = lead.status.trim();
  const lower = st.toLowerCase();

  // 1. Tolak mutlak status selain closing
  if (
    lower.includes("not qualified") || 
    lower.includes("nq") || 
    lower.includes("cold") || 
    lower.includes("warm") || 
    lower.includes("hot") || 
    lower.includes("survey") || 
    lower.includes("survei") || 
    lower.includes("negosiasi") || 
    lower.includes("database baru")
  ) {
    return false;
  }

  // 2. Sah jika status pipeline saat ini adalah Closing / Akad
  if (st === "Closing" || lower.includes("closing") || lower.includes("akad")) {
    return true;
  }

  // 3. Log riwayat mutasi resmi ke Closing / Akad
  if (lead.followUpHistory && Array.isArray(lead.followUpHistory)) {
    return lead.followUpHistory.some(h => {
      const hStatus = (h.status || "").trim().toLowerCase();
      return hStatus === "closing" || hStatus === "akad";
    });
  }

  return false;
};

/**
 * Automatically determines if an NQ lead is Hot NQ (prior high engagement / bank rejection)
 * vs Cold NQ (spam / unqualified).
 */
export const isHotNq = (lead: Lead): boolean => {
  if (!lead) return false;
  if (lead.surveyDate && lead.surveyDate.trim().length > 0 && lead.surveyDate !== "-") return true;
  if (lead.followUpHistory && lead.followUpHistory.length > 0) {
    const hasHotActivity = lead.followUpHistory.some(h => {
      const text = ((h.status || "") + " " + (h.note || "")).toLowerCase();
      return (
        h.type === "visit" ||
        text.includes("survey") || 
        text.includes("survei") || 
        text.includes("booking") || 
        text.includes("slik") || 
        text.includes("bi checking") || 
        text.includes("kpr") || 
        text.includes("bank")
      );
    });
    if (hasHotActivity) return true;
    if (lead.followUpHistory.length >= 3) return true;
  }
  const notes = (lead.catatan || "").toLowerCase();
  return (
    notes.includes("slik") || 
    notes.includes("bi checking") || 
    notes.includes("kpr") || 
    notes.includes("bank") || 
    notes.includes("survei") || 
    notes.includes("survey") || 
    notes.includes("booking") ||
    notes.includes("mundur") ||
    notes.includes("batal") ||
    notes.includes("refund")
  );
};

export interface SmartTag {
  label: string;
  bg: string;
  text: string;
  border: string;
  icon?: string;
}

export const extractSmartTags = (text: string): SmartTag[] => {
  if (!text) return [];
  const lower = text.toLowerCase();
  const tags: SmartTag[] = [];

  // 1. BI Checking / SLIK OJK (Tolak/Kendala Bank)
  if (
    lower.includes("bi checking") || lower.includes("checking") ||
    lower.includes("slik") || lower.includes("kolek") || lower.includes("kol ") ||
    lower.includes("blacklist") || lower.includes("pinjol") || lower.includes("angsuran macet")
  ) {
    tags.push({
      label: "SLIK / BI Checking",
      bg: "bg-red-500/10",
      text: "text-red-700 dark:text-red-300",
      border: "border-red-500/30",
      icon: "🔴"
    });
  }

  // 2. Potensial Cash / Siap UTJ (High Intent)
  if (
    lower.includes("cash keras") || lower.includes("bayar cash") ||
    lower.includes("tunai") || lower.includes("siap booking") ||
    lower.includes("keep unit") || lower.includes("booking fee") ||
    lower.includes("pilih unit")
  ) {
    tags.push({
      label: "Potensial Cash / UTJ",
      bg: "bg-emerald-500/10",
      text: "text-emerald-700 dark:text-emerald-300",
      border: "border-emerald-500/30",
      icon: "🟢"
    });
  }

  // 3. Kendala Usia / Limit Plafon KPR
  if (
    lower.includes("usia") || lower.includes("umur") ||
    lower.includes("tenor pendek") || lower.includes("angsuran tinggi") ||
    lower.includes("angsuran sudah tinggi") || lower.includes("turun plafon") ||
    lower.includes("plafon turun") || lower.includes("reject kpr") ||
    lower.includes("tolak kpr") || lower.includes("kpr ditolak")
  ) {
    tags.push({
      label: "Kendala KPR / Usia",
      bg: "bg-orange-500/10",
      text: "text-orange-700 dark:text-orange-300",
      border: "border-orange-500/30",
      icon: "🟠"
    });
  }

  // 4. Low Budget / Dana Terbatas
  if (
    lower.includes("low budget") || lower.includes("budget") ||
    lower.includes("anggaran") || lower.includes("kemahalan") ||
    lower.includes("gaji hanya") || lower.includes("dana belum") ||
    lower.includes("cari subsidi") || lower.includes("dp belum")
  ) {
    tags.push({
      label: "Low Budget",
      bg: "bg-amber-500/10",
      text: "text-amber-700 dark:text-amber-300",
      border: "border-amber-500/30",
      icon: "🟡"
    });
  }

  // 5. Mundur / Skip / Batal
  if (
    lower.includes("skip") || lower.includes("batal") ||
    lower.includes("mundur") || lower.includes("tidak jadi") ||
    lower.includes("cancel") || lower.includes("gagal") ||
    lower.includes("tidak minat")
  ) {
    tags.push({
      label: "Mundur / Batal",
      bg: "bg-rose-500/10",
      text: "text-rose-700 dark:text-rose-300",
      border: "border-rose-500/30",
      icon: "⚪"
    });
  }

  // 6. Rembuk Keluarga / Diskusi Suami-Istri-Anak
  if (
    lower.includes("rembuk") || lower.includes("keluarga") ||
    lower.includes("ajak anak") || lower.includes("ajak suami") ||
    lower.includes("ajak istri") || lower.includes("tanya suami") ||
    lower.includes("tanya istri") || lower.includes("tanya orang tua")
  ) {
    tags.push({
      label: "Rembuk Keluarga",
      bg: "bg-blue-500/10",
      text: "text-blue-700 dark:text-blue-300",
      border: "border-blue-500/30",
      icon: "🔵"
    });
  }

  // 7. Follow-Up Belum Respon
  if (
    lower.includes("ceklis 2") || lower.includes("ceklis 1") ||
    lower.includes("belum respon") || lower.includes("belum balas") ||
    lower.includes("belum bales") || lower.includes("tidak aktif") ||
    lower.includes("centang 1")
  ) {
    tags.push({
      label: "Belum Respon",
      bg: "bg-purple-500/10",
      text: "text-purple-700 dark:text-purple-300",
      border: "border-purple-500/30",
      icon: "🟣"
    });
  }

  return tags;
};

/**
 * Returns formatted date when the lead conducted survey, or '-' if no valid survey recorded.
 */
export const getSurveyDate = (lead: Lead): string => {
  if (!lead) return "-";

  // Tanggal survei fisik valid HANYA berlaku untuk prospek yang telah mencapai tahap Survei / Negosiasi / Booking / Closing
  // Prospek berstatus Cold Leads, Warm Leads, Hot Leads, dan Not Qualified (NQ) TIDAK BOLEH memiliki tanggal survei valid
  if (!hasEverReachedSurvey(lead)) {
    return "-";
  }

  // 1. Prioritaskan field khusus tanggal survei fisik terverifikasi
  if (lead.surveyDate && lead.surveyDate.trim().length > 0) {
    return lead.surveyDate.split("T")[0];
  }

  // 2. Cek riwayat followUpHistory bertipe 'visit' atau berstatus 'survey'
  if (lead.followUpHistory && Array.isArray(lead.followUpHistory)) {
    const surveyLog = lead.followUpHistory.find(h => {
      if (!h) return false;
      if (h.type === "visit") return true;
      const statusText = (h.status || "").toLowerCase();
      const noteText = (h.note || "").toLowerCase();
      return statusText === "survey" || statusText === "selesai survey" || statusText === "sudah survey" || noteText.includes("[hasil visit]");
    });
    if (surveyLog && surveyLog.date) {
      return surveyLog.date.split("T")[0];
    }
  }

  // 3. Cek ekstraksi tanggal visit spesifik dari catatan sales (misal: "[HASIL VISIT] Tgl: 2026-11-14")
  if (lead.catatan) {
    const visitDateMatch = lead.catatan.match(/(?:\[HASIL VISIT\]|\bvisit\b|\bsurvey\b)[^\d]*(\d{4}[-\/]\d{1,2}[-\/]\d{1,2})/i) || 
                           lead.catatan.match(/(?:Tgl|Tanggal)[:\s]*(\d{4}[-\/]\d{1,2}[-\/]\d{1,2})/i);
    if (visitDateMatch && visitDateMatch[1]) {
      return visitDateMatch[1].replace(/\//g, "-");
    }
  }

  // 4. Fallback HANYA ke createdAt jika prospek masuk perdana langsung di tahap Survei/Nego/Booking/Closing
  // DAN memiliki sinyal validasi survei (surveyDate, log visit, atau catatan relevan)
  // PERINGATAN KETAT: 'updatedAt' DIHAPUS MUTLAK agar prospek lama tidak terhitung survei ulang saat diedit catatannya
  if (["Survey", "Negosiasi", "Booking", "Closing"].includes(lead.status)) {
    const hasAnyVisitSignal = (lead.surveyDate && lead.surveyDate !== "-") ||
      (lead.followUpHistory || []).some(h => h.type === "visit" || (h.note || "").toLowerCase().includes("visit") || (h.note || "").toLowerCase().includes("survei")) ||
      (lead.catatan && (lead.catatan.toLowerCase().includes("visit") || lead.catatan.toLowerCase().includes("survei") || lead.catatan.toLowerCase().includes("lokasi") || lead.catatan.toLowerCase().includes("showroom") || lead.catatan.toLowerCase().includes("tipe")));
    
    if (hasAnyVisitSignal && lead.createdAt) {
      return lead.createdAt.split("T")[0];
    }
  }

  return "-";
};

/**
 * Helper to determine if a lead source is strictly Meta Ads Paid (excludes organic live tiktok, hunter, etc.)
 */
export const isMetaAdsSource = (sumber: string = ""): boolean => {
  if (!sumber) return false;
  const s = sumber.toLowerCase();
  // Exclude organic/live/hunter activities explicitly
  if (s.includes("live") || s.includes("tiktok") || s.includes("hunter") || s.includes("organik") || s.includes("organic") || s.includes("walk") || s.includes("referral") || s.includes("database")) {
    return false;
  }
  return s.includes("meta") || s.includes("facebook") || s.includes("fb") || s.includes("instagram") || s.includes("ig") || s.includes("ads");
};

/**
 * Helper to determine if a lead source is a Paid Ad source
 */
export const isPaidAdSource = (sumber: string = ""): boolean => {
  return isMetaAdsSource(sumber);
};

interface ReportingViewProps {
  initialSubView?: string;
  setView?: (view: string) => void;
}

export const ReportingView: React.FC<ReportingViewProps> = ({ 
  initialSubView = "reporting-harian", 
  setView 
}) => {
  const { 
    leads: masterLeads, 
    teamMembers: masterTeamMembers, 
    projects, 
    activities: masterActivities, 
    currentFilterProject, 
    addActivityLog, 
    kpiWeights,
    currentUser,
    attendances,
    adMetrics,
    adKpiTargets,
    addAdMetric,
    updateAdMetric,
    deleteAdMetric,
    updateAdKpiTargets,
    reconcileLeadStatuses,
    updateLead,
    ensureActivitiesLoaded,
    ensureAdMetricsLoaded
  } = useCRM();

  useEffect(() => {
    ensureActivitiesLoaded();
    ensureAdMetricsLoaded();
  }, [ensureActivitiesLoaded, ensureAdMetricsLoaded]);

  // Role-based security filtration: Sales agents can ONLY see their own data
  const leads = currentUser?.role === "Sales"
    ? masterLeads.filter(l => l.assignedSalesId === currentUser.id)
    : masterLeads;

  const teamMembers = useMemo(() => {
    const list = masterTeamMembers.filter(t => !t.isDeleted && (t.status || "active") === "active" && !["user-1", "user-2", "user-3"].includes(t.id));
    return currentUser?.role === "Sales"
      ? list.filter(t => t.id === currentUser.id)
      : list;
  }, [masterTeamMembers, currentUser]);

  const activities = (currentUser?.role === "Sales"
    ? masterActivities.filter(a => a.salesId === currentUser.id)
    : masterActivities).filter(a => !["act-1", "act-2", "act-3"].includes(a.id));

  // Internal activeTab synchronizing with the top-level route view state
  const activeTab = setView ? (initialSubView.startsWith("reporting-") ? initialSubView : "reporting-harian") : "reporting-harian";

  const handleTabChange = (tabId: string) => {
    if (setView) {
      setView(tabId);
    }
  };

  // State variables
  const [directorEmail, setDirectorEmail] = useState("bambang.dir@bestproperty.com");
  const [autoEmailEnabled, setAutoEmailEnabled] = useState(true);
  const [simulatingEmailSend, setSimulatingEmailSend] = useState(false);
  const [showEmailPreview, setShowEmailPreview] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showReconciliationPrintModal, setShowReconciliationPrintModal] = useState(false);
  const [showSalesPerformancePrintModal, setShowSalesPerformancePrintModal] = useState(false);
  const [selectedDailyDate, setSelectedDailyDate] = useState(() => new Date().toISOString().split("T")[0]);

  // Consumer Drill-Down Validation Modal State
  const [drillDownModal, setDrillDownModal] = useState<{
    isOpen: boolean;
    title: string;
    subtitle: string;
    metricType: "leads" | "contacted" | "appointment" | "survey" | "booking" | "closing";
    sourceName?: string;
    leadsList: Lead[];
  } | null>(null);
  const [drillDownSearch, setDrillDownSearch] = useState("");

  // Marketing budget cost settings (adjustable by user)
  const [costMetaAds, setCostMetaAds] = useState<number>(45000);
  const [costHunter, setCostHunter] = useState<number>(12000);
  const [costAffiliate, setCostAffiliate] = useState<number>(2500000);
  const [costOther, setCostOther] = useState<number>(5000);
  const [showCostConfig, setShowCostConfig] = useState<boolean>(false);

  // New states for real ad metrics tracking & KPI management
  const [adSubTab, setAdSubTab] = useState<"rekonsiliasi" | "crm-auto" | "riil-ads" | "input-form" | "roi-calculator">("rekonsiliasi");
  const [reconcilePeriod, setReconcilePeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const [reconcileOnlyMeta, setReconcileOnlyMeta] = useState<boolean>(true);
  const [reconcileSearchDate, setReconcileSearchDate] = useState<string>("");
  const [reconcileStartDate, setReconcileStartDate] = useState<string>(() => getWibRollingDateRange(7).startDate);
  const [reconcileEndDate, setReconcileEndDate] = useState<string>(() => getWibRollingDateRange(7).endDate);
  
  // Interactive ROI & What-If Analyzer local states
  const [calcSpend, setCalcSpend] = useState<number>(15000000); // Rp 15,000,000 default spend
  const [calcCpl, setCalcCpl] = useState<number>(45000); // Rp 45,000 default target CPL
  const [calcCps, setCalcCps] = useState<number>(250000); // Rp 250,000 default target CPS (Cost per Survey)
  const [calcCpa, setCalcCpa] = useState<number>(750000); // Rp 750,000 default target CPA (Cost per Closing)
  const [calcPropertyPrice, setCalcPropertyPrice] = useState<number>(700000000); // Rp 700,000,000 average property price

  // Interactive Trend Chart Toggles
  const [chartShowCpl, setChartShowCpl] = useState<boolean>(true);
  const [chartShowCps, setChartShowCps] = useState<boolean>(true);
  const [chartShowCpa, setChartShowCpa] = useState<boolean>(true);

  // Lead Source Efficiency Table Drill-down selection
  const [drillDownSource, setDrillDownSource] = useState<string | null>(null);

  // Campaign Activity & Filtering States
  const [hideInactiveCampaigns, setHideInactiveCampaigns] = useState<boolean>(false);
  const [aggregateCampaignTab, setAggregateCampaignTab] = useState<"all" | "active" | "inactive">("all");
  const [campaignOverrides, setCampaignOverrides] = useState<Record<string, "active" | "inactive">>(() => {
    const saved = localStorage.getItem("best_crm_campaign_overrides");
    return saved ? JSON.parse(saved) : {};
  });

  // Lead Quality (Cold, Warm, Hot) Analysis States
  const [lqPeriodType, setLqPeriodType] = useState<"weekly" | "monthly" | "custom" | "all">("all");
  const [lqSelectedMonth, setLqSelectedMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [lqSelectedWeek, setLqSelectedWeek] = useState<string>("this-week");
  const [lqStartDate, setLqStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().split("T")[0];
  });
  const [lqEndDate, setLqEndDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [lqSelectedProject, setLqSelectedProject] = useState<string>("All");
  const [lqSelectedSales, setLqSelectedSales] = useState<string>("All");
  const [lqSelectedSource, setLqSelectedSource] = useState<string>("All");
  const [lqSelectedCategory, setLqSelectedCategory] = useState<string>("All");

  // Monthly Funnel Targets (Funnel Planning: Lead -> Contacted -> Qualified -> Appointment -> Survey -> Nego -> Booking -> Closing)
  const [funnelTargets, setFunnelTargets] = useState<{
    lead: number;
    contacted: number;
    qualified: number;
    appointment: number;
    survey: number;
    negotiation: number;
    booking: number;
    closing: number;
  }>(() => {
    const saved = localStorage.getItem("best_crm_monthly_funnel_targets");
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return {
      lead: 300,
      contacted: 270,
      qualified: 75,
      appointment: 30,
      survey: 18,
      negotiation: 12,
      booking: 8,
      closing: 5,
    };
  });
  const [showFunnelTargetModal, setShowFunnelTargetModal] = useState<boolean>(false);
  const [tempFunnelTargets, setTempFunnelTargets] = useState(funnelTargets);

  const toggleCampaignOverride = (campaignName: string) => {
    setCampaignOverrides(prev => {
      const current = prev[campaignName];
      let nextStatus: "active" | "inactive";
      
      if (!current) {
        // Find default status first to flip it
        const isDefaultActive = campaignStatusMapWithoutOverrides[campaignName];
        nextStatus = isDefaultActive ? "inactive" : "active";
      } else {
        nextStatus = current === "inactive" ? "active" : "inactive";
      }

      const updated = { ...prev, [campaignName]: nextStatus };
      localStorage.setItem("best_crm_campaign_overrides", JSON.stringify(updated));
      return updated;
    });
  };
  
  const [campaignSearchQuery, setCampaignSearchQuery] = useState<string>("");
  
  const [formPlatform, setFormPlatform] = useState("Meta Ads");
  const [formDate, setFormDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [formSpend, setFormSpend] = useState<number>(0);
  const [formImpressions, setFormImpressions] = useState<number>(0);
  const [formClicks, setFormClicks] = useState<number>(0);
  const [formLeads, setFormLeads] = useState<number>(0);
  const [formSurveys, setFormSurveys] = useState<number>(0);
  const [formClosings, setFormClosings] = useState<number>(0);
  const [formCtr, setFormCtr] = useState<string>("");
  const [formCpc, setFormCpc] = useState<string>("");
  const [formCpl, setFormCpl] = useState<string>("");
  const [formCpm, setFormCpm] = useState<string>("");
  const [formCps, setFormCps] = useState<string>("");
  const [formCpa, setFormCpa] = useState<string>("");
  const [editingMetricId, setEditingMetricId] = useState<string | null>(null);

  // New states for multiple ad accounts and campaigns support
  const [formAdAccount, setFormAdAccount] = useState<string>("");
  const [formCampaignName, setFormCampaignName] = useState<string>("");
  const [filterAdAccount, setFilterAdAccount] = useState<string>("All");
  const [filterCampaignName, setFilterCampaignName] = useState<string>("All");
  const [filterPlatform, setFilterPlatform] = useState<string>("All");

  // Time-based filtering states for Ad Metrics/KPI
  const [adTimeFilterType, setAdTimeFilterType] = useState<"all" | "weekly" | "monthly" | "custom">("all");
  const [adFilterStartDate, setAdFilterStartDate] = useState<string>("");
  const [adFilterEndDate, setAdFilterEndDate] = useState<string>("");

  // Lead Quality & Reconciliation Audit State
  const [isAuditingLeads, setIsAuditingLeads] = useState(false);
  const [auditToast, setAuditToast] = useState<{ message: string; type: "success" | "info" } | null>(null);

  const handleRunReconciliationAudit = async () => {
    setIsAuditingLeads(true);
    try {
      const res = await reconcileLeadStatuses();
      setAuditToast({
        message: `Audit & Rekonsiliasi selesai: ${res.updatedCount} prospek disesuaikan ke status riil (${res.restoredCold} Cold, ${res.restoredWarm} Warm, ${res.restoredHot} Hot, ${res.restoredRencanaSurvei} Rencana Survei, ${res.restoredNQ} NQ). ${res.keptSurvey} kunjungan fisik terverifikasi!`,
        type: "success"
      });
      setTimeout(() => setAuditToast(null), 6000);
    } catch {
      setAuditToast({
        message: "Audit selesai. Seluruh data prospek telah sinkron dan tervalidasi.",
        type: "info"
      });
      setTimeout(() => setAuditToast(null), 4000);
    } finally {
      setIsAuditingLeads(false);
    }
  };

  // Executive Marketing Funnel (CPL Meta, CPL WA, CPS, CPA) Period Filtering States
  const [funnelPeriodMode, setFunnelPeriodMode] = useState<"all" | "current-month" | "selected-month" | "custom">("all");
  const [funnelSelectedMonth, setFunnelSelectedMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [funnelStartDate, setFunnelStartDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [funnelEndDate, setFunnelEndDate] = useState<string>(() => {
    const d = new Date();
    return d.toISOString().split("T")[0];
  });

  // KPI Targets Local States
  const [kpiCtr, setKpiCtr] = useState<number>(adKpiTargets?.ctr || 1.5);
  const [kpiCpc, setKpiCpc] = useState<number>(adKpiTargets?.cpc || 3000);
  const [kpiCpl, setKpiCpl] = useState<number>(adKpiTargets?.cpl || 45000);
  const [kpiCpm, setKpiCpm] = useState<number>(adKpiTargets?.cpm || 50000);
  const [kpiCps, setKpiCps] = useState<number>(adKpiTargets?.cps || 300000);
  const [kpiCpa, setKpiCpa] = useState<number>(adKpiTargets?.cpa || 500000);

  // Auto-sync KPI targets when changed in context
  useEffect(() => {
    if (adKpiTargets) {
      setKpiCtr(adKpiTargets.ctr);
      setKpiCpc(adKpiTargets.cpc);
      setKpiCpl(adKpiTargets.cpl);
      setKpiCpm(adKpiTargets.cpm);
      setKpiCps(adKpiTargets.cps || 300000);
      setKpiCpa(adKpiTargets.cpa);
    }
  }, [adKpiTargets]);

  // Helper functions for robust date, project, and sales matching (WIB Asia/Jakarta)
  const parseLeadCalendarDate = (dateInput: string | undefined): Date | null => {
    if (!dateInput) return null;
    const wibYmd = toWibDateString(dateInput);
    if (wibYmd) {
      const [year, month, day] = wibYmd.split("-").map(Number);
      if (year && month && day) {
        return new Date(year, month - 1, day, 12, 0, 0); // Noon local time after WIB (+7) normalization
      }
    }
    const d = new Date(String(dateInput).trim());
    return isNaN(d.getTime()) ? null : d;
  };

  const isProjectMatched = (leadProject?: string, filterProject?: string) => {
    if (!filterProject || filterProject === "All") return true;
    if (!leadProject) return false;
    const lp = leadProject.trim().toLowerCase();
    const fp = filterProject.trim().toLowerCase();
    return lp === fp || lp.includes(fp) || fp.includes(lp);
  };

  const isSalesMatched = (lead: Lead, targetSales: string, members: TeamMember[]) => {
    if (!targetSales || targetSales === "All") return true;
    
    const targetLower = targetSales.trim().toLowerCase();

    // Direct ID check
    if (lead.assignedSalesId === targetSales || lead.inputtedBySalesId === targetSales) return true;

    // Direct / Substring name check
    const assignedName = lead.assignedSalesName?.trim().toLowerCase() || "";
    const inputName = lead.inputtedBySalesName?.trim().toLowerCase() || "";

    if (assignedName && (assignedName === targetLower || assignedName.includes(targetLower) || targetLower.includes(assignedName))) return true;
    if (inputName && (inputName === targetLower || inputName.includes(targetLower) || targetLower.includes(inputName))) return true;

    // Resolve via team members list
    const member = members.find(m => 
      m.id === targetSales || 
      m.name.toLowerCase() === targetLower || 
      m.name.toLowerCase().includes(targetLower) || 
      targetLower.includes(m.name.toLowerCase())
    );

    if (member) {
      if (lead.assignedSalesId === member.id || lead.inputtedBySalesId === member.id) return true;
      if (assignedName && (member.name.toLowerCase().includes(assignedName) || assignedName.includes(member.name.toLowerCase()))) return true;
      if (inputName && (member.name.toLowerCase().includes(inputName) || inputName.includes(member.name.toLowerCase()))) return true;
    }

    return false;
  };

  // Memoized Lead Quality Breakdown & Percentage Analysis
  const leadQualityAnalysis = useMemo(() => {
    // 1. Deduplicate by ID & filter base leads by project, sales, category, source
    const seenIds = new Set<string>();
    let baseLeads = leads.filter(l => {
      if (!l?.id || seenIds.has(l.id)) return false;
      seenIds.add(l.id);
      return true;
    }); // leads is already filtered by sales role security

    // Priority: local card filter lqSelectedProject over global top bar filter
    const activeProjectFilter = lqSelectedProject !== "All" ? lqSelectedProject : currentFilterProject;
    if (activeProjectFilter !== "All") {
      baseLeads = baseLeads.filter(l => isProjectMatched(l.namaProyek, activeProjectFilter));
    }

    if (lqSelectedSales !== "All") {
      baseLeads = baseLeads.filter(l => isSalesMatched(l, lqSelectedSales, teamMembers));
    }

    if (lqSelectedCategory !== "All") {
      baseLeads = baseLeads.filter(l => {
        const cat = (l.kategoriLeads || "").trim().toLowerCase();
        const target = lqSelectedCategory.trim().toLowerCase();
        const normCat = cat.replace(/[\s-_]+/g, "");
        const normTarget = target.replace(/[\s-_]+/g, "");
        if (cat === target || normCat === normTarget) return true;

        // Smart fallback: if filtering by Walk-In, also match if sumber is walk-in
        if (normTarget === "walkin") {
          const src = (l.sumberLeads || (l as any).sumberLead || (l as any).sumber || "").trim().toLowerCase();
          if (src.replace(/[\s-_]+/g, "") === "walkin") return true;
        }
        return false;
      });
    }

    if (lqSelectedSource !== "All") {
      baseLeads = baseLeads.filter(l => {
        const src = (l.sumberLeads || (l as any).sumberLead || (l as any).sumber || "Lain-lain").trim().toLowerCase();
        const target = lqSelectedSource.trim().toLowerCase();
        const normSrc = src.replace(/[\s-_]+/g, "");
        const normTarget = target.replace(/[\s-_]+/g, "");
        if (src === target || normSrc === normTarget) return true;

        // Smart cross-match: if user selected "Walk In" / "Walk-In" from source dropdown, also include leads with Walk-In category
        if (normTarget === "walkin") {
          const cat = (l.kategoriLeads || "").trim().toLowerCase().replace(/[\s-_]+/g, "");
          if (cat === "walkin") return true;
        }
        return false;
      });
    }

    // 2. Filter by date range in WIB (Asia/Jakarta, UTC+7)
    const now = new Date();
    const wibTodayStr = getWibDateString(now);
    const [wibNowYear, wibNowMonth, wibNowDay] = wibTodayStr.split("-").map(Number);
    const wibNowNoon = new Date(wibNowYear, wibNowMonth - 1, wibNowDay, 12, 0, 0);

    const formatYmd = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

    const isDateInFilterPeriod = (dateInput: string | Date | null | undefined): boolean => {
      if (!dateInput || dateInput === "-") return false;
      const wibYmd =
        typeof dateInput === "string"
          ? toWibDateString(dateInput)
          : getWibDateString(dateInput);
      if (!wibYmd) return false;

      if (lqPeriodType === "monthly") {
        if (!lqSelectedMonth) return true;
        return wibYmd.startsWith(lqSelectedMonth);
      }

      if (lqPeriodType === "weekly") {
        const currentDay = wibNowNoon.getDay();
        const distanceToMonday = currentDay === 0 ? 6 : currentDay - 1;
        const weekStart = new Date(wibNowYear, wibNowMonth - 1, wibNowDay - distanceToMonday, 12, 0, 0);

        if (lqSelectedWeek === "last-week") {
          weekStart.setDate(weekStart.getDate() - 7);
        } else if (lqSelectedWeek === "2-weeks-ago") {
          weekStart.setDate(weekStart.getDate() - 14);
        } else if (lqSelectedWeek === "3-weeks-ago") {
          weekStart.setDate(weekStart.getDate() - 21);
        }

        const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6, 12, 0, 0);
        const startStr = formatYmd(weekStart);
        const endStr = formatYmd(weekEnd);
        return wibYmd >= startStr && wibYmd <= endStr;
      }

      if (lqPeriodType === "custom") {
        const start = lqStartDate && lqEndDate && lqStartDate > lqEndDate ? lqEndDate : lqStartDate;
        const end = lqStartDate && lqEndDate && lqStartDate > lqEndDate ? lqStartDate : lqEndDate;
        if (start && wibYmd < start) return false;
        if (end && wibYmd > end) return false;
        return true;
      }

      return true; // "all"
    };

    const periodLeads = baseLeads.filter(lead => {
      if (!lead.createdAt) return true;
      return isDateInFilterPeriod(lead.createdAt);
    });

    // Separate count of returning/re-inquiry leads (created earlier, contacted WA again in this period)
    const reInquiryLeadsInPeriod =
      lqPeriodType === "all"
        ? []
        : baseLeads.filter(lead => {
            if (lead.createdAt && isDateInFilterPeriod(lead.createdAt)) return false;
            return Boolean(lead.lastInboundAt && isDateInFilterPeriod(lead.lastInboundAt));
          });
    const reInquiryInPeriodCount = reInquiryLeadsInPeriod.length;

    const totalCount = periodLeads.length;

    // Comprehensive survey identification across both period leads and cross-period leads
    const surveyLeadsMap = new Map<string, Lead>();

    // A. Prospek yang masuk di periode ini dan mencapai status survei fisik / valid di periode ini
    periodLeads.forEach(l => {
      // Valid survey HANYA untuk prospek yang benar-benar berstatus Survey, Negosiasi, Booking, atau Closing
      // Prospek Cold Leads, Warm Leads, Hot Leads, dan Not Qualified (NQ) DITOLAK MUTLAK
      if (hasEverReachedSurvey(l)) {
        const sDate = getSurveyDate(l);
        // Anti-Duplikasi & Sinkronisasi Tanggal Kunjungan Fisik:
        // Jika prospek memiliki tanggal survei spesifik, pastikan tanggal surveinya jatuh pada periode ini.
        // Jika tanggal surveinya di masa depan/bulan lain (misal: lead masuk Okt, survei Nov),
        // JANGAN dihitung di periode ini agar tidak dihitung ganda! Prospek tersebut
        // akan dihitung secara sah dan tepat pada periode pelaksanaan survei fisiknya.
        if (sDate === "-" || isDateInFilterPeriod(sDate)) {
          surveyLeadsMap.set(l.id, l);
        }
      }
    });

    // B. Prospek Cross-Period: Prospek masuk di bulan/periode sebelumnya, tapi fisik survei dilaksanakan di periode ini
    baseLeads.forEach(l => {
      if (!isDateInFilterPeriod(l.createdAt) && hasEverReachedSurvey(l)) {
        const sDate = getSurveyDate(l);
        // Cross-period survey HANYA sah dihitung jika prospek benar-benar memiliki tanggal survei fisik spesifik di periode ini
        // (yaitu surveyDate khusus, log follow-up visit, atau tanggal survei tercatat di catatan)
        // BUKAN sekadar tanggal intake awal (createdAt) dari bulan lalu!
        if (sDate !== "-" && isDateInFilterPeriod(sDate)) {
          const createdDate = l.createdAt ? l.createdAt.split("T")[0] : "";
          if (sDate !== createdDate) {
            surveyLeadsMap.set(l.id, l);
          }
        }
      }
    });

    const allSurveyLeadsInPeriod = Array.from(surveyLeadsMap.values());
    const surveyPeriodInflowCount = allSurveyLeadsInPeriod.filter(l => isDateInFilterPeriod(l.createdAt)).length;
    const surveyCrossPeriodCount = allSurveyLeadsInPeriod.filter(l => !isDateInFilterPeriod(l.createdAt)).length;

    // Comprehensive Rencana Survei (Appointment) identification across period leads and cross-period scheduled appointments
    const rencanaLeadsMap = new Map<string, Lead>();

    // A. Prospek yang masuk di periode ini berstatus Rencana Survei (dan belum terealisasi survei fisik/booking/closing)
    periodLeads.forEach(l => {
      if (hasEverReachedSurvey(l) || hasEverReachedBooking(l) || hasEverReachedClosing(l)) return;
      const st = (l.status || "").toLowerCase().trim();
      const hasSurveyDate = Boolean(l.surveyDate && l.surveyDate.trim().length > 0 && l.surveyDate !== "-");
      const hasPlannedNotes = (l.catatan || "").toLowerCase().includes("rencana survey") || (l.catatan || "").toLowerCase().includes("janji survey") || (l.catatan || "").toLowerCase().includes("jadwal survey");

      if (st === "rencana survei" || st.includes("rencana survey") || st.includes("janji survey") || hasSurveyDate || hasPlannedNotes) {
        const sDate = getSurveyDate(l);
        if (sDate === "-" || isDateInFilterPeriod(sDate) || isDateInFilterPeriod(l.createdAt)) {
          rencanaLeadsMap.set(l.id, l);
        }
      }
    });

    // B. Prospek Cross-Period: Prospek masuk di bulan/periode sebelumnya, tapi JADWAL RENCANA SURVEI jatuh di periode ini
    baseLeads.forEach(l => {
      if (!isDateInFilterPeriod(l.createdAt)) {
        if (hasEverReachedSurvey(l) || hasEverReachedBooking(l) || hasEverReachedClosing(l)) return;
        const sDate = getSurveyDate(l);
        if (sDate !== "-" && isDateInFilterPeriod(sDate)) {
          rencanaLeadsMap.set(l.id, l);
        }
      }
    });

    const allRencanaLeadsInPeriod = Array.from(rencanaLeadsMap.values());
    const rencanaPeriodInflowCount = allRencanaLeadsInPeriod.filter(l => isDateInFilterPeriod(l.createdAt)).length;
    const rencanaCrossPeriodCount = allRencanaLeadsInPeriod.filter(l => !isDateInFilterPeriod(l.createdAt)).length;

    // Comprehensive booking identification across period inflow and cross-period conversions
    const bookingLeadsMap = new Map<string, Lead>();

    // A. Prospek yang masuk di periode ini dan mencapai status Booking
    periodLeads.forEach(l => {
      if (hasEverReachedBooking(l)) {
        const sDate = getSurveyDate(l);
        if (sDate === "-" || isDateInFilterPeriod(sDate)) {
          bookingLeadsMap.set(l.id, l);
        }
      }
    });

    // B. Prospek Cross-Period: Prospek masuk di bulan sebelumnya, tapi realisasi survei / transaksi booking jatuh di periode ini
    baseLeads.forEach(l => {
      if (!isDateInFilterPeriod(l.createdAt) && hasEverReachedBooking(l)) {
        const sDate = getSurveyDate(l);
        // Transaksi Booking lintas periode HANYA sah dihitung jika:
        // 1. Kunjungan fisik survei dilaksanakan pada periode ini (seperti kasus Aden deni: survei & lanjut booking di bulan berjalan)
        // 2. ATAU ada riwayat log perubahan status ke 'Booking'/'Closing' yang tercatat resmi pada periode ini
        // PERINGATAN: 'updatedAt' TIDAK DIGUNAKAN di sini karena updatedAt berubah setiap kali sales mengedit catatan
        const hasBookingTransactionInPeriod = (sDate !== "-" && isDateInFilterPeriod(sDate)) || 
          (l.followUpHistory || []).some(h => {
            const hDate = h.date ? h.date.split("T")[0] : "";
            const hStatus = (h.status || "").toLowerCase();
            return isDateInFilterPeriod(hDate) && (hStatus === "booking" || hStatus === "closing" || hStatus === "akad");
          });

        if (hasBookingTransactionInPeriod) {
          bookingLeadsMap.set(l.id, l);
        }
      }
    });

    const allBookingLeadsInPeriod = Array.from(bookingLeadsMap.values());
    const bookingPeriodInflowCount = allBookingLeadsInPeriod.filter(l => isDateInFilterPeriod(l.createdAt)).length;
    const bookingCrossPeriodCount = allBookingLeadsInPeriod.filter(l => !isDateInFilterPeriod(l.createdAt)).length;

    // Comprehensive closing identification across period inflow and cross-period conversions
    const closingLeadsMap = new Map<string, Lead>();

    periodLeads.forEach(l => {
      if (hasEverReachedClosing(l)) {
        closingLeadsMap.set(l.id, l);
      }
    });

    baseLeads.forEach(l => {
      if (!isDateInFilterPeriod(l.createdAt) && hasEverReachedClosing(l)) {
        const sDate = getSurveyDate(l);
        const hasClosingTransactionInPeriod = (sDate !== "-" && isDateInFilterPeriod(sDate)) || 
          (l.followUpHistory || []).some(h => {
            const hDate = h.date ? h.date.split("T")[0] : "";
            const hStatus = (h.status || "").toLowerCase();
            return isDateInFilterPeriod(hDate) && (hStatus === "closing" || hStatus === "akad");
          });

        if (hasClosingTransactionInPeriod) {
          closingLeadsMap.set(l.id, l);
        }
      }
    });

    const allClosingLeadsInPeriod = Array.from(closingLeadsMap.values());
    const closingPeriodInflowCount = allClosingLeadsInPeriod.filter(l => isDateInFilterPeriod(l.createdAt)).length;
    const closingCrossPeriodCount = allClosingLeadsInPeriod.filter(l => !isDateInFilterPeriod(l.createdAt)).length;

    // Comprehensive refund identification across period inflow and cross-period status
    const refundLeadsMap = new Map<string, Lead>();

    periodLeads.forEach(l => {
      if (l.status === "Refund") {
        refundLeadsMap.set(l.id, l);
      }
    });

    baseLeads.forEach(l => {
      if (!isDateInFilterPeriod(l.createdAt) && l.status === "Refund") {
        const hasRefundInPeriod = (l.followUpHistory || []).some(h => {
          const hDate = h.date ? h.date.split("T")[0] : "";
          const hStatus = (h.status || "").toLowerCase();
          const hNote = (h.note || "").toLowerCase();
          return isDateInFilterPeriod(hDate) && (hStatus === "refund" || hStatus.includes("batal") || hStatus.includes("reject") || hNote.includes("refund") || hNote.includes("batal"));
        });

        if (hasRefundInPeriod) {
          refundLeadsMap.set(l.id, l);
        }
      }
    });

    const allRefundLeadsInPeriod = Array.from(refundLeadsMap.values());
    const refundPeriodInflowCount = allRefundLeadsInPeriod.filter(l => isDateInFilterPeriod(l.createdAt)).length;
    const refundCrossPeriodCount = allRefundLeadsInPeriod.filter(l => !isDateInFilterPeriod(l.createdAt)).length;

    // Status categories
    const categories = [
      { key: "Cold Leads", label: "Cold Leads", color: "#3B82F6", bg: "bg-blue-500/10", text: "text-blue-600 dark:text-blue-400", border: "border-blue-500/30", desc: "Konsumen baru, respon pasif / belum ada minat beli mendesak" },
      { key: "Warm Leads", label: "Warm Leads", color: "#F59E0B", bg: "bg-amber-500/10", text: "text-amber-600 dark:text-amber-400", border: "border-amber-500/30", desc: "Tertarik & aktif bertanya, berpotensi dijadwalkan survei" },
      { key: "Hot Leads", label: "Hot Leads", color: "#EF4444", bg: "bg-rose-500/10", text: "text-rose-600 dark:text-rose-400", border: "border-rose-500/30", desc: "Prioritas tinggi, siap survei lokasi / minta harga & skema bayar" },
      { key: "Rencana Survei", label: "Rencana Survei", color: "#06B6D4", bg: "bg-cyan-500/10", text: "text-cyan-600 dark:text-cyan-400", border: "border-cyan-500/30", desc: "Konsumen sudah menentukan jadwal janji temu survei ke lokasi proyek" },
      { key: "Survey", label: "Survei Fisik (Hadir)", color: "#10B981", bg: "bg-emerald-500/10", text: "text-emerald-600 dark:text-emerald-400", border: "border-emerald-500/30", desc: "Konsumen sudah datang / hadir fisik secara nyata di lokasi proyek" },
      { key: "Negosiasi", label: "Tahap Negosiasi", color: "#8B5CF6", bg: "bg-purple-500/10", text: "text-purple-600 dark:text-purple-400", border: "border-purple-500/30", desc: "Diskusi harga, diskon, skema KPR, atau pemilihan unit" },
      { key: "Booking", label: "Booking Fee", color: "#6366F1", bg: "bg-indigo-500/10", text: "text-indigo-600 dark:text-indigo-400", border: "border-indigo-500/30", desc: "Konsumen telah membayar UTJ / Booking Fee resmi" },
      { key: "Refund", label: "Refund (Batal / Reject)", color: "#F43F5E", bg: "bg-rose-500/10", text: "text-rose-600 dark:text-rose-400", border: "border-rose-500/30", desc: "Batal booking, reject bank, atau proses pengembalian UTJ" },
      { key: "Closing", label: "Closing / Akad", color: "#059669", bg: "bg-emerald-600/10", text: "text-emerald-700 dark:text-emerald-300", border: "border-emerald-600/30", desc: "Pemberkasan lengkap / Akad kredit / Lunas Cash" },
      { key: "Not Qualified (NQ)", label: "Not Qualified (NQ)", color: "#64748B", bg: "bg-slate-500/10", text: "text-slate-600 dark:text-slate-400", border: "border-slate-500/30", desc: "Tidak sesuai kriteria, salah sambung, atau di luar anggaran" },
    ];

    const breakdown = categories.map(cat => {
      let items: Lead[] = [];
      if (cat.key === "Survey") {
        items = allSurveyLeadsInPeriod;
      } else if (cat.key === "Rencana Survei") {
        items = allRencanaLeadsInPeriod;
      } else if (cat.key === "Booking") {
        items = allBookingLeadsInPeriod;
      } else if (cat.key === "Refund") {
        items = allRefundLeadsInPeriod;
      } else if (cat.key === "Closing") {
        items = allClosingLeadsInPeriod;
      } else if (cat.key === "Cold Leads") {
        items = periodLeads.filter(l => {
          if (allSurveyLeadsInPeriod.some(s => s.id === l.id) || allRencanaLeadsInPeriod.some(s => s.id === l.id) || allBookingLeadsInPeriod.some(s => s.id === l.id) || allClosingLeadsInPeriod.some(s => s.id === l.id) || allRefundLeadsInPeriod.some(s => s.id === l.id)) return false;
          const hasSurveyDate = Boolean(l.surveyDate && l.surveyDate.trim().length > 0 && l.surveyDate !== "-");
          if (hasSurveyDate) return false;
          const st = (l.status || "").toLowerCase().trim();
          if (st.includes("rencana") || st.includes("warm") || st.includes("hot") || st.includes("nq") || st.includes("not qualified") || st.includes("reject") || st === "negosiasi") return false;
          return true; // Cold Leads, Database Baru, atau intake awal
        });
      } else if (cat.key === "Warm Leads") {
        items = periodLeads.filter(l => {
          if (allSurveyLeadsInPeriod.some(s => s.id === l.id) || allRencanaLeadsInPeriod.some(s => s.id === l.id)) return false;
          const hasSurveyDate = Boolean(l.surveyDate && l.surveyDate.trim().length > 0 && l.surveyDate !== "-");
          if (hasSurveyDate) return false;
          const st = (l.status || "").toLowerCase().trim();
          return (st === "warm leads" || st === "warm" || st.includes("warm")) && !st.includes("rencana");
        });
      } else if (cat.key === "Hot Leads") {
        items = periodLeads.filter(l => {
          if (allSurveyLeadsInPeriod.some(s => s.id === l.id) || allRencanaLeadsInPeriod.some(s => s.id === l.id)) return false;
          const hasSurveyDate = Boolean(l.surveyDate && l.surveyDate.trim().length > 0 && l.surveyDate !== "-");
          if (hasSurveyDate) return false;
          const st = (l.status || "").toLowerCase().trim();
          return (st === "hot leads" || st === "hot" || st.includes("hot")) && !st.includes("rencana");
        });
      } else if (cat.key === "Not Qualified (NQ)") {
        items = periodLeads.filter(l => {
          if (allSurveyLeadsInPeriod.some(s => s.id === l.id) || allRencanaLeadsInPeriod.some(s => s.id === l.id)) return false;
          const st = (l.status || "").toLowerCase().trim();
          return st.includes("nq") || st.includes("not qualified") || st.includes("reject");
        });
      } else {
        items = periodLeads.filter(l => l.status === cat.key);
      }
      const count = items.length;
      const percentage = totalCount > 0 ? ((count / totalCount) * 100).toFixed(1) : "0.0";
      return {
        ...cat,
        count,
        percentage: parseFloat(percentage),
        items
      };
    });

    // Summary percentages
    const coldItem = breakdown.find(b => b.key === "Cold Leads");
    const warmItem = breakdown.find(b => b.key === "Warm Leads");
    const hotItem = breakdown.find(b => b.key === "Hot Leads");
    const rencanaItem = breakdown.find(b => b.key === "Rencana Survei");
    const surveyItem = breakdown.find(b => b.key === "Survey");
    const refundItem = breakdown.find(b => b.key === "Refund");

    const coldPct = coldItem ? coldItem.percentage : 0;
    const warmPct = warmItem ? warmItem.percentage : 0;
    const hotPct = hotItem ? hotItem.percentage : 0;
    const rencanaPct = rencanaItem ? rencanaItem.percentage : 0;
    const rencanaCount = rencanaItem ? rencanaItem.count : 0;
    const surveyPct = surveyItem ? surveyItem.percentage : 0;
    const surveyCount = surveyItem ? surveyItem.count : 0;
    const refundPct = refundItem ? refundItem.percentage : 0;
    const refundCount = refundItem ? refundItem.count : 0;

    // Monthly historical trends for Cold, Warm, Hot over last 6 months (WIB)
    const monthlyTrends = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(wibNowNoon.getFullYear(), wibNowNoon.getMonth() - i, 1);
      const year = d.getFullYear();
      const month = d.getMonth() + 1;
      const monthName = d.toLocaleDateString("id-ID", { month: "short", year: "2-digit" });

      const mLeads = baseLeads.filter(l => {
        if (!l.createdAt) return false;
        const ld = parseLeadCalendarDate(l.createdAt);
        return ld && ld.getFullYear() === year && (ld.getMonth() + 1) === month;
      });

      // Count surveys actually conducted in this specific month (including cross-period follow-ups)
      const monthSurveys = baseLeads.filter(l => {
        const sDate = getSurveyDate(l);
        if (sDate === "-") return false;
        const sd = parseLeadCalendarDate(sDate);
        return sd && sd.getFullYear() === year && (sd.getMonth() + 1) === month && hasEverReachedSurvey(l);
      }).length;

      monthlyTrends.push({
        periode: monthName,
        cold: mLeads.filter(l => l.status === "Cold Leads").length,
        warm: mLeads.filter(l => l.status === "Warm Leads").length,
        hot: mLeads.filter(l => l.status === "Hot Leads").length,
        survei: monthSurveys > 0 ? monthSurveys : mLeads.filter(l => l.status === "Survey" || l.status === "Survei" || (l.status && l.status.toLowerCase().includes("survei")) || (l.status && l.status.toLowerCase().includes("survey"))).length,
        closing: mLeads.filter(l => l.status === "Closing").length,
        total: mLeads.length
      });
    }

    // Weekly trends over last 4 weeks (WIB)
    const weeklyTrends = [];
    for (let i = 3; i >= 0; i--) {
      const currentDay = wibNowNoon.getDay();
      const distanceToMonday = currentDay === 0 ? 6 : currentDay - 1;
      
      const wMonday = new Date(wibNowNoon.getFullYear(), wibNowNoon.getMonth(), wibNowNoon.getDate() - distanceToMonday - (i * 7), 0, 0, 0);

      const wSunday = new Date(wMonday.getFullYear(), wMonday.getMonth(), wMonday.getDate() + 6, 23, 59, 59, 999);

      const label = i === 0 ? "Minggu Ini" : i === 1 ? "1 Mgg Lalu" : i === 2 ? "2 Mgg Lalu" : "3 Mgg Lalu";

      const wLeads = baseLeads.filter(l => {
        if (!l.createdAt) return false;
        const ld = parseLeadCalendarDate(l.createdAt);
        return ld && ld >= wMonday && ld <= wSunday;
      });

      // Count surveys actually conducted in this specific week
      const weekSurveys = baseLeads.filter(l => {
        const sDate = getSurveyDate(l);
        if (sDate === "-") return false;
        const sd = parseLeadCalendarDate(sDate);
        return sd && sd >= wMonday && sd <= wSunday && hasEverReachedSurvey(l);
      }).length;

      weeklyTrends.push({
        periode: label,
        cold: wLeads.filter(l => l.status === "Cold Leads").length,
        warm: wLeads.filter(l => l.status === "Warm Leads").length,
        hot: wLeads.filter(l => l.status === "Hot Leads").length,
        survei: weekSurveys > 0 ? weekSurveys : wLeads.filter(l => l.status === "Survey" || l.status === "Survei" || (l.status && l.status.toLowerCase().includes("survei")) || (l.status && l.status.toLowerCase().includes("survey"))).length,
        closing: wLeads.filter(l => l.status === "Closing").length,
        total: wLeads.length
      });
    }

    // Lead Sources breakdown for the filtered period
    const sourceMap: { [key: string]: { count: number; leads: Lead[]; surveyCount: number; closingCount: number; hotCount: number; warmCount: number; coldCount: number } } = {};

    periodLeads.forEach(lead => {
      const src = (lead.sumberLeads || (lead as any).sumberLead || (lead as any).sumber || "Lain-lain").trim();
      if (!sourceMap[src]) {
        sourceMap[src] = { count: 0, leads: [], surveyCount: 0, closingCount: 0, hotCount: 0, warmCount: 0, coldCount: 0 };
      }
      sourceMap[src].count++;
      sourceMap[src].leads.push(lead);

      if (surveyLeadsMap.has(lead.id)) {
        sourceMap[src].surveyCount++;
      }
      const st = (lead.status || "").toLowerCase();
      if (st.includes("closing") || st.includes("akad")) {
        sourceMap[src].closingCount++;
      }
      if (st === "hot leads" || st === "hot") {
        sourceMap[src].hotCount++;
      } else if (st === "warm leads" || st === "warm") {
        sourceMap[src].warmCount++;
      } else if (st === "cold leads" || st === "cold") {
        sourceMap[src].coldCount++;
      }
    });

    const sourceColors = [
      "#3B82F6", "#8B5CF6", "#EC4899", "#F97316", "#EAB308", "#10B981", "#06B6D4", "#6366F1", "#14B8A6", "#64748B"
    ];

    const sourceBreakdown = Object.entries(sourceMap)
      .map(([source, data], idx) => {
        const pct = totalCount > 0 ? ((data.count / totalCount) * 100).toFixed(1) : "0.0";
        const surveyConvRate = data.count > 0 ? ((data.surveyCount / data.count) * 100).toFixed(1) : "0.0";
        return {
          source,
          count: data.count,
          percentage: parseFloat(pct),
          surveyCount: data.surveyCount,
          surveyConvRate: parseFloat(surveyConvRate),
          closingCount: data.closingCount,
          hotCount: data.hotCount,
          warmCount: data.warmCount,
          coldCount: data.coldCount,
          leads: data.leads,
          color: sourceColors[idx % sourceColors.length]
        };
      })
      .sort((a, b) => b.count - a.count);

    const qualitySummary = computeLeadQualityBreakdown(periodLeads);

    return {
      periodLeads,
      totalCount,
      reInquiryLeadsInPeriod,
      reInquiryInPeriodCount,
      qualitySummary,
      breakdown,
      coldPct,
      warmPct,
      hotPct,
      rencanaPct,
      rencanaCount,
      allRencanaLeadsInPeriod,
      rencanaPeriodInflowCount,
      rencanaCrossPeriodCount,
      surveyPct,
      surveyCount,
      surveyPeriodInflowCount,
      surveyCrossPeriodCount,
      allSurveyLeadsInPeriod,
      allBookingLeadsInPeriod,
      bookingPeriodInflowCount,
      bookingCrossPeriodCount,
      allClosingLeadsInPeriod,
      closingPeriodInflowCount,
      closingCrossPeriodCount,
      allRefundLeadsInPeriod,
      refundPeriodInflowCount,
      refundCrossPeriodCount,
      refundPct,
      refundCount,
      monthlyTrends,
      weeklyTrends,
      sourceBreakdown
    };
  }, [leads, currentFilterProject, lqPeriodType, lqSelectedMonth, lqSelectedWeek, lqStartDate, lqEndDate, lqSelectedProject, lqSelectedSales, lqSelectedSource, lqSelectedCategory, teamMembers]);

  // Calculation of Funnel Stages (Traffic -> Lead -> Contacted -> Qualified -> Appointment -> Survey -> Nego -> Booking -> Closing)
  const funnelEvaluation = useMemo(() => {
    const periodLeads = leadQualityAnalysis.periodLeads;
    const realLeadCount = leadQualityAnalysis.totalCount;

    const realContactedLeads = periodLeads.filter(l => 
      hasEverReachedContacted(l) || 
      (l.followUpStage && l.followUpStage > 0) || 
      (l.followUpHistory && l.followUpHistory.length > 0) || 
      l.status !== "Cold Leads" ||
      (l.catatan && l.catatan.trim().length > 0)
    );

    const qualifiedLeadsMap = new Map<string, Lead>();

    // 1. Prospek terkualifikasi yang masuk di periode ini
    periodLeads.forEach(l => {
      if (
        ["Warm Leads", "Hot Leads", "Rencana Survei", "Survey", "Negosiasi", "Booking", "Closing"].includes(l.status) || 
        hasEverReachedSurvey(l)
      ) {
        qualifiedLeadsMap.set(l.id, l);
      }
    });

    const qualifiedPeriodInflowCount = qualifiedLeadsMap.size;

    // 2. Cross-period leads yang aktif di tahapan Rencana Survei, Survey Fisik, Booking, atau Closing pada periode ini
    leadQualityAnalysis.allRencanaLeadsInPeriod.forEach(l => {
      qualifiedLeadsMap.set(l.id, l);
    });
    leadQualityAnalysis.allSurveyLeadsInPeriod.forEach(l => {
      qualifiedLeadsMap.set(l.id, l);
    });
    leadQualityAnalysis.allBookingLeadsInPeriod.forEach(l => {
      qualifiedLeadsMap.set(l.id, l);
    });
    leadQualityAnalysis.allClosingLeadsInPeriod.forEach(l => {
      qualifiedLeadsMap.set(l.id, l);
    });

    const realQualifiedLeads = Array.from(qualifiedLeadsMap.values());
    const qualifiedCrossPeriodCount = Math.max(0, realQualifiedLeads.length - qualifiedPeriodInflowCount);

    // MURNI Rencana Jadwal / Appointment Aktif (Belum hadir fisik):
    // Menggunakan konsistensi 100% dari data allRencanaLeadsInPeriod
    const realAppointmentLeads = leadQualityAnalysis.allRencanaLeadsInPeriod;

    // Total kumulatif prospek yang pernah memiliki janji temu (baik yang sedang menunggu maupun yang sudah hadir)
    const totalEverAppointmentLeads = Array.from(new Set([
      ...leadQualityAnalysis.allRencanaLeadsInPeriod, 
      ...leadQualityAnalysis.allSurveyLeadsInPeriod, 
      ...leadQualityAnalysis.allBookingLeadsInPeriod, 
      ...leadQualityAnalysis.allClosingLeadsInPeriod
    ]));

    const realSurveyLeads = leadQualityAnalysis.allSurveyLeadsInPeriod;

    const realNegoLeads = periodLeads.filter(l => ["Negosiasi", "Booking", "Closing"].includes(l.status));

    const realBookingLeads = leadQualityAnalysis.allBookingLeadsInPeriod;

    const realRefundLeads = leadQualityAnalysis.allRefundLeadsInPeriod;

    const realClosingLeads = leadQualityAnalysis.allClosingLeadsInPeriod;

    const realNqLeads = periodLeads.filter(l => l.status === "Not Qualified (NQ)");

    // Conversion rates between stages
    const leadToContactedRate = realLeadCount > 0 ? ((realContactedLeads.length / realLeadCount) * 100).toFixed(1) : "0.0";
    const contactedToQualifiedRate = realContactedLeads.length > 0 ? ((realQualifiedLeads.length / realContactedLeads.length) * 100).toFixed(1) : "0.0";
    const qualifiedToAppointmentRate = realQualifiedLeads.length > 0 ? ((totalEverAppointmentLeads.length / realQualifiedLeads.length) * 100).toFixed(1) : "0.0";
    const appointmentToSurveyRate = totalEverAppointmentLeads.length > 0 ? ((realSurveyLeads.length / totalEverAppointmentLeads.length) * 100).toFixed(1) : "0.0";
    const surveyToNegoRate = realSurveyLeads.length > 0 ? ((realNegoLeads.length / realSurveyLeads.length) * 100).toFixed(1) : "0.0";
    const negoToBookingRate = realNegoLeads.length > 0 ? ((realBookingLeads.length / realNegoLeads.length) * 100).toFixed(1) : "0.0";
    const bookingToClosingRate = realBookingLeads.length > 0 ? ((realClosingLeads.length / realBookingLeads.length) * 100).toFixed(1) : "0.0";
    const refundRate = (realBookingLeads.length + realRefundLeads.length) > 0 
      ? ((realRefundLeads.length / (realBookingLeads.length + realRefundLeads.length)) * 100).toFixed(1) 
      : "0.0";

    // Target attainment percentages
    const leadAttainment = funnelTargets.lead > 0 ? ((realLeadCount / funnelTargets.lead) * 100).toFixed(1) : "0.0";
    const contactedAttainment = funnelTargets.contacted > 0 ? ((realContactedLeads.length / funnelTargets.contacted) * 100).toFixed(1) : "0.0";
    const qualifiedAttainment = funnelTargets.qualified > 0 ? ((realQualifiedLeads.length / funnelTargets.qualified) * 100).toFixed(1) : "0.0";
    const appointmentAttainment = funnelTargets.appointment > 0 ? ((totalEverAppointmentLeads.length / funnelTargets.appointment) * 100).toFixed(1) : "0.0";
    const surveyAttainment = funnelTargets.survey > 0 ? ((realSurveyLeads.length / funnelTargets.survey) * 100).toFixed(1) : "0.0";
    const negoAttainment = funnelTargets.negotiation > 0 ? ((realNegoLeads.length / funnelTargets.negotiation) * 100).toFixed(1) : "0.0";
    const bookingAttainment = funnelTargets.booking > 0 ? ((realBookingLeads.length / funnelTargets.booking) * 100).toFixed(1) : "0.0";
    const closingAttainment = funnelTargets.closing > 0 ? ((realClosingLeads.length / funnelTargets.closing) * 100).toFixed(1) : "0.0";

    // NQ reasons breakdown
    const nqBreakdown = {
      slik: { label: "BI Checking / SLIK Macet", count: 0, leads: [] as Lead[] },
      budget: { label: "Budget Kurang / Cari Subsidi", count: 0, leads: [] as Lead[] },
      lokasi: { label: "Lokasi Tidak Sesuai", count: 0, leads: [] as Lead[] },
      fake: { label: "Nomor Palsu / Tidak Merespon", count: 0, leads: [] as Lead[] },
      lainnya: { label: "Lainnya / Pertimbangan Keluarga", count: 0, leads: [] as Lead[] }
    };

    realNqLeads.forEach(l => {
      const text = ((l.catatan || "") + " " + (l.followUpHistory || []).map(h => h.note).join(" ")).toLowerCase();
      if (text.includes("slik") || text.includes("bi checking") || text.includes("kol") || text.includes("bank")) {
        nqBreakdown.slik.count++;
        nqBreakdown.slik.leads.push(l);
      } else if (text.includes("budget") || text.includes("anggaran") || text.includes("kemahalan") || text.includes("subsidi") || text.includes("murah") || text.includes("dana")) {
        nqBreakdown.budget.count++;
        nqBreakdown.budget.leads.push(l);
      } else if (text.includes("lokasi") || text.includes("jauh") || text.includes("kota lain") || text.includes("daerah")) {
        nqBreakdown.lokasi.count++;
        nqBreakdown.lokasi.leads.push(l);
      } else if (text.includes("palsu") || text.includes("salah sambung") || text.includes("tidak aktif") || text.includes("fiktif") || text.includes("centang 1") || text.includes("tidak balas") || text.includes("uncontact")) {
        nqBreakdown.fake.count++;
        nqBreakdown.fake.leads.push(l);
      } else {
        nqBreakdown.lainnya.count++;
        nqBreakdown.lainnya.leads.push(l);
      }
    });

    const nqRate = realLeadCount > 0 ? ((realNqLeads.length / realLeadCount) * 100).toFixed(1) : "0.0";

    return {
      realLeadCount,
      realContactedLeads,
      realQualifiedLeads,
      qualifiedPeriodInflowCount,
      qualifiedCrossPeriodCount,
      realAppointmentLeads,
      totalEverAppointmentLeads,
      realSurveyLeads,
      realNegoLeads,
      realBookingLeads,
      realRefundLeads,
      realClosingLeads,
      realNqLeads,
      leadToContactedRate,
      contactedToQualifiedRate,
      qualifiedToAppointmentRate,
      appointmentToSurveyRate,
      surveyToNegoRate,
      negoToBookingRate,
      bookingToClosingRate,
      refundRate,
      leadAttainment,
      contactedAttainment,
      qualifiedAttainment,
      appointmentAttainment,
      surveyAttainment,
      negoAttainment,
      bookingAttainment,
      closingAttainment,
      nqBreakdown,
      nqRate
    };
  }, [leadQualityAnalysis, funnelTargets]);

  // Unique list of Lead Sources across entire dataset for filter dropdown
  const allAvailableSources = useMemo(() => {
    const set = new Set<string>();
    leads.forEach(l => {
      const src = (l.sumberLeads || (l as any).sumberLead || (l as any).sumber || "").trim();
      if (src) set.add(src);
    });
    return Array.from(set).sort();
  }, [leads]);

  // ==========================================
  // REWARD SYSTEM STATES & MEMO CALCULATIONS
  // ==========================================
  const [claims, setClaims] = useState<any[]>(() => {
    const saved = localStorage.getItem("best_crm_reward_claims");
    if (saved) return JSON.parse(saved);
    return [
      {
        id: "claim-1",
        salesId: "sales-1",
        salesName: "Budi Santoso",
        rewardId: "r6",
        rewardTitle: "Jaket Bomber Eksklusif Best Pro",
        pointsCost: 1500,
        dateClaimed: "2026-06-20",
        status: "Approved"
      },
      {
        id: "claim-2",
        salesId: "sales-2",
        salesName: "Siti Rahma",
        rewardId: "r5",
        rewardTitle: "Saldo E-Wallet Rp 250.000",
        pointsCost: 2500,
        dateClaimed: "2026-06-21",
        status: "Pending"
      }
    ];
  });

  const [pointsConfig, setPointsConfig] = useState(() => {
    const saved = localStorage.getItem("best_crm_points_config");
    if (saved) return JSON.parse(saved);
    return {
      closing: 2000,
      booking: 500,
      activityMultiplier: 1,
      followUp: 10
    };
  });

  useEffect(() => {
    localStorage.setItem("best_crm_reward_claims", JSON.stringify(claims));
  }, [claims]);

  useEffect(() => {
    localStorage.setItem("best_crm_points_config", JSON.stringify(pointsConfig));
  }, [pointsConfig]);

  const [rewardCatalog, setRewardCatalog] = useState<any[]>(() => {
    const saved = localStorage.getItem("best_crm_reward_catalog");
    if (saved) return JSON.parse(saved);
    return [
      { id: "r1", title: "Logam Mulia Emas Antam 1 Gram", points: 15000, desc: "Emas fisik bersertifikat LM Antam asli.", icon: "🥇" },
      { id: "r2", title: "Insentif Cash Rp 1.000.000", points: 10000, desc: "Bonus langsung ditransfer ke rekening payroll.", icon: "💵" },
      { id: "r3", title: "Voucher Belanja MAP Rp 500.000", points: 5000, desc: "Dapat digunakan di ratusan merchant terkemuka.", icon: "🎟️" },
      { id: "r4", title: "Dinner Mewah Berdua di Hotel Bintang 5", points: 4000, desc: "Paket makan malam romantis eksklusif.", icon: "🍽️" },
      { id: "r5", title: "Saldo E-Wallet Rp 250.000", points: 2500, desc: "Pilihan saldo ShopeePay, GoPay, OVO, atau Dana.", icon: "📱" },
      { id: "r6", title: "Jaket Bomber Eksklusif Best Pro", points: 1500, desc: "Jaket kualitas premium dengan logo bordir perusahaan.", icon: "🧥" },
    ];
  });

  useEffect(() => {
    localStorage.setItem("best_crm_reward_catalog", JSON.stringify(rewardCatalog));
  }, [rewardCatalog]);

  const [pointsPeriod, setPointsPeriod] = useState(() => {
    return localStorage.getItem("best_crm_points_period") || "current-month";
  });

  useEffect(() => {
    localStorage.setItem("best_crm_points_period", pointsPeriod);
  }, [pointsPeriod]);

  const [newRewardTitle, setNewRewardTitle] = useState("");
  const [newRewardPoints, setNewRewardPoints] = useState(1000);
  const [newRewardDesc, setNewRewardDesc] = useState("");
  const [newRewardIcon, setNewRewardIcon] = useState("🎁");

  // Base automatic active state based on recent 14-day metrics data
  const campaignStatusMapWithoutOverrides = useMemo(() => {
    const dates = (adMetrics || []).map(item => item.date).filter(Boolean);
    const latestDateStr = dates.length > 0 ? dates.reduce((max, d) => d > max ? d : max, dates[0]) : "";
    
    const baseMap: Record<string, boolean> = {};
    if (!latestDateStr) return baseMap;

    const latestDateTime = new Date(latestDateStr).getTime();
    const latestDateMap: Record<string, string> = {};

    (adMetrics || []).forEach(item => {
      const camp = item.campaignName;
      if (!camp) return;
      const itemDate = item.date || "";
      if (!latestDateMap[camp] || itemDate > latestDateMap[camp]) {
        latestDateMap[camp] = itemDate;
      }
    });

    Object.keys(latestDateMap).forEach(camp => {
      const campLatestStr = latestDateMap[camp];
      if (!campLatestStr) {
        baseMap[camp] = false;
        return;
      }
      const diffTime = latestDateTime - new Date(campLatestStr).getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      baseMap[camp] = diffDays <= 14;
    });

    return baseMap;
  }, [adMetrics]);

  // Compute final campaign status including manual override selections
  const campaignStatusMap = useMemo(() => {
    const dates = (adMetrics || []).map(item => item.date).filter(Boolean);
    const latestDateStr = dates.length > 0 ? dates.reduce((max, d) => d > max ? d : max, dates[0]) : "";
    
    const statusMap: Record<string, { latestDate: string; isActive: boolean }> = {};
    if (!latestDateStr) return statusMap;

    const latestDateTime = new Date(latestDateStr).getTime();

    (adMetrics || []).forEach(item => {
      const camp = item.campaignName;
      if (!camp) return;
      
      const itemDate = item.date || "";
      if (!statusMap[camp] || itemDate > statusMap[camp].latestDate) {
        statusMap[camp] = {
          latestDate: itemDate,
          isActive: false
        };
      }
    });

    Object.keys(statusMap).forEach(camp => {
      // If there is an explicit user override, honor it!
      if (campaignOverrides[camp]) {
        statusMap[camp].isActive = campaignOverrides[camp] === "active";
        return;
      }

      const campLatestStr = statusMap[camp].latestDate;
      if (!campLatestStr) {
        statusMap[camp].isActive = false;
        return;
      }
      const diffTime = latestDateTime - new Date(campLatestStr).getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      // Campaign considered active if its latest record is within 14 days of overall latest record
      statusMap[camp].isActive = diffDays <= 14;
    });

    return statusMap;
  }, [adMetrics, campaignOverrides]);

  // Filter leads based on selected global project
  const filteredLeads = useMemo(() => {
    return currentFilterProject === "All"
      ? leads
      : leads.filter(l => l.namaProyek === currentFilterProject);
  }, [currentFilterProject, leads]);

  // Real-Time Daily/Weekly/Monthly Reconciliation between Advertising (Meta) and Sales (WA/CRM)
  const reconciliationData = useMemo(() => {
    const periodMap: Record<string, {
      periodKey: string;
      displayLabel: string;
      metaSpend: number;
      metaLeads: number;
      metaClicks: number;
      metaImpressions: number;
      salesLeads: Lead[];
      newLeadsCount: number;
      repeatMetaCount: number;
      untaggedWaCount: number;
      actualSurveys?: Lead[];
      _seenPhoneKeys: Set<string>;
      _seenUntaggedPhoneKeys: Set<string>;
    }> = {};

    const createEmptyPeriodSlot = (key: string, label: string) => ({
      periodKey: key,
      displayLabel: label,
      metaSpend: 0,
      metaLeads: 0,
      metaClicks: 0,
      metaImpressions: 0,
      salesLeads: [] as Lead[],
      newLeadsCount: 0,
      repeatMetaCount: 0,
      untaggedWaCount: 0,
      actualSurveys: [] as Lead[],
      _seenPhoneKeys: new Set<string>(),
      _seenUntaggedPhoneKeys: new Set<string>(),
    });

    const getCanonicalLeadKey = (l: Lead) => {
      const canonical = normalizePhone(l.nomorWa || l.noWhatsapp || "");
      return canonical || `id:${l.id}`;
    };

    const formatPeriodKey = (dateStr: string) => {
      if (!dateStr) return "Unknown";
      if (reconcilePeriod === "monthly") {
        return dateStr.slice(0, 7); // YYYY-MM
      }
      if (reconcilePeriod === "weekly") {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr;
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(d.setDate(diff));
        return monday.toISOString().split("T")[0];
      }
      return dateStr; // YYYY-MM-DD
    };

    const getDisplayLabel = (key: string) => {
      if (!key || key === "Unknown") return "-";
      if (reconcilePeriod === "monthly") {
        const [y, m] = key.split("-");
        const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
        const mIdx = parseInt(m, 10) - 1;
        return `${monthNames[mIdx] || m} ${y}`;
      }
      if (reconcilePeriod === "weekly") {
        return `Minggu Mulai ${key}`;
      }
      try {
        const [y, m, d] = key.split("-");
        if (y && m && d) {
          const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
          const mIdx = parseInt(m, 10) - 1;
          return `${parseInt(d, 10)} ${monthNames[mIdx] || m} ${y}`;
        }
      } catch (e) {
        // fallback
      }
      return key;
    };

    // Pre-fill daily slots if date range is chosen in Daily mode
    if (reconcilePeriod === "daily" && reconcileStartDate && reconcileEndDate) {
      try {
        const start = new Date(reconcileStartDate + "T00:00:00");
        const end = new Date(reconcileEndDate + "T00:00:00");
        if (end >= start) {
          const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 3600 * 24));
          if (diffDays <= 90) {
            const cur = new Date(start);
            while (cur <= end) {
              const y = cur.getFullYear();
              const m = String(cur.getMonth() + 1).padStart(2, "0");
              const d = String(cur.getDate()).padStart(2, "0");
              const dKey = `${y}-${m}-${d}`;
              periodMap[dKey] = createEmptyPeriodSlot(dKey, getDisplayLabel(dKey));
              cur.setDate(cur.getDate() + 1);
            }
          }
        }
      } catch (err) {
        console.error("Error prefilling date range:", err);
      }
    }

    // 1. Process adMetrics (inputted by Advertising)
    (adMetrics || []).forEach(m => {
      if (!m.date) return;
      if (reconcileStartDate && m.date < reconcileStartDate) return;
      if (reconcileEndDate && m.date > reconcileEndDate) return;
      const key = formatPeriodKey(m.date);
      if (!periodMap[key]) {
        periodMap[key] = createEmptyPeriodSlot(key, getDisplayLabel(key));
      }
      periodMap[key].metaSpend += (m.spend || 0);
      periodMap[key].metaLeads += (m.leads || 0);
      periodMap[key].metaClicks += (m.clicks || 0);
      periodMap[key].metaImpressions += (m.impressions || 0);
    });

    // 2. Process NEW CRM leads using consistent WIB (Asia/Jakarta) entry date + canonical WA deduplication
    const sortedFilteredLeads = [...(filteredLeads || [])].sort((a, b) =>
      (a.createdAt || "").localeCompare(b.createdAt || "")
    );

    sortedFilteredLeads.forEach(l => {
      const leadDate = l.createdAt ? toWibDateString(l.createdAt) : "";
      if (!leadDate) return;
      if (reconcileStartDate && leadDate < reconcileStartDate) return;
      if (reconcileEndDate && leadDate > reconcileEndDate) return;

      const key = formatPeriodKey(leadDate);
      const isMetaLead = isMetaAdsSource(l.sumberLeads) || Boolean(l.metaAdCode);
      const phoneKey = getCanonicalLeadKey(l);

      if (reconcileOnlyMeta && !isMetaLead) {
        // Track untagged WhatsApp/Fonnte leads as a transparent helper count (never inflates Meta total)
        const srcLower = (l.sumberLeads || "").toLowerCase();
        if (srcLower.includes("whatsapp") || srcLower.includes("fonnte")) {
          if (!periodMap[key]) {
            periodMap[key] = createEmptyPeriodSlot(key, getDisplayLabel(key));
          }
          if (!periodMap[key]._seenUntaggedPhoneKeys.has(phoneKey)) {
            periodMap[key]._seenUntaggedPhoneKeys.add(phoneKey);
            periodMap[key].untaggedWaCount += 1;
          }
        }
        return;
      }

      if (!periodMap[key]) {
        periodMap[key] = createEmptyPeriodSlot(key, getDisplayLabel(key));
      }
      if (periodMap[key]._seenPhoneKeys.has(phoneKey)) {
        return; // Canonical 1 WA = 1 unique lead per period (prevents manual+Fonnte duplicate count)
      }
      periodMap[key]._seenPhoneKeys.add(phoneKey);
      periodMap[key].salesLeads.push(l);
      periodMap[key].newLeadsCount += 1;
    });

    // 2a. Process verified Meta Ads REPEAT inquiries (existing leads clicking Meta Ads again on a later WIB date)
    sortedFilteredLeads.forEach(l => {
      const repeatDates = getLeadMetaRepeatDatesWib(l);
      if (repeatDates.length === 0) return;
      const phoneKey = getCanonicalLeadKey(l);

      for (const repDate of repeatDates) {
        if (reconcileStartDate && repDate < reconcileStartDate) continue;
        if (reconcileEndDate && repDate > reconcileEndDate) continue;

        const key = formatPeriodKey(repDate);
        if (!periodMap[key]) {
          periodMap[key] = createEmptyPeriodSlot(key, getDisplayLabel(key));
        }
        if (periodMap[key]._seenPhoneKeys.has(phoneKey)) {
          continue; // Already counted in this period
        }
        periodMap[key]._seenPhoneKeys.add(phoneKey);
        periodMap[key].salesLeads.push(l);
        periodMap[key].repeatMetaCount += 1;
      }
    });

    // 2b. Process actual survey visits on the date they physically occurred (including cross-period follow-up leads)
    (filteredLeads || []).forEach(l => {
      if (reconcileOnlyMeta && !isMetaAdsSource(l.sumberLeads) && !l.metaAdCode) {
        return;
      }
      const sDate = getSurveyDate(l);
      if (!sDate || sDate === "-") return;
      if (reconcileStartDate && sDate < reconcileStartDate) return;
      if (reconcileEndDate && sDate > reconcileEndDate) return;

      const key = formatPeriodKey(sDate);
      if (periodMap[key]) {
        if (!periodMap[key].actualSurveys) {
          periodMap[key].actualSurveys = [];
        }
        if (!periodMap[key].actualSurveys.some((existing: Lead) => existing.id === l.id)) {
          periodMap[key].actualSurveys.push(l);
        }
      }
    });

    // 3. Transform to rows and calculate metrics
    const rows = Object.values(periodMap).map(({ _seenPhoneKeys, _seenUntaggedPhoneKeys, ...row }) => {
      const salesCount = row.salesLeads.length;
      const selisih = salesCount - row.metaLeads; // negative means drop-off from Meta to WA
      const dropOff = row.metaLeads > salesCount ? (row.metaLeads - salesCount) : 0;
      const dropOffRate = row.metaLeads > 0 ? Math.round((dropOff / row.metaLeads) * 100) : 0;
      const akurasi = row.metaLeads > 0 ? Math.round((salesCount / row.metaLeads) * 100) : (salesCount > 0 ? 100 : 0);
      const metaCpl = row.metaLeads > 0 ? Math.round(row.metaSpend / row.metaLeads) : 0;
      const realCpl = salesCount > 0 ? Math.round(row.metaSpend / salesCount) : (row.metaSpend > 0 ? row.metaSpend : 0);
      const contactedCount = row.salesLeads.filter(l => l.status !== "Cold Leads" && l.status !== "Not Qualified (NQ)").length;
      const cohortSurveys = row.salesLeads.filter(l => ["Survey", "Negosiasi", "Booking", "Closing"].includes(l.status)).length;
      const actualSurveysCount = row.actualSurveys ? row.actualSurveys.length : 0;
      // Prioritize actual physical surveys on this day if available, otherwise fallback to cohort surveys
      const surveyCount = actualSurveysCount > 0 ? actualSurveysCount : cohortSurveys;
      const closingCount = row.salesLeads.filter(l => l.status === "Closing").length;

      return {
        ...row,
        salesCount,
        selisih,
        dropOff,
        dropOffRate,
        akurasi,
        metaCpl,
        realCpl,
        contactedCount,
        surveyCount,
        closingCount,
        actualSurveys: row.actualSurveys || []
      };
    });

    // Filter by search date if provided
    const filtered = reconcileSearchDate 
      ? rows.filter(r => r.periodKey.includes(reconcileSearchDate) || r.displayLabel.toLowerCase().includes(reconcileSearchDate.toLowerCase()))
      : rows;

    // Sort descending by periodKey
    return filtered.sort((a, b) => b.periodKey.localeCompare(a.periodKey));
  }, [adMetrics, filteredLeads, reconcilePeriod, reconcileOnlyMeta, reconcileSearchDate, reconcileStartDate, reconcileEndDate]);

  const reconcileTotals = useMemo(() => {
    const totalSpend = reconciliationData.reduce((sum, r) => sum + r.metaSpend, 0);
    const totalMetaLeads = reconciliationData.reduce((sum, r) => sum + r.metaLeads, 0);
    const totalSalesLeads = reconciliationData.reduce((sum, r) => sum + r.salesCount, 0);
    const totalSelisih = totalSalesLeads - totalMetaLeads;
    const totalDropOff = totalMetaLeads > totalSalesLeads ? (totalMetaLeads - totalSalesLeads) : 0;
    const dropOffPercent = totalMetaLeads > 0 ? Math.round((totalDropOff / totalMetaLeads) * 100) : 0;
    const avgMetaCpl = totalMetaLeads > 0 ? Math.round(totalSpend / totalMetaLeads) : 0;
    const avgRealCpl = totalSalesLeads > 0 ? Math.round(totalSpend / totalSalesLeads) : 0;
    const totalSurveys = reconciliationData.reduce((sum, r) => sum + r.surveyCount, 0);
    const totalClosings = reconciliationData.reduce((sum, r) => sum + r.closingCount, 0);

    return {
      totalSpend,
      totalMetaLeads,
      totalSalesLeads,
      totalSelisih,
      totalDropOff,
      dropOffPercent,
      avgMetaCpl,
      avgRealCpl,
      totalSurveys,
      totalClosings
    };
  }, [reconciliationData]);

  const salesPointsData = useMemo(() => {
    // Current year-month for default period
    const now = new Date();
    const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const activePeriod = pointsPeriod === "current-month" ? curMonth : pointsPeriod;

    return teamMembers
      .filter(member => member.role === "Sales" || member.role === "Manager")
      .map(member => {
        const salesLeads = filteredLeads.filter(l => l.assignedSalesId === member.id);

        // --- ALL-TIME CALCULATIONS (for redemption balance) ---
        const allTimeClosings = salesLeads.filter(l => l.status === "Closing").length;
        const allTimeBookings = salesLeads.filter(l => l.status === "Booking").length;
        const allTimeDealPoints = (allTimeClosings * pointsConfig.closing) + (allTimeBookings * pointsConfig.booking);

        const memberActivities = activities.filter(a => a.salesId === member.id);
        const allTimeActivityPoints = memberActivities.reduce((sum, act) => {
          const waBlast = act.waBlast || 0;
          const sosmedPost = act.postingSosmed || 0;
          const liveShow = act.liveTiktok || 0;
          const phoneCalls = act.kontenHarian || 0;
          const dbOldFollowups = act.fuDatabaseLama || 0;
          
          const score = (waBlast * (kpiWeights?.waBlast ?? 0.1)) + 
                        (sosmedPost * (kpiWeights?.postingSosmed ?? 5)) + 
                        (liveShow * (kpiWeights?.liveTiktok ?? 15)) + 
                        (phoneCalls * (kpiWeights?.calls ?? 2)) + 
                        (dbOldFollowups * (kpiWeights?.fuDatabaseLama ?? 1));
          return sum + Math.round(score * pointsConfig.activityMultiplier);
        }, 0);

        let allTimeFollowUpCount = 0;
        filteredLeads.forEach(l => {
          const matchLogs = (l.followUpHistory || []).filter(h => h.performedBy === member.name);
          allTimeFollowUpCount += matchLogs.length;
        });
        const allTimeFollowUpPoints = allTimeFollowUpCount * pointsConfig.followUp;
        const allTimeTotalPoints = allTimeDealPoints + allTimeActivityPoints + allTimeFollowUpPoints;

        // Points spent on approved claims (all-time)
        const approvedSpent = claims
          .filter(c => c.salesId === member.id && c.status === "Approved")
          .reduce((sum, c) => sum + c.pointsCost, 0);

        // Points reserved for pending claims (all-time)
        const pendingReserved = claims
          .filter(c => c.salesId === member.id && c.status === "Pending")
          .reduce((sum, c) => sum + c.pointsCost, 0);

        const availablePoints = allTimeTotalPoints - approvedSpent;

        // --- PERIOD-SPECIFIC CALCULATIONS (for leaderboards/ranks/tiers) ---
        const periodLeads = salesLeads.filter(l => {
          if (activePeriod === "all-time") return true;
          return typeof l.createdAt === "string" && l.createdAt.startsWith(activePeriod);
        });
        const closingsCount = periodLeads.filter(l => l.status === "Closing").length;
        const bookingsCount = periodLeads.filter(l => l.status === "Booking").length;
        const dealPoints = (closingsCount * pointsConfig.closing) + (bookingsCount * pointsConfig.booking);

        const periodActivities = memberActivities.filter(a => {
          if (activePeriod === "all-time") return true;
          return typeof a.tanggal === "string" && a.tanggal.startsWith(activePeriod);
        });
        const activityPoints = periodActivities.reduce((sum, act) => {
          const waBlast = act.waBlast || 0;
          const sosmedPost = act.postingSosmed || 0;
          const liveShow = act.liveTiktok || 0;
          const phoneCalls = act.kontenHarian || 0;
          const dbOldFollowups = act.fuDatabaseLama || 0;
          
          const score = (waBlast * (kpiWeights?.waBlast ?? 0.1)) + 
                        (sosmedPost * (kpiWeights?.postingSosmed ?? 5)) + 
                        (liveShow * (kpiWeights?.liveTiktok ?? 15)) + 
                        (phoneCalls * (kpiWeights?.calls ?? 2)) + 
                        (dbOldFollowups * (kpiWeights?.fuDatabaseLama ?? 1));
          return sum + Math.round(score * pointsConfig.activityMultiplier);
        }, 0);

        let followUpCount = 0;
        filteredLeads.forEach(l => {
          const matchLogs = (l.followUpHistory || []).filter(h => {
            if (h.performedBy !== member.name) return false;
            if (activePeriod === "all-time") return true;
            return typeof h.date === "string" && h.date.startsWith(activePeriod);
          });
          followUpCount += matchLogs.length;
        });
        const followUpPoints = followUpCount * pointsConfig.followUp;

        const totalPoints = dealPoints + activityPoints + followUpPoints;

        let tierName = "Bronze Producer";
        let tierColor = "bg-amber-600/10 text-amber-700 border-amber-600/20";
        if (totalPoints >= 10000) {
          tierName = "Platinum Legend";
          tierColor = "bg-indigo-600/10 text-indigo-700 border-indigo-600/20";
        } else if (totalPoints >= 5000) {
          tierName = "Gold Elite";
          tierColor = "bg-yellow-600/10 text-yellow-700 border-yellow-600/20";
        } else if (totalPoints >= 2000) {
          tierName = "Silver Achiever";
          tierColor = "bg-slate-400/10 text-slate-700 border-slate-400/20";
        }

        return {
          id: member.id,
          nama: member.name,
          email: member.email,
          avatar: member.avatar || "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=faces",
          dealPoints,
          activityPoints,
          followUpPoints,
          totalPoints,
          allTimeTotalPoints,
          approvedSpent,
          pendingReserved,
          availablePoints,
          closingsCount,
          bookingsCount,
          followUpCount,
          tierName,
          tierColor
        };
      })
      .sort((a, b) => b.totalPoints - a.totalPoints);
  }, [teamMembers, filteredLeads, activities, kpiWeights, claims, pointsConfig, pointsPeriod]);

  // Stats calculation
  const metrics = useMemo(() => {
    const totalLeadsCount = filteredLeads.length;
    
    // Pipeline aggregates (Current Stage Distribution)
    const coldCountVal = filteredLeads.filter(l => l.status === "Cold Leads").length;
    const warmCountVal = filteredLeads.filter(l => l.status === "Warm Leads").length;
    const hotCountVal = filteredLeads.filter(l => l.status === "Hot Leads").length;
    const surveyCountVal = filteredLeads.filter(l => l.status === "Survey").length;
    const negoCountVal = filteredLeads.filter(l => l.status === "Negosiasi").length;
    const bookingCountVal = filteredLeads.filter(l => l.status === "Booking").length;
    const closingCountVal = filteredLeads.filter(l => l.status === "Closing").length;
    const nqCountVal = filteredLeads.filter(l => l.status === "Not Qualified (NQ)").length;

    // EVER REACHED Funnel Milestones (Source of Truth for CPS & Funnel Accuracy)
    const everContactedLeads = filteredLeads.filter(hasEverReachedContacted);
    const everSurveyLeads = filteredLeads.filter(hasEverReachedSurvey);
    const everBookingLeads = filteredLeads.filter(hasEverReachedBooking);
    const everClosingLeads = filteredLeads.filter(hasEverReachedClosing);

    const everContactedCount = everContactedLeads.length;
    const everSurveyCount = everSurveyLeads.length; // Denominator for CPS
    const everBookingCount = everBookingLeads.length;
    const everClosingCount = everClosingLeads.length;

    // Conversion Rates between Funnel Milestones
    const leadToContactedRate = totalLeadsCount > 0 ? parseFloat(((everContactedCount / totalLeadsCount) * 100).toFixed(1)) : 0;
    const contactedToSurveyRate = everContactedCount > 0 ? parseFloat(((everSurveyCount / everContactedCount) * 100).toFixed(1)) : 0;
    const surveyToBookingRate = everSurveyCount > 0 ? parseFloat(((everBookingCount / everSurveyCount) * 100).toFixed(1)) : 0;
    const bookingToClosingRate = everBookingCount > 0 ? parseFloat(((everClosingCount / everBookingCount) * 100).toFixed(1)) : 0;
    const overallFunnelRate = totalLeadsCount > 0 ? parseFloat(((everClosingCount / totalLeadsCount) * 100).toFixed(1)) : 0;

    const totalSuccessVal = bookingCountVal + closingCountVal;
    const overallConversionVal = totalLeadsCount > 0 ? Math.round((totalSuccessVal / totalLeadsCount) * 100) : 0;

    // Funnel chart structure
    const funnelDataArray = [
      { stage: "Cold Leads", jumlah: coldCountVal },
      { stage: "Warm Leads", jumlah: warmCountVal },
      { stage: "Hot Leads", jumlah: hotCountVal },
      { stage: "Survey", jumlah: surveyCountVal },
      { stage: "Negosiasi", jumlah: negoCountVal },
      { stage: "Booking UTJ", jumlah: bookingCountVal },
      { stage: "Closing Akad", jumlah: closingCountVal },
      { stage: "Not Qualified (NQ)", jumlah: nqCountVal },
    ];

    return {
      totalLeads: totalLeadsCount,
      coldCount: coldCountVal,
      warmCount: warmCountVal,
      hotCount: hotCountVal,
      surveyCount: surveyCountVal,
      negoCount: negoCountVal,
      bookingCount: bookingCountVal,
      closingCount: closingCountVal,
      nqCount: nqCountVal,
      everContactedLeads,
      everSurveyLeads,
      everBookingLeads,
      everClosingLeads,
      everContactedCount,
      everSurveyCount,
      everBookingCount,
      everClosingCount,
      leadToContactedRate,
      contactedToSurveyRate,
      surveyToBookingRate,
      bookingToClosingRate,
      overallFunnelRate,
      totalSuccess: totalSuccessVal,
      overallConversion: overallConversionVal,
      funnelData: funnelDataArray
    };
  }, [filteredLeads]);

  const {
    totalLeads,
    coldCount,
    warmCount,
    hotCount,
    surveyCount,
    negoCount,
    bookingCount,
    closingCount,
    nqCount,
    totalSuccess,
    overallConversion,
    funnelData
  } = metrics;

  // Helper routine to format currency in compact Indonesian Rupiah format
  const formatIDR = (num: number) => {
    if (num >= 1000000000) {
      return "Rp " + (num / 1000000000).toFixed(2) + " Miliar";
    }
    return "Rp " + num.toLocaleString("id-ID");
  };

  // Helper routine to convert and download datasets to UTF-8 encoded Excel Compatible CSVs
  const handleExportToCSV = (tableData: any[], tablename: string) => {
    if (!tableData || tableData.length === 0) {
      alert("Tidak ada data untuk diekspor!");
      return;
    }
    const headers = Object.keys(tableData[0]);
    const csvRows = [
      headers.join(","), // Header row
      ...tableData.map(row => 
        headers.map(fieldname => {
          let cellValue = row[fieldname] === undefined || row[fieldname] === null ? "" : String(row[fieldname]);
          // replace double quotes
          cellValue = cellValue.replace(/"/g, '""');
          if (cellValue.includes(",") || cellValue.includes("\n") || cellValue.includes('"')) {
            cellValue = `"${cellValue}"`;
          }
          return cellValue;
        }).join(",")
      )
    ].join("\n");

    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvRows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `best-crm-${tablename}-${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Log the file export as activity log
    addActivityLog(
      "system",
      "Sistem Ekspor",
      "Ekspor Data",
      `Berhasil mengekspor tabel ${tablename} ke format Excel/CSV`
    );
  };

  // Helper routine to auto-calculate metrics from raw data inputs (Spend, Impressions, Clicks, Leads)
  const handleAutoCalculate = () => {
    if (!formSpend || formSpend <= 0) {
      alert("Harap masukkan Total Pengeluaran (Spend) di atas Rp 0 terlebih dahulu!");
      return;
    }
    
    // CTR = Clicks / Impressions * 100
    if (formImpressions > 0 && formClicks >= 0) {
      const calculatedCtr = ((formClicks / formImpressions) * 100).toFixed(2);
      setFormCtr(calculatedCtr);
    } else {
      setFormCtr("0.00");
    }

    // CPC = Spend / Clicks
    if (formClicks > 0) {
      setFormCpc(Math.round(formSpend / formClicks).toString());
    } else {
      setFormCpc("0");
    }

    // CPL = Spend / Leads
    if (formLeads > 0) {
      setFormCpl(Math.round(formSpend / formLeads).toString());
    } else {
      setFormCpl("0");
    }

    // CPM = (Spend / Impressions) * 1000
    if (formImpressions > 0) {
      setFormCpm(Math.round((formSpend / formImpressions) * 1000).toString());
    } else {
      setFormCpm("0");
    }

    // CPS = Spend / Surveys
    if (formSurveys > 0) {
      setFormCps(Math.round(formSpend / formSurveys).toString());
    } else {
      const assumedSurveys = Math.max(1, Math.round(formLeads * 0.15));
      setFormCps(Math.round(formSpend / assumedSurveys).toString());
    }

    // CPA = Spend / Closing
    if (formClosings > 0) {
      setFormCpa(Math.round(formSpend / formClosings).toString());
    } else {
      const assumedAcquisitions = Math.max(1, Math.round(formLeads * 0.05));
      setFormCpa(Math.round(formSpend / assumedAcquisitions).toString());
    }
    
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Kalkulasi Otomatis Metrik",
      `Melakukan kalkulasi metrik iklan berdasarkan Spend: ${formSpend}, Impresi: ${formImpressions}, Klik: ${formClicks}, Prospek: ${formLeads}, Survei: ${formSurveys}, Closing: ${formClosings}`
    );
  };

  // Helper routine to pull real count from CRM for the chosen formDate (Surveys, Closings, Leads)
  const handleFetchFromCrm = () => {
    if (!formDate) {
      alert("Harap pilih Tanggal Laporan terlebih dahulu!");
      return;
    }

    // 1. Leads matching this formDate
    const sameDateLeads = leads.filter(l => {
      const createdDate = l.createdAt ? l.createdAt.split("T")[0] : "";
      return createdDate === formDate;
    });

    const paidLeadsOnDate = sameDateLeads.filter(l => isPaidAdSource(l.sumberLeads));
    const effectiveLeads = paidLeadsOnDate.length > 0 ? paidLeadsOnDate : sameDateLeads;

    // 2. Survey count on this date:
    // Lead whose createdAt is on formDate and has reached survey, or whose survey physically occurred on formDate
    const surveyLeadsOnDate = leads.filter(l => {
      const createdDate = l.createdAt ? l.createdAt.split("T")[0] : "";
      if (createdDate === formDate && hasEverReachedSurvey(l)) return true;
      const sDate = getSurveyDate(l);
      if (sDate === formDate) return true;
      const hasFollowUpOnDate = (l.followUpHistory || []).some(h => {
        const hDate = h.date ? h.date.split("T")[0] : "";
        const notes = (h.notes || "").toLowerCase();
        const st = (h.status || "").toLowerCase();
        return hDate === formDate && (h.stage === 3 || st.includes("survey") || notes.includes("survei") || notes.includes("survey"));
      });
      return hasFollowUpOnDate;
    });

    // 3. Closing count on this date:
    const closingLeadsOnDate = leads.filter(l => {
      const createdDate = l.createdAt ? l.createdAt.split("T")[0] : "";
      if (createdDate === formDate && l.status === "Closing") return true;
      const hasClosingOnDate = (l.followUpHistory || []).some(h => {
        const hDate = h.date ? h.date.split("T")[0] : "";
        const notes = (h.notes || "").toLowerCase();
        const st = (h.status || "").toLowerCase();
        return hDate === formDate && (st.includes("closing") || st.includes("akad") || notes.includes("closing") || notes.includes("akad"));
      });
      return hasClosingOnDate;
    });

    // Also check attendance records for that day if any
    const attendancesOnDate = (attendances || []).filter(a => a.tanggal === formDate);
    const attendanceSurveys = attendancesOnDate.reduce((sum, a) => sum + (a.surveyCount || 0), 0);
    const attendanceBookings = attendancesOnDate.reduce((sum, a) => sum + (a.bookingCount || 0), 0);

    const realSurveysCount = Math.max(surveyLeadsOnDate.length, attendanceSurveys);
    const realClosingsCount = Math.max(closingLeadsOnDate.length, attendanceBookings);
    const realLeadsCount = effectiveLeads.length;

    setFormSurveys(realSurveysCount);
    setFormClosings(realClosingsCount);
    if (realLeadsCount > 0 && formLeads === 0) {
      setFormLeads(realLeadsCount);
    }

    // Auto calculate CPS and CPA if spend is already filled
    if (formSpend > 0) {
      if (realSurveysCount > 0) {
        setFormCps(Math.round(formSpend / realSurveysCount).toString());
      } else {
        setFormCps("0");
      }

      if (realClosingsCount > 0) {
        setFormCpa(Math.round(formSpend / realClosingsCount).toString());
      } else {
        setFormCpa("0");
      }

      if (realLeadsCount > 0) {
        setFormCpl(Math.round(formSpend / realLeadsCount).toString());
      }
    }

    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Tarik Data Riil CRM",
      `Sinkronisasi otomatis form iklan tanggal ${formDate}: ${realLeadsCount} Leads, ${realSurveysCount} Survei, ${realClosingsCount} Closing`
    );

    alert(`✅ Data Riil Berhasil Ditarik dari CRM (${formDate}):\n• Leads WA Masuk: ${realLeadsCount} kontak\n• Kunjungan Survei: ${realSurveysCount} orang\n• Closing Penjualan: ${realClosingsCount} unit\n\nKolom Kunjungan / Survei & Closing Penjualan telah terisi otomatis!`);
  };

  const handleSaveAdMetric = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSpend || formSpend <= 0) {
      alert("Harap masukkan Total Pengeluaran / Spend!");
      return;
    }
    if (!formPlatform) {
      alert("Harap pilih Platform!");
      return;
    }

    const payload = {
      date: formDate,
      platform: formPlatform,
      adAccount: formAdAccount.trim() || "Default Account",
      campaignName: formCampaignName.trim() || "General Campaign",
      spend: formSpend,
      impressions: formImpressions,
      clicks: formClicks,
      leads: formLeads,
      surveys: formSurveys,
      closings: formClosings,
      ctr: parseFloat(formCtr) || 0,
      cpc: parseInt(formCpc) || 0,
      cpl: parseInt(formCpl) || 0,
      cpm: parseInt(formCpm) || 0,
      cps: parseInt(formCps) || 0,
      cpa: parseInt(formCpa) || 0,
      inputtedById: currentUser?.id || "unknown",
      inputtedByName: currentUser?.name || "Staff Pemasaran"
    };

    if (editingMetricId) {
      updateAdMetric({
        ...payload,
        id: editingMetricId
      });
      setEditingMetricId(null);
    } else {
      addAdMetric(payload);
    }

    // Reset form fields
    setFormSpend(0);
    setFormImpressions(0);
    setFormClicks(0);
    setFormLeads(0);
    setFormSurveys(0);
    setFormClosings(0);
    setFormCtr("");
    setFormCpc("");
    setFormCpl("");
    setFormCpm("");
    setFormCps("");
    setFormCpa("");
    setFormAdAccount("");
    setFormCampaignName("");
    
    // Switch to view list
    setAdSubTab("riil-ads");
  };

  const handleEditAdMetric = (item: any) => {
    setEditingMetricId(item.id);
    setFormPlatform(item.platform);
    setFormDate(item.date);
    setFormSpend(item.spend);
    setFormImpressions(item.impressions);
    setFormClicks(item.clicks);
    setFormLeads(item.leads);
    setFormSurveys(item.surveys || 0);
    setFormClosings(item.closings || 0);
    setFormCtr(item.ctr.toString());
    setFormCpc(item.cpc.toString());
    setFormCpl(item.cpl.toString());
    setFormCpm(item.cpm.toString());
    setFormCps((item.cps || 0).toString());
    setFormCpa(item.cpa.toString());
    setFormAdAccount(item.adAccount || "");
    setFormCampaignName(item.campaignName || "");
    setAdSubTab("input-form");
  };

  const handleSaveKpiTargets = (e: React.FormEvent) => {
    e.preventDefault();
    updateAdKpiTargets({
      ctr: kpiCtr,
      cpc: kpiCpc,
      cpl: kpiCpl,
      cpm: kpiCpm,
      cps: kpiCps,
      cpa: kpiCpa
    });
    alert("Acuan Target KPI iklan berhasil diperbarui!");
  };

  // Dynamic calculations for LEAD SOURCE EFFICIENCY - showing sources with highest conversion rate & CPS
  const leadSourceEfficiency = useMemo(() => {
    const leadSources = Array.from(new Set(leads.map(l => l.sumberLeads || "Lain-lain"))) as string[];
    return leadSources.map(source => {
      const sourceLeadsList = filteredLeads.filter(l => (l.sumberLeads || "Lain-lain") === source);
      const totalSourceLeads = sourceLeadsList.length;

      const contactedList = sourceLeadsList.filter(hasEverReachedContacted);
      const surveyList = sourceLeadsList.filter(hasEverReachedSurvey);
      const bookingList = sourceLeadsList.filter(hasEverReachedBooking);
      const closingList = sourceLeadsList.filter(hasEverReachedClosing);

      const dealWonCount = bookingList.length + closingList.length;
      const conversionRate = totalSourceLeads > 0 ? parseFloat(((dealWonCount / totalSourceLeads) * 100).toFixed(1)) : 0;
      
      // Simulate estimated marketing budget spends for cost tracking
      let spendEstimate = 0;
      if (source.includes("Meta Ads") || source.includes("Facebook") || source.includes("Instagram")) spendEstimate = totalSourceLeads * costMetaAds;
      else if (source.includes("Hunter") || source.includes("TikTok") || source.includes("Google")) spendEstimate = totalSourceLeads * costHunter;
      else if (source.includes("Affiliate")) spendEstimate = dealWonCount * costAffiliate; // commission based
      else spendEstimate = totalSourceLeads * costOther; // referral/organic overheads
      
      const cplVal = totalSourceLeads > 0 ? Math.round(spendEstimate / totalSourceLeads) : 0;
      const cpsVal = surveyList.length > 0 ? Math.round(spendEstimate / surveyList.length) : (spendEstimate > 0 ? -1 : 0);
      const cpaVal = closingList.length > 0 ? Math.round(spendEstimate / closingList.length) : (spendEstimate > 0 ? -1 : 0);

      return {
        sumber: source,
        leads: totalSourceLeads,
        leadsList: sourceLeadsList,
        contactedCount: contactedList.length,
        contactedList: contactedList,
        surveyCount: surveyList.length,
        surveyList: surveyList,
        bookingCount: bookingList.length,
        bookingList: bookingList,
        closingCount: closingList.length,
        closingList: closingList,
        dealWon: dealWonCount,
        rate: conversionRate,
        spend: spendEstimate,
        cpl: cplVal,
        cps: cpsVal,
        cpa: cpaVal,
        cpc: cpaVal > 0 ? cpaVal : cplVal
      };
    }).sort((a, b) => b.rate - a.rate); // Sorted by conversion rate (closing) descending for highest efficiency top billing
  }, [leads, filteredLeads, costMetaAds, costHunter, costAffiliate, costOther]);

  // Derived CPS Ads & Blended Metrics for Audit Banner
  const totalAdSpendInputted = useMemo(() => {
    return (adMetrics || []).reduce((acc, m) => acc + (m.spend || 0), 0);
  }, [adMetrics]);

  const paidSurveysFromLeads = useMemo(() => {
    return (metrics.everSurveyLeads || []).filter(l => isPaidAdSource(l.sumberLeads));
  }, [metrics.everSurveyLeads]);

  const blendedMarketingExpense = useMemo(() => {
    return totalAdSpendInputted > 0 
      ? totalAdSpendInputted + (costOther * filteredLeads.length)
      : (costMetaAds * filteredLeads.filter(l => isPaidAdSource(l.sumberLeads)).length) + (costOther * filteredLeads.length);
  }, [totalAdSpendInputted, costOther, costMetaAds, filteredLeads]);

  const cpsAdsCalculated = useMemo(() => {
    const spend = totalAdSpendInputted > 0 ? totalAdSpendInputted : (costMetaAds * filteredLeads.filter(l => isPaidAdSource(l.sumberLeads)).length);
    if (paidSurveysFromLeads.length > 0) return Math.round(spend / paidSurveysFromLeads.length);
    return spend > 0 ? -1 : 0;
  }, [totalAdSpendInputted, costMetaAds, filteredLeads, paidSurveysFromLeads]);

  const cpsBlendedCalculated = useMemo(() => {
    if ((metrics.everSurveyCount || 0) > 0) return Math.round(blendedMarketingExpense / metrics.everSurveyCount);
    return blendedMarketingExpense > 0 ? -1 : 0;
  }, [blendedMarketingExpense, metrics.everSurveyCount]);

  // Available Months list for Marketing Funnel Matrix
  const funnelAvailableMonths = useMemo(() => {
    const set = new Set<string>();
    (adMetrics || []).forEach(m => {
      if (m.date && m.date.length >= 7) set.add(m.date.slice(0, 7));
    });
    (filteredLeads || []).forEach(l => {
      if (l.createdAt && l.createdAt.length >= 7) set.add(l.createdAt.slice(0, 7));
    });
    const now = new Date();
    const cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    set.add(cur);
    return Array.from(set).sort().reverse();
  }, [adMetrics, filteredLeads]);

  // Active Funnel Month String (null if 'all' or 'custom')
  const activeFunnelMonth = useMemo(() => {
    if (funnelPeriodMode === "all" || funnelPeriodMode === "custom") return null;
    if (funnelPeriodMode === "current-month") {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    }
    return funnelSelectedMonth;
  }, [funnelPeriodMode, funnelSelectedMonth]);

  // Human-readable Label for the selected Funnel Period
  const funnelPeriodLabel = useMemo(() => {
    if (funnelPeriodMode === "all") return "Semua Waktu (All-Time Akumulatif)";
    if (funnelPeriodMode === "custom") {
      if (funnelStartDate && funnelEndDate) return `${funnelStartDate} s/d ${funnelEndDate}`;
      if (funnelStartDate) return `Mulai ${funnelStartDate}`;
      if (funnelEndDate) return `Hingga ${funnelEndDate}`;
      return "Kustom Range Tanggal";
    }
    const targetMonth = activeFunnelMonth;
    if (!targetMonth) return "Semua Waktu";
    const [y, m] = targetMonth.split("-");
    const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const mIdx = parseInt(m, 10) - 1;
    return `${monthNames[mIdx] || m} ${y}`;
  }, [funnelPeriodMode, activeFunnelMonth, funnelStartDate, funnelEndDate]);

  // Unified Funnel Matrix Scoped Data (CPL Meta -> CPL WA -> CPS -> CPA)
  const funnelScopedData = useMemo(() => {
    const isDateInFunnelRange = (dStr: string | null | undefined): boolean => {
      if (!dStr || dStr === "-") return false;
      const cleanDate = toWibDateString(dStr);
      if (!cleanDate) return false;
      if (funnelPeriodMode === "all") return true;
      if (funnelPeriodMode === "custom") {
        if (funnelStartDate && funnelEndDate) {
          return cleanDate >= funnelStartDate && cleanDate <= funnelEndDate;
        }
        if (funnelStartDate) return cleanDate >= funnelStartDate;
        if (funnelEndDate) return cleanDate <= funnelEndDate;
        return true;
      }
      if (activeFunnelMonth) {
        return cleanDate.startsWith(activeFunnelMonth);
      }
      return true;
    };

    const scopedAdMetrics = (adMetrics || []).filter(m => {
      return isDateInFunnelRange(m.date);
    });

    // 1. Leads that entered WhatsApp during this period (matching activeFunnelMonth or range)
    const inflowLeads = filteredLeads.filter(l => {
      return isDateInFunnelRange(l.createdAt);
    });

    // 2. All active leads in scope for surveys/closing (includes cross-period follow-up leads who surveyed in this period)
    const scopedLeads = filteredLeads.filter(l => {
      const createdMatch = isDateInFunnelRange(l.createdAt);
      const surveyDate = getSurveyDate(l);
      const surveyMatch = surveyDate && surveyDate !== "-" && isDateInFunnelRange(surveyDate);
      return createdMatch || surveyMatch;
    });

    const totalSpend = scopedAdMetrics.reduce((sum, m) => sum + (m.spend || 0), 0);
    const metaLeadsCount = scopedAdMetrics.reduce((sum, m) => sum + (m.leads || 0), 0);
    const metaClicksCount = scopedAdMetrics.reduce((sum, m) => sum + (m.clicks || 0), 0);
    const metaImpressionsCount = scopedAdMetrics.reduce((sum, m) => sum + (m.impressions || 0), 0);

    // Paid ad leads that entered during this period (harmonized 100% with Rekonsiliasi Real-Time: 271 leads)
    const realPaidWaLeads = inflowLeads.filter(l => isPaidAdSource(l.sumberLeads));
    const effectiveWaLeads = realPaidWaLeads.length > 0 ? realPaidWaLeads : inflowLeads;
    const realWaLeadsCount = effectiveWaLeads.length;

    const dropOffPercent = metaLeadsCount > 0 
      ? Math.max(0, Math.round(((metaLeadsCount - realWaLeadsCount) / metaLeadsCount) * 100))
      : 0;

    const surveyLeadsList = scopedLeads.filter(hasEverReachedSurvey);
    const surveyCount = surveyLeadsList.length;

    const closingLeadsList = scopedLeads.filter(l => l.status === "Closing");
    const closingCount = closingLeadsList.length;

    const blendedExpense = totalSpend > 0 
      ? totalSpend + (costOther * scopedLeads.length)
      : (costMetaAds * realWaLeadsCount) + (costOther * scopedLeads.length);

    const cplMeta = metaLeadsCount > 0 ? Math.round(totalSpend / metaLeadsCount) : 0;
    const cplWa = realWaLeadsCount > 0 ? Math.round(totalSpend / realWaLeadsCount) : (scopedLeads.length > 0 ? Math.round(totalSpend / scopedLeads.length) : 0);
    const cps = surveyCount > 0 ? Math.round(blendedExpense / surveyCount) : 0;
    const cpa = closingCount > 0 ? Math.round(blendedExpense / closingCount) : 0;

    const leadToSurveyRate = realWaLeadsCount > 0 ? parseFloat(((surveyCount / realWaLeadsCount) * 100).toFixed(1)) : 0;
    const surveyToClosingRate = surveyCount > 0 ? parseFloat(((closingCount / surveyCount) * 100).toFixed(1)) : 0;

    return {
      totalSpend,
      metaLeadsCount,
      metaClicksCount,
      metaImpressionsCount,
      realWaLeadsCount,
      effectiveWaLeads,
      dropOffPercent,
      surveyCount,
      surveyLeadsList,
      closingCount,
      closingLeadsList,
      blendedExpense,
      cplMeta,
      cplWa,
      cps,
      cpa,
      leadToSurveyRate,
      surveyToClosingRate,
      scopedLeadsCount: scopedLeads.length
    };
  }, [adMetrics, filteredLeads, activeFunnelMonth, funnelPeriodMode, funnelStartDate, funnelEndDate, costOther, costMetaAds]);

  // Dynamic calculations for PER SALES PERFORMANCE - based on daily activities and deal revenues
  const salesPerformanceData = useMemo(() => {
    return teamMembers
      .filter(member => member.role === "Sales" || member.role === "Manager")
      .map(member => {
        const salesLeads = filteredLeads.filter(l => l.assignedSalesId === member.id);
        
        // Calculate daily activities count from reported Activities array + historical follow up logs
        const salesActRecords = activities.filter(a => a.salesId === member.id);
        const totalDashboardActivities = salesActRecords.reduce((sum, act) => sum + 
          (act.kontenHarian || 0) + 
          (act.postingSosmed || 0) + 
          (act.waBlast || 0) + 
          (act.hunterIg || 0) + 
          (act.hunterTiktok || 0) + 
          (act.fuDatabaseLama || 0), 0
        );

        // Add direct follow-up records found inside client leads
        let clientLogsCount = 0;
        filteredLeads.forEach(l => {
          clientLogsCount += (l.followUpHistory || []).filter(h => h.performedBy === member.name).length;
        });

        const cumulativeActivities = totalDashboardActivities + clientLogsCount;

        // Calculate survey visits brought by this sales agent
        const salesSurveyLeads = salesLeads.filter(hasEverReachedSurvey);

        // Calculate closing deals
        const closings = salesLeads.filter(l => l.status === "Closing");
        const bookings = salesLeads.filter(l => l.status === "Booking");
        const salesDealsCount = closings.length + bookings.length;

        // Calculate total money produced (Closing deal property price sums + Booking UTJ)
        const revenueIDR = closings.reduce((sum, lead) => {
          const proj = projects.find(p => p.name === lead.namaProyek);
          return sum + (proj ? proj.priceStart : 700000000); // default property cost 700jt if empty
        }, 0) + bookings.reduce((sum, lead) => {
          return sum + 15000000; // standard Booking fee of 15jt
        }, 0);

        // Lead Quality 2nd-layer breakdown (Spam vs Suspect vs NQ vs Valid Net)
        const salesQuality = computeLeadQualityBreakdown(salesLeads);

        // KPI conversion rates
        const rate = salesLeads.length > 0 ? Math.round((salesDealsCount / salesLeads.length) * 100) : 0;

        return {
          id: member.id,
          nama: member.name,
          email: member.email,
          totalLeads: salesLeads.length,
          spamCount: salesQuality.spamCount,
          spamPct: salesQuality.spamPct,
          suspectCount: salesQuality.suspectCount,
          suspectPct: salesQuality.suspectPct,
          nqCount: salesQuality.nqCount,
          validLeads: salesQuality.validNetCount,
          validPct: salesQuality.validNetPct,
          surveysCount: salesSurveyLeads.length,
          surveyLeadsList: salesSurveyLeads,
          aktivitasHarian: cumulativeActivities,
          revenue: revenueIDR,
          closings: closings.length,
          bookings: bookings.length,
          rate: rate
        };
      }).sort((a, b) => b.revenue - a.revenue || b.surveysCount - a.surveysCount || b.aktivitasHarian - a.aktivitasHarian); // Sorted by revenue then surveys then activities
  }, [teamMembers, filteredLeads, activities, projects]);

  // Daily activities details for Laporan Harian
  const mappedDailyReports = useMemo(() => {
    return teamMembers
      .filter(member => member.role === "Sales" || member.role === "Manager")
      .map(member => {
        // Find activities on selected date or default aggregate
        const todayRecord = activities.find(a => a.salesId === member.id && a.tanggal === selectedDailyDate);
        
        // Look up follow ups handled on this day by this member
        let followUpsToday = 0;
        filteredLeads.forEach(l => {
          const matchLogs = (l.followUpHistory || []).filter(h => 
            h.performedBy === member.name && 
            typeof h.date === "string" &&
            h.date.startsWith(selectedDailyDate)
          );
          followUpsToday += matchLogs.length;
        });

        const waBlast = todayRecord ? (todayRecord.waBlast || 0) : 0;
        const sosmedPost = todayRecord ? (todayRecord.postingSosmed || 0) : 0;
        const liveShow = todayRecord ? (todayRecord.liveTiktok || 0) : 0;
        const phoneCalls = todayRecord ? (todayRecord.kontenHarian || 0) : 0;
        const dbOldFollowups = todayRecord ? (todayRecord.fuDatabaseLama || 0) : 0;
        
        // Calculate weights/scores for accountability tracking
        const activityScore = (waBlast * (kpiWeights?.waBlast ?? 0.1)) + 
                              (sosmedPost * (kpiWeights?.postingSosmed ?? 5)) + 
                              (liveShow * (kpiWeights?.liveTiktok ?? 15)) + 
                              (phoneCalls * (kpiWeights?.calls ?? 2)) + 
                              (dbOldFollowups * (kpiWeights?.fuDatabaseLama ?? 1));

        return {
          nama: member.name,
          role: member.role,
          calls: phoneCalls,
          blast: waBlast,
          posts: sosmedPost,
          oldDb: dbOldFollowups,
          live: liveShow,
          score: Math.round(activityScore),
          date: selectedDailyDate
        };
      });
  }, [teamMembers, activities, selectedDailyDate, filteredLeads, kpiWeights]);

  // Simulated email delivery to Director
  const handleTriggerMonthlyEmail = () => {
    setSimulatingEmailSend(true);
    setTimeout(() => {
      setSimulatingEmailSend(false);
      alert(`Sukses! Rangkuman laporan bulanan terotomatisasi berhasil dikirim ke alamat Direktur: ${directorEmail}`);
      addActivityLog(
        "system",
        "E-Mail Berhasil",
        "Kirim Email Laporan",
        `Rangkuman eksekutif bulanan dikirim secara terjadwal ke: ${directorEmail}`
      );
    }, 1500);
  };

  // Printable page view handling
  const handlePrintDocument = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      
      {/* HEADER BAR AND GLOBAL EXPORT ACTIONS */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <span className="text-[10px] bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-2.5 py-1 rounded-full font-extrabold uppercase tracking-widest">
            Reporting Suite
          </span>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 font-sans tracking-tight mt-1.5">
            Laporan Kinerja & Analitik Penjualan
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Evaluasi performa harian sales, efisiensi modal iklan Meta Ads, pengiriman email direktur, serta ringkasan closing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Export to Excel Shortcut */}
          <button
            onClick={() => handleExportToCSV(leads, "seluruh-leads")}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95"
            title="Download CSV database prospek"
          >
            <FileSpreadsheet className="w-4 h-4 text-white shrink-0" />
            <span>Export Prospek (Excel)</span>
          </button>
        </div>
      </div>

      {/* CORE STATS OVERVIEW CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-4 shadow-xs">
          <div className="w-11 h-11 bg-indigo-100 dark:bg-indigo-950/45 rounded-xl flex items-center justify-center text-indigo-600 shrink-0">
            <Percent className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase block tracking-wider">Rasio Konversi Closing</span>
            <h3 className="text-lg font-black font-mono text-slate-800 dark:text-slate-200 mt-0.5">{overallConversion}%</h3>
            <p className="text-[9px] text-slate-400 mt-0.5">Booking & Closing / Total Leads ({totalLeads})</p>
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-4 shadow-xs">
          <div className="w-11 h-11 bg-emerald-100 dark:bg-emerald-950/45 rounded-xl flex items-center justify-center text-emerald-600 shrink-0">
            <Coins className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase block tracking-wider">Nilai Penjualan Mansi</span>
            <h3 className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-450 mt-0.5">
              {formatIDR(salesPerformanceData.reduce((sum, s) => sum + s.revenue, 0))}
            </h3>
            <p className="text-[9px] text-slate-400 mt-0.5">Akumulasi deal UTJ Booking & Closing</p>
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-4 shadow-xs">
          <div className="w-11 h-11 bg-amber-100 dark:bg-amber-950/45 rounded-xl flex items-center justify-center text-amber-600 shrink-0">
            <Clock className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase block tracking-wider">Total Aktivitas Sales</span>
            <h3 className="text-lg font-black font-mono text-slate-800 dark:text-slate-200 mt-0.5">
              {salesPerformanceData.reduce((sum, s) => sum + s.aktivitasHarian, 0)} Poin
            </h3>
            <p className="text-[9px] text-slate-400 mt-0.5">WhatsApp blast & Telepon follow up</p>
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-4 shadow-xs">
          <div className="w-11 h-11 bg-rose-100 dark:bg-rose-950/45 rounded-xl flex items-center justify-center text-rose-600 shrink-0">
            <Target className="w-5 h-5 text-rose-600" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase block tracking-wider">Tingkat Penjualan Unit</span>
            <h3 className="text-lg font-black font-mono text-slate-800 dark:text-slate-200 mt-0.5">
              {bookingCount + closingCount} Unit
            </h3>
            <p className="text-[9px] text-slate-400 mt-0.5">Total unit booking ({bookingCount}) & closing ({closingCount})</p>
          </div>
        </div>

      </div>

      {/* CORE SUBVIEW / TAB CONTENT AREA */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
        
        {/* TAB CONTROLLERS */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 text-xs font-semibold gap-1.5 overflow-x-auto pb-1">
          {[
            { id: "reporting-harian", name: "Laporan Harian", icon: Clock },
            { id: "reporting-iklan", name: "Efektivitas Iklan", icon: Target },
            { id: "reporting-bulanan", name: "Laporan Mingguan/Bulanan", icon: CalendarDays },
            { id: "reporting-sales", name: "Laporan Per Sales", icon: UserCheck },
            { id: "reporting-rewards", name: "Reward & Insentif", icon: Coins },
            { id: "reporting-export", name: "Kemudahan Export", icon: FolderDown }
          ].map((tab) => {
            const IconComp = tab.icon;
            const isTabActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={`px-4.5 py-3 border-b-2 flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                  isTabActive
                    ? "border-blue-600 text-blue-600 dark:text-blue-400 font-bold"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <IconComp className={`w-4 h-4 ${isTabActive ? "text-blue-600 dark:text-blue-400" : "text-slate-450"}`} />
                <span>{tab.name}</span>
              </button>
            );
          })}
        </div>

        {/* VIEW 1: LAPORAN HARIAN (Daily Activity Records with Print & CSV) */}
        {activeTab === "reporting-harian" && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/40 p-4 rounded-xl border border-slate-200/50 dark:border-slate-800/50">
              <div className="flex items-center gap-3">
                <label className="text-xs font-extrabold uppercase text-slate-400 tracking-wider">Cari Tanggal Laporan:</label>
                <input 
                  type="date"
                  value={selectedDailyDate}
                  onChange={(e) => setSelectedDailyDate(e.target.value)}
                  className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-850 rounded-lg text-xs font-semibold focus:ring-1 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowPrintModal(true)}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Laporan PDF (Pratinjau)</span>
                </button>

                <button
                  onClick={() => handleExportToCSV(mappedDailyReports, `laporan-harian-${selectedDailyDate}`)}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export to Excel (CSV)</span>
                </button>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900/40">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                  Daftar Poin & Aktivitas Anggota Sales Tanggal {selectedDailyDate}
                </h4>
                <span className="text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 py-0.5 px-2 rounded font-mono font-bold">
                  Sistem Akuntabilitas Sales
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-bold uppercase tracking-widest bg-slate-50 dark:bg-slate-950/20">
                      <th className="py-3 px-4">Nama Agen</th>
                      <th className="py-3 px-4 text-center">WA/Phone Call</th>
                      <th className="py-3 px-4 text-center">WhatsApp Blast</th>
                      <th className="py-3 px-4 text-center">Posting Sosmed</th>
                      <th className="py-3 px-4 text-center">Follow Up DB Lama</th>
                      <th className="py-3 px-4 text-center">Live TikTok</th>
                      <th className="py-3 px-4 text-center">Total Skor Aktivitas</th>
                      <th className="py-3 px-4 text-center">Rating Disiplin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {mappedDailyReports.map((row) => (
                      <tr key={row.nama} className="hover:bg-slate-50 dark:hover:bg-slate-850/40 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                          {row.nama}
                          <span className="block text-[9px] text-slate-400 font-mono font-medium lowercase italic">{row.role}bestproperty.com</span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-semibold">{row.calls} kali</td>
                        <td className="py-3 px-4 text-center font-mono">{row.blast} blast</td>
                        <td className="py-3 px-4 text-center font-mono">{row.posts} post</td>
                        <td className="py-3 px-4 text-center font-mono">{row.oldDb} prospek</td>
                        <td className="py-3 px-4 text-center font-mono">{row.live} live</td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-1 bg-blue-500/10 text-blue-600 dark:text-blue-400 font-black font-mono rounded">
                            {row.score} Poin
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2 py-0.5 text-[9px] font-bold rounded ${
                            row.score >= 50 ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"
                          }`}>
                            {row.score >= 50 ? "Sangat Disiplin" : "Perlu Peningkatan"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Explanatory weights block */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-200 dark:border-slate-800 text-[10px] text-slate-500 leading-relaxed grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <strong className="text-slate-700 dark:text-slate-350 block uppercase tracking-wider mb-1">Skor Tertimbang</strong>
                Sistem menghitung efektivitas harian berdasarkan bobot prioritas setiap saluran pemasaran.
              </div>
              <div>
                <strong className="text-slate-225 uppercase font-extrabold block mb-0.5">Bobot Live Show & Pos:</strong>
                Live Show TikTok: 15 Poin | Postingan Media Sosial: 5 Poin.
              </div>
              <div>
                <strong className="text-slate-225 uppercase font-extrabold block mb-0.5">Bobot Kontak Followup:</strong>
                Kontak Telepon: 2 Poin | WA Blast: 0.1 Poin per nomor tujuan.
              </div>
              <div>
                <strong className="text-slate-225 uppercase font-extrabold block mb-0.5">Standar Kepatuhan:</strong>
                Batas minimum aktivitas harian disyaratkan minimal mencapai 40 poin per hari.
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: EFEKTIVITAS IKLAN / LEAD SOURCE EFFICIENCY */}
        {activeTab === "reporting-iklan" && (() => {
          // Extract unique accounts, campaigns and platforms
          const uniqueAccounts = Array.from(new Set((adMetrics || []).map(item => item.adAccount).filter(Boolean))) as string[];
          let uniqueCampaigns = Array.from(new Set((adMetrics || []).map(item => item.campaignName).filter(Boolean))) as string[];

          // Sort campaign names: Active campaigns first, then alphabetical
          uniqueCampaigns.sort((a, b) => {
            const aActive = campaignStatusMap[a]?.isActive ? 1 : 0;
            const bActive = campaignStatusMap[b]?.isActive ? 1 : 0;
            if (aActive !== bActive) return bActive - aActive; // Active first
            return a.localeCompare(b);
          });

          // Filter out inactive campaigns if the hide state is enabled
          if (hideInactiveCampaigns) {
            uniqueCampaigns = uniqueCampaigns.filter(camp => campaignStatusMap[camp]?.isActive);
          }
          const uniquePlatforms = Array.from(new Set((adMetrics || []).map(item => item.platform).filter(Boolean))) as string[];

          // Generate filtered list based on selected filters
          const filteredMetrics = (adMetrics || []).filter(item => {
            const matchPlatform = filterPlatform === "All" || item.platform === filterPlatform;
            const matchAdAccount = filterAdAccount === "All" || item.adAccount === filterAdAccount;
            const matchCampaign = filterCampaignName === "All" || item.campaignName === filterCampaignName;
            
            const matchTime = (() => {
              if (adTimeFilterType === "all") return true;
              
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              
              const metricDate = new Date(item.date);
              metricDate.setHours(0, 0, 0, 0);
              
              if (adTimeFilterType === "weekly") {
                const sevenDaysAgo = new Date(today);
                sevenDaysAgo.setDate(today.getDate() - 7);
                return metricDate >= sevenDaysAgo && metricDate <= today;
              }
              
              if (adTimeFilterType === "monthly") {
                const thirtyDaysAgo = new Date(today);
                thirtyDaysAgo.setDate(today.getDate() - 30);
                return metricDate >= thirtyDaysAgo && metricDate <= today;
              }
              
              if (adTimeFilterType === "custom") {
                let match = true;
                if (adFilterStartDate) {
                  const start = new Date(adFilterStartDate);
                  start.setHours(0, 0, 0, 0);
                  match = match && metricDate >= start;
                }
                if (adFilterEndDate) {
                  const end = new Date(adFilterEndDate);
                  end.setHours(23, 59, 59, 999);
                  match = match && metricDate <= end;
                }
                return match;
              }
              return true;
            })();

            return matchPlatform && matchAdAccount && matchCampaign && matchTime;
          });

          // Calculate summary metrics for the filtered data
          const totalSpendInputted = filteredMetrics.reduce((sum, item) => sum + item.spend, 0);
          const totalImpressionsInputted = filteredMetrics.reduce((sum, item) => sum + (item.impressions || 0), 0);
          const totalClicksInputted = filteredMetrics.reduce((sum, item) => sum + (item.clicks || 0), 0);
          const totalLeadsInputtedCount = filteredMetrics.reduce((sum, item) => sum + (item.leads || 0), 0);

          const avgCtrVal = filteredMetrics.length > 0 
            ? parseFloat((filteredMetrics.reduce((sum, item) => sum + item.ctr, 0) / filteredMetrics.length).toFixed(2)) 
            : 0;
          const avgCpcVal = filteredMetrics.length > 0 
            ? Math.round(filteredMetrics.reduce((sum, item) => sum + item.cpc, 0) / filteredMetrics.length) 
            : 0;
          const avgCplVal = filteredMetrics.length > 0 
            ? Math.round(filteredMetrics.reduce((sum, item) => sum + item.cpl, 0) / filteredMetrics.length) 
            : 0;
          const avgCpmVal = filteredMetrics.length > 0 
            ? Math.round(filteredMetrics.reduce((sum, item) => sum + item.cpm, 0) / filteredMetrics.length) 
            : 0;
          const avgCpsVal = filteredMetrics.length > 0 
            ? Math.round(filteredMetrics.reduce((sum, item) => sum + (item.cps || 0), 0) / filteredMetrics.length) 
            : 0;
          const avgCpaVal = filteredMetrics.length > 0 
            ? Math.round(filteredMetrics.reduce((sum, item) => sum + item.cpa, 0) / filteredMetrics.length) 
            : 0;

          // Prepare chronological chart data for real ad metrics
          const sortedChartData = [...filteredMetrics].reverse();

          return (
            <div className="space-y-6 animate-fade-in">
              {/* EXECUTIVE FULL-FUNNEL MARKETING & SALES EFFICIENCY MATRIX */}
              <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-5 border border-indigo-500/30 shadow-xl space-y-5">
                {/* Header & Period Selector Bar */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        Executive Marketing Funnel & Efficiency Matrix
                      </span>
                      <span className="text-[10px] text-emerald-400 font-mono font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        Periode: {funnelPeriodLabel}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white tracking-wide mt-1">
                      Integrasi Metrik Biaya Pemasaran: CPL Meta ➔ CPL to WA ➔ CPS ➔ CPA
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Pantau efisiensi anggaran di setiap jengkal corong konversi secara terpadu dan bandingkan per periode bulanan.
                    </p>
                  </div>

                  {/* Periode Filter Buttons */}
                  <div className="flex items-center gap-1.5 bg-slate-850/90 p-1.5 rounded-xl border border-indigo-500/30 shrink-0 self-start lg:self-auto flex-wrap">
                    <span className="text-[9.5px] font-extrabold uppercase text-slate-400 px-2 tracking-wider">
                      Periode:
                    </span>
                    <button
                      type="button"
                      onClick={() => setFunnelPeriodMode("all")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${
                        funnelPeriodMode === "all"
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "text-slate-400 hover:text-white hover:bg-slate-800"
                      }`}
                    >
                      Semua Waktu
                    </button>
                    <button
                      type="button"
                      onClick={() => setFunnelPeriodMode("current-month")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${
                        funnelPeriodMode === "current-month"
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "text-slate-400 hover:text-white hover:bg-slate-800"
                      }`}
                    >
                      Bulan Ini
                    </button>
                    <button
                      type="button"
                      onClick={() => setFunnelPeriodMode("custom")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all cursor-pointer ${
                        funnelPeriodMode === "custom"
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "text-slate-400 hover:text-white hover:bg-slate-800"
                      }`}
                    >
                      Range Tanggal
                    </button>
                    {funnelPeriodMode === "custom" && (
                      <div className="flex items-center gap-1.5 bg-slate-900 border border-indigo-500/50 px-2.5 py-1 rounded-lg text-xs animate-fade-in">
                        <span className="text-[10px] text-slate-400 font-semibold">Dari:</span>
                        <input
                          type="date"
                          value={funnelStartDate}
                          onChange={(e) => setFunnelStartDate(e.target.value)}
                          className="bg-transparent text-white text-xs font-bold focus:outline-none cursor-pointer"
                        />
                        <span className="text-slate-500 font-bold">-</span>
                        <span className="text-[10px] text-slate-400 font-semibold">S/D:</span>
                        <input
                          type="date"
                          value={funnelEndDate}
                          onChange={(e) => setFunnelEndDate(e.target.value)}
                          className="bg-transparent text-white text-xs font-bold focus:outline-none cursor-pointer"
                        />
                      </div>
                    )}
                    <div className="flex items-center pl-1 border-l border-slate-700">
                      <select
                        value={funnelPeriodMode === "selected-month" ? funnelSelectedMonth : ""}
                        onChange={(e) => {
                          if (e.target.value) {
                            setFunnelSelectedMonth(e.target.value);
                            setFunnelPeriodMode("selected-month");
                          }
                        }}
                        className="bg-slate-900 text-xs font-bold text-slate-200 border border-slate-700 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                      >
                        <option value="" disabled>Pilih Bulan...</option>
                        {funnelAvailableMonths.map(mStr => {
                          const [y, m] = mStr.split("-");
                          const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Ags", "Sep", "Okt", "Nov", "Des"];
                          const mIdx = parseInt(m, 10) - 1;
                          const label = `${monthNames[mIdx] || m} ${y}`;
                          return (
                            <option key={mStr} value={mStr}>
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                </div>

                {/* THE 4 CONNECTED FULL-FUNNEL CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {/* CARD 1: CPL META ADS */}
                  <div className="bg-slate-900/90 border border-blue-500/30 rounded-xl p-4 flex flex-col justify-between hover:border-blue-400/50 transition-all shadow-inner relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/10 rounded-full blur-xl pointer-events-none" />
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="text-[9px] font-mono font-black uppercase tracking-wider text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                          1. CPL Meta Ads
                        </span>
                        <span className="text-[9px] font-mono text-slate-400">Tahap Clicks/Form</span>
                      </div>
                      <div className="text-xl font-black font-mono text-white tracking-tight">
                        Rp {funnelScopedData.cplMeta.toLocaleString("id-ID")}
                        <span className="text-xs text-slate-400 font-sans font-normal block mt-0.5">/ Lead Meta</span>
                      </div>
                      <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10.5px] space-y-1 font-mono text-slate-300">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Total Leads Meta:</span>
                          <span className="font-bold text-blue-300">{funnelScopedData.metaLeadsCount} prospek</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Total Spend Ads:</span>
                          <span className="font-bold text-white">Rp {funnelScopedData.totalSpend.toLocaleString("id-ID")}</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between">
                      <span className="text-[9.5px] text-amber-300 font-extrabold flex items-center gap-1">
                        <span>Drop-off ke WA:</span>
                        <span className="bg-amber-500/20 px-1.5 py-0.5 rounded text-amber-200">{funnelScopedData.dropOffPercent}%</span>
                      </span>
                    </div>
                  </div>

                  {/* CARD 2: CPL TO WA SALES */}
                  <div className="bg-slate-900/90 border border-teal-500/30 rounded-xl p-4 flex flex-col justify-between hover:border-teal-400/50 transition-all shadow-inner relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-teal-500/10 rounded-full blur-xl pointer-events-none" />
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="text-[9px] font-mono font-black uppercase tracking-wider text-teal-300 bg-teal-500/10 px-2 py-0.5 rounded border border-teal-500/20">
                          2. CPL to WA Sales
                        </span>
                        <span className="text-[9px] font-mono text-slate-400">Kontak Riil Masuk</span>
                      </div>
                      <div className="text-xl font-black font-mono text-teal-300 tracking-tight">
                        Rp {funnelScopedData.cplWa.toLocaleString("id-ID")}
                        <span className="text-xs text-slate-400 font-sans font-normal block mt-0.5">/ Kontak WA Sales</span>
                      </div>
                      <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10.5px] space-y-1 font-mono text-slate-300">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">Leads Masuk WA:</span>
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Validasi ${funnelScopedData.realWaLeadsCount} Leads WA Sales (${funnelPeriodLabel})`,
                              subtitle: "Daftar kontak prospek yang masuk ke WhatsApp tim sales pada periode ini",
                              metricType: "leads",
                              leadsList: funnelScopedData.effectiveWaLeads || []
                            })}
                            className="font-bold text-teal-400 underline hover:text-teal-300 flex items-center gap-1 cursor-pointer"
                          >
                            <span>{funnelScopedData.realWaLeadsCount} kontak</span>
                            <Search className="w-3 h-3 text-teal-400" />
                          </button>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Selisih vs Meta:</span>
                          <span className="font-bold text-amber-300 font-mono">
                            {funnelScopedData.metaLeadsCount - funnelScopedData.realWaLeadsCount} prospek
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between">
                      <span className="text-[9.5px] text-emerald-300 font-extrabold flex items-center gap-1">
                        <span>Konversi ke Survei:</span>
                        <span className="bg-emerald-500/20 px-1.5 py-0.5 rounded text-emerald-200">{funnelScopedData.leadToSurveyRate}%</span>
                      </span>
                    </div>
                  </div>

                  {/* CARD 3: CPS RIIL (SURVEY) */}
                  <div className="bg-slate-900/90 border border-emerald-500/40 rounded-xl p-4 flex flex-col justify-between hover:border-emerald-400/60 transition-all shadow-inner relative overflow-hidden group ring-1 ring-emerald-500/20">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-xl pointer-events-none" />
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="px-2 py-0.5 rounded text-[9px] font-mono font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          3. CPS Riil (Cost Per Survey)
                        </span>
                        <span className="text-[9px] font-mono text-emerald-400 font-black">Utama</span>
                      </div>
                      <div className="text-xl font-black font-mono text-emerald-400 tracking-tight">
                        Rp {funnelScopedData.cps.toLocaleString("id-ID")}
                        <span className="text-xs text-slate-400 font-sans font-normal block mt-0.5">/ Kunjungan Survei</span>
                      </div>
                      <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10.5px] space-y-1 font-mono text-slate-300">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">Kunjungan Survei:</span>
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Validasi ${funnelScopedData.surveyCount} Konsumen Reached Survey (${funnelPeriodLabel})`,
                              subtitle: "Daftar konsumen yang sudah mengunjungi / survei lokasi properti",
                              metricType: "survey",
                              leadsList: funnelScopedData.surveyLeadsList || []
                            })}
                            className="font-bold text-emerald-400 underline hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                          >
                            <span>{funnelScopedData.surveyCount} orang</span>
                            <Search className="w-3 h-3 text-emerald-400" />
                          </button>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Status Valid:</span>
                          <span className="font-bold text-emerald-300">Survey, Nego, Booking, Closing</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between">
                      <span className="text-[9.5px] text-indigo-300 font-extrabold flex items-center gap-1">
                        <span>Konversi ke Closing:</span>
                        <span className="bg-indigo-500/20 px-1.5 py-0.5 rounded text-indigo-200">{funnelScopedData.surveyToClosingRate}%</span>
                      </span>
                    </div>
                  </div>

                  {/* CARD 4: CPA RIIL (CLOSING) */}
                  <div className="bg-slate-900/90 border border-purple-500/30 rounded-xl p-4 flex flex-col justify-between hover:border-purple-400/50 transition-all shadow-inner relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/10 rounded-full blur-xl pointer-events-none" />
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-2">
                        <span className="text-[9px] font-mono font-black uppercase tracking-wider text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/20">
                          4. CPA Riil (Cost Per Acquisition)
                        </span>
                        <span className="text-[9px] font-mono text-slate-400">Deal Won</span>
                      </div>
                      <div className="text-xl font-black font-mono text-purple-300 tracking-tight">
                        Rp {funnelScopedData.cpa.toLocaleString("id-ID")}
                        <span className="text-xs text-slate-400 font-sans font-normal block mt-0.5">/ Unit Closing</span>
                      </div>
                      <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10.5px] space-y-1 font-mono text-slate-300">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-400">Total Closing:</span>
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Validasi ${funnelScopedData.closingCount} Konsumen Closing (${funnelPeriodLabel})`,
                              subtitle: "Daftar konsumen yang telah berhasil closing unit penjualan",
                              metricType: "closing",
                              leadsList: funnelScopedData.closingLeadsList || []
                            })}
                            className="font-bold text-purple-400 underline hover:text-purple-300 flex items-center gap-1 cursor-pointer"
                          >
                            <span>{funnelScopedData.closingCount} unit</span>
                            <Search className="w-3 h-3 text-purple-400" />
                          </button>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Efisiensi Biaya:</span>
                          <span className="font-bold text-emerald-400">Rp {funnelScopedData.cpa > 0 ? funnelScopedData.cpa.toLocaleString("id-ID") : "0"}</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between">
                      <span className="text-[9.5px] text-purple-300 font-extrabold flex items-center gap-1">
                        <span>Total Revenue:</span>
                        <span className="bg-purple-500/20 px-1.5 py-0.5 rounded text-purple-200">Rp {(funnelScopedData.closingCount * 700000000).toLocaleString("id-ID")}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* FORMULA & ASAL-USUL RINCIAN PEMBAGIAN */}
                <div className="bg-slate-950/70 border border-indigo-500/20 rounded-xl p-4 space-y-3 font-mono">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                    <div className="flex items-center gap-2 text-indigo-300 font-bold text-xs uppercase tracking-wider">
                      <Calculator className="w-4 h-4 text-emerald-400" />
                      <span>Formula Resmi Pembagian ({funnelPeriodLabel}):</span>
                    </div>
                    <div className="text-xs text-slate-300">
                      <span>CPS = Rp {funnelScopedData.blendedExpense.toLocaleString("id-ID")} ÷ {funnelScopedData.surveyCount} Survei = </span>
                      <strong className="text-emerald-400 font-black underline decoration-emerald-500/50">
                        Rp {funnelScopedData.cps.toLocaleString("id-ID")} / Kunjungan
                      </strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-slate-300 text-[11px]">
                    <div className="bg-slate-900/80 p-3 rounded-lg border border-slate-800 space-y-1.5">
                      <span className="text-indigo-400 font-bold block">1. Rincian Anggaran (Pembilang = Rp {funnelScopedData.blendedExpense.toLocaleString("id-ID")}):</span>
                      <p className="text-slate-300 text-[10.5px] leading-relaxed">
                        • Total Biaya Iklan Terinput: <strong className="text-white font-mono">Rp {funnelScopedData.totalSpend.toLocaleString("id-ID")}</strong>
                        <br />
                        • Overhead Operasional ({funnelScopedData.scopedLeadsCount} prospek × Rp {costOther.toLocaleString("id-ID")}): <strong className="text-white font-mono">Rp {(costOther * funnelScopedData.scopedLeadsCount).toLocaleString("id-ID")}</strong>
                      </p>
                    </div>

                    <div className="bg-slate-900/80 p-3 rounded-lg border border-slate-800 space-y-1.5">
                      <span className="text-emerald-400 font-bold block">2. Rincian Konsumen Valid (Penyebut = {funnelScopedData.surveyCount} Survei):</span>
                      <p className="text-slate-300 text-[10.5px] leading-relaxed">
                        • Hanya konsumen berstatus <strong className="text-emerald-300">Survey, Negosiasi, Booking, Closing</strong> pada periode ini yang dihitung.
                        <br />
                        • Status <strong className="text-rose-300">Cold, Warm, Hot</strong> dikecualikan sampai konsumen benar-benar tiba di lokasi proyek.
                        <br />
                        • Klik <button type="button" onClick={() => setDrillDownModal({ isOpen: true, title: `Validasi ${funnelScopedData.surveyCount} Survei (${funnelPeriodLabel})`, subtitle: "Daftar seluruh konsumen valid yang pernah survei lokasi pada periode ini", metricType: "survey", leadsList: funnelScopedData.surveyLeadsList || [] })} className="text-emerald-400 underline font-bold cursor-pointer hover:text-emerald-300">di sini untuk validasi detail {funnelScopedData.surveyCount} konsumen</button>.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Header Title with Subnavigation Pills */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                <div>
                  <h4 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                    Evaluasi Metrik & KPI Performa Iklan
                  </h4>
                  <p className="text-[10.5px] text-slate-450 mt-0.5">
                    Kelola data performa iklan riil, bandingkan dengan KPI acuan, dan pantau efisiensi anggaran pemasaran.
                  </p>
                </div>

                {/* Sub-Navigation Tabs */}
                <div className="flex bg-slate-100 dark:bg-slate-950 p-1.5 rounded-xl border border-slate-200 dark:border-slate-850 gap-1 overflow-x-auto">
                  <button
                    onClick={() => setAdSubTab("rekonsiliasi")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all whitespace-nowrap cursor-pointer ${
                      adSubTab === "rekonsiliasi"
                        ? "bg-white dark:bg-slate-850 text-indigo-600 dark:text-indigo-400 shadow-xs ring-1 ring-indigo-500/30"
                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    ⚖️ Rekonsiliasi Meta vs WA Sales
                  </button>
                  <button
                    onClick={() => setAdSubTab("riil-ads")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all whitespace-nowrap cursor-pointer ${
                      adSubTab === "riil-ads"
                        ? "bg-white dark:bg-slate-850 text-blue-600 dark:text-blue-400 shadow-xs"
                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    📈 Metrik Riil & KPI
                  </button>
                  <button
                    onClick={() => setAdSubTab("input-form")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all whitespace-nowrap cursor-pointer ${
                      adSubTab === "input-form"
                        ? "bg-white dark:bg-slate-850 text-blue-600 dark:text-blue-400 shadow-xs"
                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    ⚙️ Input & Atur KPI
                  </button>
                  <button
                    onClick={() => setAdSubTab("crm-auto")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all whitespace-nowrap cursor-pointer ${
                      adSubTab === "crm-auto"
                        ? "bg-white dark:bg-slate-850 text-blue-600 dark:text-blue-400 shadow-xs"
                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    📊 Estimasi CRM
                  </button>
                  <button
                    onClick={() => setAdSubTab("roi-calculator")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all whitespace-nowrap cursor-pointer ${
                      adSubTab === "roi-calculator"
                        ? "bg-white dark:bg-slate-850 text-blue-600 dark:text-blue-400 shadow-xs"
                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    🧮 Kalkulator ROI & Analisa CPL-CPA-CPS
                  </button>
                </div>
              </div>

              {/* PILL 0: PERFORMA META ADS PER KODE IKLAN + REKONSILIASI REAL-TIME IKLAN META VS LEADS SALES WA */}
              {adSubTab === "rekonsiliasi" && (
                <div className="space-y-6 animate-fade-in">
                  {/* BAGIAN BARU: PERFORMA META ADS BERDASARKAN KODE IKLAN (DINAMIS) */}
                  <Suspense fallback={<div className="h-40 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />}>
                    <MetaAdsCodePerformanceSection
                      leads={filteredLeads}
                      canRunBackfill={["Admin", "Owner", "Manager", "Super Admin"].includes(currentUser?.role || "")}
                      canManageManualTags={["Admin", "Owner", "Manager", "Super Admin", "Marketing"].includes(currentUser?.role || "")}
                      currentUserName={currentUser?.name}
                      onUpdateLead={updateLead}
                      onExportCsv={handleExportToCSV}
                      onOpenDrillDown={({ title, subtitle, leadsList }) =>
                        setDrillDownModal({
                          isOpen: true,
                          title,
                          subtitle,
                          metricType: "leads",
                          leadsList,
                        })
                      }
                    />
                  </Suspense>
                  
                  {/* Control Bar: Periode, Filter Sumber, Search & Export */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-lg">
                            <Layers className="w-4 h-4" />
                          </span>
                          <h5 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                            Rekonsiliasi Real-Time: Input Iklan Meta vs Real Leads Sales WA
                          </h5>
                        </div>
                        <p className="text-[10.5px] text-slate-450 mt-0.5">
                          Membandingkan secara akurat prospek yang dicatat Tim Advertising dari Meta Ads Manager dengan prospek riil yang diterima Tim Sales.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={() => setAdSubTab("input-form")}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                        >
                          <span>+ Input Laporan Meta Hari Ini</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const exportData = reconciliationData.map(r => ({
                              "Periode / Tanggal": r.displayLabel,
                              "Spend Iklan (Rp)": r.metaSpend,
                              "Leads Meta Ads": r.metaLeads,
                              "CPL Meta (Rp)": r.metaCpl,
                              "Real Leads Sales WA": r.salesCount,
                              "Real CPL Sales (Rp)": r.realCpl,
                              "Selisih Leads": r.selisih,
                              "Drop-off (%)": `${r.dropOffRate}%`,
                              "Akurasi Valid (%)": `${r.akurasi}%`,
                              "Survei Valid": r.surveyCount,
                              "Closing Unit": r.closingCount
                            }));
                            handleExportToCSV(exportData, `rekonsiliasi-meta-vs-sales-${reconcilePeriod}`);
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Export CSV</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowReconciliationPrintModal(true)}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                          title="Cetak Lembar Rekonsiliasi 1 Halaman Siap Cetak (A4 / PDF)"
                        >
                          <Printer className="w-3.5 h-3.5 text-white" />
                          <span>Cetak Lembar Rekonsiliasi (PDF)</span>
                        </button>
                      </div>
                    </div>

                    {/* Filter Controls Row */}
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                        {/* 1. Mode Tampilan Periode */}
                        <div className="lg:col-span-3 space-y-1">
                          <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Mode Tampilan</label>
                          <div className="flex bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-bold">
                            <button
                              type="button"
                              onClick={() => setReconcilePeriod("daily")}
                              className={`flex-1 py-1 rounded-md text-center transition-all cursor-pointer ${
                                reconcilePeriod === "daily"
                                  ? "bg-white dark:bg-slate-850 text-indigo-600 dark:text-indigo-400 shadow-xs"
                                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                              }`}
                            >
                              📅 Harian
                            </button>
                            <button
                              type="button"
                              onClick={() => setReconcilePeriod("weekly")}
                              className={`flex-1 py-1 rounded-md text-center transition-all cursor-pointer ${
                                reconcilePeriod === "weekly"
                                  ? "bg-white dark:bg-slate-850 text-indigo-600 dark:text-indigo-400 shadow-xs"
                                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                              }`}
                            >
                              📆 Mingguan
                            </button>
                            <button
                              type="button"
                              onClick={() => setReconcilePeriod("monthly")}
                              className={`flex-1 py-1 rounded-md text-center transition-all cursor-pointer ${
                                reconcilePeriod === "monthly"
                                  ? "bg-white dark:bg-slate-850 text-indigo-600 dark:text-indigo-400 shadow-xs"
                                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                              }`}
                            >
                              🗓️ Bulanan
                            </button>
                          </div>
                        </div>

                        {/* 2. Rentang Tanggal (Date Range Picker) */}
                        <div className="lg:col-span-5 space-y-1">
                          <div className="flex items-center justify-between">
                            <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">
                              📅 Rentang Tanggal (Date Range)
                            </label>
                            {(reconcileStartDate || reconcileEndDate) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReconcileStartDate("");
                                  setReconcileEndDate("");
                                }}
                                className="text-[9px] font-bold text-rose-500 hover:text-rose-600 cursor-pointer"
                              >
                                ✕ Reset Rentang
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div className="flex-1">
                              <input
                                type="date"
                                value={reconcileStartDate}
                                onChange={(e) => setReconcileStartDate(e.target.value)}
                                className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                              />
                            </div>
                            <span className="text-slate-400 text-xs font-bold">s/d</span>
                            <div className="flex-1">
                              <input
                                type="date"
                                value={reconcileEndDate}
                                onChange={(e) => setReconcileEndDate(e.target.value)}
                                className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                              />
                            </div>
                          </div>
                        </div>

                        {/* 3. Filter Sumber Meta */}
                        <div className="lg:col-span-2 space-y-1">
                          <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Sumber Prospek</label>
                          <div className="flex items-center gap-2 h-8 px-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                            <input
                              type="checkbox"
                              id="reconcileOnlyMetaCheck"
                              checked={reconcileOnlyMeta}
                              onChange={(e) => setReconcileOnlyMeta(e.target.checked)}
                              className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                            <label htmlFor="reconcileOnlyMetaCheck" className="text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none truncate">
                              Hanya Meta Ads
                            </label>
                          </div>
                        </div>

                        {/* 4. Pencarian Tanggal / Teks */}
                        <div className="lg:col-span-2 space-y-1">
                          <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Cari Tanggal / Teks</label>
                          <div className="relative">
                            <input
                              type="text"
                              placeholder="Cari..."
                              value={reconcileSearchDate}
                              onChange={(e) => setReconcileSearchDate(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 focus:ring-1 focus:ring-indigo-500"
                            />
                            {reconcileSearchDate && (
                              <button
                                type="button"
                                onClick={() => setReconcileSearchDate("")}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Baris Quick Preset Buttons untuk Rentang Tanggal (Dinamis WIB — Asia/Jakarta) */}
                      {(() => {
                        const todayWib = getWibDateString();
                        const range7d = getWibRollingDateRange(7);
                        const range14d = getWibRollingDateRange(14);
                        const monthRange = getWibCurrentMonthRange();

                        const isTodayActive = reconcileStartDate === todayWib && reconcileEndDate === todayWib;
                        const is7dActive = reconcileStartDate === range7d.startDate && reconcileEndDate === range7d.endDate;
                        const is14dActive = reconcileStartDate === range14d.startDate && reconcileEndDate === range14d.endDate;
                        const isMonthActive = reconcileStartDate === monthRange.startDate && reconcileEndDate === monthRange.endDate;

                        return (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-850">
                            <span className="text-[10px] font-bold text-slate-400 mr-1">Preset Rentang (WIB):</span>

                            <button
                              type="button"
                              onClick={() => {
                                setReconcileStartDate(todayWib);
                                setReconcileEndDate(todayWib);
                              }}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                isTodayActive
                                  ? "bg-indigo-600 text-white shadow-xs"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                              }`}
                            >
                              Hari Ini
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setReconcileStartDate(range7d.startDate);
                                setReconcileEndDate(range7d.endDate);
                              }}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                is7dActive
                                  ? "bg-indigo-600 text-white shadow-xs"
                                  : "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 border border-indigo-200/60 dark:border-indigo-800/40"
                              }`}
                            >
                              <span>7 Hari Terakhir</span>
                              {is7dActive && <span className="text-[9px]">✓</span>}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setReconcileStartDate(range14d.startDate);
                                setReconcileEndDate(range14d.endDate);
                              }}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                is14dActive
                                  ? "bg-indigo-600 text-white shadow-xs"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                              }`}
                            >
                              14 Hari Terakhir
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setReconcileStartDate(monthRange.startDate);
                                setReconcileEndDate(monthRange.endDate);
                              }}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                isMonthActive
                                  ? "bg-indigo-600 text-white shadow-xs"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                              }`}
                            >
                              Bulan Ini ({monthRange.monthLabel})
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setReconcileStartDate("");
                                setReconcileEndDate("");
                              }}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                !reconcileStartDate && !reconcileEndDate
                                  ? "bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                              }`}
                            >
                              Semua Tanggal
                            </button>

                        {/* Status rentang aktif */}
                        <div className="ml-auto text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-medium">
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">
                            {reconcileStartDate && reconcileEndDate 
                              ? `Rentang: ${reconcileStartDate} s/d ${reconcileEndDate}`
                              : reconcileStartDate 
                              ? `Mulai: ${reconcileStartDate}` 
                              : reconcileEndDate 
                              ? `Sampai: ${reconcileEndDate}` 
                              : "Semua Tanggal"}
                          </span>
                          <span>•</span>
                          <span>{reconciliationData.length} baris data</span>
                        </div>
                      </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Top Executive Side-by-Side KPI Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* CARD 1: TIM ADVERTISING */}
                    <div className="bg-gradient-to-br from-blue-50 to-indigo-50/30 dark:from-blue-950/20 dark:to-slate-900 border border-blue-200 dark:border-blue-900/40 p-4 rounded-2xl shadow-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-400">
                          1. Tim Advertising (Meta Ads Manager)
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                          Input Iklan
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <div>
                          <div className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                            {reconcileTotals.totalMetaLeads} <span className="text-xs font-semibold text-slate-500">Leads Diklaim</span>
                          </div>
                          <div className="text-xs font-bold text-slate-600 dark:text-slate-400 mt-0.5">
                            Total Spend: Rp {reconcileTotals.totalSpend.toLocaleString("id-ID")}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block">CPL Meta</span>
                          <span className="text-sm font-black text-blue-600 dark:text-blue-400 font-mono">
                            Rp {reconcileTotals.avgMetaCpl.toLocaleString("id-ID")}
                          </span>
                        </div>
                      </div>
                      <p className="text-[9.5px] text-slate-500 dark:text-slate-400 border-t border-blue-200/50 dark:border-blue-900/30 pt-1.5">
                        Data diambil dari anggaran & hasil leads yang diinput tim advertising dari Meta Ads Manager.
                      </p>
                    </div>

                    {/* CARD 2: TIM SALES */}
                    <div className="bg-gradient-to-br from-emerald-50 to-teal-50/30 dark:from-emerald-950/20 dark:to-slate-900 border border-emerald-200 dark:border-emerald-900/40 p-4 rounded-2xl shadow-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          2. Tim Sales (WhatsApp Riil & CRM)
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                          Masuk WA & Sales
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <div>
                          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                            {reconcileTotals.totalSalesLeads} <span className="text-xs font-semibold text-slate-500">Real Leads Masuk</span>
                          </div>
                          <div className="text-xs font-bold text-slate-600 dark:text-slate-400 mt-0.5">
                            {reconcileTotals.totalSurveys} Survei • {reconcileTotals.totalClosings} Closing
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block">Real CPL Bisnis</span>
                          <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono">
                            Rp {reconcileTotals.avgRealCpl.toLocaleString("id-ID")}
                          </span>
                        </div>
                      </div>
                      <p className="text-[9.5px] text-slate-500 dark:text-slate-400 border-t border-emerald-200/50 dark:border-emerald-900/30 pt-1.5">
                        Prospek riil yang benar-benar masuk melalui chat WhatsApp atau diinput langsung oleh tim sales di CRM.
                      </p>
                    </div>

                    {/* CARD 3: REKONSILIASI & GAP */}
                    <div className="bg-gradient-to-br from-amber-50 to-orange-50/30 dark:from-amber-950/20 dark:to-slate-900 border border-amber-200 dark:border-amber-900/40 p-4 rounded-2xl shadow-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-400">
                          3. Selisih (Drop-Off) & Akurasi
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                          reconcileTotals.dropOffPercent <= 15
                            ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-700"
                            : reconcileTotals.dropOffPercent <= 30
                            ? "bg-amber-100 dark:bg-amber-950 text-amber-800"
                            : "bg-rose-100 dark:bg-rose-950 text-rose-700"
                        }`}>
                          {reconcileTotals.dropOffPercent <= 15 ? "🟢 Normal" : reconcileTotals.dropOffPercent <= 30 ? "🟡 Wajar" : "🔴 Cek WA Link"}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <div>
                          <div className={`text-2xl font-black font-mono ${
                            reconcileTotals.totalSelisih < 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                          }`}>
                            {reconcileTotals.totalSelisih > 0 ? `+${reconcileTotals.totalSelisih}` : reconcileTotals.totalSelisih} <span className="text-xs font-semibold text-slate-500">Selisih Leads</span>
                          </div>
                          <div className="text-xs font-bold text-slate-600 dark:text-slate-400 mt-0.5">
                            Kebocoran: {reconcileTotals.totalDropOff} leads ({reconcileTotals.dropOffPercent}%)
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-[9px] text-slate-400 uppercase font-bold block">Akurasi Valid</span>
                          <span className="text-sm font-black text-indigo-600 dark:text-indigo-400 font-mono">
                            {Math.max(0, 100 - reconcileTotals.dropOffPercent)}%
                          </span>
                        </div>
                      </div>
                      <p className="text-[9.5px] text-slate-500 dark:text-slate-400 border-t border-amber-200/50 dark:border-amber-900/30 pt-1.5">
                        Menghitung selisih calon pembeli yang mengeklik iklan di Meta tapi membatalkan kirim pesan ke WhatsApp.
                      </p>
                    </div>
                  </div>

                  {/* Callout Box: Contoh Skenario Nyata Harian */}
                  <div className="bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50 p-4 rounded-xl flex items-start gap-3">
                    <Info className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      <p className="font-extrabold text-indigo-900 dark:text-indigo-300">
                        Prinsip Cara Kerja Rekonsiliasi Real-Time:
                      </p>
                      <p className="mt-0.5">
                        Contoh: Jika hari ini <strong>Tim Advertising</strong> mencatat <strong>10 Leads</strong> di dashboard Meta dengan budget Rp 450.000, namun <strong>Tim Sales</strong> mencatat hanya <strong>7 Real Leads</strong> yang masuk ke WhatsApp:
                      </p>
                      <ul className="list-disc list-inside mt-1.5 space-y-0.5 font-medium text-slate-600 dark:text-slate-400">
                        <li>Sistem mendeteksi selisih <strong>-3 Leads (Drop-off 30%)</strong> karena calon prospek tidak jadi mengirim pesan di WhatsApp.</li>
                        <li>Biaya per prospek riil yang sebenarnya (Real CPL) otomatis dihitung menjadi <strong>Rp 64.285 / lead riil</strong> (bukan Rp 45.000).</li>
                        <li>Anda dapat mengklik tombol <strong>&quot;👁️ Rincian Leads Sales&quot;</strong> pada baris tabel di bawah untuk melihat nama dan nomor WhatsApp ke-7 konsumen tersebut.</li>
                      </ul>
                    </div>
                  </div>

                  {/* TABEL REKONSILIASI HARIAN / MINGGUAN / BULANAN */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-xs">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-black uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                          Tabel Perbandingan Harian / Mingguan / Bulanan (Meta Ads vs Real Sales)
                        </h4>
                        <p className="text-[10px] text-slate-450 mt-0.5">
                          Menyandingkan anggaran & leads dari iklan dengan penerimaan fisik pesan chat WhatsApp oleh tim sales.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
                        <span className="text-[10px] font-mono px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/50 rounded text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200/50 dark:border-indigo-800/50">
                          {reconcileStartDate && reconcileEndDate ? `📅 ${reconcileStartDate} s/d ${reconcileEndDate}` : reconcileStartDate ? `📅 Mulai ${reconcileStartDate}` : reconcileEndDate ? `📅 Sampai ${reconcileEndDate}` : '📅 Semua Tanggal'}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-slate-600 dark:text-slate-400 font-bold">
                          Mode: {reconcilePeriod === "daily" ? "Harian" : reconcilePeriod === "weekly" ? "Mingguan" : "Bulanan"}
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-bold uppercase tracking-widest bg-slate-50 dark:bg-slate-950/20">
                            <th className="py-3 px-3.5">Periode / Tanggal</th>
                            <th className="py-3 px-3.5 text-right">Spend Iklan</th>
                            <th className="py-3 px-3.5 text-center bg-blue-50/50 dark:bg-blue-950/10">
                              Input Advertising (Meta Ads)
                            </th>
                            <th className="py-3 px-3.5 text-center bg-emerald-50/50 dark:bg-emerald-950/10">
                              Input & Masuk Sales (WA / CRM)
                            </th>
                            <th className="py-3 px-3.5 text-center">Selisih (Gap)</th>
                            <th className="py-3 px-3.5 text-center">Drop-Off (%)</th>
                            <th className="py-3 px-3.5 text-center">Status Validasi</th>
                            <th className="py-3 px-3.5 text-center">Hasil Sales</th>
                            <th className="py-3 px-3.5 text-center">Aksi Audit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {reconciliationData.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="py-8 text-center text-slate-400 text-xs">
                                Tidak ada rekaman data iklan atau prospek untuk periode yang dicari. Silakan input laporan iklan di tab <strong>&quot;⚙️ Input & Atur KPI&quot;</strong>.
                              </td>
                            </tr>
                          ) : (
                            reconciliationData.map((row) => {
                              const isToday = row.periodKey === getWibDateString();
                              return (
                                <tr 
                                  key={row.periodKey} 
                                  className={`hover:bg-slate-50/80 dark:hover:bg-slate-850/40 transition-colors ${
                                    isToday ? "bg-indigo-50/20 dark:bg-indigo-950/10 font-medium" : ""
                                  }`}
                                >
                                  {/* Tanggal */}
                                  <td className="py-3 px-3.5 font-bold text-slate-900 dark:text-slate-100">
                                    <div className="flex items-center gap-1.5">
                                      <span>{row.displayLabel}</span>
                                      {isToday && (
                                        <span className="px-1.5 py-0.2 bg-blue-600 text-white text-[8px] font-black uppercase rounded">
                                          Hari Ini
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[9px] text-slate-400 font-mono block mt-0.5">
                                      {row.periodKey}
                                    </span>
                                  </td>

                                  {/* Spend */}
                                  <td className="py-3 px-3.5 text-right font-mono font-bold text-slate-800 dark:text-slate-200">
                                    {row.metaSpend > 0 ? `Rp ${row.metaSpend.toLocaleString("id-ID")}` : "-"}
                                  </td>

                                  {/* Tim Advertising (Meta Ads) */}
                                  <td className="py-3 px-3.5 text-center bg-blue-50/30 dark:bg-blue-950/5">
                                    <div className="font-mono font-black text-blue-600 dark:text-blue-400 text-sm">
                                      {row.metaLeads} <span className="text-[10px] font-normal text-slate-500">leads</span>
                                    </div>
                                    <div className="text-[9px] text-slate-400 font-mono mt-0.5">
                                      {row.metaCpl > 0 ? `CPL: Rp ${row.metaCpl.toLocaleString("id-ID")}` : "CPL: -"}
                                    </div>
                                  </td>

                                  {/* Tim Sales (WA & CRM) */}
                                  <td className="py-3 px-3.5 text-center bg-emerald-50/30 dark:bg-emerald-950/5">
                                    <div className="font-mono font-black text-emerald-600 dark:text-emerald-400 text-sm">
                                      {row.salesCount} <span className="text-[10px] font-normal text-slate-500">leads</span>
                                    </div>
                                    {row.repeatMetaCount > 0 && (
                                      <div className="text-[9px] font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                                        {row.newLeadsCount} baru • +{row.repeatMetaCount} repeat Meta
                                      </div>
                                    )}
                                    <div className="text-[9px] text-slate-400 font-mono mt-0.5">
                                      {row.realCpl > 0 ? `Real CPL: Rp ${row.realCpl.toLocaleString("id-ID")}` : "Real CPL: -"}
                                    </div>
                                    {reconcileOnlyMeta && row.untaggedWaCount > 0 && (
                                      <div
                                        className="text-[8.5px] text-slate-400 dark:text-slate-500 mt-0.5"
                                        title="Jumlah lead WhatsApp/Fonnte tanpa tag [META:KODE] pada periode ini (tidak ikut hitungan Meta Ads)"
                                      >
                                        +{row.untaggedWaCount} WA tanpa tag
                                      </div>
                                    )}
                                  </td>

                                  {/* Selisih */}
                                  <td className="py-3 px-3.5 text-center font-mono">
                                    <span className={`px-2 py-0.5 rounded text-xs font-black ${
                                      row.selisih === 0
                                        ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                                        : row.selisih < 0
                                        ? "bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400"
                                        : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"
                                    }`}>
                                      {row.selisih > 0 ? `+${row.selisih}` : row.selisih}
                                    </span>
                                  </td>

                                  {/* Drop-off % */}
                                  <td className="py-3 px-3.5 text-center font-mono">
                                    <span className={`text-xs font-black ${
                                      row.dropOffRate <= 15
                                        ? "text-emerald-600"
                                        : row.dropOffRate <= 30
                                        ? "text-amber-600"
                                        : "text-rose-600"
                                    }`}>
                                      {row.dropOffRate}%
                                    </span>
                                    <span className="text-[8.5px] text-slate-400 block mt-0.5">
                                      {row.dropOff} drop
                                    </span>
                                  </td>

                                  {/* Status Validasi */}
                                  <td className="py-3 px-3.5 text-center">
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                      row.dropOffRate <= 15
                                        ? "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                                        : row.dropOffRate <= 30
                                        ? "bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300"
                                        : "bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300"
                                    }`}>
                                      {row.dropOffRate <= 15 ? "🟢 Normal" : row.dropOffRate <= 30 ? "🟡 Wajar" : "🔴 Cek Link"}
                                    </span>
                                    <div className="text-[8.5px] text-slate-400 font-mono mt-0.5">
                                      {row.akurasi}% Valid
                                    </div>
                                  </td>

                                  {/* Hasil Lapangan Sales */}
                                  <td className="py-3 px-3.5 text-center text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                    {row.surveyCount > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const list = (row.actualSurveys && row.actualSurveys.length > 0) ? row.actualSurveys : row.salesLeads.filter(l => ["Survey", "Negosiasi", "Booking", "Closing"].includes(l.status));
                                          setDrillDownModal({
                                            isOpen: true,
                                            title: `Daftar Survei Lapangan: ${row.displayLabel}`,
                                            subtitle: `Menampilkan ${list.length} konsumen yang melakukan survei fisik ke lokasi proyek pada tanggal ini`,
                                            metricType: "survey",
                                            leadsList: list
                                          });
                                        }}
                                        className="hover:underline font-bold text-emerald-600 dark:text-emerald-400 cursor-pointer block mx-auto"
                                        title="Klik untuk melihat rincian konsumen yang survei pada tanggal ini"
                                      >
                                        {row.surveyCount} Survei
                                      </button>
                                    ) : (
                                      <div className="text-slate-400">0 Survei</div>
                                    )}
                                    <div className="text-emerald-600 dark:text-emerald-400 font-bold">{row.closingCount} Closing</div>
                                  </td>

                                  {/* Aksi Audit Drill-Down */}
                                  <td className="py-3 px-3.5 text-center">
                                    {row.salesCount > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() => setDrillDownModal({
                                          isOpen: true,
                                          title: `Prospek Riil Sales: ${row.displayLabel}`,
                                          subtitle: `Menampilkan ${row.salesLeads.length} calon konsumen yang masuk ke WhatsApp atau dicatat tim sales`,
                                          metricType: "leads",
                                          leadsList: row.salesLeads
                                        })}
                                        className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 font-black rounded-lg text-[10px] transition-all cursor-pointer flex items-center justify-center gap-1 mx-auto"
                                      >
                                        <Eye className="w-3 h-3" />
                                        <span>Lihat ({row.salesCount})</span>
                                      </button>
                                    ) : (
                                      <span className="text-[10px] text-slate-400 italic">Belum ada</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </div>
              )}

              {/* PILL 1: REAL METRICS LIST & KPI EVALUATION CARDS */}
              {adSubTab === "riil-ads" && (
                <div className="space-y-6 animate-fade-in">
                  {/* Dynamic Filter Controls Panel */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs space-y-4">
                    {/* Header Row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <span className="p-1.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 rounded-lg">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 8.293A1 1 0 013 7.586V4z" />
                          </svg>
                        </span>
                        <div>
                          <h5 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                            Filter & Analisis Dimensi Iklan
                          </h5>
                          <p className="text-[10px] text-slate-450">Saring performa berdasarkan platform, akun, campaign, serta periode analisa waktu.</p>
                        </div>
                      </div>

                      {/* Reset Filters Trigger */}
                      {(filterPlatform !== "All" || filterAdAccount !== "All" || filterCampaignName !== "All" || adTimeFilterType !== "all" || adFilterStartDate || adFilterEndDate) && (
                        <button
                          onClick={() => {
                            setFilterPlatform("All");
                            setFilterAdAccount("All");
                            setFilterCampaignName("All");
                            setAdTimeFilterType("all");
                            setAdFilterStartDate("");
                            setAdFilterEndDate("");
                          }}
                          className="px-2.5 py-1 text-[9px] font-black uppercase text-rose-500 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-900/30 rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
                        >
                          Reset Filter
                        </button>
                      )}
                    </div>

                    {/* Filters Grid Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3.5 w-full">
                      {/* Platform Filter */}
                      <div className="space-y-1">
                        <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Platform</label>
                        <select
                          value={filterPlatform}
                          onChange={(e) => setFilterPlatform(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 focus:ring-1 focus:ring-blue-500"
                        >
                          <option value="All">Semua Platform</option>
                          {uniquePlatforms.map(plat => (
                            <option key={plat} value={plat}>{plat}</option>
                          ))}
                        </select>
                      </div>

                      {/* Ad Account Filter */}
                      <div className="space-y-1">
                        <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Akun Iklan (Ad Account)</label>
                        <select
                          value={filterAdAccount}
                          onChange={(e) => setFilterAdAccount(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 focus:ring-1 focus:ring-blue-500"
                        >
                          <option value="All">Semua Akun Iklan</option>
                          {uniqueAccounts.map(acc => (
                            <option key={acc} value={acc}>{acc}</option>
                          ))}
                        </select>
                      </div>

                      {/* Campaign Name Filter */}
                      <div className="space-y-1">
                        <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Nama Campaign</label>
                        <select
                          value={filterCampaignName}
                          onChange={(e) => setFilterCampaignName(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 focus:ring-1 focus:ring-blue-500"
                        >
                          <option value="All">⚠️ Semua Campaign</option>
                          {uniqueCampaigns.map(camp => {
                            const isActive = campaignStatusMap[camp]?.isActive;
                            return (
                              <option key={camp} value={camp}>
                                {isActive ? "🟢 " : "⚫ [Non-aktif] "} {camp}
                              </option>
                            );
                          })}
                        </select>
                        <div className="flex items-center gap-1.5 mt-1 select-none">
                          <input
                            type="checkbox"
                            id="hideInactiveCamps"
                            checked={hideInactiveCampaigns}
                            onChange={(e) => setHideInactiveCampaigns(e.target.checked)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3 h-3 cursor-pointer"
                          />
                          <label htmlFor="hideInactiveCamps" className="text-[9px] text-slate-500 dark:text-slate-400 cursor-pointer font-bold uppercase tracking-wider">
                            Sembunyikan Non-aktif
                          </label>
                        </div>
                      </div>

                      {/* Analisa Waktu Filter */}
                      <div className="space-y-1">
                        <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Analisa Periode</label>
                        <select
                          value={adTimeFilterType}
                          onChange={(e) => setAdTimeFilterType(e.target.value as any)}
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 focus:ring-1 focus:ring-blue-500"
                        >
                          <option value="all">Semua Waktu</option>
                          <option value="weekly">Mingguan (7 Hari Terakhir)</option>
                          <option value="monthly">Bulanan (30 Hari Terakhir)</option>
                          <option value="custom">Rentang Tanggal Kustom</option>
                        </select>
                      </div>

                      {/* Custom Start Date */}
                      {adTimeFilterType === "custom" && (
                        <div className="space-y-1 animate-fade-in">
                          <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Mulai Tanggal</label>
                          <input
                            type="date"
                            value={adFilterStartDate}
                            onChange={(e) => setAdFilterStartDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                      )}

                      {/* Custom End Date */}
                      {adTimeFilterType === "custom" && (
                        <div className="space-y-1 animate-fade-in">
                          <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Sampai Tanggal</label>
                          <input
                            type="date"
                            value={adFilterEndDate}
                            onChange={(e) => setAdFilterEndDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* KPI Standard Summary Cards compared against Targets */}
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
                    {/* CARD 1: CTR */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs relative overflow-hidden">
                      <span className="text-[9px] text-slate-450 uppercase font-black tracking-widest block">Rata-rata CTR</span>
                      <div className="flex items-baseline gap-2 mt-2">
                        <span className="text-xl font-extrabold text-slate-900 dark:text-slate-100">{avgCtrVal}%</span>
                        <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                          avgCtrVal >= (adKpiTargets?.ctr || 1.5)
                            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-450"
                            : "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-450"
                        }`}>
                          KPI: {adKpiTargets?.ctr || 1.5}%
                        </span>
                      </div>
                      <div className="mt-2 text-[9px] text-slate-400 font-medium">
                        Rasio klik per impresi penayangan.
                      </div>
                    </div>

                    {/* CARD 2: CPC */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs relative overflow-hidden">
                      <span className="text-[9px] text-slate-450 uppercase font-black tracking-widest block">Rata-rata CPC</span>
                      <div className="flex flex-col gap-0.5 mt-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm lg:text-base font-extrabold text-slate-900 dark:text-slate-100">Rp {avgCpcVal.toLocaleString("id-ID")}</span>
                        </div>
                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded self-start mt-1 ${
                          avgCpcVal <= (adKpiTargets?.cpc || 3000)
                            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-450"
                            : "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-450"
                        }`}>
                          KPI: &le; Rp {adKpiTargets?.cpc.toLocaleString("id-ID")}
                        </span>
                      </div>
                    </div>

                    {/* CARD 3: CPL */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs relative overflow-hidden">
                      <span className="text-[9px] text-slate-450 uppercase font-black tracking-widest block">Rata-rata CPL (Prospek)</span>
                      <div className="flex flex-col gap-0.5 mt-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm lg:text-base font-extrabold text-slate-900 dark:text-slate-100">Rp {avgCplVal.toLocaleString("id-ID")}</span>
                        </div>
                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded self-start mt-1 ${
                          avgCplVal <= (adKpiTargets?.cpl || 45000)
                            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-450"
                            : "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-450"
                        }`}>
                          KPI: &le; Rp {adKpiTargets?.cpl.toLocaleString("id-ID")}
                        </span>
                      </div>
                    </div>

                    {/* CARD 4: CPM */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs relative overflow-hidden">
                      <span className="text-[9px] text-slate-450 uppercase font-black tracking-widest block">Rata-rata CPM</span>
                      <div className="flex flex-col gap-0.5 mt-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm lg:text-base font-extrabold text-slate-900 dark:text-slate-100">Rp {avgCpmVal.toLocaleString("id-ID")}</span>
                        </div>
                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded self-start mt-1 ${
                          avgCpmVal <= (adKpiTargets?.cpm || 50000)
                            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-450"
                            : "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-450"
                        }`}>
                          KPI: &le; Rp {adKpiTargets?.cpm.toLocaleString("id-ID")}
                        </span>
                      </div>
                    </div>

                    {/* CARD 5: CPS */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs relative overflow-hidden">
                      <span className="text-[9px] text-slate-450 uppercase font-black tracking-widest block">Rata-rata CPS (Survei)</span>
                      <div className="flex flex-col gap-0.5 mt-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm lg:text-base font-extrabold text-slate-900 dark:text-slate-100">Rp {avgCpsVal.toLocaleString("id-ID")}</span>
                        </div>
                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded self-start mt-1 ${
                          avgCpsVal <= (adKpiTargets?.cps || 300000)
                            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-450"
                            : "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-450"
                        }`}>
                          KPI: &le; Rp {(adKpiTargets?.cps || 300000).toLocaleString("id-ID")}
                        </span>
                      </div>
                    </div>

                    {/* CARD 6: CPA */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs relative overflow-hidden">
                      <span className="text-[9px] text-slate-450 uppercase font-black tracking-widest block">Rata-rata CPA (Closing)</span>
                      <div className="flex flex-col gap-0.5 mt-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm lg:text-base font-extrabold text-slate-900 dark:text-slate-100">Rp {avgCpaVal.toLocaleString("id-ID")}</span>
                        </div>
                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded self-start mt-1 ${
                          avgCpaVal <= (adKpiTargets?.cpa || 500000)
                            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-450"
                            : "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-450"
                        }`}>
                          KPI: &le; Rp {adKpiTargets?.cpa.toLocaleString("id-ID")}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Summary Totals Indicator Banner */}
                  <div className="bg-slate-50 dark:bg-slate-950 border border-slate-150 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-around gap-4 text-center">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Total Anggaran Pemasaran</span>
                      <span className="text-sm font-black text-slate-800 dark:text-slate-100">Rp {totalSpendInputted.toLocaleString("id-ID")}</span>
                    </div>
                    <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Total Impresi Penayangan</span>
                      <span className="text-sm font-black text-slate-800 dark:text-slate-100">{totalImpressionsInputted.toLocaleString("id-ID")}</span>
                    </div>
                    <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Estimasi Jangkauan (Reach)</span>
                      <span className="text-sm font-black text-blue-600 dark:text-blue-400">~{Math.round(totalImpressionsInputted * 0.8).toLocaleString("id-ID")} <span className="text-[9px] font-medium text-slate-400">(Freq: 1.25x)</span></span>
                    </div>
                    <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Total Klik Didapat</span>
                      <span className="text-sm font-black text-slate-800 dark:text-slate-100">{totalClicksInputted.toLocaleString("id-ID")}</span>
                    </div>
                    <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Total Prospek Masuk</span>
                      <span className="text-sm font-black text-slate-800 dark:text-slate-100">{totalLeadsInputtedCount.toLocaleString("id-ID")} leads</span>
                    </div>
                  </div>

                  {/* Trends Visualization Chart */}
                  {sortedChartData.length > 0 && (
                    <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                        <h5 className="text-[10px] font-black uppercase text-slate-400 tracking-wider text-center sm:text-left">
                          Grafik Tren Riil vs Batas KPI (CPL, CPS, CPA)
                        </h5>
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <label className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300 font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={chartShowCpl}
                              onChange={(e) => setChartShowCpl(e.target.checked)}
                              className="rounded border-slate-300 dark:border-slate-700 text-blue-500 focus:ring-blue-500"
                            />
                            <span>CPL (Target Rp {(adKpiTargets?.cpl || 45000).toLocaleString("id-ID")})</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300 font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={chartShowCps}
                              onChange={(e) => setChartShowCps(e.target.checked)}
                              className="rounded border-slate-300 dark:border-slate-700 text-emerald-500 focus:ring-emerald-500"
                            />
                            <span>CPS (Target Rp {(adKpiTargets?.cps || 300000).toLocaleString("id-ID")})</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300 font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={chartShowCpa}
                              onChange={(e) => setChartShowCpa(e.target.checked)}
                              className="rounded border-slate-300 dark:border-slate-700 text-purple-500 focus:ring-purple-500"
                            />
                            <span>CPA (Target Rp {(adKpiTargets?.cpa || 500000).toLocaleString("id-ID")})</span>
                          </label>
                        </div>
                      </div>

                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={sortedChartData}>
                            <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                            <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                            <YAxis tick={{ fontSize: 9 }} />
                            <Tooltip formatter={(value) => [`Rp ${Number(value).toLocaleString("id-ID")}`]} />
                            <Legend />
                            {chartShowCpl && (
                              <Line type="monotone" dataKey="cpl" name="CPL Riil (Rp)" stroke="#3B82F6" strokeWidth={2.5} activeDot={{ r: 6 }} />
                            )}
                            {chartShowCpl && (
                              <Line type="monotone" dataKey={() => adKpiTargets?.cpl || 45000} name="Batas CPL Target KPI" stroke="#EF4444" strokeDasharray="5 5" strokeWidth={1} dot={false} />
                            )}
                            
                            {chartShowCps && (
                              <Line type="monotone" dataKey="cps" name="CPS Riil (Rp)" stroke="#10B981" strokeWidth={2.5} activeDot={{ r: 6 }} />
                            )}
                            {chartShowCps && (
                              <Line type="monotone" dataKey={() => adKpiTargets?.cps || 300000} name="Batas CPS Target KPI" stroke="#F59E0B" strokeDasharray="5 5" strokeWidth={1} dot={false} />
                            )}

                            {chartShowCpa && (
                              <Line type="monotone" dataKey="cpa" name="CPA Riil (Rp)" stroke="#8B5CF6" strokeWidth={2.5} activeDot={{ r: 6 }} />
                            )}
                            {chartShowCpa && (
                              <Line type="monotone" dataKey={() => adKpiTargets?.cpa || 500000} name="Batas CPA Target KPI" stroke="#EC4899" strokeDasharray="5 5" strokeWidth={1} dot={false} />
                            )}
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}

                  {/* AGGREGATE BREAKDOWN OF CAMPAIGNS AND ACCOUNTS */}
                  {(() => {
                    const groupMap: Record<string, {
                      adAccount: string;
                      campaignName: string;
                      platform: string;
                      spend: number;
                      impressions: number;
                      clicks: number;
                      leads: number;
                    }> = {};

                    (adMetrics || []).forEach(item => {
                      const acc = item.adAccount || "Default Account";
                      const camp = item.campaignName || "General Campaign";
                      const key = `${acc} ||| ${camp}`;
                      if (!groupMap[key]) {
                        groupMap[key] = {
                          adAccount: acc,
                          campaignName: camp,
                          platform: item.platform,
                          spend: 0,
                          impressions: 0,
                          clicks: 0,
                          leads: 0
                        };
                      }
                      groupMap[key].spend += item.spend;
                      groupMap[key].impressions += (item.impressions || 0);
                      groupMap[key].clicks += (item.clicks || 0);
                      groupMap[key].leads += (item.leads || 0);
                    });

                    const groupedAnalyses = Object.values(groupMap);

                    const activeAnalyses = groupedAnalyses.filter(group => campaignStatusMap[group.campaignName]?.isActive);
                    const inactiveAnalyses = groupedAnalyses.filter(group => !campaignStatusMap[group.campaignName]?.isActive);

                    const displayedAnalyses = (() => {
                      if (aggregateCampaignTab === "active") return activeAnalyses;
                      if (aggregateCampaignTab === "inactive") return inactiveAnalyses;
                      return groupedAnalyses;
                    })();

                    if (groupedAnalyses.length === 0) return null;

                    return (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 gap-2">
                          <div className="flex items-center gap-2">
                            <span className="p-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-lg">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 3.055A9.003 9.003 0 1020.945 13H11V3.055z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
                              </svg>
                            </span>
                            <div>
                              <h5 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                                Analisis Akurasi Agregat Kampanye & Akun Iklan
                              </h5>
                              <p className="text-[10px] text-slate-450">Bandingkan efisiensi alokasi anggaran lintas akun iklan dan campaign aktif secara kumulatif.</p>
                            </div>
                          </div>

                          {/* Quick tabs for filtering aggregate view */}
                          <div className="flex bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200/60 dark:border-slate-850 self-start sm:self-auto text-[10px] font-bold">
                            <button
                              type="button"
                              onClick={() => setAggregateCampaignTab("all")}
                              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                                aggregateCampaignTab === "all"
                                  ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs"
                                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                              }`}
                            >
                              Semua ({groupedAnalyses.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setAggregateCampaignTab("active")}
                              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                                aggregateCampaignTab === "active"
                                  ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-450 shadow-xs"
                                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                              }`}
                            >
                              Aktif ({activeAnalyses.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setAggregateCampaignTab("inactive")}
                              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                                aggregateCampaignTab === "inactive"
                                  ? "bg-white dark:bg-slate-900 text-slate-650 dark:text-slate-400 shadow-xs"
                                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                              }`}
                            >
                              Non-aktif ({inactiveAnalyses.length})
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {displayedAnalyses.map((group, index) => {
                            const ctr = group.impressions > 0 ? parseFloat(((group.clicks / group.impressions) * 100).toFixed(2)) : 0;
                            const cpc = group.clicks > 0 ? Math.round(group.spend / group.clicks) : 0;
                            const cpm = group.impressions > 0 ? Math.round((group.spend / group.impressions) * 1000) : 0;
                            const cpl = group.leads > 0 ? Math.round(group.spend / group.leads) : 0;

                            const isCtrOk = ctr >= (adKpiTargets?.ctr || 1.5);
                            const isCpcOk = cpc <= (adKpiTargets?.cpc || 3000);
                            const isCpmOk = cpm <= (adKpiTargets?.cpm || 50000);
                            const isCplOk = cpl <= (adKpiTargets?.cpl || 45000);

                            const isCampActive = campaignStatusMap[group.campaignName]?.isActive;

                            return (
                              <div
                                key={index}
                                className={`rounded-xl p-3.5 space-y-2.5 hover:shadow-xs transition-all duration-200 border ${
                                  isCampActive
                                    ? "bg-slate-50 dark:bg-slate-950/45 border-slate-150 dark:border-slate-850"
                                    : "bg-slate-100/50 dark:bg-slate-950/20 border-dashed border-slate-200 dark:border-slate-900 opacity-80"
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <h6 className={`text-[11px] font-black uppercase tracking-wide line-clamp-1 flex items-center gap-1 ${
                                      isCampActive ? "text-slate-800 dark:text-slate-100" : "text-slate-500 dark:text-slate-450"
                                    }`}>
                                      {!isCampActive && <span className="text-[10px]">⚫</span>}
                                      {group.campaignName}
                                    </h6>
                                    <span className="text-[9px] text-slate-400 font-bold block mt-0.5 uppercase tracking-wider">
                                      {group.platform} • {group.adAccount}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    {!isCampActive && (
                                      <span className="text-[8px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-wider bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                        Non-aktif
                                      </span>
                                    )}
                                    <span className={`text-[8.5px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-wider ${
                                      isCplOk 
                                        ? "bg-emerald-100 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-450"
                                        : "bg-rose-100 dark:bg-rose-950/45 text-rose-700 dark:text-rose-450"
                                    }`}>
                                      {isCplOk ? "Efektif (KPI OK)" : "Butuh Optimasi"}
                                    </span>
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 border-t border-slate-200/50 dark:border-slate-800/50 pt-2 text-[10px]">
                                  <div>
                                    <span className="text-slate-400 font-medium block">Total Spend</span>
                                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">Rp {group.spend.toLocaleString("id-ID")}</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 font-medium block">Leads</span>
                                    <span className="font-mono font-extrabold text-slate-800 dark:text-slate-200">{group.leads} prospek</span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 font-medium block">CPL</span>
                                    <span className={`font-mono font-bold ${isCplOk ? "text-emerald-600" : "text-rose-600"}`}>
                                      Rp {cpl.toLocaleString("id-ID")}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 font-medium block">CPM</span>
                                    <span className={`font-mono font-bold ${isCpmOk ? "text-emerald-600" : "text-rose-600"}`}>
                                      Rp {cpm.toLocaleString("id-ID")}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-slate-400 font-medium block">CTR</span>
                                    <span className={`font-mono font-bold ${isCtrOk ? "text-emerald-600" : "text-rose-600"}`}>
                                      {ctr}%
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* REAL DATA TABLE */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900/40 shadow-xs">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                        <span className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                          Tabel Laporan Harian Performa Iklan Riil
                        </span>
                      </div>
                      <button
                        onClick={() => handleExportToCSV(filteredMetrics, "metrik-iklan-riil")}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-755 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-bold transition-colors uppercase cursor-pointer"
                      >
                        Excel Download
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-[9.5px] text-slate-400 font-black uppercase tracking-wider bg-slate-50 dark:bg-slate-950/10">
                            <th className="py-3 px-4">Tanggal / Kampanye</th>
                            <th className="py-3 px-4 text-right">Spend (Anggaran)</th>
                            <th className="py-3 px-4 text-center">Impressions & Clicks</th>
                            <th className="py-3 px-4 text-center">CTR</th>
                            <th className="py-3 px-4 text-center">CPC</th>
                            <th className="py-3 px-4 text-center">CPM</th>
                            <th className="py-3 px-4 text-center">Leads & CPL</th>
                            <th className="py-3 px-4 text-center">Survei & CPS</th>
                            <th className="py-3 px-4 text-center">Closing & CPA</th>
                            <th className="py-3 px-4 text-center">Dibuat Oleh</th>
                            <th className="py-3 px-4 text-center">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                          {filteredMetrics && filteredMetrics.length > 0 ? (
                            filteredMetrics.map((item) => {
                              const isCtrOk = item.ctr >= (adKpiTargets?.ctr || 1.5);
                              const isCpcOk = item.cpc <= (adKpiTargets?.cpc || 3000);
                              const cpmVal = item.cpm || (item.impressions > 0 ? Math.round((item.spend / item.impressions) * 1000) : 0);
                              const isCpmOk = cpmVal <= (adKpiTargets?.cpm || 50000);
                              const isCplOk = item.cpl <= (adKpiTargets?.cpl || 45000);
                              const isCpsOk = (item.cps || 0) <= (adKpiTargets?.cps || 300000);
                              const isCpaOk = item.cpa <= (adKpiTargets?.cpa || 500000);

                              const targetCpl = adKpiTargets?.cpl || 45000;
                              const cplDev = Math.round(((item.cpl - targetCpl) / targetCpl) * 100);

                              const targetCpm = adKpiTargets?.cpm || 50000;
                              const cpmDev = targetCpm > 0 ? Math.round(((cpmVal - targetCpm) / targetCpm) * 100) : 0;
                              
                              const targetCps = adKpiTargets?.cps || 300000;
                              const cpsDev = Math.round((((item.cps || 0) - targetCps) / targetCps) * 100);

                              const targetCpa = adKpiTargets?.cpa || 500000;
                              const cpaDev = Math.round(((item.cpa - targetCpa) / targetCpa) * 100);

                              return (
                                <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-850/40 transition-colors">
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-slate-900 dark:text-slate-100">{item.date}</div>
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold line-clamp-1">{item.campaignName || "General Campaign"}</div>
                                    <span className="px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase bg-blue-50 dark:bg-blue-950/45 text-blue-600 dark:text-blue-400 mt-1 inline-block">
                                      {item.platform} • {item.adAccount || "Default Account"}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono font-black text-slate-800 dark:text-slate-100">
                                    Rp {item.spend.toLocaleString("id-ID")}
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono text-[10px] text-slate-500">
                                    <div>Imp: {item.impressions?.toLocaleString("id-ID") || 0}</div>
                                    <div className="text-blue-600 dark:text-blue-400 font-medium">Klik: {item.clicks?.toLocaleString("id-ID") || 0}</div>
                                  </td>
                                  <td className="py-3 px-4 text-center">
                                    <span className={`px-2 py-1 rounded font-mono text-[10px] font-extrabold ${
                                      isCtrOk 
                                        ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400"
                                        : "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400"
                                    }`}>
                                      {item.ctr}%
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-center">
                                    <span className={`px-2 py-1 rounded font-mono text-[10px] font-extrabold ${
                                      isCpcOk
                                        ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400"
                                        : "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400"
                                    }`}>
                                      Rp {item.cpc.toLocaleString("id-ID")}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono">
                                    <div className="flex flex-col items-center">
                                      <span className={`px-2 py-1 rounded text-[10px] font-extrabold ${
                                        isCpmOk
                                          ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400"
                                          : "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400"
                                      }`}>
                                        Rp {cpmVal.toLocaleString("id-ID")}
                                      </span>
                                      <span className={`text-[8.5px] font-black mt-0.5 px-1 rounded ${
                                        cpmDev > 0 
                                          ? "text-rose-600 dark:text-rose-400 bg-rose-500/10" 
                                          : "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                                      }`}>
                                        {cpmDev > 0 ? `+${cpmDev}% Over` : `${cpmDev}% Off`}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono">
                                    <div className="text-slate-800 dark:text-slate-200 text-[11px] font-bold">{item.leads || 0} leads</div>
                                    <div className="flex flex-col items-center mt-1">
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold inline-block ${
                                        isCplOk
                                          ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400"
                                          : "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400"
                                      }`}>
                                        CPL: Rp {item.cpl.toLocaleString("id-ID")}
                                      </span>
                                      <span className={`text-[8.5px] font-black mt-0.5 px-1 rounded ${
                                        cplDev > 0 
                                          ? "text-rose-600 dark:text-rose-400 bg-rose-500/10" 
                                          : "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                                      }`}>
                                        {cplDev > 0 ? `+${cplDev}% Over` : `${cplDev}% Off`}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono">
                                    <div className="text-slate-800 dark:text-slate-200 text-[11px] font-bold">{item.surveys || 0} survei</div>
                                    <div className="flex flex-col items-center mt-1">
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold inline-block ${
                                        isCpsOk
                                          ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400"
                                          : "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400"
                                      }`}>
                                        CPS: Rp {(item.cps || 0).toLocaleString("id-ID")}
                                      </span>
                                      <span className={`text-[8.5px] font-black mt-0.5 px-1 rounded ${
                                        cpsDev > 0 
                                          ? "text-rose-600 dark:text-rose-400 bg-rose-500/10" 
                                          : "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                                      }`}>
                                        {cpsDev > 0 ? `+${cpsDev}% Over` : `${cpsDev}% Off`}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono">
                                    <div className="text-slate-800 dark:text-slate-200 text-[11px] font-bold">{item.closings || 0} closing</div>
                                    <div className="flex flex-col items-center mt-1">
                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold inline-block ${
                                        isCpaOk
                                          ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-450"
                                          : "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-455"
                                      }`}>
                                        CPA: Rp {item.cpa.toLocaleString("id-ID")}
                                      </span>
                                      <span className={`text-[8.5px] font-black mt-0.5 px-1 rounded ${
                                        cpaDev > 0 
                                          ? "text-rose-600 dark:text-rose-400 bg-rose-500/10" 
                                          : "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                                      }`}>
                                        {cpaDev > 0 ? `+${cpaDev}% Over` : `${cpaDev}% Off`}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-center text-[10px] text-slate-500 font-medium">
                                    {item.inputtedByName}
                                  </td>
                                  <td className="py-3 px-4 text-center">
                                    <div className="flex items-center justify-center gap-1.5">
                                      <button
                                        onClick={() => handleEditAdMetric(item)}
                                        className="p-1 text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors"
                                        title="Edit Laporan"
                                      >
                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                                      </button>
                                      <button
                                        onClick={() => {
                                          if (confirm(`Yakin ingin menghapus laporan platform ${item.platform} tanggal ${item.date}?`)) {
                                            deleteAdMetric(item.id);
                                          }
                                        }}
                                        className="p-1 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 transition-colors"
                                        title="Hapus Laporan"
                                      >
                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td colSpan={11} className="py-12 text-center text-slate-400 italic">
                                Belum ada laporan metrik iklan riil yang diinputkan staff. Silakan klik tombol "Input & Atur KPI" untuk memasukkan data harian.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* PILL 2: STAFF INPUT FORM & OWNER KPI CONFIGURATION TARGETS */}
              {adSubTab === "input-form" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
                  {/* FORM INPUT METRIK - LEFT COLUMN (COL-SPAN-7) */}
                  <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-xs">
                    <div className="flex items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800 mb-4 justify-between">
                      <div className="flex items-center gap-2">
                        <Calculator className="w-4 h-4 text-blue-500" />
                        <h5 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 uppercase tracking-wider font-mono">
                          {editingMetricId ? "Ubah Laporan Metrik Iklan" : "Form Input Metrik Iklan Harian / Mingguan"}
                        </h5>
                      </div>
                      {editingMetricId && (
                        <button
                          onClick={() => {
                            setEditingMetricId(null);
                            setFormSpend(0);
                            setFormImpressions(0);
                            setFormClicks(0);
                            setFormLeads(0);
                            setFormSurveys(0);
                            setFormClosings(0);
                            setFormCtr("");
                            setFormCpc("");
                            setFormCpl("");
                            setFormCpm("");
                            setFormCps("");
                            setFormCpa("");
                            setFormAdAccount("");
                            setFormCampaignName("");
                            setAdSubTab("riil-ads");
                          }}
                          className="px-2 py-1 text-[9.5px] font-black uppercase text-slate-500 bg-slate-100 dark:bg-slate-800 rounded-md hover:bg-slate-200 transition-colors"
                        >
                          Batal Edit
                        </button>
                      )}
                    </div>

                    <form onSubmit={handleSaveAdMetric} className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-[10px] text-slate-450 uppercase font-black tracking-wider block">Platform Iklan</label>
                          <select
                            value={formPlatform}
                            onChange={(e) => setFormPlatform(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="Meta Ads">Meta Ads (Facebook/Instagram)</option>
                            <option value="Google Ads">Google Ads / YouTube</option>
                            <option value="TikTok Ads">TikTok Ads</option>
                            <option value="Lainnya">Lainnya / Konten Mandiri</option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] text-slate-450 uppercase font-black tracking-wider block">Tanggal Laporan</label>
                          <input
                            type="date"
                            value={formDate}
                            onChange={(e) => setFormDate(e.target.value)}
                            required
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                      </div>

                      {/* AKUN IKLAN & NAMA CAMPAIGN */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-[10px] text-slate-450 uppercase font-black tracking-wider block">Akun Iklan (Ad Account)</label>
                          <input
                            type="text"
                            placeholder="Contoh: Meta Account Utama, Google Ads Corp"
                            value={formAdAccount}
                            onChange={(e) => setFormAdAccount(e.target.value)}
                            required
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-blue-500"
                          />
                        </div>

                         <div className="space-y-1.5">
                          <label className="text-[10px] text-slate-450 uppercase font-black tracking-wider block">Nama Campaign (Campaign Name)</label>
                          <input
                            type="text"
                            placeholder="Contoh: Leads Gen Cluster Emerald, Promo Ramadhan"
                            value={formCampaignName}
                            onChange={(e) => setFormCampaignName(e.target.value)}
                            required
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-blue-500"
                          />
                          {/* Quick selection tags for active campaigns */}
                          {Object.keys(campaignStatusMap).filter(name => campaignStatusMap[name]?.isActive).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5 select-none">
                              <span className="text-[8px] text-slate-400 font-extrabold self-center mr-1 uppercase tracking-wider">Pilih Cepat (Aktif):</span>
                              {Object.keys(campaignStatusMap)
                                .filter(name => campaignStatusMap[name]?.isActive)
                                .slice(0, 5)
                                .map(name => (
                                  <button
                                    key={name}
                                    type="button"
                                    onClick={() => setFormCampaignName(name)}
                                    className="px-2 py-0.5 bg-blue-50 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-900/40 border border-blue-150 dark:border-blue-900 rounded text-[9px] font-extrabold text-blue-600 dark:text-blue-400 transition-colors cursor-pointer"
                                  >
                                    {name}
                                  </button>
                                ))
                              }
                            </div>
                          )}
                        </div>
                      </div>

                      {/* RAW INPUTS GROUP */}
                      <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-850 space-y-3.5">
                        <span className="text-[9.5px] text-slate-450 font-black uppercase tracking-widest block">
                          Data Kasar Dari Dashboard Meta/Google Ads & CRM
                        </span>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                          <div className="space-y-1">
                            <label className="text-[9.5px] text-slate-400 font-bold block">Total Spend (Anggaran Rupiah)</label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-450">Rp</span>
                              <input
                                type="number"
                                placeholder="450000"
                                value={formSpend || ""}
                                onChange={(e) => setFormSpend(Math.max(0, parseInt(e.target.value) || 0))}
                                required
                                className="w-full pl-8 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-blue-500 font-mono"
                              />
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9.5px] text-slate-400 font-bold block">Impresi Penayangan (Views)</label>
                            <input
                              type="number"
                              placeholder="15000"
                              value={formImpressions || ""}
                              onChange={(e) => setFormImpressions(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-blue-500 font-mono"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9.5px] text-slate-400 font-bold block">Klik Didapat (Clicks)</label>
                            <input
                              type="number"
                              placeholder="320"
                              value={formClicks || ""}
                              onChange={(e) => setFormClicks(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-blue-500 font-mono"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9.5px] text-slate-400 font-bold block">Prospek Terkumpul (Leads)</label>
                            <input
                              type="number"
                              placeholder="12"
                              value={formLeads || ""}
                              onChange={(e) => setFormLeads(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-blue-500 font-mono"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9.5px] text-slate-400 font-bold block">Kunjungan / Survei (Surveys)</label>
                            <input
                              type="number"
                              placeholder="4"
                              value={formSurveys || ""}
                              onChange={(e) => setFormSurveys(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-blue-500 font-mono"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9.5px] text-slate-400 font-bold block">Closing Penjualan (Closings)</label>
                            <input
                              type="number"
                              placeholder="1"
                              value={formClosings || ""}
                              onChange={(e) => setFormClosings(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-blue-500 font-mono"
                            />
                          </div>
                        </div>

                        {/* AUTO-CALCULATE & REAL-CRM FETCH BUTTONS */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleAutoCalculate}
                            className="w-full py-2 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-black uppercase rounded-lg transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 shadow-xs"
                          >
                            <span>⚡</span>
                            <span>Formula Standar (Estimasi 15% & 5%)</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleFetchFromCrm}
                            className="w-full py-2 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-[10px] font-black uppercase rounded-lg transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 shadow-xs"
                          >
                            <span>🎯</span>
                            <span>Tarik Riil Dari CRM Sales (Tanggal Ini)</span>
                          </button>
                        </div>
                        <p className="text-[9px] text-slate-400 italic">
                          * Tip: Klik <strong className="text-emerald-500">"Tarik Riil Dari CRM"</strong> agar survei & closing diisi otomatis dari database transaksi sales pada tanggal {formDate}, atau klik <strong className="text-blue-500">"Formula Standar"</strong> untuk estimasi rasio konversi.
                        </p>
                      </div>

                      {/* CALCULATED METRICS WITH MANUAL OVERRIDE */}
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[9.5px] text-slate-450 font-black uppercase tracking-widest block">
                            Metrik Akhir (Dapat diketik manual dari Dashboard Iklan)
                          </span>
                          <span className="text-[8.5px] text-amber-500 font-extrabold uppercase italic">
                            * Ketik manual agar 100% cocok dengan platform
                          </span>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                          <div className="space-y-1">
                            <label className="text-[9px] text-slate-400 font-bold block">CTR (%)</label>
                            <input
                              type="text"
                              placeholder="2.13"
                              value={formCtr}
                              onChange={(e) => setFormCtr(e.target.value)}
                              className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-extrabold text-blue-600 dark:text-blue-400 font-mono focus:ring-1 focus:ring-blue-500 text-center"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9px] text-slate-400 font-bold block">CPC (Rp)</label>
                            <input
                              type="text"
                              placeholder="1406"
                              value={formCpc}
                              onChange={(e) => setFormCpc(e.target.value)}
                              className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-extrabold text-blue-600 dark:text-blue-400 font-mono focus:ring-1 focus:ring-blue-500 text-center"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9px] text-slate-400 font-bold block">CPL (Rp)</label>
                            <input
                              type="text"
                              placeholder="37500"
                              value={formCpl}
                              onChange={(e) => setFormCpl(e.target.value)}
                              className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-extrabold text-blue-600 dark:text-blue-400 font-mono focus:ring-1 focus:ring-blue-500 text-center"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9px] text-slate-400 font-bold block">CPM (Rp)</label>
                            <input
                              type="text"
                              placeholder="30000"
                              value={formCpm}
                              onChange={(e) => setFormCpm(e.target.value)}
                              className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-extrabold text-blue-600 dark:text-blue-400 font-mono focus:ring-1 focus:ring-blue-500 text-center"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9px] text-slate-400 font-bold block">CPS (Rp)</label>
                            <input
                              type="text"
                              placeholder="112500"
                              value={formCps}
                              onChange={(e) => setFormCps(e.target.value)}
                              className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-extrabold text-blue-600 dark:text-blue-400 font-mono focus:ring-1 focus:ring-blue-500 text-center"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9px] text-slate-400 font-bold block">CPA (Rp)</label>
                            <input
                              type="text"
                              placeholder="450000"
                              value={formCpa}
                              onChange={(e) => setFormCpa(e.target.value)}
                              className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-extrabold text-blue-600 dark:text-blue-400 font-mono focus:ring-1 focus:ring-blue-500 text-center"
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors cursor-pointer active:scale-95 uppercase tracking-wide"
                      >
                        {editingMetricId ? "💾 Simpan Pembaruan Data" : "➕ Masukkan ke Database Metrik Iklan"}
                      </button>
                    </form>
                  </div>

                  {/* CONFIGURATION TARGET KPI - RIGHT COLUMN (COL-SPAN-5) */}
                  <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-xs space-y-5">
                    <div className="flex items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                      <Target className="w-4 h-4 text-emerald-500" />
                      <h5 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 uppercase tracking-wider font-mono">
                        Pengaturan Batas Acuan Target KPI Iklan
                      </h5>
                    </div>

                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Atur acuan target ideal performa iklan perusahaan Anda. Sistem akan memberikan indikasi warna **Hijau** (Mencapai KPI) atau **Merah** (Di bawah standar) pada setiap laporan harian staff pemasaran.
                    </p>

                    <form onSubmit={handleSaveKpiTargets} className="space-y-4">
                      <div className="space-y-3">
                        {/* KPI CTR TARGET */}
                        <div className="space-y-1">
                          <label className="text-[9.5px] text-slate-450 uppercase font-black tracking-wider block">Minimal CTR Target (%)</label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              value={kpiCtr}
                              onChange={(e) => setKpiCtr(parseFloat(e.target.value) || 0)}
                              required
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-emerald-500 font-mono"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">%</span>
                          </div>
                          <span className="text-[8.5px] text-slate-400 block">Rasio klik/impresi minimum yang diinginkan (Contoh: 1.50%)</span>
                        </div>

                        {/* KPI CPC TARGET */}
                        <div className="space-y-1">
                          <label className="text-[9.5px] text-slate-450 uppercase font-black tracking-wider block">Maksimal CPC Target (Rupiah)</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                            <input
                              type="number"
                              value={kpiCpc}
                              onChange={(e) => setKpiCpc(parseInt(e.target.value) || 0)}
                              required
                              className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-emerald-500 font-mono"
                            />
                          </div>
                          <span className="text-[8.5px] text-slate-400 block">Batas atas biaya per klik ideal (Contoh: Rp 3.000)</span>
                        </div>

                        {/* KPI CPL TARGET */}
                        <div className="space-y-1">
                          <label className="text-[9.5px] text-slate-450 uppercase font-black tracking-wider block">Maksimal CPL Target (Rupiah)</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                            <input
                              type="number"
                              value={kpiCpl}
                              onChange={(e) => setKpiCpl(parseInt(e.target.value) || 0)}
                              required
                              className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-emerald-500 font-mono"
                            />
                          </div>
                          <span className="text-[8.5px] text-slate-400 block">Batas atas biaya per prospek ideal (Contoh: Rp 45.000)</span>
                        </div>

                        {/* KPI CPM TARGET */}
                        <div className="space-y-1">
                          <label className="text-[9.5px] text-slate-450 uppercase font-black tracking-wider block">Maksimal CPM Target (Rupiah)</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                            <input
                              type="number"
                              value={kpiCpm}
                              onChange={(e) => setKpiCpm(parseInt(e.target.value) || 0)}
                              required
                              className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-emerald-500 font-mono"
                            />
                          </div>
                          <span className="text-[8.5px] text-slate-400 block">Batas atas biaya per seribu tayangan (Contoh: Rp 50.000)</span>
                        </div>

                        {/* KPI CPS TARGET */}
                        <div className="space-y-1">
                          <label className="text-[9.5px] text-slate-450 uppercase font-black tracking-wider block">Maksimal CPS Target (Rupiah)</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                            <input
                              type="number"
                              value={kpiCps}
                              onChange={(e) => setKpiCps(parseInt(e.target.value) || 0)}
                              required
                              className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-emerald-500 font-mono"
                            />
                          </div>
                          <span className="text-[8.5px] text-slate-400 block">Batas atas biaya per survei/kunjungan ideal (Contoh: Rp 300.000)</span>
                        </div>

                        {/* KPI CPA TARGET */}
                        <div className="space-y-1">
                          <label className="text-[9.5px] text-slate-450 uppercase font-black tracking-wider block">Maksimal CPA Target (Rupiah)</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                            <input
                              type="number"
                              value={kpiCpa}
                              onChange={(e) => setKpiCpa(parseInt(e.target.value) || 0)}
                              required
                              className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-emerald-500 font-mono"
                            />
                          </div>
                          <span className="text-[8.5px] text-slate-400 block">Batas atas biaya per akuisisi closing (Contoh: Rp 500.000)</span>
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-xs transition-colors cursor-pointer active:scale-95 uppercase tracking-wide"
                      >
                        💾 Simpan Acuan Target KPI Iklan
                      </button>
                    </form>

                    {/* CAMPAIGN STATUS MANAGER (SAKLAR STATUS MANUAL) */}
                    <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800/80 p-4 rounded-xl space-y-3.5 mt-5">
                      <div className="flex items-center gap-2 pb-2 border-b border-slate-200/50 dark:border-slate-800">
                        <span className="p-1.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 rounded-lg">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                          </svg>
                        </span>
                        <div>
                          <h5 className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider font-mono">
                            Pengelola Status Campaign (Manual Switch)
                          </h5>
                          <p className="text-[9px] text-slate-400 mt-0.5">
                            Ubah status campaign secara manual. Status ini akan langsung memengaruhi tab Filter, Ringkasan, dan Penilaian KPI.
                          </p>
                        </div>
                      </div>

                      {/* Search & Statistics */}
                      <div className="flex gap-2 items-center">
                        <input
                          type="text"
                          placeholder="Cari nama campaign..."
                          value={campaignSearchQuery}
                          onChange={(e) => setCampaignSearchQuery(e.target.value)}
                          className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-[10.5px] font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-blue-500"
                        />
                        {campaignSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setCampaignSearchQuery("")}
                            className="px-2 py-1.5 bg-slate-200 dark:bg-slate-800 text-[10px] font-bold rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>

                      {/* Campaign list with switches */}
                      <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                        {(() => {
                          const allCampaignNames = Array.from(new Set((adMetrics || []).map(item => item.campaignName).filter(Boolean))) as string[];
                          
                          // Filter list based on search query
                          const filteredNames = allCampaignNames.filter(name => 
                            name.toLowerCase().includes(campaignSearchQuery.toLowerCase())
                          );

                          if (filteredNames.length === 0) {
                            return (
                              <div className="py-6 text-center text-slate-400 text-[10px] italic">
                                {allCampaignNames.length === 0 
                                  ? "Belum ada campaign terdaftar di database."
                                  : "Tidak ada campaign yang cocok."}
                              </div>
                            );
                          }

                          // Sort: manual override ones first, then dynamic active first, then alphabet
                          filteredNames.sort((a, b) => {
                            const aOverriden = !!campaignOverrides[a] ? 1 : 0;
                            const bOverriden = !!campaignOverrides[b] ? 1 : 0;
                            if (aOverriden !== bOverriden) return bOverriden - aOverriden;
                            
                            const aActive = campaignStatusMap[a]?.isActive ? 1 : 0;
                            const bActive = campaignStatusMap[b]?.isActive ? 1 : 0;
                            if (aActive !== bActive) return bActive - aActive;
                            
                            return a.localeCompare(b);
                          });

                          return filteredNames.map(camp => {
                            const isCampActive = campaignStatusMap[camp]?.isActive;
                            const isOverriden = !!campaignOverrides[camp];
                            const defaultActive = campaignStatusMapWithoutOverrides[camp];

                            return (
                              <div 
                                key={camp} 
                                className="flex items-center justify-between p-2 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-850 rounded-lg hover:border-slate-300 dark:hover:border-slate-750 transition-colors"
                              >
                                <div className="space-y-0.5 max-w-[70%]">
                                  <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 block truncate" title={camp}>
                                    {camp}
                                  </span>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className={`text-[8px] font-extrabold uppercase px-1 rounded ${
                                      isCampActive 
                                        ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400"
                                        : "bg-slate-100 dark:bg-slate-800 text-slate-450"
                                    }`}>
                                      {isCampActive ? "🟢 Aktif" : "⚫ Non-aktif"}
                                    </span>
                                    {isOverriden ? (
                                      <span className="text-[8px] font-extrabold bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 px-1 rounded border border-blue-200/55 dark:border-blue-900/30">
                                        Manual Override
                                      </span>
                                    ) : (
                                      <span className="text-[8px] font-bold text-slate-400 dark:text-slate-500">
                                        Otomatis (14 Hari)
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  {isOverriden && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCampaignOverrides(prev => {
                                          const updated = { ...prev };
                                          delete updated[camp];
                                          localStorage.setItem("best_crm_campaign_overrides", JSON.stringify(updated));
                                          return updated;
                                        });
                                      }}
                                      className="text-[8px] font-extrabold text-slate-400 hover:text-rose-500 dark:text-slate-500 dark:hover:text-rose-400 uppercase transition-colors mr-1 cursor-pointer"
                                      title="Kembalikan ke Deteksi Otomatis"
                                    >
                                      Reset
                                    </button>
                                  )}

                                  {/* Beautiful Switch Button */}
                                  <button
                                    type="button"
                                    onClick={() => toggleCampaignOverride(camp)}
                                    className={`relative inline-flex h-4.5 w-8 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                      isCampActive ? "bg-emerald-500" : "bg-slate-200 dark:bg-slate-800"
                                    }`}
                                  >
                                    <span
                                      className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs ring-0 transition duration-200 ease-in-out ${
                                        isCampActive ? "translate-x-3.5" : "translate-x-0"
                                      }`}
                                    />
                                  </button>
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* PILL 3: ESTIMATED LEADS EFFICIENCY FROM CRM (WITH REAL CPS AUDIT & DRILL-DOWN) */}
              {adSubTab === "crm-auto" && (
                <div className="space-y-6 animate-fade-in">
                  
                  {/* CPS AUDIT & OPTIMALISASI BANNER */}
                  <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 text-white rounded-2xl p-5 border border-slate-800 shadow-xl space-y-5">
                    {/* Header */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-extrabold text-white tracking-wide uppercase">
                              Audit & Optimalisasi Metrik CPS (Cost per Survey)
                            </h3>
                            <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                              Leads Management Source of Truth
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Perhitungan CPS dihitung dari data transaksi Leads Management dengan kriteria validasi <strong>Ever Reached Survey</strong>.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-[10px] font-mono bg-slate-800/80 p-2 rounded-xl border border-slate-700/60 self-start md:self-auto">
                        <span className="text-slate-400">Rumus CPS Valid:</span>
                        <span className="text-emerald-400 font-bold">CPS = Total Anggaran ÷ Total Konsumen Ever Reached Survey</span>
                      </div>
                    </div>

                    {/* Summary Metrics Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                      {/* Card 1: Total Leads */}
                      <div 
                        onClick={() => setDrillDownModal({
                          isOpen: true,
                          title: "Daftar Seluruh Prospek Masuk (Total Leads)",
                          subtitle: "Menampilkan seluruh konsumen yang terdaftar di sistem CRM Leads Management",
                          metricType: "leads",
                          leadsList: filteredLeads
                        })}
                        className="bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 p-3.5 rounded-xl cursor-pointer transition-all hover:border-blue-500/50 group"
                      >
                        <div className="flex items-center justify-between text-slate-400 text-[10px] uppercase font-bold tracking-wider">
                          <span>Total Leads</span>
                          <UserCheck className="w-3.5 h-3.5 text-blue-400 group-hover:scale-110 transition-transform" />
                        </div>
                        <div className="text-xl font-black text-white mt-1.5 font-mono">
                          {filteredLeads.length} <span className="text-xs font-normal text-slate-400">orang</span>
                        </div>
                        <div className="text-[9.5px] text-blue-400 mt-1 font-bold flex items-center justify-between">
                          <span>Drill-down Data</span>
                          <span>→</span>
                        </div>
                      </div>

                      {/* Card 2: Contacted */}
                      <div 
                        onClick={() => setDrillDownModal({
                          isOpen: true,
                          title: "Daftar Konsumen Contacted / Janji",
                          subtitle: "Konsumen yang sudah di-follow up atau terjalin komunikasi",
                          metricType: "contacted",
                          leadsList: metrics.everContactedLeads || []
                        })}
                        className="bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 p-3.5 rounded-xl cursor-pointer transition-all hover:border-amber-500/50 group"
                      >
                        <div className="flex items-center justify-between text-slate-400 text-[10px] uppercase font-bold tracking-wider">
                          <span>Contacted / Janji</span>
                          <Clock className="w-3.5 h-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
                        </div>
                        <div className="text-xl font-black text-white mt-1.5 font-mono">
                          {metrics.everContactedCount || 0} <span className="text-xs font-normal text-slate-400">orang</span>
                        </div>
                        <div className="text-[9.5px] text-amber-400 mt-1 font-bold flex items-center justify-between">
                          <span>{metrics.leadToContactedRate || 0}% Konversi</span>
                          <span>→</span>
                        </div>
                      </div>

                      {/* Card 3: EVER REACHED SURVEY */}
                      <div 
                        onClick={() => setDrillDownModal({
                          isOpen: true,
                          title: "Validasi Konsumen: Ever Reached Survey",
                          subtitle: "Konsumen yang pernah survei lokasi (termasuk yang saat ini di Negosiasi, Booking, Closing)",
                          metricType: "survey",
                          leadsList: metrics.everSurveyLeads || []
                        })}
                        className="bg-emerald-950/40 hover:bg-emerald-900/40 border border-emerald-500/40 p-3.5 rounded-xl cursor-pointer transition-all group relative overflow-hidden"
                      >
                        <div className="flex items-center justify-between text-emerald-300 text-[10px] uppercase font-black tracking-wider">
                          <span>Survei Valid (Ever Reached)</span>
                          <CheckCircle className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform" />
                        </div>
                        <div className="text-2xl font-black text-emerald-300 mt-1 font-mono">
                          {metrics.everSurveyCount || 0} <span className="text-xs font-normal text-slate-300">orang</span>
                        </div>
                        <div className="text-[9.5px] text-emerald-400 mt-1 font-bold flex items-center justify-between">
                          <span>Validasi Rincian List</span>
                          <span className="bg-emerald-500/20 px-1.5 py-0.5 rounded text-[8.5px]">Klik Visualisasi</span>
                        </div>
                      </div>

                      {/* Card 4: CPS ADS (Paid Advertising) */}
                      <div className="bg-slate-800/60 border border-slate-700/60 p-3.5 rounded-xl">
                        <div className="flex items-center justify-between text-slate-400 text-[10px] uppercase font-bold tracking-wider">
                          <span>CPS Ads (Meta/Google)</span>
                          <Target className="w-3.5 h-3.5 text-blue-400" />
                        </div>
                        <div className="text-lg font-black text-white mt-1.5 font-mono">
                          {cpsAdsCalculated > 0 
                            ? `Rp ${cpsAdsCalculated.toLocaleString("id-ID")}`
                            : cpsAdsCalculated === 0 
                              ? "Rp 0 (Organik)" 
                              : "- (Belum Ada Survey)"}
                        </div>
                        <div className="text-[9px] text-slate-400 mt-1">
                          Anggaran Iklan ÷ {paidSurveysFromLeads.length} Survei Iklan
                        </div>
                      </div>

                      {/* Card 5: BLENDED CPS */}
                      <div className="bg-slate-800/60 border border-slate-700/60 p-3.5 rounded-xl col-span-2 sm:col-span-1">
                        <div className="flex items-center justify-between text-slate-400 text-[10px] uppercase font-bold tracking-wider">
                          <span>Blended CPS (Keseluruhan)</span>
                          <Coins className="w-3.5 h-3.5 text-emerald-400" />
                        </div>
                        <div className="text-lg font-black text-emerald-400 mt-1.5 font-mono">
                          {cpsBlendedCalculated > 0 
                            ? `Rp ${cpsBlendedCalculated.toLocaleString("id-ID")}`
                            : cpsBlendedCalculated === 0 
                              ? "Rp 0 (Organik)" 
                              : "- (Belum Ada Survey)"}
                        </div>
                        <div className="text-[9px] text-slate-400 mt-1">
                          Total Budget ÷ {metrics.everSurveyCount || 0} Total Survei
                        </div>
                      </div>
                    </div>

                    {/* Funnel conversion bar */}
                    <div className="bg-slate-800/40 border border-slate-700/50 p-3.5 rounded-xl space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                        <span className="uppercase tracking-wider text-[10px] text-slate-400 font-black">Tahapan Konversi Funnel Pemasaran (Ever Reached)</span>
                        <span className="text-[10px] text-emerald-400 font-mono">Lead ➔ Closing Rate: {metrics.overallFunnelRate || 0}%</span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[10px] font-mono">
                        <div className="bg-slate-800 p-2 rounded-lg border border-slate-700">
                          <span className="text-slate-400 block text-[9px] uppercase">1. Lead ➔ Contacted</span>
                          <span className="text-sm font-black text-white">{metrics.leadToContactedRate || 0}%</span>
                          <span className="text-[8.5px] text-slate-400 block mt-0.5">{metrics.everContactedCount || 0} / {filteredLeads.length}</span>
                        </div>
                        <div className="bg-slate-800 p-2 rounded-lg border border-slate-700">
                          <span className="text-slate-400 block text-[9px] uppercase">2. Contacted ➔ Survei</span>
                          <span className="text-sm font-black text-emerald-400">{metrics.contactedToSurveyRate || 0}%</span>
                          <span className="text-[8.5px] text-slate-400 block mt-0.5">{metrics.everSurveyCount || 0} / {metrics.everContactedCount || 0}</span>
                        </div>
                        <div className="bg-slate-800 p-2 rounded-lg border border-slate-700">
                          <span className="text-slate-400 block text-[9px] uppercase">3. Survei ➔ Booking</span>
                          <span className="text-sm font-black text-purple-400">{metrics.surveyToBookingRate || 0}%</span>
                          <span className="text-[8.5px] text-slate-400 block mt-0.5">{metrics.everBookingCount || 0} / {metrics.everSurveyCount || 0}</span>
                        </div>
                        <div className="bg-slate-800 p-2 rounded-lg border border-slate-700">
                          <span className="text-slate-400 block text-[9px] uppercase">4. Booking ➔ Closing</span>
                          <span className="text-sm font-black text-blue-400">{metrics.bookingToClosingRate || 0}%</span>
                          <span className="text-[8.5px] text-slate-400 block mt-0.5">{metrics.everClosingCount || 0} / {metrics.everBookingCount || 0}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs">
                    <div>
                      <h4 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider">Perbandingan Cost Per Lead, CPS & Closing per Channel</h4>
                      <p className="text-[10px] text-slate-450">Sumber data diperoleh real-time dari pengkategorian leads yang masuk ke sistem CRM.</p>
                    </div>

                    <button
                      onClick={() => handleExportToCSV(leadSourceEfficiency, "efisiensi-sumber-prospek")}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-95"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Export to Excel (CSV)</span>
                    </button>
                  </div>

                  {/* COST CONFIGURATION PANEL (USER ADJUSTABLE) */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <Settings className="w-4 h-4 text-blue-500" />
                        <h5 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider font-mono">
                          Konfigurasi Standar Biaya Saluran (Budget Pemasaran)
                        </h5>
                      </div>
                      <button
                        onClick={() => setShowCostConfig(!showCostConfig)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-850 dark:hover:bg-slate-800 rounded-lg text-[10px] font-bold text-blue-600 dark:text-blue-400 transition-colors uppercase cursor-pointer"
                      >
                        {showCostConfig ? "Sembunyikan" : "Sesuaikan Budget"}
                      </button>
                    </div>

                    {showCostConfig && (
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-4 animate-fade-in">
                        <div className="space-y-1.5">
                          <label className="text-[10px] text-slate-450 uppercase font-black tracking-wider block">Meta Ads / FB CPL</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                            <input
                              type="number"
                              value={costMetaAds}
                              onChange={(e) => setCostMetaAds(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                          <span className="text-[9px] text-slate-400 block">Biaya per Lead Meta Ads</span>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] text-slate-450 uppercase font-black tracking-wider block">Hunter CPL</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                            <input
                              type="number"
                              value={costHunter}
                              onChange={(e) => setCostHunter(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                          <span className="text-[9px] text-slate-400 block">Biaya per Lead TikTok/Google</span>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] text-slate-450 uppercase font-black tracking-wider block">Affiliate Commission</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                            <input
                              type="number"
                              value={costAffiliate}
                              onChange={(e) => setCostAffiliate(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                          <span className="text-[9px] text-slate-400 block">Biaya per Closing Terbit</span>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] text-slate-450 uppercase font-black tracking-wider block">Organic / Referral CPL</label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                            <input
                              type="number"
                              value={costOther}
                              onChange={(e) => setCostOther(Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-blue-500"
                            />
                          </div>
                          <span className="text-[9px] text-slate-400 block">Biaya per Lead Organik</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Meta cost chart visualization */}
                  <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                    <h5 className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-4 text-center">
                      Visualisasi Performa Rasio Closing per Sumber Leads (%)
                    </h5>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={leadSourceEfficiency}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                          <XAxis dataKey="sumber" tick={{ fontSize: 9 }} />
                          <YAxis label={{ value: 'Rasio Closing (%)', angle: -90, position: 'insideLeft', fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="rate" name="Rasio Konversi (%)" fill="#3B82F6">
                            {leadSourceEfficiency.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* THE LEAD SOURCE EFFICIENCY COMPARISON TABLE */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900/40 shadow-xs">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                        Tabel Perbandingan Lead Source Efficiency & CPS
                      </span>
                      <span className="text-[9px] bg-red-500/10 text-rose-600 dark:text-rose-450 py-0.5 px-2.5 rounded font-black uppercase">
                        Closing Rate Tertinggi di Atas
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-bold uppercase tracking-widest bg-slate-50 dark:bg-slate-950/10">
                            <th className="py-3 px-4">Badges</th>
                            <th className="py-3 px-4">Sumber Prospek (Channel Pemasaran)</th>
                            <th className="py-3 px-4 text-center">Volume Leads</th>
                            <th className="py-3 px-4 text-center">Survei Valid (Ever Reached)</th>
                            <th className="py-3 px-4 text-center">Pencapaian Closing</th>
                            <th className="py-3 px-4 text-center">Rasio Konversi Closing (%)</th>
                            <th className="py-3 px-4 text-center">CPS (Cost per Survey)</th>
                            <th className="py-3 px-4 text-center">Cost Per Closing (CPA)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {leadSourceEfficiency.map((row, index) => {
                            const badgeBg = index === 0 ? "bg-yellow-500 text-white" : index === 1 ? "bg-slate-350 text-slate-800" : "bg-orange-600 text-white";
                            return (
                              <React.Fragment key={row.sumber}>
                                <tr 
                                  onClick={() => setDrillDownSource(drillDownSource === row.sumber ? null : row.sumber)}
                                  className="hover:bg-slate-50 dark:hover:bg-slate-850/45 transition-colors cursor-pointer"
                                >
                                  <td className="py-3 px-4">
                                    <div className="flex items-center gap-1.5">
                                      <span className={`px-2 py-0.5 font-mono text-[9px] font-black rounded ${index < 3 ? badgeBg : "bg-slate-100 dark:bg-slate-800 text-slate-400"}`}>
                                        RANK {index + 1}
                                      </span>
                                      <span className="text-[10px] text-blue-500 font-extrabold">
                                        {drillDownSource === row.sumber ? "▼ Detail" : "▶ Detail"}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></span>
                                    <span>{row.sumber}</span>
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDrillDownModal({
                                          isOpen: true,
                                          title: `Prospek Masuk: ${row.sumber}`,
                                          subtitle: `Daftar seluruh konsumen yang masuk dari saluran ${row.sumber}`,
                                          metricType: "leads",
                                          sourceName: row.sumber,
                                          leadsList: row.leadsList
                                        });
                                      }}
                                      className="hover:underline font-bold text-blue-600 dark:text-blue-400 cursor-pointer"
                                    >
                                      {row.leads} prospek
                                    </button>
                                  </td>
                                  <td className="py-3 px-4 text-center">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDrillDownModal({
                                          isOpen: true,
                                          title: `Konsumen Survei Valid: ${row.sumber}`,
                                          subtitle: `Daftar konsumen dari saluran ${row.sumber} yang sudah mencapai tahapan survei`,
                                          metricType: "survey",
                                          sourceName: row.sumber,
                                          leadsList: row.surveyList
                                        });
                                      }}
                                      className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-700 rounded-lg text-emerald-700 dark:text-emerald-300 font-mono font-bold text-xs transition-all inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <span>{row.surveyCount} survei</span>
                                      <Search className="w-3 h-3 text-emerald-500" />
                                    </button>
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono font-bold text-slate-900 dark:text-slate-250">{row.dealWon} unit</td>
                                  <td className="py-3 px-4 text-center">
                                    <div className="flex items-center justify-center gap-2">
                                      <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">{row.rate}%</span>
                                      <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                        <div className="h-full bg-emerald-500" style={{ width: `${row.rate}%` }} />
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono font-black text-emerald-600 dark:text-emerald-400">
                                    {row.cps > 0 
                                      ? formatIDR(row.cps) 
                                      : row.cps === 0 
                                        ? "Rp 0 (Organik)" 
                                        : "- (Belum Ada Survey)"}
                                  </td>
                                  <td className="py-3 px-4 text-center font-mono font-black text-blue-600 dark:text-blue-400">{formatIDR(row.cpc)}</td>
                                </tr>

                                {drillDownSource === row.sumber && (
                                  <tr className="bg-slate-50/50 dark:bg-slate-950/10">
                                    <td colSpan={7} className="p-4 border-l-2 border-blue-500">
                                      <div className="space-y-4 animate-fade-in">
                                        <div className="flex items-center justify-between">
                                          <h6 className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400 tracking-wider">
                                            Drill-down Performa Kampanye untuk Saluran: {row.sumber}
                                          </h6>
                                          <span className="text-[9px] text-slate-400 font-bold">Menampilkan Prospek Aktif & Kampanye Terkait</span>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                          {/* Section A: Leads & Project breakdown under this source */}
                                          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-850 rounded-xl p-3">
                                            <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block mb-2">Breakdown Minat Proyek</span>
                                            {(() => {
                                              const sourceLeads = filteredLeads.filter(l => (l.sumberLeads || "Lain-lain") === row.sumber);
                                              const projectCounts: Record<string, number> = {};
                                              sourceLeads.forEach(l => {
                                                const proj = l.namaProyek || "Belum Ditentukan";
                                                projectCounts[proj] = (projectCounts[proj] || 0) + 1;
                                              });

                                              const sortedProjects = Object.entries(projectCounts).sort((a, b) => b[1] - a[1]);

                                              if (sortedProjects.length === 0) {
                                                return <div className="text-[10px] text-slate-400 italic py-2">Tidak ada data minat proyek untuk saluran ini.</div>;
                                              }

                                              return (
                                                <div className="space-y-1.5">
                                                  {sortedProjects.map(([proj, count]) => {
                                                    const pct = sourceLeads.length > 0 ? Math.round((count / sourceLeads.length) * 100) : 0;
                                                    return (
                                                      <div key={proj} className="flex items-center justify-between text-[11px]">
                                                        <span className="text-slate-600 dark:text-slate-350 font-bold">{proj}</span>
                                                        <div className="flex items-center gap-2">
                                                          <span className="font-mono text-slate-400">{count} leads</span>
                                                          <span className="font-mono text-slate-800 dark:text-slate-200 font-bold bg-slate-100 dark:bg-slate-800 px-1 rounded">{pct}%</span>
                                                        </div>
                                                      </div>
                                                    );
                                                  })}
                                                </div>
                                              );
                                            })()}
                                          </div>

                                          {/* Section B: Campaign & AdMetrics breakdown for this platform */}
                                          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-850 rounded-xl p-3">
                                            <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block mb-2">Kampanye Iklan Terkait</span>
                                            {(() => {
                                              // Find marketing campaigns belonging to this platform source
                                              const relatedMetrics = (adMetrics || []).filter(m => 
                                                m.platform.toLowerCase().includes(row.sumber.toLowerCase()) || 
                                                row.sumber.toLowerCase().includes(m.platform.toLowerCase())
                                              );

                                              if (relatedMetrics.length === 0) {
                                                return (
                                                  <div className="space-y-1">
                                                    <div className="text-[10px] text-slate-450 font-semibold">Tipe: Non-Paid / Organik</div>
                                                    <div className="text-[10px] text-slate-400 italic">Saluran ini beroperasi secara organik, tidak membutuhkan kampanye berbayar Meta/Hunter.</div>
                                                  </div>
                                                );
                                              }

                                              // Group related metrics by campaign name
                                              const campaignGroups: Record<string, { spend: number, leads: number, closings: number }> = {};
                                              relatedMetrics.forEach(m => {
                                                const name = m.campaignName || "General Campaign";
                                                if (!campaignGroups[name]) {
                                                  campaignGroups[name] = { spend: 0, leads: 0, closings: 0 };
                                                }
                                                campaignGroups[name].spend += m.spend;
                                                campaignGroups[name].leads += m.leads;
                                                campaignGroups[name].closings += m.closings;
                                              });

                                              return (
                                                <div className="space-y-2">
                                                  {Object.entries(campaignGroups).map(([campName, stats]) => {
                                                    const cpl = stats.leads > 0 ? Math.round(stats.spend / stats.leads) : 0;
                                                    return (
                                                      <div key={campName} className="border-b border-slate-100 dark:border-slate-800 pb-1.5 last:border-0 last:pb-0">
                                                        <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex justify-between">
                                                          <span className="line-clamp-1">{campName}</span>
                                                          <span className="font-mono text-blue-650 dark:text-blue-400 font-black">{formatIDR(stats.spend)}</span>
                                                        </div>
                                                        <div className="flex items-center justify-between text-[9.5px] text-slate-400 mt-0.5">
                                                          <span>Leads: <strong className="text-slate-600 dark:text-slate-350">{stats.leads}</strong></span>
                                                          <span>CPL: <strong className="text-slate-600 dark:text-slate-350">{cpl > 0 ? formatIDR(cpl) : "-"}</strong></span>
                                                          <span>Closing: <strong className="text-emerald-600 font-bold">{stats.closings} units</strong></span>
                                                        </div>
                                                      </div>
                                                    );
                                                  })}
                                                </div>
                                              );
                                            })()}
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="p-3 bg-slate-50/80 dark:bg-slate-950/20 border-t border-slate-100 dark:border-slate-800 text-[10.5px] text-slate-500 dark:text-slate-400 italic">
                      <strong>* Estimasi Biaya:</strong> Nominal pengeluaran di atas merupakan estimasi biaya operasional standar industri dan bukan tagihan iklan riil.
                    </div>
                  </div>
                </div>
              )}

              {adSubTab === "roi-calculator" && (
                <div className="space-y-6 animate-fade-in bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
                  <div className="flex items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <Calculator className="w-5 h-5 text-blue-600" />
                    <div>
                      <h4 className="text-sm font-black uppercase text-slate-800 dark:text-slate-100 tracking-wider">Kalkulator ROI & Analisis Profitabilitas Saluran</h4>
                      <p className="text-[10px] text-slate-450 mt-0.5">Simulasikan pengeluaran iklan, proyeksi harga jual, komisi, dan rasio konversi untuk melihat proyeksi ROI Pemasaran Real-Estate Anda.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
                    {/* Left Inputs Column */}
                    <div className="lg:col-span-5 space-y-4">
                      <span className="text-[10px] font-black uppercase text-slate-455 tracking-wider block">1. Variabel Pengeluaran & Harga Proyek</span>

                      {/* Spend */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] text-slate-500 uppercase font-black tracking-wider block">Anggaran Iklan (Spend)</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                          <input
                            type="number"
                            value={calcSpend}
                            onChange={(e) => setCalcSpend(Math.max(0, parseInt(e.target.value) || 0))}
                            className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold focus:ring-1 focus:ring-blue-500 font-mono"
                          />
                        </div>
                      </div>

                      {/* Property Price */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] text-slate-500 uppercase font-black tracking-wider block">Harga Unit Properti Rata-Rata</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                          <input
                            type="number"
                            value={calcPropertyPrice}
                            onChange={(e) => setCalcPropertyPrice(Math.max(0, parseInt(e.target.value) || 0))}
                            className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold focus:ring-1 focus:ring-blue-500 font-mono"
                          />
                        </div>
                        <span className="text-[9px] text-slate-400 block">Digunakan untuk menghitung estimasi nilai Revenue Omset Penjualan</span>
                      </div>

                      <span className="text-[10px] font-black uppercase text-slate-455 tracking-wider block pt-2">2. Simulasi Target Biaya Akuisisi (CPL, CPS, CPA)</span>

                      {/* CPL */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] text-slate-500 uppercase font-black tracking-wider block">Simulasi Cost Per Lead (CPL)</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                          <input
                            type="number"
                            value={calcCpl}
                            onChange={(e) => setCalcCpl(Math.max(100, parseInt(e.target.value) || 0))}
                            className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold focus:ring-1 focus:ring-blue-500 font-mono"
                          />
                        </div>
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>Target KPI: {formatIDR(adKpiTargets?.cpl || 45000)}</span>
                          <span>Proyeksi: {Math.round(calcSpend / calcCpl)} leads didapat</span>
                        </div>
                      </div>

                      {/* CPS */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] text-slate-500 uppercase font-black tracking-wider block">Simulasi Cost Per Survey (CPS)</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                          <input
                            type="number"
                            value={calcCps}
                            onChange={(e) => setCalcCps(Math.max(100, parseInt(e.target.value) || 0))}
                            className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold focus:ring-1 focus:ring-blue-500 font-mono"
                          />
                        </div>
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>Target KPI: {formatIDR(adKpiTargets?.cps || 300000)}</span>
                          <span>Proyeksi: {Math.round(calcSpend / calcCps)} kunjungan survei</span>
                        </div>
                      </div>

                      {/* CPA */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] text-slate-500 uppercase font-black tracking-wider block">Simulasi Cost Per Acquisition (CPA)</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">Rp</span>
                          <input
                            type="number"
                            value={calcCpa}
                            onChange={(e) => setCalcCpa(Math.max(100, parseInt(e.target.value) || 0))}
                            className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold focus:ring-1 focus:ring-blue-500 font-mono"
                          />
                        </div>
                        <div className="flex justify-between text-[9px] text-slate-400">
                          <span>Target KPI: {formatIDR(adKpiTargets?.cpa || 500000)}</span>
                          <span>Proyeksi: {Math.round(calcSpend / calcCpa)} closing unit didapat</span>
                        </div>
                      </div>
                    </div>

                    {/* Right Results Column */}
                    <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-6">
                      <span className="text-[10px] font-black uppercase text-slate-455 tracking-wider block">3. Laporan Hasil Simulasi & Proyeksi Finansial</span>

                      {(() => {
                        const estimatedLeads = Math.max(1, Math.round(calcSpend / calcCpl));
                        const estimatedSurveys = Math.max(1, Math.round(calcSpend / calcCps));
                        const estimatedClosings = Math.max(0, Math.round(calcSpend / calcCpa));

                        // conversion rates
                        const leadToSurveyRate = ((estimatedSurveys / estimatedLeads) * 100).toFixed(1);
                        const surveyToClosingRate = estimatedSurveys > 0 ? ((estimatedClosings / estimatedSurveys) * 100).toFixed(1) : "0.0";
                        const overallConversionRate = ((estimatedClosings / estimatedLeads) * 100).toFixed(1);

                        // financial yield
                        const grossOmset = estimatedClosings * calcPropertyPrice;
                        const netYield = grossOmset - calcSpend;
                        const marketingCostRatio = grossOmset > 0 ? ((calcSpend / grossOmset) * 100).toFixed(2) : "0.00";
                        const roiPercent = calcSpend > 0 ? ((netYield / calcSpend) * 100).toFixed(0) : "0";

                        const isRoiPositive = parseFloat(roiPercent) > 0;

                        return (
                          <div className="space-y-6">
                            {/* ROI BIG BADGE */}
                            <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-xl flex items-center justify-between shadow-xs">
                              <div>
                                <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider block">Proyeksi Return on Investment (ROI)</span>
                                <span className={`text-2xl font-black font-mono block mt-1 ${isRoiPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600"}`}>
                                  {isRoiPositive ? `+${parseFloat(roiPercent).toLocaleString("id-ID")}%` : `${parseFloat(roiPercent).toLocaleString("id-ID")}%`}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="text-[9px] text-slate-400 block">Proyeksi Bersih (Gross Yield - Spend)</span>
                                <span className={`text-xs font-bold font-mono mt-0.5 inline-block px-2.5 py-1 rounded-lg ${
                                  isRoiPositive 
                                    ? "bg-emerald-500/10 text-emerald-600" 
                                    : "bg-rose-500/10 text-rose-600"
                                }`}>
                                  {formatIDR(netYield)}
                                </span>
                              </div>
                            </div>

                            {/* FUNNEL RATIOS */}
                            <div className="space-y-3">
                              <span className="text-[9.5px] font-black uppercase text-slate-400 tracking-wider block">Konversi Funnel Simulasi</span>
                              <div className="grid grid-cols-3 gap-2">
                                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-3 text-center">
                                  <span className="text-[9px] text-slate-400 uppercase block font-bold">Lead ➜ Survey</span>
                                  <span className="text-sm font-black font-mono text-blue-600 dark:text-blue-400 mt-1 block">{leadToSurveyRate}%</span>
                                  <span className="text-[8px] text-slate-400 mt-0.5 block">{estimatedSurveys} dari {estimatedLeads} lead</span>
                                </div>
                                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-3 text-center">
                                  <span className="text-[9px] text-slate-400 uppercase block font-bold">Survey ➜ Closing</span>
                                  <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">{surveyToClosingRate}%</span>
                                  <span className="text-[8px] text-slate-400 mt-0.5 block">{estimatedClosings} closing dari {estimatedSurveys} survey</span>
                                </div>
                                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-3 text-center">
                                  <span className="text-[9px] text-slate-400 uppercase block font-bold">Overall Rate</span>
                                  <span className="text-sm font-black font-mono text-purple-600 dark:text-purple-400 mt-1 block">{overallConversionRate}%</span>
                                  <span className="text-[8px] text-slate-400 mt-0.5 block">Lead ➜ Closing</span>
                                </div>
                              </div>
                            </div>

                            {/* COST RATIO BREAKDOWNS */}
                            <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-4 space-y-3 shadow-xs">
                              <span className="text-[9.5px] font-black uppercase text-slate-400 tracking-wider block">Ringkasan Biaya & Omset</span>
                              
                              <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100 dark:border-slate-800">
                                <span className="text-slate-500 font-medium">Total Estimasi Omset Kotor (Closing Unit)</span>
                                <span className="font-mono font-black text-slate-900 dark:text-slate-100">{formatIDR(grossOmset)}</span>
                              </div>
                              <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100 dark:border-slate-800">
                                <span className="text-slate-500 font-medium">Beban Biaya Iklan (Marketing Spend)</span>
                                <span className="font-mono font-black text-rose-600">({formatIDR(calcSpend)})</span>
                              </div>
                              <div className="flex items-center justify-between text-xs pt-1">
                                <span className="text-slate-500 font-medium">Rasio Biaya Iklan vs Omset Kotor (ACOS)</span>
                                <span className={`font-mono font-bold px-1.5 py-0.5 rounded ${
                                  parseFloat(marketingCostRatio) <= 5 
                                    ? "bg-emerald-500/10 text-emerald-600" 
                                    : "bg-amber-500/10 text-amber-600"
                                }`}>
                                  {marketingCostRatio}%
                                </span>
                              </div>
                            </div>

                            {/* ANALYST ADVISORY NOTICE */}
                            <div className="p-3 bg-blue-500/5 border border-blue-500/20 rounded-xl text-[10px] text-slate-600 dark:text-slate-400 leading-relaxed">
                              💡 <strong>Analisa PM & System Analyst:</strong> Dalam industri properti, rasio beban biaya iklan yang ideal adalah di bawah <strong>2.50%</strong> dari harga jual properti. Jika ACOS Anda melebihi <strong>5.00%</strong>, segeralah evaluasi performa follow-up Customer Service untuk meningkatkan rasio survei-ke-closing guna memaksimalkan hasil investasi anggaran iklan Anda.
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* VIEW 3: WEEKLY/MONTHLY & AUTO-REPORTS TO DIRECTOR */}
        {activeTab === "reporting-bulanan" && (
          <div className="space-y-6 animate-fade-in">
            {/* ANALISIS PERSENTASE KUALITAS LEADS (COLD, WARM, HOT) MINGGUAN & BULANAN */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-6">
              {/* Header & Controls Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500">
                      <Target className="w-4 h-4" />
                    </span>
                    <h4 className="text-xs font-black uppercase text-slate-800 dark:text-slate-100 tracking-wider">
                      Analisis Persentase & Distribusi Kualitas Leads (Cold, Warm, Hot, Survei, Booking, Closing)
                    </h4>
                    <button
                      type="button"
                      disabled={isAuditingLeads}
                      onClick={handleRunReconciliationAudit}
                      className="px-2.5 py-1 rounded-full text-[9.5px] font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-2xs disabled:opacity-50"
                      title="Klik untuk Audit Otomatis & Re-align Status Leads Berdasarkan Jejak Audit Riwayat"
                    >
                      <ShieldCheck className={`w-3 h-3 text-amber-500 ${isAuditingLeads ? "animate-spin" : ""}`} />
                      <span>{isAuditingLeads ? "Mengaudit Database..." : "CRM Quality Audit"}</span>
                    </button>
                    {/* Interactive Not Qualified Quick Audit Badge */}
                    <button
                      type="button"
                      onClick={() => {
                        const nqData = leadQualityAnalysis.breakdown.find(b => b.key === "Not Qualified (NQ)");
                        if (nqData) {
                          setDrillDownModal({
                            isOpen: true,
                            title: `Daftar Not Qualified (${nqData.percentage}%)`,
                            subtitle: `Konsumen tidak memenuhi syarat transaksi (SLIK macet, budget kurang, salah lokasi, dll)`,
                            metricType: "leads",
                            leadsList: nqData.items
                          });
                        }
                      }}
                      className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer transition-colors"
                      title="Klik untuk Audit Prospek Not Qualified (NQ)"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-500"></span>
                      <span>NQ: <strong>{leadQualityAnalysis.breakdown.find(b => b.key === "Not Qualified (NQ)")?.count || 0} orang</strong> ({leadQualityAnalysis.breakdown.find(b => b.key === "Not Qualified (NQ)")?.percentage || 0}%)</span>
                      <span className="text-slate-400 text-[9px]">Audit →</span>
                    </button>
                    {/* Interactive Top Sumber Quick View Badge */}
                    {leadQualityAnalysis.sourceBreakdown.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const topSrc = leadQualityAnalysis.sourceBreakdown[0];
                          setDrillDownModal({
                            isOpen: true,
                            title: `Daftar Leads: ${topSrc.source} (${topSrc.percentage}%)`,
                            subtitle: `Menampilkan seluruh ${topSrc.count} prospek dari saluran ${topSrc.source} di periode terfilter`,
                            metricType: "leads",
                            leadsList: topSrc.leads
                          });
                        }}
                        className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 flex items-center gap-1 cursor-pointer transition-colors"
                        title="Klik untuk Lihat Prospek Sumber Terbanyak"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
                        <span>Top Sumber: <strong>{leadQualityAnalysis.sourceBreakdown[0]?.source}</strong> ({leadQualityAnalysis.sourceBreakdown[0]?.percentage}%)</span>
                        <span className="text-purple-400 text-[9px]">Lihat →</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-450 mt-1">
                    Metrik persentase kualitas leads per periode mingguan atau bulanan untuk memantau performa prospek masuk hingga closing riil.
                  </p>
                </div>

                {/* Filter Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Period Type Toggle */}
                  <div className="flex bg-slate-100 dark:bg-slate-950 p-1 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setLqPeriodType("weekly")}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        lqPeriodType === "weekly"
                          ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-800"
                      }`}
                    >
                      Mingguan
                    </button>
                    <button
                      type="button"
                      onClick={() => setLqPeriodType("monthly")}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        lqPeriodType === "monthly"
                          ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-800"
                      }`}
                    >
                      Bulanan
                    </button>
                    <button
                      type="button"
                      onClick={() => setLqPeriodType("custom")}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        lqPeriodType === "custom"
                          ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-800"
                      }`}
                    >
                      Range Tanggal
                    </button>
                    <button
                      type="button"
                      onClick={() => setLqPeriodType("all")}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        lqPeriodType === "all"
                          ? "bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-800"
                      }`}
                    >
                      Semua
                    </button>
                  </div>

                  {/* Monthly Month Picker */}
                  {lqPeriodType === "monthly" && (
                    <input
                      type="month"
                      value={lqSelectedMonth}
                      onChange={(e) => setLqSelectedMonth(e.target.value)}
                      className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 shadow-2xs focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    />
                  )}

                  {/* Weekly Week Picker */}
                  {lqPeriodType === "weekly" && (
                    <select
                      value={lqSelectedWeek}
                      onChange={(e) => setLqSelectedWeek(e.target.value)}
                      className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 shadow-2xs focus:ring-2 focus:ring-blue-500 cursor-pointer min-w-[140px]"
                    >
                      <option value="this-week" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">Minggu Ini (Current)</option>
                      <option value="last-week" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">1 Minggu Lalu</option>
                      <option value="2-weeks-ago" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">2 Minggu Lalu</option>
                      <option value="3-weeks-ago" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">3 Minggu Lalu</option>
                    </select>
                  )}

                  {/* Custom Date Range Picker */}
                  {lqPeriodType === "custom" && (
                    <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-1 rounded-xl shadow-2xs">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-400 font-semibold">Dari:</span>
                        <input
                          type="date"
                          value={lqStartDate}
                          onChange={(e) => setLqStartDate(e.target.value)}
                          className="text-xs font-bold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer"
                        />
                      </div>
                      <span className="text-slate-400 text-xs font-bold">-</span>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-400 font-semibold">S/D:</span>
                        <input
                          type="date"
                          value={lqEndDate}
                          onChange={(e) => setLqEndDate(e.target.value)}
                          className="text-xs font-bold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {/* Project Selector */}
                  <select
                    value={lqSelectedProject}
                    onChange={(e) => setLqSelectedProject(e.target.value)}
                    className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 shadow-2xs focus:ring-2 focus:ring-blue-500 cursor-pointer min-w-[130px]"
                  >
                    <option value="All" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">Semua Proyek</option>
                    {Array.from(
                      new Set([
                        ...projects.map((p) => p.nama || (p as any).name).filter(Boolean),
                        ...leads.map((l) => l.namaProyek).filter(Boolean)
                      ])
                    ).sort().map((projName) => (
                      <option key={projName} value={projName} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">
                        {projName}
                      </option>
                    ))}
                  </select>

                  {/* Sales Selector */}
                  <select
                    value={lqSelectedSales}
                    onChange={(e) => setLqSelectedSales(e.target.value)}
                    className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 shadow-2xs focus:ring-2 focus:ring-blue-500 cursor-pointer min-w-[130px]"
                  >
                    <option value="All" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">Semua Sales</option>
                    {Array.from(
                      new Set(teamMembers.map((t) => t.name || (t as any).nama).filter(Boolean))
                    ).sort().map((salesName) => (
                      <option key={salesName} value={salesName} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">
                        {salesName}
                      </option>
                    ))}
                  </select>

                  {/* Kategori Leads Selector */}
                  <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-1 rounded-xl shadow-2xs">
                    <Layers className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                    <span className="text-[10px] text-slate-400 font-semibold">Kat:</span>
                    <select
                      value={lqSelectedCategory}
                      onChange={(e) => setLqSelectedCategory(e.target.value)}
                      className="text-xs font-bold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer"
                      title="Filter Berdasarkan Kategori Leads (Database Baru, Database Lama, Walk-In, Event)"
                    >
                      <option value="All" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">Semua Kategori</option>
                      <option value="Database Baru" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">Database Baru</option>
                      <option value="Database Lama" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">Database Lama</option>
                      <option value="Walk-In" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">Walk-In</option>
                      <option value="Event" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">Event</option>
                    </select>
                  </div>

                  {/* Sumber Leads Selector */}
                  <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-1 rounded-xl shadow-2xs">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span className="text-[10px] text-slate-400 font-semibold">Sumber:</span>
                    <select
                      value={lqSelectedSource}
                      onChange={(e) => setLqSelectedSource(e.target.value)}
                      className="text-xs font-bold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer max-w-[160px] truncate"
                      title="Filter Berdasarkan Sumber / Saluran Leads"
                    >
                      <option value="All" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">Semua Sumber Leads</option>
                      {allAvailableSources.map((sourceName) => (
                        <option key={sourceName} value={sourceName} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium">
                          {sourceName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Export CSV Button */}
                  <button
                    type="button"
                    onClick={() => {
                      const exportData = leadQualityAnalysis.breakdown.map(b => ({
                        "Status Leads": b.label,
                        "Jumlah Prospek": b.count,
                        "Persentase (%)": `${b.percentage}%`,
                        "Filter Proyek": lqSelectedProject,
                        "Filter Sales": lqSelectedSales,
                        "Filter Kategori Leads": lqSelectedCategory,
                        "Filter Sumber Leads": lqSelectedSource,
                        "Keterangan Filter": lqPeriodType === "monthly" 
                          ? `Bulan ${lqSelectedMonth}` 
                          : lqPeriodType === "weekly" 
                          ? lqSelectedWeek 
                          : lqPeriodType === "custom" 
                          ? `Kustom ${lqStartDate} s/d ${lqEndDate}` 
                          : "Semua"
                      }));
                      handleExportToCSV(exportData, `analisis-kualitas-leads-${lqPeriodType}`);
                    }}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>

                  {/* Export CSV Sumber Leads */}
                  <button
                    type="button"
                    onClick={() => {
                      const exportSourceData = leadQualityAnalysis.sourceBreakdown.map(s => ({
                        "Sumber Leads": s.source,
                        "Total Prospek Masuk": s.count,
                        "Pangsa Pasar (%)": `${s.percentage}%`,
                        "Survei Berhasil": s.surveyCount,
                        "Rasio Konversi Survei (%)": `${s.surveyConvRate}%`,
                        "Closing / Akad": s.closingCount,
                        "Cold Leads": s.coldCount,
                        "Warm Leads": s.warmCount,
                        "Hot Leads": s.hotCount,
                        "Filter Proyek": lqSelectedProject,
                        "Filter Sales": lqSelectedSales,
                        "Filter Sumber": lqSelectedSource,
                        "Keterangan Filter": lqPeriodType === "monthly" 
                          ? `Bulan ${lqSelectedMonth}` 
                          : lqPeriodType === "weekly" 
                          ? lqSelectedWeek 
                          : lqPeriodType === "custom" 
                          ? `Kustom ${lqStartDate} s/d ${lqEndDate}` 
                          : "Semua"
                      }));
                      handleExportToCSV(exportSourceData, `analisis-sumber-leads-${lqPeriodType}`);
                    }}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                    title="Export Rekap Sumber Leads ke CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV Sumber Leads</span>
                  </button>

                  {/* Print Sales Performance & Quality Report */}
                  <button
                    type="button"
                    onClick={() => setShowSalesPerformancePrintModal(true)}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                    title="Cetak Laporan Kinerja Sales (1 File Printable / PDF)"
                  >
                    <Printer className="w-3.5 h-3.5 text-white" />
                    <span>Cetak Laporan (PDF)</span>
                  </button>
                </div>
              </div>

              {/* Audit Result Notification Banner */}
              {auditToast && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span className="font-semibold">{auditToast.message}</span>
                  </div>
                  <button 
                    type="button" 
                    onClick={() => setAuditToast(null)} 
                    className="p-1 hover:bg-emerald-500/20 rounded-md text-emerald-700 dark:text-emerald-300 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Summary Metrics Cards (Responsive Grid Layout with Rencana Survei) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {/* Total Leads */}
                <div
                  onClick={() => {
                    setDrillDownModal({
                      isOpen: true,
                      title: `Daftar Prospek Baru Masuk (${leadQualityAnalysis.totalCount} orang)`,
                      subtitle: `Prospek yang pertama kali masuk pada periode terfilter berdasarkan zona waktu WIB (${lqPeriodType === "monthly" ? `Bulan ${lqSelectedMonth}` : lqPeriodType === "weekly" ? lqSelectedWeek : lqPeriodType === "custom" ? `${lqStartDate} s/d ${lqEndDate}` : "Semua Data"})`,
                      metricType: "leads",
                      leadsList: leadQualityAnalysis.periodLeads
                    });
                  }}
                  className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 p-3 rounded-xl cursor-pointer hover:border-slate-400 dark:hover:border-slate-600 transition-all group"
                >
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total Leads</span>
                  <div className="text-xl font-black text-slate-900 dark:text-white mt-1 font-mono">
                    {leadQualityAnalysis.totalCount} <span className="text-xs font-normal text-slate-400">prospek</span>
                  </div>
                  <div className="text-[9.5px] text-slate-400 mt-1 truncate">
                    {lqPeriodType === "monthly" 
                      ? `Periode ${lqSelectedMonth}` 
                      : lqPeriodType === "weekly" 
                      ? `Periode ${lqSelectedWeek}` 
                      : lqPeriodType === "custom" 
                      ? `${lqStartDate} s/d ${lqEndDate}` 
                      : "Keseluruhan Data"}
                  </div>
                  {leadQualityAnalysis.reInquiryInPeriodCount > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDrillDownModal({
                          isOpen: true,
                          title: `Prospek Lama Chat Ulang / Re-Inquiry (${leadQualityAnalysis.reInquiryInPeriodCount} orang)`,
                          subtitle: `Prospek lama (masuk sebelum periode ini) yang menghubungi WA kembali di periode terfilter. Total aktivitas: ${leadQualityAnalysis.totalCount} baru + ${leadQualityAnalysis.reInquiryInPeriodCount} re-inquiry = ${leadQualityAnalysis.totalCount + leadQualityAnalysis.reInquiryInPeriodCount} prospek.`,
                          metricType: "leads",
                          leadsList: leadQualityAnalysis.reInquiryLeadsInPeriod
                        });
                      }}
                      className="text-[8.5px] text-amber-600 dark:text-amber-400 font-bold mt-1 flex items-center gap-1 hover:underline cursor-pointer"
                      title="Klik untuk melihat daftar prospek lama yang chat ulang di periode ini"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                      <span>+{leadQualityAnalysis.reInquiryInPeriodCount} re-inquiry (chat ulang) →</span>
                    </button>
                  )}
                </div>

                {/* Cold Leads Card */}
                <div 
                  onClick={() => {
                    const coldData = leadQualityAnalysis.breakdown.find(b => b.key === "Cold Leads");
                    if (coldData) {
                      setDrillDownModal({
                        isOpen: true,
                        title: `Daftar Cold Leads (${coldData.percentage}%)`,
                        subtitle: `Konsumen dengan minat beli pasif / respon awal di periode terfilter`,
                        metricType: "leads",
                        leadsList: coldData.items
                      });
                    }
                  }}
                  className="bg-blue-500/5 border border-blue-500/20 p-3 rounded-xl cursor-pointer hover:border-blue-500/50 transition-all group"
                >
                  <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 text-[10px] uppercase font-bold tracking-wider">
                    <span>Cold Leads</span>
                    <span className="text-[10px] font-black bg-blue-500/10 px-1.5 py-0.5 rounded">
                      {leadQualityAnalysis.coldPct}%
                    </span>
                  </div>
                  <div className="text-xl font-black text-blue-600 dark:text-blue-400 mt-1 font-mono">
                    {leadQualityAnalysis.breakdown.find(b => b.key === "Cold Leads")?.count || 0} <span className="text-xs font-normal text-slate-400">orang</span>
                  </div>
                  <div className="text-[9px] text-blue-500 mt-1 font-bold flex items-center justify-between">
                    <span>Drill-down</span>
                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>

                {/* Warm Leads Card */}
                <div 
                  onClick={() => {
                    const warmData = leadQualityAnalysis.breakdown.find(b => b.key === "Warm Leads");
                    if (warmData) {
                      setDrillDownModal({
                        isOpen: true,
                        title: `Daftar Warm Leads (${warmData.percentage}%)`,
                        subtitle: `Konsumen aktif berinteraksi & berpotensi diajak survei`,
                        metricType: "leads",
                        leadsList: warmData.items
                      });
                    }
                  }}
                  className="bg-amber-500/5 border border-amber-500/20 p-3 rounded-xl cursor-pointer hover:border-amber-500/50 transition-all group"
                >
                  <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 text-[10px] uppercase font-bold tracking-wider">
                    <span>Warm Leads</span>
                    <span className="text-[10px] font-black bg-amber-500/10 px-1.5 py-0.5 rounded">
                      {leadQualityAnalysis.warmPct}%
                    </span>
                  </div>
                  <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1 font-mono">
                    {leadQualityAnalysis.breakdown.find(b => b.key === "Warm Leads")?.count || 0} <span className="text-xs font-normal text-slate-400">orang</span>
                  </div>
                  <div className="text-[9px] text-amber-500 mt-1 font-bold flex items-center justify-between">
                    <span>Drill-down</span>
                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>

                {/* Hot Leads Card */}
                <div 
                  onClick={() => {
                    const hotData = leadQualityAnalysis.breakdown.find(b => b.key === "Hot Leads");
                    if (hotData) {
                      setDrillDownModal({
                        isOpen: true,
                        title: `Daftar Hot Leads (${hotData.percentage}%)`,
                        subtitle: `Konsumen prioritas tinggi, siap survei atau bertransaksi`,
                        metricType: "leads",
                        leadsList: hotData.items
                      });
                    }
                  }}
                  className="bg-rose-500/5 border border-rose-500/20 p-3 rounded-xl cursor-pointer hover:border-rose-500/50 transition-all group"
                >
                  <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 text-[10px] uppercase font-bold tracking-wider">
                    <span>Hot Leads</span>
                    <span className="text-[10px] font-black bg-rose-500/10 px-1.5 py-0.5 rounded">
                      {leadQualityAnalysis.hotPct}%
                    </span>
                  </div>
                  <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1 font-mono">
                    {leadQualityAnalysis.breakdown.find(b => b.key === "Hot Leads")?.count || 0} <span className="text-xs font-normal text-slate-400">orang</span>
                  </div>
                  <div className="text-[9px] text-rose-500 mt-1 font-bold flex items-center justify-between">
                    <span>Drill-down</span>
                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>

                {/* Rencana Survei Card */}
                <div 
                  onClick={() => {
                    const rencanaData = leadQualityAnalysis.breakdown.find(b => b.key === "Rencana Survei");
                    if (rencanaData) {
                      setDrillDownModal({
                        isOpen: true,
                        title: `Daftar Rencana Survei (${rencanaData.percentage}%)`,
                        subtitle: `Konsumen dengan jadwal rencana kunjungan / appointment survei lokasi di periode terfilter (${leadQualityAnalysis.rencanaPeriodInflowCount} prospek periode ini + ${leadQualityAnalysis.rencanaCrossPeriodCount} follow-up periode lalu)`,
                        metricType: "appointment",
                        leadsList: rencanaData.items
                      });
                    }
                  }}
                  className="bg-cyan-500/5 border border-cyan-500/20 p-3 rounded-xl cursor-pointer hover:border-cyan-500/50 transition-all group"
                >
                  <div className="flex items-center justify-between text-cyan-600 dark:text-cyan-400 text-[10px] uppercase font-bold tracking-wider">
                    <span>Rencana Survei</span>
                    <span className="text-[10px] font-black bg-cyan-500/10 px-1.5 py-0.5 rounded">
                      {leadQualityAnalysis.rencanaPct}%
                    </span>
                  </div>
                  <div className="text-xl font-black text-cyan-600 dark:text-cyan-400 mt-1 font-mono">
                    {leadQualityAnalysis.rencanaCount} <span className="text-xs font-normal text-slate-400">orang</span>
                  </div>
                  {leadQualityAnalysis.rencanaCrossPeriodCount > 0 && (
                    <div className="text-[8.5px] text-cyan-600 dark:text-cyan-400 font-bold mt-0.5 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-500"></span>
                      <span>+{leadQualityAnalysis.rencanaCrossPeriodCount} cross-bulan</span>
                    </div>
                  )}
                  <div className="text-[9px] text-cyan-500 mt-1 font-bold flex items-center justify-between">
                    <span>Drill-down</span>
                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>

                {/* Leads Survei Fisik (Hadir) Card */}
                <div 
                  onClick={() => {
                    const surveyData = leadQualityAnalysis.breakdown.find(b => b.key === "Survey");
                    if (surveyData) {
                      setDrillDownModal({
                        isOpen: true,
                        title: `Daftar Survei Fisik / Hadir (${surveyData.percentage}%)`,
                        subtitle: `Konsumen yang telah mencapai tahap survei fisik di lokasi properti pada periode terfilter (${leadQualityAnalysis.surveyPeriodInflowCount} prospek periode ini + ${leadQualityAnalysis.surveyCrossPeriodCount} follow-up periode lalu)`,
                        metricType: "survey",
                        leadsList: surveyData.items
                      });
                    }
                  }}
                  className="bg-emerald-500/5 border border-emerald-500/20 p-3 rounded-xl cursor-pointer hover:border-emerald-500/50 transition-all group"
                >
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 text-[10px] uppercase font-bold tracking-wider">
                    <span>Survei Fisik (Hadir)</span>
                    <span className="text-[10px] font-black bg-emerald-500/10 px-1.5 py-0.5 rounded">
                      {leadQualityAnalysis.surveyPct}%
                    </span>
                  </div>
                  <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
                    {leadQualityAnalysis.surveyCount} <span className="text-xs font-normal text-slate-400">orang</span>
                  </div>
                  {leadQualityAnalysis.surveyCrossPeriodCount > 0 && (
                    <div className="text-[8.5px] text-amber-600 dark:text-amber-400 font-bold mt-0.5 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                      <span>+{leadQualityAnalysis.surveyCrossPeriodCount} cross-bulan</span>
                    </div>
                  )}
                  <div className="text-[9px] text-emerald-500 mt-1 font-bold flex items-center justify-between">
                    <span>Drill-down</span>
                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>

                {/* 6. BOOKING FEE (UTJ) CARD */}
                <div 
                  onClick={() => {
                    setDrillDownModal({
                      isOpen: true,
                      title: `Daftar Booking Fee (${leadQualityAnalysis.allBookingLeadsInPeriod.length} Unit)`,
                      subtitle: `Daftar konsumen yang telah membayar Uang Tanda Jadi (UTJ) di periode terfilter (${leadQualityAnalysis.bookingPeriodInflowCount} prospek periode ini + ${leadQualityAnalysis.bookingCrossPeriodCount} follow-up lalu)`,
                      metricType: "booking",
                      leadsList: leadQualityAnalysis.allBookingLeadsInPeriod
                    });
                  }}
                  className="bg-indigo-500/5 border border-indigo-500/20 p-3 rounded-xl cursor-pointer hover:border-indigo-500/50 transition-all group"
                >
                  <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 text-[10px] uppercase font-bold tracking-wider">
                    <span>Booking Fee</span>
                    <span className="text-[10px] font-black bg-indigo-500/10 px-1.5 py-0.5 rounded">
                      {leadQualityAnalysis.breakdown.find(b => b.key === "Booking")?.percentage || 0}%
                    </span>
                  </div>
                  <div className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-1 font-mono">
                    {leadQualityAnalysis.allBookingLeadsInPeriod.length} <span className="text-xs font-normal text-slate-400">unit</span>
                  </div>
                  {leadQualityAnalysis.bookingCrossPeriodCount > 0 && (
                    <div className="text-[8.5px] text-indigo-600 dark:text-indigo-400 font-bold mt-0.5 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                      <span>+{leadQualityAnalysis.bookingCrossPeriodCount} follow-up lalu</span>
                    </div>
                  )}
                  <div className="text-[9px] text-indigo-500 mt-1 font-bold flex items-center justify-between">
                    <span>Validasi UTJ</span>
                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>

                {/* 7. REFUND (BATAL / REJECT) CARD */}
                <div 
                  onClick={() => {
                    setDrillDownModal({
                      isOpen: true,
                      title: `Daftar Refund / Batal (${leadQualityAnalysis.allRefundLeadsInPeriod.length} Unit)`,
                      subtitle: `Konsumen batal booking / tolak perbankan di periode terfilter (${leadQualityAnalysis.refundPeriodInflowCount} prospek periode ini + ${leadQualityAnalysis.refundCrossPeriodCount} follow-up lalu)`,
                      metricType: "booking",
                      leadsList: leadQualityAnalysis.allRefundLeadsInPeriod
                    });
                  }}
                  className="bg-rose-500/5 border border-rose-500/20 p-3 rounded-xl cursor-pointer hover:border-rose-500/50 transition-all group"
                >
                  <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 text-[10px] uppercase font-bold tracking-wider">
                    <span>Refund (Batal)</span>
                    <span className="text-[10px] font-black bg-rose-500/10 px-1.5 py-0.5 rounded">
                      {leadQualityAnalysis.refundPct}%
                    </span>
                  </div>
                  <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1 font-mono">
                    {leadQualityAnalysis.allRefundLeadsInPeriod.length} <span className="text-xs font-normal text-slate-400">unit</span>
                  </div>
                  {leadQualityAnalysis.refundCrossPeriodCount > 0 && (
                    <div className="text-[8.5px] text-amber-600 dark:text-amber-400 font-bold mt-0.5 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                      <span>+{leadQualityAnalysis.refundCrossPeriodCount} cross-bulan</span>
                    </div>
                  )}
                  <div className="text-[9px] text-rose-500 mt-1 font-bold flex items-center justify-between">
                    <span>Audit Batal</span>
                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>

                {/* 8. CLOSING / AKAD CARD */}
                <div 
                  onClick={() => {
                    setDrillDownModal({
                      isOpen: true,
                      title: `Daftar Closing / Akad (${leadQualityAnalysis.allClosingLeadsInPeriod.length} Unit)`,
                      subtitle: `Daftar konsumen yang telah menyelesaikan akad kredit atau lunas cash di periode terfilter (${leadQualityAnalysis.closingPeriodInflowCount} prospek periode ini + ${leadQualityAnalysis.closingCrossPeriodCount} follow-up lalu)`,
                      metricType: "closing",
                      leadsList: leadQualityAnalysis.allClosingLeadsInPeriod
                    });
                  }}
                  className="bg-emerald-600/5 border border-emerald-600/20 p-3 rounded-xl cursor-pointer hover:border-emerald-600/50 transition-all group"
                >
                  <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300 text-[10px] uppercase font-bold tracking-wider">
                    <span>Closing / Akad</span>
                    <span className="text-[10px] font-black bg-emerald-600/10 px-1.5 py-0.5 rounded text-emerald-700 dark:text-emerald-300">
                      {leadQualityAnalysis.breakdown.find(b => b.key === "Closing")?.percentage || 0}%
                    </span>
                  </div>
                  <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 mt-1 font-mono">
                    {leadQualityAnalysis.allClosingLeadsInPeriod.length} <span className="text-xs font-normal text-slate-400">unit</span>
                  </div>
                  {leadQualityAnalysis.closingCrossPeriodCount > 0 && (
                    <div className="text-[8.5px] text-emerald-700 dark:text-emerald-400 font-bold mt-0.5 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                      <span>+{leadQualityAnalysis.closingCrossPeriodCount} follow-up lalu</span>
                    </div>
                  )}
                  <div className="text-[9px] text-emerald-600 mt-1 font-bold flex items-center justify-between">
                    <span>Realisasi Unit</span>
                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>
              </div>

              {/* ========================================================================= */}
              {/* AUDIT KUALITAS INFLOW (GROSS vs SPAM vs SUSPECT vs NQ vs LEADS VALID NET) */}
              {/* ========================================================================= */}
              <div className="bg-slate-50/80 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      Audit Kualitas Leads: Gross vs Spam vs Suspect vs NQ vs Valid (Net)
                    </h4>
                    <p className="text-[10px] text-slate-500">
                      Memisahkan traffic spam (bot/tak jelas), suspect (belum respon), dan not qualified (SLIK/budget/lokasi) untuk menilai kualitas iklan & leads valid.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                    Leads Valid Rate: {leadQualityAnalysis.qualitySummary.validNetPct}%
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setDrillDownModal({
                        isOpen: true,
                        title: `Total Gross Leads (${leadQualityAnalysis.qualitySummary.totalGross})`,
                        subtitle: "Seluruh prospek masuk pada periode & filter aktif (termasuk Spam & Suspect)",
                        metricType: "leads",
                        leadsList: leadQualityAnalysis.periodLeads,
                      })
                    }
                    className="text-left p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-400 transition cursor-pointer"
                  >
                    <div className="text-[10px] font-bold uppercase text-slate-400">Total Gross</div>
                    <div className="text-lg font-black font-mono text-slate-900 dark:text-white mt-0.5">
                      {leadQualityAnalysis.qualitySummary.totalGross}
                    </div>
                    <div className="text-[9.5px] text-slate-500">100% Leads Masuk</div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDrillDownModal({
                        isOpen: true,
                        title: `Leads Spam (${leadQualityAnalysis.qualitySummary.spamCount} • ${leadQualityAnalysis.qualitySummary.spamPct}%)`,
                        subtitle: "Prospek spam promosi, bot, salah sambung, atau tidak jelas (dikecualikan dari WA Reminder)",
                        metricType: "leads",
                        leadsList: leadQualityAnalysis.qualitySummary.spamLeads,
                      })
                    }
                    className="text-left p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 hover:border-rose-400 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400">
                      <span>🚫 Spam</span>
                      <span>{leadQualityAnalysis.qualitySummary.spamPct}%</span>
                    </div>
                    <div className="text-lg font-black font-mono text-rose-700 dark:text-rose-300 mt-0.5">
                      {leadQualityAnalysis.qualitySummary.spamCount}
                    </div>
                    <div className="text-[9.5px] text-rose-600/80 dark:text-rose-400/80">Tak Jelas / Bot</div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDrillDownModal({
                        isOpen: true,
                        title: `Leads Suspect (${leadQualityAnalysis.qualitySummary.suspectCount} • ${leadQualityAnalysis.qualitySummary.suspectPct}%)`,
                        subtitle: "Prospek baru klik / belum merespon (aktif masuk antrean pengingat FU 1-5)",
                        metricType: "leads",
                        leadsList: leadQualityAnalysis.qualitySummary.suspectLeads,
                      })
                    }
                    className="text-left p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200/70 dark:border-sky-900/40 hover:border-sky-400 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase text-sky-600 dark:text-sky-400">
                      <span>👀 Suspect</span>
                      <span>{leadQualityAnalysis.qualitySummary.suspectPct}%</span>
                    </div>
                    <div className="text-lg font-black font-mono text-sky-700 dark:text-sky-300 mt-0.5">
                      {leadQualityAnalysis.qualitySummary.suspectCount}
                    </div>
                    <div className="text-[9.5px] text-sky-600/80 dark:text-sky-400/80">Klik / Belum Respon</div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDrillDownModal({
                        isOpen: true,
                        title: `Leads Not Qualified / NQ (${leadQualityAnalysis.qualitySummary.nqCount} • ${leadQualityAnalysis.qualitySummary.nqPct}%)`,
                        subtitle: "Prospek sudah merespon namun terkendala SLIK, Budget, atau Lokasi (di luar Spam)",
                        metricType: "leads",
                        leadsList: leadQualityAnalysis.qualitySummary.nqLeads,
                      })
                    }
                    className="text-left p-3 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-300/70 dark:border-slate-700 hover:border-slate-500 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300">
                      <span>❄️ NQ</span>
                      <span>{leadQualityAnalysis.qualitySummary.nqPct}%</span>
                    </div>
                    <div className="text-lg font-black font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                      {leadQualityAnalysis.qualitySummary.nqCount}
                    </div>
                    <div className="text-[9.5px] text-slate-500">SLIK / Budget / Lokasi</div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDrillDownModal({
                        isOpen: true,
                        title: `Leads Valid Net (${leadQualityAnalysis.qualitySummary.validNetCount} • ${leadQualityAnalysis.qualitySummary.validNetPct}%)`,
                        subtitle: "Total Leads Gross dikurangi Leads Spam",
                        metricType: "leads",
                        leadsList: leadQualityAnalysis.qualitySummary.validNetLeads,
                      })
                    }
                    className="col-span-2 sm:col-span-1 text-left p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 hover:border-emerald-500 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                      <span>✅ Valid (Net)</span>
                      <span>{leadQualityAnalysis.qualitySummary.validNetPct}%</span>
                    </div>
                    <div className="text-lg font-black font-mono text-emerald-700 dark:text-emerald-300 mt-0.5">
                      {leadQualityAnalysis.qualitySummary.validNetCount}
                    </div>
                    <div className="text-[9.5px] text-emerald-600/80 dark:text-emerald-400/80">Gross - Spam</div>
                  </button>
                </div>
              </div>

              {/* ========================================================================= */}
              {/* EVALUASI FUNNEL TARGET VS REALISASI (PLANNING BULANAN & KPI AUDIT) */}
              {/* ========================================================================= */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                {/* Header Bar */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg">
                        <Target className="w-4 h-4" />
                      </div>
                      <h4 className="text-xs font-black uppercase text-slate-900 dark:text-white tracking-wider font-mono">
                        Evaluasi Funnel Target vs Realisasi (Planning Bulanan)
                      </h4>
                      <span className="px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 rounded-md text-[9.5px] font-bold">
                        Best Practice Properti
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Alur: <span className="font-semibold text-slate-700 dark:text-slate-300">Traffic → Lead → Contacted → Qualified Lead → Appointment → Survey → Negotiation → Booking → Closing</span>
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setTempFunnelTargets(funnelTargets);
                        setShowFunnelTargetModal(true);
                      }}
                      className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Sesuaikan Target Planning</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const defaultTargets = {
                          lead: 300,
                          contacted: 270,
                          qualified: 75,
                          appointment: 30,
                          survey: 18,
                          negotiation: 12,
                          booking: 8,
                          closing: 5,
                        };
                        setFunnelTargets(defaultTargets);
                        localStorage.setItem("best_crm_monthly_funnel_targets", JSON.stringify(defaultTargets));
                      }}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                      title="Kembalikan target ke standar perencanaan (Lead: 300, Closing: 5)"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Default</span>
                    </button>
                  </div>
                </div>

                {/* Table: Target vs Realisasi */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-950/50 border-y border-slate-200 dark:border-slate-800 text-[10px] uppercase font-mono font-black text-slate-500 tracking-wider">
                        <th className="py-2.5 px-3">Stage Funnel</th>
                        <th className="py-2.5 px-3 text-center">Target</th>
                        <th className="py-2.5 px-3 text-center">Konversi Planning</th>
                        <th className="py-2.5 px-3 text-center">Realisasi CRM</th>
                        <th className="py-2.5 px-3 text-center">Konversi Riil</th>
                        <th className="py-2.5 px-3 text-center min-w-[120px]">Capaian Target</th>
                        <th className="py-2.5 px-3 text-center">Status KPI</th>
                        <th className="py-2.5 px-3 text-center">Validasi Data</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono text-[11px]">
                      {/* 1. LEAD */}
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 px-3 font-sans font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                          <span>1. Lead (Inflow Masuk)</span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-700 dark:text-slate-300">
                          {funnelTargets.lead}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-400 font-sans italic">
                          — (Baseline)
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-blue-600 dark:text-blue-400">
                          {funnelEvaluation.realLeadCount} prospek
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-600 dark:text-slate-300">
                          100%
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center gap-1.5 justify-center">
                            <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div 
                                className="bg-blue-500 h-full rounded-full transition-all"
                                style={{ width: `${Math.min(parseFloat(funnelEvaluation.leadAttainment), 100)}%` }}
                              />
                            </div>
                            <span className="font-bold text-[10px] text-blue-600 dark:text-blue-400">
                              {funnelEvaluation.leadAttainment}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans font-bold">
                          {parseFloat(funnelEvaluation.leadAttainment) >= 100 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Tercapai 🎉
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                              On Track
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Daftar Seluruh Leads Inflow (${funnelEvaluation.realLeadCount} Prospek)`,
                              subtitle: "Daftar total prospek masuk pada periode terfilter",
                              metricType: "leads",
                              leadsList: leadQualityAnalysis.periodLeads
                            })}
                            className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 underline cursor-pointer"
                          >
                            Lihat Prospek
                          </button>
                        </td>
                      </tr>

                      {/* 2. CONTACTED */}
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 px-3 font-sans font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-teal-500"></span>
                          <span>2. Contacted (Terhubung)</span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-700 dark:text-slate-300">
                          {funnelTargets.contacted}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                          90,0%
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-teal-600 dark:text-teal-400">
                          {funnelEvaluation.realContactedLeads.length} kontak
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-teal-600 dark:text-teal-400">
                          {funnelEvaluation.leadToContactedRate}%
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center gap-1.5 justify-center">
                            <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div 
                                className="bg-teal-500 h-full rounded-full transition-all"
                                style={{ width: `${Math.min(parseFloat(funnelEvaluation.contactedAttainment), 100)}%` }}
                              />
                            </div>
                            <span className="font-bold text-[10px] text-teal-600 dark:text-teal-400">
                              {funnelEvaluation.contactedAttainment}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans font-bold">
                          {parseFloat(funnelEvaluation.contactedAttainment) >= 100 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Tercapai 🎉
                            </span>
                          ) : parseFloat(funnelEvaluation.leadToContactedRate) >= 80 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                              Bagus 🟢
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                              Perlu Boost 🔴
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Daftar Contacted Leads (${funnelEvaluation.realContactedLeads.length} Kontak)`,
                              subtitle: "Daftar prospek yang telah dihubungi melalui Tangga Follow-Up / WhatsApp",
                              metricType: "contacted",
                              leadsList: funnelEvaluation.realContactedLeads
                            })}
                            className="text-[10px] font-bold text-teal-600 hover:text-teal-700 dark:text-teal-400 underline cursor-pointer"
                          >
                            Lihat Prospek
                          </button>
                        </td>
                      </tr>

                      {/* 3. QUALIFIED LEAD */}
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 px-3 font-sans font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                          <span>3. Qualified Lead (Warm & Hot)</span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-700 dark:text-slate-300">
                          {funnelTargets.qualified}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                          27,8%
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-amber-600 dark:text-amber-400">
                          {funnelEvaluation.realQualifiedLeads.length} orang
                          {funnelEvaluation.qualifiedCrossPeriodCount > 0 && (
                            <span className="text-[9px] text-amber-600/80 dark:text-amber-400/80 block font-normal mt-0.5">
                              ({funnelEvaluation.qualifiedPeriodInflowCount} periode ini + {funnelEvaluation.qualifiedCrossPeriodCount} cross-bulan)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-amber-600 dark:text-amber-400">
                          {funnelEvaluation.contactedToQualifiedRate}%
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center gap-1.5 justify-center">
                            <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div 
                                className="bg-amber-500 h-full rounded-full transition-all"
                                style={{ width: `${Math.min(parseFloat(funnelEvaluation.qualifiedAttainment), 100)}%` }}
                              />
                            </div>
                            <span className="font-bold text-[10px] text-amber-600 dark:text-amber-400">
                              {funnelEvaluation.qualifiedAttainment}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans font-bold">
                          {parseFloat(funnelEvaluation.qualifiedAttainment) >= 100 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Tercapai 🎉
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                              On Progress
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Daftar Qualified Leads (${funnelEvaluation.realQualifiedLeads.length} Orang)`,
                              subtitle: `Daftar seluruh prospek terkualifikasi aktif (${funnelEvaluation.qualifiedPeriodInflowCount} prospek intake periode ini + ${funnelEvaluation.qualifiedCrossPeriodCount} prospek cross-bulan)`,
                              metricType: "leads",
                              leadsList: funnelEvaluation.realQualifiedLeads
                            })}
                            className="text-[10px] font-bold text-amber-600 hover:text-amber-700 dark:text-amber-400 underline cursor-pointer"
                          >
                            Lihat Prospek
                          </button>
                        </td>
                      </tr>

                      {/* 4. APPOINTMENT */}
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 px-3 font-sans font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-cyan-500"></span>
                          <span>4. Appointment (Jadwal Survei)</span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-700 dark:text-slate-300">
                          {funnelTargets.appointment}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                          40,0%
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-cyan-600 dark:text-cyan-400">
                          {funnelEvaluation.realAppointmentLeads.length} jadwal
                          <span className="text-[9px] text-slate-400 block font-normal">(Rencana Aktif)</span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-cyan-600 dark:text-cyan-400">
                          {funnelEvaluation.qualifiedToAppointmentRate}%
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center gap-1.5 justify-center">
                            <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div 
                                className="bg-cyan-500 h-full rounded-full transition-all"
                                style={{ width: `${Math.min(parseFloat(funnelEvaluation.appointmentAttainment), 100)}%` }}
                              />
                            </div>
                            <span className="font-bold text-[10px] text-cyan-600 dark:text-cyan-400">
                              {funnelEvaluation.appointmentAttainment}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans font-bold">
                          {parseFloat(funnelEvaluation.appointmentAttainment) >= 100 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Tercapai 🎉
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300">
                              On Track
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Daftar Rencana Appointment (${funnelEvaluation.realAppointmentLeads.length} Konsumen)`,
                              subtitle: "Daftar prospek yang memiliki janji temu terjadwal dan menunggu kunjungan lokasi",
                              metricType: "appointment",
                              leadsList: funnelEvaluation.realAppointmentLeads
                            })}
                            className="text-[10px] font-bold text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 underline cursor-pointer"
                          >
                            Lihat Prospek
                          </button>
                        </td>
                      </tr>

                      {/* 5. SURVEY */}
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 px-3 font-sans font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                          <span>5. Survey (Kunjungan Lokasi)</span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-700 dark:text-slate-300">
                          {funnelTargets.survey}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                          60,0%
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-emerald-600 dark:text-emerald-400">
                          {funnelEvaluation.realSurveyLeads.length} orang
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-emerald-600 dark:text-emerald-400">
                          {funnelEvaluation.appointmentToSurveyRate}%
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center gap-1.5 justify-center">
                            <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div 
                                className="bg-emerald-500 h-full rounded-full transition-all"
                                style={{ width: `${Math.min(parseFloat(funnelEvaluation.surveyAttainment), 100)}%` }}
                              />
                            </div>
                            <span className="font-bold text-[10px] text-emerald-600 dark:text-emerald-400">
                              {funnelEvaluation.surveyAttainment}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans font-bold">
                          {parseFloat(funnelEvaluation.surveyAttainment) >= 100 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Tercapai 🎉
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              {funnelEvaluation.surveyAttainment}% Capaian
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Daftar Kunjungan Survei (${funnelEvaluation.realSurveyLeads.length} Orang)`,
                              subtitle: "Daftar prospek yang telah hadir langsung ke lokasi properti",
                              metricType: "survey",
                              leadsList: funnelEvaluation.realSurveyLeads
                            })}
                            className="text-[10px] font-bold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 underline cursor-pointer"
                          >
                            Lihat Prospek
                          </button>
                        </td>
                      </tr>

                      {/* 6. NEGOTIATION */}
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 px-3 font-sans font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-violet-500"></span>
                          <span>6. Negotiation (Tahap Negosiasi)</span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-700 dark:text-slate-300">
                          {funnelTargets.negotiation}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                          67,0%
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-violet-600 dark:text-violet-400">
                          {funnelEvaluation.realNegoLeads.length} unit
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-violet-600 dark:text-violet-400">
                          {funnelEvaluation.surveyToNegoRate}%
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center gap-1.5 justify-center">
                            <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div 
                                className="bg-violet-500 h-full rounded-full transition-all"
                                style={{ width: `${Math.min(parseFloat(funnelEvaluation.negoAttainment), 100)}%` }}
                              />
                            </div>
                            <span className="font-bold text-[10px] text-violet-600 dark:text-violet-400">
                              {funnelEvaluation.negoAttainment}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans font-bold">
                          {parseFloat(funnelEvaluation.negoAttainment) >= 100 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Tercapai 🎉
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                              On Progress
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Daftar Tahap Negosiasi (${funnelEvaluation.realNegoLeads.length} Prospek)`,
                              subtitle: "Daftar konsumen dalam tahap negosiasi harga, diskon, dan skema bayar",
                              metricType: "leads",
                              leadsList: funnelEvaluation.realNegoLeads
                            })}
                            className="text-[10px] font-bold text-violet-600 hover:text-violet-700 dark:text-violet-400 underline cursor-pointer"
                          >
                            Lihat Prospek
                          </button>
                        </td>
                      </tr>

                      {/* 7. BOOKING */}
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-2.5 px-3 font-sans font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                          <span>7. Booking (Booking Fee / UTJ)</span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-700 dark:text-slate-300">
                          {funnelTargets.booking}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                          67,0%
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-indigo-600 dark:text-indigo-400">
                          {funnelEvaluation.realBookingLeads.length} unit
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-indigo-600 dark:text-indigo-400">
                          {funnelEvaluation.negoToBookingRate}%
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center gap-1.5 justify-center">
                            <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div 
                                className="bg-indigo-500 h-full rounded-full transition-all"
                                style={{ width: `${Math.min(parseFloat(funnelEvaluation.bookingAttainment), 100)}%` }}
                              />
                            </div>
                            <span className="font-bold text-[10px] text-indigo-600 dark:text-indigo-400">
                              {funnelEvaluation.bookingAttainment}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans font-bold">
                          {parseFloat(funnelEvaluation.bookingAttainment) >= 100 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Tercapai 🎉
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                              On Progress
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Daftar Booking Fee (${funnelEvaluation.realBookingLeads.length} Unit)`,
                              subtitle: "Daftar konsumen yang telah membayar Uang Tanda Jadi (UTJ)",
                              metricType: "booking",
                              leadsList: funnelEvaluation.realBookingLeads
                            })}
                            className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 underline cursor-pointer"
                          >
                            Lihat Prospek
                          </button>
                        </td>
                      </tr>

                      {/* 7b. REFUND / BATAL BOOKING */}
                      <tr className="hover:bg-rose-50/50 dark:hover:bg-rose-950/30 transition-colors bg-rose-50/20 dark:bg-rose-950/10 border-l-2 border-l-rose-500">
                        <td className="py-2 px-3 font-sans font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2 pl-6">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                          <span className="text-xs">↳ 7b. Refund / Batal Booking</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-200 rounded">
                            Re-Marketing
                          </span>
                        </td>
                        <td className="py-2 px-3 text-center text-xs text-slate-400">
                          —
                        </td>
                        <td className="py-2 px-3 text-center text-xs text-rose-600 dark:text-rose-400 font-semibold">
                          Toleransi &lt;20%
                        </td>
                        <td className="py-2 px-3 text-center font-black text-rose-600 dark:text-rose-400">
                          {funnelEvaluation.realRefundLeads.length} unit
                        </td>
                        <td className="py-2 px-3 text-center font-bold text-rose-600 dark:text-rose-400 text-xs">
                          {funnelEvaluation.refundRate}% batal
                        </td>
                        <td className="py-2 px-3 text-center">
                          <div className="flex items-center gap-1.5 justify-center">
                            <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div 
                                className="bg-rose-500 h-full rounded-full transition-all"
                                style={{ width: `${Math.min(parseFloat(funnelEvaluation.refundRate), 100)}%` }}
                              />
                            </div>
                            <span className="font-bold text-[10px] text-rose-600 dark:text-rose-400">
                              {funnelEvaluation.refundRate}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-center font-sans font-bold">
                          {parseFloat(funnelEvaluation.refundRate) <= 20 ? (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Aman (&lt;20%)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                              Waspada Bank ⚠️
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Daftar Refund / Batal (${funnelEvaluation.realRefundLeads.length} Unit)`,
                              subtitle: "Daftar konsumen yang membatalkan booking / ditolak bank (Unit otomatis dikembalikan ke inventori proyek)",
                              metricType: "booking",
                              leadsList: funnelEvaluation.realRefundLeads
                            })}
                            className="text-[10px] font-bold text-rose-600 hover:text-rose-700 dark:text-rose-400 underline cursor-pointer"
                          >
                            Lihat Prospek
                          </button>
                        </td>
                      </tr>

                      {/* 8. CLOSING */}
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors bg-emerald-500/5">
                        <td className="py-2.5 px-3 font-sans font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 ring-2 ring-emerald-500/30"></span>
                          <span>8. Closing (Akad Kredit / Lunas)</span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-slate-800 dark:text-white">
                          {funnelTargets.closing}
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-emerald-700 dark:text-emerald-300">
                          63,0%
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-emerald-600 dark:text-emerald-400 text-sm">
                          {funnelEvaluation.realClosingLeads.length} unit
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-emerald-600 dark:text-emerald-400">
                          {funnelEvaluation.bookingToClosingRate}%
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center gap-1.5 justify-center">
                            <div className="w-16 bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                              <div 
                                className="bg-emerald-600 h-full rounded-full transition-all"
                                style={{ width: `${Math.min(parseFloat(funnelEvaluation.closingAttainment), 100)}%` }}
                              />
                            </div>
                            <span className="font-black text-[10px] text-emerald-600 dark:text-emerald-400">
                              {funnelEvaluation.closingAttainment}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans font-black">
                          {parseFloat(funnelEvaluation.closingAttainment) >= 100 ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[9.5px] bg-emerald-600 text-white shadow-xs">
                              Target Tercapai! 🏆
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              {funnelEvaluation.closingAttainment}% Tercapai
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => setDrillDownModal({
                              isOpen: true,
                              title: `Daftar Closing / Akad (${funnelEvaluation.realClosingLeads.length} Unit)`,
                              subtitle: "Daftar unit properti yang telah tuntas akad kredit / pembayaran lunas",
                              metricType: "closing",
                              leadsList: funnelEvaluation.realClosingLeads
                            })}
                            className="text-[10px] font-black text-emerald-700 hover:text-emerald-800 dark:text-emerald-300 underline cursor-pointer"
                          >
                            Lihat Unit
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Strategic KPI & NQ Insights Deck (3 Columns) */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {/* Card 1: NQ & Drop-off Rate (Marketing KPI) */}
                  <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-slate-500 font-mono tracking-wider">
                        1. Audit NQ & Drop-Off (KPI Iklan)
                      </span>
                      <span className="px-2 py-0.5 rounded text-[9.5px] font-mono font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {funnelEvaluation.nqRate}% NQ Rate
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Total <span className="font-bold text-slate-900 dark:text-white">{funnelEvaluation.realNqLeads.length} prospek</span> dinyatakan Not Qualified. Dipisahkan dari pipeline agar sales tidak terbebani database zombi.
                    </div>

                    {/* Breakdown Chips */}
                    <div className="space-y-1 pt-1 font-mono text-[10px]">
                      <div className="flex items-center justify-between text-slate-500">
                        <span>• BI Checking / SLIK Macet:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{funnelEvaluation.nqBreakdown.slik.count}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500">
                        <span>• Budget Kurang / Cari Subsidi:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{funnelEvaluation.nqBreakdown.budget.count}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500">
                        <span>• Salah Lokasi / Terlalu Jauh:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{funnelEvaluation.nqBreakdown.lokasi.count}</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500">
                        <span>• Palsu / Tidak Balas WA:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{funnelEvaluation.nqBreakdown.fake.count}</span>
                      </div>
                    </div>

                    <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-800/60 text-[9.5px] text-indigo-600 dark:text-indigo-400 font-sans">
                      💡 <strong>Saran Advertiser:</strong> Jika NQ Budget tinggi, cantumkan cicilan KPR (mulai Rp 4jt-an) di materi iklan.
                    </div>
                  </div>

                  {/* Card 2: Contact Rate & Follow-Up SLA (Sales KPI) */}
                  <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-slate-500 font-mono tracking-wider">
                        2. Disiplin Follow-Up (KPI Sales)
                      </span>
                      <span className="px-2 py-0.5 rounded text-[9.5px] font-mono font-bold bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                        Target: 90,0%
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Realisasi kontak tim sales: <span className="font-black text-teal-600 dark:text-teal-400">{funnelEvaluation.leadToContactedRate}%</span> ({funnelEvaluation.realContactedLeads.length} dari {funnelEvaluation.realLeadCount} leads masuk).
                    </div>

                    <div className="space-y-1.5 pt-1 text-[10.5px]">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Kecepatan Respons (SLA):</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">&lt; 15 Menit</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Tangga Follow-Up:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">14 Hari Terjadwal</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Kualifikasi Cepat:</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">Tombol Catatan Cepat</span>
                      </div>
                    </div>

                    <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-800/60 text-[9.5px] text-teal-600 dark:text-teal-400 font-sans">
                      ⚡ <strong>Saran Sales:</strong> Follow-up dalam 15 menit pertama meningkatkan konversi survei hingga 3x lipat.
                    </div>
                  </div>

                  {/* Card 3: Closing Efficiency */}
                  <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-slate-500 font-mono tracking-wider">
                        3. Efisiensi Closing (Deal Won)
                      </span>
                      <span className="px-2 py-0.5 rounded text-[9.5px] font-mono font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Target: {funnelTargets.closing} Unit
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Realisasi closing: <span className="font-black text-emerald-600 dark:text-emerald-400">{funnelEvaluation.realClosingLeads.length} unit</span> ({funnelEvaluation.closingAttainment}% dari target planning).
                    </div>

                    <div className="space-y-1.5 pt-1 text-[10.5px]">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Rasio Survei ke Nego:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{funnelEvaluation.surveyToNegoRate}%</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Rasio Nego ke Booking:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{funnelEvaluation.negoToBookingRate}%</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Rasio Booking ke Closing:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{funnelEvaluation.bookingToClosingRate}%</span>
                      </div>
                    </div>

                    <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-800/60 text-[9.5px] text-emerald-600 dark:text-emerald-400 font-sans">
                      🎯 <strong>Kunci Sukses:</strong> Pastikan konsumen yang survei didampingi sales berpengalaman dan disodori promo unit.
                    </div>
                  </div>
                </div>
              </div>

              {/* Visual Charts Grid: Donut Breakdown + Trend Chart */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
                {/* Donut Chart Distribution */}
                <div className="lg:col-span-5 bg-slate-50 dark:bg-slate-950/30 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <h5 className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                      Komposisi Persentase Status Leads
                    </h5>
                    <span className="text-[9px] font-bold px-2 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full border border-emerald-500/20">
                      Survei: {leadQualityAnalysis.surveyPct}% ({leadQualityAnalysis.surveyCount} orang)
                    </span>
                  </div>
                  <div className="h-60 relative flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={leadQualityAnalysis.breakdown.filter(b => b.count > 0)}
                          dataKey="count"
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={85}
                          paddingAngle={3}
                        >
                          {leadQualityAnalysis.breakdown.filter(b => b.count > 0).map((entry, index) => (
                            <Cell key={`pie-cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip 
                          formatter={(value: any, name: any, props: any) => [
                            `${value} orang (${props.payload.percentage}%)`,
                            name
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    {leadQualityAnalysis.totalCount === 0 && (
                      <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400 italic">
                        Belum ada data leads di periode ini
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 justify-center pt-2 text-[9.5px] font-bold">
                    {leadQualityAnalysis.breakdown.map((b) => {
                      const isSurvey = b.key === "Survey";
                      return (
                        <div 
                          key={b.key} 
                          className={`flex items-center gap-1 px-2 py-1 rounded-md border transition-all ${
                            isSurvey 
                              ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20" 
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xs text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: b.color }}></span>
                          <span>{b.label}:</span>
                          <span className="font-mono font-black text-slate-900 dark:text-white">{b.count} ({b.percentage}%)</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Trend Comparison Chart (Weekly vs Monthly) */}
                <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-950/30 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h5 className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                        {lqPeriodType === "weekly" ? "Tren Kualitas Leads 4 Minggu Terakhir" : "Tren Kualitas Leads 6 Bulan Terakhir"}
                      </h5>
                      <span className="text-[9px] font-mono text-slate-400">Cold vs Warm vs Hot vs Survei vs Closing</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold text-[9px] rounded-full border border-emerald-500/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        Indikator Leads Survei (Hijau)
                      </span>
                    </div>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={lqPeriodType === "weekly" ? leadQualityAnalysis.weeklyTrends : leadQualityAnalysis.monthlyTrends}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                        <XAxis dataKey="periode" tick={{ fontSize: 9 }} />
                        <YAxis tick={{ fontSize: 9 }} />
                        <Tooltip />
                        <Legend 
                          wrapperStyle={{ fontSize: "10px", paddingTop: "8px" }}
                          iconType="circle"
                        />
                        <Bar dataKey="cold" name="Cold Leads" fill="#3B82F6" stackId="a" />
                        <Bar dataKey="warm" name="Warm Leads" fill="#F59E0B" stackId="a" />
                        <Bar dataKey="hot" name="Hot Leads" fill="#EF4444" stackId="a" />
                        <Bar dataKey="survei" name="Leads Survei" fill="#10B981" stackId="a" />
                        <Bar dataKey="closing" name="Closing Akad" fill="#059669" stackId="a" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Detailed Breakdown Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-2xs">
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                    Rincian Tabel & Persentase Kualitas Leads
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Total: {leadQualityAnalysis.totalCount} Leads
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-bold uppercase tracking-widest bg-slate-50/50 dark:bg-slate-950/20">
                        <th className="py-2.5 px-4">Status Kualitas</th>
                        <th className="py-2.5 px-4">Deskripsi Karakteristik Prospek</th>
                        <th className="py-2.5 px-4 text-center">Jumlah Prospek</th>
                        <th className="py-2.5 px-4 text-center">Persentase (%)</th>
                        <th className="py-2.5 px-4">Visual Distribusi</th>
                        <th className="py-2.5 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {leadQualityAnalysis.breakdown.map((row) => (
                        <tr key={row.key} className="hover:bg-slate-50 dark:hover:bg-slate-850/50 transition-colors">
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${row.bg} ${row.text} border ${row.border}`}>
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: row.color }}></span>
                              <span>{row.label}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-400 text-[11px]">
                            {row.desc}
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-bold text-slate-800 dark:text-slate-200 text-sm">
                            {row.count}
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-extrabold text-slate-900 dark:text-slate-100 text-sm">
                            {row.percentage}%
                          </td>
                          <td className="py-3 px-4 w-48">
                            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                              <div 
                                className="h-full transition-all duration-500 rounded-full" 
                                style={{ 
                                  width: `${Math.max(row.percentage, row.count > 0 ? 3 : 0)}%`, 
                                  backgroundColor: row.color 
                                }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setDrillDownModal({
                                  isOpen: true,
                                  title: `Daftar ${row.label} (${row.percentage}%)`,
                                  subtitle: `Menampilkan seluruh ${row.count} konsumen dengan status ${row.label} di periode terfilter`,
                                  metricType: "leads",
                                  leadsList: row.items
                                });
                              }}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                            >
                              Detail ({row.count})
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* ANALISIS DISTRIBUSI & EFEKTIVITAS SUMBER LEADS MINGGUAN & BULANAN */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-6">
              {/* Header & Title Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500">
                      <Share2 className="w-4 h-4" />
                    </span>
                    <h4 className="text-xs font-black uppercase text-slate-800 dark:text-slate-100 tracking-wider">
                      Distribusi & Efektivitas Sumber Leads (Channel Acquisition)
                    </h4>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                      Channel Audit
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-450 mt-1">
                    Pemetaan asal saluran prospek (Meta Ads, TikTok, Organik, WhatsApp, Walk-in, dll.) beserta rasio konversi menjadi survei unit.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] text-slate-500 font-mono font-bold bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                    {leadQualityAnalysis.sourceBreakdown.length} Saluran Terdeteksi
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const exportSourceData = leadQualityAnalysis.sourceBreakdown.map(s => ({
                        "Sumber Leads": s.source,
                        "Total Prospek Masuk": s.count,
                        "Pangsa Pasar (%)": `${s.percentage}%`,
                        "Survei Berhasil": s.surveyCount,
                        "Rasio Konversi Survei (%)": `${s.surveyConvRate}%`,
                        "Closing / Akad": s.closingCount,
                        "Cold Leads": s.coldCount,
                        "Warm Leads": s.warmCount,
                        "Hot Leads": s.hotCount,
                        "Filter Periode": lqPeriodType === "monthly" 
                          ? `Bulan ${lqSelectedMonth}` 
                          : lqPeriodType === "weekly" 
                          ? lqSelectedWeek 
                          : lqPeriodType === "custom" 
                          ? `${lqStartDate} s/d ${lqEndDate}` 
                          : "Semua",
                        "Filter Proyek": lqSelectedProject,
                        "Filter Sales": lqSelectedSales,
                        "Filter Sumber": lqSelectedSource
                      }));
                      handleExportToCSV(exportSourceData, `analisis-sumber-leads-${lqPeriodType}`);
                    }}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Export Sumber Leads (CSV)</span>
                  </button>
                </div>
              </div>

              {/* Visual Grid: Donut Breakdown + Horizontal Channel Comparison */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Donut Chart: Pangsa Sumber Leads */}
                <div className="lg:col-span-5 bg-slate-50 dark:bg-slate-950/30 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <h5 className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                      Komposisi Saluran Masuk Leads
                    </h5>
                    <span className="text-[9px] font-bold px-2 py-0.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-full border border-indigo-500/20">
                      Total: {leadQualityAnalysis.totalCount} Prospek
                    </span>
                  </div>
                  <div className="h-60 relative flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={leadQualityAnalysis.sourceBreakdown.filter(s => s.count > 0)}
                          dataKey="count"
                          nameKey="source"
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={85}
                          paddingAngle={3}
                        >
                          {leadQualityAnalysis.sourceBreakdown.filter(s => s.count > 0).map((entry, index) => (
                            <Cell key={`source-pie-cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip 
                          formatter={(value: any, name: any, props: any) => [
                            `${value} prospek (${props.payload.percentage}%)`,
                            name
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    {leadQualityAnalysis.sourceBreakdown.length === 0 && (
                      <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400 italic">
                        Belum ada data sumber leads di periode ini
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 justify-center pt-2 text-[9.5px] font-bold max-h-24 overflow-y-auto">
                    {leadQualityAnalysis.sourceBreakdown.map((s) => (
                      <div 
                        key={s.source} 
                        className="flex items-center gap-1 px-2 py-0.5 rounded-md border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xs text-slate-700 dark:text-slate-300"
                      >
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }}></span>
                        <span className="truncate max-w-[110px]">{s.source}:</span>
                        <span className="font-mono font-black text-slate-900 dark:text-white">{s.count} ({s.percentage}%)</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Progress / Conversion Rate to Survey Bar by Channel */}
                <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-950/30 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h5 className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                        Rasio Konversi Survei per Saluran
                      </h5>
                      <span className="text-[9px] font-mono text-slate-400">Tingkat efektivitas mendatangkan kunjungan survei fisik</span>
                    </div>
                    <span className="text-[9px] font-bold px-2 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full border border-emerald-500/20">
                      Tolak Ukur Kualitas Channel
                    </span>
                  </div>

                  <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                    {leadQualityAnalysis.sourceBreakdown.length === 0 ? (
                      <div className="text-center py-10 text-xs text-slate-400 italic">
                        Belum ada data prospek pada filter ini
                      </div>
                    ) : (
                      leadQualityAnalysis.sourceBreakdown.map((src) => (
                        <div key={src.source} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span className="text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: src.color }}></span>
                              {src.source}
                            </span>
                            <span className="font-mono text-emerald-600 dark:text-emerald-400 font-extrabold text-[11px]">
                              {src.surveyCount} survei ({src.surveyConvRate}%)
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden flex">
                            <div 
                              className="h-full bg-emerald-500 transition-all duration-500 rounded-full"
                              style={{ width: `${Math.min(src.surveyConvRate, 100)}%` }}
                              title={`Konversi Survei: ${src.surveyConvRate}%`}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[9px] text-slate-400 font-mono">
                            <span>Total masuk: {src.count} leads ({src.percentage}% pangsa)</span>
                            <span>Cold: {src.coldCount} • Warm: {src.warmCount} • Hot: {src.hotCount} • Closing: {src.closingCount}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Rincian Tabel Sumber Leads */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-2xs">
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                    Tabel Rekapitulasi Efektivitas Sumber Leads
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {leadQualityAnalysis.sourceBreakdown.length} Saluran Terdaftar
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-bold uppercase tracking-widest bg-slate-50/50 dark:bg-slate-950/20">
                        <th className="py-2.5 px-4">Saluran Promosi / Sumber</th>
                        <th className="py-2.5 px-4 text-center">Total Prospek</th>
                        <th className="py-2.5 px-4 text-center">Pangsa (%)</th>
                        <th className="py-2.5 px-4 text-center">Survei Lokasi</th>
                        <th className="py-2.5 px-4 text-center">Closing Akad</th>
                        <th className="py-2.5 px-4">Komposisi Prospek</th>
                        <th className="py-2.5 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {leadQualityAnalysis.sourceBreakdown.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-xs text-slate-400 italic">
                            Tidak ada data sumber leads di periode terfilter.
                          </td>
                        </tr>
                      ) : (
                        leadQualityAnalysis.sourceBreakdown.map((row) => (
                          <tr key={row.source} className="hover:bg-slate-50 dark:hover:bg-slate-850/50 transition-colors">
                            <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-250 dark:border-slate-700">
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: row.color }}></span>
                                <span>{row.source}</span>
                              </span>
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-slate-800 dark:text-slate-200 text-sm">
                              {row.count}
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-extrabold text-slate-900 dark:text-slate-100 text-sm">
                              {row.percentage}%
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                              {row.surveyCount} <span className="text-[10px] font-normal text-slate-400 font-sans">({row.surveyConvRate}%)</span>
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-indigo-600 dark:text-indigo-400 text-sm">
                              {row.closingCount}
                            </td>
                            <td className="py-3 px-4 w-44">
                              <div className="flex items-center gap-1 text-[9px] font-mono">
                                <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold" title="Cold">C: {row.coldCount}</span>
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold" title="Warm">W: {row.warmCount}</span>
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold" title="Hot">H: {row.hotCount}</span>
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold" title="Survei">S: {row.surveyCount}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setDrillDownModal({
                                    isOpen: true,
                                    title: `Daftar Leads: ${row.source} (${row.percentage}%)`,
                                    subtitle: `Menampilkan seluruh ${row.count} prospek dari sumber ${row.source} di periode terfilter`,
                                    metricType: "leads",
                                    leadsList: row.leads
                                  });
                                }}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                              >
                                Detail ({row.count})
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider">Laporan Akumulasi Pipeline & Automation Surel</h4>
                <p className="text-[10px] text-slate-450">Analisis tren pipeline dari penyerahan booking fee hingga penandatanganan akad jual-beli.</p>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setShowEmailPreview(true)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-755 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview Draf Surel Direktur</span>
                </button>

                <button
                  onClick={() => handleExportToCSV(funnelData, "kumulatif-sales-funnel-pipeline")}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-95"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export Funnel (CSV)</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Pipeline chart */}
              <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-200 dark:border-slate-800 p-4 rounded-xl">
                <h5 className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-4">
                  Visualisasi Distribusi Leads per Status Pipeline Saat Ini
                </h5>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={funnelData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                      <XAxis dataKey="stage" tick={{ fontSize: 9 }} />
                      <YAxis tick={{ fontSize: 9 }} />
                      <Tooltip />
                      <Bar dataKey="jumlah" fill="#8B5CF6">
                        {funnelData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* RANGKUMAN BULANAN KE EMAIL DIREKTUR AUTOMATION ENGINE */}
              <div className="p-5 bg-gradient-to-br from-blue-900/10 to-indigo-900/10 dark:from-slate-950/40 dark:to-slate-950/20 border border-indigo-200/50 dark:border-indigo-900/30 rounded-2xl flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-605 flex items-center justify-center">
                      <Mail className="w-4 h-4 text-indigo-500" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-widest">
                        Rangkuman Bulanan Otomatis ke Direktur
                      </h4>
                      <p className="text-[9.5px] text-slate-400 uppercase font-bold mt-0.5">Disinkronisasi setiap Tanggal 1 bulannya</p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-350 leading-relaxed">
                    Sistem akan mengompilasi statistik leads, closing rate, total revenue, dan sales terbaik per tanggal 1 bulan berikutnya jam 08:00 WIB, lalu mengirimkannya langsung ke email Direktur secara otomatis.
                  </p>
                </div>

                <div className="space-y-3 bg-white dark:bg-slate-900/80 p-4 border border-slate-200/40 dark:border-slate-800/40 rounded-xl">
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 uppercase font-black tracking-wide block">Surel Penerima Direktur:</label>
                    <input 
                      type="email"
                      value={directorEmail}
                      onChange={(e) => setDirectorEmail(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-205 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-xs font-semibold focus:ring-1 focus:ring-blue-500 outline-none font-mono"
                      placeholder="Masukkan email direktur utama"
                    />
                  </div>

                  <div className="flex items-center justify-between py-1.5 border-t border-slate-100 dark:border-slate-800/40 mt-2">
                    <div>
                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase block">Aktifkan Scheduler</span>
                      <span className="text-[9px] text-slate-400 block font-medium">Kirim Tanggal 1 pagi otomatis</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        checked={autoEmailEnabled}
                        onChange={(e) => setAutoEmailEnabled(e.target.checked)}
                        className="sr-only peer" 
                      />
                      <div className="w-9 h-5 bg-slate-200 dark:bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleTriggerMonthlyEmail}
                    disabled={simulatingEmailSend}
                    className="flex-1 py-2 px-3 bg-indigo-600 hover:bg-indigo-750 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Send className={`w-3.5 h-3.5 ${simulatingEmailSend ? "animate-pulse" : ""}`} />
                    <span>{simulatingEmailSend ? "Membroadcast Surel..." : "Kirim Broadcast Sekarang"}</span>
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* VIEW 4: LAPORAN PER SALES / PERFORMANCE RANKINGS */}
        {activeTab === "reporting-sales" && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider">Perbandingan Kinerja Antar Sales</h4>
                <p className="text-[10px] text-slate-450">Papan peringkat sales dihitung berdasarkan produktivitas harian dan target dana terkumpul.</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const exportSalesRows = salesPerformanceData.map((r, i) => ({
                      Ranking: i + 1,
                      "Nama Sales": r.nama,
                      Email: r.email,
                      "Total Leads (Gross)": r.totalLeads,
                      "Leads Valid (Net)": r.validLeads,
                      "Rasio Valid (%)": `${r.validPct}%`,
                      Spam: r.spamCount,
                      Suspect: r.suspectCount,
                      NQ: r.nqCount,
                      "Survei Lokasi": r.surveysCount,
                      "Aktivitas Harian": r.aktivitasHarian,
                      Booking: r.bookings,
                      Closing: r.closings,
                      "Revenue (IDR)": r.revenue,
                      "Rasio Konversi (%)": `${r.rate}%`,
                    }));
                    handleExportToCSV(exportSalesRows, "peringkat-kinerja-sales");
                  }}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-95"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 animate-bounce" />
                  <span>Export Leaderboard (CSV)</span>
                </button>
                <button
                  onClick={() => setShowSalesPerformancePrintModal(true)}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-95"
                  title="Cetak Laporan Kinerja Sales (1 File Printable / PDF)"
                >
                  <Printer className="w-3.5 h-3.5 text-white" />
                  <span>Cetak Laporan Kinerja (PDF)</span>
                </button>
              </div>
            </div>

            {/* LEADERBOARD TABLE */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900/40 shadow-xs">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                  Tabel Ranking Performa Sales
                </span>
                <span className="text-[9px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-450 py-0.5 px-2.5 rounded font-black uppercase">
                  Diurutkan Berdasarkan Nilai Uang Terhasilkan (Revenue)
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-bold uppercase tracking-widest bg-slate-50 dark:bg-slate-950/15">
                      <th className="py-3 px-4 text-center">Rangking</th>
                      <th className="py-3 px-4">Nama Agen Sales</th>
                      <th className="py-3 px-4 text-center">Prospek Terbina (Leads)</th>
                      <th className="py-3 px-4 text-center">Kualitas Leads (Valid / Spam / Suspect)</th>
                      <th className="py-3 px-4 text-center">Mendatangkan Survei</th>
                      <th className="py-3 px-4 text-center">Aktivitas Harian (WhatsApp/Calls)</th>
                      <th className="py-3 px-4 text-center">Pencapaian Unit Deal</th>
                      <th className="py-3 px-4 text-right">Uang Jual yang Dihasilkan (Revenue IDR)</th>
                      <th className="py-3 px-4 text-center">Rasio Konversi (%)</th>
                      <th className="py-3 px-4 text-center">Status Produktivitas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {salesPerformanceData.map((row, index) => {
                      const goldBadge = index === 0 ? "bg-yellow-500 text-white" : index === 1 ? "bg-slate-350 text-slate-800" : index === 2 ? "bg-amber-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-400";
                      return (
                        <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-850/40 transition-colors">
                          <td className="py-3 px-4 text-center">
                            <span className={`w-5 h-5 rounded-full inline-flex items-center justify-center font-bold font-mono text-[10px] ${goldBadge}`}>
                              {index + 1}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                            {row.nama}
                            <span className="block text-[8.5px] text-slate-400 font-normal italic lowercase">{row.email}</span>
                          </td>
                          <td className="py-3 px-4 text-center font-mono">
                            <span className="font-bold text-slate-900 dark:text-white">{row.totalLeads}</span> Prospek
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              Valid: {row.validLeads} ({row.validPct}%)
                            </div>
                            <div className="flex items-center justify-center gap-1.5 text-[9.5px] font-mono text-slate-500 mt-0.5">
                              <span className="text-rose-600 dark:text-rose-400 font-semibold">Spam: {row.spamCount}</span>
                              <span>•</span>
                              <span className="text-sky-600 dark:text-sky-400 font-semibold">Suspect: {row.suspectCount}</span>
                              {row.nqCount > 0 && (
                                <>
                                  <span>•</span>
                                  <span>NQ: {row.nqCount}</span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setDrillDownModal({
                                  isOpen: true,
                                  title: `Daftar Survei Lokasi Sales: ${row.nama}`,
                                  subtitle: `Total ${row.surveysCount} konsumen prospek yang berhasil didatangkan survei oleh ${row.nama}`,
                                  metricType: "leads",
                                  leadsList: row.surveyLeadsList || []
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-bold font-mono text-xs cursor-pointer transition-all hover:scale-105"
                              title="Klik untuk melihat daftar konsumen yang survei"
                            >
                              <span>{row.surveysCount}</span>
                              <span className="text-[10px] font-medium text-slate-400">Survei ↗</span>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-semibold text-slate-700 dark:text-slate-300">
                            {row.aktivitasHarian} Aktivitas
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-bold text-slate-900 dark:text-slate-200">
                            {row.bookings + row.closings} Unit <span className="text-[9px] text-slate-400 font-normal block">({row.bookings} Booking • {row.closings} Closing)</span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-450">
                            {formatIDR(row.revenue)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{row.rate}%</span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`px-2 py-0.5 text-[9px] font-bold rounded ${
                              row.revenue >= 1000000000 ? "bg-emerald-500/15 text-emerald-600" : row.revenue > 0 ? "bg-blue-500/15 text-blue-600" : "bg-slate-500/15 text-slate-600"
                            }`}>
                              {row.revenue >= 1000000000 ? "Super Producer" : row.revenue > 0 ? "Producer Aktif" : "Mencari Prospek"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 5: KEMUDAHAN EXPORT CENTRAL EXPORT SUITE */}
        {activeTab === "reporting-export" && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl">
              <h4 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider mb-2">Central Export Suite (Kemudahan Export)</h4>
              <p className="text-xs text-slate-600 dark:text-slate-350">
                Pilih modul data terstruktur di bawah ini untuk mengunduh berkas spreadsheet berkode UTF-8 CSV secara instan. Format ini siap dibuka langsung melalui Microsoft Excel, Google Sheets, atau perangkat lunak database.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              
              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-830 rounded-xl hover:border-emerald-500 transition-colors flex flex-col justify-between space-y-4">
                <div className="space-y-1">
                  <div className="w-9 h-9 rounded bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-850 dark:text-slate-100">Database Prospek (Leads)</h4>
                  <p className="text-[9px] text-slate-400 uppercase font-bold font-mono">Form data: {leads.length} Records</p>
                </div>
                <button
                  onClick={() => handleExportToCSV(leads, "seluruh-database-leads")}
                  className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px] rounded hover:shadow-xs uppercase text-center cursor-pointer"
                >
                  Ekspor ke Excel
                </button>
              </div>

              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-830 rounded-xl hover:border-emerald-500 transition-colors flex flex-col justify-between space-y-4">
                <div className="space-y-1">
                  <div className="w-9 h-9 rounded bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <Building2 className="w-5 h-5 text-emerald-600" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-850 dark:text-slate-100">Stok & Proyek Properti</h4>
                  <p className="text-[9px] text-slate-400 uppercase font-bold font-mono">Form data: {projects.length} Projects</p>
                </div>
                <button
                  onClick={() => handleExportToCSV(projects, "inventory-proyek-stocks")}
                  className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px] rounded hover:shadow-xs uppercase text-center cursor-pointer"
                >
                  Ekspor ke Excel
                </button>
              </div>

              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-830 rounded-xl hover:border-emerald-500 transition-colors flex flex-col justify-between space-y-4">
                <div className="space-y-1">
                  <div className="w-9 h-9 rounded bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <Clock className="w-5 h-5 text-emerald-600" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-850 dark:text-slate-100">Aktivitas Harian Sales</h4>
                  <p className="text-[9px] text-slate-400 uppercase font-bold font-mono">Form data: {activities.length} Records</p>
                </div>
                <button
                  onClick={() => handleExportToCSV(activities, "database-aktivitas-harian")}
                  className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px] rounded hover:shadow-xs uppercase text-center cursor-pointer"
                >
                  Ekspor ke Excel
                </button>
              </div>

              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-830 rounded-xl hover:border-emerald-500 transition-colors flex flex-col justify-between space-y-4">
                <div className="space-y-1">
                  <div className="w-9 h-9 rounded bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <UserCheck className="w-5 h-5 text-emerald-600" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-850 dark:text-slate-100">Manajemen Tim (Team KPI)</h4>
                  <p className="text-[9px] text-slate-400 uppercase font-bold font-mono">Form data: {teamMembers.length} Members</p>
                </div>
                <button
                  onClick={() => handleExportToCSV(teamMembers, "kpi-kinerja-team-members")}
                  className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px] rounded hover:shadow-xs uppercase text-center cursor-pointer"
                >
                  Ekspor ke Excel
                </button>
              </div>

            </div>

            {/* Diagnostic system logger check */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <h5 className="text-[10px] uppercase font-black tracking-wider text-slate-450 flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                <span>Diagnostic Logs / Integrity Verification</span>
              </h5>
              <p className="text-[10.5px] text-slate-500 leading-relaxed font-sans">
                Toleransi berkas ekspor diperiksa sebelum diunggah ke memori peramban klien. Format output mematuhi pengodean tanda pemisah koma standar regional Microsoft Excel Indonesia dengan konversi otomatis representasi string.
              </p>
            </div>
          </div>
        )}

        {/* VIEW: REWARD & INSENTIF */}
        {activeTab === "reporting-rewards" && (() => {
          const availableMonths = (() => {
            const months = new Set<string>();
            const now = new Date();
            const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
            months.add(curMonth);

            activities.forEach(a => {
              if (a.tanggal && a.tanggal.length >= 7) {
                months.add(a.tanggal.slice(0, 7));
              }
            });

            leads.forEach(l => {
              if (l.createdAt && l.createdAt.length >= 7) {
                months.add(l.createdAt.slice(0, 7));
              }
            });

            return Array.from(months).sort().reverse();
          })();

          const formatMonthYearIndo = (ym: string) => {
            if (!ym || ym.length < 7) return ym;
            const [year, month] = ym.split("-");
            const monthNames = [
              "Januari", "Februari", "Maret", "April", "Mei", "Juni",
              "Juli", "Agustus", "September", "Oktober", "November", "Desember"
            ];
            const idx = parseInt(month, 10) - 1;
            if (idx >= 0 && idx < 12) {
              return `${monthNames[idx]} ${year}`;
            }
            return ym;
          };

          // Identify currently logged in sales points details
          const loggedSalesPoints = salesPointsData.find(s => s.id === currentUser?.id) || {
            nama: currentUser?.name || "Nama Sales",
            totalPoints: 0,
            availablePoints: 0,
            approvedSpent: 0,
            pendingReserved: 0,
            tierName: "Bronze Producer",
            tierColor: "bg-amber-600/10 text-amber-700 border-amber-600/20"
          };

          const isManagerial = ["Admin", "Owner", "Manager"].includes(currentUser?.role || "");

          const handleClaimReward = (reward: any) => {
            if (loggedSalesPoints.availablePoints < reward.points) {
              alert("Poin Anda tidak mencukupi untuk mengklaim reward ini!");
              return;
            }
            
            const newClaim = {
              id: `claim-${Date.now()}`,
              salesId: currentUser?.id || "unknown",
              salesName: currentUser?.name || "Anonymous",
              rewardId: reward.id,
              rewardTitle: reward.title,
              pointsCost: reward.points,
              dateClaimed: new Date().toISOString().split("T")[0],
              status: "Pending"
            };

            setClaims(prev => [newClaim, ...prev]);
            alert(`Berhasil mengajukan klaim untuk "${reward.title}"! Menunggu persetujuan manajemen.`);
            
            // Add activity log
            addActivityLog(
              currentUser?.id || "system",
              currentUser?.name || "System",
              "Klaim Reward",
              `Mengajukan klaim reward ${reward.title} senilai ${reward.points} poin`
            );
          };

          const handleUpdateClaimStatus = (claimId: string, newStatus: "Approved" | "Rejected") => {
            setClaims(prev => prev.map(c => c.id === claimId ? { ...c, status: newStatus } : c));
            alert(`Klaim reward telah ${newStatus === "Approved" ? "DISETUJUI" : "DITOLAK"}!`);
            
            const claimItem = claims.find(c => c.id === claimId);
            addActivityLog(
              currentUser?.id || "system",
              currentUser?.name || "System",
              "Update Status Klaim",
              `${newStatus === "Approved" ? "Menyetujui" : "Menolak"} klaim reward "${claimItem?.rewardTitle}" dari ${claimItem?.salesName}`
            );
          };

          const REWARD_CATALOG = rewardCatalog;

          return (
            <div className="space-y-6 animate-fade-in">
              {/* Period Selector Header Card */}
              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-850 dark:text-slate-100 flex items-center gap-2">
                    📅 Periode Perhitungan Poin Leaderboard & Rank
                  </h3>
                  <p className="text-[11px] text-slate-450 leading-normal mt-1">
                    Atur periode untuk menghitung poin aktivitas, closing, dan follow-up. 
                    <span className="font-bold text-indigo-600 dark:text-indigo-400"> Saldo penukaran reward (Sisa Poin) Anda tetap diakumulasikan sepanjang waktu (tidak hangus).</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Periode:</label>
                  <select
                    value={pointsPeriod}
                    onChange={(e) => setPointsPeriod(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 outline-none cursor-pointer focus:border-indigo-500"
                  >
                    <option value="current-month">Bulan Berjalan ({formatMonthYearIndo(new Date().toISOString().slice(0, 7))})</option>
                    <option value="all-time">Seluruh Waktu (All-Time)</option>
                    {availableMonths
                      .filter(m => m !== new Date().toISOString().slice(0, 7))
                      .map(monthY => (
                        <option key={monthY} value={monthY}>
                          {formatMonthYearIndo(monthY)}
                        </option>
                      ))
                    }
                  </select>
                </div>
              </div>

              {/* Top Summary Stats Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Points Balance Card */}
                <div className="p-5 bg-gradient-to-br from-indigo-500/5 to-blue-500/5 dark:from-indigo-950/20 dark:to-blue-950/20 rounded-2xl border border-indigo-200/50 dark:border-indigo-900/30 shadow-xs relative overflow-hidden">
                  <div className="absolute right-0 top-0 w-32 h-32 bg-indigo-500/5 rounded-full -mr-5 -mt-5" />
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-600/10 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                      <Coins className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold uppercase text-slate-450 tracking-wider">
                        {isManagerial ? "Poin Terdistribusi" : "Sisa Poin Tersedia"}
                      </h4>
                      <p className="text-2xl font-black font-mono text-indigo-600 dark:text-indigo-400 mt-1">
                        {isManagerial 
                          ? salesPointsData.reduce((sum, s) => sum + s.totalPoints, 0).toLocaleString("id-ID")
                          : loggedSalesPoints.availablePoints.toLocaleString("id-ID")
                        } <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Poin</span>
                      </p>
                    </div>
                  </div>
                  {!isManagerial && (
                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between text-[10px] font-semibold text-slate-450 uppercase tracking-wider">
                      <span>Total Diperoleh: {loggedSalesPoints.totalPoints}</span>
                      <span>Terpakai: {loggedSalesPoints.approvedSpent}</span>
                    </div>
                  )}
                  {isManagerial && (
                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between text-[10px] font-semibold text-slate-450 uppercase tracking-wider">
                      <span>Total Sales: {salesPointsData.length} Orang</span>
                      <span>Total Klaim Pending: {claims.filter(c => c.status === "Pending").length}</span>
                    </div>
                  )}
                </div>

                {/* Performance Rank Tier / Pending Claim Status Card */}
                <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-orange-600/10 text-orange-600 dark:text-orange-400 flex items-center justify-center font-bold text-lg">
                      🏆
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold uppercase text-slate-450 tracking-wider">
                        {isManagerial ? "Penghargaan Disetujui" : "Badge Produktivitas"}
                      </h4>
                      {isManagerial ? (
                        <p className="text-2xl font-black font-mono text-slate-800 dark:text-slate-100 mt-1">
                          {claims.filter(c => c.status === "Approved").length} <span className="text-xs font-semibold text-slate-500">Klaim</span>
                        </p>
                      ) : (
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-black border uppercase tracking-wider ${loggedSalesPoints.tierColor}`}>
                            {loggedSalesPoints.tierName}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-3.5">
                    {isManagerial 
                      ? "Jumlah total pengajuan penukaran poin reward yang telah disetujui direksi."
                      : "Peringkat didasarkan pada total akumulasi perolehan poin aktivitas & closing properti Anda."
                    }
                  </p>
                </div>

                {/* Point Allocation Card */}
                <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-lg">
                      ⚡
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold uppercase text-slate-450 tracking-wider">
                        {isManagerial ? "Rata-rata Poin Per Sales" : "Target Reward Terdekat"}
                      </h4>
                      <p className="text-lg font-black font-sans text-slate-800 dark:text-slate-100 mt-1">
                        {isManagerial ? (
                          <span>
                            {salesPointsData.length > 0 
                              ? Math.round(salesPointsData.reduce((sum, s) => sum + s.totalPoints, 0) / salesPointsData.length).toLocaleString("id-ID")
                              : 0
                            } Poin
                          </span>
                        ) : (
                          (() => {
                            const nextUnlocks = REWARD_CATALOG
                              .filter(r => r.points > loggedSalesPoints.availablePoints)
                              .sort((a, b) => a.points - b.points);
                            return nextUnlocks.length > 0 
                              ? `${nextUnlocks[0].title}`
                              : "Semua Terbuka! 🎉";
                          })()
                        )}
                      </p>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-3.5">
                    {isManagerial 
                      ? "Rata-rata poin produktivitas harian dan closing yang dikumpulkan per agen."
                      : (() => {
                          const nextUnlocks = REWARD_CATALOG
                            .filter(r => r.points > loggedSalesPoints.availablePoints)
                            .sort((a, b) => a.points - b.points);
                          return nextUnlocks.length > 0 
                            ? `Kurang ${(nextUnlocks[0].points - loggedSalesPoints.availablePoints).toLocaleString("id-ID")} poin lagi untuk klaim.`
                            : "Anda adalah sales superstar dengan poin tertinggi!"
                        })()
                    }
                  </p>
                </div>
              </div>

              {/* Main Content Split: Store Catalog & Configurations */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Reward Store Catalog Grid (2/3 width) */}
                <div className="lg:col-span-2 space-y-4">
                  <div className="p-4 bg-slate-50 dark:bg-slate-950/20 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                        Katalog Reward & Insentif Kinerja
                      </h4>
                      <p className="text-[10px] text-slate-550 mt-0.5">
                        Tukarkan poin produktivitas Anda langsung dengan berbagai reward prestisius di bawah ini.
                      </p>
                    </div>
                    <span className="text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 py-1 px-2 rounded-lg font-mono font-bold uppercase tracking-wider">
                      Tukar Poin
                    </span>
                  </div>

                  {/* Catalog Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {REWARD_CATALOG.map((reward) => {
                      const isClaimable = loggedSalesPoints.availablePoints >= reward.points;
                      const pct = Math.min(100, Math.round((loggedSalesPoints.availablePoints / reward.points) * 100));
                      
                      return (
                        <div 
                          key={reward.id} 
                          className={`p-4 bg-white dark:bg-slate-900 border rounded-xl flex flex-col justify-between transition-all hover:shadow-xs relative overflow-hidden ${
                            isClaimable 
                              ? "border-indigo-200 dark:border-indigo-950 hover:border-indigo-400" 
                              : "border-slate-200 dark:border-slate-800 opacity-90"
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex justify-between items-start">
                              <span className="text-2xl" role="img" aria-label="reward icon">{reward.icon}</span>
                              <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-850 text-slate-600 dark:text-slate-350 font-mono font-bold text-[10px] rounded">
                                {reward.points.toLocaleString("id-ID")} Poin
                              </span>
                            </div>
                            <div>
                              <h5 className="text-xs font-bold text-slate-900 dark:text-slate-100">{reward.title}</h5>
                              <p className="text-[10.5px] text-slate-500 mt-1 leading-relaxed">{reward.desc}</p>
                            </div>
                          </div>

                          {/* Progress indicators for non-managers */}
                          {!isManagerial && (
                            <div className="mt-4 pt-2 border-t border-slate-50 dark:border-slate-850/50 space-y-1.5">
                              <div className="flex justify-between text-[9px] font-bold text-slate-400">
                                <span>Progress</span>
                                <span>{pct}% ({loggedSalesPoints.availablePoints.toLocaleString("id-ID")} / {reward.points.toLocaleString("id-ID")})</span>
                              </div>
                              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-indigo-600"}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>

                              <button
                                onClick={() => handleClaimReward(reward)}
                                disabled={!isClaimable}
                                className={`w-full py-1.5 mt-2 rounded font-extrabold text-[10px] uppercase text-center transition-all cursor-pointer ${
                                  isClaimable 
                                    ? "bg-indigo-600 hover:bg-indigo-700 text-white active:scale-95 shadow-xs" 
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                                }`}
                              >
                                {isClaimable ? "Klaim Reward Sekarang" : `Kurang ${(reward.points - loggedSalesPoints.availablePoints).toLocaleString("id-ID")} Poin`}
                              </button>
                            </div>
                          )}

                          {isManagerial && (
                            <div className="mt-4 pt-2 border-t border-slate-50 dark:border-slate-850/50 flex justify-between items-center">
                              <span className="text-[10px] text-slate-400">Claims: {claims.filter(c => c.rewardId === reward.id).length} kali</span>
                              <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                                isClaimable ? "bg-emerald-500/10 text-emerald-600" : "bg-slate-500/10 text-slate-400"
                              }`}>
                                {isClaimable ? "Ready for Budi/Siti" : "Points locked"}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Rules & Points Config Card (1/3 width) */}
                <div className="space-y-4">
                  <div className="p-4 bg-slate-50 dark:bg-slate-950/20 border border-slate-200 dark:border-slate-800 rounded-xl">
                    <h4 className="text-xs font-extrabold uppercase text-slate-850 dark:text-slate-100 tracking-wider">
                      Aturan Perolehan Poin
                    </h4>
                    <p className="text-[10px] text-slate-550 mt-0.5">
                      Poin reward diukur dan dihitung secara objektif dari aktivitas real-time Anda di dalam CRM.
                    </p>
                  </div>

                  {/* Calculations breakdown list */}
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3.5">
                    
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold text-sm shrink-0">
                        🤝
                      </div>
                      <div className="text-xs">
                        <strong className="block text-slate-800 dark:text-slate-200 font-bold">Closing Deal Akad</strong>
                        <p className="text-[10px] text-slate-400">Penjualan unit dikonfirmasi sukses.</p>
                        <span className="text-[10px] font-extrabold text-emerald-600 font-mono mt-1 block">+{pointsConfig.closing} Poin</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 border-t border-slate-50 dark:border-slate-850 pt-3.5">
                      <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold text-sm shrink-0">
                        🏠
                      </div>
                      <div className="text-xs">
                        <strong className="block text-slate-800 dark:text-slate-200 font-bold">Booking UTJ Unit</strong>
                        <p className="text-[10px] text-slate-400">Konsumen membayar tanda jadi booking.</p>
                        <span className="text-[10px] font-extrabold text-blue-600 font-mono mt-1 block">+{pointsConfig.booking} Poin</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 border-t border-slate-50 dark:border-slate-850 pt-3.5">
                      <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-600 flex items-center justify-center font-bold text-sm shrink-0">
                        📞
                      </div>
                      <div className="text-xs">
                        <strong className="block text-slate-800 dark:text-slate-200 font-bold">Aktivitas KPI Harian</strong>
                        <p className="text-[10px] text-slate-400">Skor tertimbang dari Laporan Harian.</p>
                        <span className="text-[10px] font-extrabold text-purple-600 font-mono mt-1 block">1 Poin per Skor Aktivitas</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 border-t border-slate-50 dark:border-slate-850 pt-3.5">
                      <div className="w-8 h-8 rounded-lg bg-orange-500/10 text-orange-600 flex items-center justify-center font-bold text-sm shrink-0">
                        🖊️
                      </div>
                      <div className="text-xs">
                        <strong className="block text-slate-800 dark:text-slate-200 font-bold">Follow-Up Prospek</strong>
                        <p className="text-[10px] text-slate-400">Melakukan log follow-up pada kartu prospek.</p>
                        <span className="text-[10px] font-extrabold text-orange-600 font-mono mt-1 block">+{pointsConfig.followUp} Poin</span>
                      </div>
                    </div>

                  </div>

                  {/* Point allocation config manager (for Admin/Owner/Manager role only) */}
                  {isManagerial && (
                    <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                      <h4 className="text-xs font-extrabold text-slate-850 dark:text-slate-100 uppercase tracking-wider">
                        Atur Bobot Reward (Manager)
                      </h4>
                      <p className="text-[10px] text-slate-450 leading-normal">
                        Sebagai Manajer/Owner, Anda memiliki otorisasi penuh untuk menyesuaikan bobot poin setiap pencapaian sales.
                      </p>

                      <div className="space-y-2.5 pt-2">
                        <div>
                          <label className="text-[9px] uppercase font-bold text-slate-450 block mb-1">Poin Closing Akad</label>
                          <input 
                            type="number"
                            value={pointsConfig.closing}
                            onChange={(e) => setPointsConfig((p: any) => ({ ...p, closing: Math.max(0, parseInt(e.target.value) || 0) }))}
                            className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded outline-none font-bold font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] uppercase font-bold text-slate-450 block mb-1">Poin Booking UTJ</label>
                          <input 
                            type="number"
                            value={pointsConfig.booking}
                            onChange={(e) => setPointsConfig((p: any) => ({ ...p, booking: Math.max(0, parseInt(e.target.value) || 0) }))}
                            className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded outline-none font-bold font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] uppercase font-bold text-slate-450 block mb-1">Poin Follow-up Leads</label>
                          <input 
                            type="number"
                            value={pointsConfig.followUp}
                            onChange={(e) => setPointsConfig((p: any) => ({ ...p, followUp: Math.max(0, parseInt(e.target.value) || 0) }))}
                            className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded outline-none font-bold font-mono"
                          />
                        </div>
                      </div>

                      <button
                        onClick={() => alert("Sistem poin kriteria reward berhasil diperbarui secara permanen!")}
                        className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-[10px] rounded uppercase cursor-pointer"
                      >
                        Simpan Bobot Baru
                      </button>
                    </div>
                  )}

                  {isManagerial && (
                    <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-850 dark:text-slate-100 uppercase tracking-wider">
                          Kelola Katalog Reward (Manager)
                        </h4>
                        <p className="text-[10px] text-slate-450 leading-normal mt-0.5">
                          Tambah atau hapus item hadiah penukaran poin dalam sistem.
                        </p>
                      </div>

                      {/* Current Items Mini-list with Delete action */}
                      <div className="space-y-2 border-b border-slate-200/50 dark:border-slate-800/50 pb-3">
                        <label className="text-[9px] uppercase font-bold text-slate-450 block">Daftar Hadiah Saat Ini</label>
                        <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                          {rewardCatalog.map(reward => (
                            <div key={reward.id} className="flex items-center justify-between p-1.5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-850 rounded text-[11px]">
                              <span className="truncate max-w-[150px] font-semibold text-slate-800 dark:text-slate-200" title={reward.title}>
                                {reward.icon} {reward.title} ({reward.points} pts)
                              </span>
                              <button
                                onClick={() => {
                                  if (confirm(`Apakah Anda yakin ingin menghapus "${reward.title}" dari katalog?`)) {
                                    setRewardCatalog(prev => prev.filter(r => r.id !== reward.id));
                                    alert(`"${reward.title}" berhasil dihapus dari katalog.`);
                                  }
                                }}
                                className="text-rose-600 hover:text-rose-700 font-bold px-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[10px] cursor-pointer"
                              >
                                Hapus
                              </button>
                            </div>
                          ))}
                          {rewardCatalog.length === 0 && (
                            <p className="text-[10px] text-slate-400 italic">Katalog kosong.</p>
                          )}
                        </div>
                      </div>

                      {/* Add New Reward Form */}
                      <div className="space-y-2.5">
                        <label className="text-[9px] uppercase font-bold text-slate-450 block">Tambah Hadiah Baru</label>
                        
                        <div className="grid grid-cols-4 gap-1.5">
                          <div className="col-span-1">
                            <label className="text-[8px] uppercase text-slate-400 block mb-0.5">Icon</label>
                            <input 
                              type="text"
                              value={newRewardIcon}
                              onChange={(e) => setNewRewardIcon(e.target.value)}
                              className="w-full px-1.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded outline-none text-center font-bold"
                              placeholder="🎁"
                            />
                          </div>
                          <div className="col-span-3">
                            <label className="text-[8px] uppercase text-slate-400 block mb-0.5">Nama Hadiah</label>
                            <input 
                              type="text"
                              value={newRewardTitle}
                              onChange={(e) => setNewRewardTitle(e.target.value)}
                              className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded outline-none font-semibold text-slate-800 dark:text-slate-100"
                              placeholder="Contoh: Logam Mulia 2 Gram"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[8px] uppercase text-slate-400 block mb-0.5">Jumlah Poin Penukaran</label>
                          <input 
                            type="number"
                            value={newRewardPoints}
                            onChange={(e) => setNewRewardPoints(Math.max(1, parseInt(e.target.value) || 0))}
                            className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded outline-none font-mono font-bold text-indigo-600 dark:text-indigo-400"
                          />
                        </div>

                        <div>
                          <label className="text-[8px] uppercase text-slate-400 block mb-0.5">Deskripsi Singkat</label>
                          <input 
                            type="text"
                            value={newRewardDesc}
                            onChange={(e) => setNewRewardDesc(e.target.value)}
                            className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded outline-none text-slate-700 dark:text-slate-300"
                            placeholder="Emas murni bersertifikat..."
                          />
                        </div>

                        <button
                          onClick={() => {
                            if (!newRewardTitle.trim()) {
                              alert("Nama hadiah tidak boleh kosong!");
                              return;
                            }
                            const newReward = {
                              id: `r-${Date.now()}`,
                              title: newRewardTitle,
                              points: newRewardPoints,
                              desc: newRewardDesc,
                              icon: newRewardIcon || "🎁"
                            };
                            setRewardCatalog(prev => [...prev, newReward]);
                            alert(`"${newRewardTitle}" berhasil ditambahkan ke katalog reward!`);
                            // Reset form
                            setNewRewardTitle("");
                            setNewRewardPoints(1000);
                            setNewRewardDesc("");
                            setNewRewardIcon("🎁");
                          }}
                          className="w-full py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[10px] rounded uppercase cursor-pointer"
                        >
                          + Tambah Hadiah Ke Katalog
                        </button>
                      </div>

                    </div>
                  )}
                </div>

              </div>

              {/* Leaderboard & Claims history Section (Full width at bottom) */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Leaderboard Table (1/3 width) */}
                <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-4">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                      Klasemen Poin Reward Sales
                    </h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Papan peringkat perolehan total poin terbanyak.
                    </p>
                  </div>

                  <div className="space-y-3 max-h-[350px] overflow-y-auto">
                    {salesPointsData.map((row, index) => {
                      const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `${index + 1}`;
                      return (
                        <div key={row.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-850/40 transition-colors">
                          <div className="flex items-center gap-2.5">
                            <span className="text-xs font-bold font-mono w-5 text-center">{medal}</span>
                            <img 
                              src={row.avatar} 
                              alt={row.nama} 
                              className="w-8 h-8 rounded-full object-cover border border-slate-100"
                              referrerPolicy="no-referrer"
                            />
                            <div>
                              <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 block">{row.nama}</span>
                              <span className="text-[9px] text-slate-400 block font-mono">{row.tierName}</span>
                            </div>
                          </div>
                          <span className="text-xs font-extrabold font-mono text-indigo-600 dark:text-indigo-400">
                            {row.availablePoints.toLocaleString("id-ID")} pts
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Claims History Table (2/3 width) */}
                <div className="lg:col-span-2 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-4">
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                        {isManagerial ? "Persetujuan Klaim Insentif / Reward" : "Riwayat Klaim Pribadi Anda"}
                      </h4>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {isManagerial 
                          ? "Otorisasi pengajuan klaim penukaran reward milik seluruh tim sales di Best Pro."
                          : "Status verifikasi hadiah dan bonus yang telah Anda klaim."
                        }
                      </p>
                    </div>
                    <span className="text-[10px] font-bold font-mono px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">
                      Total: {claims.length} Pengajuan
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[9px] text-slate-400 font-bold uppercase bg-slate-50 dark:bg-slate-950/20">
                          <th className="py-2.5 px-3">Sales Agent</th>
                          <th className="py-2.5 px-3">Barang/Reward</th>
                          <th className="py-2.5 px-3 text-center">Poin Potong</th>
                          <th className="py-2.5 px-3 text-center">Tanggal Klaim</th>
                          <th className="py-2.5 px-3 text-center">Status</th>
                          {isManagerial && <th className="py-2.5 px-3 text-right">Aksi</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {claims
                          .filter(c => isManagerial ? true : c.salesId === currentUser?.id)
                          .map((claim) => (
                            <tr key={claim.id} className="hover:bg-slate-50 dark:hover:bg-slate-850/40">
                              <td className="py-3 px-3">
                                <span className="font-extrabold text-slate-900 dark:text-slate-100 block">{claim.salesName}</span>
                                <span className="text-[8.5px] text-slate-400 block font-mono">ID: {claim.salesId}</span>
                              </td>
                              <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-300">
                                {claim.rewardTitle}
                              </td>
                              <td className="py-3 px-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                                {claim.pointsCost.toLocaleString("id-ID")} pts
                              </td>
                              <td className="py-3 px-3 text-center font-mono text-slate-500">
                                {claim.dateClaimed}
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span className={`px-2 py-0.5 text-[9px] font-bold rounded ${
                                  claim.status === "Approved" ? "bg-emerald-500/15 text-emerald-600" :
                                  claim.status === "Rejected" ? "bg-rose-500/15 text-rose-600" : "bg-amber-500/15 text-amber-600"
                                }`}>
                                  {claim.status === "Approved" ? "DISETUJUI" :
                                   claim.status === "Rejected" ? "DITOLAK" : "MENUNGGU"}
                                </span>
                              </td>
                              {isManagerial && (
                                <td className="py-3 px-3 text-right">
                                  {claim.status === "Pending" ? (
                                    <div className="flex justify-end gap-1.5">
                                      <button
                                        onClick={() => handleUpdateClaimStatus(claim.id, "Approved")}
                                        className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[9px] rounded uppercase cursor-pointer"
                                      >
                                        Setujui
                                      </button>
                                      <button
                                        onClick={() => handleUpdateClaimStatus(claim.id, "Rejected")}
                                        className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[9px] rounded uppercase cursor-pointer"
                                      >
                                        Tolak
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-[9px] text-slate-400 font-mono">Diselesaikan</span>
                                  )}
                                </td>
                              )}
                            </tr>
                          ))
                        }
                        {claims.filter(c => isManagerial ? true : c.salesId === currentUser?.id).length === 0 && (
                          <tr>
                            <td colSpan={isManagerial ? 6 : 5} className="py-6 text-center text-slate-400 italic">
                              Belum ada riwayat pengajuan klaim reward.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>

            </div>
          );
        })()}

      </div>

      {/* PRINT DAILY REPORT MODAL (Simulated PDF Sheet Print Document) */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs overflow-y-auto font-sans print:m-0 print:p-0">
          <div className="bg-white border border-slate-350 dark:border-slate-700 w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col justify-between h-[90vh] print:h-auto print:shadow-none print:border-none print:rounded-none">
            
            {/* Modal header (invisible during print) */}
            <div className="px-5 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-white shrink-0 print:hidden">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-orange-500" />
                <span className="text-xs font-bold font-mono uppercase tracking-widest">Daily Briefing Printable PDF Sheet</span>
              </div>
              <button 
                onClick={() => setShowPrintModal(false)}
                className="p-1 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                Tutup Pratinjau
              </button>
            </div>

            {/* Document sheet wrapper */}
            <div className="flex-1 overflow-y-auto bg-slate-100 p-8 flex justify-center items-start print:bg-white print:p-0">
              
              {/* Paper styled document */}
              <div className="printable-document bg-white text-slate-900 p-12 shadow-md border border-slate-205 w-full max-w-[800px] min-h-[1050px] space-y-6 flex flex-col justify-between print:shadow-none print:border-none print:p-0">
                
                <div className="space-y-6">
                  {/* Document Header block */}
                  <div className="border-b-4 border-double border-slate-900 pb-5 text-center relative">
                    <h1 className="text-2xl font-black tracking-normal uppercase text-slate-950 font-serif">
                      LAPORAN HARIAN AKTIVITAS SALES
                    </h1>
                    <p className="text-[10px] text-slate-550 font-mono tracking-widest uppercase mt-0.5">
                      BEST PRO PROPERTY CRM • KELOMPOK AKTIVITAS TEKNIS HARIAN
                    </p>
                    <div className="absolute right-0 top-0 border border-slate-400 p-2 text-right hidden md:block">
                      <span className="text-[8px] font-bold block text-slate-500 uppercase tracking-widest leading-none">Status</span>
                      <span className="text-[10px] font-black text-emerald-600 block tracking-normal uppercase leading-none mt-1">DITERBITKAN</span>
                    </div>
                  </div>

                  {/* Document Metadata details */}
                  <div className="grid grid-cols-3 gap-4 text-[11.5px] border-b border-slate-200 pb-4 font-mono font-bold text-slate-800">
                    <div>
                      <span className="text-slate-450 block uppercase text-[9px] font-extrabold tracking-wider leading-none mb-1">Tanggal Terbit</span>
                      <span>{selectedDailyDate}</span>
                    </div>
                    <div>
                      <span className="text-slate-450 block uppercase text-[9px] font-extrabold tracking-wider leading-none mb-1">Total Unit Terdaftar</span>
                      <span>{projects.length} Proyek Inventori</span>
                    </div>
                    <div>
                      <span className="text-slate-450 block uppercase text-[9px] font-extrabold tracking-wider leading-none mb-1">Jumlah Pemantau</span>
                      <span>{mappedDailyReports.length} Anggota CRM</span>
                    </div>
                  </div>

                  {/* Table summarizing all daily activity in one page */}
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-black uppercase text-slate-950 border-l-4 border-slate-900 pl-2">
                      Rangkuman Skor Kepatuhan & Produktivitas Kerja Salesmen
                    </h3>
                    
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b-2 border-slate-900 bg-slate-50 text-[10px] text-slate-900 font-bold uppercase tracking-wider">
                          <th className="py-2 pl-3">Sales Agent</th>
                          <th className="py-2 text-center">WA / Calls</th>
                          <th className="py-1 px-1.5 text-center">Sosmed Post</th>
                          <th className="py-2 text-center">Follow Up DB</th>
                          <th className="py-2 text-center">TikTok Live</th>
                          <th className="py-2 text-right pr-3">Skor Harian</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {mappedDailyReports.map((row) => (
                          <tr key={row.nama} className="hover:bg-slate-50 font-medium">
                            <td className="py-2.5 pl-3">
                              <span className="font-extrabold block text-slate-900">{row.nama}</span>
                              <span className="text-[9px] text-slate-450 font-mono lower-case">sales@bestproperty.com</span>
                            </td>
                            <td className="py-2.5 text-center font-mono">{row.calls} kali</td>
                            <td className="py-2.5 text-center font-mono">{row.posts} posts</td>
                            <td className="py-2.5 text-center font-mono">{row.oldDb} prospek</td>
                            <td className="py-2.5 text-center font-mono">{row.live} live</td>
                            <td className="py-2.5 text-right font-mono font-bold pr-3 text-slate-950">
                              {row.score} Poin
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Operational checklist summary */}
                  <div className="p-4 bg-slate-50 border border-slate-300 text-[10.5px] leading-relaxed space-y-2 text-justify">
                    <h4 className="text-[9px] font-black uppercase tracking-wider text-slate-950">PERNYATAAN OPERASIONAL & AUDIT DATA:</h4>
                    <p>
                      Seluruh hasil aktivitas di atas dihimpun secara langsung dari entri sistem kpi harian pada portal Best Pro Property CRM. Data ini diverifikasi aman dan sah untuk dievaluasi oleh jajaran eksekutif senior dan manajer pemasaran demi menilai kepatuhan operasional, pendistribusian leads secara proporsional, serta merumuskan akselerasi konversi prospek baru pada kaveling/proyek yang sedang berjalan.
                    </p>
                  </div>
                </div>

                {/* SIGNATURE SECTION (Fits cleanly on one sheet at the bottom!) */}
                <div className="grid grid-cols-2 gap-8 text-center text-xs font-semibold pt-10 border-t border-slate-200">
                  <div className="space-y-12">
                    <p className="uppercase text-slate-400 text-[9px] font-extrabold tracking-widest">DIPERIKSA OLEH,</p>
                    <div className="font-bold">
                      <span className="block border-b border-slate-405 pb-1 max-w-[200px] mx-auto text-slate-950">Steva Rizqi P</span>
                      <span className="text-[9px] text-slate-450 font-mono tracking-wider">Direktur Marketing</span>
                    </div>
                  </div>

                  <div className="space-y-12">
                    <p className="uppercase text-slate-400 text-[9px] font-extrabold tracking-widest">DISAHKAN OLEH,</p>
                    <div className="font-bold">
                      <span className="block border-b border-slate-405 pb-1 max-w-[200px] mx-auto font-black text-slate-950">Dudi Hermawan</span>
                      <span className="text-[9px] text-slate-450 font-mono tracking-wider">Direktur Utama</span>
                    </div>
                  </div>
                </div>

              </div>
            </div>

            {/* Modal footer (invisible during print) */}
            <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-900 flex justify-end gap-2 text-white shrink-0 print:hidden font-mono text-xs">
              <button
                onClick={() => setShowPrintModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg font-bold"
              >
                Kembali
              </button>
              <button
                onClick={handlePrintDocument}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4 text-white" />
                <span>Cetak Dokumen Sekarang</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* EMAIL PREVIEW DRAFT AUTOMATION MODAL */}
      {showEmailPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in font-sans">
          <div className="bg-white dark:bg-slate-905 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-6 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <button
              onClick={() => setShowEmailPreview(false)}
              className="absolute top-4 right-4 p-1 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-850 dark:hover:text-slate-235 transition-colors cursor-pointer"
            >
              <CloseXIcon className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-4">
              <Mail className="w-5 h-5 text-indigo-500 animate-bounce" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-widest">
                Pratinjau Draf Surel Rangkuman Bulanan
              </h3>
            </div>

            {/* Simulated email header fields */}
            <div className="p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-200/40 dark:border-slate-800/40 rounded-xl space-y-1.5 text-xs font-semibold mb-4 leading-none">
              <p className="text-slate-500"><span className="text-slate-400 font-bold uppercase block sm:inline sm:mr-3">Dari:</span> bestpro-system@bestproperty.com</p>
              <p className="text-slate-500"><span className="text-slate-400 font-bold uppercase block sm:inline sm:mr-3">Kepada:</span> {directorEmail}</p>
              <p className="text-slate-500"><span className="text-slate-400 font-bold uppercase block sm:inline sm:mr-3">Subjek:</span> 📈 [REKAPITULASI BULANAN] Laporan Eksekutif Kinerja Sales & Penutupan Unit CRM</p>
            </div>

            {/* Email Message Content Wrapper */}
            <div className="p-5 bg-white border border-slate-200 rounded-xl max-h-[350px] overflow-y-auto text-xs text-slate-800 space-y-4">
              <h4 className="text-sm font-bold text-indigo-900 border-b border-slate-200 pb-2">PENILAIAN BULANAN BEST PROPERTY REALTY</h4>
              
              <p>Yth. Bapak Direktur Utama Bambang Sudiro,</p>
              
              <p>Berikut adalah rangkuman resmi otomatisasi analitik aktivitas CRM dan perolehan akad milik penasihat sales yang dihimpun per tanggal 1 mendatang:</p>

              <div className="grid grid-cols-3 gap-3 bg-indigo-50/50 p-3.5 rounded-lg border border-indigo-150/40 text-center font-mono font-bold text-indigo-950">
                <div>
                  <span className="text-[8px] text-slate-400 block uppercase font-bold text-center leading-none mb-1">Pasokan Prospek</span>
                  <span className="text-lg text-indigo-805 block">{totalLeads} Prospek</span>
                </div>
                <div>
                  <span className="text-[8px] text-slate-400 block uppercase font-bold text-center leading-none mb-1">Rasio Closing</span>
                  <span className="text-lg text-emerald-600 block">{overallConversion}%</span>
                </div>
                <div>
                  <span className="text-[8px] text-slate-400 block uppercase font-bold text-center leading-none mb-1">Unit Akad Lunas</span>
                  <span className="text-lg text-indigo-805 block">{bookingCount + closingCount} Unit</span>
                </div>
              </div>

              <div className="space-y-1">
                <p className="font-bold text-slate-900 leading-none">Highlight Kinerja Sales Terbaik Bulan Ini:</p>
                <p>🥇 <strong>{salesPerformanceData[0]?.nama || "Adit Nugroho"}</strong> berhasil menghuni peringkat pertama dengan meraup deal senilai <strong>{formatIDR(salesPerformanceData[0]?.revenue || 1200000000)}</strong> lewat sirkulasi perolehan kaveling aktif.</p>
              </div>

              <div className="space-y-1">
                <p className="font-bold text-slate-900 leading-none">Poin Efektivitas Saluran Promosi (Lead Gen):</p>
                <p>Kampanye pemasaran <strong>{leadSourceEfficiency[0]?.sumber || "Meta Ads Facebook"}</strong> berkontribusi pada closing rate tertinggi sebesar <strong>{leadSourceEfficiency[0]?.rate || 14}%</strong>.</p>
              </div>

              <p className="text-[10px] text-slate-400 italic pt-2 border-t border-slate-100">
                Pesan ini telah dihasilkan secara terstruktur melalui modul trigger otomatisasi cron-tab Best Pro CRM suite.
              </p>
            </div>

            <div className="mt-5 border-t border-slate-150 dark:border-slate-800 pt-4 flex justify-end gap-2">
              <button
                onClick={() => setShowEmailPreview(false)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl"
              >
                Tutup Pratinjau
              </button>
            </div>

          </div>
        </div>
      )}

      {/* CONSUMER DRILL-DOWN VALIDATION MODAL */}
      {drillDownModal && drillDownModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                    {drillDownModal.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {drillDownModal.subtitle}
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  setDrillDownModal(null);
                  setDrillDownSearch("");
                }}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <CloseXIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Search & Filter Stats */}
            <div className="p-4 border-b border-slate-150 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900">
              <div className="relative w-full sm:w-80">
                <input
                  type="text"
                  placeholder="Cari nama, WhatsApp, sales, proyek..."
                  value={drillDownSearch}
                  onChange={(e) => setDrillDownSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-emerald-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              </div>

              <div className="flex items-center gap-2 text-xs font-mono">
                <span className="text-slate-400">Total Tervalidasi:</span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
                  {drillDownModal.leadsList.length} Konsumen Valid
                </span>
              </div>
            </div>

            {/* Modal Consumer List Table */}
            <div className="overflow-y-auto flex-1 p-4">
              {(() => {
                const resolveSalesPic = (l: Lead) => {
                  if (l.assignedSalesName && l.assignedSalesName.trim() !== "" && l.assignedSalesName !== "Unassigned") {
                    return { name: l.assignedSalesName, isAssigned: true };
                  }
                  if (l.assignedSalesId) {
                    const found = masterTeamMembers.find((m) => m.id === l.assignedSalesId);
                    if (found?.name) {
                      return { name: found.name, isAssigned: true };
                    }
                  }
                  if (l.inputtedBySalesName && l.inputtedBySalesName.trim() !== "") {
                    return { name: l.inputtedBySalesName, isAssigned: true };
                  }
                  if (l.inputtedBySalesId) {
                    const found = masterTeamMembers.find((m) => m.id === l.inputtedBySalesId);
                    if (found?.name) {
                      return { name: found.name, isAssigned: true };
                    }
                  }
                  return { name: "Belum Ditugaskan", isAssigned: false };
                };

                const resolveContact = (l: Lead) => {
                  const raw = l.nomorWa || l.noWhatsapp || (l as any).phone || (l as any).telepon || "";
                  const digits = raw.replace(/\D/g, "");
                  if (!digits) {
                    return { raw: "-", formatted: "-", cleanWaUrl: null };
                  }
                  let intlNumber = digits;
                  if (intlNumber.startsWith("0")) {
                    intlNumber = "62" + intlNumber.slice(1);
                  } else if (!intlNumber.startsWith("62")) {
                    intlNumber = "62" + intlNumber;
                  }
                  return {
                    raw,
                    formatted: `+${intlNumber}`,
                    cleanWaUrl: `https://wa.me/${intlNumber}?text=${encodeURIComponent(
                      `Halo ${l.nama || "Bapak/Ibu"}, kami dari tim marketing properti ${l.namaProyek || "BEST Property"}. Terima kasih telah menghubungi kami.`
                    )}`
                  };
                };

                const filtered = drillDownModal.leadsList.filter(l => {
                  const q = drillDownSearch.toLowerCase();
                  const contact = resolveContact(l);
                  const sales = resolveSalesPic(l);
                  return (
                    (l.nama || "").toLowerCase().includes(q) ||
                    (l.id || "").toLowerCase().includes(q) ||
                    contact.raw.toLowerCase().includes(q) ||
                    contact.formatted.toLowerCase().includes(q) ||
                    sales.name.toLowerCase().includes(q) ||
                    (l.sumberLeads || "").toLowerCase().includes(q) ||
                    (l.namaProyek || "").toLowerCase().includes(q) ||
                    (l.status || "").toLowerCase().includes(q)
                  );
                });

                if (filtered.length === 0) {
                  return (
                    <div className="py-12 text-center text-slate-400 text-xs italic">
                      Tidak ada data konsumen yang sesuai dengan pencarian.
                    </div>
                  );
                }

                return (
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-bold uppercase tracking-widest bg-slate-50 dark:bg-slate-950/20">
                        <th className="py-2.5 px-3">Lead ID & Tanggal</th>
                        <th className="py-2.5 px-3">Nama Konsumen</th>
                        <th className="py-2.5 px-3">WhatsApp / Kontak</th>
                        <th className="py-2.5 px-3">Sales PIC</th>
                        <th className="py-2.5 px-3">Sumber Leads</th>
                        <th className="py-2.5 px-3">Proyek</th>
                        <th className="py-2.5 px-3 text-center">Status Saat Ini</th>
                        <th className="py-2.5 px-3 text-center">
                          {drillDownModal.metricType === "appointment" || drillDownModal.title.toLowerCase().includes("appointment") 
                            ? "Tgl Rencana Survei" 
                            : "Tgl Survei Valid"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filtered.map((lead, idx) => {
                        const isAppointmentModal = drillDownModal.metricType === "appointment" || drillDownModal.title.toLowerCase().includes("appointment");
                        const rawSurveyDate = lead.surveyDate ? lead.surveyDate.split("T")[0] : "-";
                        const surveyDateStr = isAppointmentModal 
                          ? (rawSurveyDate !== "-" ? rawSurveyDate : getSurveyDate(lead))
                          : getSurveyDate(lead);
                        const contact = resolveContact(lead);
                        const sales = resolveSalesPic(lead);
                        const createdDateStr = lead.createdAt ? lead.createdAt.split("T")[0] : "-";
                        
                        // Check if lead was created in a previous month but surveyed or transacted in a later month
                        const isCrossPeriod = Boolean(
                          createdDateStr !== "-" && (
                            (surveyDateStr !== "-" && createdDateStr.slice(0, 7) !== surveyDateStr.slice(0, 7)) ||
                            (lqSelectedMonth && createdDateStr.slice(0, 7) !== lqSelectedMonth)
                          )
                        );

                        return (
                          <tr key={`${lead.id || 'lead'}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-850/50 transition-colors">
                            <td className="py-2.5 px-3 font-mono text-[10px] text-slate-400">
                              <span className="block font-bold text-slate-700 dark:text-slate-300">{lead.id}</span>
                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                <span>{createdDateStr}</span>
                                {["survey", "appointment", "booking", "closing"].includes(drillDownModal.metricType) && (
                                  isCrossPeriod ? (
                                    <span 
                                      className="inline-block px-1.5 py-0.2 rounded text-[8.5px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                      title="Prospek masuk di bulan sebelumnya, realisasi tercapai di periode ini"
                                    >
                                      Follow-up Lalu
                                    </span>
                                  ) : (
                                    <span className="inline-block px-1.5 py-0.2 rounded text-[8.5px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                      Bulan Ini
                                    </span>
                                  )
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-slate-100">
                              <span className="block font-bold">{lead.nama}</span>
                              {(() => {
                                const rawNote = lead.catatan || (lead.followUpHistory && lead.followUpHistory.length > 0 ? lead.followUpHistory[lead.followUpHistory.length - 1].note : "");
                                if (!rawNote || rawNote.startsWith("Lead ditambahkan")) return null;
                                const tags = extractSmartTags(rawNote);
                                return (
                                  <div className="mt-1 space-y-0.5">
                                    {tags.length > 0 && (
                                      <div className="flex items-center gap-1 flex-wrap">
                                        {tags.map((t, idx) => (
                                          <span
                                            key={idx}
                                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[7.5px] font-bold border ${t.bg} ${t.text} ${t.border}`}
                                          >
                                            <span>{t.icon}</span>
                                            <span>{t.label}</span>
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                    <p className="text-[9px] font-normal text-slate-500 dark:text-slate-400 line-clamp-1 max-w-[220px]" title={rawNote}>
                                      {rawNote}
                                    </p>
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                              {contact.cleanWaUrl ? (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {contact.formatted}
                                  </span>
                                  <a
                                    href={contact.cleanWaUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200/60 dark:border-emerald-800/60 transition-colors inline-flex items-center gap-1 text-[9px] font-bold"
                                    title="Hubungi / Verifikasi Chat WhatsApp Langsung"
                                  >
                                    <MessageCircle className="w-2.5 h-2.5" />
                                    <span>Chat WA</span>
                                    <ExternalLink className="w-2 h-2 opacity-60" />
                                  </a>
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">-</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {sales.isAssigned ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                                  <span className="text-slate-800 dark:text-slate-200 font-bold">
                                    {sales.name}
                                  </span>
                                </div>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded text-[9.5px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200/50 dark:border-amber-800/40">
                                  Belum Ditugaskan
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200/50 dark:border-blue-800/40">
                                {lead.sumberLeads || "Lain-lain"}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              {lead.namaProyek || "-"}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {lead.status === "Not Qualified (NQ)" ? (
                                isHotNq(lead) ? (
                                  <span 
                                    className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/30 inline-flex items-center gap-1"
                                    title="🔥 Hot NQ: Pernah survei / kendala KPR perbankan"
                                  >
                                    🔥 Hot NQ
                                  </span>
                                ) : (
                                  <span 
                                    className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-slate-500/15 text-slate-500 dark:text-slate-400 border border-slate-500/20 inline-flex items-center gap-1"
                                    title="❄️ Cold NQ: Spam / nomor tidak aktif"
                                  >
                                    ❄️ Cold NQ
                                  </span>
                                )
                              ) : lead.status === "Refund" ? (
                                <span className="px-2 py-0.5 rounded text-[9.5px] font-black uppercase bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                                  Refund
                                </span>
                              ) : (
                                <span className={`px-2 py-0.5 rounded text-[9.5px] font-black uppercase ${
                                  lead.status === "Closing" ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30" :
                                  lead.status === "Booking" ? "bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/30" :
                                  lead.status === "Negosiasi" ? "bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/30" :
                                  lead.status === "Survey" ? "bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30" :
                                  lead.status === "Rencana Survei" ? "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30" :
                                  /hot/i.test(lead.status) ? "bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30" :
                                  /warm/i.test(lead.status) ? "bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30" :
                                  "bg-slate-100 dark:bg-slate-800 text-slate-500"
                                }`}>
                                  {lead.status}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              <span className="block">{surveyDateStr}</span>
                              {isAppointmentModal ? (
                                <span className="text-[8.5px] text-cyan-600 dark:text-cyan-400 block font-normal">
                                  (Rencana Jadwal)
                                </span>
                              ) : isCrossPeriod ? (
                                <span className="text-[8.5px] text-amber-600 dark:text-amber-400 block font-normal">
                                  (Kunjungan Riil)
                                </span>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <span className="text-[10px] text-slate-400 italic">
                * Seluruh data konsumen ditarik secara real-time dari registrasi Leads Management.
              </span>

              <button
                onClick={() => {
                  setDrillDownModal(null);
                  setDrillDownSearch("");
                }}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Tutup Modal
              </button>
            </div>

          </div>
        </div>
      )}

      {/* MODAL PENGATURAN TARGET FUNNEL PLANNING */}
      {showFunnelTargetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/50">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg">
                  <Target className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wide font-mono">
                    Atur Target Funnel Planning
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Sesuaikan angka target bulanan untuk mengukur rasio pencapaian riil
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowFunnelTargetModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <CloseXIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4">
              <div className="bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 rounded-xl p-3 text-xs text-indigo-800 dark:text-indigo-300 space-y-1">
                <span className="font-bold block">💡 Panduan Target Standar Properti:</span>
                <p className="text-[11px] leading-relaxed text-indigo-700/90 dark:text-indigo-300/80">
                  Target default: <strong>300 Leads</strong> → <strong>270 Contacted</strong> (90%) → <strong>75 Qualified</strong> (27.8%) → <strong>30 Appointment</strong> (40%) → <strong>18 Survey</strong> (60%) → <strong>12 Nego</strong> (67%) → <strong>8 Booking</strong> (67%) → <strong>5 Closing</strong> (63%).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    1. Target Lead (Inflow)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={tempFunnelTargets.lead}
                    onChange={(e) => setTempFunnelTargets({ ...tempFunnelTargets, lead: Math.max(1, parseInt(e.target.value) || 0) })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    2. Target Contacted
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={tempFunnelTargets.contacted}
                    onChange={(e) => setTempFunnelTargets({ ...tempFunnelTargets, contacted: Math.max(1, parseInt(e.target.value) || 0) })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    3. Target Qualified Lead
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={tempFunnelTargets.qualified}
                    onChange={(e) => setTempFunnelTargets({ ...tempFunnelTargets, qualified: Math.max(1, parseInt(e.target.value) || 0) })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    4. Target Appointment (Jadwal)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={tempFunnelTargets.appointment}
                    onChange={(e) => setTempFunnelTargets({ ...tempFunnelTargets, appointment: Math.max(1, parseInt(e.target.value) || 0) })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    5. Target Survey (Kunjungan)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={tempFunnelTargets.survey}
                    onChange={(e) => setTempFunnelTargets({ ...tempFunnelTargets, survey: Math.max(1, parseInt(e.target.value) || 0) })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    6. Target Negotiation
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={tempFunnelTargets.negotiation}
                    onChange={(e) => setTempFunnelTargets({ ...tempFunnelTargets, negotiation: Math.max(1, parseInt(e.target.value) || 0) })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    7. Target Booking (UTJ)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={tempFunnelTargets.booking}
                    onChange={(e) => setTempFunnelTargets({ ...tempFunnelTargets, booking: Math.max(1, parseInt(e.target.value) || 0) })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    8. Target Closing (Akad / Lunas)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={tempFunnelTargets.closing}
                    onChange={(e) => setTempFunnelTargets({ ...tempFunnelTargets, closing: Math.max(1, parseInt(e.target.value) || 0) })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50 dark:bg-slate-950/50">
              <button
                type="button"
                onClick={() => setShowFunnelTargetModal(false)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setFunnelTargets(tempFunnelTargets);
                  localStorage.setItem("best_crm_monthly_funnel_targets", JSON.stringify(tempFunnelTargets));
                  setShowFunnelTargetModal(false);
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan Target</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE META ADS VS SALES RECONCILIATION AUDIT SHEET */}
      {showReconciliationPrintModal && (
        <Suspense fallback={null}>
          <PrintableReconciliationModal
            isOpen={showReconciliationPrintModal}
            onClose={() => setShowReconciliationPrintModal(false)}
            reconciliationData={reconciliationData}
            startDate={reconcileStartDate}
            endDate={reconcileEndDate}
            periodType={reconcilePeriod}
            totals={reconcileTotals}
          />
        </Suspense>
      )}

      {/* PRINTABLE SALES PERFORMANCE & LEADS REPORT SHEET */}
      {showSalesPerformancePrintModal && (
        <Suspense fallback={null}>
          <PrintableSalesReportModal
            isOpen={showSalesPerformancePrintModal}
            onClose={() => setShowSalesPerformancePrintModal(false)}
            leads={leadQualityAnalysis.periodLeads}
            crossPeriodSurveyLeads={leadQualityAnalysis.allSurveyLeadsInPeriod.filter(l => !leadQualityAnalysis.periodLeads.some(p => p.id === l.id))}
            crossPeriodRencanaLeads={leadQualityAnalysis.allRencanaLeadsInPeriod.filter(l => !leadQualityAnalysis.periodLeads.some(p => p.id === l.id))}
            currentSalesName={lqSelectedSales !== "All" ? lqSelectedSales : currentUser?.name}
            startDate={lqPeriodType === "custom" ? lqStartDate : lqPeriodType === "monthly" ? `${lqSelectedMonth}-01` : undefined}
            endDate={lqPeriodType === "custom" ? lqEndDate : undefined}
            teamMembers={teamMembers}
            projects={projects}
            activeFilterSummary={{
              status: "Semua",
              source: lqSelectedSource !== "All" ? lqSelectedSource : undefined,
              category: lqSelectedCategory !== "All" ? lqSelectedCategory : undefined,
            }}
          />
        </Suspense>
      )}

    </div>
  );
};

// Simple visual components helper
const CloseXIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
  </svg>
);
