import React, { useState, useEffect, useMemo } from "react";
import { 
  Users, 
  TrendingUp, 
  Calendar, 
  CheckCircle, 
  Flame, 
  Snowflake, 
  Percent, 
  DollarSign,
  PhoneCall,
  Crown,
  AlertCircle,
  Zap,
  Settings,
  Sliders,
  Database,
  Sparkles,
  CalendarDays,
  MapPin,
  Award,
  Ban,
  RotateCcw,
  X,
  Search,
  MessageCircle,
  Filter,
  ArrowRight,
  Clock,
  ChevronRight,
  ExternalLink,
  Target,
  BarChart3,
  HelpCircle,
  UserCheck,
  ShieldCheck
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { Lead } from "../types";
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  Legend, 
  PieChart, 
  Pie, 
  Cell,
  CartesianGrid
} from "recharts";

interface DashboardViewProps {
  setView: (view: string) => void;
  setSelectedLead: (lead: any) => void;
  onSelectLead?: (lead: any) => void;
}

export type LeadStageCategory =
  | "Cold Leads"
  | "Warm Leads"
  | "Hot Leads"
  | "Rencana Survei"
  | "Survey"
  | "Booking"
  | "Closing"
  | "Refund"
  | "Not Qualified (NQ)";

export const categorizeLeadStage = (lead: Lead): LeadStageCategory => {
  if (!lead || !lead.status) return "Cold Leads";
  const st = (lead.status || "").trim();
  const lower = st.toLowerCase();

  // 1. Closing / Akad
  if (
    st === "Closing" || 
    lower.includes("closing") || 
    lower.includes("akad") || 
    lower.includes("serah terima")
  ) {
    return "Closing";
  }

  // 2. Refund / Batal
  if (
    st === "Refund" || 
    lower.includes("refund") || 
    lower.includes("batal")
  ) {
    return "Refund";
  }

  // 3. Booking Fee / UTJ
  if (
    st === "Booking" || 
    lower.includes("booking") || 
    lower.includes("utj")
  ) {
    return "Booking";
  }

  // 4. Not Qualified (NQ)
  if (
    st === "Not Qualified (NQ)" || 
    st === "NQ" || 
    lower.includes("not qualified") || 
    lower === "nq" ||
    lower.includes("bi checking jelek") ||
    lower.includes("diblokir") ||
    lower.includes("salah sambung")
  ) {
    return "Not Qualified (NQ)";
  }

  // 5. Survei Fisik (Hadir di Lapangan)
  if (
    st === "Survey" || 
    st === "Survei" || 
    st === "Negosiasi" || 
    (lower.includes("survey") && !lower.includes("rencana") && !lower.includes("janji") && !lower.includes("jadwal")) ||
    (lower.includes("survei") && !lower.includes("rencana") && !lower.includes("janji") && !lower.includes("jadwal"))
  ) {
    return "Survey";
  }

  // 6. Rencana Survei (Appointment / Jadwal Janji Temu Terjadwal)
  const hasPlannedDate = Boolean(lead.surveyDate && lead.surveyDate !== "-" && lead.surveyDate.trim().length > 0);
  const cat = (lead.catatan || "").toLowerCase();
  const hasPlannedNotes = cat.includes("rencana survey") || cat.includes("rencana survei") || cat.includes("janji survey") || cat.includes("jadwal survey");

  if (
    st === "Rencana Survei" || 
    lower.includes("rencana") || 
    lower.includes("janji temu") || 
    hasPlannedDate || 
    hasPlannedNotes
  ) {
    return "Rencana Survei";
  }

  // 7. Hot Leads
  if (
    st === "Hot Leads" || 
    lower.includes("hot")
  ) {
    return "Hot Leads";
  }

  // 8. Warm Leads
  if (
    st === "Warm Leads" || 
    lower.includes("warm")
  ) {
    return "Warm Leads";
  }

  // 9. Default to Cold Leads
  return "Cold Leads";
};

export const DashboardView: React.FC<DashboardViewProps> = ({ setView, setSelectedLead, onSelectLead }) => {
  const { leads, currentFilterProject, setFilterProject, projects, teamMembers, currentUser, cleanUpLeadSources } = useCRM();

  // Period Filter: "all" (Default All-Time Database) | "this_month" | "last_month" | "this_week" | "today"
  const [periodFilter, setPeriodFilter] = useState<"all" | "this_month" | "last_month" | "this_week" | "today">("all");

  const [runningMonth, setRunningMonth] = useState<number>(() => {
    const saved = localStorage.getItem("best_crm_running_month");
    return saved ? parseInt(saved, 10) : 10; // Defaults to November (10, 0-indexed)
  });

  const [customTargets, setCustomTargets] = useState<{ [key: string]: number }>(() => {
    const saved = localStorage.getItem("best_crm_custom_monthly_targets");
    return saved ? JSON.parse(saved) : {};
  });

  const [showChartSettings, setShowChartSettings] = useState(false);

  // Quick Interactive Drill-Down Modal State
  const [drillDownState, setDrillDownState] = useState<{
    isOpen: boolean;
    category: LeadStageCategory | "Total Prospek";
    title: string;
    subtitle: string;
    accentColor: string;
    leadsList: Lead[];
  } | null>(null);

  const [drillDownSearch, setDrillDownSearch] = useState("");

  const isAuthorizedToEditChart = !!(currentUser && ["Admin", "Owner", "Manager"].includes(currentUser.role));

  // Sync to local storage
  useEffect(() => {
    localStorage.setItem("best_crm_running_month", runningMonth.toString());
  }, [runningMonth]);

  useEffect(() => {
    localStorage.setItem("best_crm_custom_monthly_targets", JSON.stringify(customTargets));
  }, [customTargets]);

  // Filter leads based on role (Sales can only see their own data)
  const baseLeads = useMemo(() => {
    return currentUser?.role === "Sales"
      ? leads.filter(l => l.assignedSalesId === currentUser.id)
      : leads;
  }, [currentUser, leads]);

  // 1. Filter leads based on project filter
  const projectFilteredLeads = useMemo(() => {
    return currentFilterProject === "All" 
      ? baseLeads 
      : baseLeads.filter(l => l.namaProyek === currentFilterProject);
  }, [currentFilterProject, baseLeads]);

  // 2. Filter leads based on period filter
  const filteredLeads = useMemo(() => {
    if (periodFilter === "all") return projectFilteredLeads;

    const now = new Date();
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthYear = lastMonthDate.getFullYear();
    const lastMonthMonth = lastMonthDate.getMonth();

    return projectFilteredLeads.filter(l => {
      if (!l.createdAt) return false;
      const d = new Date(l.createdAt);
      if (isNaN(d.getTime())) return false;

      if (periodFilter === "this_month") {
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      }
      if (periodFilter === "last_month") {
        return d.getFullYear() === lastMonthYear && d.getMonth() === lastMonthMonth;
      }
      if (periodFilter === "this_week") {
        const startOfWeek = new Date(now);
        const day = now.getDay();
        const diff = now.getDate() - day + (day === 0 ? -6 : 1); // Monday
        startOfWeek.setDate(diff);
        startOfWeek.setHours(0, 0, 0, 0);
        return d >= startOfWeek;
      }
      if (periodFilter === "today") {
        return d.toDateString() === now.toDateString();
      }
      return true;
    });
  }, [projectFilteredLeads, periodFilter]);

  // 3. Categorize every single lead into clear stages (Guaranteed sum = 100%)
  const categorizedLeads = useMemo(() => {
    const map: Record<LeadStageCategory, Lead[]> = {
      "Cold Leads": [],
      "Warm Leads": [],
      "Hot Leads": [],
      "Rencana Survei": [],
      "Survey": [],
      "Booking": [],
      "Closing": [],
      "Refund": [],
      "Not Qualified (NQ)": []
    };

    filteredLeads.forEach(lead => {
      const cat = categorizeLeadStage(lead);
      map[cat].push(lead);
    });

    return map;
  }, [filteredLeads]);

  // 4. Compute metrics
  const totalLeads = filteredLeads.length;
  const coldLeads = categorizedLeads["Cold Leads"].length;
  const warmLeads = categorizedLeads["Warm Leads"].length;
  const hotLeads = categorizedLeads["Hot Leads"].length;
  const rencanaSurveiLeads = categorizedLeads["Rencana Survei"].length;
  const surveyLeads = categorizedLeads["Survey"].length;
  const bookingLeads = categorizedLeads["Booking"].length;
  const closingLeads = categorizedLeads["Closing"].length;
  const refundLeads = categorizedLeads["Refund"].length;
  const nqLeads = categorizedLeads["Not Qualified (NQ)"].length;

  // Conversion rates
  const conversionRate = totalLeads > 0 
    ? ((closingLeads / totalLeads) * 100).toFixed(1) 
    : "0.0";

  // Show-up rate (from Rencana Survei to actual Survey)
  const totalSurveyPool = surveyLeads + rencanaSurveiLeads;
  const surveyShowUpRate = totalSurveyPool > 0
    ? ((surveyLeads / totalSurveyPool) * 100).toFixed(1)
    : "0.0";

  // Survey to Booking rate
  const surveyToBookingRate = surveyLeads > 0
    ? ((bookingLeads / surveyLeads) * 100).toFixed(1)
    : "0.0";

  const totalOmzet = (bookingLeads * 15000000) + (closingLeads * 700000000);

  // Helper to open interactive drill-down modal
  const handleOpenDrillDown = (category: LeadStageCategory | "Total Prospek") => {
    let title = "";
    let subtitle = "";
    let accentColor = "#3B82F6";
    let list: Lead[] = [];

    if (category === "Total Prospek") {
      title = `Daftar Seluruh Prospek (${totalLeads} Orang)`;
      subtitle = "Seluruh database prospek yang tercatat dalam sistem pada filter aktif";
      accentColor = "#3B82F6";
      list = filteredLeads;
    } else {
      list = categorizedLeads[category];
      const pct = totalLeads > 0 ? ((list.length / totalLeads) * 100).toFixed(1) : "0";

      switch (category) {
        case "Cold Leads":
          title = `Daftar Cold Leads (${list.length} Orang - ${pct}%)`;
          subtitle = "Konsumen dengan minat beli pasif, belum respon, membutuhkan edukasi bertahap";
          accentColor = "#0284C7";
          break;
        case "Warm Leads":
          title = `Daftar Warm Leads (${list.length} Orang - ${pct}%)`;
          subtitle = "Konsumen yang sedang berinteraksi dan berdiskusi aktif mengenai produk";
          accentColor = "#F59E0B";
          break;
        case "Hot Leads":
          title = `Daftar Hot Leads (${list.length} Orang - ${pct}%)`;
          subtitle = "Konsumen berpotensi tinggi, memiliki minat beli kuat, prioritas follow-up";
          accentColor = "#EF4444";
          break;
        case "Rencana Survei":
          title = `Daftar Rencana Survei (${list.length} Orang - ${pct}%)`;
          subtitle = "Konsumen yang sudah menentukan tanggal/jadwal janji temu survei ke lokasi proyek";
          accentColor = "#06B6D4";
          break;
        case "Survey":
          title = `Daftar Survei Fisik / Hadir (${list.length} Orang - ${pct}%)`;
          subtitle = "Konsumen yang telah merealisasikan kunjungan fisik langsung ke kaveling proyek";
          accentColor = "#10B981";
          break;
        case "Booking":
          title = `Daftar Booking Fee / UTJ (${list.length} Unit - ${pct}%)`;
          subtitle = "Konsumen yang telah melakukan penyetoran tanda jadi dan mengunci unit kaveling";
          accentColor = "#F97316";
          break;
        case "Closing":
          title = `Daftar Closing / Akad (${list.length} Unit - ${pct}%)`;
          subtitle = "Transaksi sah berhasil, pelunasan/akad kredit dan serah terima unit";
          accentColor = "#16A34A";
          break;
        case "Refund":
          title = `Daftar Pembatalan / Refund (${list.length} Unit - ${pct}%)`;
          subtitle = "Konsumen yang membatalkan booking fee karena alasan BI Checking atau pribadi";
          accentColor = "#E11D48";
          break;
        case "Not Qualified (NQ)":
          title = `Daftar Not Qualified (${list.length} Orang - ${pct}%)`;
          subtitle = "Prospek tidak memenuhi kualifikasi (salah sambung, nomor tidak aktif, dll)";
          accentColor = "#64748B";
          break;
      }
    }

    setDrillDownSearch("");
    setDrillDownState({
      isOpen: true,
      category,
      title,
      subtitle,
      accentColor,
      leadsList: list
    });
  };

  // Filtered list inside drill down modal
  const filteredDrillDownLeads = useMemo(() => {
    if (!drillDownState) return [];
    if (!drillDownSearch.trim()) return drillDownState.leadsList;

    const q = drillDownSearch.toLowerCase().trim();
    return drillDownState.leadsList.filter(l => {
      const name = (l.nama || "").toLowerCase();
      const phone = (l.whatsapp || "").toLowerCase();
      const sales = (l.assignedSalesName || "").toLowerCase();
      const project = (l.namaProyek || "").toLowerCase();
      const notes = (l.catatan || "").toLowerCase();
      const src = (l.sumberLeads || "").toLowerCase();
      return name.includes(q) || phone.includes(q) || sales.includes(q) || project.includes(q) || notes.includes(q) || src.includes(q);
    });
  }, [drillDownState, drillDownSearch]);

  // Lead sources data
  const sourceColors: { [key: string]: string } = {
    "Meta Ads Facebook": "#1E3A8A",
    "Hunter Instagram": "#F97316",
    "Hunter TikTok": "#000000",
    "Affiliate Agen": "#8B5CF6",
    "Referral Client": "#10B981",
    "Stand Event Mall": "#FACC15",
    "Lain-lain": "#94A3B8",
  };

  const getSourceColor = (name: string, index: number) => {
    if (sourceColors[name]) return sourceColors[name];
    const customPalette = [
      "#06B6D4",
      "#EC4899",
      "#14B8A6",
      "#3B82F6",
      "#EF4444",
      "#84CC16",
      "#EAB308",
      "#6366F1"
    ];
    return customPalette[index % customPalette.length];
  };

  const finalLeadSourceData = useMemo(() => {
    const uniqueSources = Array.from(
      new Set(filteredLeads.map(l => (l.sumberLeads && l.sumberLeads.trim()) ? l.sumberLeads.trim() : "Lain-lain"))
    );

    const leadSourceData = uniqueSources.map(src => {
      const count = filteredLeads.filter(l => {
        const s = (l.sumberLeads && l.sumberLeads.trim()) ? l.sumberLeads.trim() : "Lain-lain";
        return s === src;
      }).length;
      return { name: src, value: count };
    }).filter(item => item.value > 0);

    return leadSourceData.length > 0 
      ? leadSourceData 
      : [{ name: "Meta Ads Facebook", value: 3 }, { name: "Hunter Instagram", value: 2 }];
  }, [filteredLeads]);

  // Monthly Closings Target
  const defaultRunningMonthTarget = useMemo(() => {
    return currentUser?.role === "Sales"
      ? (currentUser.kpiTarget?.closings ?? 1)
      : (teamMembers
          .filter(member => member.role === "Sales" && member.status !== "inactive")
          .reduce((sum, member) => sum + (member.kpiTarget?.closings ?? 0), 0) || 5);
  }, [currentUser, teamMembers]);

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const fullMonthNames = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];
  const defaultTargets = [5, 6, 8, 8, 10, 12, 15, 15, 15, 15, 15, 20];
  const defaultRealisasis = [2, 3, 5, 4, 6, 8, 10, 0, 0, 0, 0, 0];

  const monthlyClosingData = useMemo(() => {
    const data = [];
    for (let m = 0; m <= runningMonth; m++) {
      let targetVal = defaultTargets[m];
      let realisasiVal = defaultRealisasis[m];

      if (m === runningMonth) {
        targetVal = customTargets[m] !== undefined ? customTargets[m] : defaultRunningMonthTarget;
        realisasiVal = closingLeads;
      } else {
        if (customTargets[m] !== undefined) {
          targetVal = customTargets[m];
        }
        if (customTargets[`realisasi_${m}`] !== undefined) {
          realisasiVal = customTargets[`realisasi_${m}`];
        }
      }

      data.push({
        name: monthNames[m],
        Target: targetVal,
        Realisasi: realisasiVal
      });
    }
    return data;
  }, [runningMonth, customTargets, defaultRunningMonthTarget, closingLeads]);

  // Sales Leaderboard
  const leaderBoardStats = useMemo(() => {
    return teamMembers.map(member => {
      const memberLeads = filteredLeads.filter(l => l.assignedSalesId === member.id);
      const memberClosings = memberLeads.filter(l => categorizeLeadStage(l) === "Closing").length;
      const memberBookings = memberLeads.filter(l => categorizeLeadStage(l) === "Booking").length;
      const memberSurveys = memberLeads.filter(l => ["Survey", "Rencana Survei"].includes(categorizeLeadStage(l))).length;
      const totalPerformanceValue = (memberClosings * 100) + (memberBookings * 30) + (memberSurveys * 10);
      return {
        id: member.id,
        name: member.name,
        avatar: member.avatar,
        role: member.role,
        closings: memberClosings,
        bookings: memberBookings,
        surveys: memberSurveys,
        totalScore: totalPerformanceValue,
        targetAchievement: member.role === "Sales" 
          ? Math.round((memberClosings / (member.kpiTarget.closings || 5)) * 100) 
          : member.role === "Manager" ? Math.round((memberClosings / (member.kpiTarget.closings || 8)) * 100) : 85,
      };
    }).sort((a,b) => b.totalScore - a.totalScore);
  }, [teamMembers, filteredLeads]);

  // Urgent Follow-up Alert
  const overdueFollowUps = useMemo(() => {
    const seen = new Set<string>();
    return filteredLeads.filter(l => {
      if (!l?.id || seen.has(l.id)) return false;
      const cat = categorizeLeadStage(l);
      if (cat === "Closing" || cat === "Refund" || cat === "Not Qualified (NQ)") return false;
      seen.add(l.id);
      return l.followUpStage < 14;
    }).slice(0, 4);
  }, [filteredLeads]);

  const formatWhatsAppUrl = (phone: string, name: string) => {
    if (!phone) return "#";
    let cleaned = phone.replace(/[^0-9]/g, "");
    if (cleaned.startsWith("0")) {
      cleaned = "62" + cleaned.slice(1);
    }
    const text = encodeURIComponent(`Halo Bpk/Ibu ${name}, saya dari BEST Properti ingin mengonfirmasi kebutuhan properti Anda.`);
    return `https://wa.me/${cleaned}?text=${text}`;
  };

  return (
    <div className="space-y-6">
      
      {/* 1. Visual Workspace Hero Welcome */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 bg-gradient-to-r from-blue-900 via-indigo-950 to-slate-900 text-white rounded-2xl shadow-md border border-blue-800">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] bg-blue-500/30 text-blue-300 border border-blue-400/30 px-2 py-0.5 rounded-full font-bold font-mono tracking-wider uppercase">
              Executive Cockpit
            </span>
            <span className="text-[10px] text-emerald-400 font-mono font-semibold flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Live Synced
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold font-sans tracking-tight">
            Selamat Datang di BEST Property CRM
          </h2>
          <p className="text-xs sm:text-sm text-blue-200 mt-1">
            Monitoring aktivitas harian sales, follow-up prospek, dan visualisasi performa real-time proyek <span className="text-orange-400 font-semibold">{currentFilterProject === "All" ? "Semua Proyek" : currentFilterProject}</span>.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2 bg-white/10 dark:bg-black/20 backdrop-blur-md rounded-xl border border-white/10">
            <span className="text-[10px] text-blue-300 uppercase block tracking-wider font-semibold leading-none">Total Nilai Penjualan</span>
            <span className="text-sm sm:text-base font-bold text-green-400 font-mono mt-1 block">
              Rp {totalOmzet.toLocaleString("id-ID")}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Project Selector & Quick Period Filter Bar */}
      <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          
          {/* Project Selector Pills */}
          <div className="flex-1 min-w-0">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider block mb-1.5 font-mono">
              Pilih Proyek Properti
            </span>
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin snap-x touch-pan-x">
              <button
                type="button"
                onClick={() => setFilterProject("All")}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap snap-start transition-all cursor-pointer flex items-center justify-center ${
                  currentFilterProject === "All"
                    ? "bg-orange-500 text-white shadow-md shadow-orange-500/20 scale-[1.02]"
                    : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800"
                }`}
              >
                Semua Proyek
              </button>
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setFilterProject(p.name)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap snap-start transition-all cursor-pointer flex items-center justify-center ${
                    currentFilterProject === p.name
                      ? "bg-orange-500 text-white shadow-md shadow-orange-500/20 scale-[1.02]"
                      : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Period Filter Toggle */}
          <div className="shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider block mb-1.5 font-mono">
              Periode Evaluasi Manajemen
            </span>
            <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPeriodFilter("all")}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  periodFilter === "all"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                Semua Waktu ({projectFilteredLeads.length})
              </button>
              <button
                type="button"
                onClick={() => setPeriodFilter("this_month")}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  periodFilter === "this_month"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                Bulan Ini
              </button>
              <button
                type="button"
                onClick={() => setPeriodFilter("last_month")}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  periodFilter === "last_month"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                Bulan Lalu
              </button>
              <button
                type="button"
                onClick={() => setPeriodFilter("this_week")}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  periodFilter === "this_week"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                Minggu Ini
              </button>
              <button
                type="button"
                onClick={() => setPeriodFilter("today")}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  periodFilter === "today"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                Hari Ini
              </button>
            </div>
          </div>

        </div>
      </div>

      {/* 3. LENGKAP & TERVALIDASI 100%: 8 PILAR STATUS PIPELINE LEADS */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider font-mono flex items-center gap-2">
              <span>Klasifikasi & Distribusi Kualitas Pipeline</span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-500/20">
                100% Tervalidasi & Sinkron
              </span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Klik kartu mana saja untuk membuka <span className="font-semibold text-slate-600 dark:text-slate-300">pratinjau drill-down interaktif</span> data prospek terkait.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
              Total Database: <strong className="text-blue-600 dark:text-blue-400">{totalLeads}</strong> Prospek
            </span>
          </div>
        </div>

        {/* Responsive Grid of 8 Comprehensive Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
          
          {/* Card 1: Total Prospek */}
          <div 
            onClick={() => handleOpenDrillDown("Total Prospek")}
            className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 transition-all hover:shadow-md hover:border-blue-400 cursor-pointer group active:scale-[0.98] relative overflow-hidden flex flex-col justify-between"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-blue-500" />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">TOTAL</span>
              <div className="p-1.5 bg-blue-50 dark:bg-blue-950/40 rounded-lg group-hover:bg-blue-100 transition-colors">
                <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                {totalLeads}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5 font-medium">
                100% Database
              </p>
            </div>
            <div className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold mt-2 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span>Drill-down</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>

          {/* Card 2: Cold Leads */}
          <div 
            onClick={() => handleOpenDrillDown("Cold Leads")}
            className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 transition-all hover:shadow-md hover:border-sky-400 cursor-pointer group active:scale-[0.98] relative overflow-hidden flex flex-col justify-between"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-sky-400" />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">COLD ❄️</span>
              <span className="text-[10px] font-bold font-mono px-1.5 py-0.2 bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 rounded">
                {totalLeads > 0 ? ((coldLeads / totalLeads) * 100).toFixed(1) : 0}%
              </span>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                {coldLeads}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5 font-medium truncate">
                Respon pasif
              </p>
            </div>
            <div className="text-[10px] text-sky-600 dark:text-sky-400 font-semibold mt-2 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span>Drill-down</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>

          {/* Card 3: Warm Leads */}
          <div 
            onClick={() => handleOpenDrillDown("Warm Leads")}
            className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 transition-all hover:shadow-md hover:border-amber-400 cursor-pointer group active:scale-[0.98] relative overflow-hidden flex flex-col justify-between"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-amber-500" />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">WARM ⚡</span>
              <span className="text-[10px] font-bold font-mono px-1.5 py-0.2 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 rounded">
                {totalLeads > 0 ? ((warmLeads / totalLeads) * 100).toFixed(1) : 0}%
              </span>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                {warmLeads}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5 font-medium truncate">
                Diskusi aktif
              </p>
            </div>
            <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-2 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span>Drill-down</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>

          {/* Card 4: Hot Leads */}
          <div 
            onClick={() => handleOpenDrillDown("Hot Leads")}
            className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 transition-all hover:shadow-md hover:border-red-400 cursor-pointer group active:scale-[0.98] relative overflow-hidden flex flex-col justify-between"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-red-500" />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">HOT 🔥</span>
              <span className="text-[10px] font-bold font-mono px-1.5 py-0.2 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded">
                {totalLeads > 0 ? ((hotLeads / totalLeads) * 100).toFixed(1) : 0}%
              </span>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                {hotLeads}
              </h3>
              <p className="text-[10px] text-red-500 dark:text-red-400 mt-0.5 font-medium truncate">
                Minat tinggi
              </p>
            </div>
            <div className="text-[10px] text-red-600 dark:text-red-400 font-semibold mt-2 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span>Drill-down</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>

          {/* Card 5: Rencana Survei 📅 (Vital for Directors) */}
          <div 
            onClick={() => handleOpenDrillDown("Rencana Survei")}
            className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-cyan-300 dark:border-cyan-800/80 transition-all hover:shadow-md hover:border-cyan-500 cursor-pointer group active:scale-[0.98] relative overflow-hidden flex flex-col justify-between ring-1 ring-cyan-500/10"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-cyan-500" />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-cyan-700 dark:text-cyan-300 font-bold flex items-center gap-1">
                RENCANA 📅
              </span>
              <span className="text-[10px] font-bold font-mono px-1.5 py-0.2 bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 rounded">
                {totalLeads > 0 ? ((rencanaSurveiLeads / totalLeads) * 100).toFixed(1) : 0}%
              </span>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-cyan-600 dark:text-cyan-400 font-mono tracking-tight">
                {rencanaSurveiLeads}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5 font-medium truncate">
                Jadwal Janji Temu
              </p>
            </div>
            <div className="text-[10px] text-cyan-600 dark:text-cyan-400 font-semibold mt-2 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span>Drill-down</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>

          {/* Card 6: Survei Fisik (Hadir) 📍 */}
          <div 
            onClick={() => handleOpenDrillDown("Survey")}
            className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800/80 transition-all hover:shadow-md hover:border-emerald-500 cursor-pointer group active:scale-[0.98] relative overflow-hidden flex flex-col justify-between ring-1 ring-emerald-500/10"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500" />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1">
                SURVEI 📍
              </span>
              <span className="text-[10px] font-bold font-mono px-1.5 py-0.2 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded">
                {totalLeads > 0 ? ((surveyLeads / totalLeads) * 100).toFixed(1) : 0}%
              </span>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono tracking-tight">
                {surveyLeads}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5 font-medium truncate">
                Kunjungan Hadir Riil
              </p>
            </div>
            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-2 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span>Drill-down</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>

          {/* Card 7: Booking Fee 💰 */}
          <div 
            onClick={() => handleOpenDrillDown("Booking")}
            className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 transition-all hover:shadow-md hover:border-orange-400 cursor-pointer group active:scale-[0.98] relative overflow-hidden flex flex-col justify-between"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-orange-500" />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">UTJ 💰</span>
              <span className="text-[10px] font-bold font-mono px-1.5 py-0.2 bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 rounded">
                {totalLeads > 0 ? ((bookingLeads / totalLeads) * 100).toFixed(1) : 0}%
              </span>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-orange-600 dark:text-orange-400 font-mono tracking-tight">
                {bookingLeads}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5 font-medium truncate">
                Unit Terkunci
              </p>
            </div>
            <div className="text-[10px] text-orange-600 dark:text-orange-400 font-semibold mt-2 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span>Drill-down</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>

          {/* Card 8: Closing / Akad 🏆 */}
          <div 
            onClick={() => handleOpenDrillDown("Closing")}
            className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-green-300 dark:border-green-800/80 transition-all hover:shadow-md hover:border-green-500 cursor-pointer group active:scale-[0.98] relative overflow-hidden flex flex-col justify-between ring-1 ring-green-500/10"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-green-500" />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-green-700 dark:text-green-300 font-bold flex items-center gap-1">
                CLOSING 🏆
              </span>
              <span className="text-[10px] font-bold font-mono px-1.5 py-0.2 bg-green-50 dark:bg-green-950/50 text-green-700 dark:text-green-300 rounded">
                {conversionRate}%
              </span>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-green-600 dark:text-green-400 font-mono tracking-tight">
                {closingLeads}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5 font-medium truncate">
                Akad & Serah Terima
              </p>
            </div>
            <div className="text-[10px] text-green-600 dark:text-green-400 font-semibold mt-2 pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span>Drill-down</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>

        </div>

        {/* Audit Strip: NQ (Not Qualified), Refund, and Data Accuracy Status */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 px-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-slate-400 font-mono text-[10px] uppercase font-bold tracking-wider">
              Audit Status Tambahan:
            </span>
            <button
              type="button"
              onClick={() => handleOpenDrillDown("Not Qualified (NQ)")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400 transition-all cursor-pointer font-medium"
            >
              <Ban className="w-3.5 h-3.5 text-slate-400" />
              <span>Not Qualified (NQ):</span>
              <strong className="text-slate-800 dark:text-slate-100 font-mono">{nqLeads}</strong>
              <span className="text-[10px] text-slate-400 font-mono">({totalLeads > 0 ? ((nqLeads / totalLeads) * 100).toFixed(1) : 0}%)</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenDrillDown("Refund")}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400 transition-all cursor-pointer font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5 text-rose-500" />
              <span>Refund / Batal:</span>
              <strong className="text-rose-600 dark:text-rose-400 font-mono">{refundLeads}</strong>
              <span className="text-[10px] text-slate-400 font-mono">({totalLeads > 0 ? ((refundLeads / totalLeads) * 100).toFixed(1) : 0}%)</span>
            </button>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1.5">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
            <span>Klop: {coldLeads + warmLeads + hotLeads + rencanaSurveiLeads + surveyLeads + bookingLeads + closingLeads + nqLeads + refundLeads} dari {totalLeads} Prospek (100%)</span>
          </div>
        </div>

      </div>

      {/* 4. EXECUTIVE CONVERSION FUNNEL RIBBON (VISUAL CORONG PENJUALAN) */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-orange-500" />
              <span>Executive Sales Funnel Ribbon (Alur Konversi Prospek ke Closing)</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Visualisasi proporsi tahapan proses kaveling dari kontak pertama hingga serah terima unit
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap text-[10px] font-mono">
            <span className="bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 px-2 py-0.5 rounded border border-cyan-500/20">
              Rasio Hadir Survei: <strong>{surveyShowUpRate}%</strong>
            </span>
            <span className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/20">
              Survei ke UTJ: <strong>{surveyToBookingRate}%</strong>
            </span>
          </div>
        </div>

        {/* Segmented Funnel Progress Bar */}
        <div className="h-3.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex shadow-inner">
          {totalLeads > 0 && (
            <>
              <div 
                style={{ width: `${(coldLeads / totalLeads) * 100}%` }} 
                className="bg-sky-400 transition-all hover:opacity-80" 
                title={`Cold Leads: ${coldLeads} (${((coldLeads / totalLeads) * 100).toFixed(1)}%)`} 
              />
              <div 
                style={{ width: `${(warmLeads / totalLeads) * 100}%` }} 
                className="bg-amber-500 transition-all hover:opacity-80" 
                title={`Warm Leads: ${warmLeads} (${((warmLeads / totalLeads) * 100).toFixed(1)}%)`} 
              />
              <div 
                style={{ width: `${(hotLeads / totalLeads) * 100}%` }} 
                className="bg-red-500 transition-all hover:opacity-80" 
                title={`Hot Leads: ${hotLeads} (${((hotLeads / totalLeads) * 100).toFixed(1)}%)`} 
              />
              <div 
                style={{ width: `${(rencanaSurveiLeads / totalLeads) * 100}%` }} 
                className="bg-cyan-500 transition-all hover:opacity-80" 
                title={`Rencana Survei: ${rencanaSurveiLeads} (${((rencanaSurveiLeads / totalLeads) * 100).toFixed(1)}%)`} 
              />
              <div 
                style={{ width: `${(surveyLeads / totalLeads) * 100}%` }} 
                className="bg-emerald-500 transition-all hover:opacity-80" 
                title={`Survei Hadir: ${surveyLeads} (${((surveyLeads / totalLeads) * 100).toFixed(1)}%)`} 
              />
              <div 
                style={{ width: `${(bookingLeads / totalLeads) * 100}%` }} 
                className="bg-orange-500 transition-all hover:opacity-80" 
                title={`Booking: ${bookingLeads} (${((bookingLeads / totalLeads) * 100).toFixed(1)}%)`} 
              />
              <div 
                style={{ width: `${(closingLeads / totalLeads) * 100}%` }} 
                className="bg-green-600 transition-all hover:opacity-80" 
                title={`Closing: ${closingLeads} (${((closingLeads / totalLeads) * 100).toFixed(1)}%)`} 
              />
              <div 
                style={{ width: `${(nqLeads / totalLeads) * 100}%` }} 
                className="bg-slate-400 transition-all hover:opacity-80" 
                title={`NQ: ${nqLeads} (${((nqLeads / totalLeads) * 100).toFixed(1)}%)`} 
              />
            </>
          )}
        </div>

        {/* Funnel Step Legend Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-1 text-[11px]">
          <div onClick={() => handleOpenDrillDown("Cold Leads")} className="p-2 rounded-lg bg-sky-50/50 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/40 cursor-pointer hover:scale-[1.02] transition-transform">
            <span className="text-[10px] text-sky-600 dark:text-sky-400 font-bold block truncate">1. Cold Leads</span>
            <span className="text-sm font-black font-mono text-slate-800 dark:text-slate-100">{coldLeads}</span>
            <span className="text-[9px] text-slate-400 block font-mono">{totalLeads > 0 ? ((coldLeads / totalLeads) * 100).toFixed(1) : 0}%</span>
          </div>

          <div onClick={() => handleOpenDrillDown("Warm Leads")} className="p-2 rounded-lg bg-amber-50/50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40 cursor-pointer hover:scale-[1.02] transition-transform">
            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold block truncate">2. Warm Leads</span>
            <span className="text-sm font-black font-mono text-slate-800 dark:text-slate-100">{warmLeads}</span>
            <span className="text-[9px] text-slate-400 block font-mono">{totalLeads > 0 ? ((warmLeads / totalLeads) * 100).toFixed(1) : 0}%</span>
          </div>

          <div onClick={() => handleOpenDrillDown("Hot Leads")} className="p-2 rounded-lg bg-red-50/50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/40 cursor-pointer hover:scale-[1.02] transition-transform">
            <span className="text-[10px] text-red-600 dark:text-red-400 font-bold block truncate">3. Hot Leads</span>
            <span className="text-sm font-black font-mono text-slate-800 dark:text-slate-100">{hotLeads}</span>
            <span className="text-[9px] text-slate-400 block font-mono">{totalLeads > 0 ? ((hotLeads / totalLeads) * 100).toFixed(1) : 0}%</span>
          </div>

          <div onClick={() => handleOpenDrillDown("Rencana Survei")} className="p-2 rounded-lg bg-cyan-50/50 dark:bg-cyan-950/20 border border-cyan-200 dark:border-cyan-900/50 cursor-pointer hover:scale-[1.02] transition-transform">
            <span className="text-[10px] text-cyan-700 dark:text-cyan-300 font-bold block truncate">4. Rencana Survei</span>
            <span className="text-sm font-black font-mono text-cyan-600 dark:text-cyan-400">{rencanaSurveiLeads}</span>
            <span className="text-[9px] text-slate-400 block font-mono">{totalLeads > 0 ? ((rencanaSurveiLeads / totalLeads) * 100).toFixed(1) : 0}%</span>
          </div>

          <div onClick={() => handleOpenDrillDown("Survey")} className="p-2 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 cursor-pointer hover:scale-[1.02] transition-transform">
            <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold block truncate">5. Survei Fisik</span>
            <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">{surveyLeads}</span>
            <span className="text-[9px] text-slate-400 block font-mono">{totalLeads > 0 ? ((surveyLeads / totalLeads) * 100).toFixed(1) : 0}%</span>
          </div>

          <div onClick={() => handleOpenDrillDown("Booking")} className="p-2 rounded-lg bg-orange-50/50 dark:bg-orange-950/20 border border-orange-100 dark:border-orange-900/40 cursor-pointer hover:scale-[1.02] transition-transform">
            <span className="text-[10px] text-orange-600 dark:text-orange-400 font-bold block truncate">6. Booking (UTJ)</span>
            <span className="text-sm font-black font-mono text-orange-600 dark:text-orange-400">{bookingLeads}</span>
            <span className="text-[9px] text-slate-400 block font-mono">{totalLeads > 0 ? ((bookingLeads / totalLeads) * 100).toFixed(1) : 0}%</span>
          </div>

          <div onClick={() => handleOpenDrillDown("Closing")} className="p-2 rounded-lg bg-green-50/50 dark:bg-green-950/20 border border-green-200 dark:border-green-900/50 cursor-pointer hover:scale-[1.02] transition-transform">
            <span className="text-[10px] text-green-700 dark:text-green-300 font-bold block truncate">7. Closing / Akad</span>
            <span className="text-sm font-black font-mono text-green-600 dark:text-green-400">{closingLeads}</span>
            <span className="text-[9px] text-slate-400 block font-mono">{conversionRate}%</span>
          </div>

          <div onClick={() => handleOpenDrillDown("Not Qualified (NQ)")} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer hover:scale-[1.02] transition-transform">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block truncate">8. Not Qualified</span>
            <span className="text-sm font-black font-mono text-slate-600 dark:text-slate-300">{nqLeads}</span>
            <span className="text-[9px] text-slate-400 block font-mono">{totalLeads > 0 ? ((nqLeads / totalLeads) * 100).toFixed(1) : 0}%</span>
          </div>
        </div>
      </div>

      {/* 5. PANEL UTAMA EKSEKUTIF DIREKTUR MARKETING */}
      <div id="executive-highlights-panel" className="bg-gradient-to-r from-slate-900 via-slate-950 to-slate-900 text-white rounded-2xl p-5 sm:p-6 lg:p-7 shadow-lg relative overflow-hidden border border-slate-800 transition-all">
        <div className="absolute top-0 right-0 w-80 h-80 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-4 mb-5">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[9px] sm:text-[10px] bg-orange-500 text-white px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider font-mono">
                Executive Desk
              </span>
              <span className="text-[9px] sm:text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full font-semibold font-mono">
                Real-Time KPI Tracker
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold mt-1.5 font-sans tracking-tight text-white flex items-center gap-2">
              Panel Pengawasan Direktur Marketing
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              Metrik konversi penjualan kaveling properti yang langsung dikalkulasi oleh sistem secara otomatis & real-time.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
            </span>
            <span className="text-[10px] sm:text-[11px] font-bold text-green-400 font-mono tracking-wider">
              SISTEM LIVE AKTIF
            </span>
          </div>
        </div>

        <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-6">
          {/* Real-time Academy Closing */}
          <div 
            onClick={() => handleOpenDrillDown("Closing")}
            className="bg-slate-850/70 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-white/5 flex flex-col justify-between hover:border-green-500/30 transition-all cursor-pointer group"
          >
            <div>
              <span className="text-xs text-slate-400 font-semibold block">Total Akad (Closing)</span>
              <span className="text-[9px] text-green-400 font-mono block mt-0.5 font-bold uppercase tracking-wider">Success Deals & Handover</span>
            </div>
            <div className="my-3 sm:my-4">
              <span className="text-5xl sm:text-6xl font-black text-green-400 font-mono tracking-tight block">
                {closingLeads}
              </span>
              <span className="text-xs text-slate-300 font-medium font-mono">Unit Kaveling Terjual</span>
            </div>
            <div className="text-[10px] text-slate-500 border-t border-white/5 pt-2 mt-1 flex justify-between">
              <span>Estimasi Omzet:</span>
              <span className="font-bold text-slate-400 font-mono">Rp{(closingLeads * 700000000).toLocaleString('id-ID')}</span>
            </div>
          </div>

          {/* Real-time Booking UTJ */}
          <div 
            onClick={() => handleOpenDrillDown("Booking")}
            className="bg-slate-850/70 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-white/5 flex flex-col justify-between hover:border-orange-500/30 transition-all cursor-pointer group"
          >
            <div>
              <span className="text-xs text-slate-400 font-semibold block">Total UTJ (Booking Hold)</span>
              <span className="text-[9px] text-orange-400 font-mono block mt-0.5 font-bold uppercase tracking-wider">Tanda Jadi Masuk</span>
            </div>
            <div className="my-3 sm:my-4">
              <span className="text-5xl sm:text-6xl font-black text-orange-450 font-mono tracking-tight block">
                {bookingLeads}
              </span>
              <span className="text-xs text-slate-300 font-medium font-mono">Unit Booking Terkunci</span>
            </div>
            <div className="text-[10px] text-slate-500 border-t border-white/5 pt-2 mt-1 flex justify-between">
              <span>Estimasi UTJ:</span>
              <span className="font-bold text-slate-400 font-mono">Rp{(bookingLeads * 15000000).toLocaleString('id-ID')}</span>
            </div>
          </div>

          {/* Auto Conversion Rate Calculator */}
          <div 
            onClick={() => setView?.("reporting")}
            className="bg-slate-900/90 p-4 sm:p-5 rounded-xl border border-purple-500/20 shadow-inner flex flex-col justify-between group relative overflow-hidden transition-all hover:border-purple-500/40 cursor-pointer"
          >
            <div className="absolute top-0 right-0 w-20 h-20 bg-purple-500/10 rounded-full blur-xl pointer-events-none" />
            <div>
              <span className="text-xs text-slate-300 font-semibold block">Laju Konversi Otomatis</span>
              <span className="text-[9px] text-purple-400 font-mono block mt-0.5 font-bold uppercase tracking-wider">System Real-time Conversion</span>
            </div>
            <div className="my-3 sm:my-4">
              <span className="text-5xl sm:text-6xl font-black text-purple-400 font-mono tracking-tight block">
                {conversionRate}%
              </span>
              <span className="text-xs text-slate-300 font-medium">Dari Seluruh Kontak Prospek ({totalLeads} Leads)</span>
            </div>
            
            <div className="text-[10px] text-slate-400 border-t border-white/5 pt-2.5 mt-1 bg-purple-950/20 p-2 rounded">
              <span className="font-bold text-slate-300 font-mono block text-[9px] uppercase tracking-wider text-purple-300 mb-0.5">Kalkulasi Otomatis Sistem:</span>
              <span className="font-mono text-[9px] text-slate-300 block">
                (Closing: <span className="text-green-400 font-bold">{closingLeads} U</span> / Total Leads: <span className="text-blue-400 font-bold">{totalLeads} L</span>) × 100%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Analytics Graphics Grid (Bar Target & Donut Saluran) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Monthly Closings Graph */}
        <div className="bg-white dark:bg-slate-900 duration-200 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 lg:col-span-2" id="monthly-closings-graph">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex flex-wrap items-center gap-2">
                <span>Pencapaian Volume Closing Bulanan</span>
                <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-450 px-2 py-0.5 rounded font-bold uppercase tracking-wider font-mono">
                  Bulan Berjalan: {fullMonthNames[runningMonth]}
                </span>
              </h3>
              <p className="text-[10px] text-slate-400">Peta perbandingan target vs realisasi unit yang sukses hand-over</p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {isAuthorizedToEditChart && (
                <button
                  type="button"
                  onClick={() => setShowChartSettings(!showChartSettings)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                    showChartSettings
                      ? "bg-orange-500 text-white border-orange-500 shadow-xs"
                      : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900"
                  }`}
                  title="Atur Bulan Berjalan & Target"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Atur Target & Bulan</span>
                </button>
              )}
              <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-semibold px-2 py-1.5 rounded">
                Sumbu X: Bulan
              </span>
              <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-semibold px-2 py-1.5 rounded">
                Sumbu Y: Unit
              </span>
            </div>
          </div>

          {/* Chart Settings Form */}
          {isAuthorizedToEditChart && showChartSettings && (
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 mb-4 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase font-mono tracking-wider">
                    Pilih Bulan Berjalan (Aktif)
                  </label>
                  <select
                    value={runningMonth}
                    onChange={(e) => setRunningMonth(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 font-medium text-slate-800 dark:text-slate-200"
                  >
                    {monthNames.map((name, index) => (
                      <option key={index} value={index}>
                        {fullMonthNames[index]} 2026 {index === new Date().getMonth() ? "(Sistem)" : ""}
                      </option>
                    ))}
                  </select>
                  <span className="text-[9px] text-slate-400 block">
                    Bulan aktif akan menarik data realisasi "Closing" secara live dari database.
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase font-mono tracking-wider">
                    Target Closing Bulan Berjalan (Unit)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={customTargets[runningMonth] !== undefined ? customTargets[runningMonth] : defaultRunningMonthTarget}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10) || 1;
                      setCustomTargets({ ...customTargets, [runningMonth]: val });
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-orange-500 font-mono font-bold text-slate-800 dark:text-slate-200"
                  />
                  <span className="text-[9px] text-slate-400 block">
                    Mengatur target volume closing khusus untuk bulan {fullMonthNames[runningMonth]} 2026.
                  </span>
                </div>
              </div>

              {/* Historical overrides display */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase font-mono tracking-wider block mb-2">
                  Atur Target & Realisasi Riwayat Bulanan (Opsional)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                  {monthNames.map((name, index) => {
                    if (index > runningMonth) return null;
                    const isCurrent = index === runningMonth;
                    return (
                      <div 
                        key={index} 
                        className={`p-2 rounded-lg border ${
                          isCurrent 
                            ? "bg-orange-50/40 dark:bg-orange-950/20 border-orange-200 dark:border-orange-900/60" 
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-850"
                        }`}
                      >
                        <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                          {name} {isCurrent ? "(Aktif)" : ""}
                        </span>
                        <div className="space-y-1 text-[9px]">
                          <div>
                            <span className="text-slate-400">Target:</span>
                            <input
                              type="number"
                              min="0"
                              value={
                                customTargets[index] !== undefined 
                                  ? customTargets[index] 
                                  : (isCurrent ? defaultRunningMonthTarget : defaultTargets[index])
                              }
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10) || 0;
                                setCustomTargets(prev => ({ ...prev, [index]: val }));
                              }}
                              className="w-full px-1 py-0.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-center font-mono text-[9px]"
                            />
                          </div>
                          {!isCurrent && (
                            <div>
                              <span className="text-slate-400">Realisasi:</span>
                              <input
                                type="number"
                                min="0"
                                value={
                                  customTargets[`realisasi_${index}`] !== undefined 
                                    ? customTargets[`realisasi_${index}`] 
                                    : defaultRealisasis[index]
                                }
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10) || 0;
                                  setCustomTargets(prev => ({ ...prev, [`realisasi_${index}`]: val }));
                                }}
                                className="w-full px-1 py-0.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-center font-mono text-[9px]"
                              />
                            </div>
                          )}
                          {isCurrent && (
                            <div>
                              <span className="text-slate-400">Realisasi (Live):</span>
                              <div className="font-mono font-bold text-orange-600 dark:text-orange-400 bg-orange-100/40 dark:bg-orange-900/10 rounded px-1 text-center py-0.5">
                                {closingLeads}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Reset button */}
              <div className="flex justify-between items-center pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Apakah Anda yakin ingin mengembalikan setelan target dan riwayat grafik ke default bawaan?")) {
                      setRunningMonth(10); // November
                      setCustomTargets({});
                      localStorage.removeItem("best_crm_running_month");
                      localStorage.removeItem("best_crm_custom_monthly_targets");
                    }
                  }}
                  className="px-2.5 py-1.5 text-[10px] text-rose-500 hover:text-white hover:bg-rose-500 rounded-lg font-bold transition-all cursor-pointer border border-rose-500/20"
                >
                  Reset ke Setelan Default
                </button>
              </div>

              {/* Maintenance Utility */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-blue-50/20 dark:bg-slate-900/40 p-4 rounded-xl border border-blue-100/50 dark:border-slate-800">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase font-mono tracking-wider flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" />
                    <span>Pemeliharaan Database & Standardisasi Leads</span>
                  </span>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-2xl">
                    Terdapat perbedaan format nama sumber leads dari data impor? Klik tombol di samping untuk menstandardisasi & merapikan data lama secara real-time di database.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (window.confirm("Sistem akan memindai seluruh data Leads dan merapikan penamaan sumber leads (contoh: 'DM IG' -> 'Hunter Instagram', 'Facebook Ads' -> 'Meta Ads Facebook'). Lanjutkan?")) {
                      try {
                        const cleanedCount = await cleanUpLeadSources();
                        alert(`Sukses! Sebanyak ${cleanedCount} data lead berhasil distandardisasi. Grafik sumber leads Anda sekarang sudah rapi dan akurat!`);
                      } catch (err) {
                        console.error("Gagal melakukan standardisasi:", err);
                        alert("Terjadi kesalahan sistem saat membersihkan database.");
                      }
                    }
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-750 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-900/10 hover:scale-102 cursor-pointer transition-all flex items-center justify-center gap-1.5 self-start sm:self-center shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Bersihkan & Rapikan Data</span>
                </button>
              </div>
            </div>
          )}
          
          <div className="h-64 sm:h-72 w-full mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyClosingData} margin={{ top: 20, right: 10, left: -25, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.15} />
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: "#1E293B", 
                    borderColor: "#334155", 
                    color: "#FFFFFF",
                    fontSize: "11px",
                    borderRadius: "8px" 
                  }} 
                />
                <Legend 
                  verticalAlign="top" 
                  height={36} 
                  iconType="circle" 
                  wrapperStyle={{ fontSize: "11px", fontWeight: "600" }} 
                  formatter={(value) => {
                    if (value === "Target") return "Target Kaveling Terjual (Unit)";
                    if (value === "Realisasi") return "Realisasi Akad Terjual (Unit)";
                    return value;
                  }}
                />
                <Bar 
                  dataKey="Target" 
                  fill="#94A3B8" 
                  radius={[4, 4, 0, 0]} 
                  opacity={0.35} 
                  name="Target" 
                  label={{ position: "top", fill: "#94A3B8", fontSize: 9, fontWeight: "bold" }}
                />
                <Bar 
                  dataKey="Realisasi" 
                  fill="#F97316" 
                  radius={[4, 4, 0, 0]} 
                  name="Realisasi" 
                  label={{ position: "top", fill: "#F97316", fontSize: 9, fontWeight: "bold" }} 
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Lead Source Pie Donut Chart */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Asal Saluran (Sumber Leads)</h3>
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            </div>
            <p className="text-[10px] text-slate-400 mb-4">Persentase kontribusi saringan media & iklan secara instan</p>
          </div>

          <div className="h-44 sm:h-48 w-full flex items-center justify-center relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={finalLeadSourceData}
                  innerRadius={50}
                  outerRadius={75}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {finalLeadSourceData.map((entry, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={getSourceColor(entry.name as string, index)} 
                    />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ fontSize: "11px", borderRadius: "6px" }}
                  formatter={(value, name) => {
                    const percentage = totalLeads > 0 ? ((Number(value) / totalLeads) * 100).toFixed(1) : "0";
                    return [`${value} Prospek (${percentage}%)`, name];
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            
            <div className="absolute flex flex-col items-center pointer-events-none">
              <span className="text-2xl font-black text-slate-800 dark:text-slate-100 font-mono tracking-tight">{totalLeads}</span>
              <span className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">Total Leads</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 max-h-40 overflow-y-auto">
            {finalLeadSourceData.map((entry, index) => {
              const bgC = getSourceColor(entry.name as string, index);
              const percentage = totalLeads > 0 ? ((entry.value / totalLeads) * 100).toFixed(1) : "0";
              return (
                <div key={entry.name} className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800/50 flex flex-col justify-between">
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: bgC }} />
                    <span className="text-[9px] text-slate-500 dark:text-slate-400 truncate font-semibold">{entry.name}</span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-xs font-black text-slate-800 dark:text-slate-200 font-mono">{percentage}%</span>
                    <span className="text-[9px] text-slate-400 font-mono font-medium">({entry.value})</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* 7. Leaderboard and Urgent Follow-Ups */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* Sales Activity Leaderboard */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 lg:col-span-3">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-yellow-500" />
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Ranking Leaderboard Tim Sales
                </h3>
                <p className="text-[10px] text-slate-400">Dihitung berdasarkan closing volume, booking UTJ, dan survei lokasi</p>
              </div>
            </div>
            <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold hover:underline cursor-pointer" onClick={() => setView?.("reporting")}>
              Lihat Detail Laporan
            </span>
          </div>

          <div className="space-y-3.5">
            {leaderBoardStats.map((sales, index) => {
              const ringColor = index === 0 ? "border-yellow-400" : index === 1 ? "border-slate-400" : "border-amber-700";
              return (
                <div 
                  key={sales.id} 
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-800/40 transition-all border border-slate-100 dark:border-slate-800/40"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <img 
                        src={sales.avatar} 
                        alt={sales.name} 
                        className={`w-10 h-10 rounded-full object-cover border-2 ${ringColor}`} 
                        referrerPolicy="no-referrer"
                      />
                      <span className={`absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white shadow-sm ${
                        index === 0 ? "bg-yellow-500" : index === 1 ? "bg-slate-400" : index === 2 ? "bg-amber-700" : "bg-slate-800"
                      }`}>
                        {index + 1}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate max-w-[125px] xs:max-w-none">{sales.name}</span>
                        {index === 0 && <span className="text-[8px] sm:text-[9px] bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-400 px-1 py-0.2 rounded font-semibold font-mono whitespace-nowrap">Best Closer</span>}
                      </div>
                      <p className="text-[9px] sm:text-[10px] text-slate-400 mt-0.5">{sales.role}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-slate-200/60 dark:border-slate-800/50">
                    <div className="text-left sm:text-right">
                      <span className="text-[9px] sm:text-[10px] text-slate-400 block font-medium">Deals & Kunjungan</span>
                      <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                        {sales.closings} Close / {sales.bookings} UTJ / {sales.surveys} Survei
                      </span>
                    </div>
                    <div className="w-24 sm:w-28 text-right">
                      <span className="text-[9px] sm:text-[10px] text-slate-400 block font-medium">Target KPI</span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <div className="flex-1 bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden hidden xs:block">
                          <div 
                            className="bg-green-500 h-full rounded-full" 
                            style={{ width: `${Math.min(100, sales.targetAchievement)}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 font-mono">
                          {sales.targetAchievement}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actionable Follow Up Alert Overdue */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 lg:col-span-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                Antrean Follow-Up Hari Ini
              </h3>
              <span className="text-[10px] bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-400 font-bold px-2 py-0.5 rounded-full animate-pulse">
                Urgensif
              </span>
            </div>
            <p className="text-[10px] text-slate-400 mb-4">Jangan biarkan prospek dingin. Lakukan follow-up terjadwal!</p>
          </div>

          <div className="space-y-3 flex-1 overflow-y-auto pr-1 max-h-72">
            {overdueFollowUps.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">Semua leads selesai difollow up!</div>
            ) : (
              overdueFollowUps.map((lead, idx) => (
                <div 
                  key={`${lead.id || 'lead'}-${idx}`} 
                  className="p-3 bg-red-50/40 dark:bg-red-950/15 border border-red-100 dark:border-red-950/30 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors flex items-center justify-between gap-2"
                  onClick={() => {
                    if (onSelectLead) {
                      onSelectLead(lead);
                    } else {
                      setSelectedLead(lead);
                      setView("leads");
                    }
                  }}
                >
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block truncate">{lead.nama}</span>
                    <div className="flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
                      <span className="text-[9px] bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-400 px-1.5 py-0.2 rounded font-bold">
                        Tahap {lead.followUpStage}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {lead.namaProyek}
                      </span>
                    </div>
                  </div>
                  <button
                    className="p-1 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1 shadow-sm shrink-0 active:scale-95 cursor-pointer min-h-[34px]"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (setSelectedLead) {
                        setSelectedLead(lead);
                      }
                      setView?.("ai-assistant");
                    }}
                  >
                    <span>AI Chat</span>
                  </button>
                </div>
              ))
            )}
          </div>

          <button
            onClick={() => setView?.("leads")}
            className="w-full text-center py-2.5 min-h-[40px] flex items-center justify-center border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold rounded-xl mt-4 transition-all cursor-pointer active:scale-[0.99]"
          >
            Lihat Semua Antrean Leads ({totalLeads})
          </button>
        </div>

      </div>

      {/* 8. INTERACTIVE QUICK DRILL-DOWN MODAL */}
      {drillDownState && drillDownState.isOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-sm animate-fade-in"
          onClick={() => setDrillDownState(null)}
        >
          <div 
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-950/50">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span 
                    className="w-2.5 h-2.5 rounded-full shrink-0" 
                    style={{ backgroundColor: drillDownState.accentColor }} 
                  />
                  <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 truncate font-sans">
                    {drillDownState.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-400 mt-0.5 truncate">
                  {drillDownState.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrillDownState(null)}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Search Bar & Summary */}
            <div className="p-3 sm:p-4 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={drillDownSearch}
                  onChange={(e) => setDrillDownSearch(e.target.value)}
                  placeholder="Cari berdasarkan nama, WhatsApp, sales PIC, proyek, atau catatan..."
                  className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800 dark:text-slate-100 placeholder-slate-400"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0 text-xs text-slate-500 dark:text-slate-400 font-mono">
                <span>Ditemukan:</span>
                <strong className="text-blue-600 dark:text-blue-400">{filteredDrillDownLeads.length}</strong>
                <span>dari {drillDownState.leadsList.length} orang</span>
              </div>
            </div>

            {/* Modal Scrollable Table Content */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-5">
              {filteredDrillDownLeads.length === 0 ? (
                <div className="text-center py-12 text-slate-400 space-y-2">
                  <Search className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                  <p className="text-sm font-semibold">Tidak ada prospek yang cocok dengan pencarian</p>
                  <p className="text-xs">Coba kata kunci lain atau bersihkan kotak pencarian.</p>
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-mono text-[10px] uppercase tracking-wider">
                        <th className="p-3 font-bold">No</th>
                        <th className="p-3 font-bold">Nama & Tanggal</th>
                        <th className="p-3 font-bold">Kontak WhatsApp</th>
                        <th className="p-3 font-bold">Sales PIC</th>
                        <th className="p-3 font-bold">Proyek & Sumber</th>
                        <th className="p-3 font-bold">Status & Jadwal</th>
                        <th className="p-3 font-bold">Catatan Progres</th>
                        <th className="p-3 font-bold text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredDrillDownLeads.map((lead, idx) => {
                        const leadStage = categorizeLeadStage(lead);
                        const isScheduled = lead.surveyDate && lead.surveyDate !== "-";
                        return (
                          <tr 
                            key={lead.id || idx}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                          >
                            <td className="p-3 text-slate-400 font-mono text-[11px] align-top">{idx + 1}</td>
                            
                            <td className="p-3 align-top min-w-[140px]">
                              <span className="font-bold text-slate-800 dark:text-slate-100 block">{lead.nama || "Tanpa Nama"}</span>
                              <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                                Masuk: {lead.createdAt ? lead.createdAt.slice(0, 10) : "-"}
                              </span>
                            </td>

                            <td className="p-3 align-top whitespace-nowrap">
                              <span className="font-mono text-slate-700 dark:text-slate-300 block">{lead.whatsapp || "-"}</span>
                              {lead.whatsapp && (
                                <a
                                  href={formatWhatsAppUrl(lead.whatsapp, lead.nama)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold hover:underline mt-1 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-500/20"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>Chat WA</span>
                                </a>
                              )}
                            </td>

                            <td className="p-3 align-top whitespace-nowrap">
                              <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                                {lead.assignedSalesName || "Belum Ditugaskan"}
                              </span>
                            </td>

                            <td className="p-3 align-top min-w-[130px]">
                              <span className="font-medium text-slate-700 dark:text-slate-300 block truncate max-w-[150px]">{lead.namaProyek || "-"}</span>
                              <span className="text-[10px] text-slate-400 font-mono block mt-0.5 truncate max-w-[150px]">
                                {lead.sumberLeads || "Meta Ads Facebook"}
                              </span>
                            </td>

                            <td className="p-3 align-top min-w-[130px]">
                              <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border font-mono ${
                                leadStage === "Closing" ? "bg-green-100 text-green-800 border-green-300 dark:bg-green-950/50 dark:text-green-300" :
                                leadStage === "Booking" ? "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/50 dark:text-orange-300" :
                                leadStage === "Survey" ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300" :
                                leadStage === "Rencana Survei" ? "bg-cyan-100 text-cyan-800 border-cyan-300 dark:bg-cyan-950/50 dark:text-cyan-300" :
                                leadStage === "Hot Leads" ? "bg-red-100 text-red-800 border-red-300 dark:bg-red-950/50 dark:text-red-300" :
                                leadStage === "Warm Leads" ? "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300" :
                                leadStage === "Refund" ? "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300" :
                                leadStage === "Not Qualified (NQ)" ? "bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300" :
                                "bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/50 dark:text-sky-300"
                              }`}>
                                {lead.status || leadStage}
                              </span>
                              {isScheduled && (
                                <span className="text-[10px] text-cyan-700 dark:text-cyan-300 font-mono block mt-1 font-semibold flex items-center gap-1">
                                  <CalendarDays className="w-3 h-3 text-cyan-500" />
                                  <span>{lead.surveyDate}</span>
                                </span>
                              )}
                            </td>

                            <td className="p-3 align-top max-w-[200px]">
                              <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 italic">
                                {lead.catatan || "Tidak ada catatan khusus."}
                              </p>
                            </td>

                            <td className="p-3 align-top text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setDrillDownState(null);
                                  if (onSelectLead) {
                                    onSelectLead(lead);
                                  } else {
                                    setSelectedLead(lead);
                                    setView("leads");
                                  }
                                }}
                                className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-600 dark:hover:text-white rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1"
                              >
                                <span>Buka</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                * Data ditarik real-time dari database BEST Property CRM
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrillDownState(null)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrillDownState(null);
                    setView("leads");
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-900/10 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <span>Buka di Leads Management</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
