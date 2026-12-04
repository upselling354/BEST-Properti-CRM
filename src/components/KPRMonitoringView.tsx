import React, { useState, useMemo, useEffect } from "react";
import { useCRM } from "../context/CRMContext";
import { KPRMonitoring, KPRDocumentChecklist, Lead } from "../types";
import { 
  Building2, 
  Plus, 
  Trash2, 
  Edit, 
  Check, 
  X, 
  Calendar, 
  FileText, 
  DollarSign, 
  TrendingUp, 
  Search, 
  Users, 
  CheckSquare, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  HelpCircle,
  Briefcase,
  ChevronRight,
  ChevronDown,
  Sparkles,
  Award,
  FileSpreadsheet,
  Printer,
  Download
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export const KPRMonitoringView: React.FC = () => {
  const { 
    kprs, 
    addKPR, 
    updateKPR, 
    deleteKPR, 
    leads, 
    projects,
    currentUser,
    ensureKprsLoaded 
  } = useCRM();

  useEffect(() => {
    ensureKprsLoaded();
  }, [ensureKprsLoaded]);

  // View settings
  const [searchQuery, setSearchQuery] = useState("");
  const [filterProject, setFilterProject] = useState("All");
  const [filterBank, setFilterBank] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedKpr, setSelectedKpr] = useState<KPRMonitoring | null>(null);

  // Search lead within Add KPR modal
  const [searchLeadQuery, setSearchLeadQuery] = useState("");
  const [isLeadDropdownOpen, setIsLeadDropdownOpen] = useState(false);

  // Form states for adding KPR
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [newUnitType, setNewUnitType] = useState("");
  const [newUnitPrice, setNewUnitPrice] = useState<number>(0);
  const [newBankName, setNewBankName] = useState("Bank Mandiri");
  const [newCoaching, setNewCoaching] = useState<KPRMonitoring["coachingStatus"]>("Belum Mulai");
  const [newCoachingCompleteDate, setNewCoachingCompleteDate] = useState("");
  const [newDocumentCompleteDate, setNewDocumentCompleteDate] = useState("");
  const [newInterview, setNewInterview] = useState<KPRMonitoring["interviewStatus"]>("Belum Dijadwalkan");
  const [newInterviewDate, setNewInterviewDate] = useState("");
  const [newApproval, setNewApproval] = useState<KPRMonitoring["creditApprovalStatus"]>("Menunggu");
  const [newApprovedPlafon, setNewApprovedPlafon] = useState<number>(0);
  const [newTargetAkad, setNewTargetAkad] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newChecklist, setNewChecklist] = useState<KPRDocumentChecklist>({
    ktp: false,
    kk: false,
    npwp: false,
    slipGaji: false,
    rekeningKoran: false,
    spt: false,
    skk: false
  });

  // Form states for editing KPR
  const [editUnitType, setEditUnitType] = useState("");
  const [editUnitPrice, setEditUnitPrice] = useState<number>(0);
  const [editBankName, setEditBankName] = useState("");
  const [editCoaching, setEditCoaching] = useState<KPRMonitoring["coachingStatus"]>("Belum Mulai");
  const [editCoachingCompleteDate, setEditCoachingCompleteDate] = useState("");
  const [editDocumentCompleteDate, setEditDocumentCompleteDate] = useState("");
  const [editInterview, setEditInterview] = useState<KPRMonitoring["interviewStatus"]>("Belum Dijadwalkan");
  const [editInterviewDate, setEditInterviewDate] = useState("");
  const [editApproval, setEditApproval] = useState<KPRMonitoring["creditApprovalStatus"]>("Menunggu");
  const [editApprovedPlafon, setEditApprovedPlafon] = useState<number>(0);
  const [editTargetAkad, setEditTargetAkad] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editChecklist, setEditChecklist] = useState<KPRDocumentChecklist>({
    ktp: false,
    kk: false,
    npwp: false,
    slipGaji: false,
    rekeningKoran: false,
    spt: false,
    skk: false
  });

  // Helper lists
  const availableBanks = ["Bank Syariah Indonesia (BSI)", "Bank Mandiri", "BRI", "BTN", "BTN Syariah", "BCA", "BBNI (BNI)", "CIMB Niaga"];

  // Helper to calculate days elapsed since document submission date
  const getProcessDurationDays = (startDateStr?: string, endDateStr?: string) => {
    if (!startDateStr) return null;
    const start = new Date(startDateStr);
    if (isNaN(start.getTime())) return null;
    const end = endDateStr ? new Date(endDateStr) : new Date();
    if (isNaN(end.getTime())) return null;
    start.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    const diffTime = end.getTime() - start.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return diffDays < 0 ? 0 : diffDays;
  };

  // Filter KPRs based on queries
  const filteredKprs = useMemo(() => {
    return kprs.filter(item => {
      const matchSearch = item.leadName.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          item.projectName.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (item.bankName || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (item.unitType || "").toLowerCase().includes(searchQuery.toLowerCase());
      const matchProject = filterProject === "All" || item.projectName === filterProject;
      const matchBank = filterBank === "All" || item.bankName === filterBank;
      const matchStatus = filterStatus === "All" || item.creditApprovalStatus === filterStatus;

      return matchSearch && matchProject && matchBank && matchStatus;
    });
  }, [kprs, searchQuery, filterProject, filterBank, filterStatus]);

  // Statistics summaries
  const stats = useMemo(() => {
    const total = filteredKprs.length;
    const totalPlafon = filteredKprs.reduce((acc, curr) => acc + (curr.approvedPlafon || 0), 0);
    const approvedCount = filteredKprs.filter(item => item.creditApprovalStatus === "Disetujui").length;
    const pendingCount = filteredKprs.filter(item => item.creditApprovalStatus === "Menunggu").length;
    
    // Calculate document completion average
    const documentCompletionRates = filteredKprs.map(item => {
      const checks = Object.values(item.documentChecklist || {});
      const completed = checks.filter(c => c === true).length;
      return checks.length ? (completed / checks.length) * 100 : 0;
    });
    const avgDocs = documentCompletionRates.length 
      ? Math.round(documentCompletionRates.reduce((a, b) => a + b, 0) / documentCompletionRates.length) 
      : 0;

    // Calculate average duration in days
    const durations = filteredKprs
      .map(item => getProcessDurationDays(item.documentCompleteDate || (item.createdAt ? item.createdAt.split("T")[0] : undefined)))
      .filter((d): d is number => d !== null);

    const avgDuration = durations.length 
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) 
      : 0;

    return {
      total,
      totalPlafon,
      approvedCount,
      pendingCount,
      avgDocs,
      avgDuration
    };
  }, [filteredKprs]);

  // Handle lead select in form to populate project & prefill unit if possible
  const selectedLeadDetails = useMemo(() => {
    return leads.find(l => l.id === selectedLeadId);
  }, [selectedLeadId, leads]);

  // Filter leads inside Add KPR modal based on search query
  const filteredDropdownLeads = useMemo(() => {
    return leads.filter(l => {
      const nameMatch = l.nama.toLowerCase().includes(searchLeadQuery.toLowerCase());
      const projectMatch = (l.namaProyek || "").toLowerCase().includes(searchLeadQuery.toLowerCase());
      const statusMatch = l.status.toLowerCase().includes(searchLeadQuery.toLowerCase());
      return nameMatch || projectMatch || statusMatch;
    });
  }, [leads, searchLeadQuery]);

  // Open add modal
  const handleOpenAddModal = () => {
    setSelectedLeadId("");
    setSearchLeadQuery("");
    setIsLeadDropdownOpen(false);
    setNewUnitType("");
    setNewUnitPrice(0);
    setNewBankName("Bank Mandiri");
    setNewCoaching("Belum Mulai");
    setNewCoachingCompleteDate("");
    setNewDocumentCompleteDate(new Date().toISOString().split("T")[0]);
    setNewInterview("Belum Dijadwalkan");
    setNewInterviewDate("");
    setNewApproval("Menunggu");
    setNewApprovedPlafon(0);
    setNewTargetAkad("");
    setNewNotes("");
    setNewChecklist({
      ktp: false,
      kk: false,
      npwp: false,
      slipGaji: false,
      rekeningKoran: false,
      spt: false,
      skk: false
    });
    setShowAddModal(true);
  };

  // Create KPR Record
  const handleCreateKpr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadId) return;

    const lead = leads.find(l => l.id === selectedLeadId);
    if (!lead) return;

    addKPR({
      leadId: lead.id,
      leadName: lead.nama,
      projectName: lead.namaProyek || "Default Project",
      unitType: newUnitType || lead.typeMinat || "Tipe Standar",
      unitPrice: Number(newUnitPrice) || 0,
      bankName: newBankName,
      documentChecklist: newChecklist,
      coachingStatus: newCoaching,
      coachingCompleteDate: newCoachingCompleteDate || undefined,
      documentCompleteDate: newDocumentCompleteDate || undefined,
      interviewStatus: newInterview,
      interviewDate: newInterviewDate || undefined,
      creditApprovalStatus: newApproval,
      approvedPlafon: Number(newApprovedPlafon) || 0,
      targetAkadDate: newTargetAkad || undefined,
      notes: newNotes
    });

    setShowAddModal(false);
  };

  // Open edit modal
  const handleOpenEditModal = (kpr: KPRMonitoring) => {
    setSelectedKpr(kpr);
    setEditUnitType(kpr.unitType);
    setEditUnitPrice(kpr.unitPrice);
    setEditBankName(kpr.bankName);
    setEditCoaching(kpr.coachingStatus);
    setEditCoachingCompleteDate(kpr.coachingCompleteDate || "");
    setEditDocumentCompleteDate(kpr.documentCompleteDate || "");
    setEditInterview(kpr.interviewStatus);
    setEditInterviewDate(kpr.interviewDate || "");
    setEditApproval(kpr.creditApprovalStatus);
    setEditApprovedPlafon(kpr.approvedPlafon);
    setEditTargetAkad(kpr.targetAkadDate || "");
    setEditNotes(kpr.notes || "");
    setEditChecklist({
      ktp: kpr.documentChecklist?.ktp || false,
      kk: kpr.documentChecklist?.kk || false,
      npwp: kpr.documentChecklist?.npwp || false,
      slipGaji: kpr.documentChecklist?.slipGaji || false,
      rekeningKoran: kpr.documentChecklist?.rekeningKoran || false,
      spt: kpr.documentChecklist?.spt || false,
      skk: kpr.documentChecklist?.skk || false
    });
    setShowEditModal(true);
  };

  // Update KPR Record
  const handleUpdateKpr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKpr) return;

    updateKPR({
      ...selectedKpr,
      unitType: editUnitType,
      unitPrice: Number(editUnitPrice),
      bankName: editBankName,
      documentChecklist: editChecklist,
      coachingStatus: editCoaching,
      coachingCompleteDate: editCoachingCompleteDate || undefined,
      documentCompleteDate: editDocumentCompleteDate || undefined,
      interviewStatus: editInterview,
      interviewDate: editInterviewDate || undefined,
      creditApprovalStatus: editApproval,
      approvedPlafon: Number(editApprovedPlafon),
      targetAkadDate: editTargetAkad || undefined,
      notes: editNotes
    });

    setShowEditModal(false);
  };

  const handleDeleteKpr = (id: string) => {
    if (confirm("Apakah Anda yakin ingin menghapus data pemantauan KPR ini?")) {
      deleteKPR(id);
      setShowEditModal(false);
    }
  };

  // Checklist helper render
  const getCompletedChecklistCount = (checklist: KPRDocumentChecklist) => {
    if (!checklist) return 0;
    return Object.values(checklist).filter(v => v === true).length;
  };

  const getChecklistPercentage = (checklist: KPRDocumentChecklist) => {
    if (!checklist) return 0;
    const values = Object.values(checklist);
    const completed = values.filter(v => v === true).length;
    return Math.round((completed / values.length) * 100);
  };

  // Export Excel KPR Report using XLSX (loaded on-demand)
  const handleExportExcel = async () => {
    if (filteredKprs.length === 0) {
      return;
    }

    const XLSX = await import("xlsx");

    // 1. Prepare Main Detail Data Array of Objects
    const detailRows = filteredKprs.map((kpr, idx) => {
      const startDate = kpr.documentCompleteDate || (kpr.createdAt ? kpr.createdAt.split("T")[0] : "-");
      const processDays = getProcessDurationDays(
        startDate !== "-" ? startDate : undefined,
        kpr.targetAkadDate && kpr.creditApprovalStatus === "Disetujui" ? kpr.targetAkadDate : undefined
      );
      const docsCount = getCompletedChecklistCount(kpr.documentChecklist);
      const docsPct = getChecklistPercentage(kpr.documentChecklist);

      return {
        "No": idx + 1,
        "Nama Nasabah / Konsumen": kpr.leadName || "-",
        "Proyek": kpr.projectName || "-",
        "Tipe Unit": kpr.unitType || "-",
        "Harga Unit (Rp)": kpr.unitPrice || 0,
        "Bank Bank / Lembaga": kpr.bankName || "-",
        "Tanggal Masuk Berkas": startDate,
        "Kelengkapan Berkas": `${docsCount}/7 (${docsPct}%)`,
        "Status Coaching": kpr.coachingStatus || "-",
        "Tanggal Coaching": kpr.coachingCompleteDate || "-",
        "Status Wawancara": kpr.interviewStatus || "-",
        "Tanggal Wawancara": kpr.interviewDate || "-",
        "Status Keputusan Bank": kpr.creditApprovalStatus || "-",
        "Plafon Disetujui (Rp)": kpr.approvedPlafon || 0,
        "Durasi Proses (Hari)": processDays !== null ? processDays : 0,
        "Target / Tanggal Akad": kpr.targetAkadDate || "-",
        "Catatan Tambahan": (kpr.notes || "-").replace(/\n/g, " ")
      };
    });

    // 2. Prepare Executive Summary Data
    const approvedCount = filteredKprs.filter(k => k.creditApprovalStatus === "Disetujui").length;
    const pendingCount = filteredKprs.filter(k => k.creditApprovalStatus === "Menunggu" || k.creditApprovalStatus === "Proses Bank").length;
    const rejectedCount = filteredKprs.filter(k => k.creditApprovalStatus === "Ditolak").length;

    const summaryRows = [
      { "METRIK MONITORING KPR": "Laporan Dibuat Pada", "NILAI / KETERANGAN": new Date().toLocaleDateString("id-ID", { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) },
      { "METRIK MONITORING KPR": "Filter Proyek Aktif", "NILAI / KETERANGAN": filterProject },
      { "METRIK MONITORING KPR": "Filter Bank Partner", "NILAI / KETERANGAN": filterBank },
      { "METRIK MONITORING KPR": "Total Nasabah Diproses", "NILAI / KETERANGAN": `${stats.total} Orang` },
      { "METRIK MONITORING KPR": "Total Plafon Disetujui (Rp)", "NILAI / KETERANGAN": `Rp ${stats.totalPlafon.toLocaleString("id-ID")}` },
      { "METRIK MONITORING KPR": "Rerata Kelengkapan Berkas", "NILAI / KETERANGAN": `${stats.avgDocs}%` },
      { "METRIK MONITORING KPR": "Rerata Durasi Proses KPR", "NILAI / KETERANGAN": `${stats.avgDuration} Hari` },
      { "METRIK MONITORING KPR": "Status Disetujui (SP3K)", "NILAI / KETERANGAN": `${approvedCount} Nasabah` },
      { "METRIK MONITORING KPR": "Status Menunggu / On-Progress", "NILAI / KETERANGAN": `${pendingCount} Nasabah` },
      { "METRIK MONITORING KPR": "Status Ditolak / Cancel", "NILAI / KETERANGAN": `${rejectedCount} Nasabah` }
    ];

    // Create workbook
    const wb = XLSX.utils.book_new();

    // Create Worksheets
    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);

    // Column widths for Detail Sheet
    wsDetail['!cols'] = [
      { wch: 5 },  // No
      { wch: 24 }, // Nama
      { wch: 26 }, // Proyek
      { wch: 12 }, // Tipe
      { wch: 18 }, // Harga Unit
      { wch: 22 }, // Bank
      { wch: 18 }, // Tgl Masuk
      { wch: 18 }, // Kelengkapan
      { wch: 18 }, // Status Coaching
      { wch: 16 }, // Tgl Coaching
      { wch: 20 }, // Status Wawancara
      { wch: 16 }, // Tgl Wawancara
      { wch: 20 }, // Status Bank
      { wch: 20 }, // Plafon
      { wch: 18 }, // Durasi
      { wch: 18 }, // Target Akad
      { wch: 35 }  // Catatan
    ];

    // Column widths for Summary Sheet
    wsSummary['!cols'] = [
      { wch: 32 }, // Metrik
      { wch: 36 }  // Nilai
    ];

    // Append sheets to workbook
    XLSX.utils.book_append_sheet(wb, wsDetail, "Data Detail KPR");
    XLSX.utils.book_append_sheet(wb, wsSummary, "Ringkasan Eksekutif");

    // Write file
    const dateStr = new Date().toISOString().split("T")[0];
    XLSX.writeFile(wb, `Laporan_Monitoring_KPR_${dateStr}.xlsx`);
  };

  // Print PDF via hidden iframe (popup-safe & HTML-escaped)
  const handlePrintPDF = () => {
    if (filteredKprs.length === 0) {
      return;
    }

    const esc = (val: unknown): string =>
      String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "none";
    iframe.style.zIndex = "-9999";
    document.body.appendChild(iframe);

    const printDoc = iframe.contentWindow?.document;
    if (!printDoc) {
      try {
        document.body.removeChild(iframe);
      } catch {
        // ignore
      }
      window.print();
      return;
    }

    const printDate = new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Laporan Monitoring KPR & Financing - ${esc(new Date().toISOString().split("T")[0])}</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; font-size: 11px; color: #0f172a; margin: 0; padding: 15px; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 15px; }
          .title { font-size: 18px; font-weight: 900; color: #047857; margin: 0; text-transform: uppercase; letter-spacing: 0.5px; }
          .subtitle { font-size: 11px; color: #64748b; margin-top: 3px; font-weight: 600; }
          .meta { text-align: right; font-size: 10px; color: #475569; }
          
          .summary-box { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 15px; }
          .stat-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; }
          .stat-title { font-size: 8px; font-weight: 800; text-transform: uppercase; color: #64748b; }
          .stat-value { font-size: 14px; font-weight: 900; color: #0f172a; margin-top: 2px; }

          table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          th { background: #047857; color: white; text-align: left; padding: 7px 8px; font-size: 9px; font-weight: 800; text-transform: uppercase; border: 1px solid #047857; }
          td { padding: 6px 8px; border: 1px solid #cbd5e1; font-size: 10px; vertical-align: middle; }
          tr:nth-child(even) { background-color: #f8fafc; }
          
          .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 9px; font-weight: 800; }
          .badge-disetujui { background: #d1fae5; color: #065f46; }
          .badge-menunggu { background: #fef3c7; color: #92400e; }
          .badge-ditolak { background: #fee2e2; color: #991b1b; }
          
          .footer { margin-top: 25px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 10px; color: #64748b; }
          .signature-box { text-align: center; width: 180px; }
          .signature-line { border-bottom: 1px solid #0f172a; height: 50px; margin-bottom: 5px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1 class="title">Laporan Monitoring KPR & Financing</h1>
            <div class="subtitle">Sistem Informasi CRM Properti & Pemantauan Berkas Bank</div>
          </div>
          <div class="meta">
            <div><strong>Dicetak Pada:</strong> ${esc(printDate)}</div>
            <div><strong>Total Data:</strong> ${filteredKprs.length} Konsumen</div>
            <div><strong>Filter Proyek:</strong> ${esc(filterProject)} | <strong>Bank:</strong> ${esc(filterBank)}</div>
          </div>
        </div>

        <div class="summary-box">
          <div class="stat-card">
            <div class="stat-title">Total Konsumen KPR</div>
            <div class="stat-value">${stats.total} Orang</div>
          </div>
          <div class="stat-card">
            <div class="stat-title">Total Plafon Disetujui</div>
            <div class="stat-value">Rp ${stats.totalPlafon.toLocaleString("id-ID")}</div>
          </div>
          <div class="stat-card">
            <div class="stat-title">Rerata Kelengkapan Berkas</div>
            <div class="stat-value">${stats.avgDocs}%</div>
          </div>
          <div class="stat-card">
            <div class="stat-title">Rerata Lama Proses</div>
            <div class="stat-value">${stats.avgDuration} Hari</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 3%;">No</th>
              <th style="width: 14%;">Nama Konsumen</th>
              <th style="width: 13%;">Proyek & Unit</th>
              <th style="width: 10%;">Bank</th>
              <th style="width: 8%;">Tgl Masuk</th>
              <th style="width: 9%;">Kelengkapan</th>
              <th style="width: 9%;">Coaching</th>
              <th style="width: 9%;">Wawancara</th>
              <th style="width: 9%;">Status Bank</th>
              <th style="width: 10%;">Plafon Disetujui</th>
              <th style="width: 6%;">Durasi</th>
            </tr>
          </thead>
          <tbody>
            ${filteredKprs.map((kpr, idx) => {
              const startDate = kpr.documentCompleteDate || (kpr.createdAt ? kpr.createdAt.split("T")[0] : "-");
              const processDays = getProcessDurationDays(
                startDate !== "-" ? startDate : undefined,
                kpr.targetAkadDate && kpr.creditApprovalStatus === "Disetujui" ? kpr.targetAkadDate : undefined
              );
              const docsCount = getCompletedChecklistCount(kpr.documentChecklist);
              const docsPct = getChecklistPercentage(kpr.documentChecklist);
              const badgeClass = kpr.creditApprovalStatus === "Disetujui" ? "badge-disetujui" : kpr.creditApprovalStatus === "Ditolak" ? "badge-ditolak" : "badge-menunggu";

              return `
                <tr>
                  <td style="text-align: center;">${idx + 1}</td>
                  <td style="font-weight: 800; color: #0f172a;">${esc(kpr.leadName)}</td>
                  <td>${esc(kpr.projectName)}<br><small style="color:#64748b;">${esc(kpr.unitType)}</small></td>
                  <td><strong>${esc(kpr.bankName)}</strong></td>
                  <td>${esc(startDate)}</td>
                  <td style="text-align: center;">${docsCount}/7 (${docsPct}%)</td>
                  <td>${esc(kpr.coachingStatus)}</td>
                  <td>${esc(kpr.interviewStatus)}</td>
                  <td><span class="badge ${badgeClass}">${esc(kpr.creditApprovalStatus)}</span></td>
                  <td style="font-weight: 800; color: #047857;">Rp ${(kpr.approvedPlafon || 0).toLocaleString("id-ID")}</td>
                  <td style="text-align: center; font-weight: 800;">${processDays !== null ? processDays + " hr" : "-"}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>

        <div class="footer">
          <div>* Dokumen resmi hasil export Sistem Informasi Monitoring KPR.</div>
          <div class="signature-box">
            <div>Mengetahui,</div>
            <div class="signature-line"></div>
            <div><strong>Manager KPR & Marketing</strong></div>
          </div>
        </div>
      </body>
      </html>
    `;

    printDoc.open();
    printDoc.write(htmlContent);
    printDoc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        try {
          document.body.removeChild(iframe);
        } catch {
          // ignore
        }
      }, 1500);
    }, 300);
  };

  return (
    <div className="space-y-6 animate-fade-in text-left" id="kpr-monitoring-view-panel">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2 tracking-tight">
            <span className="p-2 bg-gradient-to-tr from-emerald-500 to-teal-600 text-white rounded-xl shadow-md shadow-emerald-250 dark:shadow-none">
              <Building2 className="w-5 h-5 sm:w-6 sm:h-6" />
            </span>
            KPR & Financing Monitor
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Pantau real-time kelengkapan berkas konsumen, coaching, wawancara, plafon persetujuan kredit, dan jadwal akad.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleExportExcel}
            className="px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
            title="Export data KPR ke file Excel (.xls)"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={handlePrintPDF}
            className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
            title="Cetak Laporan KPR ke Format PDF / Print"
          >
            <Printer className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            <span>Cetak PDF</span>
          </button>

          <button
            onClick={handleOpenAddModal}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md shadow-emerald-200 dark:shadow-none transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Mulai Monitoring KPR
          </button>
        </div>
      </div>

      {/* STATS BENTO ROW */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* TOTAL ACTIVE KPR */}
        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-2 -mr-2 w-20 h-20 bg-gradient-to-tr from-emerald-500/10 to-teal-500/10 rounded-full blur-xl" />
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Total Progres KPR</span>
              <h4 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 font-mono">
                {stats.total} <span className="text-xs text-slate-400 font-bold">Klien</span>
              </h4>
            </div>
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-xl">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-1.5 text-[10px]">
            <span className="font-extrabold text-emerald-500 flex items-center gap-0.5">
              <CheckCircle2 className="w-3.5 h-3.5 inline" /> {stats.approvedCount} Disetujui
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="text-slate-500 font-bold">{stats.pendingCount} Menunggu</span>
          </div>
        </div>

        {/* TOTAL APPROVED PLAFON */}
        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-2 -mr-2 w-20 h-20 bg-gradient-to-tr from-indigo-500/10 to-blue-500/10 rounded-full blur-xl" />
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Total Plafon Disetujui</span>
              <h4 className="text-lg sm:text-xl font-black text-slate-800 dark:text-slate-100 font-mono">
                Rp {stats.totalPlafon.toLocaleString("id-ID")}
              </h4>
            </div>
            <div className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <p className="text-[9.5px] text-slate-400 mt-4 font-bold italic">Akumulasi limit kredit yang sah disetujui Bank.</p>
        </div>

        {/* AVERAGE DOCUMENT COMPLETION */}
        <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl p-4 shadow-xs relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-2 -mr-2 w-20 h-20 bg-gradient-to-tr from-amber-500/10 to-orange-500/10 rounded-full blur-xl" />
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Rerata Kelengkapan Berkas</span>
              <h4 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100 font-mono">
                {stats.avgDocs}%
              </h4>
            </div>
            <div className="p-2 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 rounded-xl">
              <CheckSquare className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 space-y-1">
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div 
                className="bg-gradient-to-r from-amber-500 to-orange-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${stats.avgDocs}%` }}
              />
            </div>
          </div>
        </div>

        {/* TIME ZONE FRAME / BANK RATIO */}
        <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-md relative overflow-hidden flex flex-col justify-between">
          <div className="absolute bottom-0 right-0 -mb-4 -mr-4 w-28 h-28 bg-emerald-500/10 rounded-full blur-2xl" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="p-1 bg-slate-800 text-slate-200 rounded-lg">
                <Calendar className="w-3.5 h-3.5 text-emerald-400" />
              </span>
              <div>
                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block font-mono">Hari Ini</span>
                <span className="text-[10px] font-black font-mono text-emerald-300">
                  {new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short", year: "numeric" })}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-800 pt-3 flex items-center justify-between">
            <div>
              <span className="text-[8px] text-slate-400 uppercase font-bold block">Rerata Lama Proses</span>
              <span className="text-xs font-black text-amber-400 flex items-center gap-1 font-mono">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                {stats.avgDuration} Hari
              </span>
            </div>
            <div className="text-right">
              <span className="text-[8px] text-slate-400 uppercase font-bold block font-mono">Target Akad</span>
              <span className="text-xs font-mono font-black text-slate-200">
                {filteredKprs.filter(item => item.targetAkadDate).length} Akad
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* FILTER & SEARCH ROW */}
      <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 p-4 rounded-2xl shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
            <CheckSquare className="w-4 h-4 text-emerald-500" /> Filter & Monitoring Konsumen KPR
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 w-full lg:w-auto">
            {/* Search */}
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none text-slate-400">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input
                type="text"
                placeholder="Cari nama / bank / tipe..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            {/* Project filter */}
            <select
              value={filterProject}
              onChange={(e) => setFilterProject(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="All">Semua Proyek</option>
              {projects.map(p => (
                <option key={p.id} value={p.name}>{p.name}</option>
              ))}
            </select>

            {/* Bank filter */}
            <select
              value={filterBank}
              onChange={(e) => setFilterBank(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="All">Semua Bank</option>
              {availableBanks.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>

            {/* Approval status filter */}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="All">Semua Status</option>
              <option value="Menunggu">Menunggu</option>
              <option value="Disetujui">Disetujui</option>
              <option value="Ditolak">Ditolak</option>
              <option value="Banding">Banding</option>
            </select>
          </div>
        </div>
      </div>

      {/* CORE TIMELINE & LISTING CARD */}
      <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        <div className="p-4 border-b border-slate-150 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/20 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
            Progress Financing & KPR Nasabah
          </span>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 border-r border-slate-200 dark:border-slate-800 pr-3">
              <button
                onClick={handleExportExcel}
                className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-300 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
                title="Export data KPR ke Excel"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Excel</span>
              </button>

              <button
                onClick={handlePrintPDF}
                className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
                title="Cetak Laporan KPR (PDF)"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                <span>Cetak / PDF</span>
              </button>
            </div>

            <span className="text-[10px] font-mono text-slate-400 font-extrabold uppercase">
              {filteredKprs.length} Database Terdaftar
            </span>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-850">
          {filteredKprs.length === 0 ? (
            <div className="p-12 text-center text-slate-400 space-y-2">
              <FileText className="w-10 h-10 mx-auto text-slate-300" />
              <p className="font-bold text-xs sm:text-sm">Tidak ada data pemantauan KPR yang cocok.</p>
              <p className="text-[11px] text-slate-400">Silakan klik "Mulai Monitoring KPR" untuk menambahkan data baru.</p>
            </div>
          ) : (
            filteredKprs.map((kpr) => {
              const checklistPct = getChecklistPercentage(kpr.documentChecklist);
              const checklistCompleted = getCompletedChecklistCount(kpr.documentChecklist);
              
              const startDate = kpr.documentCompleteDate || (kpr.createdAt ? kpr.createdAt.split("T")[0] : undefined);
              const processDays = getProcessDurationDays(
                startDate, 
                kpr.targetAkadDate && kpr.creditApprovalStatus === "Disetujui" ? kpr.targetAkadDate : undefined
              );

              return (
                <div key={kpr.id} className="p-4 sm:p-5 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-all space-y-4">
                  {/* Row 1: Customer info and high level tags */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                          {kpr.leadName}
                        </h4>
                        <span className="text-[8.5px] font-mono px-2 py-0.5 bg-slate-100 dark:bg-slate-850 text-slate-600 dark:text-slate-300 rounded font-black">
                          {kpr.bankName}
                        </span>
                        
                        <span className={`text-[8.5px] font-black px-2 py-0.5 rounded-full uppercase ${
                          kpr.creditApprovalStatus === "Disetujui"
                            ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-450"
                            : kpr.creditApprovalStatus === "Ditolak"
                            ? "bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-450"
                            : kpr.creditApprovalStatus === "Banding"
                            ? "bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-450"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}>
                          {kpr.creditApprovalStatus}
                        </span>

                        {processDays !== null && (
                          <span className="text-[8.5px] font-mono font-extrabold px-2 py-0.5 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/60 rounded-md flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-500" />
                            Lama Proses: <span className="font-black">{processDays} Hari</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-4 text-[11px] text-slate-400 font-bold flex-wrap">
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" /> {kpr.projectName} - {kpr.unitType}
                        </span>
                        <span className="hidden sm:inline text-slate-200">|</span>
                        <span>
                          Harga Unit: <span className="font-mono text-slate-600 dark:text-slate-300">Rp {kpr.unitPrice.toLocaleString("id-ID")}</span>
                        </span>
                        {kpr.approvedPlafon > 0 && (
                          <>
                            <span className="hidden sm:inline text-slate-200">|</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-black">
                              Plafon SP3K: Rp {kpr.approvedPlafon.toLocaleString("id-ID")}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button
                        onClick={() => handleOpenEditModal(kpr)}
                        className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-950 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg transition-all cursor-pointer"
                        title="Update Progress"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Visual stage tracking pipeline */}
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5 bg-slate-50 dark:bg-slate-950/40 p-4 rounded-xl border border-slate-150 dark:border-slate-850">
                    
                    {/* Stage 1: Document Checklist */}
                    <div className="space-y-1.5">
                      <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider block">1. Dokumen</span>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
                          {checklistCompleted} / 7 Berkas
                        </span>
                        <span className="text-[10px] font-mono font-black text-emerald-500">
                          {checklistPct}%
                        </span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div 
                          className="bg-emerald-500 h-full rounded-full transition-all duration-300" 
                          style={{ width: `${checklistPct}%` }}
                        />
                      </div>
                      <div className="mt-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-800/80 flex flex-col gap-0.5 text-[9px] font-mono">
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold block">
                          Masuk: {startDate || "-"}
                        </span>
                        {processDays !== null && (
                          <span className="text-amber-700 dark:text-amber-300 font-black bg-amber-100/80 dark:bg-amber-950/80 px-1.5 py-0.5 rounded text-[8.5px] flex items-center justify-between mt-0.5">
                            <span>Lama Berkas:</span>
                            <span className="flex items-center gap-1 font-mono text-amber-800 dark:text-amber-200">
                              <Clock className="w-2.5 h-2.5 text-amber-500 inline" /> {processDays} Hari
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Stage 2: Coaching */}
                    <div className="space-y-1">
                      <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider block">2. Coaching</span>
                      <div className="flex items-center gap-1.5">
                        {kpr.coachingStatus === "Selesai Coaching" ? (
                          <span className="p-0.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-500 rounded-full">
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                        ) : kpr.coachingStatus === "Proses Coaching" ? (
                          <span className="p-0.5 bg-amber-50 dark:bg-amber-950/50 text-amber-500 rounded-full animate-pulse">
                            <Clock className="w-4 h-4" />
                          </span>
                        ) : kpr.coachingStatus === "Tidak Perlu" ? (
                          <span className="p-0.5 bg-slate-50 dark:bg-slate-850 text-slate-405 rounded-full">
                            <CheckSquare className="w-4 h-4" />
                          </span>
                        ) : (
                          <span className="p-0.5 bg-slate-50 dark:bg-slate-850 text-slate-400 rounded-full">
                            <AlertCircle className="w-4 h-4" />
                          </span>
                        )}
                        <div>
                          <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 block leading-tight">
                            {kpr.coachingStatus}
                          </span>
                          {kpr.coachingCompleteDate && (
                            <span className="text-[9px] font-mono text-slate-400 font-bold block">
                              Selesai: {kpr.coachingCompleteDate}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Stage 3: Wawancara / Interview Bank */}
                    <div className="space-y-1">
                      <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider block">3. Wawancara</span>
                      <div className="flex items-center gap-1.5">
                        {kpr.interviewStatus === "Selesai" ? (
                          <span className="p-0.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-500 rounded-full">
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                        ) : kpr.interviewStatus === "Dijadwalkan" ? (
                          <span className="p-0.5 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-500 rounded-full animate-bounce">
                            <Calendar className="w-4 h-4" />
                          </span>
                        ) : kpr.interviewStatus === "Ditolak / Reschedule" ? (
                          <span className="p-0.5 bg-rose-50 dark:bg-rose-950/50 text-rose-500 rounded-full">
                            <AlertCircle className="w-4 h-4" />
                          </span>
                        ) : (
                          <span className="p-0.5 bg-slate-50 dark:bg-slate-850 text-slate-400 rounded-full">
                            <Clock className="w-4 h-4" />
                          </span>
                        )}
                        <div>
                          <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 block leading-tight">
                            {kpr.interviewStatus}
                          </span>
                          {kpr.interviewDate && (
                            <span className="text-[9px] font-mono text-slate-400 font-bold block">
                              Tgl: {kpr.interviewDate}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Stage 4: Credit Approval / SP3K */}
                    <div className="space-y-1">
                      <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider block">4. Persetujuan Bank</span>
                      <div className="flex items-center gap-1.5">
                        {kpr.creditApprovalStatus === "Disetujui" ? (
                          <span className="p-0.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-500 rounded-full">
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                        ) : kpr.creditApprovalStatus === "Ditolak" ? (
                          <span className="p-0.5 bg-rose-50 dark:bg-rose-950/50 text-rose-500 rounded-full">
                            <AlertCircle className="w-4 h-4" />
                          </span>
                        ) : kpr.creditApprovalStatus === "Banding" ? (
                          <span className="p-0.5 bg-amber-50 dark:bg-amber-950/50 text-amber-500 rounded-full">
                            <TrendingUp className="w-4 h-4" />
                          </span>
                        ) : (
                          <span className="p-0.5 bg-slate-50 dark:bg-slate-850 text-slate-400 rounded-full">
                            <Clock className="w-4 h-4" />
                          </span>
                        )}
                        <span className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                          {kpr.creditApprovalStatus === "Disetujui" ? "SP3K Terbit" : kpr.creditApprovalStatus}
                        </span>
                      </div>
                    </div>

                    {/* Stage 5: Target Akad */}
                    <div className="space-y-1">
                      <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider block">5. Akad Kredit</span>
                      <div className="flex items-center gap-1.5">
                        <span className="p-0.5 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-full">
                          <Award className="w-4 h-4 text-amber-500" />
                        </span>
                        <div>
                          <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 block">
                            {kpr.targetAkadDate ? "Rencana Akad" : "Belum Dijadwalkan"}
                          </span>
                          {kpr.targetAkadDate && (
                            <span className="text-[10px] font-mono font-black text-indigo-600 dark:text-indigo-400 block">
                              {kpr.targetAkadDate}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Notes / Brief logs if any */}
                  {kpr.notes && (
                    <div className="text-[11px] text-slate-450 bg-slate-50/50 dark:bg-slate-950/10 px-3 py-2 rounded-lg border-l-2 border-l-slate-300 dark:border-l-slate-800">
                      <span className="font-extrabold text-slate-500 block uppercase text-[8px] tracking-wider mb-0.5">Catatan Tim:</span>
                      "{kpr.notes}"
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* MODAL: ADD MONITORING KPR */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-scale-up text-left">
            <div className="p-5 border-b border-slate-150 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-850 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-500" /> Mulai Monitoring KPR Konsumen
              </h3>
              <button 
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateKpr} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto scrollbar-thin">
              
              {/* SELECT LEAD */}
              <div className="space-y-1 text-left relative">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Pilih Konsumen / Prospek</label>
                
                {/* Custom Searchable Dropdown */}
                <div className="relative">
                  <div
                    onClick={() => setIsLeadDropdownOpen(!isLeadDropdownOpen)}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between cursor-pointer focus:ring-1 focus:ring-emerald-500 hover:border-slate-300 dark:hover:border-slate-700 transition-all"
                  >
                    <span className="truncate max-w-[90%]">
                      {selectedLeadDetails 
                        ? `${selectedLeadDetails.nama} - ${selectedLeadDetails.namaProyek || "No Project"} (${selectedLeadDetails.status})` 
                        : "-- Pilih Prospek (Pembayaran KPR) --"}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>

                  {isLeadDropdownOpen && (
                    <>
                      {/* Transparent overlay for clicking outside to close */}
                      <div 
                        className="fixed inset-0 z-40 cursor-default" 
                        onClick={() => setIsLeadDropdownOpen(false)}
                      />
                      <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 overflow-hidden flex flex-col max-h-60">
                        {/* Search Input */}
                        <div className="p-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-slate-50 dark:bg-slate-950/40 relative z-50">
                          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <input
                            type="text"
                            placeholder="Cari nama prospek atau proyek..."
                            value={searchLeadQuery}
                            onChange={(e) => setSearchLeadQuery(e.target.value)}
                            className="w-full bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none placeholder:text-slate-400"
                            autoFocus
                            onClick={(e) => e.stopPropagation()} // Prevent closing on input click
                          />
                          {searchLeadQuery && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSearchLeadQuery("");
                              }}
                              className="p-0.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Options List */}
                        <div className="overflow-y-auto divide-y divide-slate-50 dark:divide-slate-850 max-h-48 scrollbar-thin relative z-50">
                          {filteredDropdownLeads.length === 0 ? (
                            <div className="p-3 text-center text-xs text-slate-400 italic">
                              Tidak ada prospek ditemukan
                            </div>
                          ) : (
                            filteredDropdownLeads.map((l) => {
                              const isSelected = selectedLeadId === l.id;
                              return (
                                <div
                                  key={l.id}
                                  onClick={() => {
                                    setSelectedLeadId(l.id);
                                    setIsLeadDropdownOpen(false);
                                  }}
                                  className={`p-2.5 text-xs font-bold transition-colors cursor-pointer flex items-center justify-between ${
                                    isSelected 
                                      ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400" 
                                      : "text-slate-700 dark:text-slate-350 hover:bg-slate-50 dark:hover:bg-slate-850/60"
                                  }`}
                                >
                                  <div className="truncate pr-2">
                                    <span className="block text-slate-800 dark:text-slate-200 font-extrabold truncate">{l.nama}</span>
                                    <span className="text-[10px] text-slate-450 dark:text-slate-400 block font-normal truncate">
                                      {l.namaProyek || "No Project"} • <span className="text-emerald-500 dark:text-emerald-400 font-bold">{l.status}</span>
                                    </span>
                                  </div>
                                  {isSelected && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
                <p className="text-[9px] text-slate-450 italic">KPR Financing idealnya dipantau untuk prospek yang memiliki metode bayar KPR.</p>
              </div>

              {/* DYNAMIC METRIC PREFILL IF SELECTED */}
              {selectedLeadDetails && (
                <div className="bg-slate-50 dark:bg-slate-950/40 p-3 rounded-xl border border-slate-150 dark:border-slate-850 space-y-3 grid grid-cols-2 gap-3 items-end">
                  <div className="space-y-1 col-span-2 text-left">
                    <span className="text-[8px] text-emerald-500 uppercase font-black block">Proyek Prospek:</span>
                    <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300">{selectedLeadDetails.namaProyek || "Tidak Terdaftar"}</span>
                  </div>

                  <div className="space-y-1 text-left">
                    <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Type Unit</label>
                    <input
                      type="text"
                      placeholder="Contoh: Type 45/90"
                      value={newUnitType}
                      onChange={(e) => setNewUnitType(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="space-y-1 text-left">
                    <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Harga Unit (Rp)</label>
                    <input
                      type="number"
                      placeholder="Contoh: 750000000"
                      value={newUnitPrice || ""}
                      onChange={(e) => setNewUnitPrice(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 rounded-lg text-xs font-bold text-slate-850 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              )}

              {/* TARGET BANK & COACHING */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Pilihan Bank KPR</label>
                  <select
                    value={newBankName}
                    onChange={(e) => setNewBankName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    {availableBanks.map(b => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Status Coaching Internal</label>
                  <select
                    value={newCoaching}
                    onChange={(e) => setNewCoaching(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="Belum Mulai">Belum Mulai</option>
                    <option value="Proses Coaching">Proses Coaching</option>
                    <option value="Selesai Coaching">Selesai Coaching</option>
                    <option value="Tidak Perlu">Tidak Perlu</option>
                  </select>
                </div>
              </div>

              {/* TANGGAL MASUK BERKAS & SELESAI COACHING */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tanggal Masuk Berkas Lengkap</label>
                  <input
                    type="date"
                    value={newDocumentCompleteDate}
                    onChange={(e) => setNewDocumentCompleteDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tanggal Selesai Coaching</label>
                  <input
                    type="date"
                    value={newCoachingCompleteDate}
                    onChange={(e) => setNewCoachingCompleteDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* DOCUMENT CHECKLIST CHIPS */}
              <div className="space-y-2 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">
                  Ceklis Kelengkapan Berkas Konsumen ({getCompletedChecklistCount(newChecklist)}/7)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 dark:bg-slate-950/20 p-3 rounded-xl border border-slate-150 dark:border-slate-850">
                  {Object.keys(newChecklist).map((key) => {
                    const label = key === "ktp" ? "KTP Suami/Istri" 
                                : key === "kk" ? "Kartu Keluarga" 
                                : key === "npwp" ? "NPWP Pribadi" 
                                : key === "slipGaji" ? "Slip Gaji 3 Bln" 
                                : key === "rekeningKoran" ? "Rek. Koran 3 Bln" 
                                : key === "spt" ? "SPT Tahunan" 
                                : "Surat Ket. Kerja";
                    return (
                      <label 
                        key={key} 
                        className={`flex items-center gap-1.5 p-1.5 rounded-lg border text-[10px] font-bold cursor-pointer transition-all ${
                          newChecklist[key as keyof KPRDocumentChecklist]
                            ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={newChecklist[key as keyof KPRDocumentChecklist]}
                          onChange={(e) => setNewChecklist(prev => ({ ...prev, [key]: e.target.checked }))}
                          className="w-3.5 h-3.5 text-emerald-600 rounded cursor-pointer"
                        />
                        {label}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* WAWANCARA & PLAFON */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Wawancara Bank</label>
                  <select
                    value={newInterview}
                    onChange={(e) => setNewInterview(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="Belum Dijadwalkan">Belum Dijadwalkan</option>
                    <option value="Dijadwalkan">Dijadwalkan</option>
                    <option value="Selesai">Selesai</option>
                    <option value="Ditolak / Reschedule">Ditolak / Reschedule</option>
                  </select>
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tanggal Wawancara</label>
                  <input
                    type="date"
                    value={newInterviewDate}
                    onChange={(e) => setNewInterviewDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* STATUS PERSETUJUAN KREDIT & PLAFON & RENCANA AKAD */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Persetujuan Kredit</label>
                  <select
                    value={newApproval}
                    onChange={(e) => setNewApproval(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="Menunggu">Menunggu</option>
                    <option value="Disetujui">Disetujui</option>
                    <option value="Ditolak">Ditolak</option>
                    <option value="Banding">Banding</option>
                  </select>
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block font-mono text-emerald-600">Plafon Kredit SP3K</label>
                  <input
                    type="number"
                    placeholder="Plafon cair"
                    value={newApprovedPlafon || ""}
                    onChange={(e) => setNewApprovedPlafon(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block font-mono text-indigo-500">Rencana Tanggal Akad</label>
                  <input
                    type="date"
                    value={newTargetAkad}
                    onChange={(e) => setNewTargetAkad(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* NOTES */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Catatan Tambahan</label>
                <textarea
                  rows={2}
                  placeholder="Catatan kendala berkas, alasan penolakan, atau follow up bank..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs shadow-md shadow-emerald-150 dark:shadow-none cursor-pointer"
                >
                  Mulai Monitoring
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT MONITORING KPR */}
      {showEditModal && selectedKpr && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-scale-up text-left">
            <div className="p-5 border-b border-slate-150 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-850 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                <Edit className="w-4 h-4 text-emerald-500" /> Perbarui Progress KPR Konsumen
              </h3>
              <button 
                onClick={() => setShowEditModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateKpr} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto scrollbar-thin">
              
              <div className="bg-emerald-50 dark:bg-emerald-950/20 p-3 rounded-xl border border-emerald-150 dark:border-emerald-900 space-y-1">
                <span className="text-[8px] text-emerald-600 dark:text-emerald-400 font-black uppercase">Monitoring Nasabah:</span>
                <h4 className="text-xs font-black text-slate-800 dark:text-slate-150 uppercase tracking-wide">
                  {selectedKpr.leadName} - {selectedKpr.projectName}
                </h4>
              </div>

              {/* UNIT DETAILS */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tipe Unit</label>
                  <input
                    type="text"
                    required
                    value={editUnitType}
                    onChange={(e) => setEditUnitType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Harga Unit (Rp)</label>
                  <input
                    type="number"
                    required
                    value={editUnitPrice || ""}
                    onChange={(e) => setEditUnitPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* TARGET BANK & COACHING */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Pilihan Bank KPR</label>
                  <select
                    value={editBankName}
                    onChange={(e) => setEditBankName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    {availableBanks.map(b => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Status Coaching Internal</label>
                  <select
                    value={editCoaching}
                    onChange={(e) => setEditCoaching(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="Belum Mulai">Belum Mulai</option>
                    <option value="Proses Coaching">Proses Coaching</option>
                    <option value="Selesai Coaching">Selesai Coaching</option>
                    <option value="Tidak Perlu">Tidak Perlu</option>
                  </select>
                </div>
              </div>

              {/* TANGGAL MASUK BERKAS & SELESAI COACHING */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tanggal Masuk Berkas Lengkap</label>
                  <input
                    type="date"
                    value={editDocumentCompleteDate}
                    onChange={(e) => setEditDocumentCompleteDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tanggal Selesai Coaching</label>
                  <input
                    type="date"
                    value={editCoachingCompleteDate}
                    onChange={(e) => setEditCoachingCompleteDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* DOCUMENT CHECKLIST CHIPS */}
              <div className="space-y-2 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">
                  Ceklis Kelengkapan Berkas Konsumen ({getCompletedChecklistCount(editChecklist)}/7)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 dark:bg-slate-950/20 p-3 rounded-xl border border-slate-150 dark:border-slate-850">
                  {Object.keys(editChecklist).map((key) => {
                    const label = key === "ktp" ? "KTP Suami/Istri" 
                                : key === "kk" ? "Kartu Keluarga" 
                                : key === "npwp" ? "NPWP Pribadi" 
                                : key === "slipGaji" ? "Slip Gaji 3 Bln" 
                                : key === "rekeningKoran" ? "Rek. Koran 3 Bln" 
                                : key === "spt" ? "SPT Tahunan" 
                                : "Surat Ket. Kerja";
                    return (
                      <label 
                        key={key} 
                        className={`flex items-center gap-1.5 p-1.5 rounded-lg border text-[10px] font-bold cursor-pointer transition-all ${
                          editChecklist[key as keyof KPRDocumentChecklist]
                            ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400"
                            : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={editChecklist[key as keyof KPRDocumentChecklist]}
                          onChange={(e) => setEditChecklist(prev => ({ ...prev, [key]: e.target.checked }))}
                          className="w-3.5 h-3.5 text-emerald-600 rounded cursor-pointer"
                        />
                        {label}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* WAWANCARA & DATE */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Wawancara Bank</label>
                  <select
                    value={editInterview}
                    onChange={(e) => setEditInterview(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="Belum Dijadwalkan">Belum Dijadwalkan</option>
                    <option value="Dijadwalkan">Dijadwalkan</option>
                    <option value="Selesai">Selesai</option>
                    <option value="Ditolak / Reschedule">Ditolak / Reschedule</option>
                  </select>
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Tanggal Wawancara</label>
                  <input
                    type="date"
                    value={editInterviewDate}
                    onChange={(e) => setEditInterviewDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* STATUS PERSETUJUAN KREDIT & PLAFON & RENCANA AKAD */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Persetujuan Kredit</label>
                  <select
                    value={editApproval}
                    onChange={(e) => setEditApproval(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="Menunggu">Menunggu</option>
                    <option value="Disetujui">Disetujui</option>
                    <option value="Ditolak">Ditolak</option>
                    <option value="Banding">Banding</option>
                  </select>
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block font-mono text-emerald-600">Plafon Kredit SP3K</label>
                  <input
                    type="number"
                    placeholder="Plafon cair"
                    value={editApprovedPlafon || ""}
                    onChange={(e) => setEditApprovedPlafon(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1 text-left">
                  <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block font-mono text-indigo-500">Rencana Tanggal Akad</label>
                  <input
                    type="date"
                    value={editTargetAkad}
                    onChange={(e) => setEditTargetAkad(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* NOTES */}
              <div className="space-y-1 text-left">
                <label className="text-[9px] text-slate-400 uppercase font-black tracking-wider block">Catatan Tambahan</label>
                <textarea
                  rows={2}
                  placeholder="Catatan kendala berkas, alasan penolakan, atau follow up bank..."
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {/* BUTTONS */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-150 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleDeleteKpr(selectedKpr.id)}
                  className="px-3 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 font-extrabold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus Monitor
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
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs shadow-md shadow-emerald-150 dark:shadow-none cursor-pointer"
                  >
                    Simpan Perubahan
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
