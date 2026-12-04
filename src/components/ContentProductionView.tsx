import React, { useState, useMemo, useEffect } from "react";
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
  ChevronLeft,
  ChevronRight,
  Filter,
  Copy,
  CheckSquare,
  Square,
  Flame,
  CheckCircle2,
  AlertCircle,
  Share2,
  Instagram,
  Youtube,
  Facebook,
  Eye,
  Columns
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

const getLocalDateString = (d: Date = new Date()) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

export const ContentProductionView: React.FC = () => {
  const { 
    contentProductions, 
    contentKpiTargets, 
    addContentProduction, 
    updateContentProduction, 
    deleteContentProduction, 
    updateContentKpiTargets,
    teamMembers,
    activeTeamMembers,
    currentUser,
    ensureContentProductionsLoaded
  } = useCRM();

  useEffect(() => {
    ensureContentProductionsLoaded();
  }, [ensureContentProductionsLoaded]);

  // Component states
  const [activeTab, setActiveTab] = useState<"board" | "list" | "calendar" | "kpi">("board");
  const [selectedWeekOffset, setSelectedWeekOffset] = useState(0);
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
  const [onlyMyContent, setOnlyMyContent] = useState(false);

  // Form states for adding new content
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<"Reels" | "Ads">("Reels");
  const [newTargetDate, setNewTargetDate] = useState(() => {
    return getLocalDateString();
  });
  const [newEditorId, setNewEditorId] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newPlatforms, setNewPlatforms] = useState<string[]>(["Instagram Reels"]);
  const [newCaption, setNewCaption] = useState("");
  const [newChecklist, setNewChecklist] = useState({
    script: false,
    filming: false,
    editing: false,
    thumbnail: false,
    caption: false
  });

  // Form states for editing content
  const [editTitle, setEditTitle] = useState("");
  const [editType, setEditType] = useState<"Reels" | "Ads">("Reels");
  const [editTargetDate, setEditTargetDate] = useState("");
  const [editStatus, setEditStatus] = useState<ContentProduction["status"]>("Ideation");
  const [editEditorId, setEditEditorId] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editVideoUrl, setEditVideoUrl] = useState("");
  const [editPublishDate, setEditPublishDate] = useState("");
  const [editPlatforms, setEditPlatforms] = useState<string[]>([]);
  const [editCaption, setEditCaption] = useState("");
  const [editChecklist, setEditChecklist] = useState({
    script: false,
    filming: false,
    editing: false,
    thumbnail: false,
    caption: false
  });

  // Copy copywriting caption confirmation state
  const [copyFeedback, setCopyFeedback] = useState(false);

  // Quick Inspect Sidebar Drawer (OPSI A)
  const [inspectedContent, setInspectedContent] = useState<ContentProduction | null>(null);
  const [inspectNotes, setInspectNotes] = useState("");
  const [inspectCaption, setInspectCaption] = useState("");

  // Zoomed field pop-up state
  const [zoomedField, setZoomedField] = useState<{ title: string; content: string; key: "notes" | "caption" } | null>(null);
  const [zoomedFeedback, setZoomedFeedback] = useState(false);

  // Sync Quick Inspect Local Text Area States
  React.useEffect(() => {
    if (inspectedContent) {
      setInspectNotes(inspectedContent.notes || "");
      setInspectCaption(inspectedContent.caption || "");
    }
  }, [inspectedContent?.id]);

  // Filtered Content
  const filteredContents = useMemo(() => {
    return contentProductions.filter(item => {
      const matchType = filterType === "All" || item.type === filterType;
      const matchEditor = filterEditor === "All" || item.editorId === filterEditor;
      const matchStatus = filterStatus === "All" || item.status === filterStatus;
      const matchSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (item.editorName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (item.notes || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (item.caption || "").toLowerCase().includes(searchQuery.toLowerCase());
      const matchOnlyMy = !onlyMyContent || item.editorId === currentUser?.id;
      return matchType && matchEditor && matchStatus && matchSearch && matchOnlyMy;
    });
  }, [contentProductions, filterType, filterEditor, filterStatus, searchQuery, onlyMyContent, currentUser]);

  const handleOpenInspect = (item: ContentProduction) => {
    setInspectedContent(item);
  };

  const handleUpdateInspectField = (updatedFields: Partial<ContentProduction>) => {
    if (!inspectedContent) return;
    const updated = {
      ...inspectedContent,
      ...updatedFields
    };
    updateContentProduction(updated);
    setInspectedContent(updated);
  };

  const handlePrevInspect = () => {
    if (!inspectedContent || filteredContents.length <= 1) return;
    if (inspectNotes !== inspectedContent.notes || inspectCaption !== inspectedContent.caption) {
      handleUpdateInspectField({ notes: inspectNotes, caption: inspectCaption });
    }
    const currentIndex = filteredContents.findIndex(item => item.id === inspectedContent.id);
    if (currentIndex === -1) return;
    const prevIndex = (currentIndex - 1 + filteredContents.length) % filteredContents.length;
    setInspectedContent(filteredContents[prevIndex]);
  };

  const handleNextInspect = () => {
    if (!inspectedContent || filteredContents.length <= 1) return;
    if (inspectNotes !== inspectedContent.notes || inspectCaption !== inspectedContent.caption) {
      handleUpdateInspectField({ notes: inspectNotes, caption: inspectCaption });
    }
    const currentIndex = filteredContents.findIndex(item => item.id === inspectedContent.id);
    if (currentIndex === -1) return;
    const nextIndex = (currentIndex + 1) % filteredContents.length;
    setInspectedContent(filteredContents[nextIndex]);
  };

  React.useEffect(() => {
    if (!inspectedContent) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === "TEXTAREA" || document.activeElement?.tagName === "INPUT") {
        return;
      }
      if (e.key === "ArrowLeft") {
        handlePrevInspect();
      } else if (e.key === "ArrowRight") {
        handleNextInspect();
      } else if (e.key === "Escape") {
        setInspectedContent(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [inspectedContent?.id, inspectNotes, inspectCaption, filteredContents]);

  // Calendar State
  const [currentCalendarDate, setCurrentCalendarDate] = useState(() => new Date());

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
      mondayStr: getLocalDateString(monday),
      sundayStr: getLocalDateString(sunday),
    };
  }, []);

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

  // Active Week Range based on selectedWeekOffset
  const activeWeekRange = useMemo(() => {
    const today = new Date();
    today.setDate(today.getDate() - selectedWeekOffset * 7);
    const day = today.getDay();
    const diff = today.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(today.setDate(diff));
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    return {
      start: monday,
      end: sunday,
      mondayStr: getLocalDateString(monday),
      sundayStr: getLocalDateString(sunday),
      label: selectedWeekOffset === 0 ? "Minggu Ini" : selectedWeekOffset === 1 ? "Minggu Lalu" : `${selectedWeekOffset} Minggu Lalu`
    };
  }, [selectedWeekOffset]);

  // Comprehensive Active Week Statistics for KPI Analysis
  const activeWeekStats = useMemo(() => {
    const startMs = activeWeekRange.start.getTime();
    const endMs = activeWeekRange.end.getTime();

    const weekItems = contentProductions.filter(item => {
      const dateToUse = (item.status === "Posted" && item.publishDate) ? item.publishDate : item.targetDate;
      if (!dateToUse) return false;
      const itemMs = new Date(dateToUse).getTime();
      return itemMs >= startMs && itemMs <= endMs;
    });

    const reelsPosted = weekItems.filter(item => item.type === "Reels" && item.status === "Posted").length;
    const adsPosted = weekItems.filter(item => item.type === "Ads" && item.status === "Posted").length;

    const reelsTarget = contentKpiTargets?.weeklyReelsTarget || 4;
    const adsTarget = contentKpiTargets?.weeklyAdsTarget || 3;

    // Editor statistics map
    const editorStatsMap: Record<string, { editorName: string; reelsCount: number; adsCount: number; totalPosted: number }> = {};
    
    teamMembers.forEach(m => {
      editorStatsMap[m.id] = { editorName: m.name, reelsCount: 0, adsCount: 0, totalPosted: 0 };
    });

    weekItems.forEach(item => {
      if (item.status === "Posted" && item.editorId) {
        if (!editorStatsMap[item.editorId]) {
          editorStatsMap[item.editorId] = { editorName: item.editorName || "Unknown", reelsCount: 0, adsCount: 0, totalPosted: 0 };
        }
        if (item.type === "Reels") {
          editorStatsMap[item.editorId].reelsCount += 1;
        } else if (item.type === "Ads") {
          editorStatsMap[item.editorId].adsCount += 1;
        }
        editorStatsMap[item.editorId].totalPosted += 1;
      }
    });

    // Platform statistics map
    const platformStatsMap: Record<string, number> = {};
    weekItems.forEach(item => {
      if (item.status === "Posted" && item.platforms) {
        item.platforms.forEach(p => {
          platformStatsMap[p] = (platformStatsMap[p] || 0) + 1;
        });
      }
    });

    return {
      weekItems,
      reelsPosted,
      adsPosted,
      reelsTarget,
      adsTarget,
      reelsPct: Math.min(100, Math.round((reelsPosted / reelsTarget) * 100)),
      adsPct: Math.min(100, Math.round((adsPosted / adsTarget) * 100)),
      editorStats: Object.values(editorStatsMap),
      platformStats: platformStatsMap
    };
  }, [contentProductions, activeWeekRange, contentKpiTargets, teamMembers]);

  // Kanban column definition
  const columns: { id: ContentProduction["status"]; label: string; color: string; bg: string; dot: string }[] = [
    { id: "Ideation", label: "Ideasi Konten", color: "text-slate-600 dark:text-slate-300", bg: "bg-slate-50 dark:bg-slate-900/40", dot: "bg-slate-400" },
    { id: "Scripting", label: "Scripting & Naskah", color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-50/20 dark:bg-amber-950/5", dot: "bg-amber-500" },
    { id: "Filming", label: "Syuting & Produksi", color: "text-indigo-600 dark:text-indigo-400", bg: "bg-indigo-50/20 dark:bg-indigo-950/5", dot: "bg-indigo-500" },
    { id: "Editing", label: "Penyuntingan (Editing)", color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-50/20 dark:bg-blue-950/5", dot: "bg-blue-500" },
    { id: "Ready", label: "Siap Posting (Ready)", color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-50/20 dark:bg-emerald-950/5", dot: "bg-emerald-500" },
    { id: "Posted", label: "Sudah Upload", color: "text-rose-600 dark:text-rose-400", bg: "bg-rose-50/20 dark:bg-rose-950/5", dot: "bg-rose-500" }
  ];

  // Platforms definition
  const platformOptions = [
    "Instagram Reels",
    "TikTok Reels",
    "YouTube Shorts",
    "Facebook Reels",
    "Meta Ads Facebook",
    "Meta Ads Instagram"
  ];

  // Helper for Checklist calculation
  const getChecklistStats = (item: ContentProduction) => {
    const list = item.checklist || { script: false, filming: false, editing: false, thumbnail: false, caption: false };
    const total = 5;
    const completed = Object.values(list).filter(Boolean).length;
    const percentage = Math.round((completed / total) * 100);
    return { completed, total, percentage };
  };

  // Drag and drop state
  const [activeDropCol, setActiveDropCol] = useState<ContentProduction["status"] | null>(null);

  // Calendar days generation
  const calendarDays = useMemo(() => {
    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth();
    
    // First day of current month
    const firstDayOfMonth = new Date(year, month, 1);
    // Day of the week of first day (0-6, where 0 is Sunday)
    const startDayOfWeek = firstDayOfMonth.getDay(); 
    
    // Total days in current month
    const totalDays = new Date(year, month + 1, 0).getDate();
    
    // Total days in previous month
    const prevMonthTotalDays = new Date(year, month, 0).getDate();
    
    const days = [];
    
    // Fill in previous month's trailing days
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthTotalDays - i);
      days.push({
        date: d,
        isCurrentMonth: false,
        dateString: getLocalDateString(d)
      });
    }
    
    // Fill in current month's days
    for (let i = 1; i <= totalDays; i++) {
      const d = new Date(year, month, i);
      days.push({
        date: d,
        isCurrentMonth: true,
        dateString: getLocalDateString(d)
      });
    }
    
    // Fill in next month's leading days to make complete 6-row grid (42 cells)
    const remainingCells = 42 - days.length;
    for (let i = 1; i <= remainingCells; i++) {
      const d = new Date(year, month + 1, i);
      days.push({
        date: d,
        isCurrentMonth: false,
        dateString: getLocalDateString(d)
      });
    }
    
    return days;
  }, [currentCalendarDate]);

  // Handle open add modal
  const handleOpenAddModal = () => {
    setNewTitle("");
    setNewType("Reels");
    setNewTargetDate(getLocalDateString());
    setNewEditorId(currentUser?.id || "");
    setNewNotes("");
    setNewPlatforms(["Instagram Reels"]);
    setNewCaption("");
    setNewChecklist({
      script: false,
      filming: false,
      editing: false,
      thumbnail: false,
      caption: false
    });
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
      notes: newNotes,
      platforms: newPlatforms,
      caption: newCaption,
      checklist: newChecklist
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
    setEditPlatforms(content.platforms || ["Instagram Reels"]);
    setEditCaption(content.caption || "");
    setEditChecklist(content.checklist || {
      script: false,
      filming: false,
      editing: false,
      thumbnail: false,
      caption: false
    });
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
      publishDate: editStatus === "Posted" ? (editPublishDate || getLocalDateString()) : undefined,
      platforms: editPlatforms,
      caption: editCaption,
      checklist: editChecklist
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

  const handleDragOver = (e: React.DragEvent, status: ContentProduction["status"]) => {
    e.preventDefault();
    if (activeDropCol !== status) {
      setActiveDropCol(status);
    }
  };

  const handleDrop = (e: React.DragEvent, targetStatus: ContentProduction["status"]) => {
    e.preventDefault();
    setActiveDropCol(null);
    const contentId = e.dataTransfer.getData("contentId");
    const item = contentProductions.find(c => c.id === contentId);
    if (item && item.status !== targetStatus) {
      updateContentProduction({
        ...item,
        status: targetStatus,
        publishDate: targetStatus === "Posted" ? (item.publishDate || getLocalDateString()) : item.publishDate
      });
    }
  };

  const handleDragStart = (e: React.DragEvent, contentId: string) => {
    e.dataTransfer.setData("contentId", contentId);
  };

  // Toggle checklist subtask inside Form Edit
  const toggleEditChecklistItem = (key: keyof typeof editChecklist) => {
    const updatedChecklist = {
      ...editChecklist,
      [key]: !editChecklist[key]
    };
    setEditChecklist(updatedChecklist);

    // If all checklist items are checked and status is not yet "Ready" or "Posted", offer visual hint
    const allChecked = Object.values(updatedChecklist).every(Boolean);
    if (allChecked && editStatus !== "Ready" && editStatus !== "Posted") {
      setEditStatus("Ready");
    }
  };

  // Copy caption helper
  const copyToClipboard = () => {
    if (!editCaption) return;
    navigator.clipboard.writeText(editCaption);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  // Get Brand Color of targeted platform
  const getPlatformIconStyle = (platform: string) => {
    if (platform.toLowerCase().includes("instagram")) {
      return { bg: "bg-pink-50 dark:bg-pink-950/20 text-pink-600 dark:text-pink-400 border-pink-100 dark:border-pink-900/30", label: "IG" };
    }
    if (platform.toLowerCase().includes("tiktok")) {
      return { bg: "bg-slate-900 text-white border-slate-850", label: "TT" };
    }
    if (platform.toLowerCase().includes("youtube")) {
      return { bg: "bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border-rose-100 dark:border-rose-900/30", label: "YT" };
    }
    if (platform.toLowerCase().includes("facebook") || platform.toLowerCase().includes("meta")) {
      return { bg: "bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/30", label: "FB" };
    }
    return { bg: "bg-slate-100 text-slate-700 border-slate-200", label: "SOC" };
  };

  // Render Calendar Planner
  const renderCalendarView = () => {
    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth();
    const monthNames = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];

    const prevMonth = () => {
      setCurrentCalendarDate(new Date(year, month - 1, 1));
    };

    const nextMonth = () => {
      setCurrentCalendarDate(new Date(year, month + 1, 1));
    };

    const todayMonth = () => {
      setCurrentCalendarDate(new Date());
    };

    const dayLabels = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs space-y-4 p-4">
        {/* Calendar Navigation Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <Calendar className="w-4 h-4" />
            </span>
            <div className="text-left">
              <h3 className="text-xs font-black text-slate-850 dark:text-slate-200 uppercase tracking-wider">
                Kalender Jadwal Posting Konten
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5 font-medium">
                Peta rencana publikasi harian dan visualisasi jadwal bulanan tim kreatif.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              onClick={prevMonth}
              className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 rotate-180" />
            </button>
            <button
              onClick={todayMonth}
              className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 rounded-xl text-xs font-extrabold transition-all cursor-pointer"
            >
              Hari Ini
            </button>
            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 min-w-[130px] text-center font-mono uppercase bg-slate-100 dark:bg-slate-950 py-1.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800">
              {monthNames[month]} {year}
            </span>
            <button
              onClick={nextMonth}
              className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Days of the Week Grid Header */}
        <div className="grid grid-cols-7 gap-1 text-center border-b border-slate-100 dark:border-slate-850 pb-2">
          {dayLabels.map((label, idx) => (
            <div key={label} className={`text-[9.5px] font-black uppercase tracking-widest ${idx === 0 || idx === 6 ? "text-rose-500" : "text-slate-400"}`}>
              {label}
            </div>
          ))}
        </div>

        {/* Calendar Grid Cells */}
        <div className="grid grid-cols-7 gap-1 bg-slate-50 dark:bg-slate-950/30 p-1 rounded-xl border border-slate-150 dark:border-slate-850">
          {calendarDays.map((cell, idx) => {
            const dayItems = filteredContents.filter(item => item.targetDate === cell.dateString);
            const isToday = cell.dateString === getLocalDateString();

            return (
              <div
                key={idx}
                className={`min-h-[110px] bg-white dark:bg-slate-900 border ${
                  isToday 
                    ? "border-indigo-500 ring-2 ring-indigo-500/15" 
                    : "border-slate-150 dark:border-slate-800/60"
                } p-2 rounded-lg flex flex-col justify-between group hover:shadow-md transition-all ${
                  cell.isCurrentMonth ? "" : "opacity-40"
                }`}
              >
                {/* Date number and add button */}
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] font-black font-mono px-1.5 py-0.5 rounded-md ${
                    isToday 
                      ? "bg-indigo-600 text-white font-extrabold" 
                      : cell.isCurrentMonth
                      ? "text-slate-700 dark:text-slate-300"
                      : "text-slate-400"
                  }`}>
                    {cell.date.getDate()}
                  </span>
                  
                  <button
                    onClick={() => {
                      setNewTargetDate(cell.dateString);
                      setNewTitle("");
                      setNewType("Reels");
                      setNewEditorId(currentUser?.id || "");
                      setNewNotes("");
                      setNewPlatforms(["Instagram Reels"]);
                      setNewCaption("");
                      setNewChecklist({
                        script: false,
                        filming: false,
                        editing: false,
                        thumbnail: false,
                        caption: false
                      });
                      setShowAddModal(true);
                    }}
                    className="p-0.5 text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                    title="Buat Konten di tanggal ini"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Day content items list */}
                <div className="flex-1 mt-1.5 space-y-1 overflow-y-auto max-h-[85px] scrollbar-none pr-0.5 text-left">
                  {dayItems.map(item => {
                    const statusColors: Record<ContentProduction["status"], string> = {
                      Ideation: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200/60",
                      Scripting: "bg-amber-50 text-amber-700 dark:bg-amber-950/20 dark:text-amber-400 border-amber-200/50",
                      Filming: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/20 dark:text-indigo-400 border-indigo-200/50",
                      Editing: "bg-blue-50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400 border-blue-200/50",
                      Ready: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400 border-emerald-200/50",
                      Posted: "bg-rose-50 text-rose-700 dark:bg-rose-950/20 dark:text-rose-400 border-rose-200/50"
                    };

                    return (
                      <div
                        key={item.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenInspect(item);
                        }}
                        className={`text-[9px] px-1.5 py-0.5 rounded border leading-snug cursor-pointer hover:scale-[1.02] transition-transform truncate font-extrabold uppercase tracking-wide ${
                          statusColors[item.status] || "bg-slate-100 text-slate-800"
                        }`}
                        title={`${item.title} (${item.status})`}
                      >
                        {item.type === "Reels" ? "🎬 " : "📢 "}
                        {item.title}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Render KPI Performance View
  const renderKpiView = () => {
    return (
      <div className="space-y-6 text-left">
        {/* KPI HEADER & WEEK SELECTOR BAR */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <span className="p-2.5 bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400 rounded-2xl border border-pink-100 dark:border-pink-900/40">
                <Target className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-850 dark:text-slate-100 uppercase tracking-wider">
                  Matriks Evaluasi Pencapaian KPI Konten
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 font-medium">
                  Monitoring rasio ketercapaian target mingguan tim kreatif, performa per editor, dan distribusi platform.
                </p>
              </div>
            </div>

            {/* Week Offset Selector */}
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-2xl border border-slate-200 dark:border-slate-800 self-start md:self-auto">
              {[
                { offset: 0, label: "Minggu Ini" },
                { offset: 1, label: "1 Mgg Lalu" },
                { offset: 2, label: "2 Mgg Lalu" },
                { offset: 3, label: "3 Mgg Lalu" }
              ].map((item) => (
                <button
                  key={item.offset}
                  onClick={() => setSelectedWeekOffset(item.offset)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    selectedWeekOffset === item.offset
                      ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs border border-slate-200/60 dark:border-slate-700"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-500">
            <div className="flex items-center gap-2">
              <span className="text-slate-400 uppercase tracking-wider text-[10px]">Periode Evaluasi:</span>
              <span className="font-mono text-indigo-600 dark:text-indigo-400 font-extrabold bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 rounded-lg border border-indigo-100 dark:border-indigo-900/40">
                {activeWeekRange.mondayStr} s/d {activeWeekRange.sundayStr}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {currentUser && ["Admin", "Manager", "Owner"].includes(currentUser.role) && (
                <button
                  onClick={() => setShowKpiModal(true)}
                  className="px-3 py-1 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 transition-all cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Ubah Target KPI</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 3 BENTO SUMMARY KPI CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* REELS KPI METRIC */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3 relative overflow-hidden">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-widest text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-950/40 px-2.5 py-1 rounded-lg">
                Reels (Organik)
              </span>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                activeWeekStats.reelsPosted >= activeWeekStats.reelsTarget 
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : activeWeekStats.reelsPosted >= 3
                  ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
              }`}>
                {activeWeekStats.reelsPosted >= activeWeekStats.reelsTarget ? "Tercapai 100%" : activeWeekStats.reelsPosted >= 3 ? "On Track" : "Perlu Output"}
              </span>
            </div>

            <div className="flex items-baseline justify-between pt-1">
              <div>
                <div className="text-3xl font-black text-slate-850 dark:text-slate-100">
                  {activeWeekStats.reelsPosted} <span className="text-sm font-bold text-slate-400">/ {activeWeekStats.reelsTarget} video</span>
                </div>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">Target mingguan: 3-5 Reels</p>
              </div>
              <div className="text-right">
                <span className="text-2xl font-black font-mono text-pink-600 dark:text-pink-400">
                  {activeWeekStats.reelsPct}%
                </span>
                <span className="text-[9px] text-slate-400 block uppercase font-bold">Pencapaian</span>
              </div>
            </div>

            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
              <div 
                className="bg-gradient-to-r from-pink-500 to-indigo-600 h-full rounded-full transition-all duration-500" 
                style={{ width: `${activeWeekStats.reelsPct}%` }}
              />
            </div>
          </div>

          {/* ADS KPI METRIC */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3 relative overflow-hidden">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 rounded-lg">
                Video Ads (Iklan)
              </span>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                activeWeekStats.adsPosted >= activeWeekStats.adsTarget 
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
              }`}>
                {activeWeekStats.adsPosted >= activeWeekStats.adsTarget ? "Tercapai 100%" : "Perlu Output"}
              </span>
            </div>

            <div className="flex items-baseline justify-between pt-1">
              <div>
                <div className="text-3xl font-black text-slate-850 dark:text-slate-100">
                  {activeWeekStats.adsPosted} <span className="text-sm font-bold text-slate-400">/ {activeWeekStats.adsTarget} video</span>
                </div>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">Target mingguan: min {activeWeekStats.adsTarget} Ads</p>
              </div>
              <div className="text-right">
                <span className="text-2xl font-black font-mono text-indigo-600 dark:text-indigo-400">
                  {activeWeekStats.adsPct}%
                </span>
                <span className="text-[9px] text-slate-400 block uppercase font-bold">Pencapaian</span>
              </div>
            </div>

            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
              <div 
                className="bg-indigo-600 h-full rounded-full transition-all duration-500" 
                style={{ width: `${activeWeekStats.adsPct}%` }}
              />
            </div>
          </div>

          {/* TOTAL CONTENT METRIC */}
          <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-md space-y-3 relative overflow-hidden flex flex-col justify-between">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase tracking-widest text-indigo-300 bg-slate-800 px-2.5 py-1 rounded-lg">
                Total Konten Dipublikasi
              </span>
              <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
            </div>

            <div className="pt-1">
              <div className="text-3xl font-black font-mono text-slate-100">
                {activeWeekStats.reelsPosted + activeWeekStats.adsPosted} <span className="text-xs font-sans text-slate-400">Video Finished</span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium mt-1">
                Dari total {activeWeekStats.weekItems.length} draf tugas yang dijadwalkan pada periode {activeWeekRange.label}.
              </p>
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-300">
              <span>Status Produksi Tim:</span>
              <span className="text-emerald-400 font-black">
                {activeWeekStats.reelsPosted + activeWeekStats.adsPosted >= 5 ? "🔥 Produktivitas Tinggi" : "⚡ Berjalan Normal"}
              </span>
            </div>
          </div>
        </div>

        {/* TEAM MEMBER KPI BREAKDOWN TABLE */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-150 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                Pencapaian KPI Konten Per Kreator / Editor Tim ({activeWeekRange.label})
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[9.5px] text-slate-400 font-black uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/10">
                  <th className="py-3 px-4">Nama Editor / Kreator</th>
                  <th className="py-3 px-4 text-center">Reels Uploaded</th>
                  <th className="py-3 px-4 text-center">Ads Uploaded</th>
                  <th className="py-3 px-4 text-center">Total Output Video</th>
                  <th className="py-3 px-4">Status Kontribusi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                {activeWeekStats.editorStats.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                      Belum ada data tim editor.
                    </td>
                  </tr>
                ) : (
                  activeWeekStats.editorStats.map((editor, idx) => {
                    return (
                      <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-850/40 transition-colors">
                        <td className="py-3 px-4 font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-[10px] font-black flex items-center justify-center border border-indigo-100 dark:border-indigo-900/40">
                            {editor.editorName.substring(0, 2).toUpperCase()}
                          </span>
                          <span>{editor.editorName}</span>
                        </td>
                        <td className="py-3 px-4 text-center font-bold font-mono text-pink-600 dark:text-pink-400">
                          {editor.reelsCount} Reels
                        </td>
                        <td className="py-3 px-4 text-center font-bold font-mono text-indigo-600 dark:text-indigo-400">
                          {editor.adsCount} Ads
                        </td>
                        <td className="py-3 px-4 text-center font-black font-mono text-slate-800 dark:text-slate-100">
                          {editor.totalPosted} Video
                        </td>
                        <td className="py-3 px-4">
                          {editor.totalPosted >= 3 ? (
                            <span className="text-[9.5px] font-extrabold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300 px-2 py-0.5 rounded-md border border-emerald-200/50">
                              ✓ Kontributor Aktif (Sangat Baik)
                            </span>
                          ) : editor.totalPosted > 0 ? (
                            <span className="text-[9.5px] font-extrabold text-blue-700 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-300 px-2 py-0.5 rounded-md border border-blue-200/50">
                              On-Progress ({editor.totalPosted} Video)
                            </span>
                          ) : (
                            <span className="text-[9.5px] font-extrabold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                              Belum Ada Upload Minggu Ini
                            </span>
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

        {/* PLATFORM DISTRIBUTION & PUBLISHED CONTENT LIST */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* PLATFORM BREAKDOWN CARD */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <Share2 className="w-4 h-4 text-indigo-500" />
              <span>Distribusi Channel Platform</span>
            </h4>
            
            <div className="space-y-2 pt-1">
              {platformOptions.map((plat) => {
                const count = activeWeekStats.platformStats[plat] || 0;
                const style = getPlatformIconStyle(plat);

                return (
                  <div key={plat} className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-850">
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase font-mono ${style.bg}`}>
                      {plat}
                    </span>
                    <span className="text-xs font-black font-mono text-slate-800 dark:text-slate-200">
                      {count} Video
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* LIST OF PUBLISHED CONTENT THIS WEEK */}
          <div className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>Rincian Konten Berhasil Diupload ({activeWeekRange.label})</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                {activeWeekStats.weekItems.filter(i => i.status === "Posted").length} Uploaded
              </span>
            </h4>

            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {activeWeekStats.weekItems.filter(i => i.status === "Posted").length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs italic bg-slate-50 dark:bg-slate-950/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                  Belum ada konten yang berstatus "Posted" pada {activeWeekRange.label}.
                </div>
              ) : (
                activeWeekStats.weekItems.filter(i => i.status === "Posted").map((item) => (
                  <div key={item.id} className="p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-850 rounded-2xl flex items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded ${
                          item.type === "Reels" ? "bg-pink-50 text-pink-600 dark:bg-pink-950/40 dark:text-pink-400" : "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400"
                        }`}>
                          {item.type}
                        </span>
                        <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                          {item.title}
                        </h5>
                      </div>
                      <div className="flex items-center gap-3 text-[10px] text-slate-400 font-medium">
                        <span>Editor: <strong>{item.editorName}</strong></span>
                        <span>•</span>
                        <span>Tgl Posting: {item.publishDate || item.targetDate}</span>
                      </div>
                    </div>

                    {item.videoUrl ? (
                      <a
                        href={item.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Link Video</span>
                      </a>
                    ) : (
                      <span className="text-[10px] text-slate-400 italic shrink-0">Tidak ada URL</span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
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
              className="p-2 sm:px-3 sm:py-2 bg-white dark:bg-slate-900 hover:bg-slate-50 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
            >
              <Settings2 className="w-4 h-4 text-slate-500" />
              <span className="hidden sm:inline">Set Target KPI</span>
            </button>
          )}

          <button
            onClick={handleOpenAddModal}
            className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md shadow-indigo-200 dark:shadow-none transition-all cursor-pointer"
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
            <div className="space-y-1 text-left">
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
            <div className="flex items-center justify-between pt-1">
              <p className="text-[9px] text-slate-450 font-medium italic text-left">Target output: 3-5 video Reels per minggu untuk organik branding.</p>
              <button
                onClick={() => setActiveTab("kpi")}
                className="text-[9.5px] font-extrabold text-pink-600 dark:text-pink-400 hover:underline cursor-pointer shrink-0 ml-1"
              >
                Detail KPI →
              </button>
            </div>
          </div>
        </div>

        {/* ADS GOAL CARD */}
        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-2 -mr-2 w-24 h-24 bg-gradient-to-tr from-indigo-500/10 to-blue-500/10 rounded-full blur-xl" />
          <div className="flex items-start justify-between">
            <div className="space-y-1 text-left">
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
            <div className="flex items-center justify-between pt-1">
              <p className="text-[9px] text-slate-450 font-medium italic text-left">Target output: minimal 3 video iklan berbayar diposting per minggu.</p>
              <button
                onClick={() => setActiveTab("kpi")}
                className="text-[9.5px] font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer shrink-0 ml-1"
              >
                Detail KPI →
              </button>
            </div>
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
              <div className="text-left">
                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block">Minggu Ini</span>
                <span className="text-xs font-black font-mono text-indigo-300">
                  {currentWeekRange.mondayStr} s.d {currentWeekRange.sundayStr}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-800 pt-3 flex items-center justify-between">
            <div className="text-left">
              <span className="text-[8px] text-slate-400 uppercase font-bold block">Status Tim</span>
              <span className="text-xs font-black text-emerald-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                Aktif Memproduksi
              </span>
            </div>
            <div className="text-right">
              <span className="text-[8px] text-slate-400 uppercase font-bold block">Total Tugas</span>
              <span className="text-xs font-mono font-black text-slate-200">
                {contentProductions.length} Item
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* FILTER & MODE TAB PANEL */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          
          {/* Tabs switch: Board, List, Calendar */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-50 dark:bg-slate-950 rounded-xl w-fit">
            <button
              onClick={() => setActiveTab("board")}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                activeTab === "board"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Kanban Board</span>
            </button>
            <button
              onClick={() => setActiveTab("list")}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                activeTab === "list"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Timeline / List</span>
            </button>
            <button
              onClick={() => setActiveTab("calendar")}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                activeTab === "calendar"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Kalender Posting</span>
            </button>
            <button
              onClick={() => setActiveTab("kpi")}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                activeTab === "kpi"
                  ? "bg-white dark:bg-slate-900 text-pink-600 dark:text-pink-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
              }`}
            >
              <Target className="w-3.5 h-3.5 text-pink-500" />
              <span>Target & KPI Mingguan</span>
            </button>
          </div>

          {/* Quick Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 w-full lg:w-auto">
            {/* My Tasks toggle */}
            <button
              type="button"
              onClick={() => setOnlyMyContent(prev => !prev)}
              className={`px-2.5 py-1.5 border rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                onlyMyContent 
                  ? "bg-indigo-600 border-indigo-600 text-white" 
                  : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{onlyMyContent ? "Tugas Saya Saja" : "Semua Tugas"}</span>
            </button>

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
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="All">Semua Tipe Konten</option>
              <option value="Reels">Instagram/TikTok Reels</option>
              <option value="Ads">Video Ads Promosi</option>
            </select>

            {/* Editor Filter */}
            <select
              value={filterEditor}
              disabled={onlyMyContent}
              onChange={(e) => setFilterEditor(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer disabled:opacity-50"
            >
              <option value="All">Semua Kreator</option>
              {activeTeamMembers.map(m => (
                <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="All">Semua Status</option>
              {columns.map(col => (
                <option key={col.id} value={col.id}>{col.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* MAIN VIEW CONTENTS CONTAINER */}
      <div className="mt-6">
        <div className="w-full min-w-0">
            {/* KANBAN BOARD VIEW */}
            {activeTab === "board" && (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3.5 items-start overflow-x-auto pb-4 outline-none">
          {columns.map((column) => {
            const columnItems = filteredContents.filter(item => item.status === column.id);
            const isOver = activeDropCol === column.id;

            return (
              <div 
                key={column.id} 
                className={`border rounded-2xl p-3.5 flex flex-col h-[580px] transition-all duration-200 ${column.bg} ${
                  isOver 
                    ? "border-indigo-500 ring-2 ring-indigo-500/10 bg-indigo-50/5 scale-[1.01]" 
                    : "border-slate-200/60 dark:border-slate-850"
                }`}
                onDragOver={(e) => handleDragOver(e, column.id)}
                onDrop={(e) => handleDrop(e, column.id)}
              >
                {/* Column Title */}
                <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-200/50 dark:border-slate-800/50">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`w-2 h-2 rounded-full ${column.dot}`} />
                    <span className={`text-[10.5px] font-black uppercase tracking-wider ${column.color} truncate`}>
                      {column.label}
                    </span>
                  </div>
                  <span className="text-[10px] bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-extrabold px-2 py-0.5 rounded-full font-mono">
                    {columnItems.length}
                  </span>
                </div>

                {/* Column Container */}
                <div className="flex-1 overflow-y-auto space-y-3.5 scrollbar-thin pr-0.5">
                  {columnItems.length === 0 ? (
                    <div className="h-36 flex flex-col items-center justify-center p-4 border border-dashed border-slate-200 dark:border-slate-800/80 rounded-xl bg-white/40 dark:bg-transparent">
                      <span className="text-[10px] text-slate-400 font-bold text-center">Tarik tugas ke sini</span>
                    </div>
                  ) : (
                    columnItems.map((item) => {
                      const isOverdue = new Date(item.targetDate).getTime() < new Date().setHours(0,0,0,0) && item.status !== "Posted";
                      const checklistStats = getChecklistStats(item);

                      return (
                        <div
                          key={item.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, item.id)}
                          onClick={() => handleOpenInspect(item)}
                          className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-3.5 rounded-2xl shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-slate-750 transition-all cursor-grab active:cursor-grabbing border-l-[3.5px] border-l-indigo-500 relative overflow-hidden select-none text-left space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className={`text-[8px] px-2 py-0.5 rounded-md font-black uppercase tracking-wider ${
                              item.type === "Reels" 
                                ? "bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400"
                                : "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400"
                            }`}>
                              {item.type}
                            </span>
                            
                            {item.status === "Posted" ? (
                              <span className="text-[8px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded uppercase">
                                Posted
                              </span>
                            ) : isOverdue ? (
                              <span className="text-[8px] font-black text-rose-500 bg-rose-50 dark:bg-rose-950/30 px-1.5 py-0.5 rounded uppercase flex items-center gap-0.5 animate-pulse">
                                <AlertCircle className="w-2.5 h-2.5" /> Overdue
                              </span>
                            ) : null}
                          </div>

                          <h5 className="text-[11.5px] font-extrabold text-slate-800 dark:text-slate-150 uppercase tracking-wide line-clamp-2">
                            {item.title}
                          </h5>

                          {/* Social Target Platform Badges */}
                          {item.platforms && item.platforms.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {item.platforms.slice(0, 3).map((plat) => {
                                const style = getPlatformIconStyle(plat);
                                return (
                                  <span key={plat} className={`text-[8px] font-bold px-1 py-0.5 rounded border uppercase font-mono tracking-tighter ${style.bg}`}>
                                    {style.label}
                                  </span>
                                );
                              })}
                              {item.platforms.length > 3 && (
                                <span className="text-[8px] font-bold px-1 bg-slate-100 text-slate-500 rounded border border-slate-200">
                                  +{item.platforms.length - 3}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Interactive Subtask Checklist Mini Tracker */}
                          <div className="space-y-1 bg-slate-50 dark:bg-slate-950/40 p-2 rounded-xl border border-slate-100 dark:border-slate-850">
                            <div className="flex justify-between items-center text-[9px] font-bold text-slate-400">
                              <span className="flex items-center gap-1">
                                <CheckSquare className="w-3 h-3 text-indigo-500" />
                                <span>Checklist</span>
                              </span>
                              <span>{checklistStats.completed}/{checklistStats.total} ({checklistStats.percentage}%)</span>
                            </div>
                            <div className="w-full bg-slate-200 dark:bg-slate-800 h-1 rounded-full overflow-hidden">
                              <div className="bg-indigo-600 h-full rounded-full" style={{ width: `${checklistStats.percentage}%` }} />
                            </div>
                          </div>

                          {item.notes && (
                            <p className="text-[9.5px] text-slate-400 mt-1 line-clamp-1 italic">
                              "{item.notes}"
                            </p>
                          )}

                           <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="w-4.5 h-4.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-[8.5px] font-black uppercase flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0 shadow-xs border border-indigo-100/50">
                                {item.editorName ? item.editorName.substring(0, 2) : "UN"}
                              </span>
                              <span className="text-[9.5px] text-slate-500 dark:text-slate-400 font-extrabold truncate max-w-[70px]">
                                {item.editorName}
                              </span>
                            </div>

                            <span className={`text-[9.5px] font-mono font-bold shrink-0 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-950 text-slate-400 ${isOverdue ? "text-rose-500 bg-rose-50/50 dark:bg-rose-950/20 font-black" : ""}`}>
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
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs text-left">
          <div className="p-4 border-b border-slate-150 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 flex items-center justify-between">
            <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
              Timeline Jadwal Publikasi Konten
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[9.5px] text-slate-400 font-black uppercase tracking-wider bg-slate-50/50 dark:bg-slate-950/10">
                  <th className="py-3 px-4">Detail Konten / Judul</th>
                  <th className="py-3 px-4">Tipe</th>
                  <th className="py-3 px-4">Platform Target</th>
                  <th className="py-3 px-4">Penanggung Jawab</th>
                  <th className="py-3 px-4">Checklist</th>
                  <th className="py-3 px-4">Target Publikasi</th>
                  <th className="py-3 px-4">Tanggal Posting</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-center">Video Link</th>
                  <th className="py-3 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                {filteredContents.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 px-4 text-center text-slate-400 font-bold">
                      Tidak ditemukan data tugas produksi konten.
                    </td>
                  </tr>
                ) : (
                  filteredContents.map((item) => {
                    const column = columns.find(c => c.id === item.status);
                    const isOverdue = new Date(item.targetDate).getTime() < new Date().setHours(0,0,0,0) && item.status !== "Posted";
                    const checklistStats = getChecklistStats(item);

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
                          <span className={`text-[9px] px-2.5 py-0.5 rounded font-black uppercase ${
                            item.type === "Reels" 
                              ? "bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-400"
                              : "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400"
                          }`}>
                            {item.type}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1 max-w-[150px]">
                            {item.platforms && item.platforms.length > 0 ? (
                              item.platforms.map(p => {
                                const st = getPlatformIconStyle(p);
                                return (
                                  <span key={p} className={`text-[8px] font-bold px-1 py-0.5 rounded border uppercase font-mono ${st.bg}`}>
                                    {st.label}
                                  </span>
                                );
                              })
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </div>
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
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold font-mono text-slate-600 dark:text-slate-400">
                              {checklistStats.completed}/{checklistStats.total}
                            </span>
                            <div className="w-16 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-indigo-600 h-full rounded-full" style={{ width: `${checklistStats.percentage}%` }} />
                            </div>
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
                              className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-extrabold cursor-pointer"
                            >
                              Tonton <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-slate-400 font-medium">-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleOpenInspect(item)}
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors inline-block cursor-pointer"
                              title="Evaluasi Instan / Quick Inspect"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleOpenEditModal(item)}
                              className="p-1.5 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors inline-block cursor-pointer"
                              title="Edit Detail Lengkap"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CALENDAR VIEW */}
      {activeTab === "calendar" && renderCalendarView()}

      {/* KPI PERFORMANCE VIEW */}
      {activeTab === "kpi" && renderKpiView()}
        </div>
      </div>

      {/* MODAL: ADD CONTENT PRODUCTION */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-scale-up">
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

            <form onSubmit={handleCreateContent} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto text-left">
              {/* TITLE */}
              <div className="space-y-1">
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
                <div className="space-y-1">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tipe Output</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="Reels">Reels Organik</option>
                    <option value="Ads">Video Ads Promosi</option>
                  </select>
                </div>

                <div className="space-y-1">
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

              {/* SOCIAL PLATFORMS */}
              <div className="space-y-1">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block mb-1">Pilih Platform Target</label>
                <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-950/40 p-3 rounded-xl border border-slate-150 dark:border-slate-850">
                  {platformOptions.map(plat => {
                    const selected = newPlatforms.includes(plat);
                    return (
                      <label key={plat} className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => {
                            if (selected) {
                              setNewPlatforms(newPlatforms.filter(p => p !== plat));
                            } else {
                              setNewPlatforms([...newPlatforms, plat]);
                            }
                          }}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>{plat}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* ASSIGNED EDITOR / TEAM */}
              <div className="space-y-1">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Penanggung Jawab Konten</label>
                <select
                  value={newEditorId}
                  onChange={(e) => setNewEditorId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="">-- Pilih Konten Kreator --</option>
                  {activeTeamMembers.map(m => (
                    <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                  ))}
                </select>
              </div>

              {/* NOTES */}
              <div className="space-y-1">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Brief / Catatan Kreatif</label>
                <textarea
                  rows={2}
                  placeholder="Isi brief konten, konsep editing, sound track atau call to action..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* CAPTION TEXT AREA */}
              <div className="space-y-1">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Draft Copywriting Caption</label>
                <textarea
                  rows={2}
                  placeholder="Ketik draf takarir / caption media sosial di sini agar siap dipakai..."
                  value={newCaption}
                  onChange={(e) => setNewCaption(e.target.value)}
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-scale-up">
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

            <form onSubmit={handleUpdateContent} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto text-left">
              {/* TITLE */}
              <div className="space-y-1">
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
              <div className="space-y-1">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Alur Status Kerja</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-extrabold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  {columns.map(col => (
                    <option key={col.id} value={col.id}>{col.label}</option>
                  ))}
                </select>
              </div>

              {/* DYNAMIC CHECKLIST PROGRESS */}
              <div className="space-y-2 bg-slate-50 dark:bg-slate-950/40 p-3.5 rounded-2xl border border-slate-150 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400 uppercase font-black tracking-wider flex items-center gap-1.5">
                    <CheckSquare className="w-4 h-4" /> Checklist Progres Produksi
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    {Object.values(editChecklist).filter(Boolean).length} / 5 Langkah
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5">
                  <button
                    type="button"
                    onClick={() => toggleEditChecklistItem("script")}
                    className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all text-left ${
                      editChecklist.script 
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/20 dark:border-emerald-900/40 dark:text-emerald-400" 
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                    }`}
                  >
                    {editChecklist.script ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Square className="w-4 h-4 text-slate-400 shrink-0" />}
                    <span>1. Naskah Selesai (Script)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleEditChecklistItem("filming")}
                    className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all text-left ${
                      editChecklist.filming 
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/20 dark:border-emerald-900/40 dark:text-emerald-400" 
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                    }`}
                  >
                    {editChecklist.filming ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Square className="w-4 h-4 text-slate-400 shrink-0" />}
                    <span>2. Syuting Selesai (Filming)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleEditChecklistItem("editing")}
                    className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all text-left ${
                      editChecklist.editing 
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/20 dark:border-emerald-900/40 dark:text-emerald-400" 
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                    }`}
                  >
                    {editChecklist.editing ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Square className="w-4 h-4 text-slate-400 shrink-0" />}
                    <span>3. Editing & Rendering</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleEditChecklistItem("thumbnail")}
                    className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all text-left ${
                      editChecklist.thumbnail 
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/20 dark:border-emerald-900/40 dark:text-emerald-400" 
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                    }`}
                  >
                    {editChecklist.thumbnail ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Square className="w-4 h-4 text-slate-400 shrink-0" />}
                    <span>4. Thumbnail / Cover Siap</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleEditChecklistItem("caption")}
                    className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all text-left sm:col-span-2 ${
                      editChecklist.caption 
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/20 dark:border-emerald-900/40 dark:text-emerald-400" 
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                    }`}
                  >
                    {editChecklist.caption ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <Square className="w-4 h-4 text-slate-400 shrink-0" />}
                    <span>5. Caption Copywriting / Takarir Siap</span>
                  </button>
                </div>
              </div>

              {/* DYNAMIC FOR "POSTED" STATUS INPUTS */}
              {editStatus === "Posted" && (
                <div className="bg-slate-50 dark:bg-slate-950/40 p-3.5 rounded-2xl border border-slate-150 dark:border-slate-850 space-y-3">
                  <div className="space-y-1">
                    <label className="text-[9px] text-indigo-600 dark:text-indigo-400 uppercase font-black tracking-wider block">Link Video Posting (URL)</label>
                    <input
                      type="url"
                      placeholder="Contoh: https://instagram.com/reel/abc..."
                      value={editVideoUrl}
                      onChange={(e) => setEditVideoUrl(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-250 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] text-indigo-600 dark:text-indigo-400 uppercase font-black tracking-wider block">Tanggal Posting / Upload</label>
                    <input
                      type="date"
                      value={editPublishDate || getLocalDateString()}
                      onChange={(e) => setEditPublishDate(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-250 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              )}

              {/* TIPE & TARGET DATE */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tipe Output</label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                  >
                    <option value="Reels">Reels Organik</option>
                    <option value="Ads">Video Ads Promosi</option>
                  </select>
                </div>

                <div className="space-y-1">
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

              {/* SOCIAL PLATFORMS */}
              <div className="space-y-1">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block mb-1">Pilih Platform Target</label>
                <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-950/40 p-3 rounded-xl border border-slate-150 dark:border-slate-850">
                  {platformOptions.map(plat => {
                    const selected = editPlatforms.includes(plat);
                    return (
                      <label key={plat} className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => {
                            if (selected) {
                              setEditPlatforms(editPlatforms.filter(p => p !== plat));
                            } else {
                              setEditPlatforms([...editPlatforms, plat]);
                            }
                          }}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>{plat}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* ASSIGNED EDITOR / TEAM */}
              <div className="space-y-1">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Penanggung Jawab Konten</label>
                <select
                  value={editEditorId}
                  onChange={(e) => setEditEditorId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="">-- Pilih Konten Kreator --</option>
                  {activeTeamMembers.map(m => (
                    <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                  ))}
                </select>
              </div>

              {/* NOTES */}
              <div className="space-y-1">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Brief / Catatan Kreatif</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              {/* CAPTION COPYWRITING EDITOR & COPY HELPER */}
              <div className="space-y-2 bg-slate-50 dark:bg-slate-950/40 p-3 rounded-2xl border border-slate-150 dark:border-slate-850">
                <div className="flex items-center justify-between">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Takarir / Caption Copywriting</label>
                  {editCaption && (
                    <button
                      type="button"
                      onClick={copyToClipboard}
                      className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 text-[10px] font-black rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                    >
                      {copyFeedback ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="text-emerald-500">Berhasil Disalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Caption</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <textarea
                  rows={3}
                  placeholder="Isi caption copywriting media sosial yang menarik di sini..."
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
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

      {/* QUICK CAROUSEL MODAL (OPSI 3: EVALUASI BERANTAI) */}
      <AnimatePresence>
        {inspectedContent && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-50 flex items-center justify-center p-4">
            {/* Backdrop Click */}
            <div 
              className="absolute inset-0 cursor-default" 
              onClick={() => {
                if (inspectNotes !== inspectedContent.notes || inspectCaption !== inspectedContent.caption) {
                  handleUpdateInspectField({ notes: inspectNotes, caption: inspectCaption });
                }
                setInspectedContent(null);
              }} 
            />

            {/* Modal Box */}
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl shadow-2xl flex flex-col h-[85vh] max-h-[750px] overflow-hidden text-left relative z-10"
            >
              {/* Header */}
              <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
                <div className="flex items-center gap-3 min-w-0 text-left">
                  <span className="p-2 bg-gradient-to-tr from-pink-500 to-indigo-600 rounded-xl shrink-0">
                    <Film className="w-5 h-5 text-white" />
                  </span>
                  <div className="truncate">
                    <span className="text-[9px] font-black uppercase tracking-widest text-indigo-300 block">
                      Quick Carousel Review • Draft {filteredContents.findIndex(item => item.id === inspectedContent.id) + 1} dari {filteredContents.length}
                    </span>
                    <h3 className="text-sm font-black text-white truncate uppercase tracking-wide">
                      {inspectedContent.title}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`text-[9px] px-2.5 py-1 rounded-md font-black uppercase tracking-wider ${
                    inspectedContent.type === "Reels" 
                      ? "bg-pink-500/20 text-pink-300 border border-pink-500/30"
                      : "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
                  }`}>
                    {inspectedContent.type}
                  </span>
                  
                  <button 
                    onClick={() => {
                      if (inspectNotes !== inspectedContent.notes || inspectCaption !== inspectedContent.caption) {
                        handleUpdateInspectField({ notes: inspectNotes, caption: inspectCaption });
                      }
                      setInspectedContent(null);
                    }} 
                    className="p-1.5 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Body Area (Two Columns with Navigation Buttons on left/right padding) */}
              <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 scrollbar-thin relative px-14 sm:px-16">
                
                {/* Float Left Chevron */}
                {filteredContents.length > 1 && (
                  <button
                    type="button"
                    onClick={handlePrevInspect}
                    className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 p-2 sm:p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-full shadow-lg hover:bg-indigo-50 dark:hover:bg-slate-750 transition-all z-10 hover:scale-105 active:scale-95 cursor-pointer"
                    title="Draf Sebelumnya (Panah Kiri)"
                  >
                    <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 dark:text-indigo-400" />
                  </button>
                )}

                {/* Float Right Chevron */}
                {filteredContents.length > 1 && (
                  <button
                    type="button"
                    onClick={handleNextInspect}
                    className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 p-2 sm:p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-full shadow-lg hover:bg-indigo-50 dark:hover:bg-slate-750 transition-all z-10 hover:scale-105 active:scale-95 cursor-pointer"
                    title="Draf Berikutnya (Panah Kanan)"
                  >
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 dark:text-indigo-400" />
                  </button>
                )}

                {/* Two Column Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                  
                  {/* LEFT COLUMN: Meta & Checklist */}
                  <div className="space-y-5">
                    {/* Meta Info Row */}
                    <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-950/40 p-4 rounded-2xl border border-slate-150 dark:border-slate-850 text-left">
                      <div className="space-y-0.5">
                        <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block">Kreator Tim</span>
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-[9px] font-black uppercase flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                            {inspectedContent.editorName ? inspectedContent.editorName.substring(0, 2) : "UN"}
                          </span>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                            {inspectedContent.editorName}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-0.5">
                        <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block">Target Publikasi</span>
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span className="font-mono text-slate-800 dark:text-slate-200">{inspectedContent.targetDate}</span>
                        </div>
                      </div>
                    </div>

                    {/* Platforms if specified */}
                    {inspectedContent.platforms && inspectedContent.platforms.length > 0 && (
                      <div className="bg-slate-50 dark:bg-slate-950/40 p-3 rounded-2xl border border-slate-150 dark:border-slate-850 space-y-1 text-left">
                        <span className="text-[8px] text-slate-400 font-black uppercase tracking-wider block">Tujuan Posting</span>
                        <div className="flex flex-wrap gap-1.5">
                          {inspectedContent.platforms.map(p => {
                            const st = getPlatformIconStyle(p);
                            return (
                              <span key={p} className={`text-[9px] font-bold px-2 py-0.5 rounded-lg border uppercase font-mono ${st.bg}`}>
                                {st.label} - {p}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Checklist Progress Interaktif */}
                    <div className="space-y-2.5 bg-slate-50 dark:bg-slate-950/40 p-4 rounded-2xl border border-slate-150 dark:border-slate-850">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-indigo-600 dark:text-indigo-400 uppercase font-black tracking-wider flex items-center gap-1.5">
                          <CheckSquare className="w-4 h-4" /> Checklist Progres Produksi
                        </span>
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 font-mono">
                          {Object.values(inspectedContent.checklist || {}).filter(Boolean).length} / 5 Selesai
                        </span>
                      </div>

                      {/* Interactive checkboxes */}
                      <div className="grid grid-cols-1 gap-1.5 pt-1">
                        {[
                          { key: "script", label: "1. Naskah Selesai (Scripting)" },
                          { key: "filming", label: "2. Pengambilan Video (Filming)" },
                          { key: "editing", label: "3. Penyuntingan Video (Editing)" },
                          { key: "thumbnail", label: "4. Desain Cover / Thumbnail" },
                          { key: "caption", label: "5. Penulisan Caption & Hastag" },
                        ].map((ch) => {
                          const isChecked = !!(inspectedContent.checklist?.[ch.key as keyof typeof inspectedContent.checklist]);
                          return (
                            <button
                              key={ch.key}
                              type="button"
                              onClick={() => {
                                const newChecklist = {
                                  ...(inspectedContent.checklist || {
                                    script: false,
                                    filming: false,
                                    editing: false,
                                    thumbnail: false,
                                    caption: false,
                                  }),
                                  [ch.key]: !isChecked,
                                };
                                handleUpdateInspectField({ checklist: newChecklist });
                              }}
                              className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2.5 transition-all text-left cursor-pointer ${
                                isChecked
                                  ? "bg-emerald-50/60 border-emerald-100/80 text-emerald-800 dark:bg-emerald-950/20 dark:border-emerald-900/30 dark:text-emerald-400"
                                  : "bg-white dark:bg-slate-900 border-slate-150 dark:border-slate-850 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                              }`}
                            >
                              {isChecked ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-450 shrink-0" />
                              )}
                              <span className="truncate">{ch.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Notes & Caption */}
                  <div className="space-y-5">
                    {/* Brief / Catatan Kreatif Sheet (Direct Edit) */}
                    <div className="space-y-2 bg-amber-500/5 dark:bg-amber-500/2 border border-amber-500/10 p-4 rounded-2xl relative overflow-hidden text-left">
                      <div className="absolute top-0 right-0 -mt-2 -mr-2 w-16 h-16 bg-amber-500/5 rounded-full blur-lg pointer-events-none" />
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 uppercase font-black tracking-wider flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" /> 1. Brief & Catatan Kreatif
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setZoomedField({
                                title: "Brief & Catatan Kreatif",
                                content: inspectNotes,
                                key: "notes"
                              });
                            }}
                            className="p-1 hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg transition-colors cursor-pointer"
                            title="Tampilkan Detail Lengkap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-[9px] text-amber-500/70 font-semibold italic">Tersimpan Otomatis</span>
                        </div>
                      </div>

                      <textarea
                        rows={4}
                        placeholder="Tulis instruksi konsep, sound track atau call to action untuk editor..."
                        value={inspectNotes}
                        onChange={(e) => setInspectNotes(e.target.value)}
                        onBlur={() => handleUpdateInspectField({ notes: inspectNotes })}
                        className="w-full p-2.5 bg-white/75 dark:bg-slate-900/80 border border-amber-500/20 rounded-xl text-xs font-medium text-slate-750 dark:text-slate-350 focus:outline-none focus:ring-1 focus:ring-amber-500 focus:border-amber-500 placeholder-slate-400"
                      />
                    </div>

                    {/* Caption / Takarir Copywriting Card (Direct Edit) */}
                    <div className="space-y-2 bg-indigo-500/5 dark:bg-indigo-500/2 border border-indigo-500/10 p-4 rounded-2xl relative overflow-hidden text-left">
                      <div className="absolute top-0 right-0 -mt-2 -mr-2 w-16 h-16 bg-indigo-500/5 rounded-full blur-lg pointer-events-none" />
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-indigo-600 dark:text-indigo-400 uppercase font-black tracking-wider flex items-center gap-1.5">
                          <Copy className="w-3.5 h-3.5" /> 2. Draft Caption Copywriting
                        </span>
                        
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setZoomedField({
                                title: "Draft Caption Copywriting",
                                content: inspectCaption,
                                key: "caption"
                              });
                            }}
                            className="p-1 hover:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg transition-colors cursor-pointer"
                            title="Tampilkan Detail Lengkap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {inspectCaption && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(inspectCaption);
                                setCopyFeedback(true);
                                setTimeout(() => setCopyFeedback(false), 2000);
                              }}
                              className="px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 text-[10px] font-black rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                            >
                              {copyFeedback ? (
                                <>
                                  <Check className="w-3 text-emerald-500" />
                                  <span className="text-emerald-500">Disalin!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3" />
                                  <span>Salin</span>
                                </>
                              )}
                            </button>
                          )}
                          <span className="text-[9px] text-indigo-500/70 font-semibold italic">Tersimpan Otomatis</span>
                        </div>
                      </div>

                      <textarea
                        rows={5}
                        placeholder="Tulis copywriting caption yang siap dipublish di media sosial..."
                        value={inspectCaption}
                        onChange={(e) => setInspectCaption(e.target.value)}
                        onBlur={() => handleUpdateInspectField({ caption: inspectCaption })}
                        className="w-full p-2.5 bg-white/75 dark:bg-slate-900/80 border border-indigo-500/20 rounded-xl text-xs font-mono font-medium text-slate-750 dark:text-slate-350 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 placeholder-slate-400"
                      />
                    </div>
                  </div>

                </div>
              </div>

              {/* Action Footer (Quick Approval / Promote Actions) */}
              <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-4 text-left">
                {/* Quick Status Advancement Pathway */}
                <div className="space-y-1.5">
                  <span className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Setujui & Promosikan Alur Kerja</span>
                  
                  <div className="flex items-center gap-2">
                    {inspectedContent.status !== "Ready" && inspectedContent.status !== "Posted" && (
                      <button
                        type="button"
                        onClick={() => {
                          handleUpdateInspectField({ 
                            status: "Ready",
                            checklist: {
                              script: true,
                              filming: true,
                              editing: true,
                              thumbnail: true,
                              caption: true
                            }
                          });
                        }}
                        className="flex-1 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-100 dark:shadow-none transition-all cursor-pointer"
                      >
                        <CheckSquare className="w-4 h-4" /> Setujui & Siap Posting (READY)
                      </button>
                    )}

                    {inspectedContent.status === "Ready" && (
                      <button
                        type="button"
                        onClick={() => {
                          setInspectedContent(null);
                          handleOpenEditModal(inspectedContent);
                          setEditStatus("Posted"); // Auto-select Posted so they can enter video URL & publish date
                        }}
                        className="flex-1 py-2.5 bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md shadow-rose-100 dark:shadow-none transition-all cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" /> Publikasikan (POSTED)
                      </button>
                    )}

                    {/* Quick back/downscale status button if they need revision */}
                    {inspectedContent.status !== "Ideation" && (
                      <button
                        type="button"
                        onClick={() => {
                          const statusOrder: ContentProduction["status"][] = ["Ideation", "Scripting", "Filming", "Editing", "Ready", "Posted"];
                          const currentIndex = statusOrder.indexOf(inspectedContent.status);
                          if (currentIndex > 0) {
                            handleUpdateInspectField({ status: statusOrder[currentIndex - 1] });
                          }
                        }}
                        className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-600 dark:text-slate-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                        title="Kembalikan ke status sebelumnya (Revisi)"
                      >
                        ⚠️ Revisi
                      </button>
                    )}
                  </div>
                </div>

                {/* Sub Action Rows */}
                <div className="flex items-center justify-between gap-2 border-t border-slate-200/50 dark:border-slate-800/50 pt-2.5">
                  <div className="flex items-center gap-1">
                    <span className="text-[9px] text-slate-450 font-bold uppercase">Status saat ini:</span>
                    <span className={`text-[9px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider ${
                      columns.find(c => c.id === inspectedContent.status)?.bg || "bg-slate-100"
                    } ${columns.find(c => c.id === inspectedContent.status)?.color}`}>
                      {columns.find(c => c.id === inspectedContent.status)?.label}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setInspectedContent(null);
                      handleOpenEditModal(inspectedContent);
                    }}
                    className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-black flex items-center gap-1 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" /> Edit Detail Lengkap
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ZOOMED FIELD POPUP (EVALUASI MAKSIMAL) */}
      <AnimatePresence>
        {zoomedField && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-60 flex items-center justify-center p-4">
            <div 
              className="absolute inset-0 cursor-default" 
              onClick={() => {
                // Auto sync and close
                if (zoomedField.key === "notes") {
                  handleUpdateInspectField({ notes: inspectNotes });
                } else if (zoomedField.key === "caption") {
                  handleUpdateInspectField({ caption: inspectCaption });
                }
                setZoomedField(null);
              }} 
            />

            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl shadow-2xl flex flex-col h-[60vh] max-h-[500px] overflow-hidden text-left relative z-10"
            >
              {/* Header */}
              <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className={`p-1.5 rounded-lg ${zoomedField.key === "notes" ? "bg-amber-500/20 text-amber-450" : "bg-indigo-500/20 text-indigo-450"}`}>
                    {zoomedField.key === "notes" ? <Sparkles className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </span>
                  <div>
                    <span className="text-[8px] font-black uppercase tracking-widest text-slate-400 block">Zoomed Editor</span>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-100">{zoomedField.title}</h4>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (zoomedField.key === "notes") {
                      handleUpdateInspectField({ notes: inspectNotes });
                    } else if (zoomedField.key === "caption") {
                      handleUpdateInspectField({ caption: inspectCaption });
                    }
                    setZoomedField(null);
                  }}
                  className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Text Area Content */}
              <div className="flex-1 p-5 overflow-hidden flex flex-col">
                <textarea
                  className="w-full h-full flex-1 p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-2xl text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 placeholder-slate-450 resize-none font-sans leading-relaxed scrollbar-thin"
                  placeholder={zoomedField.key === "notes" ? "Tulis instruksi konsep, sound track atau call to action..." : "Tulis copywriting caption..."}
                  value={zoomedField.key === "notes" ? inspectNotes : inspectCaption}
                  onChange={(e) => {
                    if (zoomedField.key === "notes") {
                      setInspectNotes(e.target.value);
                    } else if (zoomedField.key === "caption") {
                      setInspectCaption(e.target.value);
                    }
                  }}
                  autoFocus
                />
              </div>

              {/* Footer */}
              <div className="px-5 py-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-150 dark:border-slate-850 flex items-center justify-between shrink-0">
                <span className="text-[10px] text-slate-400 italic">Disimpan otomatis saat diedit</span>
                
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const textToCopy = zoomedField.key === "notes" ? inspectNotes : inspectCaption;
                      navigator.clipboard.writeText(textToCopy);
                      setZoomedFeedback(true);
                      setTimeout(() => setZoomedFeedback(false), 2000);
                    }}
                    className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    {zoomedFeedback ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span className="text-emerald-500">Disalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                        <span>Salin Teks</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (zoomedField.key === "notes") {
                        handleUpdateInspectField({ notes: inspectNotes });
                      } else if (zoomedField.key === "caption") {
                        handleUpdateInspectField({ caption: inspectCaption });
                      }
                      setZoomedField(null);
                    }}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl text-xs shadow-md shadow-indigo-150 dark:shadow-none cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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
              <p className="text-[11px] text-slate-400 text-left">Tentukan target mingguan untuk dipantau di dashboard produksi konten.</p>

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
