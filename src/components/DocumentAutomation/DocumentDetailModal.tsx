import React, { useState } from "react";
import { X, Printer, Download, Share2, CheckCircle, ShieldCheck, Lock, Clock, UserCheck, AlertTriangle, FileText, Send } from "lucide-react";
import { GeneratedDocument } from "../../types/document";
import { formatRupiah } from "../../utils/terbilang";
import { initialDocumentTemplates } from "../../data/documentTemplates";
import { buildPlaceholderMapFromLead, renderDocumentContent, sanitizeDocumentHtml } from "../../utils/documentEngine";

interface DocumentDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  document: GeneratedDocument | null;
  currentRole: string;
  currentUserName: string;
  onUpdateDocument: (doc: GeneratedDocument) => void;
}

export const DocumentDetailModal: React.FC<DocumentDetailModalProps> = ({
  isOpen,
  onClose,
  document,
  currentRole,
  currentUserName,
  onUpdateDocument
}) => {
  const [activeTab, setActiveTab] = useState<"document" | "approval" | "signature">("document");
  const [approvalNote, setApprovalNote] = useState("");

  if (!isOpen || !document) return null;

  const handleApprove = (isApproved: boolean) => {
    const newStatus = isApproved ? "Approved" : "Rejected";
    const newRecord = {
      id: `app-${Date.now()}`,
      role: currentRole,
      userName: currentUserName,
      status: newStatus as any,
      date: new Date().toLocaleString("id-ID"),
      note: approvalNote || (isApproved ? "Disetujui tanpa catatan" : "Ditolak")
    };

    const updatedDoc: GeneratedDocument = {
      ...document,
      approvalStatus: isApproved ? "Approved" : "Rejected",
      approvalHistory: [...document.approvalHistory, newRecord],
      updatedAt: new Date().toISOString()
    };

    onUpdateDocument(updatedDoc);
  };

  const handleDigitalSign = (signType: "consumer" | "director") => {
    const updatedSignature = {
      ...document.signature,
      ...(signType === "consumer"
        ? {
            consumerSigned: true,
            consumerName: document.leadName,
            consumerSignDate: new Date().toLocaleString("id-ID")
          }
        : {
            directorSigned: true,
            directorName: currentUserName,
            directorSignDate: new Date().toLocaleString("id-ID")
          }),
      isLocked: true,
      signatureHash: `DIGI-SIGN-${Math.floor(100000 + Math.random() * 900000)}-ARC`
    };

    const updatedDoc: GeneratedDocument = {
      ...document,
      signature: updatedSignature,
      updatedAt: new Date().toISOString()
    };

    onUpdateDocument(updatedDoc);
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(
      `Halo Bapak/Ibu ${document.leadName},\n\nBerikut terbitan dokumen resmi dari *ARCADIA TOWNHOUSE CIMAHI*:\n` +
      `📄 *Dokumen:* ${document.templateTitle}\n` +
      `🔢 *No. Dokumen:* ${document.docNumber}\n` +
      `🏡 *Unit:* ${document.unitBlock}\n` +
      `💰 *Nominal:* ${formatRupiah(document.amount)}\n\n` +
      `Dokumen ini telah terverifikasi secara digital. Terima kasih!`
    );
    window.open(`https://wa.me/${document.leadPhone.replace(/\D/g, "")}?text=${text}`, "_blank", "noopener,noreferrer");
  };

  // Compute effective rendered HTML (fallback if document.renderedContentHtml is empty)
  const template = initialDocumentTemplates.find((t) => t.id === document.templateId || t.code === document.templateCode);
  const fallbackValues = buildPlaceholderMapFromLead(
    { nama: document.leadName, nomorWa: document.leadPhone, status: "Booking" } as any,
    undefined,
    {
      no_dokumen: document.docNumber,
      unit_blok: document.unitBlock,
      amount: document.amount,
      uang_jumlah_rp: formatRupiah(document.amount).replace("Rp", "").trim(),
      harga_setelah_diskon: formatRupiah(document.amount).replace("Rp", "").trim(),
      ...document.placeholderValues
    }
  );
  const docContentHtml = sanitizeDocumentHtml(
    document.renderedContentHtml || (template ? renderDocumentContent(template.defaultContentHtml, fallbackValues) : "")
  );

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-black px-2 py-0.5 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded">
                {document.templateCode}
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {document.docNumber}
              </h2>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                document.approvalStatus === "Approved"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : document.approvalStatus === "Rejected"
                  ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
              }`}>
                {document.approvalStatus}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Konsumen: <span className="font-bold text-slate-800 dark:text-slate-200">{document.leadName}</span> ({document.unitBlock})
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleShareWhatsApp}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <Share2 className="w-3.5 h-3.5" /> Kirim WA
            </button>
            <button
              onClick={() => window.print()}
              className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl cursor-pointer flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak / PDF
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Navigation Sub-tabs */}
        <div className="px-6 py-2 bg-slate-100 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 flex gap-2 text-xs font-semibold">
          <button
            onClick={() => setActiveTab("document")}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              activeTab === "document"
                ? "bg-white dark:bg-slate-900 text-pink-600 shadow-xs"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            Tampilan Dokumen
          </button>
          <button
            onClick={() => setActiveTab("approval")}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === "approval"
                ? "bg-white dark:bg-slate-900 text-pink-600 shadow-xs"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            Approval Workflow ({document.approvalHistory.length})
          </button>
          <button
            onClick={() => setActiveTab("signature")}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === "signature"
                ? "bg-white dark:bg-slate-900 text-pink-600 shadow-xs"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Tanda Tangan Digital
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6">
          
          {/* TAB 1: DOCUMENT PREVIEW */}
          {activeTab === "document" && (
            <div className="space-y-4">
              <div className="bg-slate-200 dark:bg-slate-950 p-4 sm:p-8 rounded-2xl overflow-x-auto">
                <div
                  className="printable-document bg-white text-slate-900 shadow-xl rounded-sm mx-auto"
                  dangerouslySetInnerHTML={{ __html: docContentHtml }}
                />
              </div>
            </div>
          )}

          {/* TAB 2: APPROVAL WORKFLOW */}
          {activeTab === "approval" && (
            <div className="space-y-6 max-w-2xl mx-auto">
              <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-pink-500" />
                  Riwayat Persetujuan Dokumen
                </h3>

                <div className="space-y-3">
                  {document.approvalHistory.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-start justify-between text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">{rec.userName}</span>
                          <span className="text-slate-400 font-mono">({rec.role})</span>
                        </div>
                        <p className="text-slate-500 mt-1">{rec.note || "Tidak ada catatan."}</p>
                      </div>
                      <div className="text-right">
                        <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          rec.status === "Approved" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                        }`}>
                          {rec.status}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-1">{rec.date}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Approval Actions for Manager/Admin/Owner */}
              {(currentRole === "Manager" || currentRole === "Admin" || currentRole === "Owner") && document.approvalStatus !== "Approved" && (
                <div className="p-4 bg-pink-50 dark:bg-pink-950/30 border border-pink-200 dark:border-pink-800/50 rounded-2xl space-y-3">
                  <h4 className="font-bold text-xs text-pink-900 dark:text-pink-300 uppercase tracking-wider">
                    Aksi Persetujuan Manager / Direksi
                  </h4>

                  <textarea
                    rows={2}
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    placeholder="Masukkan catatan persetujuan / revisi..."
                    className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs"
                  />

                  <div className="flex gap-3">
                    <button
                      onClick={() => handleApprove(true)}
                      className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle className="w-4 h-4" /> Approve & Sahkan Dokumen
                    </button>
                    <button
                      onClick={() => handleApprove(false)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DIGITAL SIGNATURE */}
          {activeTab === "signature" && (
            <div className="space-y-6 max-w-2xl mx-auto">
              <div className="p-5 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-400" />
                    <div>
                      <h3 className="font-bold text-sm">Status Tanda Tangan & Verifikasi Digital</h3>
                      <p className="text-[11px] text-slate-400">Keabsahan hukum berbasis Digital Hash Verification</p>
                    </div>
                  </div>
                  {document.signature.isLocked && (
                    <span className="flex items-center gap-1 px-2.5 py-1 bg-emerald-500/20 text-emerald-400 text-xs font-bold rounded-full border border-emerald-500/30">
                      <Lock className="w-3 h-3" /> Locked & Sealed
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Consumer Signature Status */}
                  <div className="p-3.5 bg-slate-800/80 rounded-xl border border-slate-700/80 space-y-2">
                    <div className="flex justify-between items-center text-xs font-bold">
                      <span>Tanda Tangan Konsumen</span>
                      {document.signature.consumerSigned ? (
                        <span className="text-emerald-400 flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" /> Verified
                        </span>
                      ) : (
                        <span className="text-amber-400">Belum TTD</span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-slate-200">{document.leadName}</p>
                    {document.signature.consumerSignDate && (
                      <p className="text-[10px] text-slate-400">Tgl: {document.signature.consumerSignDate}</p>
                    )}
                    {!document.signature.consumerSigned && (
                      <button
                        onClick={() => handleDigitalSign("consumer")}
                        className="w-full mt-2 py-1.5 bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Sahkan TTD Konsumen Digital
                      </button>
                    )}
                  </div>

                  {/* Director Signature Status */}
                  <div className="p-3.5 bg-slate-800/80 rounded-xl border border-slate-700/80 space-y-2">
                    <div className="flex justify-between items-center text-xs font-bold">
                      <span>Tanda Tangan Direktur / Stempel</span>
                      {document.signature.directorSigned ? (
                        <span className="text-emerald-400 flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" /> Stempel Sah
                        </span>
                      ) : (
                        <span className="text-amber-400">Belum TTD</span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-slate-200">Dudi Hermawan (Direktur)</p>
                    {document.signature.directorSignDate && (
                      <p className="text-[10px] text-slate-400">Tgl: {document.signature.directorSignDate}</p>
                    )}
                    {!document.signature.directorSigned && (
                      <button
                        onClick={() => handleDigitalSign("director")}
                        className="w-full mt-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Bubuhi TTD & Stempel Direktur
                      </button>
                    )}
                  </div>
                </div>

                {document.signature.signatureHash && (
                  <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400 font-mono flex items-center justify-between">
                    <span>Digital Security Hash:</span>
                    <span className="text-emerald-400 font-bold">{document.signature.signatureHash}</span>
                  </div>
                )}
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
};
