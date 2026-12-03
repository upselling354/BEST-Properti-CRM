import React, { useState, useEffect } from "react";
import { X, CheckCircle, AlertTriangle, AlertCircle, FileText, Send, Printer, Download, Sparkles, RefreshCw, UserCheck, ShieldCheck } from "lucide-react";
import { DocumentTemplate, GeneratedDocument, AIValidationResult } from "../../types/document";
import { Lead, PropertyProject } from "../../types";
import { buildPlaceholderMapFromLead, renderDocumentContent, validateDocumentData, generateDocNumber, sanitizeDocumentHtml } from "../../utils/documentEngine";
import { terbilang, formatRupiah } from "../../utils/terbilang";

interface DocumentGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  templates: DocumentTemplate[];
  leads: Lead[];
  projects: PropertyProject[];
  initialLead?: Lead | null;
  onSaveDocument: (doc: GeneratedDocument) => void;
  existingDocsCount: number;
  currentUserName: string;
  currentUserId: string;
}

export const DocumentGeneratorModal: React.FC<DocumentGeneratorModalProps> = ({
  isOpen,
  onClose,
  templates,
  leads,
  projects,
  initialLead = null,
  onSaveDocument,
  existingDocsCount,
  currentUserName,
  currentUserId
}) => {
  if (!isOpen) return null;

  // Selected state
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate>(templates[0] || null);
  
  // Filter leads: Default to "Booking" (and "Closing") status leads only
  const [onlyBookingFilter, setOnlyBookingFilter] = useState<boolean>(true);

  const filteredLeads = leads.filter((l) => {
    if (onlyBookingFilter) {
      return l.status === "Booking" || l.status === "Closing";
    }
    return true;
  });

  const initialLeadId = initialLead?.id || (filteredLeads[0]?.id || leads[0]?.id || "");
  const [selectedLeadId, setSelectedLeadId] = useState<string>(initialLeadId);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id || "");

  // Auto sync selected lead if current selected lead is not in filtered list
  useEffect(() => {
    if (filteredLeads.length > 0 && !filteredLeads.some((l) => l.id === selectedLeadId)) {
      setSelectedLeadId(filteredLeads[0].id);
    }
  }, [onlyBookingFilter, filteredLeads]);

  // Form values state
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [activeStep, setActiveStep] = useState<"setup" | "edit" | "preview">("setup");
  const [validationResult, setValidationResult] = useState<AIValidationResult | null>(null);

  const selectedLead = leads.find((l) => l.id === selectedLeadId) || initialLead || null;
  const selectedProject = projects.find((p) => p.id === selectedProjectId) || projects[0] || null;

  // Sync placeholders when template or lead changes
  useEffect(() => {
    if (selectedTemplate) {
      const generatedDocNum = generateDocNumber(selectedTemplate, existingDocsCount);
      const initialMap = buildPlaceholderMapFromLead(selectedLead || undefined, selectedProject || undefined, {
        no_dokumen: generatedDocNum
      });
      setFormValues(initialMap);
    }
  }, [selectedTemplate, selectedLeadId, selectedProjectId]);

  // Run AI Validation on form values change
  useEffect(() => {
    if (selectedTemplate && formValues) {
      const res = validateDocumentData(selectedTemplate, formValues, selectedProject || undefined);
      setValidationResult(res);
    }
  }, [formValues, selectedTemplate]);

  const handleInputChange = (key: string, value: any) => {
    const updated = { ...formValues, [key]: value };

    // Auto calculate dependent fields
    if (key === "harga_resmi" || key === "diskon_rp") {
      const hResmi = Number(String(updated.harga_resmi || 0).replace(/\D/g, ""));
      const diskon = Number(String(updated.diskon_rp || 0).replace(/\D/g, ""));
      const hDeal = Math.max(0, hResmi - diskon);
      updated.harga_setelah_diskon = hDeal;
      updated.terbilang_harga = terbilang(hDeal);
    }

    if (key === "uang_jumlah_rp" || key === "amount") {
      const amt = Number(String(value).replace(/\D/g, ""));
      updated.terbilang_uang = terbilang(amt);
    }

    setFormValues(updated);
  };

  const handleGenerateAndSave = (submitForApproval: boolean) => {
    if (!selectedTemplate) return;

    const renderedHtml = renderDocumentContent(selectedTemplate.defaultContentHtml, formValues);
    const amountVal = Number(String(formValues.uang_jumlah_rp || formValues.harga_setelah_diskon || 5000000).replace(/\D/g, ""));

    const newDoc: GeneratedDocument = {
      id: `doc-${Date.now()}`,
      docNumber: formValues.no_dokumen || generateDocNumber(selectedTemplate, existingDocsCount),
      templateId: selectedTemplate.id,
      templateCode: selectedTemplate.code,
      templateTitle: selectedTemplate.title,
      category: selectedTemplate.category,
      version: selectedTemplate.version,
      leadId: selectedLead?.id || "custom-lead",
      leadName: formValues.nama_konsumen || "Konsumen",
      leadPhone: formValues.no_telp_hp || "",
      leadEmail: formValues.email_konsumen || "",
      projectName: formValues.nama_proyek || selectedProject?.name || "Arcadia Townhouse Cimahi",
      unitBlock: formValues.unit_blok || "Blok A No. 01",
      unitType: formValues.type_luas_bangunan ? `Type ${formValues.type_luas_bangunan}` : undefined,
      amount: amountVal,
      pembayaranType: selectedLead?.pembayaran || "KPR",
      placeholderValues: formValues,
      renderedContentHtml: renderedHtml,
      approvalStatus: submitForApproval ? "Pending Manager Approval" : "Draft",
      approvalHistory: [
        {
          id: `app-${Date.now()}`,
          role: "Sales / Creator",
          userName: currentUserName,
          status: "Approved",
          date: new Date().toLocaleString("id-ID"),
          note: submitForApproval ? "Diajukan untuk verifikasi manager" : "Dibuat sebagai draft"
        }
      ],
      signature: {
        isLocked: false,
        consumerSigned: false,
        directorSigned: false
      },
      aiValidation: validationResult || {
        isPassed: true,
        score: 100,
        errors: [],
        warnings: [],
        suggestions: [],
        checkedAt: new Date().toISOString()
      },
      createdByUserId: currentUserId,
      createdByUserName: currentUserName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      pdfGenerated: true
    };

    onSaveDocument(newDoc);
    onClose();
  };

  const renderedPreviewHtml = selectedTemplate
    ? sanitizeDocumentHtml(renderDocumentContent(selectedTemplate.defaultContentHtml, formValues))
    : "";

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-pink-100 dark:bg-pink-900/40 text-pink-600 dark:text-pink-400 rounded-xl">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Otomatisasi Document Generator
                <span className="text-xs px-2 py-0.5 bg-pink-50 dark:bg-pink-950/60 text-pink-600 dark:text-pink-300 font-mono font-bold rounded-full border border-pink-200 dark:border-pink-800">
                  {selectedTemplate?.code || "DOC"}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generate Surat Pesanan, Kuitansi & SKJB otomatis tanpa ketik ulang data
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Step Tabs */}
            <div className="hidden sm:flex bg-slate-200 dark:bg-slate-800 p-1 rounded-lg text-xs font-semibold">
              <button
                onClick={() => setActiveStep("setup")}
                className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                  activeStep === "setup" ? "bg-white dark:bg-slate-900 text-pink-600 shadow-xs" : "text-slate-600 dark:text-slate-400"
                }`}
              >
                1. Pilih Template & Konsumen
              </button>
              <button
                onClick={() => setActiveStep("edit")}
                className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                  activeStep === "edit" ? "bg-white dark:bg-slate-900 text-pink-600 shadow-xs" : "text-slate-600 dark:text-slate-400"
                }`}
              >
                2. Input Data & AI Check
              </button>
              <button
                onClick={() => setActiveStep("preview")}
                className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                  activeStep === "preview" ? "bg-white dark:bg-slate-900 text-pink-600 shadow-xs" : "text-slate-600 dark:text-slate-400"
                }`}
              >
                3. Live Preview Dokumen
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* STEP 1: SETUP (Template & Lead Selection) */}
          {activeStep === "setup" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Template Picker */}
              <div className="lg:col-span-7 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-pink-500" />
                  Pilih Template Dokumen
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      onClick={() => setSelectedTemplate(tpl)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                        selectedTemplate?.id === tpl.id
                          ? "border-pink-500 bg-pink-50/50 dark:bg-pink-950/20 ring-2 ring-pink-500/20 shadow-sm"
                          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-mono text-xs font-black px-2 py-0.5 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded">
                            {tpl.code}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-full font-medium">
                            {tpl.category}
                          </span>
                        </div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1">{tpl.title}</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{tpl.description}</p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800/60 flex justify-between items-center text-[10px] text-slate-400">
                        <span>Format: {tpl.autoNumberFormat}</span>
                        <span className="font-semibold text-pink-600 dark:text-pink-400">{tpl.version}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lead & Project Picker */}
              <div className="lg:col-span-5 space-y-4 bg-slate-50 dark:bg-slate-850/50 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-pink-500" />
                  Hubungkan dengan Data Konsumen
                </h3>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pilih Proyek Property
                  </label>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-medium focus:ring-2 focus:ring-pink-500 outline-none"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.location})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      Pilih Prospek / Konsumen CRM
                      {onlyBookingFilter && (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300 rounded-full border border-pink-200 dark:border-pink-800">
                          Khusus Booking
                        </span>
                      )}
                    </label>
                    <button
                      type="button"
                      onClick={() => setOnlyBookingFilter(!onlyBookingFilter)}
                      className="text-[11px] font-medium text-pink-600 dark:text-pink-400 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      {onlyBookingFilter ? "Tampilkan Semua Prospek" : "Filter Hanya Status Booking"}
                    </button>
                  </div>

                  <select
                    value={selectedLeadId}
                    onChange={(e) => setSelectedLeadId(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-pink-500 outline-none"
                  >
                    {filteredLeads.length === 0 ? (
                      <option value="">-- Tidak ada prospek berpembayaran/status Booking --</option>
                    ) : (
                      filteredLeads.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.nama} - {l.namaProyek} ({l.pembayaran} | {l.status})
                        </option>
                      ))
                    )}
                  </select>

                  {onlyBookingFilter && filteredLeads.length > 0 && (
                    <p className="text-[10.5px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium flex items-center gap-1">
                      <CheckCircle className="w-3 h-3" />
                      Menampilkan {filteredLeads.length} prospek berpembayaran dengan status Booking / UTJ.
                    </p>
                  )}
                  {onlyBookingFilter && filteredLeads.length === 0 && (
                    <p className="text-[10.5px] text-amber-600 dark:text-amber-400 mt-1 font-medium flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Belum ada prospek ber-status Booking. Klik tombol "Tampilkan Semua Prospek" di kanan atas jika ingin memilih lead lain.
                    </p>
                  )}
                </div>

                {/* Selected Lead Summary Card */}
                {selectedLead && (
                  <div className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2 text-xs">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white text-sm">{selectedLead.nama}</p>
                        <p className="text-slate-500 font-mono">{selectedLead.nomorWa}</p>
                      </div>
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold text-[10px] rounded-full">
                        {selectedLead.status}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                      <div>Pekerjaan: <span className="font-semibold">{selectedLead.pekerjaan || "-"}</span></div>
                      <div>Skema: <span className="font-semibold text-indigo-600 dark:text-indigo-400">{selectedLead.pembayaran}</span></div>
                      <div className="col-span-2">Domisili: <span className="font-semibold">{selectedLead.domisili}</span></div>
                    </div>
                  </div>
                )}

                <button
                  onClick={() => setActiveStep("edit")}
                  className="w-full py-2.5 bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 mt-4"
                >
                  Lanjut Edit Placeholder Data →
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: EDIT PLACEHOLDERS & AI VALIDATOR */}
          {activeStep === "edit" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Form Input Placeholder Fields */}
              <div className="lg:col-span-8 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-pink-500" />
                    Field Placeholders ({selectedTemplate?.code})
                  </h3>
                  <button
                    onClick={() => {
                      if (selectedTemplate) {
                        const regenerated = buildPlaceholderMapFromLead(selectedLead || undefined, selectedProject || undefined);
                        setFormValues(regenerated);
                      }
                    }}
                    className="text-xs text-pink-600 dark:text-pink-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reset Data CRM
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-850/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 max-h-[500px] overflow-y-auto">
                  
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Nomor Dokumen Auto
                    </label>
                    <input
                      type="text"
                      value={formValues.no_dokumen || ""}
                      onChange={(e) => handleInputChange("no_dokumen", e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono font-bold text-pink-600"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Nama Konsumen / Pemesan
                    </label>
                    <input
                      type="text"
                      value={formValues.nama_konsumen || ""}
                      onChange={(e) => handleInputChange("nama_konsumen", e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Nomor KTP / NIK (16 Digit)
                    </label>
                    <input
                      type="text"
                      value={formValues.no_ktp || ""}
                      onChange={(e) => handleInputChange("no_ktp", e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      No. WhatsApp / HP
                    </label>
                    <input
                      type="text"
                      value={formValues.no_telp_hp || ""}
                      onChange={(e) => handleInputChange("no_telp_hp", e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Unit Blok & Kavling
                    </label>
                    <input
                      type="text"
                      value={formValues.unit_blok || ""}
                      onChange={(e) => handleInputChange("unit_blok", e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Type / Luas Bangunan (m²)
                    </label>
                    <input
                      type="text"
                      value={formValues.type_luas_bangunan || ""}
                      onChange={(e) => handleInputChange("type_luas_bangunan", e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                    />
                  </div>

                  {/* Financial Inputs */}
                  {selectedTemplate?.category === "SPKB / SPR" && (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                          Harga Resmi Pricelist (Rp)
                        </label>
                        <input
                          type="number"
                          value={formValues.harga_resmi || 700000000}
                          onChange={(e) => handleInputChange("harga_resmi", Number(e.target.value))}
                          className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                          Diskon Promo (Rp)
                        </label>
                        <input
                          type="number"
                          value={formValues.diskon_rp || 0}
                          onChange={(e) => handleInputChange("diskon_rp", Number(e.target.value))}
                          className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono text-red-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                          Harga Deal Setelah Diskon
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={formatRupiah(formValues.harga_setelah_diskon || 700000000)}
                          className="w-full px-3 py-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono font-bold text-emerald-600"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                          Booking Fee / UTJ (Rp)
                        </label>
                        <input
                          type="number"
                          value={formValues.uang_tanda_jadi || 5000000}
                          onChange={(e) => handleInputChange("uang_tanda_jadi", Number(e.target.value))}
                          className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono"
                        />
                      </div>
                    </>
                  )}

                  {(selectedTemplate?.category === "Tanda Terima" || selectedTemplate?.category === "Kuitansi") && (
                    <div className="col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                        Nominal Pembayaran Diterima (Rp)
                      </label>
                      <input
                        type="number"
                        value={formValues.uang_jumlah_rp || 5000000}
                        onChange={(e) => handleInputChange("uang_jumlah_rp", Number(e.target.value))}
                        className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-mono font-bold text-pink-600"
                      />
                      <p className="text-[10px] italic text-slate-500 mt-1">
                        Terbilang: {formValues.terbilang_uang}
                      </p>
                    </div>
                  )}

                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Catatan / Keterangan Khusus
                    </label>
                    <textarea
                      rows={2}
                      value={formValues.catatan_khusus || ""}
                      onChange={(e) => handleInputChange("catatan_khusus", e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                      placeholder="Misal: Sudah termasuk retensi 60 hari & promo AC 1/2 PK"
                    />
                  </div>

                </div>

                <div className="flex justify-between items-center pt-2">
                  <button
                    onClick={() => setActiveStep("setup")}
                    className="px-4 py-2 border border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                  >
                    ← Kembali
                  </button>
                  <button
                    onClick={() => setActiveStep("preview")}
                    className="px-5 py-2.5 bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2"
                  >
                    Lihat Preview Dokumen →
                  </button>
                </div>
              </div>

              {/* AI Document Validator Panel */}
              <div className="lg:col-span-4 space-y-4">
                <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-pink-400" />
                      <span className="font-bold text-xs uppercase tracking-wider">AI Document Checker</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                      (validationResult?.score || 0) >= 80 ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"
                    }`}>
                      Score: {validationResult?.score || 0}/100
                    </span>
                  </div>

                  {/* Errors */}
                  {validationResult?.errors && validationResult.errors.length > 0 && (
                    <div className="p-2.5 bg-red-950/60 border border-red-800/80 rounded-xl space-y-1">
                      <div className="flex items-center gap-1.5 text-red-400 font-bold text-xs">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>Critical Error ({validationResult.errors.length}):</span>
                      </div>
                      <ul className="list-disc pl-4 text-[11px] text-red-200 space-y-0.5">
                        {validationResult.errors.map((err, idx) => (
                          <li key={idx}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Warnings */}
                  {validationResult?.warnings && validationResult.warnings.length > 0 && (
                    <div className="p-2.5 bg-amber-950/60 border border-amber-800/80 rounded-xl space-y-1">
                      <div className="flex items-center gap-1.5 text-amber-400 font-bold text-xs">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Peringatan Data ({validationResult.warnings.length}):</span>
                      </div>
                      <ul className="list-disc pl-4 text-[11px] text-amber-200 space-y-0.5">
                        {validationResult.warnings.map((warn, idx) => (
                          <li key={idx}>{warn}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Suggestions */}
                  {validationResult?.suggestions && validationResult.suggestions.length > 0 && (
                    <div className="p-2.5 bg-emerald-950/60 border border-emerald-800/80 rounded-xl space-y-1">
                      <div className="flex items-center gap-1.5 text-emerald-400 font-bold text-xs">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Rekomendasi AI:</span>
                      </div>
                      <ul className="list-disc pl-4 text-[11px] text-emerald-200 space-y-0.5">
                        {validationResult.suggestions.map((sug, idx) => (
                          <li key={idx}>{sug}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="text-[10px] text-slate-400 italic pt-1 border-t border-slate-800">
                    AI mengecek kelengkapan data NIK, kesesuaian harga pricelist, syarat UTJ, dan nomor dokumen secara otomatis.
                  </p>
                </div>
              </div>

            </div>
          )}

          {/* STEP 3: LIVE PREVIEW & GENERATE */}
          {activeStep === "preview" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">Dokumen: {selectedTemplate?.title}</span>
                  <span className="font-mono text-pink-600 dark:text-pink-400 font-bold">[{formValues.no_dokumen}]</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-50 font-semibold cursor-pointer flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" /> Cetak
                  </button>
                  <button
                    onClick={() => handleGenerateAndSave(false)}
                    className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1"
                  >
                    Simpan Draft
                  </button>
                  <button
                    onClick={() => handleGenerateAndSave(true)}
                    className="px-4 py-1.5 bg-pink-600 hover:bg-pink-700 text-white font-bold rounded-lg shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> Terbitkan & Ajukan Approval
                  </button>
                </div>
              </div>

              {/* Rendered Canvas Preview */}
              <div className="bg-slate-200 dark:bg-slate-950 p-4 sm:p-8 rounded-2xl overflow-x-auto max-h-[600px]">
                <div
                  className="printable-document bg-white text-slate-900 shadow-2xl rounded-sm mx-auto transition-all"
                  dangerouslySetInnerHTML={{ __html: renderedPreviewHtml }}
                />
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
};
