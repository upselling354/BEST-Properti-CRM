import React, { useState } from "react";
import { X, Save, FileCode, Plus, Sparkles, Layers, CheckCircle } from "lucide-react";
import { DocumentTemplate, DocumentCategory } from "../../types/document";

interface TemplateEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  template: DocumentTemplate | null;
  onSaveTemplate: (template: DocumentTemplate) => void;
}

export const TemplateEditorModal: React.FC<TemplateEditorModalProps> = ({
  isOpen,
  onClose,
  template,
  onSaveTemplate
}) => {
  if (!isOpen) return null;

  const [code, setCode] = useState(template?.code || "NEW-01");
  const [title, setTitle] = useState(template?.title || "");
  const [category, setCategory] = useState<DocumentCategory>(template?.category || "Tanda Terima");
  const [version, setVersion] = useState(template?.version || "v1.0");
  const [description, setDescription] = useState(template?.description || "");
  const [autoNumberFormat, setAutoNumberFormat] = useState(template?.autoNumberFormat || "{000}/ DOC / ARC / {YYYY}");
  const [contentHtml, setContentHtml] = useState(template?.defaultContentHtml || "");

  const handleSave = () => {
    if (!title || !code) return;

    const savedTemplate: DocumentTemplate = {
      id: template?.id || `tpl-${Date.now()}`,
      code,
      title,
      category,
      version,
      description,
      companyName: template?.companyName || "ARCADIA TOWNHOUSE CIMAHI",
      projectName: template?.projectName || "Arcadia Townhouse Cimahi",
      autoNumberFormat,
      placeholders: template?.placeholders || ["nama_konsumen", "unit_blok", "no_dokumen"],
      defaultContentHtml: contentHtml,
      isActive: true,
      createdAt: template?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    onSaveTemplate(savedTemplate);
    onClose();
  };

  const insertPlaceholderTag = (tag: string) => {
    setContentHtml((prev) => `${prev}\n{{${tag}}}`);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-pink-100 dark:bg-pink-900/40 text-pink-600 dark:text-pink-400 rounded-xl">
              <FileCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {template ? `Edit Template (${template.code})` : "Buat Template Dokumen Baru"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Atur struktur HTML, placeholder tags, dan versioning template dokumen
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kode Dokumen
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Judul Template
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Kategori Dokumen
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold"
              >
                <option value="Tanda Terima">Tanda Terima</option>
                <option value="Kuitansi">Kuitansi</option>
                <option value="SPKB / SPR">SPKB / SPR</option>
                <option value="SKJB">SKJB</option>
                <option value="Pernyataan KPR">Pernyataan KPR</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Versi Template (Versioning)
              </label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-pink-600"
                placeholder="v1.0 / v2.0 Syariah"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Format Penomoran Otomatis
              </label>
              <input
                type="text"
                value={autoNumberFormat}
                onChange={(e) => setAutoNumberFormat(e.target.value)}
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono"
                placeholder="{000}/ SPKB / ARC / {ROMAN_MONTH} / {YYYY}"
              />
            </div>
          </div>

          {/* Quick Placeholder Helper Tag Buttons */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Sisipkan Placeholder Tags Ke HTML:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[
                "nama_konsumen",
                "no_ktp",
                "no_telp_hp",
                "unit_blok",
                "harga_setelah_diskon",
                "uang_jumlah_rp",
                "terbilang_uang",
                "tanggal_dokumen",
                "nama_direktur"
              ].map((tag) => (
                <button
                  key={tag}
                  onClick={() => insertPlaceholderTag(tag)}
                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-mono text-[10px] rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  +{tag}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              HTML Template Source
            </label>
            <textarea
              rows={12}
              value={contentHtml}
              onChange={(e) => setContentHtml(e.target.value)}
              className="w-full p-3 bg-slate-900 text-slate-100 font-mono text-xs rounded-xl border border-slate-800 focus:ring-2 focus:ring-pink-500 outline-none leading-relaxed"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900/50">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Batal
          </button>
          <button
            onClick={handleSave}
            className="px-5 py-2 bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" /> Simpan Template Dokumen
          </button>
        </div>

      </div>
    </div>
  );
};
