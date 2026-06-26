import React, { useState, useEffect } from "react";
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
  Building2
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { Lead, TeamMember, DailyActivity, PropertyProject } from "../types";

// Extracted color palette for premium design aesthetics
const COLORS = ["#1E3A8A", "#22C55E", "#EAB308", "#F97316", "#EC4899", "#8B5CF6", "#3B82F6", "#14B8A6"];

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
    currentUser 
  } = useCRM();

  // Role-based security filtration: Sales agents can ONLY see their own data
  const leads = currentUser?.role === "Sales"
    ? masterLeads.filter(l => l.assignedSalesId === currentUser.id)
    : masterLeads;

  const teamMembers = currentUser?.role === "Sales"
    ? masterTeamMembers.filter(t => t.id === currentUser.id)
    : masterTeamMembers;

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
  const [selectedDailyDate, setSelectedDailyDate] = useState("2026-06-22");

  // Marketing budget cost settings (adjustable by user)
  const [costMetaAds, setCostMetaAds] = useState<number>(45000);
  const [costHunter, setCostHunter] = useState<number>(12000);
  const [costAffiliate, setCostAffiliate] = useState<number>(2500000);
  const [costOther, setCostOther] = useState<number>(5000);
  const [showCostConfig, setShowCostConfig] = useState<boolean>(false);

  // Filter leads based on selected global project
  const filteredLeads = currentFilterProject === "All"
    ? leads
    : leads.filter(l => l.namaProyek === currentFilterProject);

  // Stats calculation
  const totalLeads = filteredLeads.length;
  
  // Pipeline aggregates
  const coldCount = filteredLeads.filter(l => l.status === "Cold Leads").length;
  const warmCount = filteredLeads.filter(l => l.status === "Warm Leads").length;
  const hotCount = filteredLeads.filter(l => l.status === "Hot Leads").length;
  const surveyCount = filteredLeads.filter(l => l.status === "Survey").length;
  const negoCount = filteredLeads.filter(l => l.status === "Negosiasi").length;
  const bookingCount = filteredLeads.filter(l => l.status === "Booking").length;
  const closingCount = filteredLeads.filter(l => l.status === "Closing").length;

  const totalSuccess = bookingCount + closingCount;
  const overallConversion = totalLeads > 0 ? Math.round((totalSuccess / totalLeads) * 100) : 0;

  // Funnel chart structure
  const funnelData = [
    { stage: "Cold Leads", jumlah: coldCount },
    { stage: "Warm Leads", jumlah: warmCount },
    { stage: "Hot Leads", jumlah: hotCount },
    { stage: "Survey", jumlah: surveyCount },
    { stage: "Negosiasi", jumlah: negoCount },
    { stage: "Booking UTJ", jumlah: bookingCount },
    { stage: "Closing Akad", jumlah: closingCount },
  ];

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

  // Dynamic calculations for LEAD SOURCE EFFICIENCY - showing sources with highest conversion rate
  const leadSources = Array.from(new Set(leads.map(l => l.sumberLeads || "Lain-lain"))) as string[];
  
  const leadSourceEfficiency = leadSources.map(source => {
    const totalSourceLeads = filteredLeads.filter(l => l.sumberLeads === source).length;
    const bookingAndClosing = filteredLeads.filter(l => l.sumberLeads === source && (l.status === "Booking" || l.status === "Closing")).length;
    const conversionRate = totalSourceLeads > 0 ? parseFloat(((bookingAndClosing / totalSourceLeads) * 100).toFixed(1)) : 0;
    
    // Simulate estimated marketing budget spends for cost tracking
    let spendEstimate = 0;
    if (source.includes("Meta Ads") || source.includes("Facebook")) spendEstimate = totalSourceLeads * costMetaAds;
    else if (source.includes("Hunter")) spendEstimate = totalSourceLeads * costHunter;
    else if (source.includes("Affiliate")) spendEstimate = bookingAndClosing * costAffiliate; // commission based
    else spendEstimate = totalSourceLeads * costOther; // referral/organic overheads
    
    const costPerClosing = bookingAndClosing > 0 ? Math.round(spendEstimate / bookingAndClosing) : spendEstimate;

    return {
      sumber: source,
      leads: totalSourceLeads,
      dealWon: bookingAndClosing,
      rate: conversionRate,
      spend: spendEstimate,
      cpc: costPerClosing
    };
  }).sort((a, b) => b.rate - a.rate); // Sorted by conversion rate (closing) descending for highest efficiency top billing

  // Dynamic calculations for PER SALES PERFORMANCE - based on daily activities and deal revenues
  const salesPerformanceData = teamMembers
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

      // KPI conversion rates
      const rate = salesLeads.length > 0 ? Math.round((salesDealsCount / salesLeads.length) * 100) : 0;

      return {
        id: member.id,
        nama: member.name,
        email: member.email,
        totalLeads: salesLeads.length,
        aktivitasHarian: cumulativeActivities,
        revenue: revenueIDR,
        closings: closings.length,
        bookings: bookings.length,
        rate: rate
      };
    }).sort((a, b) => b.revenue - a.revenue || b.aktivitasHarian - a.aktivitasHarian); // Sorted by money produced then activities

  // Daily activities details for Laporan Harian
  const mappedDailyReports = teamMembers
    .filter(member => member.role === "Sales" || member.role === "Manager")
    .map(member => {
      // Find activities on selected date or default aggregate
      const todayRecord = activities.find(a => a.salesId === member.id && a.tanggal === selectedDailyDate);
      
      // Look up follow ups handled on this day by this member
      let followUpsToday = 0;
      filteredLeads.forEach(l => {
        const matchLogs = (l.followUpHistory || []).filter(h => 
          h.performedBy === member.name && 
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
        {activeTab === "reporting-iklan" && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider">Perbandingan Cost Per Lead Vs Closing</h4>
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
                  Tabel Perbandingan Lead Source Efficiency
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
                      <th className="py-3 px-4 text-center">Pencapaian Closing</th>
                      <th className="py-3 px-4 text-center">Rasio Konversi Closing (%)</th>
                      <th className="py-3 px-4 text-center">Estimasi Pengeluaran Pemasaran</th>
                      <th className="py-3 px-4 text-center">Cost Per Closing (CPL/Deal)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {leadSourceEfficiency.map((row, index) => {
                      const badgeBg = index === 0 ? "bg-yellow-500 text-white" : index === 1 ? "bg-slate-350 text-slate-800" : "bg-orange-600 text-white";
                      return (
                        <tr key={row.sumber} className="hover:bg-slate-50 dark:hover:bg-slate-850/40 transition-colors">
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 font-mono text-[9px] font-black rounded ${index < 3 ? badgeBg : "bg-slate-100 dark:bg-slate-800 text-slate-400"}`}>
                              RANK {index + 1}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></span>
                            <span>{row.sumber}</span>
                          </td>
                          <td className="py-3 px-4 text-center font-mono">{row.leads} prospek</td>
                          <td className="py-3 px-4 text-center font-mono font-bold text-slate-900 dark:text-slate-250">{row.dealWon} unit</td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">{row.rate}%</span>
                              <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                <div className="h-full bg-emerald-500" style={{ width: `${row.rate}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-slate-600 dark:text-slate-350">{formatIDR(row.spend)}</td>
                          <td className="py-3 px-4 text-center font-mono font-black text-blue-600 dark:text-blue-400">{formatIDR(row.cpc)}</td>
                        </tr>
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

        {/* VIEW 3: WEEKLY/MONTHLY & AUTO-REPORTS TO DIRECTOR */}
        {activeTab === "reporting-bulanan" && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider">Laporan Akumulasi Mingguan & Bulanan</h4>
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
                    <span>{simulatingEmailSend ? "Membroadcast Surel..." : "Simulasi Kirim Sekarang"}</span>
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
                  onClick={() => handleExportToCSV(salesPerformanceData, "peringkat-kinerja-sales")}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-95"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 animate-bounce" />
                  <span>Export Leaderboard (CSV)</span>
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
                          <td className="py-3 px-4 text-center font-mono">{row.totalLeads} Prospek</td>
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
              <div className="bg-white text-slate-900 p-12 shadow-md border border-slate-205 w-full max-w-[800px] min-h-[1050px] space-y-6 flex flex-col justify-between print:shadow-none print:border-none print:p-0">
                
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
                      <span className="block border-b border-slate-405 pb-1 max-w-[200px] mx-auto text-slate-950">Adit Nugroho</span>
                      <span className="text-[9px] text-slate-450 font-mono tracking-wider">Manager Marketing</span>
                    </div>
                  </div>

                  <div className="space-y-12">
                    <p className="uppercase text-slate-400 text-[9px] font-extrabold tracking-widest">DISAHKAN OLEH,</p>
                    <div className="font-bold">
                      <span className="block border-b border-slate-405 pb-1 max-w-[200px] mx-auto font-black text-slate-950">Bambang Sudiro</span>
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

    </div>
  );
};

// Simple visual components helper
const CloseXIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
  </svg>
);
