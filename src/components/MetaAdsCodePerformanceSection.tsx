import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  Tag,
  TrendingUp,
  Info,
  FileSpreadsheet,
  Database,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Eye,
  Layers,
  Plus,
  Search,
  Trash2,
  X,
  Check,
} from "lucide-react";
import { Lead } from "../types";
import {
  buildManualMetaAdLeadUpdate,
  computeMetaAdCodePerformance,
  formatWibDateDisplay,
  getExistingMetaAdCodes,
  getWibDateString,
  getWibRollingDateRange,
  isLeadMetaAdManual,
  isWibDateInRange,
  MetaAdAttributionMode,
  parseAnyTimestampMs,
  sanitizeCsvCell,
  sanitizeManualMetaAdCode,
  toWibDateString,
} from "../utils/metaAdAttribution";
import { crmApiFetch } from "../lib/authFetch";

interface BackfillPreviewItem {
  leadId: string;
  nama: string;
  nomorWa: string;
  previousSumberLeads: string;
  nextSumberLeads: string;
  metaAdCode: string;
  latestMetaAdCode: string;
  historyCount: number;
  sourcesMatched: string[];
  willUpdateSource: boolean;
}

interface BackfillApiResponse {
  success: boolean;
  mode: "dry_run" | "executed";
  executedAt: string;
  scanned: {
    leads: number;
    chatConversations: number;
    chatMessages: number;
  };
  detectedLeadsCount: number;
  leadsToUpdateCount: number;
  updatedLeadsCount: number;
  alreadyUpToDateCount: number;
  skippedUnmatchedCount: number;
  codeCounts: Record<string, number>;
  preview: BackfillPreviewItem[];
  skippedUnmatched: Array<{
    origin: string;
    documentId: string;
    phone: string;
    detectedCode: string;
    reason: string;
  }>;
  errors?: string[];
  error?: string;
}

interface MetaAdsCodePerformanceSectionProps {
  leads: Lead[];
  canRunBackfill?: boolean;
  canManageManualTags?: boolean;
  currentUserName?: string;
  onUpdateLead?: (updatedLead: Lead) => void;
  onExportCsv: (rows: Record<string, any>[], filename: string) => void;
  onOpenDrillDown: (payload: {
    title: string;
    subtitle: string;
    leadsList: Lead[];
  }) => void;
}

type FilterPreset = "today" | "7d" | "custom" | "all";
type ManualTagTab = "untagged" | "tagged";

const MetaAdsCodePerformanceSectionInner: React.FC<MetaAdsCodePerformanceSectionProps> = ({
  leads,
  canRunBackfill = false,
  canManageManualTags = false,
  currentUserName,
  onUpdateLead,
  onExportCsv,
  onOpenDrillDown,
}) => {
  const initial7d = useMemo(() => getWibRollingDateRange(7), []);
  const [preset, setPreset] = useState<FilterPreset>("7d");
  const [startDate, setStartDate] = useState<string>(initial7d.startDate);
  const [endDate, setEndDate] = useState<string>(initial7d.endDate);
  const [attributionMode, setAttributionMode] = useState<MetaAdAttributionMode>("first_touch");

  // Optional Admin Backfill UI state (strictly DRY RUN first, requires explicit confirmation to execute)
  const [showBackfillPanel, setShowBackfillPanel] = useState(false);
  const [backfillLoading, setBackfillLoading] = useState(false);
  const [backfillResult, setBackfillResult] = useState<BackfillApiResponse | null>(null);
  const [backfillError, setBackfillError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Manual Meta Ads Code Tagging UI state (operates strictly on already-loaded leads)
  const [showManualTagPanel, setShowManualTagPanel] = useState(false);
  const [manualTab, setManualTab] = useState<ManualTagTab>("untagged");
  const [manualSearch, setManualSearch] = useState("");
  const [selectedManualLeadIds, setSelectedManualLeadIds] = useState<string[]>([]);
  const [bulkCodeInput, setBulkCodeInput] = useState("");
  const [rowCodeDrafts, setRowCodeDrafts] = useState<Record<string, string>>({});
  const [manualFeedback, setManualFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!manualFeedback) return;
    const timer = window.setTimeout(() => setManualFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [manualFeedback]);

  const isDateRangeInverted = Boolean(preset !== "all" && startDate && endDate && startDate > endDate);
  const effectiveStart = preset === "all" ? "" : isDateRangeInverted ? endDate : startDate;
  const effectiveEnd = preset === "all" ? "" : isDateRangeInverted ? startDate : endDate;

  const handleSelectPreset = (next: FilterPreset) => {
    setPreset(next);
    if (next === "today") {
      const today = getWibDateString();
      setStartDate(today);
      setEndDate(today);
    } else if (next === "7d") {
      const range = getWibRollingDateRange(7);
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    } else if (next === "all") {
      setStartDate("");
      setEndDate("");
    }
  };

  const report = useMemo(() => {
    return computeMetaAdCodePerformance(leads, {
      startDate: effectiveStart,
      endDate: effectiveEnd,
      attributionMode,
      excludeSimulation: true,
    });
  }, [leads, effectiveStart, effectiveEnd, attributionMode]);

  const canUseManualTags = Boolean(canManageManualTags && onUpdateLead);

  const existingCodes = useMemo(
    () => (canUseManualTags ? getExistingMetaAdCodes(leads) : []),
    [leads, canUseManualTags]
  );

  const scopedNonSimLeads = useMemo(() => {
    if (!canUseManualTags) return [];
    return (leads || [])
      .filter((lead) => {
        if (!lead || !lead.id) return false;
        if (lead.isSimulation === true || lead.id === "lead-7") return false;
        if ((lead.sumberLeads || "").toLowerCase().includes("simulasi")) return false;
        const leadWibDate = toWibDateString(lead.createdAt);
        return isWibDateInRange(leadWibDate, effectiveStart || undefined, effectiveEnd || undefined);
      })
      .sort((a, b) => parseAnyTimestampMs(b.createdAt) - parseAnyTimestampMs(a.createdAt));
  }, [leads, effectiveStart, effectiveEnd, canUseManualTags]);

  const { untaggedLeads, taggedLeads } = useMemo(() => {
    const untagged: Lead[] = [];
    const tagged: Lead[] = [];
    for (const lead of scopedNonSimLeads) {
      if ((lead.metaAdCode || "").trim()) {
        tagged.push(lead);
      } else {
        untagged.push(lead);
      }
    }
    return { untaggedLeads: untagged, taggedLeads: tagged };
  }, [scopedNonSimLeads]);

  const visibleManualLeads = useMemo(() => {
    const base = manualTab === "untagged" ? untaggedLeads : taggedLeads;
    const q = manualSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((lead) => {
      const haystack = [
        lead.nama,
        lead.nomorWa,
        lead.noWhatsapp,
        lead.namaProyek,
        lead.sumberLeads,
        lead.metaAdCode,
        lead.latestMetaAdCode,
        lead.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [manualTab, untaggedLeads, taggedLeads, manualSearch]);

  const visibleManualLeadIds = useMemo(
    () => visibleManualLeads.map((l) => l.id),
    [visibleManualLeads]
  );

  const selectedVisibleCount = useMemo(
    () => selectedManualLeadIds.filter((id) => visibleManualLeadIds.includes(id)).length,
    [selectedManualLeadIds, visibleManualLeadIds]
  );

  const allVisibleSelected =
    visibleManualLeads.length > 0 && selectedVisibleCount === visibleManualLeads.length;

  const normalizedBulkCode = sanitizeManualMetaAdCode(bulkCodeInput);

  const handleSwitchManualTab = (tab: ManualTagTab) => {
    setManualTab(tab);
    setSelectedManualLeadIds([]);
  };

  const handleToggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedManualLeadIds((prev) => prev.filter((id) => !visibleManualLeadIds.includes(id)));
    } else {
      setSelectedManualLeadIds((prev) => Array.from(new Set([...prev, ...visibleManualLeadIds])));
    }
  };

  const handleToggleSelectLead = (leadId: string) => {
    setSelectedManualLeadIds((prev) =>
      prev.includes(leadId) ? prev.filter((id) => id !== leadId) : [...prev, leadId]
    );
  };

  const handleSaveManualRow = (lead: Lead) => {
    if (!onUpdateLead) return;
    const rawDraft = rowCodeDrafts[lead.id] ?? lead.metaAdCode ?? "";
    const cleanCode = sanitizeManualMetaAdCode(rawDraft);
    if (!cleanCode) {
      setManualFeedback({
        ok: false,
        text: "Masukkan kode iklan yang valid (huruf/angka, tanpa spasi).",
      });
      return;
    }
    const updated = buildManualMetaAdLeadUpdate(lead, cleanCode, currentUserName);
    if (!updated) {
      setManualFeedback({
        ok: true,
        text: `Kode [${cleanCode}] sudah terpasang pada ${lead.nama}.`,
      });
      return;
    }
    onUpdateLead(updated);
    setRowCodeDrafts((prev) => {
      const next = { ...prev };
      delete next[lead.id];
      return next;
    });
    setSelectedManualLeadIds((prev) => prev.filter((id) => id !== lead.id));
    setManualFeedback({
      ok: true,
      text: `Kode [${cleanCode}] disimpan untuk ${lead.nama}.`,
    });
  };

  const handleClearManualRow = (lead: Lead) => {
    if (!onUpdateLead) return;
    const prevCode = (lead.metaAdCode || "").trim().toUpperCase();
    const updated = buildManualMetaAdLeadUpdate(lead, "", currentUserName);
    if (!updated) return;
    onUpdateLead(updated);
    setRowCodeDrafts((prev) => {
      const next = { ...prev };
      delete next[lead.id];
      return next;
    });
    setSelectedManualLeadIds((prev) => prev.filter((id) => id !== lead.id));
    setManualFeedback({
      ok: true,
      text: `Tag kode [${prevCode}] dihapus dari ${lead.nama}.`,
    });
  };

  const handleBulkApplyManualCode = () => {
    if (!onUpdateLead) return;
    if (!normalizedBulkCode) {
      setManualFeedback({
        ok: false,
        text: "Isi kode iklan terlebih dahulu sebelum menerapkan massal.",
      });
      return;
    }
    const targetIds = new Set(
      selectedManualLeadIds.filter((id) => visibleManualLeadIds.includes(id))
    );
    if (targetIds.size === 0) {
      setManualFeedback({
        ok: false,
        text: "Centang minimal 1 prospek terlebih dahulu.",
      });
      return;
    }
    let updatedCount = 0;
    for (const lead of visibleManualLeads) {
      if (!targetIds.has(lead.id)) continue;
      const updated = buildManualMetaAdLeadUpdate(lead, normalizedBulkCode, currentUserName);
      if (updated) {
        onUpdateLead(updated);
        updatedCount++;
      }
    }
    setSelectedManualLeadIds([]);
    setBulkCodeInput("");
    setManualFeedback({
      ok: true,
      text:
        updatedCount > 0
          ? `Kode [${normalizedBulkCode}] berhasil diterapkan ke ${updatedCount} prospek.`
          : `Seluruh prospek terpilih sudah menggunakan kode [${normalizedBulkCode}].`,
    });
  };

  const handleRunBackfill = async (dryRun: boolean) => {
    if (backfillLoading) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setBackfillLoading(true);
    setBackfillError(null);
    try {
      const res = await crmApiFetch("/api/admin/meta-ads/backfill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(
          dryRun
            ? { dryRun: true, confirmExecute: false }
            : { dryRun: false, confirmExecute: true }
        ),
      });
      const data: BackfillApiResponse = await res.json();
      if (!res.ok || !data.success) {
        setBackfillError(data?.error || "Gagal menjalankan proses backfill.");
      } else {
        setBackfillResult(data);
      }
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      setBackfillError(err?.message || "Gagal terhubung ke endpoint backfill.");
    } finally {
      if (!controller.signal.aborted) {
        setBackfillLoading(false);
      }
    }
  };

  const handleExport = () => {
    const csvRows = report.rows.map((r) => ({
      "Kode Iklan": sanitizeCsvCell(r.code),
      "Mode Atribusi": attributionMode === "first_touch" ? "First-Touch (metaAdCode)" : "Last-Touch (latestMetaAdCode)",
      "Total Leads (Gross)": r.totalLeads,
      "Leads Valid (Non-Spam)": r.validLeads,
      "Rasio Valid (%)": `${r.validRatePct}%`,
      "Spam": r.spam,
      "Suspect (Belum Respon)": r.suspect,
      "Not Qualified (NQ)": r.nq,
      "Leads Hari Ini (WIB)": r.todayLeads,
      "Kontribusi (%)": `${r.sharePct}%`,
      "Survei": r.survey,
      "Rasio Survei (%)": `${r.surveyRatePct}%`,
      "Booking": r.booking,
      "Closing": r.closing,
      "Rasio Closing (%)": `${r.closingRatePct}%`,
      "Periode": preset === "all" ? "Semua Tanggal" : `${report.startDate} s/d ${report.endDate} (WIB)`,
    }));
    onExportCsv(csvRows, `performa-meta-ads-kode-iklan-${attributionMode}`);
  };

  const chartData = useMemo(
    () =>
      report.rows.slice(0, 12).map((r) => ({
        code: r.code,
        Leads: r.totalLeads,
        Survei: r.survey,
        Booking: r.booking,
        Closing: r.closing,
      })),
    [report.rows]
  );

  const topWinner = report.rows[0] || null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-indigo-200/70 dark:border-indigo-900/50 rounded-2xl p-4 sm:p-5 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="p-1.5 rounded-lg bg-indigo-600/10 text-indigo-600 dark:text-indigo-400">
              <Tag className="w-4 h-4" />
            </span>
            <h4 className="text-xs sm:text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white">
              PERFORMA META ADS BERDASARKAN KODE IKLAN
            </h4>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/50">
              Dynamic Tag [META:KODE]
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Deteksi otomatis seluruh kode iklan dari pesan WhatsApp masuk tanpa whitelist manual. 1 nomor WA dihitung sebagai 1 lead unik.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canUseManualTags && (
            <button
              type="button"
              onClick={() => setShowManualTagPanel((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                showManualTagPanel
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                  : "border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tag Kode Manual</span>
              {untaggedLeads.length > 0 && (
                <span
                  className={`ml-0.5 px-1.5 py-0.2 rounded text-[10px] font-black ${
                    showManualTagPanel
                      ? "bg-white/20 text-white"
                      : "bg-indigo-600 text-white"
                  }`}
                >
                  {untaggedLeads.length}
                </span>
              )}
            </button>
          )}
          {canRunBackfill && (
            <button
              type="button"
              onClick={() => setShowBackfillPanel((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Backfill Data Historis</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            disabled={report.rows.length === 0}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Optional Admin Backfill Panel (Strictly DRY RUN first) */}
      {canRunBackfill && showBackfillPanel && (
        <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h5 className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5" />
                Backfill Atribusi Kode Iklan Lead Historis (Aman & Idempotent)
              </h5>
              <p className="text-[10.5px] text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                Memindai tag <code className="font-mono font-bold">[META:KODE]</code> yang sudah tersimpan di <code>chat_messages</code>, <code>chat_conversations</code>, <code>leads.catatan</code>, dan <code>followUpHistory</code>. Tidak mengubah tanggal masuk, status, sales PIC, maupun catatan penjualan.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={backfillLoading}
                onClick={() => handleRunBackfill(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${backfillLoading ? "animate-spin" : ""}`} />
                <span>{backfillLoading ? "Memindai..." : "1. Jalankan DRY RUN"}</span>
              </button>
              {backfillResult && backfillResult.mode === "dry_run" && backfillResult.leadsToUpdateCount > 0 && (
                <button
                  type="button"
                  disabled={backfillLoading}
                  onClick={() => handleRunBackfill(false)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>2. Konfirmasi & Terapkan ({backfillResult.leadsToUpdateCount} Lead)</span>
                </button>
              )}
            </div>
          </div>

          {backfillError && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{backfillError}</span>
            </div>
          )}

          {backfillResult && (
            <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-bold">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] uppercase ${
                    backfillResult.mode === "dry_run"
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                      : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                  }`}
                >
                  {backfillResult.mode === "dry_run" ? "DRY RUN (Belum Mengubah DB)" : "TEREKSEKUSI"}
                </span>
                <span className="text-slate-700 dark:text-slate-200">
                  Dipindai: {backfillResult.scanned.leads} leads • {backfillResult.scanned.chatMessages} pesan
                </span>
                <span className="text-indigo-600 dark:text-indigo-400">
                  Terdeteksi: {backfillResult.detectedLeadsCount} leads
                </span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  {backfillResult.mode === "dry_run"
                    ? `Akan diperbarui: ${backfillResult.leadsToUpdateCount}`
                    : `Berhasil diperbarui: ${backfillResult.updatedLeadsCount}`}
                </span>
                <span className="text-slate-500">
                  Sudah sinkron: {backfillResult.alreadyUpToDateCount} • Dilewati (tidak pasti): {backfillResult.skippedUnmatchedCount}
                </span>
              </div>

              {Object.keys(backfillResult.codeCounts || {}).length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {Object.entries(backfillResult.codeCounts).map(([code, cnt]) => (
                    <span
                      key={code}
                      className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-mono font-bold border border-indigo-200/60 dark:border-indigo-800/40"
                    >
                      {code}: {cnt}
                    </span>
                  ))}
                </div>
              )}

              {backfillResult.preview.length > 0 && (
                <div className="max-h-36 overflow-y-auto border-t border-slate-100 dark:border-slate-800 pt-2 space-y-1 text-[11px]">
                  {backfillResult.preview.slice(0, 15).map((item) => (
                    <div key={item.leadId} className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-300">
                      <span>
                        <strong className="font-mono text-indigo-600 dark:text-indigo-400">[{item.metaAdCode}]</strong>{" "}
                        {item.nama} (+{item.nomorWa})
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {item.previousSumberLeads} → {item.nextSumberLeads} ({item.sourcesMatched.join(", ")})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Optional Manual Meta Ad Code Tagging Panel (Marketing / Admin / Manager / Owner) */}
      {canUseManualTags && showManualTagPanel && (
        <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/60 space-y-3">
          <datalist id="meta-ad-existing-codes">
            {existingCodes.map((code) => (
              <option key={code} value={code} />
            ))}
          </datalist>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h5 className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" />
                Input / Edit Kode Iklan Manual (Langsung ke Data Prospek)
              </h5>
              <p className="text-[10.5px] text-indigo-800/80 dark:text-indigo-300/80 mt-0.5">
                Periode aktif:{" "}
                <strong className="font-bold">
                  {preset === "all"
                    ? "Semua Tanggal"
                    : `${formatWibDateDisplay(effectiveStart)} – ${formatWibDateDisplay(effectiveEnd)} WIB`}
                </strong>
                . Tidak mengubah status, tanggal masuk, sales PIC, maupun catatan penjualan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowManualTagPanel(false)}
              className="self-start sm:self-center p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
              title="Tutup panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {manualFeedback && (
            <div
              className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                manualFeedback.ok
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                  : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
              }`}
            >
              {manualFeedback.ok ? (
                <CheckCircle className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{manualFeedback.text}</span>
            </div>
          )}

          {/* Tabs & Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSwitchManualTab("untagged")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  manualTab === "untagged"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                Belum Bertag ({untaggedLeads.length})
              </button>
              <button
                type="button"
                onClick={() => handleSwitchManualTab("tagged")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  manualTab === "tagged"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                Sudah Bertag ({taggedLeads.length})
              </button>
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={manualSearch}
                onChange={(e) => setManualSearch(e.target.value)}
                placeholder="Cari nama, WA, proyek, sumber, kode..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
              />
            </div>
          </div>

          {/* Bulk Assign Bar */}
          <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200/70 dark:border-slate-800 flex flex-col gap-2">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="text"
                  list="meta-ad-existing-codes"
                  value={bulkCodeInput}
                  onChange={(e) => setBulkCodeInput(e.target.value)}
                  placeholder="Ketik / pilih kode massal (mis. BRSE, UNJ5)"
                  className="w-full sm:w-64 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono font-bold uppercase text-slate-800 dark:text-slate-100 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
                />
                {bulkCodeInput.trim() && normalizedBulkCode !== bulkCodeInput.trim() && (
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    Disimpan sebagai:{" "}
                    <strong className="font-mono text-indigo-600 dark:text-indigo-400">
                      {normalizedBulkCode || "(tidak valid)"}
                    </strong>
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleBulkApplyManualCode}
                disabled={selectedVisibleCount === 0 || !normalizedBulkCode}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Terapkan ke {selectedVisibleCount} Prospek</span>
              </button>
            </div>
            {existingCodes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-400">Kode aktif:</span>
                {existingCodes.slice(0, 8).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setBulkCodeInput(code)}
                    className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 text-[10px] font-mono font-bold cursor-pointer"
                  >
                    {code}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Leads Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {visibleManualLeads.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {manualTab === "untagged"
                  ? "Semua prospek pada periode ini sudah memiliki kode iklan (atau tidak cocok dengan pencarian)."
                  : "Belum ada prospek bertag kode iklan pada periode ini."}
              </div>
            ) : (
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2 px-3 w-9">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={handleToggleSelectAllVisible}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          aria-label="Pilih semua prospek"
                        />
                      </th>
                      <th className="py-2 px-2.5">Prospek</th>
                      <th className="py-2 px-2.5">Proyek & Sumber</th>
                      <th className="py-2 px-2.5">Status Tag</th>
                      <th className="py-2 px-2.5 w-64">Input Kode Iklan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleManualLeads.map((lead) => {
                      const isSelected = selectedManualLeadIds.includes(lead.id);
                      const draftValue = rowCodeDrafts[lead.id] ?? lead.metaAdCode ?? "";
                      const firstCode = (lead.metaAdCode || "").trim().toUpperCase();
                      const lastCode = (lead.latestMetaAdCode || "").trim().toUpperCase();
                      const isManual = isLeadMetaAdManual(lead);
                      const wibDate = toWibDateString(lead.createdAt);
                      const phoneDisplay = lead.nomorWa || lead.noWhatsapp || "-";

                      return (
                        <tr
                          key={lead.id}
                          className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                            isSelected ? "bg-indigo-50/40 dark:bg-indigo-950/20" : ""
                          }`}
                        >
                          <td className="py-2 px-3 align-middle">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectLead(lead.id)}
                              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              aria-label={`Pilih ${lead.nama}`}
                            />
                          </td>
                          <td className="py-2 px-2.5 align-middle">
                            <div className="font-bold text-slate-800 dark:text-slate-100 leading-tight">
                              {lead.nama || "(Tanpa Nama)"}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono">
                              {phoneDisplay} • {wibDate ? formatWibDateDisplay(wibDate) : "-"}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 align-middle">
                            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-tight">
                              {lead.namaProyek || "-"}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              {lead.sumberLeads || "-"} • {lead.status || "-"}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 align-middle">
                            {firstCode ? (
                              <div className="flex flex-col items-start gap-0.5">
                                <div className="flex items-center gap-1">
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 font-mono font-bold text-[10.5px]">
                                    {firstCode}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                                      isManual
                                        ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/50"
                                        : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/50"
                                    }`}
                                  >
                                    {isManual ? "Manual" : "Otomatis"}
                                  </span>
                                </div>
                                {lastCode && lastCode !== firstCode && (
                                  <span className="text-[9.5px] text-slate-400 font-mono">
                                    Last-touch: {lastCode}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10.5px] text-slate-400 italic">Belum ada tag</span>
                            )}
                          </td>
                          <td className="py-2 px-2.5 align-middle">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                list="meta-ad-existing-codes"
                                value={draftValue}
                                onChange={(e) =>
                                  setRowCodeDrafts((prev) => ({
                                    ...prev,
                                    [lead.id]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleSaveManualRow(lead);
                                  }
                                }}
                                placeholder="Kode..."
                                className="w-28 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono font-bold uppercase text-slate-800 dark:text-slate-100 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveManualRow(lead)}
                                className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                              >
                                Simpan
                              </button>
                              {firstCode && (
                                <button
                                  type="button"
                                  onClick={() => handleClearManualRow(lead)}
                                  className="p-1 rounded border border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                                  title={`Hapus tag [${firstCode}]`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filter Bar: Date Presets (Dynamic WIB) + Custom Date Range + Attribution Switcher */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-end bg-slate-50/80 dark:bg-slate-950/40 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800">
        {/* Preset Buttons */}
        <div className="xl:col-span-5 space-y-1.5">
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Filter Periode Masuk Lead (WIB — Asia/Jakarta)
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectPreset("today")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                preset === "today"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => handleSelectPreset("7d")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                preset === "7d"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              7 Hari Terakhir
            </button>
            <button
              type="button"
              onClick={() => setPreset("custom")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                preset === "custom"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              Rentang Khusus
            </button>
            <button
              type="button"
              onClick={() => handleSelectPreset("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                preset === "all"
                  ? "bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              Semua Tanggal
            </button>
          </div>
        </div>

        {/* Date Pickers */}
        <div className="xl:col-span-4 space-y-1.5">
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Rentang Tanggal Aktif (Inklusif WIB)
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset("custom");
                setStartDate(e.target.value);
              }}
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200"
            />
            <span className="text-xs font-bold text-slate-400">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset("custom");
                setEndDate(e.target.value);
              }}
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200"
            />
          </div>
        </div>

        {/* Attribution Model Switcher */}
        <div className="xl:col-span-3 space-y-1.5">
          <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Model Atribusi Kode Iklan
          </label>
          <div className="flex bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setAttributionMode("first_touch")}
              className={`flex-1 py-1 px-2 rounded-md transition-all cursor-pointer ${
                attributionMode === "first_touch"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
              title="Utama: menggunakan field metaAdCode (kode pertama kali lead masuk)"
            >
              First-Touch
            </button>
            <button
              type="button"
              onClick={() => setAttributionMode("last_touch")}
              className={`flex-1 py-1 px-2 rounded-md transition-all cursor-pointer ${
                attributionMode === "last_touch"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              }`}
              title="Analisis: menggunakan field latestMetaAdCode (kode iklan terakhir yang diklik lead)"
            >
              Last-Touch
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-900/50">
          <div className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">Total Leads Bertag</div>
          <div className="text-xl font-black font-mono text-indigo-900 dark:text-white mt-0.5">
            {report.totals.totalLeads}
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 ml-1.5">
              ({report.totals.validLeads} Valid)
            </span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            {report.rows.length} kode • {report.totals.spam} Spam • {report.totals.suspect} Suspect
          </div>
        </div>

        <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40">
          <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Survei</div>
          <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5">
            {report.totals.survey}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            {report.totals.totalLeads > 0
              ? `${((report.totals.survey / report.totals.totalLeads) * 100).toFixed(1)}% dari leads`
              : "0% dari leads"}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/20 border border-sky-200/60 dark:border-sky-900/40">
          <div className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-400">Booking</div>
          <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5">
            {report.totals.booking}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            {report.totals.totalLeads > 0
              ? `${((report.totals.booking / report.totals.totalLeads) * 100).toFixed(1)}% dari leads`
              : "0% dari leads"}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40">
          <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">Closing</div>
          <div className="text-xl font-black font-mono text-emerald-700 dark:text-emerald-300 mt-0.5">
            {report.totals.closing}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            {report.totals.totalLeads > 0
              ? `${((report.totals.closing / report.totals.totalLeads) * 100).toFixed(1)}% closing rate`
              : "0% closing rate"}
          </div>
        </div>

        <div className="col-span-2 lg:col-span-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-indigo-500" />
            Kode Tertinggi
          </div>
          <div className="text-lg font-black font-mono text-indigo-600 dark:text-indigo-400 mt-0.5 truncate">
            {topWinner ? topWinner.code : "-"}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400">
            {topWinner ? `${topWinner.totalLeads} leads (${topWinner.sharePct}%)` : "Belum ada data"}
          </div>
        </div>
      </div>

      {/* Main Table + Comparison Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Table */}
        <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Tabel Performa per Kode Iklan ({attributionMode === "first_touch" ? "First-Touch: metaAdCode" : "Last-Touch: latestMetaAdCode"})
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              {preset === "all"
                ? "Semua Tanggal"
                : `${formatWibDateDisplay(startDate)} – ${formatWibDateDisplay(endDate)} WIB`}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400 bg-slate-50/50 dark:bg-slate-950/20">
                  <th className="py-2.5 px-3">Kode Iklan</th>
                  <th className="py-2.5 px-3 text-center">Total (Gross)</th>
                  <th className="py-2.5 px-3 text-center">Spam</th>
                  <th className="py-2.5 px-3 text-center">Suspect</th>
                  <th className="py-2.5 px-3 text-center">Valid (Net)</th>
                  <th className="py-2.5 px-3 text-center">Kontribusi</th>
                  <th className="py-2.5 px-3 text-center">Survei</th>
                  <th className="py-2.5 px-3 text-center">Booking</th>
                  <th className="py-2.5 px-3 text-center">Closing</th>
                  <th className="py-2.5 px-3 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.rows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 px-4 text-center text-xs text-slate-400 italic">
                      Belum ada leads bertag <code className="font-mono">[META:KODE]</code> pada periode ini.
                      {canRunBackfill && " Gunakan tombol 'Backfill Data Historis' di atas untuk memindai leads lama (DRY RUN)."}
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row) => (
                    <tr
                      key={row.code}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono font-black text-indigo-700 dark:text-indigo-300">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60">
                          {row.code}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="font-mono font-black text-slate-900 dark:text-white text-sm">
                          {row.totalLeads}
                        </div>
                        {row.todayLeads > 0 && (
                          <div className="text-[9.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                            +{row.todayLeads} hari ini
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-rose-600 dark:text-rose-400">
                        {row.spam}
                        <span className="block text-[9px] text-slate-400 font-normal">
                          {row.totalLeads > 0 ? `${((row.spam / row.totalLeads) * 100).toFixed(0)}%` : "0%"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-sky-600 dark:text-sky-400">
                        {row.suspect}
                        <span className="block text-[9px] text-slate-400 font-normal">
                          {row.totalLeads > 0 ? `${((row.suspect / row.totalLeads) * 100).toFixed(0)}%` : "0%"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-black text-emerald-700 dark:text-emerald-400">
                        {row.validLeads}
                        <span className="block text-[9px] text-slate-400 font-normal">
                          {row.validRatePct}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="font-mono font-bold text-slate-700 dark:text-slate-300">
                          {row.sharePct}%
                        </div>
                        <div className="w-16 mx-auto mt-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-500 rounded-full"
                            style={{ width: `${Math.min(100, row.sharePct)}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-amber-700 dark:text-amber-400">
                        {row.survey}
                        <span className="block text-[9px] text-slate-400 font-normal">
                          {row.surveyRatePct}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-sky-700 dark:text-sky-400">
                        {row.booking}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-black text-emerald-600 dark:text-emerald-400">
                        {row.closing}
                        <span className="block text-[9px] text-slate-400 font-normal">
                          {row.closingRatePct}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDrillDown({
                              title: `Leads Kode Iklan [META:${row.code}] (${row.totalLeads} Lead Unik)`,
                              subtitle: `Atribusi ${attributionMode === "first_touch" ? "First-Touch (metaAdCode)" : "Last-Touch (latestMetaAdCode)"} • Periode ${preset === "all" ? "Semua Tanggal" : `${startDate} s/d ${endDate} WIB`}`,
                              leadsList: row.leads,
                            })
                          }
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Lihat</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {report.rows.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-100/90 dark:bg-slate-800/80 border-t-2 border-slate-200 dark:border-slate-700 font-black text-slate-900 dark:text-white">
                    <td className="py-2.5 px-3 uppercase text-[11px]">TOTAL</td>
                    <td className="py-2.5 px-3 text-center font-mono text-sm">{report.totals.totalLeads}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-rose-600 dark:text-rose-400">{report.totals.spam}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-sky-600 dark:text-sky-400">{report.totals.suspect}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-emerald-700 dark:text-emerald-300">{report.totals.validLeads}</td>
                    <td className="py-2.5 px-3 text-center font-mono">100%</td>
                    <td className="py-2.5 px-3 text-center font-mono text-amber-700 dark:text-amber-300">
                      {report.totals.survey}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-sky-700 dark:text-sky-300">
                      {report.totals.booking}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-emerald-700 dark:text-emerald-300">
                      {report.totals.closing}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[10px] text-slate-400 font-mono">
                      {report.rows.length} kode
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Comparison Bar Chart */}
        <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/50 dark:bg-slate-950/30 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Perbandingan Performa Antar Kode Iklan
              </h5>
              <p className="text-[10px] text-slate-500">
                Leads vs Survei vs Booking vs Closing per kode iklan aktif
              </p>
            </div>
            {report.multiTouchLeadCount > 0 && (
              <span
                className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-[10px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1"
                title="Jumlah lead unik yang pernah masuk lewat lebih dari satu kode iklan (First-Touch berbeda dengan Last-Touch)"
              >
                <Layers className="w-3 h-3" />
                {report.multiTouchLeadCount} Multi-Touch
              </span>
            )}
          </div>

          <div className="h-60 w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                  <XAxis dataKey="code" tick={{ fontSize: 10, fontWeight: 700 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: "10px" }} />
                  <Bar dataKey="Leads" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Survei" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Booking" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Closing" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                Grafik perbandingan muncul otomatis setelah ada leads bertag [META:KODE].
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Methodology & Transparency Footnote (Rule F.6) */}
      <div className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800 text-[10.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
        <Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
        <div>
          <strong className="text-slate-700 dark:text-slate-200">Catatan Metodologi Perhitungan:</strong>{" "}
          Filter periode tanggal mengacu pada <strong>tanggal masuk lead</strong> (<code>createdAt</code>, zona waktu WIB Asia/Jakarta secara inklusif).
          Status <strong>Survei</strong>, <strong>Booking</strong>, dan <strong>Closing</strong> mencerminkan <strong>status pipeline lead saat laporan dibuat</strong>.
          Setiap nomor WhatsApp dihitung sebagai <strong>1 lead unik</strong> menggunakan field terstruktur <code>metaAdCode</code> (First-Touch utama) dan <code>latestMetaAdCode</code> (Last-Touch analisis) — bukan pencarian teks bebas.
        </div>
      </div>
    </div>
  );
};

export const MetaAdsCodePerformanceSection = React.memo(MetaAdsCodePerformanceSectionInner);
