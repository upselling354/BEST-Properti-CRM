import React, { useState, useMemo } from "react";
import { 
  Trello, 
  UserCheck, 
  MapPin, 
  Phone, 
  ArrowRightLeft, 
  ChevronRight, 
  Award,
  Coins,
  DollarSign,
  MessageSquare,
  Search,
  Filter,
  Calendar,
  AlertTriangle,
  TrendingUp,
  Clock,
  Sparkles,
  Building,
  CreditCard,
  Tag,
  Zap
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { Lead, LeadStatus } from "../types";

export const KanbanPipelineView: React.FC = () => {
  const { leads, updateLead, currentFilterProject, teamMembers, activeTeamMembers, addFollowUp, currentUser } = useCRM();

  // Quick 1-Tap Stepper (Naikkan Tahap FU 1-14 dalam 1 detik)
  const handleQuickStepUp = (lead: Lead, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (lead.followUpStage >= 14) return;
    const nextStage = lead.followUpStage + 1;
    addFollowUp(
      lead.id,
      {
        stage: nextStage,
        note: `Follow up dinaikkan ke Tahap ${nextStage} via Quick-Step Kanban ⚡`,
        status: lead.status,
        type: "whatsapp",
      },
      lead.status,
      nextStage
    );
  };

  // Columns specification with visual attributes
  const columns: { status: LeadStatus; label: string; bg: string; text: string; dot: string }[] = [
    { status: "Cold Leads", label: "Cold Leads", bg: "bg-slate-50 dark:bg-slate-900/50", text: "text-slate-750 dark:text-slate-350", dot: "bg-slate-400" },
    { status: "Warm Leads", label: "Warm Leads", bg: "bg-yellow-50/30 dark:bg-yellow-950/5", text: "text-yellow-850 dark:text-yellow-400", dot: "bg-yellow-500" },
    { status: "Hot Leads", label: "Hot Leads", bg: "bg-orange-50/30 dark:bg-orange-950/5", text: "text-orange-850 dark:text-orange-400", dot: "bg-orange-500" },
    { status: "Rencana Survei", label: "Rencana Survei 📅", bg: "bg-cyan-50/30 dark:bg-cyan-950/5", text: "text-cyan-850 dark:text-cyan-400", dot: "bg-cyan-500" },
    { status: "Survey", label: "Survei Hadir (Fisik)", bg: "bg-blue-50/30 dark:bg-blue-950/5", text: "text-blue-850 dark:text-blue-400", dot: "bg-blue-600" },
    { status: "Negosiasi", label: "Negosiasi Harga", bg: "bg-pink-50/30 dark:bg-pink-950/5", text: "text-pink-850 dark:text-pink-400", dot: "bg-pink-500" },
    { status: "Booking", label: "UTJ Booking", bg: "bg-emerald-50/30 dark:bg-emerald-950/5", text: "text-emerald-850 dark:text-emerald-400", dot: "bg-emerald-500" },
    { status: "Refund", label: "Refund (Batal / Reject)", bg: "bg-rose-50/40 dark:bg-rose-950/10", text: "text-rose-800 dark:text-rose-400", dot: "bg-rose-500" },
    { status: "Closing", label: "Closing / Akad", bg: "bg-green-100/30 dark:bg-green-950/10", text: "text-green-850 dark:text-green-450", dot: "bg-green-600" },
    { status: "Not Qualified (NQ)", label: "Not Qualified (NQ)", bg: "bg-red-50/30 dark:bg-red-950/5", text: "text-red-850 dark:text-red-400", dot: "bg-red-500" },
  ];

  // Drag and drop state
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [activeDropCol, setActiveDropCol] = useState<LeadStatus | null>(null);
  
  // Local Filter & Search states
  const [searchTerm, setSearchTerm] = useState("");
  const [salesFilter, setSalesFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [paymentFilter, setPaymentFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");

  // Dynamic values based on active leads
  const uniqueSources = useMemo(() => {
    return Array.from(new Set(leads.map(l => l.sumberLeads).filter(Boolean)));
  }, [leads]);

  // Filter leads by search & local filters
  const filteredLeads = useMemo(() => {
    return leads.filter(l => {
      // 1. Project filter (from context header)
      const matchesProj = currentFilterProject === "All" || l.namaProyek === currentFilterProject;
      
      // 2. Sales filter (context-driven for Sales, dynamic for Admin/Manager)
      const matchesSales = currentUser?.role === "Sales"
        ? l.assignedSalesId === currentUser.id
        : (salesFilter === "All" || l.assignedSalesId === salesFilter);
        
      // 3. Search query matches name, phone, or domisili
      const normalizedSearch = searchTerm.toLowerCase();
      const matchesSearch = !searchTerm || 
        (l.nama || "").toLowerCase().includes(normalizedSearch) ||
        (l.nomorWa || "").toLowerCase().includes(normalizedSearch) ||
        (l.domisili || "").toLowerCase().includes(normalizedSearch);

      // 4. Source filter
      const matchesSource = sourceFilter === "All" || l.sumberLeads === sourceFilter;

      // 5. Payment filter
      const matchesPayment = paymentFilter === "All" || l.pembayaran === paymentFilter;

      // 6. Category filter
      const matchesCategory = categoryFilter === "All" || l.kategoriLeads === categoryFilter;

      return matchesProj && matchesSales && matchesSearch && matchesSource && matchesPayment && matchesCategory;
    });
  }, [leads, currentFilterProject, currentUser, salesFilter, searchTerm, sourceFilter, paymentFilter, categoryFilter]);

  const handleDragStart = (leadId: string) => {
    setDraggedLeadId(leadId);
  };

  const handleDragOver = (e: React.DragEvent, status: LeadStatus) => {
    e.preventDefault(); // allow drop
    if (activeDropCol !== status) {
      setActiveDropCol(status);
    }
  };

  const handleDrop = (e: React.DragEvent, status: LeadStatus) => {
    e.preventDefault();
    setActiveDropCol(null);
    if (!draggedLeadId) return;

    const leadToMove = leads.find(l => l.id === draggedLeadId);
    if (leadToMove && leadToMove.status !== status) {
      addFollowUp(
        leadToMove.id,
        {
          stage: leadToMove.followUpStage,
          note: `Prospek dipindahkan ke kolom pipeline: '${status}' (Operasi Drag and Drop Kanban).`,
          status: status,
          type: "system"
        },
        status,
        leadToMove.followUpStage
      );
    }
    setDraggedLeadId(null);
  };

  // Click-based move for dropdown action (mobile friendly fallback)
  const handleDropdownMove = (lead: Lead, targetStatus: LeadStatus) => {
    if (lead.status === targetStatus) return;
    addFollowUp(
      lead.id,
      {
        stage: lead.followUpStage,
        note: `Prospek dipindahkan ke kolom pipeline: '${targetStatus}' (Melalui pilihan menu klik).`,
        status: targetStatus,
        type: "system"
      },
      targetStatus,
      lead.followUpStage
    );
  };

  // Estimate potential property value for each column stage
  const calculatePipelineValue = (statusLeads: Lead[], status: LeadStatus): number => {
    if (status === "Booking") {
      return statusLeads.length * 15000000; // Rp 15 Jt booking fee
    }
    return statusLeads.length * 700000000; // Rp 700 Jt average unit price
  };

  // Format currency for potential label (e.g., "Rp 2,1 M" or "Rp 30 Jt")
  const formatPotensi = (value: number): string => {
    if (value >= 1000000000) {
      return `Rp ${(value / 1000000000).toFixed(1).replace(".", ",")} M`;
    }
    if (value >= 1000000) {
      return `Rp ${(value / 1000000).toFixed(0)} Jt`;
    }
    return `Rp ${value.toLocaleString("id-ID")}`;
  };

  // Check stagnancy status (last active compared to current local time)
  const getStagnancyInfo = (lead: Lead): { days: number; isStagnant: boolean; text: string } => {
    const referenceDateStr = lead.lastFollowUpDate || lead.updatedAt || lead.createdAt;
    if (!referenceDateStr) return { days: 0, isStagnant: false, text: "" };
    
    const lastDate = new Date(referenceDateStr);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - lastDate.getTime());
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays >= 3) {
      return { days: diffDays, isStagnant: true, text: `Stagnan ${diffDays} Hari` };
    } else if (diffDays === 0) {
      return { days: 0, isStagnant: false, text: "Aktif Hari Ini" };
    } else if (diffDays === 1) {
      return { days: 1, isStagnant: false, text: "Aktif Kemarin" };
    } else {
      return { days: diffDays, isStagnant: false, text: `Aktif ${diffDays} Hari Lalu` };
    }
  };

  // Overall metrics based on current filters
  const totalFilteredLeads = filteredLeads.length;
  const totalProjectedValue = filteredLeads.reduce((acc, lead) => {
    const price = lead.status === "Booking" ? 15000000 : 700000000;
    return acc + price;
  }, 0);
  const closingsValue = filteredLeads.filter(l => l.status === "Closing").length * 700000000;

  return (
    <div className="space-y-6">
      
      {/* Title block */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Trello className="w-5 h-5 text-orange-500" />
            <span>Kanban Sales Pipeline</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Monitor prospek properti Anda secara visual. Geser kartu untuk memajukan status penutupan transaksi.
          </p>
        </div>
        
        {/* Project indicator badge */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold px-3 py-1.5 rounded-xl border border-blue-100 dark:border-blue-900/50 flex items-center gap-1.5 shadow-sm">
            <Building className="w-3.5 h-3.5" />
            <span>Proyek Terfilter:</span>
            <strong className="text-blue-900 dark:text-blue-100 font-mono">
              {currentFilterProject === "All" ? "Semua Proyek" : currentFilterProject}
            </strong>
          </span>
        </div>
      </div>

      {/* Advanced pipeline metrics cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-3.5 shadow-sm">
          <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/20 text-orange-600 dark:text-orange-400">
            <Trello className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Total Prospek Filtered</span>
            <span className="text-lg font-extrabold text-slate-800 dark:text-slate-150 font-mono leading-none">{totalFilteredLeads}</span>
            <span className="text-[10px] text-slate-450 dark:text-slate-500 ml-1 font-medium">aktif di pipeline</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-3.5 shadow-sm">
          <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Total Potensi Nilai Pipeline</span>
            <span className="text-lg font-extrabold text-blue-600 dark:text-blue-400 font-mono leading-none">{formatPotensi(totalProjectedValue)}</span>
            <span className="text-[10px] text-slate-450 dark:text-slate-500 ml-1 font-medium">potensi omzet</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-3.5 shadow-sm">
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider block">Nilai Closing (Akad)</span>
            <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 font-mono leading-none">{formatPotensi(closingsValue)}</span>
            <span className="text-[10px] text-slate-450 dark:text-slate-500 ml-1 font-medium">berhasil akad</span>
          </div>
        </div>
      </div>

      {/* Dynamic Filter Panel */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-2.5">
          <Filter className="w-4 h-4 text-orange-500" />
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Pencarian & Filter Interaktif Kanban</span>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Text Search Input */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama, domisili, atau WA..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/25 text-slate-700 dark:text-slate-300"
            />
          </div>

          {/* Sales Filter */}
          {currentUser?.role !== "Sales" ? (
            <div className="relative">
              <select
                value={salesFilter}
                onChange={(e) => setSalesFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/25 text-slate-700 dark:text-slate-300 cursor-pointer font-medium"
              >
                <option value="All">Semua Sales Agen</option>
                {activeTeamMembers.map((member) => (
                  <option key={member.id} value={member.id}>
                    👤 {member.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="px-3 py-2 text-xs bg-slate-100 dark:bg-slate-900 rounded-xl text-slate-500 dark:text-slate-400 flex items-center gap-2 border border-slate-200 dark:border-slate-800 font-semibold">
              <UserCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span>Khusus Prospek Anda (Sales)</span>
            </div>
          )}

          {/* Lead Source Filter */}
          <div className="relative">
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/25 text-slate-700 dark:text-slate-300 cursor-pointer font-medium"
            >
              <option value="All">Semua Sumber Leads</option>
              {uniqueSources.map((src) => (
                <option key={src} value={src}>
                  📢 {src}
                </option>
              ))}
            </select>
          </div>

          {/* Payment Method Filter */}
          <div className="relative">
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/25 text-slate-700 dark:text-slate-300 cursor-pointer font-medium"
            >
              <option value="All">Semua Pembayaran</option>
              <option value="KPR">💳 KPR</option>
              <option value="Cash Bertahap">📅 Cash Bertahap</option>
              <option value="Cash Keras">💵 Cash Keras</option>
            </select>
          </div>

          {/* Lead Category Filter */}
          <div className="relative">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/25 text-slate-700 dark:text-slate-300 cursor-pointer font-medium"
            >
              <option value="All">Semua Kategori</option>
              <option value="Database Baru">✨ Database Baru</option>
              <option value="Database Lama">🗄️ Database Lama</option>
              <option value="Walk-In">🚶 Walk-In</option>
              <option value="Event">🎪 Event</option>
            </select>
          </div>
        </div>
      </div>

      {/* Kanban Board Container scrollable horizontally on smaller screens */}
      <div className="flex items-start gap-4 overflow-x-auto pb-6 outline-none">
        {columns.map((col) => {
          const colLeads = filteredLeads.filter(l => l.status === col.status);
          const potentialVal = calculatePipelineValue(colLeads, col.status);
          const isDragOverThis = activeDropCol === col.status;

          return (
            <div
              key={col.status}
              onDragOver={(e) => handleDragOver(e, col.status)}
              onDrop={(e) => handleDrop(e, col.status)}
              className={`w-80 shrink-0 ${col.bg} p-3.5 rounded-2xl border ${
                isDragOverThis 
                  ? "border-orange-500/60 ring-2 ring-orange-500/20 bg-orange-50/10 dark:bg-orange-950/10 scale-[1.01]" 
                  : "border-slate-200 dark:border-slate-800/85"
              } flex flex-col max-h-[75vh] min-h-[520px] transition-all duration-200`}
            >
              {/* Column Header */}
              <div className="mb-3.5 pb-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0 space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full ${col.dot} shrink-0 shadow-sm`} />
                    <span className={`text-xs font-extrabold ${col.text} truncate`}>{col.label}</span>
                  </div>
                  <span className="text-[10px] bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-extrabold px-2 py-0.5 rounded-full font-mono">
                    {colLeads.length}
                  </span>
                </div>
                
                {/* Visual Potential Value Label */}
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400 dark:text-slate-500 font-medium">Estimasi Potensi:</span>
                  <span className="font-bold text-slate-700 dark:text-slate-300 font-mono">{formatPotensi(potentialVal)}</span>
                </div>
              </div>

              {/* Column Cards Container */}
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5 scrollbar-thin">
                {colLeads.length === 0 ? (
                  <div className="h-32 border-2 border-dashed border-slate-200 dark:border-slate-850 rounded-2xl flex flex-col items-center justify-center text-center p-4 bg-white/40 dark:bg-transparent">
                    <Trello className="w-5 h-5 text-slate-300 dark:text-slate-700 mb-1" />
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium leading-normal">Tarik kartu ke kolom ini</span>
                  </div>
                ) : (
                  colLeads.map((lead, idx) => {
                    const assignSales = teamMembers.find(t => t.id === lead.assignedSalesId);
                    const latestFU = lead.followUpHistory && lead.followUpHistory.length > 0
                      ? [...lead.followUpHistory].reverse().find(h => h.type !== "system") || lead.followUpHistory[lead.followUpHistory.length - 1]
                      : null;
                    
                    const stagnancy = getStagnancyInfo(lead);

                    return (
                      <div
                        key={`${lead.id || 'lead'}-${idx}`}
                        draggable
                        onDragStart={() => handleDragStart(lead.id)}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 rounded-2xl text-xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-grab active:cursor-grabbing space-y-2.5 relative group overflow-hidden"
                      >
                        {/* Left accent colored line based on stagnancy / conversion */}
                        <div className={`absolute top-0 left-0 bottom-0 w-[3.5px] ${
                          col.status === "Closing" ? "bg-green-600" :
                          col.status === "Booking" ? "bg-emerald-500" :
                          stagnancy.isStagnant ? "bg-red-500" : "bg-slate-300 dark:bg-slate-700"
                        }`} />

                        {/* Top Line details (Project Name & followUp stage) */}
                        <div className="flex items-center justify-between gap-1.5 border-b border-slate-100 dark:border-slate-800/50 pb-1.5 text-[9.5px] text-slate-400">
                          <span className="truncate font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/60 px-1.5 py-0.5 rounded-lg max-w-[130px]">{lead.namaProyek}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="font-extrabold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 rounded-lg font-mono">Stage t-{lead.followUpStage}</span>
                            {lead.followUpStage < 14 && (
                              <button
                                type="button"
                                onClick={(e) => handleQuickStepUp(lead, e)}
                                title={`Naikkan ke Tahap ${lead.followUpStage + 1} (Quick-Step)`}
                                className="px-1.5 py-0.5 bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/40 dark:hover:bg-orange-900/60 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-850 rounded text-[9.5px] font-extrabold flex items-center gap-0.5 transition active:scale-95 cursor-pointer shadow-2xs"
                              >
                                <Zap className="w-2.5 h-2.5 fill-orange-500" />
                                <span>+1 FU</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Name, Job, Domisili */}
                        <div className="space-y-1">
                          <h4 className="font-extrabold text-slate-800 dark:text-slate-200 text-[12.5px] tracking-tight line-clamp-1 group-hover:text-orange-500 transition-colors">
                            {lead.nama}
                          </h4>
                          
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-red-400 shrink-0" />
                            <span className="truncate">{lead.domisili || "Yogyakarta"} · <span className="italic">{lead.pekerjaan || "Swasta"}</span></span>
                          </p>
                        </div>

                        {/* Multi-badges */}
                        <div className="flex flex-wrap gap-1.5 pt-1.5">
                          {/* Sumber Leads Badge */}
                          <span className="text-[9px] bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded-md font-bold flex items-center gap-1 border border-blue-100/50 dark:border-blue-900/30">
                            <Tag className="w-2.5 h-2.5" />
                            <span>{lead.sumberLeads || "Canvasing"}</span>
                          </span>

                          {/* Kategori Badge */}
                          <span className="text-[9px] bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded-md font-bold border border-slate-200/50 dark:border-slate-750">
                            {lead.kategoriLeads || "Database Baru"}
                          </span>

                          {/* Pembayaran Badge */}
                          <span className="text-[9px] bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 rounded-md font-bold flex items-center gap-1 border border-emerald-100/50 dark:border-emerald-900/30">
                            <CreditCard className="w-2.5 h-2.5" />
                            <span>{lead.pembayaran}</span>
                          </span>
                        </div>

                        {/* Stagnancy warning / active duration label */}
                        <div className="flex items-center justify-between text-[9.5px] pt-1 text-slate-400 dark:text-slate-500">
                          <div className="flex items-center gap-1.5">
                            <Clock className={`w-3.5 h-3.5 ${stagnancy.isStagnant ? "text-red-500 animate-bounce" : "text-slate-400"}`} />
                            <span className={`font-semibold ${
                              stagnancy.isStagnant 
                                ? "text-red-500 font-bold bg-red-50 dark:bg-red-950/30 px-1.5 py-0.5 rounded-md border border-red-100/50 dark:border-red-900/30" 
                                : "text-slate-500 dark:text-slate-400"
                            }`}>
                              {stagnancy.text}
                            </span>
                          </div>

                          {/* Avatar of Salesperson */}
                          <div className="flex items-center gap-1.5">
                            <img 
                              src={assignSales?.avatar} 
                              alt="sales" 
                              className="w-5 h-5 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-800 shadow-sm" 
                              title={`Ditugaskan ke: ${assignSales?.name || "Belum ditugaskan"}`}
                              referrerPolicy="no-referrer"
                            />
                            {/* Dropdown selector fallback for mobile (touch accessibility) */}
                            <select
                              value={lead.status}
                              onChange={(e) => handleDropdownMove(lead, e.target.value as LeadStatus)}
                              className="block sm:hidden text-[9px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-0.5 px-1 focus:outline-none rounded-md cursor-pointer font-bold text-slate-700 dark:text-slate-300"
                            >
                              {columns.map(c => (
                                <option key={c.status} value={c.status}>{c.status}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Latest follow-up note preview */}
                        {latestFU && (
                          <div className="mt-2.5 pt-2 border-t border-dashed border-slate-100 dark:border-slate-800/80 text-[10px] text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-1 text-[9px] font-bold text-slate-400 dark:text-slate-500 mb-0.5">
                              <MessageSquare className="w-3 text-blue-500 shrink-0" />
                              <span className="uppercase tracking-wider">Hasil Follow Up:</span>
                              {latestFU.type && (
                                <span className="uppercase text-[8px] px-1 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 rounded font-bold font-mono">
                                  {latestFU.type}
                                </span>
                              )}
                            </div>
                            <p className="line-clamp-2 leading-relaxed text-slate-600 dark:text-slate-300 italic">
                              "{latestFU.note}"
                            </p>
                          </div>
                        )}

                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

    </div>
  );
};
