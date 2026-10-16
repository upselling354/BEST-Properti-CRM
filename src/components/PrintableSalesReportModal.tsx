import React, { useState } from "react";
import { Printer, X, Download, Filter, Calendar, UserCheck, CheckCircle2, TrendingUp, Building2, PhoneCall } from "lucide-react";
import { Lead, TeamMember, PropertyProject } from "../types";

interface PrintableSalesReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  leads: Lead[];
  currentSalesName?: string;
  startDate?: string;
  endDate?: string;
  teamMembers?: TeamMember[];
  projects?: PropertyProject[];
  activeFilterSummary?: {
    status?: string;
    source?: string;
    category?: string;
  };
}

// Robust status classification helpers matching all CRM status conventions
const isCold = (status: string) => /cold/i.test(status || "");
const isWarm = (status: string) => /warm/i.test(status || "");
const isHot = (status: string) => /hot/i.test(status || "");
const isSurvey = (status: string) => /survey|survei|negosiasi/i.test(status || "");
const isClosing = (status: string) => /closing|akad|deal/i.test(status || "");
const isBooking = (status: string) => /booking|spk/i.test(status || "");
const isContacted = (status: string) =>
  isWarm(status) || isHot(status) || isSurvey(status) || isBooking(status) || isClosing(status);

const matchesStatusFilter = (leadStatus: string, filterVal: string) => {
  if (filterVal === "ALL") return true;
  if (filterVal === "Hot Leads" || filterVal === "Hot") return isHot(leadStatus);
  if (filterVal === "Warm Leads" || filterVal === "Warm") return isWarm(leadStatus);
  if (filterVal === "Cold Leads" || filterVal === "Cold") return isCold(leadStatus);
  if (filterVal === "Survey") return isSurvey(leadStatus);
  if (filterVal === "Booking") return isBooking(leadStatus);
  if (filterVal === "Closing") return isClosing(leadStatus);
  return leadStatus === filterVal;
};

export const PrintableSalesReportModal: React.FC<PrintableSalesReportModalProps> = ({
  isOpen,
  onClose,
  leads,
  currentSalesName,
  startDate,
  endDate,
  teamMembers = [],
  projects = [],
  activeFilterSummary,
}) => {
  const [selectedAgentFilter, setSelectedAgentFilter] = useState<string>(currentSalesName || "ALL");
  const [maxRowsToPrint, setMaxRowsToPrint] = useState<number>(30);
  const [statusFilterLocal, setStatusFilterLocal] = useState<string>("ALL");
  const [evaluationNote, setEvaluationNote] = useState<string>(
    "Seluruh data prospek di atas telah ditindaklanjuti secara proaktif melalui kanal WhatsApp & Telepon. Prospek berstatus Survey dan Booking mendapatkan asistensi langsung di lokasi proyek untuk percepatan konversi akad kredit/KPR."
  );

  if (!isOpen) return null;

  // Filter leads based on modal controls
  const filteredForPrint = leads.filter((l) => {
    if (selectedAgentFilter !== "ALL") {
      const matchAgent =
        l.assignedSalesName === selectedAgentFilter ||
        l.inputtedBySalesName === selectedAgentFilter ||
        teamMembers.find((m) => m.id === l.assignedSalesId)?.name === selectedAgentFilter;
      if (!matchAgent) return false;
    }
    if (!matchesStatusFilter(l.status, statusFilterLocal)) {
      return false;
    }
    return true;
  });

  const displayedLeads = filteredForPrint.slice(0, maxRowsToPrint);

  // Compute metrics with accurate substring/category detection
  const totalLeads = filteredForPrint.length;
  const contactedLeads = filteredForPrint.filter((l) => isContacted(l.status)).length;
  const surveyLeads = filteredForPrint.filter((l) => isSurvey(l.status)).length;
  const closingLeads = filteredForPrint.filter((l) => isClosing(l.status)).length;
  const bookingLeads = filteredForPrint.filter((l) => isBooking(l.status)).length;
  const hotLeads = filteredForPrint.filter((l) => isHot(l.status)).length;
  const warmLeads = filteredForPrint.filter((l) => isWarm(l.status)).length;
  const coldLeads = filteredForPrint.filter((l) => isCold(l.status)).length;

  // Approximate revenue from closing leads (default Rp 650.000.000 per unit if not specified)
  const totalEstimatedRevenue = closingLeads * 650000000;

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  // Dedicated, isolated print function to guarantee NO BLANK PAGES
  const handlePrint = () => {
    const reportElement = document.getElementById("printable-sales-report-sheet");
    if (!reportElement) {
      window.print();
      return;
    }

    // Create an invisible iframe for completely isolated, zero-blank printing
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

    // Collect stylesheets and fonts from main document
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
          <title>Laporan Kinerja & Prospek Sales - BEST Property CRM</title>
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

  const displayPeriod = () => {
    if (startDate && endDate) {
      return `${startDate} s/d ${endDate}`;
    }
    if (startDate) {
      return `Mulai ${startDate}`;
    }
    const d = new Date();
    const monthNames = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    return `Bulan ${monthNames[d.getMonth()]} ${d.getFullYear()}`;
  };

  const printDateStr = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const getStatusBadge = (status: string) => {
    if (isClosing(status)) return "bg-emerald-100 text-emerald-800 font-black border border-emerald-300";
    if (isBooking(status)) return "bg-teal-100 text-teal-800 font-bold border border-teal-300";
    if (isSurvey(status)) return "bg-purple-100 text-purple-800 font-bold border border-purple-300";
    if (isHot(status)) return "bg-orange-100 text-orange-800 font-black border border-orange-300";
    if (isWarm(status)) return "bg-amber-100 text-amber-800 font-bold border border-amber-300";
    if (isCold(status)) return "bg-blue-100 text-blue-800 font-semibold border border-blue-200";
    return "bg-slate-100 text-slate-700 border border-slate-300";
  };

  return (
    <div className="printable-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto font-sans print:m-0 print:p-0 print:static print:bg-white print:overflow-visible">
      <div className="printable-modal-wrapper bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-5xl rounded-2xl shadow-2xl overflow-hidden flex flex-col h-[94vh] print:h-auto print:shadow-none print:border-none print:rounded-none print:w-full print:max-w-none">
        
        {/* Top Control Bar (Hidden when printing) */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden no-print">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-orange-500/20 text-orange-400 flex items-center justify-center font-bold">
              <Printer className="w-4 h-4 text-orange-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white tracking-wide">
                Pratinjau Lembar Cetak Laporan Kinerja & Prospek Sales
              </h2>
              <p className="text-[10px] text-slate-400">
                1 Halaman / File Siap Cetak (A4 Standard) untuk evaluasi mingguan & bulanan
              </p>
            </div>
          </div>

          {/* Quick controls */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-800 px-2 py-1 rounded-lg text-xs">
              <span className="text-[10px] text-slate-400">Filter Sales:</span>
              <select
                value={selectedAgentFilter}
                onChange={(e) => setSelectedAgentFilter(e.target.value)}
                className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900 text-white">Semua Sales Agent</option>
                {Array.from(
                  new Set([
                    ...teamMembers.map((t) => t.name).filter(Boolean),
                    ...leads.map((l) => l.assignedSalesName).filter(Boolean),
                    ...leads.map((l) => l.inputtedBySalesName).filter(Boolean),
                  ])
                ).map((name) => (
                  <option key={name} value={name} className="bg-slate-900 text-white">
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-800 px-2 py-1 rounded-lg text-xs">
              <span className="text-[10px] text-slate-400">Status:</span>
              <select
                value={statusFilterLocal}
                onChange={(e) => setStatusFilterLocal(e.target.value)}
                className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900 text-white">Semua Status</option>
                <option value="Hot Leads" className="bg-slate-900 text-white">Hot Leads</option>
                <option value="Warm Leads" className="bg-slate-900 text-white">Warm Leads</option>
                <option value="Cold Leads" className="bg-slate-900 text-white">Cold Leads</option>
                <option value="Survey" className="bg-slate-900 text-white">Survei Lokasi</option>
                <option value="Booking" className="bg-slate-900 text-white">Booking / SPK</option>
                <option value="Closing" className="bg-slate-900 text-white">Closing Unit</option>
              </select>
            </div>

            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95"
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

        {/* Scrollable Document Canvas (with gray desk backdrop on screen, pure paper on print) */}
        <div className="printable-modal-container flex-1 overflow-y-auto bg-slate-100 dark:bg-slate-950 p-4 sm:p-8 flex justify-center items-start print:bg-white print:p-0 print:overflow-visible">
          
          {/* THE PRINTABLE SHEET (uses .printable-document for exact A4 CSS print isolation) */}
          <div
            id="printable-sales-report-sheet"
            className="printable-document bg-white text-slate-900 p-8 sm:p-10 shadow-lg border border-slate-300 w-full max-w-[850px] min-h-[1100px] flex flex-col justify-between print:shadow-none print:border-none print:p-0 print:max-w-none print:min-h-0 text-[11px] leading-normal font-sans"
          >
            
            {/* DOCUMENT CONTENT WRAPPER */}
            <div className="space-y-4">
              
              {/* 1. KOP RESMI PERUSAHAAN */}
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
                        Divisi Pemasaran & Manajemen Penjualan Properti Terpadu (CRM)
                      </p>
                      <p className="text-[9px] text-slate-500 font-mono mt-0.5">
                        Kawasan Niaga Terpadu Best Tower Lt. 8 • Hotline: (021) 8899-7766 • Email: marketing@bestproperty.com
                      </p>
                    </div>
                  </div>

                  <div className="text-right border border-slate-400 rounded-sm p-1.5 px-2.5 bg-slate-50">
                    <span className="text-[8px] font-extrabold block text-slate-500 uppercase tracking-widest leading-none">
                      Klasifikasi
                    </span>
                    <span className="text-[10px] font-black text-emerald-700 block tracking-normal uppercase leading-tight mt-0.5">
                      DOKUMEN RESMI
                    </span>
                    <span className="text-[8px] font-mono text-slate-400 block mt-0.5">
                      NO: BEST/SLS/{new Date().getFullYear()}/{String(new Date().getMonth() + 1).padStart(2, "0")}
                    </span>
                  </div>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-300 text-center">
                  <h2 className="text-sm font-black uppercase text-slate-900 tracking-wider">
                    LAPORAN KINERJA & TINDAK LANJUT PROSPEK SALES
                  </h2>
                  <p className="text-[9.5px] text-slate-600 font-mono uppercase tracking-wide">
                    SALES PERFORMANCE, LEAD PIPELINE & ACTIVITY PROGRESS REPORT
                  </p>
                </div>
              </div>

              {/* 2. METADATA DOKUMEN */}
              <div className="grid grid-cols-4 gap-2 text-[10px] bg-slate-50 border border-slate-300 p-2.5 rounded-sm">
                <div>
                  <span className="text-slate-500 block uppercase text-[8.5px] font-bold tracking-wider leading-none mb-0.5">
                    Nama Sales Agent:
                  </span>
                  <span className="font-extrabold text-slate-900 text-[11px]">
                    {selectedAgentFilter === "ALL" ? (currentSalesName || "Seluruh Tim Sales") : selectedAgentFilter}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase text-[8.5px] font-bold tracking-wider leading-none mb-0.5">
                    Periode Laporan:
                  </span>
                  <span className="font-bold text-slate-800">
                    {displayPeriod()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase text-[8.5px] font-bold tracking-wider leading-none mb-0.5">
                    Tanggal Cetak:
                  </span>
                  <span className="font-bold text-slate-800">
                    {printDateStr}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase text-[8.5px] font-bold tracking-wider leading-none mb-0.5">
                    Total Prospek Dievaluasi:
                  </span>
                  <span className="font-black text-indigo-700 text-[11px]">
                    {totalLeads} Prospek Terdaftar
                  </span>
                </div>
              </div>

              {/* 3. KPI SCORECARD MINGGUAN / BULANAN (1 Baris Ringkas) */}
              <div>
                <div className="text-[9.5px] font-black uppercase text-slate-800 mb-1 flex items-center justify-between">
                  <span>I. RANGKUMAN INDIKATOR KINERJA UTAMA (KEY PERFORMANCE INDICATORS)</span>
                  <span className="text-[8.5px] font-mono text-slate-500">Target Akurasi & Follow Up 100%</span>
                </div>

                <div className="grid grid-cols-6 gap-2 text-center">
                  <div className="border border-slate-300 p-2 bg-slate-50 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-slate-500 block">Total Prospek</span>
                    <span className="text-sm font-black text-slate-900 font-mono block mt-0.5">{totalLeads}</span>
                    <span className="text-[8px] text-slate-400 font-mono">100% Terdaftar</span>
                  </div>
                  <div className="border border-slate-300 p-2 bg-slate-50 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-slate-500 block">Dihubungi (Follow-up)</span>
                    <span className="text-sm font-black text-blue-700 font-mono block mt-0.5">{contactedLeads}</span>
                    <span className="text-[8px] text-slate-400 font-mono">
                      {totalLeads > 0 ? Math.round((contactedLeads / totalLeads) * 100) : 0}% Tergapai
                    </span>
                  </div>
                  <div className="border border-slate-300 p-2 bg-slate-50 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-slate-500 block">Survei Lokasi</span>
                    <span className="text-sm font-black text-purple-700 font-mono block mt-0.5">{surveyLeads}</span>
                    <span className="text-[8px] text-slate-400 font-mono">
                      {totalLeads > 0 ? Math.round((surveyLeads / totalLeads) * 100) : 0}% Konversi
                    </span>
                  </div>
                  <div className="border border-slate-300 p-2 bg-slate-50 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-slate-500 block">Hot Leads</span>
                    <span className="text-sm font-black text-orange-600 font-mono block mt-0.5">{hotLeads}</span>
                    <span className="text-[8px] text-slate-400 font-mono">Prospek Siap SPK</span>
                  </div>
                  <div className="border border-slate-300 p-2 bg-emerald-50 border-emerald-300 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-emerald-800 block">Closing / SPK</span>
                    <span className="text-sm font-black text-emerald-700 font-mono block mt-0.5">{closingLeads}</span>
                    <span className="text-[8px] text-emerald-600 font-mono">Unit Deal Terjual</span>
                  </div>
                  <div className="border border-slate-300 p-2 bg-slate-50 rounded-sm">
                    <span className="text-[8px] font-extrabold uppercase text-slate-500 block">Estimasi Omset</span>
                    <span className="text-[10px] font-black text-slate-900 font-mono block mt-1 leading-tight">
                      {closingLeads > 0 ? formatRupiah(totalEstimatedRevenue) : "Rp 0"}
                    </span>
                    <span className="text-[8px] text-slate-400 font-mono">Akad & Realisasi</span>
                  </div>
                </div>
              </div>

              {/* 4. BREAKDOWN KUALITAS PIPELINE */}
              <div className="border border-slate-200 p-2 bg-slate-50/70 rounded-sm text-[9.5px]">
                <div className="flex items-center justify-between text-slate-700 font-bold mb-1">
                  <span>Distribusi Kualitas Prospek:</span>
                  <span className="text-[8.5px] font-mono text-slate-600 font-bold">
                    Cold: {coldLeads} | Warm: {warmLeads} | Hot: {hotLeads} | Survei: {surveyLeads} | Closing: {closingLeads}
                  </span>
                </div>
                {/* Visual Segment Bar */}
                <div className="h-2.5 w-full bg-slate-200 rounded-xs overflow-hidden flex">
                  <div style={{ width: `${totalLeads ? (coldLeads / totalLeads) * 100 : 0}%` }} className="bg-sky-400 h-full" title={`Cold: ${coldLeads}`} />
                  <div style={{ width: `${totalLeads ? (warmLeads / totalLeads) * 100 : 0}%` }} className="bg-amber-400 h-full" title={`Warm: ${warmLeads}`} />
                  <div style={{ width: `${totalLeads ? (hotLeads / totalLeads) * 100 : 0}%` }} className="bg-orange-500 h-full" title={`Hot: ${hotLeads}`} />
                  <div style={{ width: `${totalLeads ? (surveyLeads / totalLeads) * 100 : 0}%` }} className="bg-purple-500 h-full" title={`Survei: ${surveyLeads}`} />
                  <div style={{ width: `${totalLeads ? (closingLeads / totalLeads) * 100 : 0}%` }} className="bg-emerald-500 h-full" title={`Closing: ${closingLeads}`} />
                </div>
              </div>

              {/* 5. TABEL RINCIAN PROSPEK & TINDAK LANJUT */}
              <div className="space-y-1">
                <div className="text-[9.5px] font-black uppercase text-slate-800 flex items-center justify-between">
                  <span>II. RINCIAN DATA PROSPEK & STATUS TINDAK LANJUT TERKINI</span>
                  <span className="text-[8.5px] font-mono text-slate-500">
                    Menampilkan {displayedLeads.length} dari {totalLeads} data terdaftar
                  </span>
                </div>

                <div className="border border-slate-400 rounded-xs overflow-hidden">
                  <table className="w-full text-left border-collapse text-[9px]">
                    <thead>
                      <tr className="bg-slate-900 text-white font-bold uppercase tracking-wider text-[8px]">
                        <th className="py-1.5 px-2 text-center w-6">No</th>
                        <th className="py-1.5 px-2">Tanggal</th>
                        <th className="py-1.5 px-2">Nama Konsumen</th>
                        <th className="py-1.5 px-2">WhatsApp / Telp</th>
                        <th className="py-1.5 px-2">Minat Proyek & Tipe</th>
                        <th className="py-1.5 px-2">Sumber Iklan</th>
                        <th className="py-1.5 px-2 text-center">Status</th>
                        <th className="py-1.5 px-2">Catatan / Progres Terakhir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300">
                      {displayedLeads.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-4 text-center text-slate-400 font-medium italic">
                            Tidak ada data prospek pada filter terpilih.
                          </td>
                        </tr>
                      ) : (
                        displayedLeads.map((lead, idx) => {
                          return (
                            <tr key={lead.id || idx} className="hover:bg-slate-50">
                              <td className="py-1 px-2 text-center font-mono text-slate-500">{idx + 1}</td>
                              <td className="py-1 px-2 font-mono whitespace-nowrap text-slate-600">
                                {lead.createdAt ? lead.createdAt.split("T")[0] : lead.tanggalMasuk || "-"}
                              </td>
                              <td className="py-1 px-2 font-bold text-slate-900">
                                {lead.nama}
                              </td>
                              <td className="py-1 px-2 font-mono text-slate-700 whitespace-nowrap">
                                +{lead.nomorWa}
                              </td>
                              <td className="py-1 px-2 text-slate-800">
                                <span className="font-semibold block">{lead.namaProyek}</span>
                                <span className="text-[8px] text-slate-500">{lead.typeMinat}</span>
                              </td>
                              <td className="py-1 px-2 text-slate-600 font-mono text-[8.5px]">
                                {lead.kategoriLeads || lead.sumber || "Meta Ads"}
                              </td>
                              <td className="py-1 px-2 text-center">
                                <span className={`px-1.5 py-0.5 rounded text-[8px] uppercase tracking-wider ${getStatusBadge(lead.status)}`}>
                                  {lead.status}
                                </span>
                              </td>
                              <td className="py-1 px-2 text-slate-700 text-[8.5px] max-w-[200px] truncate">
                                {lead.catatan || (lead.followUpHistory && lead.followUpHistory.length > 0 ? lead.followUpHistory[lead.followUpHistory.length - 1].note : "Telah dihubungi tim sales")}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 6. EVALUASI DAN REKOMENDASI KERJA */}
              <div className="border border-slate-300 p-2.5 bg-slate-50 rounded-xs text-[9.5px] space-y-1">
                <span className="font-extrabold uppercase text-slate-900 text-[8.5px] block tracking-wide">
                  III. CATATAN EVALUASI & RENCANA TINDAK LANJUT SALES:
                </span>
                <p className="text-slate-700 leading-relaxed text-justify">
                  {evaluationNote}
                </p>
              </div>

            </div>

            {/* 7. LEMBAR TANDA TANGAN RESMI (3 Pihak: Sales, Supervisor/Manager, Direktur) */}
            <div className="mt-6 pt-4 border-t-2 border-slate-800">
              <div className="grid grid-cols-3 gap-6 text-center text-[10px]">
                
                {/* Kolom 1: Disiapkan Oleh Sales */}
                <div className="space-y-10">
                  <p className="uppercase text-slate-500 text-[8px] font-extrabold tracking-widest">
                    DISIAPKAN OLEH (SALES AGENT),
                  </p>
                  <div>
                    <span className="block border-b border-slate-400 pb-1 max-w-[170px] mx-auto font-bold text-slate-950">
                      {selectedAgentFilter === "ALL" ? (currentSalesName || "Tim Sales Eksekutif") : selectedAgentFilter}
                    </span>
                    <span className="text-[8.5px] text-slate-500 font-mono tracking-wider block mt-0.5">
                      Property Consultant
                    </span>
                  </div>
                </div>

                {/* Kolom 2: Diperiksa Oleh Manager */}
                <div className="space-y-10">
                  <p className="uppercase text-slate-500 text-[8px] font-extrabold tracking-widest">
                    DIPERIKSA OLEH (SUPERVISOR / MANAGER),
                  </p>
                  <div>
                    <span className="block border-b border-slate-400 pb-1 max-w-[170px] mx-auto font-bold text-slate-950">
                      Adit Nugroho
                    </span>
                    <span className="text-[8.5px] text-slate-500 font-mono tracking-wider block mt-0.5">
                      Sales & Marketing Manager
                    </span>
                  </div>
                </div>

                {/* Kolom 3: Disetujui Oleh Direktur */}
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

              {/* Document footer notice */}
              <div className="mt-4 pt-2 border-t border-slate-200 flex items-center justify-between text-[8px] font-mono text-slate-400">
                <span>Dicetak otomatis melalui BEST Property CRM System • Integritas Data Terlindungi</span>
                <span>Halaman 1 dari 1 (Lembar Kerja Resmi)</span>
              </div>
            </div>

          </div>
        </div>

        {/* Modal Bottom Bar (Hidden when printing) */}
        <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-white shrink-0 print:hidden no-print">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Format kertas otomatis disesuaikan ke standar A4 Portrait saat dicetak atau disimpan ke PDF.</span>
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
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <Printer className="w-4 h-4 text-white" />
              <span>Cetak Dokumen Sekarang (PDF)</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
