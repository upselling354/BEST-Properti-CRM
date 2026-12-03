import React, { useState } from "react";
import { 
  FileText, 
  Plus, 
  Search, 
  Filter, 
  Download, 
  Printer, 
  Share2, 
  CheckCircle, 
  Clock, 
  AlertCircle, 
  Sparkles, 
  Layers, 
  ShieldCheck, 
  Lock, 
  RefreshCw,
  Eye,
  FileCheck,
  Building2,
  UserCheck
} from "lucide-react";
import { useCRM } from "../../context/CRMContext";
import { DocumentTemplate, GeneratedDocument, DocumentCategory, ApprovalStatus } from "../../types/document";
import { initialDocumentTemplates } from "../../data/documentTemplates";
import { initialGeneratedDocuments } from "../../utils/documentEngine";
import { DocumentGeneratorModal } from "./DocumentGeneratorModal";
import { DocumentDetailModal } from "./DocumentDetailModal";
import { TemplateEditorModal } from "./TemplateEditorModal";
import { formatRupiah } from "../../utils/terbilang";

export const DocumentAutomationView: React.FC = () => {
  const { leads, projects, currentUser } = useCRM();

  // State
  const [templates, setTemplates] = useState<DocumentTemplate[]>(initialDocumentTemplates);
  const [generatedDocs, setGeneratedDocs] = useState<GeneratedDocument[]>(initialGeneratedDocuments);
  
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<"archive" | "templates" | "approval" | "ai_checker">("archive");

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("ALL");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("ALL");

  // Modals state
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [selectedDocForDetail, setSelectedDocForDetail] = useState<GeneratedDocument | null>(null);
  const [selectedTemplateForEdit, setSelectedTemplateForEdit] = useState<DocumentTemplate | null>(null);
  const [isTemplateEditorOpen, setIsTemplateEditorOpen] = useState(false);

  // Handlers
  const handleSaveGeneratedDoc = (newDoc: GeneratedDocument) => {
    setGeneratedDocs((prev) => [newDoc, ...prev]);
  };

  const handleUpdateGeneratedDoc = (updatedDoc: GeneratedDocument) => {
    setGeneratedDocs((prev) =>
      prev.map((d) => (d.id === updatedDoc.id ? updatedDoc : d))
    );
    setSelectedDocForDetail(updatedDoc);
  };

  const handleSaveTemplate = (savedTemplate: DocumentTemplate) => {
    setTemplates((prev) => {
      const exists = prev.some((t) => t.id === savedTemplate.id);
      if (exists) {
        return prev.map((t) => (t.id === savedTemplate.id ? savedTemplate : t));
      }
      return [...prev, savedTemplate];
    });
  };

  // Filtered documents list
  const filteredDocs = generatedDocs.filter((doc) => {
    const matchesSearch =
      doc.leadName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.docNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.unitBlock.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory =
      selectedCategoryFilter === "ALL" || doc.category === selectedCategoryFilter;

    const matchesStatus =
      selectedStatusFilter === "ALL" || doc.approvalStatus === selectedStatusFilter;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  // Calculate Metrics
  const totalCreated = generatedDocs.length;
  const pendingApproval = generatedDocs.filter((d) => d.approvalStatus === "Pending Manager Approval").length;
  const totalApproved = generatedDocs.filter((d) => d.approvalStatus === "Approved").length;
  const activeTemplates = templates.filter((t) => t.isActive).length;

  return (
    <div className="space-y-6">
      
      {/* Top Banner Header */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-xl border border-slate-800 relative overflow-hidden">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-pink-500/20 text-pink-300 text-[10px] font-bold font-mono border border-pink-500/30">
                BEST DOCUMENT AUTOMATION ENGINE
              </span>
              <span className="text-xs text-slate-400 font-semibold">• Auto-Populate & Versioning</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
              Document Automation System
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              Buat Kwitansi, Surat Pesanan Rumah (SPKB), SKJB 8-Pasal, dan Surat Pernyataan KPR secara otomatis dari data CRM tanpa perlu mengetik ulang data konsumen.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsGeneratorOpen(true)}
              className="px-5 py-2.5 bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 text-white font-bold text-xs rounded-xl shadow-lg hover:shadow-pink-500/25 transition-all cursor-pointer flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Generate Dokumen Baru</span>
            </button>
          </div>
        </div>
      </div>

      {/* Metric Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Total Dokumen Dibuat</span>
            <FileText className="w-4 h-4 text-pink-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white">{totalCreated}</p>
          <p className="text-[10px] text-slate-400">Terdaftar di arsip BEST CRM</p>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Pending Approval</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-400">{pendingApproval}</p>
          <p className="text-[10px] text-slate-400">Menunggu verifikasi manager</p>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Dokumen Disetujui</span>
            <CheckCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{totalApproved}</p>
          <p className="text-[10px] text-slate-400">Tersertifikasi digital & locked</p>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Template Aktif</span>
            <Layers className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400">{activeTemplates}</p>
          <p className="text-[10px] text-slate-400">UTJ, SPKB, SKJB & KPR</p>
        </div>

      </div>

      {/* Main Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex bg-slate-100 dark:bg-slate-850 p-1 rounded-xl text-xs font-bold">
          <button
            onClick={() => setActiveTab("archive")}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === "archive"
                ? "bg-white dark:bg-slate-900 text-pink-600 dark:text-pink-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Arsip Dokumen Konsumen ({generatedDocs.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("templates")}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === "templates"
                ? "bg-white dark:bg-slate-900 text-pink-600 dark:text-pink-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Master Template & Versioning ({templates.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("approval")}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === "approval"
                ? "bg-white dark:bg-slate-900 text-pink-600 dark:text-pink-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-amber-500" />
            <span>Approval Queue ({pendingApproval})</span>
          </button>

          <button
            onClick={() => setActiveTab("ai_checker")}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === "ai_checker"
                ? "bg-white dark:bg-slate-900 text-pink-600 dark:text-pink-400 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-pink-500" />
            <span>AI Document Validator</span>
          </button>
        </div>
      </div>

      {/* TAB 1: ARCHIVE & RIWAYAT DOKUMEN */}
      {activeTab === "archive" && (
        <div className="space-y-4">
          
          {/* Search & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama konsumen, nomor dokumen, atau blok unit..."
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedCategoryFilter}
                onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold outline-none"
              >
                <option value="ALL">Semua Jenis Dokumen</option>
                <option value="Tanda Terima">Tanda Terima UTJ</option>
                <option value="Kuitansi">Kuitansi</option>
                <option value="SPKB / SPR">SPKB / SPR</option>
                <option value="SKJB">SKJB</option>
                <option value="Pernyataan KPR">Pernyataan KPR</option>
              </select>

              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold outline-none"
              >
                <option value="ALL">Semua Status Approval</option>
                <option value="Approved">Approved</option>
                <option value="Pending Manager Approval">Pending Approval</option>
                <option value="Draft">Draft</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
          </div>

          {/* Table list of documents */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <th className="p-3">No. Dokumen</th>
                    <th className="p-3">Jenis & Kode</th>
                    <th className="p-3">Konsumen</th>
                    <th className="p-3">Proyek & Unit</th>
                    <th className="p-3 text-right">Nominal (Rp)</th>
                    <th className="p-3 text-center">Status Approval</th>
                    <th className="p-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDocs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400 italic">
                        Tidak ada dokumen yang sesuai dengan kriteria pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredDocs.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="p-3 font-mono font-bold text-pink-600 dark:text-pink-400">
                          {doc.docNumber}
                        </td>
                        <td className="p-3 font-semibold text-slate-800 dark:text-slate-200">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-mono text-[9px] rounded font-bold">
                              {doc.templateCode}
                            </span>
                            <span>{doc.templateTitle}</span>
                          </div>
                        </td>
                        <td className="p-3 font-bold text-slate-900 dark:text-white">
                          <div>{doc.leadName}</div>
                          <div className="text-[10px] text-slate-400 font-normal font-mono">{doc.leadPhone}</div>
                        </td>
                        <td className="p-3 text-slate-700 dark:text-slate-300">
                          <div className="font-semibold">{doc.projectName}</div>
                          <div className="text-[10px] text-slate-400">{doc.unitBlock}</div>
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {formatRupiah(doc.amount)}
                        </td>
                        <td className="p-3 text-center">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                            doc.approvalStatus === "Approved"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                              : doc.approvalStatus === "Rejected"
                              ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          }`}>
                            {doc.approvalStatus === "Approved" && <CheckCircle className="w-3 h-3" />}
                            {doc.approvalStatus}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => setSelectedDocForDetail(doc)}
                              className="p-1.5 text-slate-600 hover:text-pink-600 dark:text-slate-300 dark:hover:text-pink-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                              title="Lihat Detail & TTD"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                const text = encodeURIComponent(`Dokumen ${doc.templateTitle} - ${doc.docNumber} untuk Bpk/Ibu ${doc.leadName}`);
                                window.open(`https://wa.me/${doc.leadPhone.replace(/\D/g, "")}?text=${text}`, "_blank", "noopener,noreferrer");
                              }}
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950 rounded-lg cursor-pointer"
                              title="Kirim ke WA"
                            >
                              <Share2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MASTER TEMPLATE & VERSIONING */}
      {activeTab === "templates" && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Master Template Dokumen Transaksi & Legal</h3>
              <p className="text-xs text-slate-500">Kelola versi template (v1.0, v2.0 Syariah, KPR, Cash) dan format penomoran</p>
            </div>
            <button
              onClick={() => {
                setSelectedTemplateForEdit(null);
                setIsTemplateEditorOpen(true);
              }}
              className="px-4 py-2 bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs rounded-xl cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" /> Tambah Template
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:border-pink-500/50 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-xs font-black px-2.5 py-0.5 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded">
                      {tpl.code}
                    </span>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 bg-pink-50 dark:bg-pink-950 text-pink-600 dark:text-pink-300 rounded-full border border-pink-200 dark:border-pink-800">
                      {tpl.version}
                    </span>
                  </div>

                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">{tpl.title}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-3">{tpl.description}</p>
                  
                  <div className="mt-3 p-2 bg-slate-50 dark:bg-slate-800 rounded-xl text-[10px] font-mono text-slate-600 dark:text-slate-300">
                    Pattern: {tpl.autoNumberFormat}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">
                    {tpl.placeholders.length} Placeholder fields
                  </span>
                  <button
                    onClick={() => {
                      setSelectedTemplateForEdit(tpl);
                      setIsTemplateEditorOpen(true);
                    }}
                    className="text-xs font-bold text-pink-600 dark:text-pink-400 hover:underline cursor-pointer"
                  >
                    Edit Template →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: APPROVAL QUEUE */}
      {activeTab === "approval" && (
        <div className="space-y-4">
          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 p-4 rounded-2xl text-xs text-amber-900 dark:text-amber-200">
            <h3 className="font-bold text-sm flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-600" /> Approval Queue Manager & Direksi
            </h3>
            <p className="mt-0.5">
              Dokumen yang dibuat oleh sales memerlukan persetujuan dari Manager atau Direktur sebelum dikirim resmi ke konsumen.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {generatedDocs
              .filter((d) => d.approvalStatus === "Pending Manager Approval")
              .map((doc) => (
                <div
                  key={doc.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-xs space-y-3"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="font-mono text-xs font-bold text-pink-600">{doc.docNumber}</span>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">{doc.templateTitle}</h4>
                      <p className="text-xs text-slate-500">Pemesan: <span className="font-semibold">{doc.leadName}</span> ({doc.unitBlock})</p>
                    </div>
                    <span className="px-2.5 py-1 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold text-[10px] rounded-full">
                      Pending Manager
                    </span>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl flex justify-between text-xs">
                    <span>Nominal Dokumen:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{formatRupiah(doc.amount)}</span>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      onClick={() => setSelectedDocForDetail(doc)}
                      className="w-full py-2 bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-4 h-4" /> Review & Approve Dokumen
                    </button>
                  </div>
                </div>
              ))}
            {generatedDocs.filter((d) => d.approvalStatus === "Pending Manager Approval").length === 0 && (
              <div className="col-span-2 p-8 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 italic">
                Semua dokumen telah diverifikasi dan tidak ada dokumen pending saat ini.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: AI DOCUMENT CHECKER */}
      {activeTab === "ai_checker" && (
        <div className="space-y-4">
          <div className="p-5 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-pink-400 font-bold text-sm">
              <Sparkles className="w-5 h-5" />
              <span>AI Document Pre-Flight Validator Rules</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Engine AI memeriksa setiap dokumen sebelum dicetak untuk mencegah human error, seperti:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
              <div className="p-3 bg-slate-800 rounded-xl border border-slate-700">
                <p className="font-bold text-pink-300">1. Validasi NIK 16 Digit</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Memastikan NIK KTP diisi lengkap 16 digit sebelum penandatanganan SPKB/SKJB.</p>
              </div>
              <div className="p-3 bg-slate-800 rounded-xl border border-slate-700">
                <p className="font-bold text-emerald-300">2. Validasi Harga vs Pricelist</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Mendeteksi jika diskon promo melebihi toleransi harga proyek.</p>
              </div>
              <div className="p-3 bg-slate-800 rounded-xl border border-slate-700">
                <p className="font-bold text-amber-300">3. Validasi Syarat UTJ & DP</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Memastikan nominal UTJ minimal Rp 5jt & rincian pembayaran seimbang.</p>
              </div>
              <div className="p-3 bg-slate-800 rounded-xl border border-slate-700">
                <p className="font-bold text-indigo-300">4. Pencegahan Nomor Duplikat</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Sistem penomoran otomatis terintegrasi database untuk mencegah nomor ganda.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      <DocumentGeneratorModal
        isOpen={isGeneratorOpen}
        onClose={() => setIsGeneratorOpen(false)}
        templates={templates}
        leads={leads}
        projects={projects}
        onSaveDocument={handleSaveGeneratedDoc}
        existingDocsCount={generatedDocs.length}
        currentUserName={currentUser?.name || "Admin"}
        currentUserId={currentUser?.id || "user-1"}
      />

      <DocumentDetailModal
        isOpen={selectedDocForDetail !== null}
        onClose={() => setSelectedDocForDetail(null)}
        document={selectedDocForDetail}
        currentRole={currentUser?.role || "Manager"}
        currentUserName={currentUser?.name || "Admin"}
        onUpdateDocument={handleUpdateGeneratedDoc}
      />

      <TemplateEditorModal
        isOpen={isTemplateEditorOpen}
        onClose={() => setIsTemplateEditorOpen(false)}
        template={selectedTemplateForEdit}
        onSaveTemplate={handleSaveTemplate}
      />

    </div>
  );
};
