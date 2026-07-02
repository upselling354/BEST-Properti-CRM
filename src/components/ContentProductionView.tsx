import React, { useState, useMemo } from "react";
import { useCRM } from "../context/CRMContext";
import { ContentProduction } from "../types";
import { 
  Video, 
  Plus, 
  Trash2, 
  Edit, 
  Check, 
  X, 
  Calendar, 
  Film, 
  Target, 
  Layers, 
  Users, 
  ExternalLink, 
  Settings2,
  TrendingUp,
  Clock,
  Sparkles,
  Search,
  SlidersHorizontal,
  ChevronRight,
  Filter
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export const ContentProductionView: React.FC = () => {
  const { 
    contentProductions, 
    contentKpiTargets, 
    addContentProduction, 
    updateContentProduction, 
    deleteContentProduction, 
    updateContentKpiTargets,
    teamMembers,
    currentUser
  } = useCRM();

  // Component states
  const [activeTab, setActiveTab] = useState<"board" | "list" | "kpi">("board");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showKpiModal, setShowKpiModal] = useState(false);
  
  // Selected content for detail/editing
  const [selectedContent, setSelectedContent] = useState<ContentProduction | null>(null);

  // Filter states
  const [filterType, setFilterType] = useState<"All" | "Reels" | "Ads">("All");
  const [filterEditor, setFilterEditor] = useState<string>("All");
  const [filterStatus, setFilterStatus] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");

  // Form states for adding new content
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<"Reels" | "Ads">("Reels");
  const [newTargetDate, setNewTargetDate] = useState(() => {
    return new Date().toISOString().split("T")[0];
  });
  const [newEditorId, setNewEditorId] = useState("");
  const [newNotes, setNewNotes] = useState("");

  // Form states for editing content
  const [editTitle, setEditTitle] = useState("");
  const [editType, setEditType] = useState<"Reels" | "Ads">("Reels");
  const [editTargetDate, setEditTargetDate] = useState("");
  const [editStatus, setEditStatus] = useState<ContentProduction["status"]>("Ideation");
  const [editEditorId, setEditEditorId] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editVideoUrl, setEditVideoUrl] = useState("");
  const [editPublishDate, setEditPublishDate] = useState("");

  // Form states for KPI targets
  const [kpiReels, setKpiReels] = useState(contentKpiTargets?.weeklyReelsTarget || 4);
  const [kpiAds, setKpiAds] = useState(contentKpiTargets?.weeklyAdsTarget || 3);

  // Helper: Get Current Week Boundaries (Monday - Sunday)
  const currentWeekRange = useMemo(() => {
    const today = new Date();
    const day = today.getDay();
    const diff = today.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is sunday
    const monday = new Date(today.setDate(diff));
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    return {
      start: monday,
      end: sunday,
      mondayStr: monday.toISOString().split("T")[0],
      sundayStr: sunday.toISOString().split("T")[0],
    };
  }, []);

  // Filtered Content
  const filteredContents = useMemo(() => {
    return contentProductions.filter(item => {
      const matchType = filterType === "All" || item.type === filterType;
      const matchEditor = filterEditor === "All" || item.editorId === filterEditor;
      const matchStatus = filterStatus === "All" || item.status === filterStatus;
      const matchSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (item.editorName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (item.notes || "").toLowerCase().includes(searchQuery.toLowerCase());
      return matchType && matchEditor && matchStatus && matchSearch;
    });
  }, [contentProductions, filterType, filterEditor, filterStatus, searchQuery]);

  // Statistics for the Current Week
  const weeklyStats = useMemo(() => {
    const startMs = currentWeekRange.start.getTime();
    const endMs = currentWeekRange.end.getTime();

    const thisWeekItems = contentProductions.filter(item => {
      if (!item.publishDate) return false;
      const pubDate = new Date(item.publishDate).getTime();
      return pubDate >= startMs && pubDate <= endMs;
    });

    const reelsPosted = thisWeekItems.filter(item => item.type === "Reels" && item.status === "Posted").length;
    const adsPosted = thisWeekItems.filter(item => item.type === "Ads" && item.status === "Posted").length;

    // Weekly target reels is 3-5 (usually 4), ads is 3
    const targetReelsMin = 3;
    const targetReelsMax = 5;
    const reelsTarget = contentKpiTargets?.weeklyReelsTarget || 4;
    const adsTarget = contentKpiTargets?.weeklyAdsTarget || 3;

    return {
      reelsPosted,
      adsPosted,
      reelsTarget,
      adsTarget,
      reelsStatus: reelsPosted >= targetReelsMin ? (reelsPosted >= reelsTarget ? "Excellent" : "On Track") : "Needs Production",
      adsStatus: adsPosted >= adsTarget ? "Excellent" : "Needs Production"
    };
  }, [contentProductions, currentWeekRange, contentKpiTargets]);

  // Kanban column definition
  const columns: { id: ContentProduction["status"]; label: string; color: string; bg: string }[] = [
    { id: "Ideation", label: "Ideasi Konten", color: "text-slate-600 dark:text-slate-300", bg: "bg-slate-100 dark:bg-slate-800" },
    { id: "Scripting", label: "Scripting & Naskah", color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-50 dark:bg-amber-950/20" },
    { id: "Filming", label: "Syuting & Produksi", color: "text-indigo-600 dark:text-indigo-400", bg: "bg-indigo-50 dark:bg-indigo-950/20" },
    { id: "Editing", label: "Penyuntingan (Editing)", color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-50 dark:bg-blue-950/20" },
    { id: "Ready", label: "Siap Posting (Ready)", color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-50 dark:bg-emerald-950/20" },
    { id: "Posted", label: "Sudah Upload", color: "text-rose-600 dark:text-rose-400", bg: "bg-rose-50 dark:bg-rose-950/20" }
  ];

  // Handle open add modal
  const handleOpenAddModal = () => {
    setNewTitle("");
    setNewType("Reels");
    setNewTargetDate(new Date().toISOString().split("T")[0]);
    setNewEditorId(currentUser?.id || "");
    setNewNotes("");
    setShowAddModal(true);
  };

  const handleCreateContent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const editor = teamMembers.find(t => t.id === newEditorId) || currentUser;
    
    addContentProduction({
      title: newTitle,
      type: newType,
      status: "Ideation",
      targetDate: newTargetDate,
      editorId: editor?.id || "unassigned",
      editorName: editor?.name || "Unassigned",
      notes: newNotes
    });

    setShowAddModal(false);
  };

  // Handle open edit modal
  const handleOpenEditModal = (content: ContentProduction) => {
    setSelectedContent(content);
    setEditTitle(content.title);
    setEditType(content.type);
    setEditTargetDate(content.targetDate);
    setEditStatus(content.status);
    setEditEditorId(content.editorId);
    setEditNotes(content.notes || "");
    setEditVideoUrl(content.videoUrl || "");
    setEditPublishDate(content.publishDate || "");
    setShowEditModal(true);
  };

  const handleUpdateContent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContent) return;

    const editor = teamMembers.find(t => t.id === editEditorId);
    
    updateContentProduction({
      ...selectedContent,
      title: editTitle,
      type: editType,
      targetDate: editTargetDate,
      status: editStatus,
      editorId: editEditorId,
      editorName: editor?.name || selectedContent.editorName,
      notes: editNotes,
      videoUrl: editStatus === "Posted" ? editVideoUrl : undefined,
      publishDate: editStatus === "Posted" ? (editPublishDate || new Date().toISOString().split("T")[0]) : undefined
    });

    setShowEditModal(false);
  };

  // Update KPI target config
  const handleSaveKpis = (e: React.FormEvent) => {
    e.preventDefault();
    updateContentKpiTargets({
      weeklyReelsTarget: kpiReels,
      weeklyAdsTarget: kpiAds
    });
    setShowKpiModal(false);
  };

  const handleDeleteContent = (id: string) => {
    if (confirm("Apakah Anda yakin ingin menghapus tugas produksi konten ini?")) {
      deleteContentProduction(id);
      setShowEditModal(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent, targetStatus: ContentProduction["status"]) => {
    e.preventDefault();
    const contentId = e.dataTransfer.getData("contentId");
    const item = contentProductions.find(c => c.id === contentId);
    if (item && item.status !== targetStatus) {
      updateContentProduction({
        ...item,
        status: targetStatus,
        publishDate: targetStatus === "Posted" ? (item.publishDate || new Date().toISOString().split("T")[0]) : item.publishDate
      });
    }
  };

  const handleDragStart = (e: React.DragEvent, contentId: string) => {
    e.dataTransfer.setData("contentId", contentId);
  };

  return (
    <div className="space-y-6" id="content-production-management-view">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2 tracking-tight">
            <span className="p-2 bg-gradient-to-tr from-pink-500 to-indigo-600 text-white rounded-xl shadow-md shadow-indigo-200 dark:shadow-none">
              <Film className="w-5 h-5 sm:w-6 sm:h-6" />
            </span>
            Produksi & Posting Konten
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Alur kerja tim kreatif konten, monitoring editing, target mingguan Reels, dan video Ads promosi.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {currentUser && ["Admin", "Manager", "Owner"].includes(currentUser.role) && (
            <button
              onClick={() => setShowKpiModal(true)}
              className="p-2 sm:px-3 sm:py-2 bg-white dark:bg-slate-900 hover:bg-slate-50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 transition-all shadow-xs"
            >
              <Settings2 className="w-4 h-4 text-slate-500" />
              <span className="hidden sm:inline">Set Target KPI</span>
            </button>
          )}

          <button
            onClick={handleOpenAddModal}
            className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md shadow-indigo-200 dark:shadow-none transition-all"
          >
            <Plus className="w-4 h-4" />
            Tambah Tugas Konten
          </button>
        </div>
      </div>

      {/* TARGETS & KPI PROGRESS BANNER */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* REELS GOAL CARD */}
        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-2 -mr-2 w-24 h-24 bg-gradient-to-tr from-pink-500/10 to-indigo-500/10 rounded-full blur-xl" />
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Target Reels Mingguan</span>
              <h4 className="text-xl font-black text-slate-800 dark:text-slate-100 flex items-baseline gap-1.5">
                {weeklyStats.reelsPosted} <span className="text-xs text-slate-400 font-bold">/ {weeklyStats.reelsTarget} reels</span>
              </h4>
            </div>
            <div className="p-2 bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400 rounded-xl">
              <Film className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-450 font-bold">Progress Upload</span>
              <span className={`font-extrabold ${weeklyStats.reelsPosted >= 3 ? "text-emerald-500" : "text-amber-500"}`}>
                {weeklyStats.reelsPosted >= 3 ? "Target Tercapai (3-5)" : "Sisa target: " + Math.max(0, 3 - weeklyStats.reelsPosted)}
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
              <div 
                className="bg-gradient-to-r from-pink-500 to-indigo-600 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, (weeklyStats.reelsPosted / weeklyStats.reelsTarget) * 100)}%` }}
              />
            </div>
            <p className="text-[9px] text-slate-400 italic">Target output: 3-5 video Reels per minggu untuk organik branding.</p>
          </div>
        </div>

        {/* ADS GOAL CARD */}
        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-2 -mr-2 w-24 h-24 bg-gradient-to-tr from-indigo-500/10 to-blue-500/10 rounded-full blur-xl" />
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Target Ads Mingguan</span>
              <h4 className="text-xl font-black text-slate-800 dark:text-slate-100 flex items-baseline gap-1.5">
                {weeklyStats.adsPosted} <span className="text-xs text-slate-400 font-bold">/ {weeklyStats.adsTarget} video</span>
              </h4>
            </div>
            <div className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <Video className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="flex justify-between text-[10px]">
              <span className="text-slate-450 font-bold">Progress Upload</span>
              <span className={`font-extrabold ${weeklyStats.adsPosted >= weeklyStats.adsTarget ? "text-emerald-500" : "text-amber-500"}`}>
                {weeklyStats.adsPosted >= weeklyStats.adsTarget ? "Target Terpenuhi" : "Kurang: " + Math.max(0, weeklyStats.adsTarget - weeklyStats.adsPosted)}
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
              <div 
                className="bg-indigo-600 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, (weeklyStats.adsPosted / weeklyStats.adsTarget) * 100)}%` }}
              />
            </div>
            <p className="text-[9px] text-slate-400 italic">Target output: minimal 3 video iklan berbayar diposting per minggu.</p>
          </div>
        </div>

        {/* TIME FRAME CALENDAR RANGE CARD */}
        <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-md relative overflow-hidden flex flex-col justify-between">
          <div className="absolute bottom-0 right-0 -mb-4 -mr-4 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-slate-800 text-slate-200 rounded-lg">
                <Calendar className="w-4 h-4 text-indigo-400" />
              </span>
              <div>
                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block">Minggu Ini</span>
                <span className="text-xs font-black font-mono text-indigo-300">
                  {currentWeekRange.mondayStr} s.d {currentWeekRange.sundayStr}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-800 pt-3 flex items-center justify-between">
            <div>
              <span className="text-[8px] text-slate-450 uppercase font-bold block">Status Tim</span>
              <span className="text-xs font-black text-emerald-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Aktif Memproduksi
              </span>
            </div>
            <div className="text-right">
              <span className="text-[8px] text-slate-450 uppercase font-bold block">Total Tugas</span>
              <span className="text-xs font-mono font-black text-slate-200">
                {contentProductions.length} Item
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* FILTER & MODE TAB PANEL */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          
          {/* Tabs switch: Board or List */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-50 dark:bg-slate-950 rounded-xl w-fit">
            <button
              onClick={() => setActiveTab("board")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === "board"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
              }`}
            >
              <Layers className="w-3.5 h-3.5 inline mr-1.5" />
              Kanban Board
            </button>
            <button
              onClick={() => setActiveTab("list")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === "list"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
              }`}
            >
              <Clock className="w-3.5 h-3.5 inline mr-1.5" />
              Daftar / Timeline
            </button>
          </div>

          {/* Quick Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 w-full lg:w-auto">
            {/* Search Input */}
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none text-slate-400">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input
                type="text"
                placeholder="Cari konten..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            {/* Type Filter */}
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as any)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="All">Semua Tipe Konten</option>
              <option value="Reels">Instagram/TikTok Reels</option>
              <option value="Ads">Video Ads Promosi</option>
            </select>

            {/* Editor Filter */}
            <select
              value={filterEditor}
              onChange={(e) => setFilterEditor(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="All">Semua Konten Kreator</option>
              {teamMembers.map(m => (
                <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="All">Semua Status</option>
              {columns.map(col => (
                <option key={col.id} value={col.id}>{col.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* KANBAN BOARD VIEW */}
      {activeTab === "board" && (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3.5 items-start overflow-x-auto pb-4">
          {columns.map((column) => {
            const columnItems = filteredContents.filter(item => item.status === column.id);
            return (
              <div 
                key={column.id} 
                className="bg-slate-50 dark:bg-slate-950/45 border border-slate-200/60 dark:border-slate-850 rounded-2xl p-3 flex flex-col h-[550px] transition-all"
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, column.id)}
              >
                {/* Column Title */}
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200/50 dark:border-slate-800/50">
                  <span className={`text-[11px] font-black uppercase tracking-wider ${column.color}`}>
                    {column.label}
                  </span>
                  <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-black px-1.5 py-0.5 rounded-md">
                    {columnItems.length}
                  </span>
                </div>

                {/* Column Container */}
                <div className="flex-1 overflow-y-auto space-y-2.5 scrollbar-thin">
                  {columnItems.length === 0 ? (
                    <div className="h-full flex items-center justify-center p-4 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                      <span className="text-[10px] text-slate-400 font-bold text-center">Tarik atau taruh tugas di sini</span>
                    </div>
                  ) : (
                    columnItems.map((item) => {
                      const isOverdue = new Date(item.targetDate).getTime() < new Date().setHours(0,0,0,0) && item.status !== "Posted";
                      return (
                        <div
                          key={item.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, item.id)}
                          onClick={() => handleOpenEditModal(item)}
                          className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-3 rounded-xl shadow-xs hover:shadow-md transition-all cursor-grab active:cursor-grabbing border-l-3 border-l-indigo-500 select-none text-left"
                        >
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                            <span className={`text-[8px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-wider ${
                              item.type === "Reels" 
                                ? "bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400"
                                : "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400"
                            }`}>
                              {item.type}
                            </span>
                            
                            {item.status === "Posted" && (
                              <span className="text-[8px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1 py-0.5 rounded uppercase">
                                Posted
                              </span>
                            )}
                          </div>

                          <h5 className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 uppercase tracking-wide line-clamp-2">
                            {item.title}
                          </h5>

                          {item.notes && (
                            <p className="text-[9.5px] text-slate-400 mt-1 line-clamp-2">
                              {item.notes}
                            </p>
                          )}

                          <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-1">
                              <span className="w-4 h-4 rounded-full bg-slate-150 dark:bg-slate-800 text-[8px] font-black uppercase flex items-center justify-center text-slate-600 dark:text-slate-300">
                                {item.editorName ? item.editorName.substring(0, 2) : "UN"}
                              </span>
                              <span className="text-[9px] text-slate-500 font-bold truncate max-w-[60px]">
                                {item.editorName}
                              </span>
                            </div>

                            <span className={`text-[9px] font-mono font-black ${isOverdue ? "text-rose-500" : "text-slate-400"}`}>
                              {item.targetDate.split("-").slice(1).join("/")}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* LIST & TIMELINE VIEW */}
      {activeTab === "list" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-150 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 flex items-center justify-between">
            <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
              Timeline Jadwal Publikasi Konten
            </span>
          </div>

          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[9.5px] text-slate-400 font-black uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/10">
                <th className="py-3 px-4">Detail Konten / Judul</th>
                <th className="py-3 px-4">Tipe</th>
                <th className="py-3 px-4">Penanggung Jawab</th>
                <th className="py-3 px-4">Target Publikasi</th>
                <th className="py-3 px-4">Tanggal Posting</th>
                <th className="py-3 px-4">Status Produksi</th>
                <th className="py-3 px-4 text-center">Video Link</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
              {filteredContents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 px-4 text-center text-slate-400 font-bold">
                    Tidak ditemukan data tugas produksi konten.
                  </td>
                </tr>
              ) : (
                filteredContents.map((item) => {
                  const column = columns.find(c => c.id === item.status);
                  const isOverdue = new Date(item.targetDate).getTime() < new Date().setHours(0,0,0,0) && item.status !== "Posted";
                  return (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-850/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <span className="font-extrabold text-slate-800 dark:text-slate-200 uppercase block tracking-wide">
                          {item.title}
                        </span>
                        {item.notes && (
                          <span className="text-[10px] text-slate-400 mt-0.5 block line-clamp-1 italic">
                            "{item.notes}"
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`text-[9px] px-2 py-0.5 rounded font-black uppercase ${
                          item.type === "Reels" 
                            ? "bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400"
                            : "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400"
                        }`}>
                          {item.type}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 text-[8.5px] font-black uppercase flex items-center justify-center text-slate-600 dark:text-slate-300">
                            {item.editorName ? item.editorName.substring(0,2) : "UN"}
                          </span>
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            {item.editorName}
                          </span>
                        </div>
                      </td>
                      <td className={`py-3.5 px-4 font-mono font-bold ${isOverdue ? "text-rose-500 font-black" : "text-slate-600 dark:text-slate-350"}`}>
                        {item.targetDate} {isOverdue && <span className="text-[9px] font-black block text-rose-500">(OVERDUE)</span>}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-500 font-semibold">
                        {item.publishDate || "-"}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`text-[9px] px-2.5 py-0.5 rounded-full font-black uppercase ${
                          item.status === "Posted" 
                            ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-450"
                            : item.status === "Ready"
                            ? "bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-450"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}>
                          {column?.label || item.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {item.videoUrl ? (
                          <a 
                            href={item.videoUrl} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-extrabold"
                          >
                            Tonton <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-slate-405 font-medium">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => handleOpenEditModal(item)}
                          className="p-1.5 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors inline-block cursor-pointer"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL: ADD CONTENT PRODUCTION */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-scale-up">
            <div className="p-5 border-b border-slate-150 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-850 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-500" /> Tambah Tugas Konten Baru
              </h3>
              <button 
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateContent} className="p-5 space-y-4">
              {/* TITLE */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Judul / Ide Konten</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Review Rumah Type Emerald Cluster BEST"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* TIPE & TARGET DATE */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tipe Output</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="Reels">Reels Organik</option>
                    <option value="Ads">Video Ads Promosi</option>
                  </select>
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Target Publikasi</label>
                  <input
                    type="date"
                    required
                    value={newTargetDate}
                    onChange={(e) => setNewTargetDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* ASSIGNED EDITOR / TEAM */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Penanggung Jawab Konten</label>
                <select
                  value={newEditorId}
                  onChange={(e) => setNewEditorId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- Pilih Konten Kreator --</option>
                  {teamMembers.map(m => (
                    <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                  ))}
                </select>
              </div>

              {/* NOTES */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Brief / Catatan Kreatif</label>
                <textarea
                  rows={3}
                  placeholder="Isi brief konten, konsep editing, sound track atau call to action..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* BUTTONS */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-150 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-550 dark:text-slate-300 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs shadow-md shadow-indigo-150 dark:shadow-none cursor-pointer"
                >
                  Tambah Tugas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT & UPDATE CONTENT PRODUCTION */}
      {showEditModal && selectedContent && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-scale-up">
            <div className="p-5 border-b border-slate-150 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-850 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                <Edit className="w-4 h-4 text-indigo-500" /> Detail & Edit Tugas Konten
              </h3>
              <button 
                onClick={() => setShowEditModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateContent} className="p-5 space-y-4">
              {/* TITLE */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Judul / Ide Konten</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* STATUS PRODUKSI */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Alur Status Kerja</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-extrabold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  {columns.map(col => (
                    <option key={col.id} value={col.id}>{col.label}</option>
                  ))}
                </select>
              </div>

              {/* DYNAMIC FOR "POSTED" STATUS INPUUTS */}
              {editStatus === "Posted" && (
                <div className="bg-slate-50 dark:bg-slate-950/40 p-3 rounded-xl border border-slate-150 dark:border-slate-850 space-y-3">
                  <div className="space-y-1 text-left">
                    <label className="text-[9px] text-indigo-600 dark:text-indigo-400 uppercase font-black tracking-wider block">Link Video Posting (URL)</label>
                    <input
                      type="url"
                      placeholder="Contoh: https://instagram.com/reel/abc..."
                      value={editVideoUrl}
                      onChange={(e) => setEditVideoUrl(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-250 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="space-y-1 text-left">
                    <label className="text-[9px] text-indigo-600 dark:text-indigo-400 uppercase font-black tracking-wider block">Tanggal Posting / Upload</label>
                    <input
                      type="date"
                      value={editPublishDate || new Date().toISOString().split("T")[0]}
                      onChange={(e) => setEditPublishDate(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-250 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              )}

              {/* TIPE & TARGET DATE */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tipe Output</label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="Reels">Reels Organik</option>
                    <option value="Ads">Video Ads Promosi</option>
                  </select>
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Target Publikasi</label>
                  <input
                    type="date"
                    required
                    value={editTargetDate}
                    onChange={(e) => setEditTargetDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* ASSIGNED EDITOR / TEAM */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Penanggung Jawab Konten</label>
                <select
                  value={editEditorId}
                  onChange={(e) => setEditEditorId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- Pilih Konten Kreator --</option>
                  {teamMembers.map(m => (
                    <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                  ))}
                </select>
              </div>

              {/* NOTES */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Brief / Catatan Kreatif</label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* BUTTONS */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-150 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleDeleteContent(selectedContent.id)}
                  className="px-3 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 font-extrabold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus Tugas
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-550 dark:text-slate-300 font-bold rounded-xl text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs shadow-md shadow-indigo-150 dark:shadow-none cursor-pointer"
                  >
                    Simpan Perubahan
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: KPI TARGET CONFIGURATION */}
      {showKpiModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl animate-scale-up">
            <div className="p-5 border-b border-slate-150 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-850 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                <Target className="w-4 h-4 text-indigo-500" /> Konfigurasi KPI Kreatif
              </h3>
              <button 
                onClick={() => setShowKpiModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveKpis} className="p-5 space-y-4">
              <p className="text-[11px] text-slate-400">Tentukan target mingguan untuk dipantau di dashboard produksi konten.</p>

              {/* TARGET REELS */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Target Reels Mingguan (3-5)</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={kpiReels}
                  onChange={(e) => setKpiReels(parseInt(e.target.value) || 4)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* TARGET ADS */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Target Video Ads Mingguan</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={kpiAds}
                  onChange={(e) => setKpiAds(parseInt(e.target.value) || 3)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* BUTTONS */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-150 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowKpiModal(false)}
                  className="px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-550 dark:text-slate-300 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs shadow-md shadow-indigo-150 dark:shadow-none cursor-pointer"
                >
                  Simpan Target
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
