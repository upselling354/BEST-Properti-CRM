import React, { useState, useEffect, useMemo } from "react";
import { 
  History, 
  CheckCircle, 
  Sparkles, 
  Calendar, 
  Users, 
  Target,
  Trophy,
  Crown,
  ChevronUp,
  Sliders,
  ChevronDown,
  Instagram,
  UserCheck,
  Zap,
  TrendingUp,
  Clock,
  Plus,
  Minus,
  MessageSquare,
  ThumbsUp,
  Eye,
  Activity,
  Award
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { DailyActivity, TeamMember } from "../types";

export const ActivityMonitoringView: React.FC = () => {
  const { 
    activities, 
    addActivity, 
    currentUser, 
    teamMembers, 
    userActivityLogs, 
    leads,
    dailyTargets,
    updateDailyTargets,
    kpiWeights,
    updateKpiWeights
  } = useCRM();

  // States for KPI table filtering
  const [kpiFilterSalesId, setKpiFilterSalesId] = useState<string>("All");
  const [kpiFilterStartDate, setKpiFilterStartDate] = useState<string>("");
  const [kpiFilterEndDate, setKpiFilterEndDate] = useState<string>("");

  const filteredActivitiesList = useMemo(() => {
    let list = currentUser?.role === "Sales"
      ? activities.filter(a => a.salesId === currentUser.id)
      : activities;

    // Filter out dummy seed activities to ensure only real data is displayed
    list = list.filter(a => !["act-1", "act-2", "act-3"].includes(a.id));

    if (currentUser?.role !== "Sales" && kpiFilterSalesId !== "All") {
      list = list.filter(a => a.salesId === kpiFilterSalesId);
    }

    if (kpiFilterStartDate) {
      list = list.filter(a => a.tanggal >= kpiFilterStartDate);
    }

    if (kpiFilterEndDate) {
      list = list.filter(a => a.tanggal <= kpiFilterEndDate);
    }

    return list;
  }, [activities, currentUser, kpiFilterSalesId, kpiFilterStartDate, kpiFilterEndDate]);

  // Active dates & sales
  const todayStr = new Date().toISOString().split("T")[0];
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedSales, setSelectedSales] = useState(currentUser?.id || "user-2"); // Default to current user or Adit

  // Activity Form Fields
  const [formData, setFormData] = useState({
    kontenHarian: 0,
    listingAktif: 0,
    hunterIg: 0,
    hunterTiktok: 0,
    affiliateAgen: 0,
    referral: 0,
    fuDatabaseLama: 0,
    postingSosmed: 0,
    waBlast: 0,
    liveTiktok: 0,
    lokasiCanvas: 0,
    leadsCanvas: 0,
  });

  // Success state for toast/alerts
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  // Load existing activity record for selected sales + date if any
  useEffect(() => {
    const existing = activities.find(
      (a) => a.salesId === selectedSales && a.tanggal === selectedDate
    );
    if (existing) {
      setFormData({
        kontenHarian: existing.kontenHarian || 0,
        listingAktif: existing.listingAktif || 0,
        hunterIg: existing.hunterIg || 0,
        hunterTiktok: existing.hunterTiktok || 0,
        affiliateAgen: existing.affiliateAgen || 0,
        referral: existing.referral || 0,
        fuDatabaseLama: existing.fuDatabaseLama || 0,
        postingSosmed: existing.postingSosmed || 0,
        waBlast: existing.waBlast || 0,
        liveTiktok: existing.liveTiktok || 0,
        lokasiCanvas: existing.lokasiCanvas || 0,
        leadsCanvas: existing.leadsCanvas || 0,
      });
    } else {
      setFormData({
        kontenHarian: 0,
        listingAktif: 0,
        hunterIg: 0,
        hunterTiktok: 0,
        affiliateAgen: 0,
        referral: 0,
        fuDatabaseLama: 0,
        postingSosmed: 0,
        waBlast: 0,
        liveTiktok: 0,
        lokasiCanvas: 0,
        leadsCanvas: 0,
      });
    }
  }, [selectedSales, selectedDate, activities]);

  // Handle direct changes of numbers
  const handleValueChange = (field: keyof typeof formData, val: number) => {
    setFormData((prev) => ({ ...prev, [field]: Math.max(0, val) }));
  };

  // Quick preset loader via dropdown or click (Checklist system)
  const applyPresetPercentage = (field: keyof typeof formData, percent: number) => {
    const targetVal = dailyTargets[field] || 10;
    const computed = Math.round((targetVal * percent) / 100);
    handleValueChange(field, computed);
  };

  // Toggle checklist completed (Sets to target value or resets to 0)
  const toggleMetricCheckbox = (field: keyof typeof formData) => {
    const targetVal = dailyTargets[field];
    const isCurrentlyAchieved = formData[field] >= targetVal;
    handleValueChange(field, isCurrentlyAchieved ? 0 : targetVal);
  };

  // 1. One-click fill all targets
  const handleFillAllTargets = () => {
    setFormData({
      kontenHarian: dailyTargets.kontenHarian || 0,
      listingAktif: dailyTargets.listingAktif || 0,
      hunterIg: dailyTargets.hunterIg || 0,
      hunterTiktok: dailyTargets.hunterTiktok || 0,
      affiliateAgen: dailyTargets.affiliateAgen || 0,
      referral: dailyTargets.referral || 0,
      fuDatabaseLama: dailyTargets.fuDatabaseLama || 0,
      postingSosmed: dailyTargets.postingSosmed || 0,
      waBlast: dailyTargets.waBlast || 0,
      liveTiktok: dailyTargets.liveTiktok || 0,
      lokasiCanvas: dailyTargets.lokasiCanvas || 0,
      leadsCanvas: dailyTargets.leadsCanvas || 0,
    });
    setSaveStatus("Semua target harian berhasil diisi lunas!");
    setTimeout(() => setSaveStatus(null), 3000);
  };

  // 2. Copy yesterday's activity report
  const handleCopyYesterdayActivity = () => {
    const beforeRecords = activities
      .filter((a) => a.salesId === selectedSales && a.tanggal < selectedDate)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

    if (beforeRecords.length > 0) {
      const lastRecord = beforeRecords[0];
      setFormData({
        kontenHarian: lastRecord.kontenHarian || 0,
        listingAktif: lastRecord.listingAktif || 0,
        hunterIg: lastRecord.hunterIg || 0,
        hunterTiktok: lastRecord.hunterTiktok || 0,
        affiliateAgen: lastRecord.affiliateAgen || 0,
        referral: lastRecord.referral || 0,
        fuDatabaseLama: lastRecord.fuDatabaseLama || 0,
        postingSosmed: lastRecord.postingSosmed || 0,
        waBlast: lastRecord.waBlast || 0,
        liveTiktok: lastRecord.liveTiktok || 0,
        lokasiCanvas: lastRecord.lokasiCanvas || 0,
        leadsCanvas: lastRecord.leadsCanvas || 0,
      });
      setSaveStatus("Berhasil menyalin aktivitas dari tanggal " + lastRecord.tanggal);
      setTimeout(() => setSaveStatus(null), 3000);
    } else {
      setSaveStatus("Tidak ditemukan laporan aktivitas sebelumnya untuk tim sales ini.");
      setTimeout(() => setSaveStatus(null), 3000);
    }
  };

  // 3. Reset all fields
  const handleResetAllFields = () => {
    setFormData({
      kontenHarian: 0,
      listingAktif: 0,
      hunterIg: 0,
      hunterTiktok: 0,
      affiliateAgen: 0,
      referral: 0,
      fuDatabaseLama: 0,
      postingSosmed: 0,
      waBlast: 0,
      liveTiktok: 0,
      lokasiCanvas: 0,
      leadsCanvas: 0,
    });
    setSaveStatus("Semua data checklist dikosongkan.");
    setTimeout(() => setSaveStatus(null), 3000);
  };

  const [localTargets, setLocalTargets] = useState({
    waBlast: dailyTargets.waBlast,
    hunterIg: dailyTargets.hunterIg,
    hunterTiktok: dailyTargets.hunterTiktok,
    fuDatabaseLama: dailyTargets.fuDatabaseLama,
    kontenHarian: dailyTargets.kontenHarian,
    postingSosmed: dailyTargets.postingSosmed,
    listingAktif: dailyTargets.listingAktif,
    affiliateAgen: dailyTargets.affiliateAgen,
    referral: dailyTargets.referral,
    liveTiktok: dailyTargets.liveTiktok,
    lokasiCanvas: dailyTargets.lokasiCanvas || 2,
    leadsCanvas: dailyTargets.leadsCanvas || 5,
  });

  const [localWeights, setLocalWeights] = useState({
    waBlast: kpiWeights?.waBlast ?? 0.1,
    postingSosmed: kpiWeights?.postingSosmed ?? 5,
    liveTiktok: kpiWeights?.liveTiktok ?? 15,
    calls: kpiWeights?.calls ?? 2,
    fuDatabaseLama: kpiWeights?.fuDatabaseLama ?? 1,
  });

  const [kpiUpdateSuccess, setKpiUpdateSuccess] = useState(false);

  useEffect(() => {
    setLocalTargets({
      waBlast: dailyTargets.waBlast,
      hunterIg: dailyTargets.hunterIg,
      hunterTiktok: dailyTargets.hunterTiktok,
      fuDatabaseLama: dailyTargets.fuDatabaseLama,
      kontenHarian: dailyTargets.kontenHarian,
      postingSosmed: dailyTargets.postingSosmed,
      listingAktif: dailyTargets.listingAktif,
      affiliateAgen: dailyTargets.affiliateAgen,
      referral: dailyTargets.referral,
      liveTiktok: dailyTargets.liveTiktok,
      lokasiCanvas: dailyTargets.lokasiCanvas || 2,
      leadsCanvas: dailyTargets.leadsCanvas || 5,
    });
    setLocalWeights({
      waBlast: kpiWeights?.waBlast ?? 0.1,
      postingSosmed: kpiWeights?.postingSosmed ?? 5,
      liveTiktok: kpiWeights?.liveTiktok ?? 15,
      calls: kpiWeights?.calls ?? 2,
      fuDatabaseLama: kpiWeights?.fuDatabaseLama ?? 1,
    });
  }, [dailyTargets, kpiWeights]);

  const handleSaveKPIConfigs = (e: React.FormEvent) => {
    e.preventDefault();
    updateDailyTargets(localTargets);
    updateKpiWeights(localWeights);
    setKpiUpdateSuccess(true);
    setTimeout(() => setKpiUpdateSuccess(false), 4000);
  };

  const handleSaveActivity = (e: React.FormEvent) => {
    e.preventDefault();
    addActivity({
      salesId: selectedSales,
      tanggal: selectedDate,
      ...formData,
    });
    setSaveStatus("Laporan aktivitas harian berhasil disimpan!");
    setTimeout(() => setSaveStatus(null), 3000);
  };

  // Find targeted sales details
  const currentSelectedMember = teamMembers.find(t => t.id === selectedSales);

  // Compute stats of total logged activities
  const loggedForSelected = activities.filter(a => a.salesId === selectedSales);
  
  // Sums for totals tab
  const totalWaBlast = loggedForSelected.reduce((sum, current) => sum + current.waBlast, 0);
  const totalIgHunter = loggedForSelected.reduce((sum, current) => sum + current.hunterIg, 0);
  const totalTiktokHunter = loggedForSelected.reduce((sum, current) => sum + current.hunterTiktok, 0);
  const totalFuLama = loggedForSelected.reduce((sum, current) => sum + current.fuDatabaseLama, 0);
  const totalAffiliate = loggedForSelected.reduce((sum, current) => sum + current.affiliateAgen, 0);
  const totalLokasiCanvas = loggedForSelected.reduce((sum, current) => sum + (current.lokasiCanvas || 0), 0);
  const totalLeadsCanvas = loggedForSelected.reduce((sum, current) => sum + (current.leadsCanvas || 0), 0);

  // CALCULATION 2: Daily KPI Target completion percentage (Progress Bar stats)
  const todayProgressMetrics = useMemo(() => {
    const checkedKeys: Array<keyof typeof formData> = ["waBlast", "hunterIg", "hunterTiktok", "fuDatabaseLama", "postingSosmed"];
    let obtainedPoints = 0;
    let maxPoints = checkedKeys.length * 100;

    checkedKeys.forEach((key) => {
      const current = formData[key];
      const target = dailyTargets[key];
      const percent = target > 0 ? (current / target) * 100 : 100;
      obtainedPoints += Math.min(100, percent);
    });

    const completionPercent = maxPoints > 0 ? Math.round((obtainedPoints / maxPoints) * 100) : 0;
    
    // Motivational messages based on achievement
    let message = "Ayo mulai isi aktivitas hari ini! 📝";
    let colorClass = "from-red-500 to-orange-500";
    if (completionPercent > 0 && completionPercent < 40) {
      message = "Permulaan yang bagus! Tambah lagi follow-up Anda hari ini. 💪";
      colorClass = "from-orange-500 to-yellow-500";
    } else if (completionPercent >= 40 && completionPercent < 75) {
      message = "Mantap! Anda sudah melewati setengah jalan target hari ini. ✨";
      colorClass = "from-yellow-500 to-blue-500";
    } else if (completionPercent >= 75 && completionPercent < 100) {
      message = "Sangat dekat dengan target harian luar biasa! Senggol dikit lagi! 🔥";
      colorClass = "from-blue-500 to-emerald-500";
    } else if (completionPercent >= 100) {
      message = "Laporan Sempurna! KPI Hari Ini Sukses Terpenuhi! Juara! 🏆🎉";
      colorClass = "from-emerald-500 to-teal-500";
    }

    return { percent: completionPercent, message, colorClass };
  }, [formData]);

  // CALCULATION 3: TOP 3 Sales Leaderboard (monthly closing competition team)
  const topSalesLeaderboard = useMemo(() => {
    return teamMembers
      .filter((m) => !m.isDeleted && (m.role === "Sales" || m.role === "Marketing" || m.role === "Manager"))
      .map((member) => {
        const salesLeads = leads.filter((l) => l.assignedSalesId === member.id);
        const closings = salesLeads.filter((l) => l.status === "Closing").length;
        const bookings = salesLeads.filter((l) => l.status === "Booking").length;
        const estimatedRevenue = (closings * 700000000) + (bookings * 15000000);
        return {
          id: member.id,
          name: member.name,
          avatar: member.avatar,
          role: member.role,
          closings,
          bookings,
          estimatedRevenue,
        };
      })
      .sort((a, b) => b.closings - a.closings || b.bookings - a.bookings)
      .slice(0, 3);
  }, [teamMembers, leads]);

  // CALCULATION 4: Filter follow up logs specifically to monitor rajin vs malas activity harian
  const followUpActivityLogs = useMemo(() => {
    return userActivityLogs
      .filter((log) => log.action === "Follow Up Prospek" || log.action === "Follow Up" || log.details.includes("follow up") || log.details.includes("Follow-up"))
      .map((log) => {
        // Calculate dynamic relative or clean display time
        const formattedDate = new Date(log.timestamp).toLocaleString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          day: "2-digit",
          month: "short"
        });
        return {
          ...log,
          displayTime: formattedDate
        };
      });
  }, [userActivityLogs]);

  // Grouping follow up logs by user to score activity "rajinness"
  const salesActivityRatings = useMemo(() => {
    const ratingMap: Record<string, { count: number, lastActive: string }> = {};
    
    // Default initial for all sales
    teamMembers.forEach(m => {
      if (m.role === "Sales" && !m.isDeleted) {
        ratingMap[m.name] = { count: 0, lastActive: "Belum follow-up hari ini" };
      }
    });

    followUpActivityLogs.forEach(l => {
      if (!ratingMap[l.userName]) {
        ratingMap[l.userName] = { count: 0, lastActive: "" };
      }
      ratingMap[l.userName].count += 1;
      if (ratingMap[l.userName].lastActive === "Belum follow-up hari ini" || !ratingMap[l.userName].lastActive) {
        ratingMap[l.userName].lastActive = l.displayTime;
      }
    });

    return Object.entries(ratingMap).map(([name, stat]) => ({
      name,
      count: stat.count,
      lastActive: stat.lastActive,
      rating: stat.count >= 8 ? "LUAR BIASA RAJIN ✨🔥" : stat.count >= 4 ? "SANGAT AKTIF 👍" : stat.count >= 1 ? "STANDAR AKTIF 👤" : "PASIF/BELUM AKTIF HARI INI ⏳"
    })).sort((a, b) => b.count - a.count);
  }, [followUpActivityLogs, teamMembers]);

  // Dynamic current month formatting for header badge
  const currentMonthYearFormatted = useMemo(() => {
    return new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  }, []);

  return (
    <div className="space-y-6">
      
      {/* Page Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500/10 rounded-full blur-2xl pointer-events-none" />
        <div>
          <span className="text-[10px] bg-blue-500 text-white font-bold tracking-widest uppercase py-0.5 px-2 rounded-full font-mono">
            Sistem Pemantauan Produktivitas
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-100 font-sans tracking-tight mt-1">
            Monitoring & Aktivitas Sales Agent
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Pemantauan langsung laju kerja harian sales, leaderboard, serta log follow-up otomatis real-time.
          </p>
        </div>
        <div className="flex items-center gap-2 bg-slate-800/80 backdrop-blur-sm p-2 rounded-xl border border-slate-700/50 self-start sm:self-auto">
          <Calendar className="w-4 h-4 text-orange-400" />
          <span className="text-xs font-mono font-bold text-slate-200 capitalize">{currentMonthYearFormatted}</span>
        </div>
      </div>

      {saveStatus && (
        <div className="p-3 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 rounded-xl border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in shadow-sm">
          <CheckCircle className="w-4 h-4 text-emerald-500" />
          {saveStatus}
        </div>
      )}

      {/* TOP PODIUM LEADERBOARD & PROGRESS BAR GRIDS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* PROGRESS BAR BAR: BILAH KEMAJUAN TARGET KPI JALUR SALES */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full blur-2xl pointer-events-none" />
          
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 rounded-lg">
                <Target className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider font-mono">Progress KPI Hari Ini</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Level ketercapaian target sales terpilih harian</p>
              </div>
            </div>

            {/* Selected Sales Info */}
            <div className="pt-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img 
                  src={currentSelectedMember?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80"}
                  alt={currentSelectedMember?.name}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-800"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block leading-tight">{currentSelectedMember?.name}</span>
                  <span className="text-[9px] text-slate-400 font-mono block">Sales Agent</span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-2xl font-black text-slate-800 dark:text-slate-100 font-mono tracking-tight">{todayProgressMetrics.percent}%</span>
                <span className="text-[9px] text-slate-400 block font-medium">Selesai</span>
              </div>
            </div>

            {/* Main Progress Bar showing close to KPI target */}
            <div className="pt-3">
              <div className="w-full bg-slate-100 dark:bg-slate-850 h-5 rounded-full overflow-hidden p-0.5 border border-slate-200 dark:border-slate-800/80">
                <div 
                  className={`h-full rounded-full bg-gradient-to-r ${todayProgressMetrics.colorClass} transition-all duration-500 flex items-center justify-end pr-2`}
                  style={{ width: `${Math.max(8, Math.min(100, todayProgressMetrics.percent))}%` }}
                >
                  {todayProgressMetrics.percent >= 25 && (
                    <span className="text-[9px] text-white font-mono font-black drop-shadow tracking-tight">
                      {todayProgressMetrics.percent}%
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-3 rounded-xl border border-slate-150 dark:border-slate-800/50">
            <span className="text-[9px] text-slate-400 block font-black uppercase tracking-wider font-mono">Feedback Evaluator Sistem:</span>
            <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mt-1 leading-snug">
              {todayProgressMetrics.message}
            </p>
          </div>
        </div>

        {/* FEATURE: LEADERBOARD podiun 3 sales teratas bulan ini */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 col-span-1 lg:col-span-2 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 left-0 w-32 h-32 bg-yellow-500/5 rounded-full blur-3xl pointer-events-none" />
          
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-yellow-500" />
                <div>
                  <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider font-mono">Leaderboard Sales Prospek</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">Persaingan sehat 3 sales teratas berdasarkan unit closing bulan ini</p>
                </div>
              </div>
              <span className="text-[9px] bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 font-black px-2.5 py-0.5 rounded-full font-mono uppercase tracking-wider">
                Bulan Ini
              </span>
            </div>

            {/* Podium Visual Components */}
            <div className="grid grid-cols-3 gap-3 items-end pt-2 pb-1">
              
              {/* Podium #2 (Silver) */}
              {topSalesLeaderboard[1] ? (
                <div className="flex flex-col items-center bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-xl border border-slate-150 dark:border-slate-800 text-center transition-all hover:scale-[1.01] order-1">
                  <div className="relative">
                    <img 
                      src={topSalesLeaderboard[1].avatar} 
                      alt={topSalesLeaderboard[1].name} 
                      className="w-10 h-10 rounded-full object-cover border-2 border-slate-300"
                      referrerPolicy="no-referrer"
                    />
                    <span className="absolute -top-1.5 -right-1.5 bg-slate-400 text-white rounded-full w-5 h-5 flex items-center justify-center font-bold text-xs shadow">2</span>
                  </div>
                  <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 mt-2 block truncate w-full">{topSalesLeaderboard[1].name}</span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold block mt-0.5">{topSalesLeaderboard[1].closings} Akad Closing</span>
                  <span className="text-[8px] text-slate-400 font-mono block">Rp{(topSalesLeaderboard[1].closings * 700000000 / 1000000).toFixed(0)}M Omzet</span>
                </div>
              ) : (
                <div className="bg-slate-50/20 rounded-xl h-24 border border-dashed border-slate-200 order-2 flex items-center justify-center text-[10px] text-slate-400">Belum ada</div>
              )}

              {/* Podium #1 (Gold Star) */}
              {topSalesLeaderboard[0] ? (
                <div className="flex flex-col items-center bg-yellow-50/40 dark:bg-yellow-950/15 p-3.5 rounded-2xl border border-yellow-200 dark:border-yellow-900/50 shadow-md text-center transform scale-105 transition-all hover:scale-110 order-2 relative overflow-hidden">
                  <div className="absolute top-0 left-0 bg-yellow-400 text-slate-900 text-[8px] font-black uppercase px-2 py-0.5 rounded-br-lg tracking-wider font-mono">
                    CHAMPION
                  </div>
                  <div className="relative mt-1">
                    <img 
                      src={topSalesLeaderboard[0].avatar} 
                      alt={topSalesLeaderboard[0].name} 
                      className="w-12 h-12 rounded-full object-cover border-2 border-yellow-400 ring-4 ring-yellow-400/20"
                      referrerPolicy="no-referrer"
                    />
                    <span className="absolute -top-1.5 -right-1.5 bg-yellow-400 text-slate-900 rounded-full w-5 h-5 flex items-center justify-center font-black text-xs shadow">1</span>
                  </div>
                  <span className="text-xs font-black text-slate-900 dark:text-yellow-400 mt-2 block truncate w-full">{topSalesLeaderboard[0].name}</span>
                  <span className="text-[11px] text-emerald-600 dark:text-green-400 font-mono font-black block mt-0.5">{topSalesLeaderboard[0].closings} Akad Closing</span>
                  <span className="text-[9px] text-yellow-800 dark:text-yellow-500 font-mono font-bold block">Rp{(topSalesLeaderboard[0].closings * 700000000 / 1000000).toFixed(0)}M Omzet</span>
                </div>
              ) : (
                <div className="bg-slate-50/20 rounded-xl h-28 border border-dashed border-slate-200 order-1 flex items-center justify-center text-[10px] text-slate-400">Belum ada</div>
              )}

              {/* Podium #3 (Bronze) */}
              {topSalesLeaderboard[2] ? (
                <div className="flex flex-col items-center bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-xl border border-slate-150 dark:border-slate-800 text-center transition-all hover:scale-[1.01] order-3">
                  <div className="relative">
                    <img 
                      src={topSalesLeaderboard[2].avatar} 
                      alt={topSalesLeaderboard[2].name} 
                      className="w-10 h-10 rounded-full object-cover border-2 border-amber-600"
                      referrerPolicy="no-referrer"
                    />
                    <span className="absolute -top-1.5 -right-1.5 bg-amber-700 text-white rounded-full w-5 h-5 flex items-center justify-center font-bold text-xs shadow">3</span>
                  </div>
                  <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 mt-2 block truncate w-full">{topSalesLeaderboard[2].name}</span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold block mt-0.5">{topSalesLeaderboard[2].closings} Akad Closing</span>
                  <span className="text-[8px] text-slate-400 font-mono block">Rp{(topSalesLeaderboard[2].closings * 700000000 / 1000000).toFixed(0)}M Omzet</span>
                </div>
              ) : (
                <div className="bg-slate-50/20 rounded-xl h-24 border border-dashed border-slate-200 order-3 flex items-center justify-center text-[10px] text-slate-400">Belum ada</div>
              )}

            </div>
          </div>
        </div>

      </div>

      {/* Grid: Form Input vs Targets Benchmarks */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* Left Column: Form Record Input (RECONFIGURED TO SIMPLE CHECKBOX/PRES-SELECT SYSTEM) */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 xl:col-span-2 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="w-5 h-5 text-orange-500" />
              <div>
                <h3 className="text-sm font-black text-slate-800 dark:text-slate-200">Formulir Log Instan Tim Sales</h3>
                <p className="text-[11px] text-slate-400">Sistem pilihan cepat & checklist agar melapor tetap ringan dan instan</p>
              </div>
            </div>
            
            {/* Quick selectors */}
            <div className="flex items-center gap-2">
              {currentUser?.role !== "Sales" && (
                <select
                  value={selectedSales}
                  onChange={(e) => setSelectedSales(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-300 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  {teamMembers.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.role})</option>
                  ))}
                </select>
              )}
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <form onSubmit={handleSaveActivity} className="space-y-4">
            
            {/* INTERACTIVE CONTROLS & LIVE KPI TRACKER (FEATURES 1, 3, & 4) */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 font-mono">Progress Ketercapaian Form Hari Ini:</span>
                    <span className={`text-xs font-black font-mono px-1.5 py-0.2 rounded ${
                      todayProgressMetrics.percent >= 100 
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" 
                        : "bg-orange-500/15 text-orange-600 dark:text-orange-400"
                    }`}>{todayProgressMetrics.percent}%</span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden p-0.5 border border-slate-200/40 dark:border-slate-850">
                    <div 
                      className={`h-full rounded-full bg-gradient-to-r ${todayProgressMetrics.colorClass} transition-all duration-500`} 
                      style={{ width: `${Math.min(100, todayProgressMetrics.percent)}%` }}
                    />
                  </div>
                </div>
                
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleFillAllTargets}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px] px-3 py-1.5 rounded-lg shadow-sm cursor-pointer transition-all active:scale-95 flex items-center gap-1 uppercase tracking-wider"
                    title="Isi otomatis semua metrik sesuai dengan target harian"
                  >
                    <Zap className="w-3 h-3 text-yellow-300 fill-yellow-300" /> Lunas Target
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyYesterdayActivity}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-[10px] px-3 py-1.5 rounded-lg shadow-sm cursor-pointer transition-all active:scale-95 flex items-center gap-1 uppercase tracking-wider"
                    title="Salin semua nilai aktivitas terakhir yang pernah dilaporkan"
                  >
                    <History className="w-3 h-3" /> Salin Kemarin
                  </button>
                  <button
                    type="button"
                    onClick={handleResetAllFields}
                    className="bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[10px] px-2.5 py-1.5 rounded-lg cursor-pointer transition-all active:scale-95"
                    title="Kosongkan kembali semua isian formulir"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {/* Live motivational feedback */}
              <div className="text-[10px] text-slate-500 dark:text-slate-400 italic bg-white/45 dark:bg-slate-900/35 p-2 rounded-lg border border-slate-200/50 dark:border-slate-800/40">
                💡 <strong>Evaluasi:</strong> {todayProgressMetrics.message}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Core 1: WhatsApp Blast */}
              <div className="p-3.5 rounded-xl border border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 hover:border-slate-300 dark:hover:border-slate-700 transition-all">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-blue-500" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">WhatsApp Blast</span>
                  </div>
                  <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-1.5 py-0.2 rounded font-mono font-bold">Target: {dailyTargets.waBlast}</span>
                </div>
                
                {/* Simplified choice checklist & dropdown selector */}
                <div className="flex items-center gap-2 mt-2">
                  <select
                    value=""
                    onChange={(e) => applyPresetPercentage("waBlast", parseInt(e.target.value))}
                    className="flex-1 px-2 py-1.5 text-[11px] rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 text-slate-700 dark:text-slate-300 focus:outline-none"
                  >
                    <option value="" disabled>Pilih Level Pencapaian...</option>
                    <option value="0">0% (Belum Kirim)</option>
                    <option value="25">25% (25 Pesan)</option>
                    <option value="50">50% (50 Pesan)</option>
                    <option value="100">100% (Capai Target! 🎉)</option>
                    <option value="150">150% (Super 150 Pesan)</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => toggleMetricCheckbox("waBlast")}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                      formData.waBlast >= dailyTargets.waBlast
                        ? "bg-emerald-500 text-white"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {formData.waBlast >= dailyTargets.waBlast ? "✓ Lunas" : "Set Target"}
                  </button>
                </div>

                {/* Hand adjustment clicker */}
                <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-200/50 dark:border-slate-800/30">
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("waBlast", formData.waBlast - 10)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">-10</button>
                    <button type="button" onClick={() => handleValueChange("waBlast", formData.waBlast - 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">-1</button>
                  </div>
                  <span className="text-sm font-black font-mono text-slate-800 dark:text-slate-100">{formData.waBlast} <span className="text-[10px] font-normal text-slate-400">Pesan</span></span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("waBlast", formData.waBlast + 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">+1</button>
                    <button type="button" onClick={() => handleValueChange("waBlast", formData.waBlast + 10)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">+10</button>
                  </div>
                </div>

                {/* FEATURE 2: Quick Add Presets Row */}
                <div className="flex items-center gap-1.5 mt-2 justify-center border-t border-slate-100 dark:border-slate-850/40 pt-2">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider font-mono mr-1">Tap Cepat:</span>
                  <button type="button" onClick={() => handleValueChange("waBlast", formData.waBlast + 10)} className="px-2 py-0.5 rounded text-[9px] font-black bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-all cursor-pointer">+10</button>
                  <button type="button" onClick={() => handleValueChange("waBlast", formData.waBlast + 25)} className="px-2 py-0.5 rounded text-[9px] font-black bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-all cursor-pointer">+25</button>
                  <button type="button" onClick={() => handleValueChange("waBlast", formData.waBlast + 50)} className="px-2 py-0.5 rounded text-[9px] font-black bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-all cursor-pointer">+50</button>
                  <button type="button" onClick={() => applyPresetPercentage("waBlast", 100)} className="px-2 py-0.5 rounded text-[9px] font-black bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 transition-all cursor-pointer">Lunas</button>
                </div>
              </div>

              {/* Core 2: SPECIAL CATEGORY - Hunter Instagram */}
              <div className="p-3.5 rounded-xl border border-pink-500/20 bg-gradient-to-br from-pink-500/5 via-transparent to-transparent hover:border-pink-500/40 transition-all relative overflow-hidden">
                <div className="absolute top-1 right-1">
                  <span className="text-[8px] bg-gradient-to-r from-purple-500 to-pink-500 text-white font-bold px-1.5 py-0.2 rounded font-mono uppercase tracking-wider">IG Hunter</span>
                </div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <Instagram className="w-3.5 h-3.5 text-pink-500" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Hunter Instagram (DM/Tanya)</span>
                  </div>
                  <span className="text-[10px] bg-pink-100 dark:bg-pink-950/40 text-pink-700 dark:text-pink-400 px-1.5 py-0.2 rounded font-mono font-bold">Target: {dailyTargets.hunterIg}</span>
                </div>

                {/* Dropdown level systems */}
                <div className="flex items-center gap-2 mt-2">
                  <select
                    value=""
                    onChange={(e) => applyPresetPercentage("hunterIg", parseInt(e.target.value))}
                    className="flex-1 px-2 py-1.5 text-[11px] rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 text-slate-700 dark:text-slate-300 focus:outline-none"
                  >
                    <option value="" disabled>Pilih Level Pencapaian...</option>
                    <option value="0">0% (Belum Prospek)</option>
                    <option value="33">33% (5 Prospek)</option>
                    <option value="66">66% (10 Prospek)</option>
                    <option value="100">100% (Capai Target! 🎉)</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => toggleMetricCheckbox("hunterIg")}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                      formData.hunterIg >= dailyTargets.hunterIg
                        ? "bg-pink-500 text-white"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {formData.hunterIg >= dailyTargets.hunterIg ? "✓ Lunas" : "Set Target"}
                  </button>
                </div>

                {/* Circular click adjuster */}
                <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-250 dark:border-slate-800/30">
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("hunterIg", formData.hunterIg - 5)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">-5</button>
                    <button type="button" onClick={() => handleValueChange("hunterIg", formData.hunterIg - 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">-1</button>
                  </div>
                  <span className="text-sm font-black font-mono text-slate-800 dark:text-slate-100">{formData.hunterIg} <span className="text-[10px] font-normal text-slate-400">Kontat</span></span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("hunterIg", formData.hunterIg + 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">+1</button>
                    <button type="button" onClick={() => handleValueChange("hunterIg", formData.hunterIg + 5)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">+5</button>
                  </div>
                </div>

                {/* FEATURE 2: Quick Add Presets Row */}
                <div className="flex items-center gap-1.5 mt-2 justify-center border-t border-slate-100 dark:border-slate-850/40 pt-2">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider font-mono mr-1">Tap Cepat:</span>
                  <button type="button" onClick={() => handleValueChange("hunterIg", formData.hunterIg + 1)} className="px-2 py-0.5 rounded text-[9px] font-black bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-450 border border-pink-500/10 hover:bg-pink-100 dark:hover:bg-pink-900/35 transition-all cursor-pointer">+1</button>
                  <button type="button" onClick={() => handleValueChange("hunterIg", formData.hunterIg + 3)} className="px-2 py-0.5 rounded text-[9px] font-black bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-450 border border-pink-500/10 hover:bg-pink-100 dark:hover:bg-pink-900/35 transition-all cursor-pointer">+3</button>
                  <button type="button" onClick={() => handleValueChange("hunterIg", formData.hunterIg + 5)} className="px-2 py-0.5 rounded text-[9px] font-black bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-450 border border-pink-500/10 hover:bg-pink-100 dark:hover:bg-pink-900/35 transition-all cursor-pointer">+5</button>
                  <button type="button" onClick={() => applyPresetPercentage("hunterIg", 100)} className="px-2 py-0.5 rounded text-[9px] font-black bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 transition-all cursor-pointer">Lunas</button>
                </div>
              </div>

              {/* Core 3: SPECIAL CATEGORY - Hunter TikTok */}
              <div className="p-3.5 rounded-xl border border-indigo-500/20 bg-gradient-to-br from-cyan-500/5 via-transparent to-transparent hover:border-cyan-500/40 transition-all relative overflow-hidden">
                <div className="absolute top-1 right-1">
                  <span className="text-[8px] bg-slate-950 text-cyan-400 font-bold px-1.5 py-0.2 rounded font-mono uppercase tracking-wider shadow border border-cyan-500/20">TikTok Hunter</span>
                </div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-cyan-500" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Hunter TikTok (Komentar/Inbox)</span>
                  </div>
                  <span className="text-[10px] bg-cyan-100 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-400 px-1.5 py-0.2 rounded font-mono font-bold">Target: {dailyTargets.hunterTiktok}</span>
                </div>

                {/* Dropdown levels */}
                <div className="flex items-center gap-2 mt-2">
                  <select
                    value=""
                    onChange={(e) => applyPresetPercentage("hunterTiktok", parseInt(e.target.value))}
                    className="flex-1 px-2 py-1.5 text-[11px] rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 text-slate-700 dark:text-slate-300 focus:outline-none"
                  >
                    <option value="" disabled>Pilih Level Pencapaian...</option>
                    <option value="0">0% (Belum Sourcing)</option>
                    <option value="30">30% (3 Leads)</option>
                    <option value="50">50% (5 Leads)</option>
                    <option value="100">100% (Capai Target! 🎉)</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => toggleMetricCheckbox("hunterTiktok")}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                      formData.hunterTiktok >= dailyTargets.hunterTiktok
                        ? "bg-cyan-500 text-white"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {formData.hunterTiktok >= dailyTargets.hunterTiktok ? "✓ Lunas" : "Set Target"}
                  </button>
                </div>

                {/* Tap adjustments */}
                <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-250 dark:border-slate-800/30">
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("hunterTiktok", formData.hunterTiktok - 5)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">-5</button>
                    <button type="button" onClick={() => handleValueChange("hunterTiktok", formData.hunterTiktok - 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">-1</button>
                  </div>
                  <span className="text-sm font-black font-mono text-slate-800 dark:text-slate-100">{formData.hunterTiktok} <span className="text-[10px] font-normal text-slate-400">Prospek</span></span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("hunterTiktok", formData.hunterTiktok + 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">+1</button>
                    <button type="button" onClick={() => handleValueChange("hunterTiktok", formData.hunterTiktok + 5)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">+5</button>
                  </div>
                </div>

                {/* FEATURE 2: Quick Add Presets Row */}
                <div className="flex items-center gap-1.5 mt-2 justify-center border-t border-slate-100 dark:border-slate-850/40 pt-2">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider font-mono mr-1">Tap Cepat:</span>
                  <button type="button" onClick={() => handleValueChange("hunterTiktok", formData.hunterTiktok + 1)} className="px-2 py-0.5 rounded text-[9px] font-black bg-cyan-50 dark:bg-cyan-950/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/10 hover:bg-cyan-100 dark:hover:bg-cyan-900/30 transition-all cursor-pointer">+1</button>
                  <button type="button" onClick={() => handleValueChange("hunterTiktok", formData.hunterTiktok + 2)} className="px-2 py-0.5 rounded text-[9px] font-black bg-cyan-50 dark:bg-cyan-950/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/10 hover:bg-cyan-100 dark:hover:bg-cyan-900/30 transition-all cursor-pointer">+2</button>
                  <button type="button" onClick={() => handleValueChange("hunterTiktok", formData.hunterTiktok + 5)} className="px-2 py-0.5 rounded text-[9px] font-black bg-cyan-50 dark:bg-cyan-950/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/10 hover:bg-cyan-100 dark:hover:bg-cyan-900/30 transition-all cursor-pointer">+5</button>
                  <button type="button" onClick={() => applyPresetPercentage("hunterTiktok", 100)} className="px-2 py-0.5 rounded text-[9px] font-black bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 transition-all cursor-pointer">Lunas</button>
                </div>
              </div>

              {/* Core 4: Follow Up Database Lama */}
              <div className="p-3.5 rounded-xl border border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 hover:border-slate-300 dark:hover:border-slate-700 transition-all">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-orange-500" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">FU Database Lama</span>
                  </div>
                  <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-1.5 py-0.2 rounded font-mono font-bold">Target: {dailyTargets.fuDatabaseLama}</span>
                </div>

                {/* Dropdown levels options */}
                <div className="flex items-center gap-2 mt-2">
                  <select
                    value=""
                    onChange={(e) => applyPresetPercentage("fuDatabaseLama", parseInt(e.target.value))}
                    className="flex-1 px-2 py-1.5 text-[11px] rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 text-slate-700 dark:text-slate-300 focus:outline-none"
                  >
                    <option value="" disabled>Pilih Level Pencapaian...</option>
                    <option value="0">0% (Belum Selesai)</option>
                    <option value="25">25% (5 Leads)</option>
                    <option value="50">50% (10 Leads)</option>
                    <option value="100">100% (Capai Target! 🎉)</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => toggleMetricCheckbox("fuDatabaseLama")}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                      formData.fuDatabaseLama >= dailyTargets.fuDatabaseLama
                        ? "bg-orange-500 text-white"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {formData.fuDatabaseLama >= dailyTargets.fuDatabaseLama ? "✓ Lunas" : "Set Target"}
                  </button>
                </div>

                {/* Tweaker adjusters */}
                <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-250 dark:border-slate-800/30">
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("fuDatabaseLama", formData.fuDatabaseLama - 5)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">-5</button>
                    <button type="button" onClick={() => handleValueChange("fuDatabaseLama", formData.fuDatabaseLama - 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">-1</button>
                  </div>
                  <span className="text-sm font-black font-mono text-slate-800 dark:text-slate-100">{formData.fuDatabaseLama} <span className="text-[10px] font-normal text-slate-400">Kontat</span></span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("fuDatabaseLama", formData.fuDatabaseLama + 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">+1</button>
                    <button type="button" onClick={() => handleValueChange("fuDatabaseLama", formData.fuDatabaseLama + 5)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">+5</button>
                  </div>
                </div>

                {/* FEATURE 2: Quick Add Presets Row */}
                <div className="flex items-center gap-1.5 mt-2 justify-center border-t border-slate-100 dark:border-slate-850/40 pt-2">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider font-mono mr-1">Tap Cepat:</span>
                  <button type="button" onClick={() => handleValueChange("fuDatabaseLama", formData.fuDatabaseLama + 1)} className="px-2 py-0.5 rounded text-[9px] font-black bg-orange-50 dark:bg-orange-950/25 text-orange-600 dark:text-orange-400 border border-orange-500/10 hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-all cursor-pointer">+1</button>
                  <button type="button" onClick={() => handleValueChange("fuDatabaseLama", formData.fuDatabaseLama + 3)} className="px-2 py-0.5 rounded text-[9px] font-black bg-orange-50 dark:bg-orange-950/25 text-orange-600 dark:text-orange-400 border border-orange-500/10 hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-all cursor-pointer">+3</button>
                  <button type="button" onClick={() => handleValueChange("fuDatabaseLama", formData.fuDatabaseLama + 5)} className="px-2 py-0.5 rounded text-[9px] font-black bg-orange-50 dark:bg-orange-950/25 text-orange-600 dark:text-orange-400 border border-orange-500/10 hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-all cursor-pointer">+5</button>
                  <button type="button" onClick={() => applyPresetPercentage("fuDatabaseLama", 100)} className="px-2 py-0.5 rounded text-[9px] font-black bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 transition-all cursor-pointer">Lunas</button>
                </div>
              </div>

              {/* Core 5: Posting Sosmed */}
              <div className="p-3.5 rounded-xl border border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 hover:border-slate-300 dark:hover:border-slate-700 transition-all">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Posting Sosmed (Feed/VT)</span>
                  </div>
                  <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-1.5 py-0.2 rounded font-mono font-bold">Target: {dailyTargets.postingSosmed}</span>
                </div>

                <div className="flex items-center gap-2 mt-2">
                  <select
                    value=""
                    onChange={(e) => applyPresetPercentage("postingSosmed", parseInt(e.target.value))}
                    className="flex-1 px-2 py-1.5 text-[11px] rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 text-slate-700 dark:text-slate-300 focus:outline-none"
                  >
                    <option value="" disabled>Pilih Jumlah Posting...</option>
                    <option value="0">0 Post</option>
                    <option value="50">1 Post (50%)</option>
                    <option value="100">2 Posts (100% Target) 🎉</option>
                    <option value="150">3+ Posts (Super) 🔥</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => toggleMetricCheckbox("postingSosmed")}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                      formData.postingSosmed >= dailyTargets.postingSosmed
                        ? "bg-indigo-500 text-white"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {formData.postingSosmed >= dailyTargets.postingSosmed ? "✓ Selesai" : "Set Target"}
                  </button>
                </div>

                <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-250 dark:border-slate-800/30">
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("postingSosmed", formData.postingSosmed - 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">-1</button>
                  </div>
                  <span className="text-sm font-black font-mono text-slate-800 dark:text-slate-100">{formData.postingSosmed} <span className="text-[10px] font-normal text-slate-400">Post</span></span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("postingSosmed", formData.postingSosmed + 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">+1</button>
                  </div>
                </div>
              </div>

              {/* Core 6: Live TikTok & Others */}
              <div className="p-3.5 rounded-xl border border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 hover:border-slate-300 dark:hover:border-slate-700 transition-all">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-yellow-500" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Live Streaming TikTok</span>
                  </div>
                  <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-1.5 py-0.2 rounded font-mono font-bold">Target: {dailyTargets.liveTiktok}</span>
                </div>

                <div className="flex items-center gap-2 mt-2">
                  <select
                    value=""
                    onChange={(e) => applyPresetPercentage("liveTiktok", parseInt(e.target.value))}
                    className="flex-1 px-2 py-1.5 text-[11px] rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 text-slate-700 dark:text-slate-300 focus:outline-none"
                  >
                    <option value="" disabled>Pilih Sesi Live...</option>
                    <option value="0">0 Sesi (Belum Live)</option>
                    <option value="100">1 Sesi (100% Target) 🎥</option>
                    <option value="200">2 Sesi (200% Super) 🙌</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => toggleMetricCheckbox("liveTiktok")}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                      formData.liveTiktok >= dailyTargets.liveTiktok
                        ? "bg-yellow-500 text-slate-950"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {formData.liveTiktok >= dailyTargets.liveTiktok ? "✓ Live Selesai" : "Set Target"}
                  </button>
                </div>

                <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-250 dark:border-slate-800/30">
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("liveTiktok", formData.liveTiktok - 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">-1</button>
                  </div>
                  <span className="text-sm font-black font-mono text-slate-800 dark:text-slate-100">{formData.liveTiktok} <span className="text-[10px] font-normal text-slate-400">Sesi</span></span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleValueChange("liveTiktok", formData.liveTiktok + 1)} className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-mono font-bold hover:bg-slate-300 active:scale-95 flex items-center justify-center">+1</button>
                  </div>
                </div>
              </div>

            </div>

            {/* Additional parameters (Listing, Affiliate, Referral, Konten) hidden in an accordion/collapsible for ultimate simplicity */}
            <details className="group border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <summary className="list-none flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-900/60 cursor-pointer text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100/60 selection:bg-transparent">
                <span>➕ Tampilkan Metrik Tambahan (Listing Iklan, Konten Harian, Mitra Affiliate, dll)</span>
                <ChevronDown className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180" />
              </summary>
              
              <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* listingAktif */}
                <div className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/20">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Listing Iklan Aktif (Olx/Rumah123)</span>
                    <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.2 rounded font-mono">Tgt: {dailyTargets.listingAktif}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <select
                      value={formData.listingAktif}
                      onChange={(e) => handleValueChange("listingAktif", parseInt(e.target.value))}
                      className="flex-1 px-2 py-1 text-xs rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    >
                      <option value="0">0 Terbit</option>
                      <option value="3">3 Listing</option>
                      <option value="5">5 Listing</option>
                      <option value="10">10 Listing (Lunas KPI) 🎉</option>
                    </select>
                  </div>
                </div>

                {/* kontenHarian */}
                <div className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/20">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Video Konten Harian Dibuat</span>
                    <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.2 rounded font-mono">Tgt: {dailyTargets.kontenHarian}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => handleValueChange("kontenHarian", formData.kontenHarian - 1)} className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded font-bold">-</button>
                    <span className="flex-1 text-center font-mono font-bold text-xs">{formData.kontenHarian} Konten</span>
                    <button type="button" onClick={() => handleValueChange("kontenHarian", formData.kontenHarian + 1)} className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded font-bold">+</button>
                  </div>
                </div>

                {/* affiliateAgen */}
                <div className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/20">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Affiliate / Broker Di-prospek</span>
                    <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.2 rounded font-mono">Tgt: {dailyTargets.affiliateAgen}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => handleValueChange("affiliateAgen", formData.affiliateAgen - 1)} className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded font-bold">-</button>
                    <span className="flex-1 text-center font-mono font-bold text-xs">{formData.affiliateAgen} Broker</span>
                    <button type="button" onClick={() => handleValueChange("affiliateAgen", formData.affiliateAgen + 1)} className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded font-bold">+</button>
                  </div>
                </div>

                {/* referral */}
                <div className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/20">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Referral Database Terdaftar</span>
                    <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.2 rounded font-mono">Tgt: {dailyTargets.referral}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => handleValueChange("referral", formData.referral - 1)} className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded font-bold">-</button>
                    <span className="flex-1 text-center font-mono font-bold text-xs">{formData.referral} Client</span>
                    <button type="button" onClick={() => handleValueChange("referral", formData.referral + 1)} className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded font-bold">+</button>
                  </div>
                </div>

                {/* lokasiCanvas (Indikator Utama Canvasing) */}
                <div className="p-3.5 rounded-xl border border-amber-100 dark:border-amber-900 bg-amber-50/10 dark:bg-amber-950/5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-amber-800 dark:text-amber-400">Lokasi/Tempat Strategis Dicanvas</span>
                    <span className="text-[10px] bg-amber-100 dark:bg-amber-950/40 text-amber-700 px-1.5 py-0.2 rounded font-mono font-bold">Tgt: {dailyTargets.lokasiCanvas || 2}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => handleValueChange("lokasiCanvas", (formData.lokasiCanvas || 0) - 1)} className="px-2.5 py-1 bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 rounded font-bold hover:bg-amber-200 dark:hover:bg-amber-900/30">-</button>
                    <span className="flex-1 text-center font-mono font-black text-xs text-amber-900 dark:text-amber-300">{(formData.lokasiCanvas || 0)} Lokasi</span>
                    <button type="button" onClick={() => handleValueChange("lokasiCanvas", (formData.lokasiCanvas || 0) + 1)} className="px-2.5 py-1 bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 rounded font-bold hover:bg-amber-200 dark:hover:bg-amber-900/30">+</button>
                  </div>
                </div>

                {/* leadsCanvas (Indikator Keberhasilan Canvasing) */}
                <div className="p-3.5 rounded-xl border border-emerald-100 dark:border-emerald-900 bg-emerald-50/10 dark:bg-emerald-950/5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-emerald-800 dark:text-emerald-400">Kontak Prospek/Leads Didapatkan</span>
                    <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 px-1.5 py-0.2 rounded font-mono font-bold">Tgt: {dailyTargets.leadsCanvas || 5}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => handleValueChange("leadsCanvas", (formData.leadsCanvas || 0) - 1)} className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 rounded font-bold hover:bg-emerald-200 dark:hover:bg-emerald-900/30">-</button>
                    <span className="flex-1 text-center font-mono font-black text-xs text-emerald-900 dark:text-emerald-300">{(formData.leadsCanvas || 0)} Kontak</span>
                    <button type="button" onClick={() => handleValueChange("leadsCanvas", (formData.leadsCanvas || 0) + 1)} className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 rounded font-bold hover:bg-emerald-200 dark:hover:bg-emerald-900/30">+</button>
                  </div>
                </div>

              </div>
            </details>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="submit"
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all hover:-translate-y-0.5 shadow-md shadow-blue-500/20 flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle className="w-4 h-4" />
                Simpan Log Aktivitas Hari Ini
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Historical Statistics for Monthly KPI */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <TrendingUp className="w-5 h-5 text-orange-500" />
              <div>
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-widest font-mono">Akumulasi Bulan Ini</h4>
                <p className="text-[10px] text-slate-400">Total performa data historis tim di sistem</p>
              </div>
            </div>

            <div className="space-y-3.5">
              
              {/* Stat 1: WhatsApp Blast cumulative */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-150 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 block font-bold uppercase tracking-wider font-mono">Total WA Blast</span>
                  <span className="text-sm font-black text-slate-800 dark:text-slate-150 font-mono mt-0.5 block">{totalWaBlast} Pesan</span>
                </div>
                <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 font-bold text-xs">WA</div>
              </div>

              {/* Stat 2: Instagram Hunters cumulative */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-150 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 block font-bold uppercase tracking-wider font-mono">Total Hasil Hunter IG</span>
                  <span className="text-sm font-black text-slate-800 dark:text-slate-150 font-mono mt-0.5 block">{totalIgHunter} Prospek</span>
                </div>
                <div className="w-8 h-8 rounded-full bg-pink-500/10 flex items-center justify-center text-pink-500 font-bold text-xs">IG</div>
              </div>

              {/* Stat 3: TikTok Hunters cumulative */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-150 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 block font-bold uppercase tracking-wider font-mono">Total Hasil Hunter TikTok</span>
                  <span className="text-sm font-black text-slate-800 dark:text-slate-150 font-mono mt-0.5 block">{totalTiktokHunter} Prospek</span>
                </div>
                <div className="w-8 h-8 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-500 font-bold text-xs">TT</div>
              </div>

              {/* Stat 4: FU Database Lama cumulative */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-150 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 block font-bold uppercase tracking-wider font-mono">Follow Up Database Lama</span>
                  <span className="text-sm font-black text-slate-800 dark:text-slate-150 font-mono mt-0.5 block">{totalFuLama} Kontak di-senggol</span>
                </div>
                <div className="w-8 h-8 rounded-full bg-orange-500/10 flex items-center justify-center text-orange-500 font-bold text-xs">FU</div>
              </div>

              {/* Stat 5: Lokasi Canvas cumulative */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-150 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[9px] text-amber-500 dark:text-amber-400 block font-bold uppercase tracking-wider font-mono">Total Lokasi Canvasing</span>
                  <span className="text-sm font-black text-slate-800 dark:text-slate-150 font-mono mt-0.5 block">{totalLokasiCanvas} Lokasi Strategis</span>
                </div>
                <div className="w-8 h-8 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-500 font-bold text-xs">LOK</div>
              </div>

              {/* Stat 6: Leads Canvas cumulative */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-150 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[9px] text-emerald-500 dark:text-emerald-400 block font-bold uppercase tracking-wider font-mono">Leads Hasil Canvasing</span>
                  <span className="text-sm font-black text-slate-800 dark:text-slate-150 font-mono mt-0.5 block">{totalLeadsCanvas} Kontak Prospek</span>
                </div>
                <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-500 font-bold text-xs">LDS</div>
              </div>

            </div>
          </div>
          
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 mt-4 text-center">
            <span className="text-[9px] text-slate-400 block uppercase font-bold tracking-widest font-mono">Target Performance Benchmark</span>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Setiap sales agen diwajibkan meraih minimal skor progress 100% setiap harinya tanpa terkecuali.</p>
          </div>
        </div>

      </div>

      {/* DETAILED LIVE FOLLOW-UP LOGS STREAM FOR MANAGERS to see rajin vs malas */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* PANEL: Catatan Waktu Otomatis (Logs) Setiap Kali Sales Melakukan Follow-Up */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 xl:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-emerald-500 animate-pulse" />
              <div>
                <h3 className="text-sm font-black text-slate-800 dark:text-slate-200">Catatan Waktu Follow-Up Otomatis (Live Feed)</h3>
                <p className="text-[11px] text-slate-400">Log tercatat otomatis dari sistem setiap ada aktivitas follow-up yang sah</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
              </span>
              <span className="text-[9px] font-mono font-bold text-slate-600 dark:text-slate-300">REALTIME MONITOR</span>
            </div>
          </div>

          <div className="space-y-3.5 max-h-[380px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-850">
            {followUpActivityLogs.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <Clock className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p className="text-xs font-semibold">Belum terpantau aktivitas follow-up prospek hari ini.</p>
                <p className="text-[10px] text-slate-500 mt-1">Aktivitas baru akan otomatis dicatat di sini langsung saat sales menekan tombol Hubungi / Follow Up.</p>
              </div>
            ) : (
              followUpActivityLogs.map((log) => {
                const isVeryRecent = log.details.length > 5;
                return (
                  <div 
                    key={log.id} 
                    className="p-3 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-150 dark:border-slate-800 flex items-start gap-3 hover:bg-slate-100/60 dark:hover:bg-slate-850/30 transition-all font-sans"
                  >
                    <div className="w-7 h-7 bg-emerald-100 dark:bg-emerald-950/40 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-black border border-emerald-200/50">
                      FU
                    </div>
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-none">
                            {log.userName}
                          </span>
                          <span className="text-[9px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.2 rounded font-mono font-semibold">
                            Rajin Melapor
                          </span>
                        </div>
                        <span className="text-[9px] text-slate-400 font-mono flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5 shrink-0" />
                          {log.displayTime}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                        {log.details}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* SIDE BAR: Who is Active vs Passive indicator for manager scrutiny */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="pb-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              <div>
                <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider font-mono">Efisiensi & Kerajinan Sales</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Saringan evaluasi otomatis manager</p>
              </div>
            </div>

            <div className="space-y-3">
              {salesActivityRatings.map((sales, i) => {
                const isActive = sales.count > 0;
                const badgeColor = sales.count >= 8
                  ? "bg-purple-100 text-purple-700 dark:bg-purple-950/30 dark:text-purple-400"
                  : sales.count >= 4
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400"
                  : sales.count >= 1
                  ? "bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400"
                  : "bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400";
                
                return (
                  <div key={sales.name} className="p-3 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-850 flex flex-col gap-1.5 transition-all hover:scale-[1.01]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{sales.name}</span>
                      <span className={`text-[8px] sm:text-[9px] font-black font-mono px-1.5 py-0.2 rounded-full ${badgeColor}`}>
                        {sales.rating}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>Total Follow-up: <strong className="text-slate-600 dark:text-slate-350">{sales.count} Kali</strong></span>
                      <span className="text-[9px] font-mono truncate max-w-[120px]">{sales.lastActive}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 mt-4 text-[9px] text-slate-400 italic">
            * Parameter sistem: minimal 4 follow-up harian agar memperoleh rating "SANGAT AKTIF".
          </div>
        </div>

      </div>

      {/* PANEL KONFIGURASI KPI DAN BOBOT - KHUSUS ADMIN & OWNER */}
      {(currentUser?.role === "Owner" || currentUser?.role === "Admin" || currentUser?.role === "Manager") && (
        <div className="bg-slate-900 border border-slate-800 text-white p-5 rounded-2xl shadow-xl relative overflow-hidden" id="panel-konfigurasi-kpi">
          <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-br from-blue-500/10 to-orange-500/5 rounded-full blur-3xl pointer-events-none" />
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 mb-5 border-b border-sidebar-border/40 border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-orange-400" />
                <span className="text-[10px] bg-orange-500/20 text-orange-400 font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                  Admin & Owner Cockpit
                </span>
              </div>
              <h3 className="text-base font-black text-slate-100 font-sans tracking-tight mt-1.5">
                Konfigurasi Parameter KPI & Bobot Skor Aktivitas
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Tentukan target harian tim sales serta tetapkan bobot kontribusi setiap aktivitas terhadap akumulasi skor produktivitas.
              </p>
            </div>
            
            <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400 bg-slate-950/80 p-2 rounded-xl border border-slate-850">
              <span className="font-bold">STATUS TARGET:</span>
              <span className="font-bold text-emerald-400">AKTIF DINAMIS</span>
            </div>
          </div>

          {kpiUpdateSuccess && (
            <div className="mb-4 p-3 bg-emerald-500/10 text-emerald-400 text-xs font-bold rounded-xl border border-emerald-500/20 flex items-center gap-2 animate-fade-in">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              Sistem berhasil memperbarui limit target harian dan koefisien bobot instan untuk seluruh tim sales!
            </div>
          )}

          <form onSubmit={handleSaveKPIConfigs} className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Batas Target Harian */}
              <div className="space-y-4 bg-slate-950/40 p-4 rounded-xl border border-slate-850">
                <span className="text-xs font-black uppercase text-slate-300 font-mono tracking-wider block border-b border-slate-800 pb-2 mb-2">
                  🎯 Batas Target Log Harian (Pencapaian 100%)
                </span>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* WhatsApp Blast Target */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Target WhatsApp Blast (Pesan/Hari)</label>
                    <input 
                      type="number"
                      min={1}
                      max={500}
                      value={localTargets.waBlast}
                      onChange={(e) => setLocalTargets({ ...localTargets, waBlast: Math.max(1, parseInt(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* Hunter IG Target */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Target Hunter IG (Prospek/Hari)</label>
                    <input 
                      type="number"
                      min={1}
                      max={100}
                      value={localTargets.hunterIg}
                      onChange={(e) => setLocalTargets({ ...localTargets, hunterIg: Math.max(1, parseInt(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* Hunter TikTok Target */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Target Hunter TikTok (Prospek/Hari)</label>
                    <input 
                      type="number"
                      min={1}
                      max={100}
                      value={localTargets.hunterTiktok}
                      onChange={(e) => setLocalTargets({ ...localTargets, hunterTiktok: Math.max(1, parseInt(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* Follow Up Database Lama Target */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Target Fu Db Lama (Kontak/Hari)</label>
                    <input 
                      type="number"
                      min={1}
                      max={200}
                      value={localTargets.fuDatabaseLama}
                      onChange={(e) => setLocalTargets({ ...localTargets, fuDatabaseLama: Math.max(1, parseInt(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* Posting Sosmed */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Target Postingan Sosmed (Post/Hari)</label>
                    <input 
                      type="number"
                      min={1}
                      max={20}
                      value={localTargets.postingSosmed}
                      onChange={(e) => setLocalTargets({ ...localTargets, postingSosmed: Math.max(1, parseInt(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* TikTok Live Target */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Target Live TikTok (Sesi/Hari)</label>
                    <input 
                      type="number"
                      min={1}
                      max={10}
                      value={localTargets.liveTiktok}
                      onChange={(e) => setLocalTargets({ ...localTargets, liveTiktok: Math.max(1, parseInt(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* Lokasi Canvas Target */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Target Lokasi Canvas (Lokasi/Hari)</label>
                    <input 
                      type="number"
                      min={1}
                      max={50}
                      value={localTargets.lokasiCanvas}
                      onChange={(e) => setLocalTargets({ ...localTargets, lokasiCanvas: Math.max(1, parseInt(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* Leads Canvas Target */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Target Leads Didapatkan (Kontak/Hari)</label>
                    <input 
                      type="number"
                      min={1}
                      max={100}
                      value={localTargets.leadsCanvas}
                      onChange={(e) => setLocalTargets({ ...localTargets, leadsCanvas: Math.max(1, parseInt(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Bobot Perhitungan Rating Point */}
              <div className="space-y-4 bg-slate-950/40 p-4 rounded-xl border border-slate-850">
                <span className="text-xs font-black uppercase text-slate-300 font-mono tracking-wider block border-b border-slate-800 pb-2 mb-2">
                  ⚖ Koefisien Bobot Skor Kinerja
                </span>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* WA Blast Weight */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Nilai Per 1 WhatsApp Blast</label>
                    <input 
                      type="number"
                      step={0.01}
                      min={0}
                      max={10}
                      value={localWeights.waBlast}
                      onChange={(e) => setLocalWeights({ ...localWeights, waBlast: Math.max(0, parseFloat(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* Posting Sosmed Weight */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Nilai Per 1 Postingan Sosmed</label>
                    <input 
                      type="number"
                      step={0.5}
                      min={0}
                      max={50}
                      value={localWeights.postingSosmed}
                      onChange={(e) => setLocalWeights({ ...localWeights, postingSosmed: Math.max(0, parseFloat(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* Sesi Live Weight */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Nilai Per 1 Sesi Live TikTok</label>
                    <input 
                      type="number"
                      step={1}
                      min={0}
                      max={100}
                      value={localWeights.liveTiktok}
                      onChange={(e) => setLocalWeights({ ...localWeights, liveTiktok: Math.max(0, parseFloat(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* Calls Weight */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Nilai Per 1 Follow Up / Telpon</label>
                    <input 
                      type="number"
                      step={0.5}
                      min={0}
                      max={50}
                      value={localWeights.calls}
                      onChange={(e) => setLocalWeights({ ...localWeights, calls: Math.max(0, parseFloat(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>

                  {/* Old Database Weight */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] text-slate-400 font-medium block">Nilai Per 1 FU Database Lama</label>
                    <input 
                      type="number"
                      step={0.5}
                      min={0}
                      max={50}
                      value={localWeights.fuDatabaseLama}
                      onChange={(e) => setLocalWeights({ ...localWeights, fuDatabaseLama: Math.max(0, parseFloat(e.target.value) || 0) })}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-850 focus:outline-none focus:ring-1 focus:ring-blue-500 text-xs font-bold font-mono text-slate-100"
                    />
                  </div>
                </div>
              </div>

            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-850">
              <button
                type="button"
                onClick={() => {
                  setLocalTargets({
                    waBlast: 100,
                    hunterIg: 15,
                    hunterTiktok: 10,
                    fuDatabaseLama: 20,
                    kontenHarian: 1,
                    postingSosmed: 2,
                    listingAktif: 10,
                    affiliateAgen: 3,
                    referral: 1,
                    liveTiktok: 1,
                  });
                  setLocalWeights({
                    waBlast: 0.1,
                    postingSosmed: 5,
                    liveTiktok: 15,
                    calls: 2,
                    fuDatabaseLama: 1,
                  });
                }}
                className="px-4 py-2 border border-slate-800 hover:bg-slate-800 rounded-xl text-xs font-bold font-sans transition-all cursor-pointer"
              >
                Reset Default
              </button>
              <button
                type="submit"
                className="px-6 py-2 bg-orange-500 hover:bg-orange-600 dark:bg-orange-600 dark:hover:bg-orange-700 text-slate-950 font-black text-xs rounded-xl transition-all shadow-md shadow-orange-500/20 cursor-pointer"
              >
                Simpan & Distribusikan Aturan KPI
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ORIGINAL TEAM DAILY LOGS FEED - Backwards compatibility */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="pb-3 border-b border-slate-100 dark:border-slate-800 mb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-orange-500" />
            <h3 className="text-xs font-bold text-slate-850 dark:text-slate-200 uppercase tracking-wider font-mono">Pengawasan Seluruh Pencapaian KPI Harian</h3>
          </div>

          {/* KPI Filter Controls */}
          <div className="flex flex-wrap items-center gap-3">
            {currentUser?.role !== "Sales" && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Nama Sales:</span>
                <select
                  value={kpiFilterSalesId}
                  onChange={(e) => setKpiFilterSalesId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-300 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="All">Semua Sales</option>
                  {teamMembers.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Tanggal:</span>
              <div className="flex items-center gap-1">
                <input
                  type="date"
                  value={kpiFilterStartDate}
                  onChange={(e) => setKpiFilterStartDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                  placeholder="Mulai"
                />
                <span className="text-slate-300 dark:text-slate-700 text-xs">-</span>
                <input
                  type="date"
                  value={kpiFilterEndDate}
                  onChange={(e) => setKpiFilterEndDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                  placeholder="Akhir"
                />
              </div>

              {(kpiFilterSalesId !== "All" || kpiFilterStartDate !== "" || kpiFilterEndDate !== "") && (
                <button
                  onClick={() => {
                    setKpiFilterSalesId("All");
                    setKpiFilterStartDate("");
                    setKpiFilterEndDate("");
                  }}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 rounded-lg text-[10px] font-bold uppercase transition-colors"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                <th className="py-2 pl-3">Tanggal Log</th>
                <th className="py-2">Nama Sales</th>
                <th className="py-2 text-center">WA Blast</th>
                <th className="py-2 text-center">Hunter IG/TT</th>
                <th className="py-2 text-center">FU Db Lama</th>
                <th className="py-2 text-center">Listing Aktif</th>
                <th className="py-2 text-center">Mitra Affiliate / Ref</th>
                <th className="py-2 text-center">Live TikTok</th>
                <th className="py-2 text-center">Posting Sosmed</th>
                <th className="py-2 text-center">Canvasing (Lok/Lds)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredActivitiesList.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">Belum ada riwayat aktivitas harian yang tercatat.</td>
                </tr>
              ) : (
                filteredActivitiesList.slice(0, 100).map((act) => {
                  const sMember = teamMembers.find(t => t.id === act.salesId);
                  const isGold = (act.waBlast >= dailyTargets.waBlast && act.hunterIg >= dailyTargets.hunterIg);
                  return (
                    <tr key={act.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/20 text-slate-700 dark:text-slate-300 transition-colors">
                      <td className="py-3 pl-3 font-mono font-semibold">{act.tanggal}</td>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <img 
                            src={sMember?.avatar || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&auto=format&fit=crop&q=80"} 
                            alt={sMember?.name} 
                            className="w-6 h-6 rounded-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          <div className="flex items-center gap-1">
                            <span className="font-semibold text-slate-805 dark:text-slate-100">{sMember?.name || "Unknown"}</span>
                            {isGold && <Crown className="w-3 h-3 text-yellow-500" />}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 text-center font-mono font-bold text-slate-850 dark:text-slate-200">{act.waBlast || 0}</td>
                      <td className="py-3 text-center font-mono text-slate-800 dark:text-slate-300 font-semibold">{Math.abs((act.hunterIg || 0) + (act.hunterTiktok || 0))}</td>
                      <td className="py-3 text-center font-mono">{act.fuDatabaseLama || 0}</td>
                      <td className="py-3 text-center font-mono">{act.listingAktif || 0}</td>
                      <td className="py-3 text-center font-mono">{(act.affiliateAgen || 0)} / {(act.referral || 0)}</td>
                      <td className="py-3 text-center font-mono">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          (act.liveTiktok || 0) > 0 ? "bg-pink-100 text-pink-700 dark:bg-pink-950/20 dark:text-pink-400" : "text-slate-400"
                        }`}>{act.liveTiktok || 0} Sesi</span>
                      </td>
                      <td className="py-3 text-center font-mono">{(act.postingSosmed || 0)}</td>
                      <td className="py-3 text-center font-mono">{(act.lokasiCanvas || 0)} / {(act.leadsCanvas || 0)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};
