import React, { useState, useMemo, useEffect, Suspense, lazy } from "react";
import { 
  Plus, 
  Search, 
  Filter, 
  UserCheck, 
  SlidersHorizontal,
  Phone,
  Building,
  CreditCard,
  Briefcase,
  MapPin,
  Calendar,
  Layers,
  Sparkles,
  Share2,
  Trash2,
  X,
  PlusCircle,
  Clock,
  ExternalLink,
  Download,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  TrendingUp,
  Check,
  Edit2,
  Save,
  Zap,
  CheckCircle2,
  Smartphone,
  LayoutList,
  Printer,
  FileText
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { callGeminiApi, extractErrorMessage } from "../lib/geminiClient";
import { AiSessionGate } from "./AiSessionGate";
const ImportLeadsModal = lazy(() => import("./ImportLeadsModal").then(m => ({ default: m.ImportLeadsModal })));
const PrintableSalesReportModal = lazy(() => import("./PrintableSalesReportModal").then(m => ({ default: m.PrintableSalesReportModal })));
import { Lead, LeadQualityCategory, LeadStatus, TeamMember } from "../types";
import { getWibDateString, toWibDateString } from "../utils/metaAdAttribution";
import { NQ_REASON_PRESETS, SPAM_REASON_PRESETS, resolveLeadQuality } from "../utils/leadQuality";
import {
  downloadCsvFile,
  resolveLatestSalesNote,
  resolveLeadAssignedSalesName,
  resolveLeadInputterName,
  resolveLeadQualityLabel,
  sanitizeTsvCell,
} from "../utils/leadExportUtils";

const getLocalDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const statusColors: Record<LeadStatus, string> = {
  "Cold Leads": "bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-200 dark:border-blue-900",
  "Warm Leads": "bg-yellow-100 text-yellow-800 dark:bg-yellow-950/40 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-900",
  "Hot Leads": "bg-orange-100 text-orange-800 dark:bg-orange-950/40 dark:text-orange-400 border border-orange-200 dark:border-orange-900",
  "Rencana Survei": "bg-cyan-100 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-900 font-semibold",
  "Survey": "bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-400 border border-purple-200 dark:border-purple-900",
  "Negosiasi": "bg-pink-100 text-pink-800 dark:bg-pink-950/40 dark:text-pink-400 border border-pink-200 dark:border-pink-900",
  "Booking": "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900",
  "Refund": "bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-300 dark:border-rose-900 font-bold",
  "Closing": "bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-400 border border-green-200 dark:border-green-900",
  "Not Qualified (NQ)": "bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-400 border border-red-300 dark:border-red-900 font-bold",
};

/**
 * Automatically classifies Not Qualified (NQ) leads into Hot NQ vs Cold NQ
 * based on real historical engagement and banking/survey milestones.
 */
export const getLeadNqTier = (lead: Lead): "hot" | "cold" => {
  if (lead.status !== "Not Qualified (NQ)") return "cold";
  
  // 1. Pernah mencapai survei / memiliki tanggal survei spesifik
  if (lead.surveyDate && lead.surveyDate.trim().length > 0 && lead.surveyDate !== "-") {
    return "hot";
  }
  
  // 2. Memiliki riwayat follow-up dengan kunjungan/survei/booking/perbankan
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
    if (hasHotActivity) return "hot";
    // Interaksi intensif >= 3 kali follow-up
    if (lead.followUpHistory.length >= 3) return "hot";
  }

  // 3. Catatan mengandung kata kunci perbankan / booking / negosiasi
  const notes = (lead.catatan || "").toLowerCase();
  if (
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
  ) {
    return "hot";
  }

  return "cold";
};

export const QUICK_FEEDBACK_OPTIONS = [
  {
    category: "🛑 Refund & Batal Booking",
    options: [
      "Reject KPR / BI Checking ditolak Bank",
      "Batal booking atas permintaan konsumen",
      "Refund UTJ dalam proses pengembalian",
      "UTJ hangus sesuai ketentuan batas waktu",
      "Pindah ke proyek / unit lain",
    ],
  },
  {
    category: "💰 Budget & Keuangan",
    options: [
      "Budget / DP belum cocok",
      "Menunggu pencairan dana",
      "Kendala BI Checking / SLIK",
      "Minta simulasi cicilan KPR",
    ],
  },
  {
    category: "📍 Lokasi & Tipe Unit",
    options: [
      "Lokasi dinilai terlalu jauh",
      "Cari tipe unit lebih besar",
      "Mencari unit siap huni",
      "Bandingkan perumahan lain",
    ],
  },
  {
    category: "👨‍👩‍👧 Keputusan & Keluarga",
    options: [
      "Masih rembukan keluarga",
      "Rencana beli ditunda",
      "Menunggu persetujuan orang tua",
    ],
  },
  {
    category: "📞 Follow-Up & Survei",
    options: [
      "Jadwal ulang survei weekend",
      "Minta dihubungi bulan depan",
      "Pasif / belum respon WA",
      "Sudah cocok, siap proses berkas",
    ],
  },
];

interface LeadsManagementViewProps {
  selectedLeadExternal: any;
  setSelectedLeadExternal: (lead: any) => void;
}

export const LeadsManagementView: React.FC<LeadsManagementViewProps> = ({ 
  selectedLeadExternal, 
  setSelectedLeadExternal 
}) => {
  const { 
    leads, 
    addLead, 
    updateLead, 
    deleteLead, 
    projects, 
    teamMembers, 
    activeTeamMembers,
    addFollowUp,
    currentUser,
    currentFilterProject,
    bulkAssignLeads,
    bulkUpdateLeadsStatus,
    bulkUpdateLeadsCategory,
    bulkDeleteLeads
  } = useCRM();

  // Search/Filter state & Smart Pagination
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);

  // Debounce search input (150ms) to keep input fast and fluid
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm(searchInput);
      setCurrentPage(1);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchInput]);
  const [statusFilter, setStatusFilter] = useState("All");
  const [qualityFilter, setQualityFilter] = useState<"All" | "Suspect" | "Spam" | "NQ" | "ValidNet">("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [paymentFilter, setPaymentFilter] = useState("All");
  const [salesFilter, setSalesFilter] = useState("All");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [dateFilterMode, setDateFilterMode] = useState<"all_activity" | "created_only">("all_activity");
  const [sortBy, setSortBy] = useState<"createdAt-desc" | "createdAt-asc" | "nama-asc" | "nama-desc" | "status-asc" | "pembayaran-asc" | "pembayaran-desc">("createdAt-desc");
  const [showExportDropdown, setShowExportDropdown] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showPrintReportModal, setShowPrintReportModal] = useState(false);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [isBulkBarMinimized, setIsBulkBarMinimized] = useState(false);
  
  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [leadToEdit, setLeadToEdit] = useState<Lead | null>(null);

  // Custom delete confirmation modal state
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    isOpen: boolean;
    type: "single" | "bulk" | "none";
    targetId?: string;
    targetName?: string;
  }>({
    isOpen: false,
    type: "none",
  });

  // Detail Slide-over Drawer
  const [showDetailDrawer, setShowDetailDrawer] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  // Active drawer tab: 'profile' | 'followup' | 'timeline' | 'ai'
  const [drawerTab, setDrawerTab] = useState<'profile' | 'followup' | 'timeline' | 'ai'>('profile');

  // Inline notes editing state inside Profile tab
  const [isEditingInlineNotes, setIsEditingInlineNotes] = useState(false);
  const [inlineNotesValue, setInlineNotesValue] = useState("");

  // Reset inline notes editing when selected lead changes
  React.useEffect(() => {
    setIsEditingInlineNotes(false);
    setInlineNotesValue("");
  }, [selectedLeadId]);

  // Quick Follow Up logging form inside drawer
  const [fuStage, setFuStage] = useState(1);
  const [fuNote, setFuNote] = useState("");
  const [fuType, setFuType] = useState<'whatsapp' | 'call' | 'visit'>('whatsapp');
  const [nextStatus, setNextStatus] = useState<LeadStatus | "">("");

  // View Mode: 'auto' (cards on mobile, table on desktop), 'table', or 'cards'
  const [viewMode, setViewMode] = useState<"auto" | "table" | "cards">("auto");
  // Quick Stepper toast feedback
  const [quickToast, setQuickToast] = useState<{ message: string; type: "success" | "info" } | null>(null);

  // Create Form State
  const [newLead, setNewLead] = useState({
    nama: "",
    nomorWa: "",
    pekerjaan: "",
    domisili: "",
    namaProyek: "",
    typeMinat: "",
    sumberLeads: "Meta Ads Facebook",
    pembayaran: "KPR" as const,
    status: "Cold Leads" as LeadStatus,
    kategoriLeads: "Database Baru" as const,
    followUpStage: 1,
    catatan: "",
    assignedSalesId: "",
    tanggalMasuk: getLocalDateString(),
  });

  // Handle external lead selection from main dashboard
  React.useEffect(() => {
    if (selectedLeadExternal) {
      setSelectedLeadId(selectedLeadExternal.id);
      setDrawerTab('profile');
      setShowDetailDrawer(true);
      setSelectedLeadExternal(null); // clear after consumption
    }
  }, [selectedLeadExternal]);

  // Sync Form when editing lead
  const openEditModal = (lead: Lead, e: React.MouseEvent) => {
    e.stopPropagation();
    setLeadToEdit(lead);
    setShowEditModal(true);
  };

  // Export/Download handlers
  const exportToCSV = () => {
    const headers = [
      "Nama Prospek",
      "Nomor WhatsApp",
      "Pekerjaan",
      "Domisili",
      "Proyek",
      "Tipe Unit",
      "Skema Pembayaran",
      "Status",
      "Kualitas Leads",
      "Kategori",
      "Penginput Database",
      "Sales Assigned",
      "Follow Up Stage",
      "Catatan Terbaru Sales",
      "Tanggal Masuk"
    ];

    const rows = filteredList.map(lead => {
      const inputterName = resolveLeadInputterName(lead, teamMembers);
      const assignedSalesName = resolveLeadAssignedSalesName(lead, teamMembers);
      const latestNote = resolveLatestSalesNote(lead);

      return [
        lead.nama,
        `+${lead.nomorWa}`,
        lead.pekerjaan || "-",
        lead.domisili || "-",
        lead.namaProyek,
        lead.typeMinat,
        lead.pembayaran,
        lead.status,
        resolveLeadQualityLabel(lead),
        lead.kategoriLeads,
        inputterName,
        assignedSalesName,
        `Tahap ${lead.followUpStage}`,
        latestNote,
        lead.createdAt ? toWibDateString(lead.createdAt) : "-"
      ];
    });

    downloadCsvFile(headers, rows, `best_crm_database_leads_${getWibDateString()}.csv`);
    setShowExportDropdown(false);
  };

  const exportToExcel = () => {
    const headers = [
      "Nama Prospek",
      "Nomor WhatsApp",
      "Pekerjaan",
      "Domisili",
      "Proyek",
      "Tipe/Unit",
      "Skema Pembayaran",
      "Status",
      "Kualitas Leads",
      "Kategori",
      "Penginput Database",
      "Sales Assigned",
      "Tahapan Follow Up",
      "Catatan Terbaru Sales",
      "Tanggal Masuk"
    ];

    const rows = filteredList.map(lead => {
      const inputterName = resolveLeadInputterName(lead, teamMembers);
      const assignedSalesName = resolveLeadAssignedSalesName(lead, teamMembers);
      const latestNote = resolveLatestSalesNote(lead);

      return [
        sanitizeTsvCell(lead.nama),
        sanitizeTsvCell(`+${lead.nomorWa}`),
        sanitizeTsvCell(lead.pekerjaan || "-"),
        sanitizeTsvCell(lead.domisili || "-"),
        sanitizeTsvCell(lead.namaProyek),
        sanitizeTsvCell(lead.typeMinat),
        sanitizeTsvCell(lead.pembayaran),
        sanitizeTsvCell(lead.status),
        sanitizeTsvCell(resolveLeadQualityLabel(lead)),
        sanitizeTsvCell(lead.kategoriLeads),
        sanitizeTsvCell(inputterName),
        sanitizeTsvCell(assignedSalesName),
        sanitizeTsvCell(`Tahap ${lead.followUpStage}`),
        sanitizeTsvCell(latestNote),
        sanitizeTsvCell(lead.createdAt ? toWibDateString(lead.createdAt) : "-")
      ];
    });

    const contentLines = [headers.join("\t"), ...rows.map(row => row.join("\t"))].join("\n");
    const blob = new Blob(["\ufeff" + contentLines], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `best_crm_database_leads_${getWibDateString()}.xls`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setShowExportDropdown(false);
  };

  const exportToPDF = () => {
    setShowExportDropdown(false);
    setShowPrintReportModal(true);
  };

  const handleBulkExportSelected = () => {
    const selectedList = leads.filter(l => selectedLeadIds.includes(l.id));
    const exportHeaders = [
      "Nama Prospek",
      "Nomor WhatsApp",
      "Pekerjaan",
      "Domisili",
      "Proyek",
      "Tipe/Unit",
      "Skema Pembayaran",
      "Status",
      "Kualitas Leads",
      "Kategori",
      "Penginput Database",
      "Sales Assigned",
      "Tahapan Follow Up",
      "Catatan Terbaru Sales",
      "Tanggal Masuk"
    ];

    const rows = selectedList.map(lead => [
      lead.nama,
      `+${lead.nomorWa}`,
      lead.pekerjaan || "-",
      lead.domisili || "-",
      lead.namaProyek,
      lead.typeMinat,
      lead.pembayaran,
      lead.status,
      resolveLeadQualityLabel(lead),
      lead.kategoriLeads,
      resolveLeadInputterName(lead, teamMembers),
      resolveLeadAssignedSalesName(lead, teamMembers),
      `Tahap ${lead.followUpStage}`,
      resolveLatestSalesNote(lead),
      lead.createdAt ? toWibDateString(lead.createdAt) : "-"
    ]);

    downloadCsvFile(
      exportHeaders,
      rows,
      `best_crm_bulk_selected_leads_export_${getWibDateString()}_${Date.now()}.csv`
    );
    setSelectedLeadIds([]);
  };

  // Filter & Sort logic
  const filteredList = useMemo(() => {
    const seen = new Set<string>();
    return leads.filter((lead) => {
      if (!lead?.id || seen.has(lead.id)) {
        return false;
      }
      seen.add(lead.id);

      // If current logged-in user is a Sales agent, restrict to only their assigned leads
      if (currentUser?.role === "Sales" && lead.assignedSalesId !== currentUser?.id) {
        return false;
      }

      // 1. Text Search matches
      const searchString = `${lead.nama} ${lead.nomorWa} ${lead.domisili} ${lead.pekerjaan}`.toLowerCase();
      const matchesSearch = searchString.includes(searchTerm.toLowerCase());

      // 2. Project Global filter
      const matchesGlobalProj = currentFilterProject === "All" || lead.namaProyek === currentFilterProject;

      // 3. Dropdowns filters
      const matchesStatus = statusFilter === "All" || lead.status === statusFilter;
      const resolvedQuality = resolveLeadQuality(lead);
      const matchesQuality =
        qualityFilter === "All" ||
        (qualityFilter === "ValidNet"
          ? resolvedQuality !== "Spam"
          : resolvedQuality === qualityFilter);
      const matchesSource = sourceFilter === "All" || lead.sumberLeads === sourceFilter;
      const createdWibStr = lead.createdAt ? toWibDateString(lead.createdAt) : "";
      const lastInboundWibStr = lead.lastInboundAt ? toWibDateString(lead.lastInboundAt) : "";
      const isRepeatLead =
        (Number(lead.inboundCount) || 1) >= 2 ||
        Boolean(lastInboundWibStr && createdWibStr && lastInboundWibStr > createdWibStr);
      const matchesCategory =
        categoryFilter === "All" ||
        (categoryFilter === "Repeat" ? isRepeatLead : lead.kategoriLeads === categoryFilter);
      const matchesPayment = paymentFilter === "All" || lead.pembayaran === paymentFilter;
      const matchesSales = currentUser?.role === "Sales"
        ? true
        : (salesFilter === "All" || lead.assignedSalesId === salesFilter);

      // 4. Date Range filter (WIB Asia/Jakarta — supports all_activity [createdAt OR lastInboundAt] or created_only [strict createdAt])
      const matchesDateRange = (() => {
        if (!startDate && !endDate) return true;
        const effectiveStart = startDate && endDate && startDate > endDate ? endDate : startDate;
        const effectiveEnd = startDate && endDate && startDate > endDate ? startDate : endDate;

        const inRange = (dStr: string) => {
          if (!dStr) return false;
          if (effectiveStart && dStr < effectiveStart) return false;
          if (effectiveEnd && dStr > effectiveEnd) return false;
          return true;
        };

        if (dateFilterMode === "created_only") {
          if (!lead.createdAt) return true;
          return inRange(createdWibStr);
        }

        if (!createdWibStr && !lastInboundWibStr) return true;
        return inRange(createdWibStr) || inRange(lastInboundWibStr);
      })();

      return matchesSearch && matchesGlobalProj && matchesStatus && matchesQuality && matchesSource && matchesCategory && matchesPayment && matchesSales && matchesDateRange;
    }).sort((a, b) => {
      if (sortBy === "createdAt-desc") {
        if (dateFilterMode === "created_only") {
          return (b.createdAt || "").localeCompare(a.createdAt || "");
        }
        const dateA = a.lastInboundAt && a.lastInboundAt > (a.createdAt || "") ? a.lastInboundAt : (a.createdAt || "");
        const dateB = b.lastInboundAt && b.lastInboundAt > (b.createdAt || "") ? b.lastInboundAt : (b.createdAt || "");
        return dateB.localeCompare(dateA);
      }
      if (sortBy === "createdAt-asc") {
        const dateA = a.createdAt || "";
        const dateB = b.createdAt || "";
        return dateA.localeCompare(dateB);
      }
      if (sortBy === "nama-asc") {
        return (a.nama || "").localeCompare(b.nama || "");
      }
      if (sortBy === "nama-desc") {
        return (b.nama || "").localeCompare(a.nama || "");
      }
      if (sortBy === "status-asc") {
        return (a.status || "").localeCompare(b.status || "");
      }
      if (sortBy === "pembayaran-asc") {
        return (a.pembayaran || "").localeCompare(b.pembayaran || "");
      }
      if (sortBy === "pembayaran-desc") {
        return (b.pembayaran || "").localeCompare(a.pembayaran || "");
      }
      return 0;
    });
  }, [leads, currentUser, searchTerm, currentFilterProject, statusFilter, qualityFilter, sourceFilter, categoryFilter, paymentFilter, salesFilter, startDate, endDate, dateFilterMode, sortBy]);

  // Smart Pagination computed values
  const totalPages = Math.ceil(filteredList.length / (pageSize >= 9999 ? (filteredList.length || 1) : pageSize)) || 1;
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedLeads = useMemo(() => {
    if (pageSize >= 9999) return filteredList;
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredList.slice(start, start + pageSize);
  }, [filteredList, safeCurrentPage, pageSize]);

  // Handlers for Add modal
  const handleCreateLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLead.nama || !newLead.nomorWa || !newLead.namaProyek) return;

    // Assign project types default if none specified
    const selectedProj = projects.find(p => p.name === newLead.namaProyek);
    const resolvedType = newLead.typeMinat || (selectedProj ? selectedProj.typeUnits[0] : "Standard");

    const getFallbackSalesId = () => {
      const activeSales = teamMembers.find(m => m.role === "Sales" && !m.isDeleted && (m.status || "active") === "active");
      if (activeSales) return activeSales.id;
      const activeManager = teamMembers.find(m => (m.role === "Manager" || m.role === "Admin") && !m.isDeleted && (m.status || "active") === "active");
      if (activeManager) return activeManager.id;
      const anyActive = teamMembers.find(m => !m.isDeleted && (m.status || "active") === "active");
      return anyActive ? anyActive.id : (teamMembers[0]?.id || "member-1782082458776");
    };

    const finalAssignedSalesId = currentUser?.role === "Sales"
      ? currentUser.id
      : (newLead.assignedSalesId || getFallbackSalesId());

    const timePart = new Date().toTimeString().split(' ')[0]; // "HH:MM:SS"
    const finalCreatedAt = `${newLead.tanggalMasuk}T${timePart}.000Z`;

    const { tanggalMasuk, ...leadDataToSend } = newLead;

    addLead({
      ...leadDataToSend,
      typeMinat: resolvedType,
      assignedSalesId: finalAssignedSalesId,
      createdAt: finalCreatedAt,
    });

    // Reset Creation State
    setNewLead({
      nama: "",
      nomorWa: "",
      pekerjaan: "",
      domisili: "",
      namaProyek: projects[0]?.name || "",
      typeMinat: "",
      sumberLeads: "Meta Ads Facebook",
      pembayaran: "KPR",
      status: "Cold Leads",
      kategoriLeads: "Database Baru",
      followUpStage: 1,
      catatan: "",
      assignedSalesId: currentUser?.role === "Sales" ? currentUser.id : "",
      tanggalMasuk: getLocalDateString(),
    });
    setShowAddModal(false);
  };

  // Handlers for Edit modal
  const handleEditLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadToEdit) return;
    updateLead(leadToEdit);
    setShowEditModal(false);
    
    // If we updated the currently viewing lead in drawer, sync
    if (selectedLeadId === leadToEdit.id) {
      setSelectedLeadId(leadToEdit.id);
    }
    setLeadToEdit(null);
  };

  // Handlers for quick follow up inside detail slide drawer
  const handleAddFollowUpLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadId || !fuNote) return;

    addFollowUp(
      selectedLeadId,
      {
        stage: fuStage,
        note: fuNote,
        status: nextStatus || "Follow Up Terjadwal",
        type: fuType,
      },
      nextStatus ? (nextStatus as LeadStatus) : undefined,
      fuStage
    );

    // reset fields
    setFuNote("");
    setNextStatus("");
    // Switch to timeline tab automatically to view the event
    setDrawerTab('timeline');
  };

  const handlePromoteLead = (leadId: string, currentStatus: LeadStatus, currentStage: number, nextStatus: LeadStatus) => {
    const extraFields =
      nextStatus === "Not Qualified (NQ)"
        ? { leadQuality: "NQ" as LeadQualityCategory, nqReason: "Tidak Memenuhi Kualifikasi" }
        : nextStatus !== "Cold Leads"
          ? { nqReason: "" }
          : undefined;
    addFollowUp(
      leadId,
      {
        stage: currentStage,
        note: `Status dipromosikan otomatis via tombol satu-klik dari '${currentStatus}' ke '${nextStatus}'`,
        status: nextStatus,
        type: "whatsapp",
      },
      nextStatus,
      currentStage,
      extraFields
    );
  };

  const handleClassifyLeadQuality = (
    lead: Lead,
    quality: LeadQualityCategory,
    reason?: string
  ) => {
    const targetStatus: LeadStatus = quality === "Suspect" ? "Cold Leads" : "Not Qualified (NQ)";
    const resolvedReason =
      quality === "Suspect"
        ? ""
        : reason || (quality === "Spam" ? "Spam Promosi / Tidak Jelas" : "Tidak Memenuhi Kualifikasi");
    const noteText =
      quality === "Suspect"
        ? "Klasifikasi 1-klik: Suspect (hanya klik / belum respon — tetap masuk pengingat FU)"
        : quality === "Spam"
          ? `Klasifikasi 1-klik: Spam (${resolvedReason}) — pengingat WA otomatis dihentikan`
          : `Klasifikasi 1-klik: Not Qualified / NQ (${resolvedReason})`;

    addFollowUp(
      lead.id,
      {
        stage: lead.followUpStage || 1,
        note: noteText,
        status: targetStatus,
        type: "system",
      },
      targetStatus,
      lead.followUpStage || 1,
      {
        leadQuality: quality,
        nqReason: resolvedReason,
      }
    );

    setQuickToast({
      message: `✓ "${lead.nama}" ditandai sebagai ${quality}${resolvedReason ? ` (${resolvedReason})` : ""}`,
      type: "success",
    });
    setTimeout(() => {
      setQuickToast(null);
    }, 3000);
  };

  // AI WhatsApp and Analysis Generation triggers inside drawer
  const [aiAnalysisResult, setAiAnalysisResult] = useState("");
  const [aiMessageResult, setAiMessageResult] = useState("");
  const [aiProbability, setAiProbability] = useState<number | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const activeLead = leads.find(l => l.id === selectedLeadId);

  const triggerLeadAnalysis = async () => {
    if (!activeLead) return;
    setLoadingAi(true);
    try {
      const data = await callGeminiApi("/api/gemini/analyze", { lead: activeLead });
      if (data.success === false) {
        setAiAnalysisResult(`⚠️ **Gagal Analisis:** ${extractErrorMessage(data.error || "Gagal memproses AI Gateway server.")}`);
      } else {
        setAiAnalysisResult(data.analysis);
      }
    } catch (err: any) {
      setAiAnalysisResult(`Gagal terhubung dengan Layanan AI. Detail: ${extractErrorMessage(err)}`);
    } finally {
      setLoadingAi(false);
    }
  };

  const triggerClosingPrediction = async () => {
    if (!activeLead) return;
    setLoadingAi(true);
    try {
      const data = await callGeminiApi("/api/gemini/predict", { lead: activeLead });
      if (data.success === false) {
        setAiAnalysisResult(`⚠️ **Gagal Prediksi:** ${extractErrorMessage(data.error || "Gagal memproses AI Gateway server.")}`);
      } else {
        setAiAnalysisResult(data.prediction);
        if (data.probability) setAiProbability(data.probability);
      }
    } catch (err: any) {
      setAiAnalysisResult(`Gagal terhubung dengan Layanan AI. Detail: ${extractErrorMessage(err)}`);
    } finally {
      setLoadingAi(false);
    }
  };

  const triggerWaMessageGenerator = async () => {
    if (!activeLead) return;
    setLoadingAi(true);
    try {
      const stageName = `Tahap ${activeLead.followUpStage} - ${activeLead.status}`;
      const data = await callGeminiApi("/api/gemini/whatsapp", { lead: activeLead, stage: stageName });
      if (data.success === false) {
        setAiMessageResult(`⚠️ Gagal menghasilkan pesan: ${extractErrorMessage(data.error || "Layanan AI Gateway tidak merespons.")}`);
      } else {
        setAiMessageResult(data.message);
      }
    } catch (err: any) {
      setAiMessageResult(`Gagal menghasilkan pesan. Detail: ${extractErrorMessage(err)}`);
    } finally {
      setLoadingAi(false);
    }
  };

  // Quick 1-Tap Stepper (Naikkan Tahap FU 1-14 dalam 1 detik)
  const handleQuickStepUp = (lead: Lead, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (lead.followUpStage >= 14) return;
    const nextStage = lead.followUpStage + 1;
    addFollowUp(
      lead.id,
      {
        stage: nextStage,
        note: `Follow up dinaikkan ke Tahap ${nextStage} via Quick-Step ⚡`,
        status: lead.status,
        type: "whatsapp",
      },
      lead.status,
      nextStage
    );
    setQuickToast({
      message: `✓ Tahap follow-up "${lead.nama}" dinaikkan ke FU-${nextStage}! 🚀`,
      type: "success"
    });
    setTimeout(() => {
      setQuickToast(null);
    }, 3000);
  };

  // Quick Feedback / Catatan Cepat handler
  const handleQuickFeedbackAppend = (feedbackText: string) => {
    if (!activeLead) return;
    const existingNotes = activeLead.catatan ? activeLead.catatan.trim() : "";
    const updatedNotes = existingNotes ? `${feedbackText}\n${existingNotes}` : feedbackText;

    updateLead({
      ...activeLead,
      catatan: updatedNotes
    });
    setInlineNotesValue(updatedNotes);

    addFollowUp(
      activeLead.id,
      {
        stage: activeLead.followUpStage,
        note: `Catatan Cepat: "${feedbackText}"`,
        status: activeLead.status,
        type: "whatsapp",
      },
      activeLead.status,
      activeLead.followUpStage
    );

    setQuickToast({
      message: `✓ Catatan cepat ditambahkan: "${feedbackText}"`,
      type: "success"
    });
    setTimeout(() => {
      setQuickToast(null);
    }, 3000);
  };

  return (
    <div className="space-y-6 relative">
      
      {/* View Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 font-sans tracking-tight">Leads CRM Database</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Filter, kelola data Klien, rekam aktivitas tindak lanjut, dan delegasikan prospek.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2.5 self-end sm:self-auto relative">
          {/* Export Dropdown Trigger Button */}
          <div className="relative">
            <button
              onClick={() => setShowExportDropdown(!showExportDropdown)}
              className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs p-2.5 px-4 rounded-lg flex items-center gap-2 transition-transform hover:-translate-y-0.5 border border-slate-250 dark:border-slate-800 shadow-sm"
              title="Ekspor Database Leads"
            >
              <Download className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Export Database</span>
              <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform duration-200 ${showExportDropdown ? 'rotate-180' : ''}`} />
            </button>
            
            {showExportDropdown && (
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl py-1.5 z-50 animate-in fade-in slide-in-from-top-2 duration-100">
                <button
                  type="button"
                  onClick={exportToExcel}
                  className="w-full text-left px-3.5 py-2 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/65 font-semibold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800/50"
                >
                  <span className="text-emerald-500 font-extrabold font-mono text-[9px] border border-emerald-500/20 px-1 py-0.5 rounded bg-emerald-500/5">XLS</span>
                  <span>Export ke Excel (.xls)</span>
                </button>
                <button
                  type="button"
                  onClick={exportToCSV}
                  className="w-full text-left px-3.5 py-2 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/65 font-semibold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800/50"
                >
                  <span className="text-blue-500 font-extrabold font-mono text-[9px] border border-blue-500/20 px-1 py-0.5 rounded bg-blue-500/5">CSV</span>
                  <span>Export ke CSV (.csv)</span>
                </button>
                <button
                  type="button"
                  onClick={exportToPDF}
                  className="w-full text-left px-3.5 py-2 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/65 font-semibold flex items-center gap-2"
                >
                  <span className="text-red-500 font-extrabold font-mono text-[9px] border border-red-500/20 px-1 py-0.5 rounded bg-red-500/5">PDF</span>
                  <span>Cetak Lembar Laporan (A4)</span>
                </button>
              </div>
            )}
          </div>

          {/* Quick Print Sales Report Button */}
          <button
            type="button"
            onClick={() => setShowPrintReportModal(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs p-2.5 px-3.5 rounded-lg flex items-center gap-2 transition-transform hover:-translate-y-0.5 shadow-sm shadow-indigo-900/10 cursor-pointer"
            title="Cetak Laporan Mingguan / Bulanan Sales (1 File Printable / PDF)"
          >
            <Printer className="w-3.5 h-3.5 text-white shrink-0" />
            <span className="hidden sm:inline">Cetak Laporan Sales (PDF)</span>
            <span className="sm:hidden">Laporan PDF</span>
          </button>

          <button
            onClick={() => setShowImportModal(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs p-2.5 px-4 rounded-lg flex items-center gap-2 transition-transform hover:-translate-y-0.5 shadow-md shadow-emerald-900/10"
            title="Import Leads dari Excel (.XLSX, .XLS) atau CSV (.CSV)"
          >
            <PlusCircle className="w-4 h-4 shrink-0 text-white" />
            <span>Import Leads</span>
          </button>

          <button
            onClick={() => {
              setNewLead(prev => ({ 
                ...prev, 
                namaProyek: projects[0]?.name || "",
                tanggalMasuk: getLocalDateString()
              }));
              setShowAddModal(true);
            }}
            className="bg-blue-800 hover:bg-blue-900 text-white font-bold text-xs p-2 px-5 py-2.5 rounded-lg flex items-center gap-2 transition-transform hover:-translate-y-0.5 shadow-md shadow-blue-900/10 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0 text-orange-400" />
            <span>Tambah Lead Baru</span>
          </button>

          {/* View Mode Switcher: Tabel vs Kartu */}
          <div className="bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg flex items-center border border-slate-200 dark:border-slate-700 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`p-1.5 px-2.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === "table"
                  ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title="Tampilan Tabel (Desktop)"
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tabel</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`p-1.5 px-2.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === "cards"
                  ? "bg-white dark:bg-slate-900 text-orange-600 dark:text-orange-400 shadow-xs"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title="Tampilan Kartu Mobile (Ramah Handphone & Quick-Step)"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Kartu HP</span>
            </button>
          </div>
        </div>
      </div>

      {/* Floating Quick-Step Toast Notification */}
      {quickToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 px-4 py-3 rounded-2xl shadow-2xl border-2 border-orange-500 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200 max-w-md">
          <div className="w-8 h-8 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm shadow-orange-500/50">
            <Zap className="w-4 h-4 fill-white" />
          </div>
          <div className="min-w-0 flex-1">
            <h5 className="font-extrabold text-xs">Quick-Step Follow Up Berhasil!</h5>
            <p className="text-[11px] text-slate-300 dark:text-slate-600 truncate">{quickToast.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setQuickToast(null)}
            className="p-1 hover:bg-slate-800 dark:hover:bg-slate-200 rounded text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter and Search Bar Card */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800/80 flex flex-col md:flex-row gap-3.5 items-center justify-between">
        
        {/* Search Input */}
        <div className="relative w-full md:max-w-xs">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari prospek atau nomor WA..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800/80 rounded-lg text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput("")}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              title="Bersihkan Pencarian"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Dropdowns Filters List */}
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto md:justify-end">
          
          {/* Status filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 font-medium">
            <Filter className="w-3 h-3 text-orange-500 shrink-0" />
            <span>Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent border-none p-0 focus:outline-none focus:ring-0 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
            >
              <option value="All">Semua Status</option>
              <option value="Cold Leads">Cold Leads</option>
              <option value="Warm Leads">Warm Leads</option>
              <option value="Hot Leads">Hot Leads</option>
              <option value="Rencana Survei">Rencana Survei 📅</option>
              <option value="Survey">Survey</option>
              <option value="Negosiasi">Negosiasi</option>
              <option value="Booking">Booking</option>
              <option value="Refund">Refund (Batal/Reject)</option>
              <option value="Closing">Closing</option>
              <option value="Not Qualified (NQ)">Not Qualified (NQ)</option>
            </select>
          </div>

          {/* Quality filter (Layer 2: Suspect / Spam / NQ / Valid Net) */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 font-medium">
            <Sparkles className="w-3 h-3 text-indigo-500 shrink-0" />
            <span>Kualitas:</span>
            <select
              value={qualityFilter}
              onChange={(e) => {
                setQualityFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="bg-transparent border-none p-0 focus:outline-none focus:ring-0 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
              title="Filter Kualitas Lead (Suspect, Spam, NQ, atau Valid Non-Spam)"
            >
              <option value="All">Semua Kualitas</option>
              <option value="ValidNet">Leads Valid (Non-Spam)</option>
              <option value="Suspect">Suspect (Belum Respon)</option>
              <option value="Spam">Spam / Tak Jelas</option>
              <option value="NQ">Not Qualified (NQ)</option>
            </select>
          </div>

           {/* Sources filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 font-medium font-sans">
            <SlidersHorizontal className="w-3 h-3 text-orange-500 shrink-0" />
            <span>Sumber:</span>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="bg-transparent border-none p-0 focus:outline-none focus:ring-0 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
            >
              <option value="All">Semua Sumber</option>
              <option value="WhatsApp / Fonnte">WhatsApp / Fonnte</option>
              <option value="Meta Ads Facebook">Meta Ads FB</option>
              <option value="Hunter Instagram">Hunter IG</option>
              <option value="Hunter TikTok">Hunter TikTok</option>
              <option value="Affiliate Agen">Affiliate Agen</option>
              <option value="Referral Client">Referral Client</option>
              <option value="Stand Event Mall">Stand Event Mall</option>
              <option value="Canvasing">Canvasing</option>
              <option value="Live TikTok">Live TikTok</option>
              <option value="Marketplace">Marketplace</option>
              <option value="Lainnya">Lainnya</option>
            </select>
          </div>

          {/* Database category filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 font-medium">
            <Layers className="w-3 h-3 text-orange-500 shrink-0" />
            <span>Kat:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-transparent border-none p-0 focus:outline-none focus:ring-0 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
            >
              <option value="All">Semua Kategori</option>
              <option value="Repeat">🔁 Masuk Ulang (Repeat)</option>
              <option value="Database Baru">Database Baru</option>
              <option value="Database Lama">Database Lama</option>
              <option value="Walk-In">Walk-In</option>
              <option value="Event">Event</option>
            </select>
          </div>

          {/* Payment Method filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 font-medium">
            <CreditCard className="w-3 h-3 text-orange-500 shrink-0" />
            <span>Bayar:</span>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="bg-transparent border-none p-0 focus:outline-none focus:ring-0 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
              title="Filter Berdasarkan Metode Pembayaran"
            >
              <option value="All">Semua Skema</option>
              <option value="KPR">KPR Bank</option>
              <option value="Cash Bertahap">Cash Bertahap</option>
              <option value="Cash Keras">Cash Keras</option>
            </select>
          </div>

          {/* Sales filter */}
          {currentUser?.role !== "Sales" && (
            <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 font-medium">
              <UserCheck className="w-3 h-3 text-orange-500 shrink-0" />
              <span>Sales:</span>
              <select
                value={salesFilter}
                onChange={(e) => setSalesFilter(e.target.value)}
                className="bg-transparent border-none p-0 focus:outline-none focus:ring-0 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer animate-none"
              >
                <option value="All">Semua Sales</option>
                {activeTeamMembers.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Date range filter */}
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 font-medium">
            <Calendar className="w-3 h-3 text-orange-500 shrink-0" />
            <span>Tanggal:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setCurrentPage(1); }}
              className="bg-transparent border-none p-0 focus:outline-none focus:ring-0 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer text-[10px] w-24"
              title="Dari Tanggal"
            />
            <span className="text-slate-400 font-normal font-sans mx-0.5">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setCurrentPage(1); }}
              className="bg-transparent border-none p-0 focus:outline-none focus:ring-0 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer text-[10px] w-24"
              title="Sampai Tanggal"
            />
            <select
              value={dateFilterMode}
              onChange={(e) => { setDateFilterMode(e.target.value as "all_activity" | "created_only"); setCurrentPage(1); }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 focus:outline-none focus:ring-0 text-[10px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer ml-0.5"
              title="Pilih cakupan filter tanggal: semua aktivitas (masuk baru + chat ulang) atau khusus lead baru masuk agar cocok dengan Total Leads di Laporan"
            >
              <option value="all_activity">Masuk + Chat Ulang</option>
              <option value="created_only">Hanya Lead Baru</option>
            </select>
            {(startDate || endDate || dateFilterMode !== "all_activity") && (
              <button
                type="button"
                onClick={() => { setStartDate(""); setEndDate(""); setDateFilterMode("all_activity"); setCurrentPage(1); }}
                className="text-[10px] font-bold text-red-500 hover:text-red-700 bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 rounded border border-red-500/10 ml-0.5"
                title="Reset Tanggal"
              >
                Reset
              </button>
            )}
          </div>

          {/* Urutkan (Sorting) filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500 font-medium">
            <ArrowUpDown className="w-3.5 h-3.5 text-orange-500 shrink-0" />
            <span>Urutkan:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-transparent border-none p-0 focus:outline-none focus:ring-0 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer text-[11px]"
            >
              <option value="createdAt-desc">Terbaru Masuk</option>
              <option value="createdAt-asc">Terlama Masuk</option>
              <option value="nama-asc">Nama (A-Z)</option>
              <option value="nama-desc">Nama (Z-A)</option>
              <option value="status-asc">Status (A-Z)</option>
              <option value="pembayaran-asc">Metode Bayar (KPR - Cash)</option>
              <option value="pembayaran-desc">Metode Bayar (Cash - KPR)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Table Card (Desktop) */}
      <div className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800/80 shadow-sm overflow-hidden ${
        selectedLeadIds.length > 0 ? "mb-16" : ""
      } ${
        viewMode === "cards" ? "hidden" : viewMode === "table" ? "block" : "hidden md:block"
      }`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse font-sans">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800/80 text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                <th className="py-3 px-4 pl-5 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={paginatedLeads.length > 0 && paginatedLeads.every(l => selectedLeadIds.includes(l.id))}
                    onChange={() => {
                      const pageIds = paginatedLeads.map(l => l.id);
                      const allPageSelected = pageIds.length > 0 && pageIds.every(id => selectedLeadIds.includes(id));
                      if (allPageSelected) {
                        setSelectedLeadIds(prev => prev.filter(id => !pageIds.includes(id)));
                      } else {
                        setSelectedLeadIds(prev => Array.from(new Set([...prev, ...pageIds])));
                      }
                    }}
                    className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer w-4 h-4"
                    title="Pilih Prospek di Halaman Ini"
                  />
                </th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Nama Prospek</th>
                <th className="py-3 px-4">Nomor WhatsApp</th>
                <th className="py-3 px-4">Proyek & Tipe</th>
                <th className="py-3 px-4">Tahapan FU</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Sumber Lead</th>
                <th className="py-3 px-4">Penginput & Ditugaskan</th>
                <th className="py-3 px-4 text-center">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {/* Master Select Across Pages Banner */}
              {paginatedLeads.length > 0 && paginatedLeads.every(l => selectedLeadIds.includes(l.id)) && filteredList.length > paginatedLeads.length && (
                <tr className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/40 text-amber-900 dark:text-amber-200 text-xs text-center font-medium">
                  <td colSpan={10} className="py-2.5 px-4">
                    {filteredList.every(l => selectedLeadIds.includes(l.id)) ? (
                      <span>
                        Seluruh <strong>{filteredList.length}</strong> prospek telah terpilih.{" "}
                        <button
                          type="button"
                          onClick={() => setSelectedLeadIds([])}
                          className="text-blue-600 dark:text-blue-400 font-bold underline ml-1 cursor-pointer"
                        >
                          Batalkan pilihan
                        </button>
                      </span>
                    ) : (
                      <span>
                        Semua <strong>{paginatedLeads.length}</strong> prospek di halaman ini terpilih.{" "}
                        <button
                          type="button"
                          onClick={() => {
                            const allFilteredIds = filteredList.map(l => l.id);
                            setSelectedLeadIds(allFilteredIds);
                          }}
                          className="text-blue-600 dark:text-blue-400 font-bold underline ml-1.5 cursor-pointer bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800"
                        >
                          Pilih semua {filteredList.length} prospek di seluruh halaman
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              )}

              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    Tidak menemukan prospek yang cocok dengan kueri filter pelacakan.
                  </td>
                </tr>
              ) : (
                paginatedLeads.map((lead, idx) => {
                  const sAgent = teamMembers.find(t => t.id === lead.assignedSalesId || t.name.toLowerCase() === (lead.assignedSalesId || "").toLowerCase());
                  const assignedSalesDisplay = lead.assignedSalesName || sAgent?.name || (lead.assignedSalesId && lead.assignedSalesId !== "unassigned" ? lead.assignedSalesId : "Unassigned");
                  const inputSalesDisplay = lead.inputtedBySalesName || teamMembers.find(t => t.id === lead.inputtedBySalesId)?.name || "System";
                  const isChecked = selectedLeadIds.includes(lead.id);

                  return (
                    <tr 
                      key={`${lead.id || 'lead'}-${idx}`} 
                      onClick={() => {
                        setSelectedLeadId(lead.id);
                        setDrawerTab('profile');
                        setShowDetailDrawer(true);
                      }}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/20 text-slate-700 dark:text-slate-300 cursor-pointer transition-colors ${
                        isChecked ? 'bg-red-50/60 dark:bg-red-950/20 border-l-4 border-red-500 font-medium' : ''
                      }`}
                    >
                      <td className="py-3 px-4 pl-5 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            setSelectedLeadIds(prev => 
                              prev.includes(lead.id) ? prev.filter(id => id !== lead.id) : [...prev, lead.id]
                            );
                          }}
                          className="rounded text-red-600 focus:ring-red-500 cursor-pointer w-4 h-4 accent-red-600 border-red-300"
                          title="Pilih Prospek"
                        />
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-500 dark:text-slate-400">
                        {(() => {
                          const createdDay = lead.createdAt ? toWibDateString(lead.createdAt) || "-" : "-";
                          const inboundDay = lead.lastInboundAt ? toWibDateString(lead.lastInboundAt) : "";
                          const hasNewerInbound =
                            dateFilterMode !== "created_only" &&
                            Boolean(inboundDay && createdDay !== "-" && inboundDay > createdDay);
                          return (
                            <div>
                              <span className={hasNewerInbound ? "font-bold text-amber-700 dark:text-amber-400" : ""}>
                                {hasNewerInbound ? inboundDay : createdDay}
                              </span>
                              {hasNewerInbound && (
                                <span
                                  className="block text-[9.5px] text-slate-400 dark:text-slate-500 font-sans mt-0.5"
                                  title={`Tanggal pertama kali masuk database (WIB): ${createdDay}`}
                                >
                                  Awal: {createdDay}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-950 dark:text-slate-100">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{lead.nama}</span>
                            {(Number(lead.inboundCount) || 1) >= 2 && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700/60 text-[9.5px] font-bold tracking-tight"
                                title={`Konsumen ini sudah masuk ke WA CS/Admin sebanyak ${lead.inboundCount}x${lead.lastInboundSource ? ` • Sumber terbaru: ${lead.lastInboundSource}` : ""}${lead.createdAt ? ` • Daftar awal (WIB): ${toWibDateString(lead.createdAt)}` : ""}`}
                              >
                                🔁 Masuk WA {lead.inboundCount}x
                              </span>
                            )}
                          </div>
                          <span className="text-[9px] text-slate-400 font-medium block mt-0.5">
                            {lead.kategoriLeads}
                            {(Number(lead.inboundCount) || 1) >= 2 && lead.lastInboundSource
                              ? ` • Terbaru: ${lead.lastInboundSource}`
                              : ""}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono select-all">
                        <div className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>+{lead.nomorWa}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-600 dark:text-slate-300">
                        <div>
                          <span>{lead.namaProyek}</span>
                          <span className="text-[10px] text-slate-400 block font-normal">{lead.typeMinat}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center font-mono">
                        <div className="flex items-center gap-1.5 justify-center">
                          <div className="w-10 bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-600" style={{ width: `${(lead.followUpStage / 14) * 100}%` }} />
                          </div>
                          <span className="font-bold text-[10px] text-blue-600">t-{lead.followUpStage}</span>
                          {lead.followUpStage < 14 ? (
                            <button
                              type="button"
                              onClick={(e) => handleQuickStepUp(lead, e)}
                              title={`Naikkan ke Tahap ${lead.followUpStage + 1} (Quick-Step)`}
                              className="p-1 hover:bg-orange-100 dark:hover:bg-orange-950/50 text-orange-600 dark:text-orange-400 rounded transition-all active:scale-90 cursor-pointer font-bold text-[9px] flex items-center gap-0.5 border border-orange-200 dark:border-orange-850 shrink-0 ml-0.5"
                            >
                              <Zap className="w-2.5 h-2.5 fill-orange-500" />
                              <span>+1</span>
                            </button>
                          ) : (
                            <span className="text-[9px] font-bold text-emerald-600 ml-1">✓Max</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {(() => {
                          const q = resolveLeadQuality(lead);
                          if (lead.status === "Not Qualified (NQ)") {
                            if (q === "Spam") {
                              return (
                                <div className="flex flex-col items-start gap-0.5">
                                  <span
                                    className="px-2 py-0.5 text-[9.5px] font-extrabold rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 inline-flex items-center gap-1"
                                    title={`🚫 SPAM: ${lead.nqReason || "Pesan promosi / tidak jelas / bot — dikecualikan dari pengingat FU"}`}
                                  >
                                    <span>🚫 Spam</span>
                                  </span>
                                  {lead.nqReason && (
                                    <span className="text-[9px] text-slate-400 truncate max-w-[130px]" title={lead.nqReason}>
                                      {lead.nqReason}
                                    </span>
                                  )}
                                </div>
                              );
                            }
                            return (
                              <div className="flex flex-col items-start gap-0.5">
                                {getLeadNqTier(lead) === "hot" ? (
                                  <span
                                    className="px-2 py-0.5 text-[9.5px] font-extrabold rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-orange-700 dark:text-orange-300 border border-orange-500/30 inline-flex items-center gap-1 shadow-xs"
                                    title="🔥 HOT NQ: Pernah survei / minat tinggi / kendala KPR perbankan. Prioritas tinggi untuk dialihkan ke bank lain atau tipe rumah lain."
                                  >
                                    <span>🔥 Hot NQ</span>
                                  </span>
                                ) : (
                                  <span
                                    className="px-2 py-0.5 text-[9.5px] font-bold rounded-full bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30 inline-flex items-center gap-1"
                                    title="❄️ NQ: Tidak memenuhi kriteria produk/budget/lokasi."
                                  >
                                    <span>❄️ Cold NQ</span>
                                  </span>
                                )}
                                {lead.nqReason && (
                                  <span className="text-[9px] text-slate-400 truncate max-w-[130px]" title={lead.nqReason}>
                                    {lead.nqReason}
                                  </span>
                                )}
                              </div>
                            );
                          }
                          return (
                            <div className="flex flex-col items-start gap-0.5">
                              <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${statusColors[lead.status] || "bg-slate-100"}`}>
                                {lead.status}
                              </span>
                              {lead.status === "Cold Leads" && (
                                <span
                                  className={`px-1.5 py-0.2 text-[8.5px] font-bold rounded ${
                                    q === "Spam"
                                      ? "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                                      : "bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                                  }`}
                                >
                                  {q === "Spam" ? "🚫 Spam" : "👀 Suspect"}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-slate-500 dark:text-slate-400 text-[10px] font-semibold">{lead.sumberLeads}</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[10px] text-slate-600 dark:text-slate-300 font-semibold leading-normal">
                          <div className="flex flex-col">
                            <span><span className="text-slate-400 font-normal">Input:</span> {inputSalesDisplay}</span>
                            <span className="mt-0.5"><span className="text-slate-400 font-normal">Assigned:</span> <strong className="text-slate-800 dark:text-slate-100 font-bold">{assignedSalesDisplay}</strong></span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={(e) => openEditModal(lead, e)}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-600 dark:text-slate-400"
                            title="Edit Lead"
                          >
                            <SlidersHorizontal className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteConfirmation({
                                isOpen: true,
                                type: "single",
                                targetId: lead.id,
                                targetName: lead.nama
                              });
                            }}
                            className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/30 rounded text-red-500"
                            title="Hapus Lead"
                          >
                            <Trash2 className="w-4 h-4" />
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

        {/* Desktop Pagination Bar */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>Baris per halaman:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={9999}>Semua ({filteredList.length})</option>
            </select>
            <span className="text-slate-400 ml-2 font-mono">
              {filteredList.length === 0 ? "0 data" : `${(safeCurrentPage - 1) * (pageSize >= 9999 ? filteredList.length : pageSize) + 1} - ${Math.min(safeCurrentPage * (pageSize >= 9999 ? filteredList.length : pageSize), filteredList.length)} dari ${filteredList.length} prospek`}
            </span>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1 font-sans">
              <button
                type="button"
                disabled={safeCurrentPage === 1}
                onClick={() => setCurrentPage(1)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 font-bold transition-colors cursor-pointer"
                title="Halaman Pertama"
              >
                «
              </button>
              <button
                type="button"
                disabled={safeCurrentPage === 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 font-bold transition-colors cursor-pointer"
                title="Halaman Sebelumnya"
              >
                ‹
              </button>

              <span className="px-3 py-1 font-bold text-slate-800 dark:text-slate-100 font-mono">
                Hal {safeCurrentPage} dari {totalPages}
              </span>

              <button
                type="button"
                disabled={safeCurrentPage === totalPages}
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 font-bold transition-colors cursor-pointer"
                title="Halaman Selanjutnya"
              >
                ›
              </button>
              <button
                type="button"
                disabled={safeCurrentPage === totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 font-bold transition-colors cursor-pointer"
                title="Halaman Terakhir"
              >
                »
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile / Responsive Card View (Ramah Handphone & Quick-Step) */}
      <div className={`space-y-3.5 ${
        selectedLeadIds.length > 0 ? "pb-28" : ""
      } ${
        viewMode === "table" ? "hidden" : viewMode === "cards" ? "block" : "md:hidden"
      }`}>
        {filteredList.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-slate-200 dark:border-slate-800 text-center text-slate-400">
            Tidak menemukan prospek yang cocok dengan kueri filter pelacakan.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {paginatedLeads.map((lead, idx) => {
              const sAgent = teamMembers.find(t => t.id === lead.assignedSalesId || t.name.toLowerCase() === (lead.assignedSalesId || "").toLowerCase());
              const assignedSalesDisplay = lead.assignedSalesName || sAgent?.name || (lead.assignedSalesId && lead.assignedSalesId !== "unassigned" ? lead.assignedSalesId : "Unassigned");
              const isChecked = selectedLeadIds.includes(lead.id);

              return (
                <div 
                  key={`card-${lead.id || 'lead'}-${idx}`}
                  onClick={() => {
                    setSelectedLeadId(lead.id);
                    setDrawerTab('profile');
                    setShowDetailDrawer(true);
                  }}
                  className={`bg-white dark:bg-slate-900 border rounded-2xl p-4 shadow-xs hover:shadow-md transition-all space-y-3 relative cursor-pointer group ${
                    isChecked 
                      ? "border-red-500 bg-red-50/20 dark:bg-red-950/15" 
                      : "border-slate-200 dark:border-slate-800 hover:border-orange-300 dark:hover:border-slate-700"
                  }`}
                >
                  {/* Card Top: Checkbox, Name, Category, Status */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => {
                          setSelectedLeadIds(prev => 
                            prev.includes(lead.id) ? prev.filter(id => id !== lead.id) : [...prev, lead.id]
                          );
                        }}
                        className="rounded text-red-600 focus:ring-red-500 cursor-pointer w-4 h-4 mt-0.5 accent-red-600 shrink-0"
                        title="Pilih Prospek"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 truncate group-hover:text-orange-500 transition-colors">
                            {lead.nama}
                          </h4>
                          {(Number(lead.inboundCount) || 1) >= 2 && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700/60 text-[9.5px] font-bold shrink-0"
                              title={`Masuk ke WA CS/Admin sebanyak ${lead.inboundCount}x`}
                            >
                              🔁 Masuk WA {lead.inboundCount}x
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="font-medium bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded font-sans">
                            {lead.kategoriLeads || "Database Baru"}
                          </span>
                          <span>•</span>
                          <span className="truncate">{lead.lastInboundSource || lead.sumberLeads}</span>
                          {(() => {
                            const cardCreatedWib = lead.createdAt ? toWibDateString(lead.createdAt) : "";
                            const cardInboundWib = lead.lastInboundAt ? toWibDateString(lead.lastInboundAt) : "";
                            if (!cardInboundWib || !cardCreatedWib || cardInboundWib <= cardCreatedWib) return null;
                            return (
                              <>
                                <span>•</span>
                                <span className="text-amber-700 dark:text-amber-400 font-mono">
                                  Masuk: {cardInboundWib} (Awal: {cardCreatedWib})
                                </span>
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    </div>

                    {/* Status badge */}
                    {(() => {
                      const q = resolveLeadQuality(lead);
                      if (lead.status === "Not Qualified (NQ)") {
                        if (q === "Spam") {
                          return (
                            <span
                              className="px-2 py-0.5 text-[9.5px] font-extrabold rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 flex items-center gap-1 shrink-0"
                              title={lead.nqReason || "Spam / Tidak Jelas"}
                            >
                              🚫 Spam
                            </span>
                          );
                        }
                        return getLeadNqTier(lead) === "hot" ? (
                          <span
                            className="px-2 py-0.5 text-[9.5px] font-extrabold rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-orange-700 dark:text-orange-300 border border-orange-500/30 flex items-center gap-1 shrink-0"
                            title="🔥 HOT NQ: Pernah survei / minat tinggi / kendala KPR perbankan"
                          >
                            🔥 Hot NQ
                          </span>
                        ) : (
                          <span
                            className="px-2 py-0.5 text-[9.5px] font-bold rounded-full bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30 flex items-center gap-1 shrink-0"
                            title={lead.nqReason || "Not Qualified"}
                          >
                            ❄️ Cold NQ
                          </span>
                        );
                      }
                      return (
                        <div className="flex flex-col items-end gap-0.5 shrink-0">
                          <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${statusColors[lead.status] || "bg-slate-100"}`}>
                            {lead.status}
                          </span>
                          {lead.status === "Cold Leads" && (
                            <span className="text-[8.5px] font-bold text-sky-600 dark:text-sky-400">
                              {q === "Spam" ? "🚫 Spam" : "👀 Suspect"}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Project and Unit Info */}
                  <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-850 flex items-center justify-between gap-2 text-xs">
                    <div className="truncate">
                      <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-bold truncate">
                        <Building className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                        <span className="truncate">{lead.namaProyek || "Semua Proyek"}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 block truncate pl-5">
                        {lead.typeMinat || "Tipe Standar"} • {lead.pembayaran}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[9px] text-slate-400 block uppercase font-bold">Assigned</span>
                      <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-300 max-w-[100px] truncate block">
                        {assignedSalesDisplay}
                      </span>
                    </div>
                  </div>

                  {/* WhatsApp Phone Info */}
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 pt-0.5">
                    <div className="flex items-center gap-1.5 font-mono font-medium select-all">
                      <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>+{lead.nomorWa}</span>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {lead.domisili ? `📍 ${lead.domisili}` : ""}
                    </span>
                  </div>

                  {/* ⚡ STAR FEATURE: Follow Up Progress & 1-Tap Quick Stepper */}
                  <div className="bg-gradient-to-br from-orange-50/70 via-amber-50/50 to-orange-50/70 dark:from-orange-950/20 dark:via-amber-950/15 dark:to-orange-950/20 p-3 rounded-xl border border-orange-200/70 dark:border-orange-900/40 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[11px] text-orange-700 dark:text-orange-400 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Progress: Tahap {lead.followUpStage} dari 14
                      </span>
                      <span className="font-mono text-[10px] font-bold text-orange-600 dark:text-orange-400 bg-orange-100 dark:bg-orange-950/60 px-1.5 py-0.2 rounded-md">
                        {((lead.followUpStage / 14) * 100).toFixed(0)}%
                      </span>
                    </div>

                    {/* 14 segmented mini-bars */}
                    <div className="flex gap-1 h-1.5 w-full">
                      {Array.from({ length: 14 }).map((_, idx) => (
                        <div
                          key={idx}
                          className={`flex-1 h-full rounded-full transition-all ${
                            idx < lead.followUpStage
                              ? "bg-orange-500 shadow-2xs"
                              : "bg-slate-200 dark:bg-slate-800"
                          }`}
                          title={`Tahap ${idx + 1}`}
                        />
                      ))}
                    </div>

                    {/* Quick Action Stepper Button (Touch-Friendly, 1-Click) */}
                    {lead.followUpStage < 14 ? (
                      <button
                        type="button"
                        onClick={(e) => handleQuickStepUp(lead, e)}
                        className="w-full py-2.5 px-3 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 active:scale-98 text-white font-extrabold text-xs rounded-xl shadow-md shadow-orange-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer min-h-[42px]"
                        title="Klik 1 kali untuk langsung menaikkan tahap follow up"
                      >
                        <Zap className="w-4 h-4 fill-white shrink-0" />
                        <span>⚡ NAIK KE TAHAP FU-{lead.followUpStage + 1} (1-Ketukan)</span>
                      </button>
                    ) : (
                      <div className="w-full py-2 px-3 bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800/80 rounded-xl text-center text-xs font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Tahap Maksimal Selesai (FU-14)</span>
                      </div>
                    )}
                  </div>

                  {/* Card Bottom Quick Actions */}
                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80" onClick={(e) => e.stopPropagation()}>
                    <a
                      href={`https://wa.me/${lead.nomorWa}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold rounded-lg border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center gap-1 transition-colors"
                      title="Buka Chat WhatsApp"
                    >
                      <Phone className="w-3 h-3 text-emerald-600" />
                      <span>Chat WA</span>
                    </a>

                    <a
                      href={`tel:+${lead.nomorWa}`}
                      className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1 transition-colors"
                      title="Telepon Kontak"
                    >
                      <Phone className="w-3 h-3 text-blue-500" />
                      <span className="hidden xs:inline">Telepon</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLeadId(lead.id);
                        setDrawerTab('profile');
                        setShowDetailDrawer(true);
                      }}
                      className="py-1.5 px-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      title="Buka Detail Prospek"
                    >
                      <span>Detail</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => openEditModal(lead, e)}
                      className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                      title="Edit Prospek"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteConfirmation({
                          isOpen: true,
                          type: "single",
                          targetId: lead.id,
                          targetName: lead.nama
                        });
                      }}
                      className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg text-red-500 transition-colors cursor-pointer"
                      title="Hapus Prospek"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mobile Pagination Card */}
          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center justify-between w-full">
              <span className="text-[11px] font-medium">Tampilkan per halaman:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={9999}>Semua ({filteredList.length})</option>
              </select>
            </div>

            <div className="text-[11px] text-slate-400 font-mono">
              {filteredList.length === 0 ? "0 data" : `${(safeCurrentPage - 1) * (pageSize >= 9999 ? filteredList.length : pageSize) + 1} - ${Math.min(safeCurrentPage * (pageSize >= 9999 ? filteredList.length : pageSize), filteredList.length)} dari ${filteredList.length} prospek`}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2 w-full justify-center pt-2 border-t border-slate-100 dark:border-slate-800/80">
                <button
                  type="button"
                  disabled={safeCurrentPage === 1}
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 disabled:opacity-30 disabled:cursor-not-allowed font-bold text-xs"
                >
                  ‹ Sebelumnya
                </button>
                <span className="px-2 font-bold text-slate-800 dark:text-slate-100 text-xs font-mono">
                  {safeCurrentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safeCurrentPage === totalPages}
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 disabled:opacity-30 disabled:cursor-not-allowed font-bold text-xs"
                >
                  Selanjutnya ›
                </button>
              </div>
            )}
          </div>
        </>
      )}
      </div>

      {/* RIGHT SIDE DETAILS SLIDE-OVER DRAWER */}
      {showDetailDrawer && activeLead && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/40 backdrop-blur-xs transition-opacity overflow-hidden">
          <div 
            className="w-full max-w-lg bg-white dark:bg-slate-950 h-full shadow-2xl flex flex-col justify-between border-l border-slate-200 dark:border-slate-800 transition-transform duration-300 translate-x-0"
            id="lead-detail-panel"
          >
            {/* Drawer Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-orange-400 tracking-wider">Detail Klien CRM</span>
                <h3 className="text-base font-bold text-slate-100 truncate">{activeLead.nama}</h3>
              </div>
              <button 
                onClick={() => {
                  setShowDetailDrawer(false);
                  setAiAnalysisResult("");
                  setAiMessageResult("");
                  setAiProbability(null);
                }}
                className="p-2 hover:bg-slate-800 rounded bg-slate-950/20 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Action Bar to call/WA directly */}
            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <span className="text-[10px] text-slate-400">Assigned: <strong className="text-slate-700 dark:text-slate-300">{teamMembers.find(t=>t.id === activeLead.assignedSalesId)?.name || 'Helper'}</strong></span>
              <a
                href={`https://wa.me/${activeLead.nomorWa}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-[11px] font-bold rounded-lg transition-colors shadow"
              >
                <Phone className="w-3 h-3 text-white" />
                <span>Kirim WA (+{activeLead.nomorWa})</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>

            {/* Quick Promotion Ribbon */}
            {(() => {
              const STATUS_ORDER: LeadStatus[] = [
                "Cold Leads",
                "Warm Leads",
                "Hot Leads",
                "Rencana Survei",
                "Survey",
                "Negosiasi",
                "Booking",
                "Closing"
              ];
              const currentIdx = STATUS_ORDER.indexOf(activeLead.status);
              const nextStatus = currentIdx !== -1 && currentIdx < STATUS_ORDER.length - 1 ? STATUS_ORDER[currentIdx + 1] : null;
              const isNQ = activeLead.status === "Not Qualified (NQ)";
              
              if (!nextStatus && isNQ) return null;
              
              return (
                <div className="bg-amber-50/85 dark:bg-amber-950/20 border-b border-amber-100 dark:border-amber-900/30 p-2.5 px-4 flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0 text-xs animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="flex items-center gap-2 min-w-0 w-full sm:w-auto">
                    <div className="p-1 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400">
                      <TrendingUp className="w-4 h-4 shrink-0" />
                    </div>
                    <div className="truncate">
                      <span className="text-[9px] uppercase font-bold text-amber-600 dark:text-amber-400 block leading-none">Tahapan Prospek</span>
                      <span className="font-black text-slate-800 dark:text-slate-200 truncate block mt-0.5">
                        Status: <span className="text-orange-500 font-bold">{activeLead.status}</span>
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
                    {!isNQ && activeLead.status !== "Closing" && (
                      <button
                        type="button"
                        onClick={() => handlePromoteLead(activeLead.id, activeLead.status, activeLead.followUpStage, "Not Qualified (NQ)")}
                        className="bg-red-500 hover:bg-red-600 text-white font-black text-[10px] py-1.5 px-3 rounded-lg flex items-center gap-1 transition-all active:scale-95 shadow-sm shadow-red-500/20 shrink-0"
                        title="Tandai prospek tidak memenuhi kualifikasi produk Arcadia"
                      >
                        <span>Tandai NQ</span>
                      </button>
                    )}
                    {nextStatus && (
                      <button
                        type="button"
                        onClick={() => handlePromoteLead(activeLead.id, activeLead.status, activeLead.followUpStage, nextStatus)}
                        className="bg-amber-500 hover:bg-amber-600 dark:bg-amber-600 dark:hover:bg-amber-500 text-white font-black text-[10px] py-1.5 px-3 rounded-lg flex items-center gap-1 transition-all active:scale-95 shadow-sm shadow-amber-500/20 shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Naikkan Ke: {nextStatus}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* 1-Click Lead Quality Classification Bar (Suspect / Spam / NQ) */}
            {(() => {
              const resolvedQ = resolveLeadQuality(activeLead);
              const isTerminalDeal = activeLead.status === "Booking" || activeLead.status === "Closing";
              if (isTerminalDeal) return null;

              return (
                <div className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 px-4 py-2 space-y-1.5 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="font-bold uppercase tracking-wider text-slate-400">Kualitas:</span>
                      <span
                        className={`px-2 py-0.5 rounded font-extrabold ${
                          resolvedQ === "Spam"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            : resolvedQ === "NQ"
                              ? "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              : resolvedQ === "Suspect"
                                ? "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                                : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        }`}
                      >
                        {resolvedQ === "Progressed" ? "Valid (Terkualifikasi)" : resolvedQ}
                      </span>
                      {activeLead.nqReason && (resolvedQ === "Spam" || resolvedQ === "NQ") && (
                        <span className="text-[10px] text-slate-500 truncate max-w-[140px]" title={activeLead.nqReason}>
                          • {activeLead.nqReason}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleClassifyLeadQuality(activeLead, "Suspect")}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer border ${
                          resolvedQ === "Suspect"
                            ? "bg-sky-600 text-white border-sky-600 shadow-xs"
                            : "bg-white dark:bg-slate-950 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800 hover:bg-sky-50 dark:hover:bg-sky-950/40"
                        }`}
                        title="Hanya klik / belum respon — tetap aktif di pengingat FU 1-5"
                      >
                        👀 Suspect
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClassifyLeadQuality(activeLead, "Spam", "Spam Promosi / Tidak Jelas")}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer border ${
                          resolvedQ === "Spam"
                            ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                            : "bg-white dark:bg-slate-950 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        }`}
                        title="Spam promosi / bot / salah sambung — hentikan pengingat FU otomatis"
                      >
                        🚫 Spam
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClassifyLeadQuality(activeLead, "NQ", "Tidak Memenuhi Kualifikasi")}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer border ${
                          resolvedQ === "NQ"
                            ? "bg-slate-700 text-white border-slate-700 shadow-xs"
                            : "bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        }`}
                        title="Sudah respon tapi tidak masuk kriteria (SLIK, Budget, Lokasi)"
                      >
                        ❄️ NQ
                      </button>
                    </div>
                  </div>

                  {/* Quick 1-click reason chips when Spam or NQ */}
                  {(resolvedQ === "NQ" || resolvedQ === "Spam") && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <span className="text-[9px] font-semibold text-slate-400 mr-0.5">Alasan:</span>
                      {(resolvedQ === "Spam" ? SPAM_REASON_PRESETS : NQ_REASON_PRESETS).map((reason) => {
                        const isSelected = activeLead.nqReason === reason;
                        return (
                          <button
                            key={reason}
                            type="button"
                            onClick={() => handleClassifyLeadQuality(activeLead, resolvedQ, reason)}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-semibold cursor-pointer border transition-colors ${
                              isSelected
                                ? "bg-indigo-600 text-white border-indigo-600"
                                : "bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                            }`}
                          >
                            {reason}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Quick Stepper Bar (Tahap 1-14) in Drawer */}
            <div className="bg-gradient-to-r from-orange-500/10 via-amber-500/10 to-orange-500/10 border-b border-orange-200/60 dark:border-orange-900/40 p-2.5 px-4 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="p-1 rounded-lg bg-orange-100 dark:bg-orange-950 text-orange-600 dark:text-orange-400">
                  <Zap className="w-4 h-4 fill-orange-500 shrink-0" />
                </div>
                <div className="truncate">
                  <span className="text-[9px] uppercase font-bold text-orange-600 dark:text-orange-400 block leading-none">Tangga Follow Up</span>
                  <span className="font-extrabold text-slate-800 dark:text-slate-100 text-xs">
                    Tahap {activeLead.followUpStage} / 14
                  </span>
                </div>
              </div>
              {activeLead.followUpStage < 14 ? (
                <button
                  type="button"
                  onClick={() => handleQuickStepUp(activeLead)}
                  className="bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-[11px] py-1.5 px-3 rounded-lg flex items-center gap-1.5 transition-all active:scale-95 shadow-sm shadow-orange-600/25 shrink-0 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 fill-white" />
                  <span>⚡ Naik ke FU-{activeLead.followUpStage + 1}</span>
                </button>
              ) : (
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-1 rounded-lg flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>FU-14 Selesai</span>
                </span>
              )}
            </div>

            {/* Drawer Tabs Selection */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 text-xs shrink-0 font-medium">
              {(["profile", "followup", "timeline", "ai"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setDrawerTab(tab)}
                  className={`flex-1 py-3 text-center transition-colors border-b-2 font-semibold ${
                    drawerTab === tab 
                      ? "border-orange-500 text-orange-600 dark:text-orange-400" 
                      : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  {tab === "profile" ? "Profil" : tab === "followup" ? "+ Progress" : tab === "timeline" ? "Timeline" : "AI Assistant"}
                </button>
              ))}
            </div>

            {/* Drawer Inner Scroll Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              
              {/* Profile TAB */}
              {drawerTab === "profile" && (
                <div className="space-y-4">
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-3 bg-slate-50 dark:bg-slate-900 text-xs rounded-xl border border-slate-100 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Domisili</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        {activeLead.domisili || "Yogyakarta"}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-900 text-xs rounded-xl border border-slate-100 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Pekerjaan</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        {activeLead.pekerjaan || "Wiraswasta"}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-3 bg-slate-50 dark:bg-slate-900 text-xs rounded-xl border border-slate-100 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Tanggal Masuk (Registrasi)</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 font-mono">
                        <Calendar className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        {activeLead.createdAt ? new Date(activeLead.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : "-"}
                      </span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-900 text-xs rounded-xl border border-slate-100 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block mb-1">Jadwal / Tanggal Survei</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 font-mono">
                        <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        {activeLead.surveyDate ? new Date(activeLead.surveyDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : "Belum Dijadwalkan"}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                    <h4 className="font-bold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-1 flex items-center gap-1.5">
                      <Building className="w-4 h-4 text-orange-600" />
                      Informasi Minat Hunian
                    </h4>
                    <div className="grid grid-cols-2 gap-3 pt-1 text-slate-600 dark:text-slate-300">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Proyek</span>
                        <strong className="text-slate-800 dark:text-slate-100 font-semibold">{activeLead.namaProyek}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Tipe Minat</span>
                        <strong className="text-slate-850 dark:text-slate-100 font-semibold">{activeLead.typeMinat}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Metode Pembayaran</span>
                        <strong className="text-slate-800 dark:text-slate-100 font-semibold">{activeLead.pembayaran}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block mb-1">Status Lead (Klik untuk Ubah)</span>
                        <select
                          value={activeLead.status}
                          onChange={(e) => {
                            const newStatus = e.target.value as LeadStatus;
                            updateLead({
                              ...activeLead,
                              status: newStatus
                            });
                            addFollowUp(
                              activeLead.id,
                              {
                                stage: activeLead.followUpStage,
                                note: `Status diubah secara manual via panel profil ke '${newStatus}'`,
                                status: newStatus,
                                type: "whatsapp",
                              },
                              newStatus,
                              activeLead.followUpStage
                            );
                          }}
                          className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1.5 px-2.5 rounded-lg font-bold text-xs text-orange-600 focus:outline-none focus:ring-1 focus:ring-orange-500 cursor-pointer"
                        >
                          <option value="Cold Leads">Cold Leads ❄️</option>
                          <option value="Warm Leads">Warm Leads 🔥</option>
                          <option value="Hot Leads">Hot Leads 💥</option>
                          <option value="Rencana Survei">Rencana Survei 📅</option>
                          <option value="Survey">Survey 📍</option>
                          <option value="Negosiasi">Negosiasi 💬</option>
                          <option value="Booking">Booking 💰</option>
                          <option value="Refund">Refund (Batal / Reject) 🛑</option>
                          <option value="Closing">Closing 🎉</option>
                          <option value="Not Qualified (NQ)">Not Qualified (NQ) 🚫</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Fitur Catatan Cepat / Feedback Customer (Kotak Merah Screenshot 1) */}
                  <div className="p-3 bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/10 rounded-xl border border-amber-200/80 dark:border-amber-900/50 space-y-1.5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-amber-700 dark:text-amber-400 uppercase font-black flex items-center gap-1.5 tracking-wide">
                        <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        Catatan Cepat (Feedback / Alasan)
                      </span>
                      <span className="text-[9px] text-slate-500 dark:text-slate-400 font-medium">
                        Otomatis isi ke Catatan Klien
                      </span>
                    </div>
                    <select
                      value=""
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        handleQuickFeedbackAppend(val);
                      }}
                      className="w-full bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700/70 p-2 px-3 rounded-lg font-bold text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500 shadow-sm cursor-pointer"
                    >
                      <option value="" disabled>⚡ Pilih Alasan / Feedback Cepat...</option>
                      {QUICK_FEEDBACK_OPTIONS.map((grp) => (
                        <optgroup key={grp.category} label={grp.category}>
                          {grp.options.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 text-xs">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Catatan Klien</span>
                      {!isEditingInlineNotes && (
                        <button 
                          type="button"
                          onClick={() => {
                            setInlineNotesValue(activeLead.catatan || "");
                            setIsEditingInlineNotes(true);
                          }}
                          className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-bold"
                        >
                          <Edit2 className="w-2.5 h-2.5" /> Edit Cepat
                        </button>
                      )}
                    </div>
                    {isEditingInlineNotes ? (
                      <div className="space-y-2 animate-in fade-in duration-150">
                        <textarea
                          value={inlineNotesValue}
                          onChange={(e) => setInlineNotesValue(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 p-2.5 rounded-lg border border-blue-500 dark:border-blue-500 text-xs text-slate-800 dark:text-slate-100 font-serif leading-relaxed italic focus:outline-none focus:ring-1 focus:ring-blue-500 min-h-[100px]"
                          placeholder="Tulis catatan detail prospek di sini..."
                          autoFocus
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setIsEditingInlineNotes(false)}
                            className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[10px] py-1.5 px-3 rounded-lg flex items-center gap-1 transition-all active:scale-95"
                          >
                            <X className="w-3 h-3" />
                            <span>Batal</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateLead({
                                ...activeLead,
                                catatan: inlineNotesValue
                              });
                              setIsEditingInlineNotes(false);
                            }}
                            className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] py-1.5 px-3 rounded-lg flex items-center gap-1 transition-all active:scale-95 shadow-sm shadow-blue-500/25"
                          >
                            <Save className="w-3 h-3" />
                            <span>Simpan</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div 
                        onClick={() => {
                          setInlineNotesValue(activeLead.catatan || "");
                          setIsEditingInlineNotes(true);
                        }}
                        className="group relative text-slate-700 dark:text-slate-300 font-serif leading-relaxed italic bg-white dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-900/50 cursor-pointer transition-all duration-150 font-medium"
                        title="Klik untuk Edit Cepat"
                      >
                        <p className="pr-6 whitespace-pre-line">
                          {activeLead.catatan ? `"${activeLead.catatan}"` : `"Belum ada catatan detail dibuat. Klik di sini untuk menambahkan catatan cepat."`}
                        </p>
                        <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity text-blue-500">
                          <Edit2 className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={(e) => openEditModal(activeLead, e)}
                      className="flex-1 py-2 sm:py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-colors"
                    >
                      Kustomisasi/Edit Data
                    </button>
                  </div>

                </div>
              )}

              {/* +Progress TAB - Logs New Follow Up Record */}
              {drawerTab === "followup" && (
                <form onSubmit={handleAddFollowUpLog} className="space-y-4">
                  <div className="p-4 bg-orange-50/55 dark:bg-orange-950/15 border border-orange-100 dark:border-orange-950/20 rounded-xl">
                    <span className="text-[11px] font-bold text-orange-700 dark:text-orange-400 flex items-center gap-1.5 uppercase leading-none mb-1">
                      <Clock className="w-3.5 h-3.5" /> Pelacak Tangga Tindak Lanjut 1-14
                    </span>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Pilih rentang tingkat follow up di properti Indonesia dari kontak awal sampai serah terima kunci (Tahap 1 s/d 14).</p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Pilih Tahap Follow Up (1-14)</label>
                      <select
                        value={fuStage}
                        onChange={(e) => setFuStage(parseInt(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 font-bold font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {Array.from({ length: 14 }).map((_, idx) => (
                          <option key={idx} value={idx + 1}>Tahap {idx + 1}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Interaksi Melalui</label>
                      <select
                        value={fuType}
                        onChange={(e) => setFuType(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="whatsapp">Hubungi via WA</option>
                        <option value="call">Sambungkan Telepon</option>
                        <option value="visit">Pertemuan Kunjungan / Survey</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Pindahkan Status Prospek (Opsional)</label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-850 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">Tetap Berada di status: {activeLead.status}</option>
                      <option value="Cold Leads">Pindahkan ke Cold Leads</option>
                      <option value="Warm Leads">Pindahkan ke Warm Leads</option>
                      <option value="Hot Leads">Pindahkan ke Hot Leads</option>
                      <option value="Rencana Survei">Pindahkan ke Rencana Survei 📅</option>
                      <option value="Survey">Pindahkan ke Survey</option>
                      <option value="Negosiasi">Pindahkan ke Negosiasi</option>
                      <option value="Booking">Pindahkan ke Booking</option>
                      <option value="Refund">Pindahkan ke Refund (Batal / Reject)</option>
                      <option value="Closing">Pindahkan ke Closing</option>
                      <option value="Not Qualified (NQ)">Pindahkan ke Not Qualified (NQ)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Catatan Interaksi & Hasil Follow Up</label>
                    <textarea
                      rows={4}
                      placeholder="Masukkan progres tindak lanjut harian secara lengkap. Misal: Prospek berminat tipe Baron, berencana tinjau lokasi di sabtu besok..."
                      value={fuNote}
                      onChange={(e) => setFuNote(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      required
                    ></textarea>
                    
                    {/* Quick Template Buttons for Sales in the Field */}
                    <div className="mt-2">
                      <span className="text-[9px] font-bold uppercase text-slate-400 block mb-1">⚡ Catatan Cepat (Klik untuk Mengisi):</span>
                      <div className="flex flex-wrap gap-1">
                        {[
                          "Sudah kirim brosur & price list via WhatsApp.",
                          "No WA aktif, minta dihubungi nanti malam.",
                          "Prospek berminat survey lokasi akhir pekan ini.",
                          "Menunggu konfirmasi pasangan / keluarga.",
                          "Tidak sesuai dengan produk Arcadia (Mark as NQ).",
                          "Prospek mengajukan penawaran harga / diskon."
                        ].map((tmpl, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setFuNote(tmpl)}
                            className="text-[9px] bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-1 rounded border border-slate-200/50 dark:border-slate-800/80 font-medium transition-colors"
                          >
                            {tmpl.length > 25 ? tmpl.substring(0, 22) + "..." : tmpl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-blue-800 hover:bg-blue-900 text-white font-bold text-xs rounded-xl shadow-md transition-transform hover:-translate-y-0.5"
                  >
                    Rekam Hasil Follow Up
                  </button>
                </form>
              )}

              {/* Timeline TAB - Vertical Events Chain */}
              {drawerTab === "timeline" && (
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest block border-b border-slate-100 dark:border-slate-800 pb-1">Perjalanan Prospek</h4>
                  <div className="relative border-l-2 border-slate-200 dark:border-slate-800 pl-4 space-y-4 ml-2">
                    {activeLead.followUpHistory.slice().reverse().map((hist, index) => {
                      const formattedDate = new Date(hist.date).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit"
                      });

                      return (
                        <div key={hist.id || index} className="relative">
                          {/* Dot item list */}
                          <span className={`absolute -left-[23px] top-1 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-950 flex items-center justify-center bg-blue-600`}>
                            {hist.type === "whatsapp" && <span className="w-1 h-1 bg-white rounded-full" />}
                          </span>

                          <div className="text-xs bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                            <div className="flex items-center justify-between mb-1 text-[10px] text-slate-400">
                              <span className="font-mono font-bold text-blue-600">Ke: {hist.stage || 1} ({hist.type})</span>
                              <span>{formattedDate}</span>
                            </div>
                            <p className="text-slate-800 dark:text-slate-200 font-sans leading-relaxed">{hist.note}</p>
                            <span className="text-[9px] text-slate-400 block mt-1 bg-slate-100 dark:bg-slate-950/40 w-max px-1.5 py-0.2 rounded font-mono font-bold text-slate-500">Oleh: {hist.performedBy}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* AI Assistant TAB */}
              {drawerTab === "ai" && (
                <div className="space-y-4">
                  <AiSessionGate compact />
                  <div className="p-4 bg-gradient-to-r from-blue-900/10 to-indigo-950/15 border border-indigo-200/40 dark:border-slate-800 rounded-xl">
                    <div className="flex items-center gap-1.5 font-bold text-indigo-700 dark:text-indigo-400 text-xs mb-1">
                      <Sparkles className="w-4 h-4 text-orange-500 animate-pulse" />
                      <span>Asisten Virtual Gemini AI</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Hubungkan profil Klien dengan pemrosesan bahasa alami untuk menghasilkan keputusan closing yang tinggi.</p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={triggerLeadAnalysis}
                      disabled={loadingAi}
                      className="flex-1 py-2 px-3 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-[10px] sm:text-xs rounded-xl flex items-center justify-center gap-1 shadow-sm transition-colors"
                    >
                      <span>Analisa Kualitas</span>
                    </button>
                    <button
                      onClick={triggerClosingPrediction}
                      disabled={loadingAi}
                      className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-[10px] sm:text-xs rounded-xl flex items-center justify-center gap-1 shadow-sm transition-colors"
                    >
                      <span>Prediksi Peluang</span>
                    </button>
                    <button
                      onClick={triggerWaMessageGenerator}
                      disabled={loadingAi}
                      className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-[10px] sm:text-xs rounded-xl flex items-center justify-center gap-1 shadow-sm transition-colors"
                    >
                      <span>Generate WA</span>
                    </button>
                  </div>

                  {loadingAi && (
                    <div className="p-12 text-center text-xs text-slate-400 flex flex-col items-center justify-center gap-2">
                      <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                      <span>Gemini sedang berpikir...</span>
                    </div>
                  )}

                  {/* AI Results presentation frame */}
                  {!loadingAi && aiAnalysisResult && (
                    <div className="p-4 bg-purple-50/50 dark:bg-purple-950/10 border border-purple-100 dark:border-purple-900/30 rounded-xl text-xs space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-purple-700 border-b border-purple-100 dark:border-purple-900/20 pb-1">
                        <span>Hasil Analisis Kualitas Klien</span>
                        {aiProbability !== null && (
                          <span className="font-mono text-orange-600 dark:text-orange-400 bg-orange-100 dark:bg-orange-950/65 px-2 py-0.2 rounded">Closing: {aiProbability}%</span>
                        )}
                      </div>
                      <div className="text-slate-700 dark:text-slate-300 leading-relaxed space-y-2 whitespace-pre-wrap font-sans">
                        {aiAnalysisResult}
                      </div>
                    </div>
                  )}

                  {!loadingAi && aiMessageResult && (
                    <div className="p-4 bg-emerald-50/50 dark:bg-emerald-950/10 border border-emerald-100 dark:border-emerald-900/30 rounded-xl text-xs space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 border-b border-emerald-100 dark:border-emerald-900/20 pb-1">
                        <span>Pesan WhatsApp Copywriter AI</span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(aiMessageResult);
                            alert("Pesan WhatsApp tersalin ke clipboard!");
                          }}
                          className="hover:underline text-[9px] text-blue-600"
                        >
                          Salin Pesan
                        </button>
                      </div>
                      <div className="text-slate-700 dark:text-slate-300 leading-relaxed font-mono whitespace-pre-wrap bg-white dark:bg-slate-950 p-2.5 rounded-lg border border-emerald-100/40 dark:border-slate-800">
                        {aiMessageResult}
                      </div>
                    </div>
                  )}

                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {/* MODAL: DAFTAR LEAD BARU (ADD MODAL) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[calc(100vh-2rem)] my-auto overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <h3 className="text-sm font-bold flex items-center gap-1.5"><PlusCircle className="w-5 h-5 text-orange-500" /> Daftarkan Prospek Lead Properti Baru</h3>
              <button onClick={() => setShowAddModal(false)} className="hover:bg-slate-850 p-1 rounded"><X className="w-4 h-4 text-white" /></button>
            </div>
            
            <form onSubmit={handleCreateLeadSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Quick instructions indicator */}
              <div className="p-3 bg-blue-500/5 border border-blue-500/10 rounded-xl text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>⚡ <strong>Mode Input Cepat:</strong> Cukup isi 3 kolom wajib di bawah ini untuk mendaftar instant dalam 5 detik!</span>
                <span className="font-mono text-[9px] bg-blue-500 text-white px-1.5 py-0.5 rounded font-black uppercase">Rapid Form</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* Nama Prospek */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Nama Lengkap Prospek <span className="text-red-500 font-extrabold">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Herry Wardhana"
                    value={newLead.nama}
                    onChange={(e) => setNewLead(prev => ({ ...prev, nama: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                {/* Nomor Wa */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Nomor WA Aktif (Kode Negara 62) <span className="text-red-500 font-extrabold">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: 62812345678"
                    value={newLead.nomorWa}
                    onChange={(e) => setNewLead(prev => ({ ...prev, nomorWa: e.target.value.replace(/[^0-9]/g, "") }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                {/* Proyek Property Dropdown */}
                <div className="sm:col-span-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Pilih Proyek Properti <span className="text-red-500 font-extrabold">*</span></label>
                  <select
                    value={newLead.namaProyek}
                    onChange={(e) => setNewLead(prev => ({ ...prev, namaProyek: e.target.value, typeMinat: "" }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-250 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {projects.map(p => (
                      <option key={p.id} value={p.name}>{p.name}</option>
                    ))}
                  </select>
                </div>

                {/* Tanggal Masuk Lead */}
                <div className="sm:col-span-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Tanggal Masuk Lead (Opsional)</label>
                  <input
                    type="date"
                    value={newLead.tanggalMasuk}
                    onChange={(e) => setNewLead(prev => ({ ...prev, tanggalMasuk: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
                  />
                </div>

                {/* COLLAPSIBLE ACCORDION FOR ALL OTHER OPTIONAL FIELDS */}
                <details className="group border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden sm:col-span-2 bg-slate-50/50 dark:bg-slate-950/20 shadow-sm">
                  <summary className="list-none flex items-center justify-between p-3.5 bg-slate-100/60 dark:bg-slate-900/40 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:hover:text-slate-100 selection:bg-transparent">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-bold">
                      <SlidersHorizontal className="w-4 h-4 text-orange-400 animate-pulse" />
                      📋 Isi Data Detail Tambahan (Pekerjaan, Domisili, Skema, dll - Opsional)
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180" />
                  </summary>

                  <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    
                    {/* Pekerjaan */}
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Pekerjaan / Jabatan (Opsional)</label>
                      <input
                        type="text"
                        placeholder="Contoh: Karyawan BUMN"
                        value={newLead.pekerjaan}
                        onChange={(e) => setNewLead(prev => ({ ...prev, pekerjaan: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* Domisili */}
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Kota Domisili (Opsional)</label>
                      <input
                        type="text"
                        placeholder="Contoh: Depok"
                        value={newLead.domisili}
                        onChange={(e) => setNewLead(prev => ({ ...prev, domisili: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* Tipe Minat Dropdown */}
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Pilih Tipe Unit Minat (Opsional)</label>
                      <select
                        value={newLead.typeMinat}
                        onChange={(e) => setNewLead(prev => ({ ...prev, typeMinat: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-250 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="">-- Pilih Tipe --</option>
                        {(() => {
                          const proj = projects.find(p => p.name === newLead.namaProyek);
                          if (!proj) return <option value="Standar">Standar</option>;
                          if (proj.unitTypes && proj.unitTypes.length > 0) {
                            return proj.unitTypes.map((u, i) => (
                              <option key={u.id || i} value={u.name}>
                                {u.name} — Rp {(u.price >= 1000000000 ? (u.price / 1000000000).toFixed(2).replace(/\.?0+$/, '') + ' M' : (u.price / 1000000).toFixed(0) + ' Jt')}
                              </option>
                            ));
                          }
                          return proj.typeUnits.map((t, i) => (
                            <option key={i} value={t}>{t}</option>
                          ));
                        })()}
                      </select>
                    </div>

                    {/* Sumber Leads */}
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Sumber Datanya Lead (Opsional)</label>
                      <select
                        value={newLead.sumberLeads}
                        onChange={(e) => setNewLead(prev => ({ ...prev, sumberLeads: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="WhatsApp / Fonnte">WhatsApp / Fonnte</option>
                        <option value="Meta Ads Facebook">Meta Ads Facebook</option>
                        <option value="Hunter Instagram">Hunter Instagram</option>
                        <option value="Hunter TikTok">Hunter TikTok</option>
                        <option value="Affiliate Agen">Affiliate Agen</option>
                        <option value="Referral Client">Referral Client</option>
                        <option value="Stand Event Mall">Stand Event Mall</option>
                        <option value="Canvasing">Canvasing</option>
                        <option value="Live TikTok">Live TikTok</option>
                        <option value="Marketplace">Marketplace</option>
                        <option value="Lainnya">Lainnya</option>
                      </select>
                    </div>

                    {/* Database Category */}
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Kategori Database (Opsional)</label>
                      <select
                        value={newLead.kategoriLeads}
                        onChange={(e) => setNewLead(prev => ({ ...prev, kategoriLeads: e.target.value as any }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="Database Baru">Database Baru</option>
                        <option value="Database Lama">Database Lama</option>
                        <option value="Walk-In">Walk-In</option>
                        <option value="Event">Event</option>
                      </select>
                    </div>

                    {/* Pembayaran */}
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Rencana Skema Pembayaran (Opsional)</label>
                      <select
                        value={newLead.pembayaran}
                        onChange={(e) => setNewLead(prev => ({ ...prev, pembayaran: e.target.value as any }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="KPR">KPR</option>
                        <option value="Cash Bertahap">Cash Bertahap</option>
                        <option value="Cash Keras">Cash Keras</option>
                      </select>
                    </div>

                    {/* Status Pipeline */}
                    <div>
                      <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Status Pipeline Awal (Opsional)</label>
                      <select
                        value={newLead.status}
                        onChange={(e) => setNewLead(prev => ({ ...prev, status: e.target.value as LeadStatus }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <option value="Cold Leads">Cold Leads</option>
                        <option value="Warm Leads">Warm Leads</option>
                        <option value="Hot Leads">Hot Leads</option>
                        <option value="Rencana Survei">Rencana Survei 📅</option>
                        <option value="Survey">Survey</option>
                        <option value="Booking">Booking</option>
                        <option value="Refund">Refund (Batal Booking / Reject)</option>
                        <option value="Not Qualified (NQ)">Not Qualified (NQ)</option>
                      </select>
                    </div>

                    {/* Delegated Agent ID */}
                    {currentUser?.role !== "Sales" && (
                      <div>
                        <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Delegasikan ke Sales Agent (Opsional)</label>
                        <select
                          value={newLead.assignedSalesId}
                          onChange={(e) => setNewLead(prev => ({ ...prev, assignedSalesId: e.target.value }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                        >
                          <option value="">-- Tugaskan ke Sales --</option>
                          {activeTeamMembers.filter(t=>t.role === 'Sales' || t.role === 'Manager').map(t => (
                            <option key={t.id} value={t.id}>{t.name} ({t.role})</option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* Initial Remarks inside optional expanded area */}
                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Catatan Tambahan Pertama (Catatan Klien - Opsional)</label>
                      <textarea
                        rows={2}
                        placeholder="Masukkan keluhan, preferensi cicilan, atau catatan harian prospek..."
                        value={newLead.catatan}
                        onChange={(e) => setNewLead(prev => ({ ...prev, catatan: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      ></textarea>
                    </div>

                  </div>
                </details>

              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-500 font-bold rounded-lg transition-colors"
                >
                  Batalkan
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-800 hover:bg-blue-900 text-white font-bold rounded-lg transition-transform hover:-translate-y-0.5"
                >
                  Simpan Prospek
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT LEAD (MODIFICATION MODAL) */}
      {showEditModal && leadToEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[calc(100vh-2rem)] my-auto overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <h3 className="text-sm font-bold flex items-center gap-1.5"><SlidersHorizontal className="w-4 h-4 text-orange-400" /> Kustomisasi Detail Prospek</h3>
              <button onClick={() => setShowEditModal(false)} className="hover:bg-slate-850 p-1 rounded"><X className="w-4 h-4 text-white" /></button>
            </div>
            
            <form onSubmit={handleEditLeadSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* Nama Prospek */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Nama Prospek</label>
                  <input
                    type="text"
                    required
                    value={leadToEdit.nama}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, nama: e.target.value }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800-dark:text-slate-100 focus:outline-none"
                  />
                </div>

                {/* Nomor Wa */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Nomor WA</label>
                  <input
                    type="text"
                    required
                    value={leadToEdit.nomorWa}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, nomorWa: e.target.value.replace(/[^0-9]/g, "") }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 font-mono focus:outline-none"
                  />
                </div>

                {/* Pekerjaan */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Pekerjaan</label>
                  <input
                    type="text"
                    value={leadToEdit.pekerjaan}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, pekerjaan: e.target.value }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none"
                  />
                </div>

                {/* Domisili */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Domisili</label>
                  <input
                    type="text"
                    value={leadToEdit.domisili}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, domisili: e.target.value }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none"
                  />
                </div>

                {/* Proyek dropdown */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Proyek Properti</label>
                  <select
                    value={leadToEdit.namaProyek}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, namaProyek: e.target.value, typeMinat: "" }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none"
                  >
                    {projects.map(p => (
                      <option key={p.id} value={p.name}>{p.name}</option>
                    ))}
                  </select>
                </div>

                {/* Tipe Minat dropdown */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Pilih Tipe Unit</label>
                  <select
                    value={leadToEdit.typeMinat}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, typeMinat: e.target.value }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none"
                  >
                    <option value="">-- Pilih Tipe --</option>
                    {(() => {
                      const proj = projects.find(p => p.name === leadToEdit.namaProyek);
                      if (!proj) return <option value="Standard">Standard</option>;
                      if (proj.unitTypes && proj.unitTypes.length > 0) {
                        return proj.unitTypes.map((u, i) => (
                          <option key={u.id || i} value={u.name}>
                            {u.name} — Rp {(u.price >= 1000000000 ? (u.price / 1000000000).toFixed(2).replace(/\.?0+$/, '') + ' M' : (u.price / 1000000).toFixed(0) + ' Jt')}
                          </option>
                        ));
                      }
                      return proj.typeUnits.map((t, i) => (
                        <option key={i} value={t}>{t}</option>
                      ));
                    })()}
                  </select>
                </div>

                {/* Skema bayar */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Skema Pembayaran</label>
                  <select
                    value={leadToEdit.pembayaran}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, pembayaran: e.target.value as any }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none"
                  >
                    <option value="KPR">KPR</option>
                    <option value="Cash Bertahap">Cash Bertahap</option>
                    <option value="Cash Keras">Cash Keras</option>
                  </select>
                </div>

                {/* Delegated Sales */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Sales Ditugaskan</label>
                  <select
                    value={leadToEdit.assignedSalesId}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, assignedSalesId: e.target.value }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none"
                  >
                    {activeTeamMembers.filter(t=>t.role === 'Sales' || t.role === 'Manager').map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.role})</option>
                    ))}
                  </select>
                </div>

                {/* Sumber Leads */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Sumber Leads</label>
                  <select
                    value={leadToEdit.sumberLeads || "Meta Ads Facebook"}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, sumberLeads: e.target.value }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 font-medium focus:outline-none"
                  >
                    <option value="WhatsApp / Fonnte">WhatsApp / Fonnte</option>
                    <option value="Meta Ads Facebook">Meta Ads Facebook</option>
                    <option value="Hunter Instagram">Hunter Instagram</option>
                    <option value="Hunter TikTok">Hunter TikTok</option>
                    <option value="Affiliate Agen">Affiliate Agen</option>
                    <option value="Referral Client">Referral Client</option>
                    <option value="Stand Event Mall">Stand Event Mall</option>
                    <option value="Canvasing">Canvasing</option>
                    <option value="Live TikTok">Live TikTok</option>
                    <option value="Marketplace">Marketplace</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>

                {/* Tanggal Masuk Lead */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Tanggal Masuk (Registrasi Lead)</label>
                  <input
                    type="date"
                    value={leadToEdit.createdAt ? leadToEdit.createdAt.split("T")[0] : ""}
                    onChange={(e) => {
                      const dateVal = e.target.value;
                      if (dateVal) {
                        const timePart = leadToEdit.createdAt && leadToEdit.createdAt.includes("T")
                          ? leadToEdit.createdAt.split("T")[1]
                          : "12:00:00.000Z";
                        setLeadToEdit(prev => prev ? ({ ...prev, createdAt: `${dateVal}T${timePart}` }) : null);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 font-medium focus:outline-none"
                  />
                </div>

                {/* Tanggal Jadwal / Pelaksanaan Survei */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Tanggal Survei Lokasi (Opsional)</label>
                  <input
                    type="date"
                    value={leadToEdit.surveyDate ? leadToEdit.surveyDate.split("T")[0] : ""}
                    onChange={(e) => {
                      const dateVal = e.target.value;
                      setLeadToEdit(prev => prev ? ({ ...prev, surveyDate: dateVal ? `${dateVal}T10:00:00.000Z` : undefined }) : null);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 font-medium focus:outline-none"
                  />
                </div>

                {/* Kategori Leads */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Kategori Leads</label>
                  <select
                    value={leadToEdit.kategoriLeads || "Database Baru"}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, kategoriLeads: e.target.value as any }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none"
                  >
                    <option value="Database Baru">Database Baru</option>
                    <option value="Database Lama">Database Lama</option>
                    <option value="Walk-In">Walk-In</option>
                    <option value="Event">Event</option>
                  </select>
                </div>

                {/* Status Pipeline */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Status Pipeline</label>
                  <select
                    value={leadToEdit.status}
                    onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, status: e.target.value as LeadStatus }) : null)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-bold focus:outline-none"
                  >
                    <option value="Cold Leads">Cold Leads</option>
                    <option value="Warm Leads">Warm Leads</option>
                    <option value="Hot Leads">Hot Leads</option>
                    <option value="Rencana Survei">Rencana Survei 📅</option>
                    <option value="Survey">Survey</option>
                    <option value="Negosiasi">Negosiasi</option>
                    <option value="Booking">Booking</option>
                    <option value="Refund">Refund (Batal Booking / Reject)</option>
                    <option value="Closing">Closing</option>
                    <option value="Not Qualified (NQ)">Not Qualified (NQ)</option>
                  </select>
                </div>

                {/* Catatan Cepat (Feedback Customer) - Kotak Merah Screenshot 2 */}
                <div>
                  <label className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400 block mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1 font-black">
                      <Zap className="w-3 h-3 fill-amber-500 text-amber-500" /> Catatan Cepat (Feedback)
                    </span>
                    <span className="text-[9px] text-slate-400 font-normal">Auto-isi form bawah</span>
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      setLeadToEdit(prev => {
                        if (!prev) return null;
                        const existing = prev.catatan ? prev.catatan.trim() : "";
                        const newCatatan = existing ? `${val}\n${existing}` : val;
                        return { ...prev, catatan: newCatatan };
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50/40 dark:bg-amber-950/20 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
                  >
                    <option value="" disabled>⚡ Pilih Feedback / Alasan...</option>
                    {QUICK_FEEDBACK_OPTIONS.map((grp) => (
                      <optgroup key={grp.category} label={grp.category}>
                        {grp.options.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block mb-1">Ubah Catatan Klien</label>
                <textarea
                  rows={3}
                  value={leadToEdit.catatan}
                  onChange={(e) => setLeadToEdit(prev => prev ? ({ ...prev, catatan: e.target.value }) : null)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none"
                ></textarea>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 hover:bg-slate-100 text-slate-500 font-bold rounded-lg"
                >
                  Batalkan
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-800 hover:bg-blue-900 text-white font-bold rounded-lg"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PORTAL: IMPORT DATA LEADS MODAL */}
      {showImportModal && (
        <Suspense fallback={null}>
          <ImportLeadsModal 
            isOpen={showImportModal} 
            onClose={() => setShowImportModal(false)} 
          />
        </Suspense>
      )}

      {/* CUSTOM CONFIRMATION MODAL */}
      {deleteConfirmation.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative animate-in zoom-in-95 duration-200">
            <button
              onClick={() => setDeleteConfirmation({ isOpen: false, type: "none" })}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 text-red-650 dark:text-red-400 mb-4">
              <div className="p-3 bg-red-100 dark:bg-red-950/40 rounded-full">
                <Trash2 className="w-6 h-6 text-red-600 dark:text-red-400" />
              </div>
              <h3 className="text-sm font-bold text-slate-950 dark:text-slate-100 uppercase tracking-wide">
                {deleteConfirmation.type === "single" ? "Konfirmasi Hapus Prospek" : "Konfirmasi Hapus Massal"}
              </h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
              {deleteConfirmation.type === "single" ? (
                <span>
                  Apakah Anda yakin ingin menghapus data lead <strong className="text-slate-900 dark:text-slate-100">"{deleteConfirmation.targetName}"</strong> dari sistem? Tindakan ini bersifat permanen dan data yang dihapus tidak dapat dipulihkan kembali.
                </span>
              ) : (
                <span>
                  Apakah Anda yakin ingin menghapus <strong className="text-slate-900 dark:text-slate-100">{selectedLeadIds.length} prospek terpilih</strong> secara massal? Tindakan ini bersifat permanen dan seluruh data prospek terpilih akan terhapus dari database CRM Anda.
                </span>
              )}
            </p>

            <div className="flex items-center justify-end gap-3 font-sans">
              <button
                type="button"
                onClick={() => setDeleteConfirmation({ isOpen: false, type: "none" })}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-semibold transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (deleteConfirmation.type === "single" && deleteConfirmation.targetId) {
                    const tid = deleteConfirmation.targetId;
                    deleteLead(tid);
                    setSelectedLeadIds((prev) => prev.filter((id) => id !== tid));
                    if (selectedLeadId === tid) {
                      setSelectedLeadId(null);
                      setShowDetailDrawer(false);
                    }
                  } else if (deleteConfirmation.type === "bulk") {
                    if (selectedLeadId && selectedLeadIds.includes(selectedLeadId)) {
                      setSelectedLeadId(null);
                      setShowDetailDrawer(false);
                    }
                    bulkDeleteLeads(selectedLeadIds);
                    setSelectedLeadIds([]);
                  }
                  setDeleteConfirmation({ isOpen: false, type: "none" });
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition-transform active:scale-[0.98] shadow-md shadow-red-900/10"
              >
                Ya, Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FLOATING BULK ACTIONS PANEL (High-Precision Modern UX: Desktop & Mobile Optimized) */}
      {selectedLeadIds.length > 0 && (
        <>
          {/* ======================================================== */}
          {/* 1. DESKTOP VIEW (MD and UP)                              */}
          {/* ======================================================== */}
          <div className="hidden md:flex fixed bottom-5 left-1/2 -translate-x-1/2 z-50 transition-all duration-200">
            {isBulkBarMinimized ? (
              /* Minimized Floating Pill (Zero Obstruction) */
              <div className="flex items-center gap-2.5 bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md text-white border border-slate-700/80 px-4 py-2 rounded-full shadow-2xl animate-in fade-in zoom-in-95 duration-150">
                <span className="w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center font-mono text-[10px] font-bold text-white shadow-sm">
                  {selectedLeadIds.length}
                </span>
                <span className="text-xs font-semibold text-slate-200">
                  {selectedLeadIds.length} Prospek Terpilih
                </span>
                <button
                  type="button"
                  onClick={() => setIsBulkBarMinimized(false)}
                  className="ml-1.5 px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-full text-[11px] font-bold flex items-center gap-1 shadow-sm transition-transform active:scale-95 cursor-pointer"
                  title="Buka Menu Aksi Massal"
                >
                  <Zap className="w-3 h-3 fill-white" />
                  <span>Buka Aksi</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLeadIds([])}
                  className="p-1 hover:bg-slate-800 rounded-full text-slate-400 hover:text-white transition-colors cursor-pointer ml-1"
                  title="Batalkan Seluruh Pilihan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              /* Expanded Slim Horizontal Bar (Single Row, Never Blocks Rows) */
              <div className="bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md border border-slate-700/80 text-white rounded-2xl shadow-2xl px-4 py-2 flex items-center gap-2.5 max-w-5xl whitespace-nowrap animate-in fade-in slide-in-from-bottom-2 duration-150">
                {/* Badge count */}
                <div className="flex items-center gap-2 pr-3 border-r border-slate-800 shrink-0">
                  <span className="w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center font-mono text-[10px] font-bold text-white shadow-sm">
                    {selectedLeadIds.length}
                  </span>
                  <span className="text-xs font-bold text-slate-100">Terpilih</span>
                </div>

                {/* Dropdown 1: Assign Sales */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <UserCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        bulkAssignLeads(selectedLeadIds, e.target.value);
                        setSelectedLeadIds([]);
                      }
                    }}
                    defaultValue=""
                    className="bg-slate-950 hover:bg-slate-900 text-xs text-slate-200 border border-slate-800 rounded-lg py-1.5 px-2.5 font-medium cursor-pointer focus:outline-none focus:border-blue-500 transition-colors"
                  >
                    <option value="" disabled>Assign Sales...</option>
                    {activeTeamMembers.filter(t => t.role === "Sales" || t.role === "Manager").map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.role})</option>
                    ))}
                  </select>
                </div>

                {/* Dropdown 2: Ubah Kategori */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        bulkUpdateLeadsCategory(selectedLeadIds, e.target.value as any);
                        setSelectedLeadIds([]);
                      }
                    }}
                    defaultValue=""
                    className="bg-slate-950 hover:bg-slate-900 text-xs text-slate-200 border border-slate-800 rounded-lg py-1.5 px-2.5 font-medium cursor-pointer focus:outline-none focus:border-amber-500 transition-colors"
                  >
                    <option value="" disabled>Ubah Kategori...</option>
                    <option value="Database Baru">Database Baru</option>
                    <option value="Database Lama">Database Lama</option>
                    <option value="Walk-In">Walk-In</option>
                    <option value="Event">Event</option>
                  </select>
                </div>

                {/* Dropdown 3: Ubah Status */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <select
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      if (val === "__QUALITY__:Suspect") {
                        bulkUpdateLeadsStatus(selectedLeadIds, "Cold Leads", { leadQuality: "Suspect", nqReason: "" });
                      } else if (val === "__QUALITY__:Spam") {
                        bulkUpdateLeadsStatus(selectedLeadIds, "Not Qualified (NQ)", { leadQuality: "Spam", nqReason: "Spam Promosi / Tidak Jelas" });
                      } else if (val === "__QUALITY__:NQ") {
                        bulkUpdateLeadsStatus(selectedLeadIds, "Not Qualified (NQ)", { leadQuality: "NQ", nqReason: "Tidak Memenuhi Kualifikasi" });
                      } else {
                        bulkUpdateLeadsStatus(selectedLeadIds, val as any);
                      }
                      setSelectedLeadIds([]);
                    }}
                    defaultValue=""
                    className="bg-slate-950 hover:bg-slate-900 text-xs text-slate-200 border border-slate-800 rounded-lg py-1.5 px-2.5 font-medium cursor-pointer focus:outline-none focus:border-emerald-500 transition-colors"
                  >
                    <option value="" disabled>Ubah Status...</option>
                    <option value="Cold Leads">Cold Leads</option>
                    <option value="Warm Leads">Warm Leads</option>
                    <option value="Hot Leads">Hot Leads</option>
                    <option value="Rencana Survei">Rencana Survei 📅</option>
                    <option value="Survey">Survey</option>
                    <option value="Negosiasi">Negosiasi</option>
                    <option value="Booking">Booking</option>
                    <option value="Refund">Refund</option>
                    <option value="Closing">Closing</option>
                    <option value="Not Qualified (NQ)">Not Qualified (NQ)</option>
                    <optgroup label="Klasifikasi Kualitas">
                      <option value="__QUALITY__:Suspect">👀 Tandai Suspect (Belum Respon)</option>
                      <option value="__QUALITY__:Spam">🚫 Tandai Spam (Stop FU)</option>
                      <option value="__QUALITY__:NQ">❄️ Tandai NQ (Tak Sesuai)</option>
                    </optgroup>
                  </select>
                </div>

                <div className="h-5 w-px bg-slate-800 shrink-0 mx-0.5" />

                {/* Button: Ekspor CSV */}
                <button
                  type="button"
                  onClick={handleBulkExportSelected}
                  className="text-xs font-semibold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-750 border border-slate-700 px-3 py-1.5 rounded-lg shrink-0 flex items-center gap-1.5 transition-colors active:scale-95 cursor-pointer shadow-xs"
                  title="Ekspor CSV Seluruh Data Terpilih"
                >
                  <Download className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span>Ekspor ({selectedLeadIds.length})</span>
                </button>

                {/* Button: Hapus Massal */}
                <button
                  type="button"
                  onClick={() => setDeleteConfirmation({ isOpen: true, type: "bulk" })}
                  className="text-xs font-semibold text-red-400 hover:text-red-300 bg-red-950/40 hover:bg-red-950/70 border border-red-500/30 px-3 py-1.5 rounded-lg shrink-0 flex items-center gap-1.5 transition-colors active:scale-95 cursor-pointer shadow-xs"
                  title="Hapus Massal Seluruh Data Terpilih"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span>Hapus</span>
                </button>

                <div className="h-5 w-px bg-slate-800 shrink-0 mx-0.5" />

                {/* Minimize Toggle */}
                <button
                  type="button"
                  onClick={() => setIsBulkBarMinimized(true)}
                  className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors shrink-0 cursor-pointer"
                  title="Kecilkan Bar (Bebaskan Ruang Layar)"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>

                {/* Close / Deselect All */}
                <button
                  type="button"
                  onClick={() => setSelectedLeadIds([])}
                  className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors shrink-0 cursor-pointer"
                  title="Batalkan Seluruh Pilihan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* ======================================================== */}
          {/* 2. MOBILE VIEW (< MD)                                    */}
          {/* ======================================================== */}
          <div className="block md:hidden fixed bottom-0 left-0 right-0 z-50 bg-slate-900/98 dark:bg-slate-950/98 backdrop-blur-xl border-t border-slate-800 shadow-2xl transition-all duration-200">
            {isBulkBarMinimized ? (
              /* Minimized Mobile Strip (Takes ~38px, zero obstruction) */
              <div className="px-4 py-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center font-mono text-[10px] font-bold text-white shadow-sm">
                    {selectedLeadIds.length}
                  </span>
                  <span className="text-xs font-semibold text-slate-200">
                    {selectedLeadIds.length} Prospek Terpilih
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBulkBarMinimized(false)}
                    className="px-3 py-1 bg-blue-600 text-white rounded-full text-xs font-bold flex items-center gap-1 shadow-sm active:scale-95"
                  >
                    <span>Aksi Massal</span>
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedLeadIds([])}
                    className="p-1 text-slate-400 hover:text-white"
                    title="Batalkan Pilihan"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              /* Expanded Mobile Docked Panel (2 clean rows, full accessibility, no cut-off) */
              <div className="p-3 space-y-2.5">
                {/* Mobile Top Row: Info, Ekspor, Hapus, Minimize, Close */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center font-mono text-[10px] font-bold text-white shrink-0 shadow-sm">
                      {selectedLeadIds.length}
                    </span>
                    <span className="text-xs font-bold text-slate-100 truncate">
                      {selectedLeadIds.length} Terpilih
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleBulkExportSelected}
                      className="px-2.5 py-1 text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 flex items-center gap-1 active:scale-95"
                    >
                      <Download className="w-3 h-3 text-blue-400" />
                      <span>Ekspor</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmation({ isOpen: true, type: "bulk" })}
                      className="px-2.5 py-1 text-[11px] font-bold bg-red-950/50 hover:bg-red-900/60 text-red-300 rounded-lg border border-red-500/30 flex items-center gap-1 active:scale-95"
                    >
                      <Trash2 className="w-3 h-3 text-red-400" />
                      <span>Hapus</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsBulkBarMinimized(true)}
                      className="p-1 text-slate-400 hover:text-white rounded-lg"
                      title="Sembunyikan Menu"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedLeadIds([])}
                      className="p-1 text-slate-400 hover:text-white rounded-lg border-l border-slate-800 pl-1.5"
                      title="Batalkan Pilihan"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Mobile Bottom Row: 3 Equal Touch-Friendly Selects */}
                <div className="grid grid-cols-3 gap-2">
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        bulkAssignLeads(selectedLeadIds, e.target.value);
                        setSelectedLeadIds([]);
                      }
                    }}
                    defaultValue=""
                    className="w-full bg-slate-950 text-[11px] text-slate-200 border border-slate-800 rounded-lg p-2 font-medium focus:outline-none"
                  >
                    <option value="" disabled>👤 Sales...</option>
                    {activeTeamMembers.filter(t => t.role === "Sales" || t.role === "Manager").map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>

                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        bulkUpdateLeadsCategory(selectedLeadIds, e.target.value as any);
                        setSelectedLeadIds([]);
                      }
                    }}
                    defaultValue=""
                    className="w-full bg-slate-950 text-[11px] text-slate-200 border border-slate-800 rounded-lg p-2 font-medium focus:outline-none"
                  >
                    <option value="" disabled>🏷️ Kategori...</option>
                    <option value="Database Baru">Database Baru</option>
                    <option value="Database Lama">Database Lama</option>
                    <option value="Walk-In">Walk-In</option>
                    <option value="Event">Event</option>
                  </select>

                  <select
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      if (val === "__QUALITY__:Suspect") {
                        bulkUpdateLeadsStatus(selectedLeadIds, "Cold Leads", { leadQuality: "Suspect", nqReason: "" });
                      } else if (val === "__QUALITY__:Spam") {
                        bulkUpdateLeadsStatus(selectedLeadIds, "Not Qualified (NQ)", { leadQuality: "Spam", nqReason: "Spam Promosi / Tidak Jelas" });
                      } else if (val === "__QUALITY__:NQ") {
                        bulkUpdateLeadsStatus(selectedLeadIds, "Not Qualified (NQ)", { leadQuality: "NQ", nqReason: "Tidak Memenuhi Kualifikasi" });
                      } else {
                        bulkUpdateLeadsStatus(selectedLeadIds, val as any);
                      }
                      setSelectedLeadIds([]);
                    }}
                    defaultValue=""
                    className="w-full bg-slate-950 text-[11px] text-slate-200 border border-slate-800 rounded-lg p-2 font-medium focus:outline-none"
                  >
                    <option value="" disabled>📊 Status...</option>
                    <option value="Cold Leads">Cold Leads</option>
                    <option value="Warm Leads">Warm Leads</option>
                    <option value="Hot Leads">Hot Leads</option>
                    <option value="Rencana Survei">Rencana Survei 📅</option>
                    <option value="Survey">Survey</option>
                    <option value="Negosiasi">Negosiasi</option>
                    <option value="Booking">Booking</option>
                    <option value="Refund">Refund</option>
                    <option value="Closing">Closing</option>
                    <option value="Not Qualified (NQ)">Not Qualified (NQ)</option>
                    <optgroup label="Klasifikasi Kualitas">
                      <option value="__QUALITY__:Suspect">👀 Tandai Suspect</option>
                      <option value="__QUALITY__:Spam">🚫 Tandai Spam</option>
                      <option value="__QUALITY__:NQ">❄️ Tandai NQ</option>
                    </optgroup>
                  </select>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Floating Action Button for Mobile / Field Sales */}
      {selectedLeadIds.length === 0 && (
        <div className="fixed bottom-6 right-6 z-35 lg:hidden">
          <button
            onClick={() => {
              setNewLead(prev => ({ 
                ...prev, 
                namaProyek: projects[0]?.name || "",
                tanggalMasuk: getLocalDateString()
              }));
              setShowAddModal(true);
            }}
            className="bg-blue-800 hover:bg-blue-950 text-white font-bold p-3 px-4 rounded-full shadow-2xl flex items-center justify-center gap-1.5 transition-transform active:scale-95 border border-blue-700/50"
            title="Tambah Lead Baru"
          >
            <Plus className="w-5 h-5" />
            <span className="text-xs">Tambah Lead</span>
          </button>
        </div>
      )}

      {/* Printable Sales Performance & Leads Report Modal (1 Page / Sheet) */}
      {showPrintReportModal && (
        <Suspense fallback={null}>
          <PrintableSalesReportModal
            isOpen={showPrintReportModal}
            onClose={() => setShowPrintReportModal(false)}
            leads={filteredList}
            currentSalesName={
              currentUser?.role === "Sales"
                ? currentUser.name
                : (salesFilter !== "All"
                    ? (teamMembers.find(m => m.id === salesFilter)?.name || salesFilter)
                    : currentUser?.name)
            }
            startDate={startDate}
            endDate={endDate}
            teamMembers={activeTeamMembers}
            projects={projects}
            activeFilterSummary={{
              status: statusFilter,
              source: sourceFilter,
              category: categoryFilter,
              paymentScheme: paymentFilter,
            }}
          />
        </Suspense>
      )}

    </div>
  );
};
