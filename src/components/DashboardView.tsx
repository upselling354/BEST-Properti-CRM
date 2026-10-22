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
  Sparkles
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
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

export const DashboardView: React.FC<DashboardViewProps> = ({ setView, setSelectedLead, onSelectLead }) => {
  const { leads, currentFilterProject, setFilterProject, projects, teamMembers, currentUser, cleanUpLeadSources } = useCRM();

  const [runningMonth, setRunningMonth] = useState<number>(() => {
    const saved = localStorage.getItem("best_crm_running_month");
    return saved ? parseInt(saved, 10) : 6; // Defaults to July (6)
  });

  const [customTargets, setCustomTargets] = useState<{ [key: string]: number }>(() => {
    const saved = localStorage.getItem("best_crm_custom_monthly_targets");
    return saved ? JSON.parse(saved) : {};
  });

  const [showChartSettings, setShowChartSettings] = useState(false);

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
  const filteredLeads = useMemo(() => {
    return currentFilterProject === "All" 
      ? baseLeads 
      : baseLeads.filter(l => l.namaProyek === currentFilterProject);
  }, [currentFilterProject, baseLeads]);

  // 2. Compute metrics
  const metrics = useMemo(() => {
    const totalLeadsCount = filteredLeads.length;
    const coldLeadsCount = filteredLeads.filter(l => l.status === "Cold Leads").length;
    const warmLeadsCount = filteredLeads.filter(l => l.status === "Warm Leads").length;
    const hotLeadsCount = filteredLeads.filter(l => l.status === "Hot Leads").length;
    const surveyLeadsCount = filteredLeads.filter(l => l.status === "Survey").length;
    const bookingLeadsCount = filteredLeads.filter(l => l.status === "Booking").length;
    const closingLeadsCount = filteredLeads.filter(l => l.status === "Closing").length;

    const conversionRatePercent = totalLeadsCount > 0 
      ? ((closingLeadsCount / totalLeadsCount) * 100).toFixed(1) 
      : "0.0";

    const totalOmzetCalculated = (bookingLeadsCount * 15000000) + (closingLeadsCount * 700000000);

    return {
      totalLeads: totalLeadsCount,
      coldLeads: coldLeadsCount,
      warmLeads: warmLeadsCount,
      hotLeads: hotLeadsCount,
      surveyLeads: surveyLeadsCount,
      bookingLeads: bookingLeadsCount,
      closingLeads: closingLeadsCount,
      conversionRate: conversionRatePercent,
      totalOmzet: totalOmzetCalculated
    };
  }, [filteredLeads]);

  const {
    totalLeads,
    coldLeads,
    warmLeads,
    hotLeads,
    surveyLeads,
    bookingLeads,
    closingLeads,
    conversionRate,
    totalOmzet
  } = metrics;

  // 3. Prepare Chart Data for Lead Sources
  const sourceColors: { [key: string]: string } = {
    "Meta Ads Facebook": "#1E3A8A", // Navy Blue
    "Hunter Instagram": "#F97316", // Orange
    "Hunter TikTok": "#000000",    // Black
    "Affiliate Agen": "#8B5CF6",   // Purple
    "Referral Client": "#10B981",  // Green
    "Stand Event Mall": "#FACC15", // Yellow
    "Lain-lain": "#94A3B8",        // Gray
  };

  const getSourceColor = (name: string, index: number) => {
    if (sourceColors[name]) return sourceColors[name];
    const customPalette = [
      "#06B6D4", // Cyan
      "#EC4899", // Pink
      "#14B8A6", // Teal
      "#3B82F6", // Blue
      "#EF4444", // Red
      "#84CC16", // Lime
      "#EAB308", // Yellow
      "#6366F1"  // Indigo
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

  // 4. Monthly Closings Volume (Dynamic month-to-month calculation)
  // Dynamically calculate default target for the running month
  // If currentUser is a Sales agent, they should see their own individual closing target.
  // Otherwise (e.g. Admin/Manager), show the sum of targets of all active Sales agents.
  const defaultRunningMonthTarget = useMemo(() => {
    return currentUser?.role === "Sales"
      ? (currentUser.kpiTarget?.closings ?? 1)
      : (teamMembers
          .filter(member => member.role === "Sales" && member.status !== "inactive")
          .reduce((sum, member) => sum + (member.kpiTarget?.closings ?? 0), 0) || 5);
  }, [currentUser, teamMembers]);

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const fullMonthNames = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember"
  ];
  const defaultTargets = [5, 6, 8, 8, 10, 12, 15, 15, 15, 15, 15, 20];
  const defaultRealisasis = [2, 3, 5, 4, 6, 8, 10, 0, 0, 0, 0, 0];

  const monthlyClosingData = useMemo(() => {
    const data = [];
    for (let m = 0; m <= runningMonth; m++) {
      let targetVal = defaultTargets[m];
      let realisasiVal = defaultRealisasis[m];

      if (m === runningMonth) {
        // Running/current month uses live data & targets
        targetVal = customTargets[m] !== undefined ? customTargets[m] : defaultRunningMonthTarget;
        realisasiVal = closingLeads;
      } else {
        // Historical/previous months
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

  // 5. Sales Performance Leaderboard Comparison
  const leaderBoardStats = useMemo(() => {
    return teamMembers.map(member => {
      const memberLeads = filteredLeads.filter(l => l.assignedSalesId === member.id);
      const memberClosings = memberLeads.filter(l => l.status === "Closing").length;
      const memberBookings = memberLeads.filter(l => l.status === "Booking").length;
      const totalPerformanceValue = (memberClosings * 100) + (memberBookings * 30);
      return {
        id: member.id,
        name: member.name,
        avatar: member.avatar,
        role: member.role,
        closings: memberClosings,
        bookings: memberBookings,
        totalScore: totalPerformanceValue,
        targetAchievement: member.role === "Sales" 
          ? Math.round((memberClosings / (member.kpiTarget.closings || 5)) * 100) 
          : member.role === "Manager" ? Math.round((memberClosings / (member.kpiTarget.closings || 8)) * 100) : 85,
      };
    }).sort((a,b) => b.totalScore - a.totalScore);
  }, [teamMembers, filteredLeads]);

  // 6. Alert overdue follow-ups
  const overdueFollowUps = useMemo(() => {
    const seen = new Set<string>();
    return filteredLeads.filter(l => {
      if (!l?.id || seen.has(l.id)) return false;
      if (l.status === "Closing") return false;
      seen.add(l.id);
      // Check if there is next follow up date and mark as overdue or imminent
      return l.followUpStage < 14;
    }).slice(0, 4);
  }, [filteredLeads]);

  return (
    <div className="space-y-6">
      
      {/* Visual Workspace Hero Welcome */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 bg-gradient-to-r from-blue-900 to-indigo-950 text-white rounded-2xl shadow-md border border-blue-800">
        <div>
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

      {/* Project Selector Pills - Highly Touch Friendly & Visible on Mobile */}
      <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 transition-all">
        <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider block mb-2 font-mono">
          Pilih Proyek Properti
        </span>
        <div className="flex gap-2 overflow-x-auto pb-1.5 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800 snap-x touch-pan-x">
          <button
            type="button"
            onClick={() => setFilterProject("All")}
            className={`px-4 py-2 text-xs font-bold rounded-xl whitespace-nowrap snap-start transition-all cursor-pointer min-h-[40px] flex items-center justify-center ${
              currentFilterProject === "All"
                ? "bg-orange-500 text-white shadow-md shadow-orange-500/20 scale-[1.02]"
                : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 border border-slate-150 dark:border-slate-850"
            }`}
          >
            Semua Proyek
          </button>
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setFilterProject(p.name)}
              className={`px-4 py-2 text-xs font-bold rounded-xl whitespace-nowrap snap-start transition-all cursor-pointer min-h-[40px] flex items-center justify-center ${
                currentFilterProject === p.name
                  ? "bg-orange-500 text-white shadow-md shadow-orange-500/20 scale-[1.02]"
                  : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 border border-slate-150 dark:border-slate-850"
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {/* ANALISIS SUHU DATABASE PROSPEK (LEAD TEMPERATURE MATRIX) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider font-mono">
            Klasifikasi Suhu Database Prospek
          </h3>
          <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded-full font-mono">
            Saringan Kualifikasi
          </span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* Total Leads Card */}
          <div 
            onClick={() => setView?.("leads")}
            className="bg-white dark:bg-slate-900 duration-200 p-4 rounded-xl border border-slate-205 dark:border-slate-800 transition-all hover:shadow-md cursor-pointer group active:scale-[0.98] relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-blue-500" />
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">Total Prospek</span>
              <div className="p-2 bg-blue-50 dark:bg-blue-950/40 rounded-lg group-hover:bg-blue-100 dark:group-hover:bg-blue-900/40 transition-colors">
                <Users className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
            <div className="mt-2.5">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                {totalLeads}
              </h3>
              <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                <span>Database Terdaftar</span>
              </p>
            </div>
          </div>

          {/* Hot Leads Card */}
          <div 
            onClick={() => setView?.("leads")}
            className="bg-white dark:bg-slate-900 duration-200 p-4 rounded-xl border border-slate-205 dark:border-slate-800 transition-all hover:shadow-md cursor-pointer group active:scale-[0.98] relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-red-500" />
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-bold flex items-center gap-1">
                Hot Leads <span className="animate-pulse">🔥</span>
              </span>
              <div className="p-2 bg-red-50 dark:bg-red-950/40 rounded-lg group-hover:bg-red-100 dark:group-hover:bg-red-900/40 transition-colors">
                <Flame className="w-5 h-5 text-red-500" />
              </div>
            </div>
            <div className="mt-2.5">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                {hotLeads}
              </h3>
              <p className="text-[10px] text-red-500 dark:text-red-400 mt-1 font-semibold">
                Sangat berminat, siap akad!
              </p>
            </div>
          </div>

          {/* Warm Leads Card */}
          <div 
            onClick={() => setView?.("leads")}
            className="bg-white dark:bg-slate-900 duration-200 p-4 rounded-xl border border-slate-205 dark:border-slate-800 transition-all hover:shadow-md cursor-pointer group active:scale-[0.98] relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-amber-500" />
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-bold flex items-center gap-1">
                Warm Leads ⚡
              </span>
              <div className="p-2 bg-amber-50 dark:bg-amber-950/40 rounded-lg group-hover:bg-amber-100 dark:group-hover:bg-amber-900/40 transition-colors">
                <Zap className="w-5 h-5 text-amber-500" />
              </div>
            </div>
            <div className="mt-2.5">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                {warmLeads}
              </h3>
              <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1 font-semibold">
                Sedang berinteraksi / diskusi
              </p>
            </div>
          </div>

          {/* Cold Leads Card */}
          <div 
            onClick={() => setView?.("leads")}
            className="bg-white dark:bg-slate-900 duration-200 p-4 rounded-xl border border-slate-205 dark:border-slate-800 transition-all hover:shadow-md cursor-pointer group active:scale-[0.98] relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-sky-400" />
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-bold flex items-center gap-1">
                Cold Leads ❄️
              </span>
              <div className="p-2 bg-sky-50 dark:bg-sky-950/40 rounded-lg group-hover:bg-sky-100 dark:group-hover:bg-sky-900/40 transition-colors">
                <Snowflake className="w-5 h-5 text-sky-500" />
              </div>
            </div>
            <div className="mt-2.5">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 font-mono tracking-tight">
                {coldLeads}
              </h3>
              <p className="text-[10px] text-slate-400 mt-1 font-semibold">
                Kurang respon, butuh edukasi
              </p>
            </div>
          </div>

        </div>
      </div>

      {/* PANEL UTAMA EKSEKUTIF DIREKTUR MARKETING - MASKS & HIGHLIGHTS */}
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
          {/* Real-time Academy Closing - LARGE FONT FOR DIREKTUR */}
          <div className="bg-slate-850/70 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-white/5 flex flex-col justify-between hover:border-green-500/30 transition-all">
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

          {/* Real-time Booking UTJ - LARGE FONT FOR DIREKTUR */}
          <div className="bg-slate-850/70 backdrop-blur-sm p-4 sm:p-5 rounded-xl border border-white/5 flex flex-col justify-between hover:border-orange-500/30 transition-all">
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

          {/* Auto Conversion Rate Calculator - AUTO CALCULATION */}
          <div className="bg-slate-900/90 p-4 sm:p-5 rounded-xl border border-purple-500/20 shadow-inner flex flex-col justify-between group relative overflow-hidden transition-all hover:border-purple-500/40">
            <div className="absolute top-0 right-0 w-20 h-20 bg-purple-500/10 rounded-full blur-xl pointer-events-none" />
            <div>
              <span className="text-xs text-slate-300 font-semibold block">Laju Konversi Otomatis</span>
              <span className="text-[9px] text-purple-400 font-mono block mt-0.5 font-bold uppercase tracking-wider">System Real-time Conversion</span>
            </div>
            <div className="my-3 sm:my-4">
              <span className="text-5xl sm:text-6xl font-black text-purple-400 font-mono tracking-tight block">
                {conversionRate}%
              </span>
              <span className="text-xs text-slate-300 font-medium">Dari Seluruh Kontak Prospek</span>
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

      {/* PIPELINE PENJUALAN & PROSPEK AKTIF */}
      <div className="space-y-3 pt-1">
        <h3 className="text-xs uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider font-mono">
          Performa Aktivitas Pipeline & Kunjungan
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

          {/* KPI Survey / Kunjungan */}
          <div 
            onClick={() => setView?.("kanban")}
            className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 transition-all hover:shadow-sm cursor-pointer group active:scale-[0.98] flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold block">Kunjungan Survey Lokasi</span>
              <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 font-mono mt-1">
                {surveyLeads} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Prospek Aktif</span>
              </h3>
              <p className="text-[10px] text-slate-400 mt-1">
                Melakukan survey lokasi fisik bandara/proyek kaveling
              </p>
            </div>
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl text-indigo-600 dark:text-indigo-400">
              <Calendar className="w-5 h-5" />
            </div>
          </div>

          {/* KPI UTJ Booking & Closing - Secondary backup reference */}
          <div 
            onClick={() => setView?.("kanban")}
            className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 transition-all hover:shadow-sm cursor-pointer group active:scale-[0.98] flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold block">UTJ Booking / Closing Grid</span>
              <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 font-mono mt-1">
                {bookingLeads} <span className="text-xs font-normal text-slate-400">UTJ</span> / <span className="text-green-600 dark:text-green-400 font-bold">{closingLeads} akad</span>
              </h3>
              <p className="text-[10px] text-slate-400 mt-1">
                Penyetoran tanda jadi dan serah terima kaveling
              </p>
            </div>
            <div className="p-3 bg-green-50 dark:bg-green-950/40 rounded-xl text-green-600 dark:text-green-400">
              <CheckCircle className="w-5 h-5" />
            </div>
          </div>

          {/* KPI Conversion Rate - Secondary backup reference */}
          <div 
            onClick={() => setView?.("reporting")}
            className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 transition-all hover:shadow-sm cursor-pointer group active:scale-[0.98] flex items-center justify-between gap-4"
          >
            <div className="min-w-0 flex-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold block">Lead Conversion (Secondary)</span>
              <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 font-mono mt-1">
                {conversionRate}%
              </h3>
              <p className="text-[10px] text-slate-400 mt-1">
                Rasio unit terjual dibanding seluruh database
              </p>
            </div>
            <div className="p-3 bg-purple-50 dark:bg-purple-950/40 rounded-xl text-purple-600 dark:text-purple-400 shrink-0">
              <Percent className="w-5 h-5" />
            </div>
          </div>

        </div>
      </div>

      {/* Analytics Graphics Grid */}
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
                {/* Select Running Month */}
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

                {/* Set Custom Target for the Selected Active Month */}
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
                    if (index > runningMonth) return null; // Only show up to current month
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
                      setRunningMonth(6); // July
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

              {/* Maintenance & Lead Source Standardization Utility */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-blue-50/20 dark:bg-slate-900/40 p-4 rounded-xl border border-blue-100/50 dark:border-slate-800">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase font-mono tracking-wider flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" />
                    <span>Pemeliharaan Database & Standardisasi Leads</span>
                  </span>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-2xl">
                    Terdapat perbedaan format nama sumber leads dari data impor? Klik tombol di samping untuk menstandardisasi & merapikan data lama secara real-time di database (misal: 'DM IG' ➜ 'Hunter Instagram').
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
            
            {/* Center Absolute count */}
            <div className="absolute flex flex-col items-center pointer-events-none">
              <span className="text-2xl font-black text-slate-800 dark:text-slate-100 font-mono tracking-tight">{totalLeads}</span>
              <span className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">Total Leads</span>
            </div>
          </div>

          {/* Source legends list with instant percentages */}
          <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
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

      {/* Leaderboard and Urgent Follow-Ups */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* Sales Activity Leaderboard */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 lg:col-span-3">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-yellow-500" />
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Ranking Leaderboard Sales
                </h3>
                <p className="text-[10px] text-slate-400">Dihitung berdasarkan closing volume & booking (UTJ)</p>
              </div>
            </div>
            <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold hover:underline cursor-pointer" onClick={() => setView?.("reporting")}>
              Lihat Detail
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
                        {index === 0 && <span className="text-[8px] sm:text-[9px] bg-yellow-101 text-yellow-800 dark:bg-yellow-904/35 dark:text-yellow-400 px-1 py-0.2 rounded font-semibold font-mono whitespace-nowrap">Best Closer</span>}
                      </div>
                      <p className="text-[9px] sm:text-[10px] text-slate-400 mt-0.5">{sales.role}</p>
                    </div>
                  </div>

                  {/* Deals Score and Progress Bar */}
                  <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-slate-200/60 dark:border-slate-800/50">
                    <div className="text-left sm:text-right">
                      <span className="text-[9px] sm:text-[10px] text-slate-400 block font-medium">Deals Volume</span>
                      <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                        {sales.closings} Close / {sales.bookings} Book
                      </span>
                    </div>
                    <div className="w-24 sm:w-28 text-right">
                      <span className="text-[9px] sm:text-[10px] text-slate-400 block font-medium">Target KPI</span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <div className="flex-1 bg-slate-250 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden hidden xs:block">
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

          <div className="space-y-3 flex-1 overflow-y-auto pr-1">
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
                    className="p-1 px-3.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1 shadow-md shrink-0 active:scale-95 cursor-pointer min-h-[38px]"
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
            className="w-full text-center py-2.5 min-h-[44px] flex items-center justify-center border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold rounded-xl mt-4 transition-all cursor-pointer active:scale-[0.99]"
          >
            Lihat Semua Antrean Leads ({totalLeads})
          </button>
        </div>

      </div>

    </div>
  );
};
