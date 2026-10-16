import React, { useState } from "react";
import { Printer, X, Download, Filter, TrendingUp, CheckCircle2, AlertTriangle, Layers, Calendar } from "lucide-react";

interface ReconciliationRow {
  periodKey: string;
  displayLabel: string;
  metaSpend: number;
  metaLeads: number;
  salesCount: number;
  selisih: number;
  dropOff: number;
  dropOffRate: number;
  akurasi: number;
  metaCpl: number;
  realCpl: number;
  surveyCount: number;
  closingCount: number;
}

interface PrintableReconciliationModalProps {
  isOpen: boolean;
  onClose: () => void;
  reconciliationData: ReconciliationRow[];
  startDate?: string;
  endDate?: string;
  periodType: "daily" | "weekly" | "monthly";
  totals: {
    totalSpend: number;
    totalMetaLeads: number;
    totalSalesLeads: number;
    netDifference: number;
    totalSurveys: number;
    totalClosings: number;
    avgMetaCpl: number;
    avgRealCpl: number;
    overallAccuracy: number;
  };
}

export const PrintableReconciliationModal: React.FC<PrintableReconciliationModalProps> = ({
  isOpen,
  onClose,
  reconciliationData,
  startDate,
  endDate,
  periodType,
  totals,
}) => {
  const [maxRows, setMaxRows] = useState<number>(31);
  const [auditNote, setAuditNote] = useState<string>(
    "Data rekonsiliasi antara Meta Ads Manager dan Prospek Riil Sales (CRM / WhatsApp) telah diverifikasi secara silang. Drop-off prospek umumnya terjadi akibat nomor kontak tidak valid atau keterlambatan pengiriman pesan otomatis. Tim Advertising dan Sales berkomitmen meningkatkan sinkronisasi respons cepat < 5 menit."
  );

  if (!isOpen) return null;

  const handlePrint = () => {
    const reportElement = document.getElementById("printable-reconciliation-sheet");
    if (!reportElement) {
      window.print();
      return;
    }

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "none";
    iframe.style.zIndex = "-9999";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      window.print();
      return;
    }

    const stylesheets = Array.from(document.querySelectorAll("style, link[rel='stylesheet']"))
      .map((el) => el.outerHTML)
      .join("\n");

    const printStyles = `
      <style>
        @page {
          size: A4 portrait;
          margin: 10mm 12mm 10mm 12mm;
        }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          color: #0f172a !important;
          font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        .printable-document {
          box-shadow: none !important;
          border: none !important;
          padding: 0 !important;
          margin: 0 !important;
          width: 100% !important;
          max-width: 100% !important;
          min-height: auto !important;
          display: block !important;
          position: relative !important;
        }
        .no-print {
          display: none !important;
        }
        table {
          width: 100% !important;
          border-collapse: collapse !important;
        }
        * {
          box-sizing: border-box !important;
        }
      </style>
    `;

    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Lembar Audit Rekonsiliasi Iklan Meta vs Sales - BEST Property CRM</title>
          ${stylesheets}
          ${printStyles}
        </head>
        <body>
          <div class="printable-document">
            ${reportElement.innerHTML}
          </div>
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        try {
          document.body.removeChild(iframe);
        } catch (e) {
          // ignore
        }
      }, 1500);
    }, 300);
  };

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const periodLabel = periodType === "daily" ? "Harian" : periodType === "weekly" ? "Mingguan" : "Bulanan";
  const displayRange = startDate && endDate ? `${startDate} s/d ${endDate}` : "Keseluruhan Periode Aktif";
  const displayedRows = reconciliationData.slice(0, maxRows);

  const printDateStr = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="printable-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto font-sans print:m-0 print:p-0 print:static print:bg-white print:overflow-visible">
      <div className="printable-modal-wrapper bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden flex flex-col h-[94vh] print:h-auto print:shadow-none print:border-none print:rounded-none print:w-full print:max-w-none">
        
        {/* Top Control Bar (Hidden when printing) */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden no-print">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold">
              <Printer className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white tracking-wide">
                Pratinjau Lembar Audit & Rekonsiliasi Iklan Meta vs Data Riil Sales
              </h2>
              <p className="text-[10px] text-slate-400">
                1 Lembar Dokumen Siap Cetak (A4 Standard) untuk Evaluasi Koordinasi Advertising & Sales
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95"
            >
              <Printer className="w-3.5 h-3.5 text-white" />
              <span>Cetak Sekarang (A4 / PDF)</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              title="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Canvas */}
        <div className="printable-modal-container flex-1 overflow-y-auto bg-slate-100 dark:bg-slate-950 p-4 sm:p-8 flex justify-center items-start print:bg-white print:p-0 print:overflow-visible">
          
          {/* THE PRINTABLE SHEET */}
          <div
            id="printable-reconciliation-sheet"
            className="printable-document bg-white text-slate-900 p-8 sm:p-10 shadow-lg border border-slate-300 w-full max-w-[850px] min-h-[1100px] flex flex-col justify-between print:shadow-none print:border-none print:p-0 print:max-w-none print:min-h-0 text-[11px] leading-normal font-sans"
          >
            
            <div className="space-y-4">
              
              {/* KOP RESMI */}
              <div className="border-b-2 border-slate-900 pb-3 relative">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-lg bg-slate-900 text-white flex items-center justify-center font-black text-lg tracking-wider">
                      BEST
                    </div>
                    <div>
                      <h1 className="text-base font-black tracking-tight text-slate-950 uppercase leading-none">
                        PT. BEST PROPERTY GRAHA UTAMA
                      </h1>
                      <p className="text-[10px] text-slate-600 font-medium tracking-wide mt-0.5">
                        Divisi Digital Marketing & Strategic Sales Optimization
                      </p>
                      <p className="text-[9px] text-slate-500 font-mono mt-0.5">
                        Kawasan Niaga Terpadu Best Tower Lt. 8 • Hotline: (021) 8899-7766 • Email: ad-audit@bestproperty.com
                      </p>
                    </div>
                  </div>

                  <div className="text-right border border-slate-400 rounded-sm p-1.5 px-2.5 bg-slate-50">
                    <span className="text-[8px] font-extrabold block text-slate-500 uppercase tracking-widest leading-none">
                      Audit Discrepancy
                    </span>
                    <span className="text-[10px] font-black text-indigo-700 block tracking-normal uppercase leading-tight mt-0.5">
                      REKONSILIASI RESMI
                    </span>
                    <span className="text-[8px] font-mono text-slate-400 block mt-0.5">
                      REF: REC/META/{new Date().getFullYear()}/{String(new Date().getMonth() + 1).padStart(2, "0")}
                    </span>
                  </div>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-300 text-center">
                  <h2 className="text-sm font-black uppercase text-slate-900 tracking-wider">
                    LEMBAR AUDIT REKONSILIASI IKLAN META VS DATA RIIL SALES
                  </h2>
                  <p className="text-[9.5px] text-slate-600 font-mono uppercase tracking-wide">
                    CROSS-VERIFICATION: META ADS LEADS VS SALES WHATSAPP / CRM DATABASE
                  </p>
                </div>
              </div>

              {/* METADATA AUDIT */}
              <div className="grid grid-cols-4 gap-2 text-[10px] bg-slate-50 border border-slate-300 p-2.5 rounded-sm">
                <div>
                  <span className="text-slate-500 block uppercase text-[8.5px] font-bold tracking-wider leading-none mb-0.5">
                    Mode Analisis:
                  </span>
                  <span className="font-extrabold text-slate-900 text-[11px]">
                    Rekonsiliasi {periodLabel}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase text-[8.5px] font-bold tracking-wider leading-none mb-0.5">
                    Rentang Waktu:
                  </span>
                  <span className="font-bold text-slate-800">
                    {displayRange}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase text-[8.5px] font-bold tracking-wider leading-none mb-0.5">
                    Tanggal Terbit Cetak:
                  </span>
                  <span className="font-bold text-slate-800">
                    {printDateStr}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase text-[8.5px] font-bold tracking-wider leading-none mb-0.5">
                    Tingkat Akurasi Valid:
                  </span>
                  <span className="font-black text-emerald-700 text-[11px]">
                    {totals.overallAccuracy}% Valid Terdata
                  </span>
                </div>
              </div>

              {/* EXECUTIVE SCORECARD (6 BOXES) */}
              <div>
                <div className="text-[9.5px] font-black uppercase text-slate-800 mb-1 flex items-center justify-between">
                  <span>I. RINGKASAN REKONSILIASI & EFISIENSI BIAYA (EXECUTIVE SUMMARY)</span>
                  <span className="text-[8.5px] font-mono text-slate-500">Mata Uang: IDR (Rupiah)</span>
                </div>

                <div className="grid grid-cols-6 gap-2 text-center">
                  <div className="border border-slate-300 p-2 bg-slate-50 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-slate-500 block">Total Spend Iklan</span>
                    <span className="text-xs font-black text-slate-900 font-mono block mt-0.5">
                      {formatRupiah(totals.totalSpend)}
                    </span>
                    <span className="text-[8px] text-slate-400 font-mono">Anggaran Meta</span>
                  </div>
                  <div className="border border-slate-300 p-2 bg-blue-50/70 border-blue-200 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-blue-700 block">Leads Meta Ads</span>
                    <span className="text-sm font-black text-blue-900 font-mono block mt-0.5">{totals.totalMetaLeads}</span>
                    <span className="text-[8px] text-blue-600 font-mono">CPL: {formatRupiah(totals.avgMetaCpl)}</span>
                  </div>
                  <div className="border border-slate-300 p-2 bg-emerald-50/70 border-emerald-200 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-emerald-700 block">Real Leads Sales</span>
                    <span className="text-sm font-black text-emerald-900 font-mono block mt-0.5">{totals.totalSalesLeads}</span>
                    <span className="text-[8px] text-emerald-600 font-mono">Real CPL: {formatRupiah(totals.avgRealCpl)}</span>
                  </div>
                  <div className="border border-slate-300 p-2 bg-amber-50/70 border-amber-200 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-amber-700 block">Selisih (Drop-Off)</span>
                    <span className="text-sm font-black text-amber-900 font-mono block mt-0.5">
                      {totals.netDifference > 0 ? `+${totals.netDifference}` : totals.netDifference}
                    </span>
                    <span className="text-[8px] text-amber-600 font-mono">
                      {totals.totalMetaLeads > 0 ? Math.round((Math.abs(totals.netDifference) / totals.totalMetaLeads) * 100) : 0}% Selisih
                    </span>
                  </div>
                  <div className="border border-slate-300 p-2 bg-purple-50/70 border-purple-200 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-purple-700 block">Survei Terwujud</span>
                    <span className="text-sm font-black text-purple-900 font-mono block mt-0.5">{totals.totalSurveys}</span>
                    <span className="text-[8px] text-purple-600 font-mono">Kunjungan Lokasi</span>
                  </div>
                  <div className="border border-slate-300 p-2 bg-emerald-100 border-emerald-300 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-emerald-800 block">Closing Deal</span>
                    <span className="text-sm font-black text-emerald-800 font-mono block mt-0.5">{totals.totalClosings}</span>
                    <span className="text-[8px] text-emerald-700 font-mono">Akad Unit Sah</span>
                  </div>
                </div>
              </div>

              {/* TABEL DETAIL PERIODE REKONSILIASI */}
              <div className="space-y-1">
                <div className="text-[9.5px] font-black uppercase text-slate-800 flex items-center justify-between">
                  <span>II. TABEL PERBANDINGAN DATA HARIAN / MINGGUAN METRIC ADS VS SALES</span>
                  <span className="text-[8.5px] font-mono text-slate-500">
                    Menampilkan {displayedRows.length} entri rekonsiliasi
                  </span>
                </div>

                <div className="border border-slate-400 rounded-xs overflow-hidden">
                  <table className="w-full text-left border-collapse text-[9px]">
                    <thead>
                      <tr className="bg-slate-900 text-white font-bold uppercase tracking-wider text-[8px]">
                        <th className="py-1.5 px-2">Tanggal / Periode</th>
                        <th className="py-1.5 px-2 text-right">Biaya Iklan (Spend)</th>
                        <th className="py-1.5 px-2 text-center">Leads Meta</th>
                        <th className="py-1.5 px-2 text-right">CPL Meta</th>
                        <th className="py-1.5 px-2 text-center bg-slate-800">Real Sales WA</th>
                        <th className="py-1.5 px-2 text-right bg-slate-800">Real CPL</th>
                        <th className="py-1.5 px-2 text-center">Selisih</th>
                        <th className="py-1.5 px-2 text-center">% Valid</th>
                        <th className="py-1.5 px-2 text-center">Survei</th>
                        <th className="py-1.5 px-2 text-center">Closing</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300">
                      {displayedRows.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-4 text-center text-slate-400 italic">
                            Belum ada entri rekonsiliasi di rentang tanggal ini.
                          </td>
                        </tr>
                      ) : (
                        displayedRows.map((row) => (
                          <tr key={row.periodKey} className="hover:bg-slate-50">
                            <td className="py-1 px-2 font-bold text-slate-900 whitespace-nowrap">
                              {row.displayLabel}
                            </td>
                            <td className="py-1 px-2 text-right font-mono text-slate-700">
                              {formatRupiah(row.metaSpend)}
                            </td>
                            <td className="py-1 px-2 text-center font-bold text-blue-700 font-mono">
                              {row.metaLeads}
                            </td>
                            <td className="py-1 px-2 text-right font-mono text-slate-600">
                              {formatRupiah(row.metaCpl)}
                            </td>
                            <td className="py-1 px-2 text-center font-black text-emerald-800 bg-emerald-50/40 font-mono">
                              {row.salesCount}
                            </td>
                            <td className="py-1 px-2 text-right font-mono font-bold text-slate-900 bg-emerald-50/40">
                              {formatRupiah(row.realCpl)}
                            </td>
                            <td className="py-1 px-2 text-center font-mono">
                              <span
                                className={`px-1 py-0.5 rounded text-[8px] font-bold ${
                                  row.selisih === 0
                                    ? "bg-emerald-100 text-emerald-800"
                                    : row.selisih < 0
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-blue-100 text-blue-800"
                                }`}
                              >
                                {row.selisih > 0 ? `+${row.selisih}` : row.selisih}
                              </span>
                            </td>
                            <td className="py-1 px-2 text-center font-bold font-mono text-slate-800">
                              {row.akurasi}%
                            </td>
                            <td className="py-1 px-2 text-center font-bold text-purple-700 font-mono">
                              {row.surveyCount}
                            </td>
                            <td className="py-1 px-2 text-center font-black text-emerald-700 font-mono">
                              {row.closingCount}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* AUDIT NOTE & ROOT CAUSE */}
              <div className="border border-slate-300 p-2.5 bg-slate-50 rounded-xs text-[9.5px] space-y-1">
                <span className="font-extrabold uppercase text-slate-900 text-[8.5px] block tracking-wide">
                  III. KESIMPULAN AUDIT & TINDAKAN PENYELARASAN:
                </span>
                <p className="text-slate-700 leading-relaxed text-justify">
                  {auditNote}
                </p>
              </div>

            </div>

            {/* 3 SIGNATURE BLOCKS */}
            <div className="mt-6 pt-4 border-t-2 border-slate-800">
              <div className="grid grid-cols-3 gap-6 text-center text-[10px]">
                
                {/* Kolom 1: Advertiser */}
                <div className="space-y-10">
                  <p className="uppercase text-slate-500 text-[8px] font-extrabold tracking-widest">
                    TIM ADVERTISING (META ADS),
                  </p>
                  <div>
                    <span className="block border-b border-slate-400 pb-1 max-w-[170px] mx-auto font-bold text-slate-950">
                      Rian Permana
                    </span>
                    <span className="text-[8.5px] text-slate-500 font-mono tracking-wider block mt-0.5">
                      Digital Media Specialist
                    </span>
                  </div>
                </div>

                {/* Kolom 2: Sales Coordinator */}
                <div className="space-y-10">
                  <p className="uppercase text-slate-500 text-[8px] font-extrabold tracking-widest">
                    TIM SALES (COORDINATOR),
                  </p>
                  <div>
                    <span className="block border-b border-slate-400 pb-1 max-w-[170px] mx-auto font-bold text-slate-950">
                      Adit Nugroho
                    </span>
                    <span className="text-[8.5px] text-slate-500 font-mono tracking-wider block mt-0.5">
                      Head of Sales Representative
                    </span>
                  </div>
                </div>

                {/* Kolom 3: Management */}
                <div className="space-y-10">
                  <p className="uppercase text-slate-500 text-[8px] font-extrabold tracking-widest">
                    DISETUJUI OLEH (MANAJEMEN / DIREKSI),
                  </p>
                  <div>
                    <span className="block border-b border-slate-400 pb-1 max-w-[170px] mx-auto font-black text-slate-950">
                      Bambang Sudiro
                    </span>
                    <span className="text-[8.5px] text-slate-500 font-mono tracking-wider block mt-0.5">
                      Direktur Utama
                    </span>
                  </div>
                </div>

              </div>

              <div className="mt-4 pt-2 border-t border-slate-200 flex items-center justify-between text-[8px] font-mono text-slate-400">
                <span>Dokumen Rekonsiliasi Audit Data BEST Property CRM • Dicetak Secara Otomatis</span>
                <span>Halaman 1 dari 1 (Lembar Rekonsiliasi Sah)</span>
              </div>
            </div>

          </div>
        </div>

        {/* Modal Bottom Bar */}
        <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-white shrink-0 print:hidden no-print">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></span>
            <span>Siap dicetak ke kertas A4 Landscape / Portrait atau disimpan sebagai berkas PDF rapat koordinasi.</span>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg font-bold cursor-pointer"
            >
              Kembali
            </button>
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <Printer className="w-4 h-4 text-white" />
              <span>Cetak Lembar Rekonsiliasi (PDF)</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
