import React, { useState, useMemo, useEffect } from "react";
import { Printer, X, Download, Filter, Calendar, UserCheck, CheckCircle2, TrendingUp, Building2, PhoneCall, ArrowUpDown, Sparkles, RefreshCw, CreditCard } from "lucide-react";
import { Lead, TeamMember, PropertyProject } from "../types";

interface PrintableSalesReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  leads: Lead[];
  crossPeriodSurveyLeads?: Lead[];
  crossPeriodRencanaLeads?: Lead[];
  currentSalesName?: string;
  startDate?: string;
  endDate?: string;
  teamMembers?: TeamMember[];
  projects?: PropertyProject[];
  activeFilterSummary?: {
    status?: string;
    source?: string;
    category?: string;
    paymentScheme?: string;
  };
}

// Robust status classification helpers matching all CRM status conventions
const isCold = (status: string) => /cold/i.test(status || "");
const isWarm = (status: string) => /warm/i.test(status || "");
const isHot = (status: string) => /hot/i.test(status || "");
const isRencanaSurvei = (status: string) => /rencana|jadwal|janji/i.test(status || "");
const isSurvey = (status: string) => !isRencanaSurvei(status) && /survey|survei|negosiasi/i.test(status || "");
const isClosing = (status: string) => /closing|akad|deal/i.test(status || "");
const isBooking = (status: string) => /booking|spk/i.test(status || "");
const isContacted = (status: string) =>
  isWarm(status) || isHot(status) || isRencanaSurvei(status) || isSurvey(status) || isBooking(status) || isClosing(status);

const matchesStatusFilter = (leadStatus: string, filterVal: string) => {
  if (filterVal === "ALL") return true;
  if (filterVal === "Hot Leads" || filterVal === "Hot") return isHot(leadStatus);
  if (filterVal === "Warm Leads" || filterVal === "Warm") return isWarm(leadStatus);
  if (filterVal === "Cold Leads" || filterVal === "Cold") return isCold(leadStatus);
  if (filterVal === "Rencana Survei" || filterVal === "Rencana") return isRencanaSurvei(leadStatus);
  if (filterVal === "Survey") return isSurvey(leadStatus);
  if (filterVal === "Booking") return isBooking(leadStatus);
  if (filterVal === "Closing") return isClosing(leadStatus);
  return leadStatus === filterVal;
};

// Priority score to bubble Hot & Warm leads to top of executive report
const getPriorityScore = (status: string) => {
  if (isClosing(status)) return 100;
  if (isBooking(status)) return 90;
  if (isSurvey(status)) return 80;
  if (isRencanaSurvei(status)) return 75;
  if (isHot(status)) return 70;
  if (isWarm(status)) return 60;
  if (isCold(status)) return 20;
  return 10; // NQ / Lost
};

export const PrintableSalesReportModal: React.FC<PrintableSalesReportModalProps> = ({
  isOpen,
  onClose,
  leads,
  crossPeriodSurveyLeads = [],
  crossPeriodRencanaLeads = [],
  currentSalesName,
  startDate,
  endDate,
  teamMembers = [],
  projects = [],
  activeFilterSummary,
}) => {
  const [selectedAgentFilter, setSelectedAgentFilter] = useState<string>(
    currentSalesName && currentSalesName !== "All" && currentSalesName !== "Semua Sales" ? currentSalesName : "ALL"
  );
  const [selectedSourceFilter, setSelectedSourceFilter] = useState<string>(
    activeFilterSummary?.source && activeFilterSummary.source !== "All" && activeFilterSummary.source !== "Semua Sumber Leads"
      ? activeFilterSummary.source
      : "ALL"
  );
  const [selectedPaymentFilter, setSelectedPaymentFilter] = useState<string>(
    activeFilterSummary?.paymentScheme && activeFilterSummary.paymentScheme !== "All" && activeFilterSummary.paymentScheme !== "Semua Skema"
      ? activeFilterSummary.paymentScheme
      : "ALL"
  );
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>(
    activeFilterSummary?.category && activeFilterSummary.category !== "All" && activeFilterSummary.category !== "Semua Kategori"
      ? activeFilterSummary.category
      : "ALL"
  );
  const [maxRowsToPrint, setMaxRowsToPrint] = useState<number>(20); // 20 fits perfectly on 1 A4 page
  const [statusFilterLocal, setStatusFilterLocal] = useState<string>("ALL");
  const [sortMode, setSortMode] = useState<"priority" | "date" | "payment" | "payment-desc">("priority");
  const [isCustomNote, setIsCustomNote] = useState<boolean>(false);
  const [evaluationNote, setEvaluationNote] = useState<string>("");

  // Sync filters whenever modal opens or props change
  useEffect(() => {
    if (activeFilterSummary?.source && activeFilterSummary.source !== "All" && activeFilterSummary.source !== "Semua Sumber Leads") {
      setSelectedSourceFilter(activeFilterSummary.source);
    } else {
      setSelectedSourceFilter("ALL");
    }
  }, [activeFilterSummary?.source, isOpen]);

  useEffect(() => {
    if (activeFilterSummary?.category && activeFilterSummary.category !== "All" && activeFilterSummary.category !== "Semua Kategori") {
      setSelectedCategoryFilter(activeFilterSummary.category);
    } else {
      setSelectedCategoryFilter("ALL");
    }
  }, [activeFilterSummary?.category, isOpen]);

  useEffect(() => {
    if (activeFilterSummary?.paymentScheme && activeFilterSummary.paymentScheme !== "All" && activeFilterSummary.paymentScheme !== "Semua Skema") {
      setSelectedPaymentFilter(activeFilterSummary.paymentScheme);
    } else {
      setSelectedPaymentFilter("ALL");
    }
  }, [activeFilterSummary?.paymentScheme, isOpen]);

  useEffect(() => {
    if (currentSalesName && currentSalesName !== "All" && currentSalesName !== "Semua Sales") {
      setSelectedAgentFilter(currentSalesName);
    } else {
      setSelectedAgentFilter("ALL");
    }
  }, [currentSalesName, isOpen]);

  const availableSources = useMemo(() => {
    const s = new Set<string>();
    leads.forEach((l) => {
      const src = l.sumberLeads || (l as any).sumberLead || (l as any).sumber;
      if (src && typeof src === "string" && src.trim()) s.add(src.trim());
    });
    (crossPeriodSurveyLeads || []).forEach((l) => {
      const src = l.sumberLeads || (l as any).sumberLead || (l as any).sumber;
      if (src && typeof src === "string" && src.trim()) s.add(src.trim());
    });
    return Array.from(s).sort();
  }, [leads, crossPeriodSurveyLeads]);

  // Base filter by sales agent, status, source & payment scheme for cohort leads (entered in period)
  const filteredForPrint = useMemo(() => {
    return leads.filter((l) => {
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
      if (selectedCategoryFilter !== "ALL") {
        const cat = (l.kategoriLeads || "").trim().toLowerCase();
        const target = selectedCategoryFilter.trim().toLowerCase();
        const normCat = cat.replace(/[\s-_]+/g, "");
        const normTarget = target.replace(/[\s-_]+/g, "");
        if (normCat !== normTarget) {
          const srcNorm = (l.sumberLeads || (l as any).sumberLead || (l as any).sumber || "").trim().toLowerCase().replace(/[\s-_]+/g, "");
          if (!(normTarget === "walkin" && srcNorm === "walkin")) {
            return false;
          }
        }
      }
      if (selectedSourceFilter !== "ALL") {
        const leadSrc = (l.sumberLeads || (l as any).sumberLead || (l as any).sumber || "Lain-lain").trim().toLowerCase();
        const target = selectedSourceFilter.trim().toLowerCase();
        const normSrc = leadSrc.replace(/[\s-_]+/g, "");
        const normTarget = target.replace(/[\s-_]+/g, "");
        if (leadSrc !== target && normSrc !== normTarget) {
          const catNorm = (l.kategoriLeads || "").trim().toLowerCase().replace(/[\s-_]+/g, "");
          if (!(normTarget === "walkin" && catNorm === "walkin")) {
            return false;
          }
        }
      }
      if (selectedPaymentFilter !== "ALL") {
        const leadPayment = (l.pembayaran || "").trim();
        if (leadPayment.toLowerCase() !== selectedPaymentFilter.toLowerCase()) {
          return false;
        }
      }
      return true;
    });
  }, [leads, selectedAgentFilter, statusFilterLocal, selectedCategoryFilter, selectedSourceFilter, selectedPaymentFilter, teamMembers]);

  // Filter cross-period survey leads by selected agent, source & payment scheme
  const filteredCrossPeriodSurveys = useMemo(() => {
    if (!crossPeriodSurveyLeads || crossPeriodSurveyLeads.length === 0) return [];
    return crossPeriodSurveyLeads.filter((l) => {
      if (selectedAgentFilter !== "ALL") {
        const matchAgent =
          l.assignedSalesName === selectedAgentFilter ||
          l.inputtedBySalesName === selectedAgentFilter ||
          teamMembers.find((m) => m.id === l.assignedSalesId)?.name === selectedAgentFilter;
        if (!matchAgent) return false;
      }
      if (statusFilterLocal !== "ALL" && !matchesStatusFilter(l.status, statusFilterLocal)) {
        return false;
      }
      if (selectedCategoryFilter !== "ALL") {
        const cat = (l.kategoriLeads || "").trim().toLowerCase();
        const target = selectedCategoryFilter.trim().toLowerCase();
        const normCat = cat.replace(/[\s-_]+/g, "");
        const normTarget = target.replace(/[\s-_]+/g, "");
        if (normCat !== normTarget) {
          const srcNorm = (l.sumberLeads || (l as any).sumberLead || (l as any).sumber || "").trim().toLowerCase().replace(/[\s-_]+/g, "");
          if (!(normTarget === "walkin" && srcNorm === "walkin")) {
            return false;
          }
        }
      }
      if (selectedSourceFilter !== "ALL") {
        const leadSrc = (l.sumberLeads || (l as any).sumberLead || (l as any).sumber || "Lain-lain").trim().toLowerCase();
        const target = selectedSourceFilter.trim().toLowerCase();
        const normSrc = leadSrc.replace(/[\s-_]+/g, "");
        const normTarget = target.replace(/[\s-_]+/g, "");
        if (leadSrc !== target && normSrc !== normTarget) {
          const catNorm = (l.kategoriLeads || "").trim().toLowerCase().replace(/[\s-_]+/g, "");
          if (!(normTarget === "walkin" && catNorm === "walkin")) {
            return false;
          }
        }
      }
      if (selectedPaymentFilter !== "ALL") {
        const leadPayment = (l.pembayaran || "").trim();
        if (leadPayment.toLowerCase() !== selectedPaymentFilter.toLowerCase()) {
          return false;
        }
      }
      return true;
    });
  }, [crossPeriodSurveyLeads, selectedAgentFilter, statusFilterLocal, selectedCategoryFilter, selectedSourceFilter, selectedPaymentFilter, teamMembers]);

  // Filter cross-period rencana survey leads by selected agent, source & payment scheme
  const filteredCrossPeriodRencana = useMemo(() => {
    if (!crossPeriodRencanaLeads || crossPeriodRencanaLeads.length === 0) return [];
    return crossPeriodRencanaLeads.filter((l) => {
      if (selectedAgentFilter !== "ALL") {
        const matchAgent =
          l.assignedSalesName === selectedAgentFilter ||
          l.inputtedBySalesName === selectedAgentFilter ||
          teamMembers.find((m) => m.id === l.assignedSalesId)?.name === selectedAgentFilter;
        if (!matchAgent) return false;
      }
      if (statusFilterLocal !== "ALL" && !matchesStatusFilter(l.status, statusFilterLocal)) {
        return false;
      }
      if (selectedCategoryFilter !== "ALL") {
        const cat = (l.kategoriLeads || "").trim().toLowerCase();
        const target = selectedCategoryFilter.trim().toLowerCase();
        const normCat = cat.replace(/[\s-_]+/g, "");
        const normTarget = target.replace(/[\s-_]+/g, "");
        if (normCat !== normTarget) {
          const srcNorm = (l.sumberLeads || (l as any).sumberLead || (l as any).sumber || "").trim().toLowerCase().replace(/[\s-_]+/g, "");
          if (!(normTarget === "walkin" && srcNorm === "walkin")) {
            return false;
          }
        }
      }
      if (selectedSourceFilter !== "ALL") {
        const leadSrc = (l.sumberLeads || (l as any).sumberLead || (l as any).sumber || "Lain-lain").trim().toLowerCase();
        const target = selectedSourceFilter.trim().toLowerCase();
        const normSrc = leadSrc.replace(/[\s-_]+/g, "");
        const normTarget = target.replace(/[\s-_]+/g, "");
        if (leadSrc !== target && normSrc !== normTarget) {
          const catNorm = (l.kategoriLeads || "").trim().toLowerCase().replace(/[\s-_]+/g, "");
          if (!(normTarget === "walkin" && catNorm === "walkin")) {
            return false;
          }
        }
      }
      if (selectedPaymentFilter !== "ALL") {
        const leadPayment = (l.pembayaran || "").trim();
        if (leadPayment.toLowerCase() !== selectedPaymentFilter.toLowerCase()) {
          return false;
        }
      }
      return true;
    });
  }, [crossPeriodRencanaLeads, selectedAgentFilter, statusFilterLocal, selectedCategoryFilter, selectedSourceFilter, selectedPaymentFilter, teamMembers]);

  // Combined leads for display table and comprehensive metric reporting
  const combinedLeadsForPrint = useMemo(() => {
    const map = new Map<string, Lead>();
    filteredForPrint.forEach((l) => map.set(l.id, l));
    filteredCrossPeriodSurveys.forEach((l) => {
      if (!map.has(l.id)) {
        map.set(l.id, l);
      }
    });
    filteredCrossPeriodRencana.forEach((l) => {
      if (!map.has(l.id)) {
        map.set(l.id, l);
      }
    });
    return Array.from(map.values());
  }, [filteredForPrint, filteredCrossPeriodSurveys, filteredCrossPeriodRencana]);

  // Compute metrics
  const totalLeads = filteredForPrint.length;
  const contactedLeads = filteredForPrint.filter((l) => isContacted(l.status)).length;

  // Rencana Survei (Janji Temu / Appointment)
  const periodRencanaLeads = filteredForPrint.filter((l) => isRencanaSurvei(l.status)).length;
  const crossPeriodRencanaCount = filteredCrossPeriodRencana.length;
  const totalRencanaLeads = periodRencanaLeads + crossPeriodRencanaCount;
  const rencanaPercentage = totalLeads > 0 ? ((totalRencanaLeads / totalLeads) * 100).toFixed(1) : "0.0";

  // Survei Fisik (Hadir Nyata di Lokasi Proyek)
  const periodSurveyLeads = filteredForPrint.filter((l) => isSurvey(l.status)).length;
  const crossPeriodSurveyCount = filteredCrossPeriodSurveys.length;
  const totalSurveyLeads = periodSurveyLeads + crossPeriodSurveyCount;
  const surveyLeads = totalSurveyLeads; // For backwards compatibility and KPI cards
  const surveyPercentage = totalLeads > 0 ? ((totalSurveyLeads / totalLeads) * 100).toFixed(1) : "0.0";

  const closingLeads = filteredForPrint.filter((l) => isClosing(l.status)).length;
  const bookingLeads = filteredForPrint.filter((l) => isBooking(l.status)).length;
  const hotLeads = filteredForPrint.filter((l) => isHot(l.status)).length;
  const warmLeads = filteredForPrint.filter((l) => isWarm(l.status)).length;
  const coldLeads = filteredForPrint.filter((l) => isCold(l.status)).length;
  const nqLeads = filteredForPrint.filter((l) => /not qualified|nq|lost/i.test(l.status)).length;

  const followUpPercentage = totalLeads > 0 ? Math.round((contactedLeads / totalLeads) * 100) : 0;
  const uncontactedCount = Math.max(0, totalLeads - contactedLeads);

  // Type interest breakdown
  const typeElysiumCount = filteredForPrint.filter((l) => /elysium/i.test(l.typeMinat || "")).length;
  const typeKalistaCount = filteredForPrint.filter((l) => /kalista/i.test(l.typeMinat || "")).length;
  const typeOtherCount = Math.max(0, totalLeads - typeElysiumCount - typeKalistaCount);

  // Payment scheme breakdown
  const paymentKprCount = filteredForPrint.filter((l) => /kpr/i.test(l.pembayaran || "")).length;
  const paymentBertahapCount = filteredForPrint.filter((l) => /bertahap/i.test(l.pembayaran || "")).length;
  const paymentCashCount = filteredForPrint.filter((l) => /keras|tunai|cash$/i.test(l.pembayaran || "")).length;

  // Approximate revenue from closing leads
  const totalEstimatedRevenue = closingLeads * 650000000;

  // Hot lead names for executive summary
  const hotLeadNames = filteredForPrint.filter((l) => isHot(l.status)).map((l) => l.nama);

  // Intelligent, dynamic executive insights
  const autoGeneratedEvaluation = useMemo(() => {
    const pName = projects[0]?.name || "Arcadia Townhouse Cimahi";
    const leadNamesStr = hotLeadNames.length > 0 ? `(${hotLeadNames.slice(0, 3).join(", ")})` : "";

    let point1 = `1. FAKTA PIPELINE: Dari total ${totalLeads} prospek terdaftar pada cluster ${pName}, ${contactedLeads} prospek (${followUpPercentage}%) telah terhubung tindak lanjut aktif, sedangkan ${uncontactedCount} prospek (${100 - followUpPercentage}%) masih berstatus Cold menunggu kontak pertama.`;

    let point2 = "";
    if (hotLeads > 0) {
      point2 = `2. PRIORITAS KONVERSI: Terdapat ${hotLeads} Hot Leads berprospek tinggi ${leadNamesStr} yang telah menunjukkan minat kunjungan/pembelian. Target utama minggu ini adalah merealisasikan janji temu survei unit contoh ke lokasi bersama tim supervisor.`;
    } else if (totalRencanaLeads > 0) {
      point2 = `2. PRIORITAS RENCANA SURVEI: Terdapat ${totalRencanaLeads} prospek yang telah menjadwalkan janji temu survei. Lakukan konfirmasi kehadiran H-1 secara intensif agar realisasi kunjungan fisik di lokasi tercapai maksimal.`;
    } else if (totalSurveyLeads > 0) {
      point2 = `2. PRIORITAS SURVEI: ${totalSurveyLeads} prospek telah melaksanakan survei fisik lokasi ${crossPeriodSurveyCount > 0 ? `(termasuk ${crossPeriodSurveyCount} hasil follow-up database lama)` : ""}. Diperlukan asistensi on-site untuk percepatan SPK/booking fee dan kelengkapan berkas KPR.`;
    } else if (warmLeads > 0) {
      point2 = `2. PRIORITAS KONVERSI: Mengeskalasi ${warmLeads} Warm Leads melalui materi visual & simulasi angsuran agar berminat menjadwalkan survei fisik ke cluster.`;
    } else {
      point2 = `2. PRIORITAS TINDAKAN: Lakukan re-engagement melalui WhatsApp penawaran promo perdana guna mengaktifkan kembali minat calon konsumen.`;
    }

    let point3 = "";
    if (uncontactedCount > 0) {
      point3 = `3. REKOMENDASI MANAJEMEN: Terapkan SOP respon 1x24 jam untuk ${uncontactedCount} prospek Cold agar tidak terjadi lead decay. Minat unit terkonsentrasi pada tipe ${
        typeElysiumCount >= typeKalistaCount ? "Elysium 65" : "Kalista 45"
      } dengan preferensi bayar ${paymentKprCount >= paymentBertahapCount ? "KPR Bank" : "Cash"}. Lakukan redistribusi leads jika sales overload.`;
    } else {
      point3 = `3. REKOMENDASI MANAJEMEN: Pertahankan respon cepat dan koordinasikan penyiapan simulasi persetujuan KPR bank rekanan secara proaktif.`;
    }

    return `${point1}\n${point2}\n${point3}`;
  }, [totalLeads, contactedLeads, followUpPercentage, uncontactedCount, hotLeads, hotLeadNames, totalRencanaLeads, totalSurveyLeads, crossPeriodSurveyCount, warmLeads, typeElysiumCount, typeKalistaCount, paymentKprCount, paymentBertahapCount, projects]);

  // Sync auto-generated note unless customized
  useEffect(() => {
    if (!isCustomNote) {
      setEvaluationNote(autoGeneratedEvaluation);
    }
  }, [autoGeneratedEvaluation, isCustomNote]);

  // Sort leads: Priority vs Date vs Payment Scheme
  const sortedLeads = useMemo(() => {
    const list = [...combinedLeadsForPrint];
    if (sortMode === "priority") {
      return list.sort((a, b) => {
        const scoreDiff = getPriorityScore(b.status) - getPriorityScore(a.status);
        if (scoreDiff !== 0) return scoreDiff;
        const dateA = a.createdAt || a.tanggalMasuk || "";
        const dateB = b.createdAt || b.tanggalMasuk || "";
        return dateB.localeCompare(dateA);
      });
    } else if (sortMode === "payment") {
      return list.sort((a, b) => {
        const payA = a.pembayaran || "";
        const payB = b.pembayaran || "";
        const comp = payA.localeCompare(payB);
        if (comp !== 0) return comp;
        const scoreDiff = getPriorityScore(b.status) - getPriorityScore(a.status);
        if (scoreDiff !== 0) return scoreDiff;
        const dateA = a.createdAt || a.tanggalMasuk || "";
        const dateB = b.createdAt || b.tanggalMasuk || "";
        return dateB.localeCompare(dateA);
      });
    } else if (sortMode === "payment-desc") {
      return list.sort((a, b) => {
        const payA = a.pembayaran || "";
        const payB = b.pembayaran || "";
        const comp = payB.localeCompare(payA);
        if (comp !== 0) return comp;
        const scoreDiff = getPriorityScore(b.status) - getPriorityScore(a.status);
        if (scoreDiff !== 0) return scoreDiff;
        const dateA = a.createdAt || a.tanggalMasuk || "";
        const dateB = b.createdAt || b.tanggalMasuk || "";
        return dateB.localeCompare(dateA);
      });
    } else {
      return list.sort((a, b) => {
        const dateA = a.createdAt || a.tanggalMasuk || "";
        const dateB = b.createdAt || b.tanggalMasuk || "";
        return dateB.localeCompare(dateA);
      });
    }
  }, [combinedLeadsForPrint, sortMode]);

  const displayedLeads = sortedLeads.slice(0, maxRowsToPrint);

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  // Dedicated, isolated print function to guarantee NO BLANK PAGES and PERFECT PRINT
  const handlePrint = () => {
    const reportElement = document.getElementById("printable-sales-report-sheet");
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
          margin: 8mm 10mm 8mm 10mm;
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
    if (isRencanaSurvei(status)) return "bg-cyan-100 text-cyan-800 font-bold border border-cyan-300";
    if (isHot(status)) return "bg-orange-100 text-orange-800 font-black border border-orange-300";
    if (isWarm(status)) return "bg-amber-100 text-amber-800 font-bold border border-amber-300";
    if (/not qualified|nq/i.test(status)) return "bg-rose-100 text-rose-800 font-semibold border border-rose-300";
    if (isCold(status)) return "bg-blue-100 text-blue-800 font-semibold border border-blue-200";
    return "bg-slate-100 text-slate-700 border border-slate-300";
  };

  const getPaymentBadge = (pay: string) => {
    if (/kpr/i.test(pay || "")) return "bg-blue-100 text-blue-800 border-blue-300 font-bold";
    if (/bertahap/i.test(pay || "")) return "bg-amber-100 text-amber-800 border-amber-300 font-bold";
    if (/keras|tunai|cash/i.test(pay || "")) return "bg-emerald-100 text-emerald-800 border-emerald-300 font-bold";
    return "bg-slate-100 text-slate-700 border-slate-300";
  };

  // Smart Tagging Interface & Detection Engine for Rapid Lead Quality Audits
  interface SmartTag {
    label: string;
    bg: string;
    text: string;
    border: string;
    icon?: string;
  }

  const extractSmartTags = (text: string): SmartTag[] => {
    if (!text) return [];
    const lower = text.toLowerCase();
    const tags: SmartTag[] = [];

    // 1. BI Checking / SLIK OJK (Tolak/Kendala Bank)
    if (
      lower.includes("bi checking") || lower.includes("checking") ||
      lower.includes("slik") || lower.includes("kolek") || lower.includes("kol ") ||
      lower.includes("blacklist") || lower.includes("pinjol") || lower.includes("angsuran macet")
    ) {
      tags.push({
        label: "SLIK / BI Checking",
        bg: "bg-red-50",
        text: "text-red-700",
        border: "border-red-300",
        icon: "🔴"
      });
    }

    // 2. Potensial Cash / Siap UTJ (High Intent)
    if (
      lower.includes("cash keras") || lower.includes("bayar cash") ||
      lower.includes("tunai") || lower.includes("siap booking") ||
      lower.includes("keep unit") || lower.includes("booking fee") ||
      lower.includes("pilih unit")
    ) {
      tags.push({
        label: "Potensial Cash / UTJ",
        bg: "bg-emerald-50",
        text: "text-emerald-700",
        border: "border-emerald-300",
        icon: "🟢"
      });
    }

    // 3. Kendala Usia / Limit Plafon KPR
    if (
      lower.includes("usia") || lower.includes("umur") ||
      lower.includes("tenor pendek") || lower.includes("angsuran tinggi") ||
      lower.includes("angsuran sudah tinggi") || lower.includes("turun plafon") ||
      lower.includes("plafon turun") || lower.includes("reject kpr") ||
      lower.includes("tolak kpr") || lower.includes("kpr ditolak")
    ) {
      tags.push({
        label: "Kendala KPR / Usia",
        bg: "bg-orange-50",
        text: "text-orange-700",
        border: "border-orange-300",
        icon: "🟠"
      });
    }

    // 4. Low Budget / Dana Terbatas
    if (
      lower.includes("low budget") || lower.includes("budget") ||
      lower.includes("anggaran") || lower.includes("kemahalan") ||
      lower.includes("gaji hanya") || lower.includes("dana belum") ||
      lower.includes("cari subsidi") || lower.includes("dp belum")
    ) {
      tags.push({
        label: "Low Budget",
        bg: "bg-amber-50",
        text: "text-amber-700",
        border: "border-amber-300",
        icon: "🟡"
      });
    }

    // 5. Mundur / Skip / Batal
    if (
      lower.includes("skip") || lower.includes("batal") ||
      lower.includes("mundur") || lower.includes("tidak jadi") ||
      lower.includes("cancel") || lower.includes("gagal") ||
      lower.includes("tidak minat")
    ) {
      tags.push({
        label: "Mundur / Batal",
        bg: "bg-rose-50",
        text: "text-rose-700",
        border: "border-rose-300",
        icon: "⚪"
      });
    }

    // 6. Rembuk Keluarga / Diskusi Suami-Istri-Anak
    if (
      lower.includes("rembuk") || lower.includes("keluarga") ||
      lower.includes("ajak anak") || lower.includes("ajak suami") ||
      lower.includes("ajak istri") || lower.includes("tanya suami") ||
      lower.includes("tanya istri") || lower.includes("tanya orang tua")
    ) {
      tags.push({
        label: "Rembuk Keluarga",
        bg: "bg-blue-50",
        text: "text-blue-700",
        border: "border-blue-300",
        icon: "🔵"
      });
    }

    // 7. Follow-Up Belum Respon
    if (
      lower.includes("ceklis 2") || lower.includes("ceklis 1") ||
      lower.includes("belum respon") || lower.includes("belum balas") ||
      lower.includes("belum bales") || lower.includes("tidak aktif") ||
      lower.includes("centang 1")
    ) {
      tags.push({
        label: "Belum Respon",
        bg: "bg-purple-50",
        text: "text-purple-700",
        border: "border-purple-300",
        icon: "🟣"
      });
    }

    return tags;
  };

  // Helper to sanitize lead progress notes and prepend Smart Tagging badges
  const renderCleanNote = (lead: Lead) => {
    const rawNote = lead.catatan || (lead.followUpHistory && lead.followUpHistory.length > 0 ? lead.followUpHistory[lead.followUpHistory.length - 1].note : "");
    if (!rawNote || rawNote.startsWith("Lead ditambahkan ke dalam sistem CRM")) {
      return <span className="text-slate-400 italic font-mono text-[8px]">Menunggu kontak pertama sales</span>;
    }

    const tags = extractSmartTags(rawNote);

    return (
      <div className="space-y-1">
        {tags.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            {tags.map((t, idx) => (
              <span
                key={idx}
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[7px] font-bold border print:border print:text-black ${t.bg} ${t.text} ${t.border}`}
              >
                <span>{t.icon}</span>
                <span>{t.label}</span>
              </span>
            ))}
          </div>
        )}
        <div className="text-slate-800 font-semibold text-[8.5px] leading-snug">
          {rawNote}
        </div>
      </div>
    );
  };

  if (!isOpen) return null;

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
              <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
                <span>Pratinjau Lembar Cetak Kinerja & Prospek Sales</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 font-mono">
                  Primary Cluster Arcadia
                </span>
              </h2>
              <p className="text-[10px] text-slate-400">
                Format Eksekutif Siap Cetak (A4 Standard) untuk evaluasi mingguan & rapat manajemen
              </p>
            </div>
          </div>

          {/* Quick controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Sales Selector */}
            <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg text-xs">
              <span className="text-[10px] text-slate-400">Sales:</span>
              <select
                value={selectedAgentFilter}
                onChange={(e) => setSelectedAgentFilter(e.target.value)}
                className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900 text-white">Semua Tim Sales</option>
                {Array.from(
                  new Set(
                    teamMembers
                      .filter(t => !t.isDeleted && (t.status || "active") === "active")
                      .map((t) => t.name)
                      .filter(Boolean)
                  )
                ).map((name) => (
                  <option key={name} value={name} className="bg-slate-900 text-white">
                    {name}
                  </option>
                ))}
              </select>
            </div>

            {/* Kategori Leads Selector */}
            <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg text-xs">
              <span className="text-[10px] text-slate-400">Kat:</span>
              <select
                value={selectedCategoryFilter}
                onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                className="bg-transparent text-orange-300 text-xs font-semibold focus:outline-none cursor-pointer"
                title="Filter Kategori Leads pada Cetakan"
              >
                <option value="ALL" className="bg-slate-900 text-white">Semua Kategori</option>
                <option value="Database Baru" className="bg-slate-900 text-white">Database Baru</option>
                <option value="Database Lama" className="bg-slate-900 text-white">Database Lama</option>
                <option value="Walk-In" className="bg-slate-900 text-white">Walk-In</option>
                <option value="Event" className="bg-slate-900 text-white">Event</option>
              </select>
            </div>

            {/* Sumber Leads Selector */}
            <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg text-xs">
              <span className="text-[10px] text-slate-400">Sumber:</span>
              <select
                value={selectedSourceFilter}
                onChange={(e) => setSelectedSourceFilter(e.target.value)}
                className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900 text-white">Semua Sumber</option>
                {availableSources.map((src) => (
                  <option key={src} value={src} className="bg-slate-900 text-white">
                    {src}
                  </option>
                ))}
              </select>
            </div>

            {/* Metode Bayar Selector */}
            <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg text-xs border border-slate-700">
              <CreditCard className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="text-[10px] text-slate-400">Bayar:</span>
              <select
                value={selectedPaymentFilter}
                onChange={(e) => setSelectedPaymentFilter(e.target.value)}
                className="bg-transparent text-emerald-300 text-xs font-semibold focus:outline-none cursor-pointer"
                title="Filter Skema Pembayaran pada Cetakan"
              >
                <option value="ALL" className="bg-slate-900 text-white">Semua Skema</option>
                <option value="KPR" className="bg-slate-900 text-white">KPR Bank</option>
                <option value="Cash Bertahap" className="bg-slate-900 text-white">Cash Bertahap</option>
                <option value="Cash Keras" className="bg-slate-900 text-white">Cash Keras</option>
              </select>
            </div>

            {/* Smart Sort Mode */}
            <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg text-xs">
              <span className="text-[10px] text-slate-400">Urutan:</span>
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as any)}
                className="bg-transparent text-amber-300 text-xs font-semibold focus:outline-none cursor-pointer"
                title="Urutkan prioritas Hot/Warm di atas atau metode pembayaran"
              >
                <option value="priority" className="bg-slate-900 text-white">★ Prioritas (Hot/Warm First)</option>
                <option value="date" className="bg-slate-900 text-white">Tanggal Terbaru Masuk</option>
                <option value="payment" className="bg-slate-900 text-white">Metode Bayar (KPR - Cash)</option>
                <option value="payment-desc" className="bg-slate-900 text-white">Metode Bayar (Cash - KPR)</option>
              </select>
            </div>

            {/* Rows to Print (A4 1-Page vs All) */}
            <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg text-xs">
              <span className="text-[10px] text-slate-400">Kepadatan:</span>
              <select
                value={maxRowsToPrint}
                onChange={(e) => setMaxRowsToPrint(Number(e.target.value))}
                className="bg-transparent text-emerald-400 text-xs font-semibold focus:outline-none cursor-pointer"
                title="Pilih 20 baris agar pas di 1 lembar A4 tanpa meluber ke halaman 2"
              >
                <option value={20} className="bg-slate-900 text-white">Pas 1 Lembar A4 (Top 20 Leads)</option>
                <option value={30} className="bg-slate-900 text-white">30 Leads Prioritas</option>
                <option value={50} className="bg-slate-900 text-white">50 Leads Lengkap</option>
                <option value={999} className="bg-slate-900 text-white">Tampilkan Semua ({totalLeads})</option>
              </select>
            </div>

            <button
              onClick={handlePrint}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95"
            >
              <Printer className="w-3.5 h-3.5 text-white" />
              <span>Cetak Laporan (PDF)</span>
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
            className="printable-document bg-white text-slate-900 p-7 sm:p-9 shadow-lg border border-slate-300 w-full max-w-[850px] min-h-[1080px] flex flex-col justify-between print:shadow-none print:border-none print:p-0 print:max-w-none print:min-h-0 text-[10.5px] leading-tight font-sans"
          >
            
            {/* DOCUMENT CONTENT WRAPPER */}
            <div className="space-y-3.5">
              
              {/* 1. KOP RESMI PERUSAHAAN */}
              <div className="border-b-2 border-slate-900 pb-2.5 relative">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center font-black text-base tracking-wider">
                      BEST
                    </div>
                    <div>
                      <h1 className="text-[15px] font-black tracking-tight text-slate-950 uppercase leading-none">
                        PT Bhumi Elok Sentosa
                      </h1>
                      <p className="text-[9.5px] text-slate-600 font-medium tracking-wide mt-0.5">
                        Divisi Pemasaran & Manajemen Penjualan Properti Terpadu (CRM)
                      </p>
                      <p className="text-[8.5px] text-slate-500 font-mono mt-0.5">
                        Arcadia Townhouse - Jalan somawinata, cipageran, Bandung Barat
                      </p>
                    </div>
                  </div>

                  <div className="text-right border border-slate-400 rounded-sm p-1 px-2.5 bg-slate-50">
                    <span className="text-[7.5px] font-extrabold block text-slate-500 uppercase tracking-widest leading-none">
                      Klasifikasi
                    </span>
                    <span className="text-[9.5px] font-black text-emerald-700 block tracking-normal uppercase leading-tight mt-0.5">
                      DOKUMEN RESMI
                    </span>
                    <span className="text-[7.5px] font-mono text-slate-400 block mt-0.5">
                      NO: BEST/SLS/{new Date().getFullYear()}/{String(new Date().getMonth() + 1).padStart(2, "0")}
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 pt-1.5 border-t border-slate-300 text-center">
                  <h2 className="text-[13px] font-black uppercase text-slate-900 tracking-wider">
                    LAPORAN KINERJA & TINDAK LANJUT PROSPEK SALES
                  </h2>
                  <p className="text-[9px] text-slate-600 font-mono uppercase tracking-wide">
                    PRODUK PRIMARY: ARCADIA TOWNHOUSE CIMAHI • SALES PIPELINE & ACTION REPORT
                  </p>
                </div>
              </div>

              {/* 2. METADATA DOKUMEN */}
              <div className="grid grid-cols-4 gap-2 text-[9.5px] bg-slate-50 border border-slate-300 p-2 rounded-sm">
                <div>
                  <span className="text-slate-500 block uppercase text-[8px] font-bold tracking-wider leading-none mb-0.5">
                    Nama Sales Agent:
                  </span>
                  <span className="font-extrabold text-slate-900 text-[10.5px]">
                    {selectedAgentFilter === "ALL" ? (currentSalesName || "Seluruh Tim Sales") : selectedAgentFilter}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase text-[8px] font-bold tracking-wider leading-none mb-0.5">
                    Periode Laporan:
                  </span>
                  <span className="font-bold text-slate-800">
                    {displayPeriod()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase text-[8px] font-bold tracking-wider leading-none mb-0.5">
                    Tanggal Cetak:
                  </span>
                  <span className="font-bold text-slate-800">
                    {printDateStr}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block uppercase text-[8px] font-bold tracking-wider leading-none mb-0.5">
                    Total Prospek Masuk:
                  </span>
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="font-black text-indigo-700 text-[10.5px]">
                      {totalLeads} Prospek
                    </span>
                    {selectedCategoryFilter !== "ALL" && (
                      <span className="text-[7.5px] font-bold text-orange-800 bg-orange-100 px-1 py-0.2 rounded border border-orange-300">
                        {selectedCategoryFilter}
                      </span>
                    )}
                    {selectedPaymentFilter !== "ALL" && (
                      <span className="text-[7.5px] font-bold text-emerald-800 bg-emerald-100 px-1 py-0.2 rounded border border-emerald-300">
                        {selectedPaymentFilter}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. KPI SCORECARD MINGGUAN / BULANAN (1 Baris Ringkas) */}
              <div>
                <div className="text-[9px] font-black uppercase text-slate-800 mb-1 flex items-center justify-between">
                  <span>I. INDIKATOR KINERJA UTAMA (KEY PERFORMANCE INDICATORS)</span>
                  <span className="text-[8px] font-mono text-slate-500">Rasio Respon Target: 100%</span>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center">
                  <div className="border border-slate-300 p-1 bg-slate-50 rounded-sm">
                    <span className="text-[7px] font-extrabold uppercase text-slate-500 block">Total Prospek</span>
                    <span className="text-xs font-black text-slate-900 font-mono block mt-0.5">{totalLeads}</span>
                    <span className="text-[7px] text-slate-400 font-mono">100% Masuk</span>
                  </div>
                  <div className={`border p-1 rounded-sm ${followUpPercentage < 50 ? 'border-amber-300 bg-amber-50/50' : 'border-slate-300 bg-slate-50'}`}>
                    <span className="text-[7px] font-extrabold uppercase text-slate-700 block">Dihubungi (FU)</span>
                    <span className={`text-xs font-black font-mono block mt-0.5 ${followUpPercentage < 50 ? 'text-amber-800' : 'text-blue-700'}`}>
                      {contactedLeads}
                    </span>
                    <span className="text-[7px] font-mono font-bold text-slate-500">
                      {followUpPercentage}% Tergapai
                    </span>
                  </div>
                  <div className="border border-orange-300 p-1 bg-orange-50/60 rounded-sm">
                    <span className="text-[7px] font-extrabold uppercase text-orange-800 block">Hot Leads</span>
                    <span className="text-xs font-black text-orange-700 font-mono block mt-0.5">{hotLeads}</span>
                    <span className="text-[7px] text-orange-600 font-mono">Siap Survei/SPK</span>
                  </div>
                  <div className="border border-cyan-300 p-1 bg-cyan-50/60 rounded-sm">
                    <span className="text-[7px] font-extrabold uppercase text-cyan-800 block">Rencana Survei</span>
                    <span className="text-xs font-black text-cyan-700 font-mono block mt-0.5">{totalRencanaLeads}</span>
                    <span className="text-[7px] text-cyan-600 font-mono font-bold block">
                      {rencanaPercentage}% Jadwal
                    </span>
                    {crossPeriodRencanaCount > 0 && (
                      <span className="text-[6px] text-cyan-700 font-bold block leading-tight mt-0.5">
                        +{crossPeriodRencanaCount} follow-up lalu
                      </span>
                    )}
                  </div>
                  <div className="border border-emerald-300 p-1 bg-emerald-50/60 rounded-sm">
                    <span className="text-[7px] font-extrabold uppercase text-emerald-800 block">Survei Fisik</span>
                    <span className="text-xs font-black text-emerald-700 font-mono block mt-0.5">{totalSurveyLeads}</span>
                    <span className="text-[7px] text-emerald-600 font-mono font-bold block">
                      {surveyPercentage}% Visit
                    </span>
                    {crossPeriodSurveyCount > 0 && (
                      <span className="text-[6px] text-amber-700 font-bold block leading-tight mt-0.5">
                        +{crossPeriodSurveyCount} follow-up lalu
                      </span>
                    )}
                  </div>
                  <div className="border border-slate-300 p-1 bg-purple-50/70 border-purple-300 rounded-sm">
                    <span className="text-[7px] font-extrabold uppercase text-purple-800 block">Closing / SPK</span>
                    <span className="text-xs font-black text-purple-700 font-mono block mt-0.5">{closingLeads}</span>
                    <span className="text-[7px] text-purple-600 font-mono">Unit Terjual</span>
                  </div>
                  <div className="border border-slate-300 p-1 bg-slate-50 rounded-sm">
                    <span className="text-[7px] font-extrabold uppercase text-slate-500 block">Estimasi Omset</span>
                    <span className="text-[8.5px] font-black text-slate-900 font-mono block mt-1 leading-tight">
                      {closingLeads > 0 ? formatRupiah(totalEstimatedRevenue) : "Rp 0"}
                    </span>
                    <span className="text-[7px] text-slate-400 font-mono">Akad & Realisasi</span>
                  </div>
                </div>
              </div>

              {/* 4. BREAKDOWN GANDA: KUALITAS PIPELINE & MINAT KONSUMEN (EXECUTIVE DECISION DATA) */}
              <div className="grid grid-cols-12 gap-2 text-[9px]">
                
                {/* 4A: Distribusi Kualitas Prospek */}
                <div className="col-span-6 border border-slate-200 p-2 bg-slate-50/70 rounded-sm space-y-1">
                  <div className="flex items-center justify-between text-slate-700 font-bold text-[8.5px]">
                    <span>Status Pipeline Prospek:</span>
                    <span className="font-mono text-slate-600">
                      Cold: {coldLeads} | Warm: {warmLeads} | Hot: {hotLeads} | Rencana: {totalRencanaLeads} | Visit: {totalSurveyLeads} {crossPeriodSurveyCount > 0 ? `(${periodSurveyLeads}+${crossPeriodSurveyCount} lalu)` : ""} {nqLeads > 0 ? `| NQ: ${nqLeads}` : ""}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-200 rounded-xs overflow-hidden flex">
                    <div style={{ width: `${totalLeads ? (coldLeads / totalLeads) * 100 : 0}%` }} className="bg-sky-400 h-full" title={`Cold: ${coldLeads}`} />
                    <div style={{ width: `${totalLeads ? (warmLeads / totalLeads) * 100 : 0}%` }} className="bg-amber-400 h-full" title={`Warm: ${warmLeads}`} />
                    <div style={{ width: `${totalLeads ? (hotLeads / totalLeads) * 100 : 0}%` }} className="bg-orange-500 h-full" title={`Hot: ${hotLeads}`} />
                    <div style={{ width: `${totalLeads ? (totalRencanaLeads / totalLeads) * 100 : 0}%` }} className="bg-cyan-500 h-full" title={`Rencana: ${totalRencanaLeads}`} />
                    <div style={{ width: `${totalLeads ? (totalSurveyLeads / totalLeads) * 100 : 0}%` }} className="bg-emerald-500 h-full" title={`Survei Fisik: ${totalSurveyLeads}`} />
                    <div style={{ width: `${totalLeads ? (closingLeads / totalLeads) * 100 : 0}%` }} className="bg-purple-600 h-full" title={`Closing: ${closingLeads}`} />
                  </div>
                </div>

                {/* 4B: Minat Tipe Unit Arcadia */}
                <div className="col-span-3 border border-slate-200 p-2 bg-slate-50/70 rounded-sm">
                  <span className="block font-bold text-slate-700 text-[8px] uppercase">Minat Tipe Unit:</span>
                  <div className="mt-1 space-y-0.5 font-mono text-[8.5px]">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Elysium 65:</span>
                      <span className="font-bold text-indigo-700">{typeElysiumCount} unit ({totalLeads ? Math.round((typeElysiumCount / totalLeads) * 100) : 0}%)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Kalista 45:</span>
                      <span className="font-bold text-indigo-700">{typeKalistaCount} unit ({totalLeads ? Math.round((typeKalistaCount / totalLeads) * 100) : 0}%)</span>
                    </div>
                  </div>
                </div>

                {/* 4C: Preferensi Skema Bayar */}
                <div className="col-span-3 border border-slate-200 p-2 bg-slate-50/70 rounded-sm">
                  <span className="block font-bold text-slate-700 text-[8px] uppercase">Skema Pembayaran:</span>
                  <div className="mt-1 space-y-0.5 font-mono text-[8.5px]">
                    <div className="flex justify-between">
                      <span className="text-slate-600">KPR Bank:</span>
                      <span className="font-bold text-emerald-700">{paymentKprCount} ({totalLeads ? Math.round((paymentKprCount / totalLeads) * 100) : 0}%)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Cash/Bertahap:</span>
                      <span className="font-bold text-slate-800">{paymentBertahapCount + paymentCashCount} ({totalLeads ? Math.round(((paymentBertahapCount + paymentCashCount) / totalLeads) * 100) : 0}%)</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* 5. TABEL RINCIAN PROSPEK & PRIORITAS TINDAK LANJUT */}
              <div className="space-y-1">
                <div className="text-[9px] font-black uppercase text-slate-800 flex items-center justify-between">
                  <span>II. RINCIAN DATA PROSPEK & REKAM TINDAK LANJUT</span>
                  <span className="text-[8px] font-mono text-slate-500">
                    {sortMode === "priority" 
                      ? "★ Diurutkan Berdasarkan Prioritas Kualitas (Hot/Warm di atas)" 
                      : sortMode === "date" 
                      ? "Diurutkan Tanggal Terbaru" 
                      : sortMode === "payment"
                      ? "Diurutkan Skema Pembayaran (KPR ke Cash)"
                      : "Diurutkan Skema Pembayaran (Cash ke KPR)"} • Menampilkan {displayedLeads.length} dari {totalLeads} Prospek
                  </span>
                </div>

                <div className="border border-slate-400 rounded-xs overflow-hidden">
                  <table className="w-full text-left border-collapse text-[8.5px]">
                    <thead>
                      <tr className="bg-slate-900 text-white font-bold uppercase tracking-wider text-[7.5px]">
                        <th className="py-1 px-1.5 text-center w-5">No</th>
                        <th className="py-1 px-1.5 w-16">Tanggal</th>
                        <th className="py-1 px-2 w-32">Nama Konsumen</th>
                        <th className="py-1 px-2 w-28">WhatsApp / Telp</th>
                        <th 
                          className="py-1 px-2 w-36 cursor-pointer hover:bg-slate-800 transition-colors select-none group"
                          onClick={() => setSortMode((prev) => (prev === "payment" ? "payment-desc" : "payment"))}
                          title="Klik untuk mengurutkan berdasarkan Skema Pembayaran (KPR / Cash)"
                        >
                          <div className="flex items-center justify-between">
                            <span>Tipe & Skema Bayar</span>
                            <ArrowUpDown className="w-2.5 h-2.5 text-amber-300 opacity-70 group-hover:opacity-100" />
                          </div>
                        </th>
                        <th className="py-1 px-1.5 text-center w-20">Status</th>
                        <th className="py-1 px-2">Catatan / Progres Terakhir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300">
                      {displayedLeads.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-3 text-center text-slate-400 font-medium italic">
                            Tidak ada data prospek pada filter terpilih.
                          </td>
                        </tr>
                      ) : (
                        displayedLeads.map((lead, idx) => {
                          const isCross = (crossPeriodSurveyLeads || []).some((c) => c.id === lead.id);
                          return (
                            <tr key={`${lead.id || 'lead'}-${idx}`} className="hover:bg-slate-50">
                              <td className="py-1 px-1.5 text-center font-mono text-slate-500">{idx + 1}</td>
                              <td className="py-1 px-1.5 font-mono whitespace-nowrap text-slate-600">
                                <div>{lead.createdAt ? lead.createdAt.split("T")[0] : lead.tanggalMasuk || "-"}</div>
                                {isCross && (
                                   <span className="text-[6.5px] font-bold text-amber-700 bg-amber-100 px-1 py-0.2 rounded inline-block mt-0.5">
                                    Follow-up Lalu
                                  </span>
                                )}
                              </td>
                              <td className="py-1 px-2 font-bold text-slate-900">
                                {lead.nama}
                              </td>
                              <td className="py-1 px-2 font-mono text-slate-700 whitespace-nowrap">
                                +{lead.nomorWa}
                              </td>
                              <td className="py-1 px-2 text-slate-800">
                                <span className="font-semibold block">{lead.typeMinat || "Unit Standar"}</span>
                                <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                  <span className={`text-[7px] font-mono px-1 py-0.2 rounded border uppercase font-bold ${getPaymentBadge(lead.pembayaran || "KPR")}`}>
                                    {lead.pembayaran || "KPR"}
                                  </span>
                                  {lead.sumberLeads && (
                                    <span className="text-[7px] font-mono bg-slate-100 text-slate-600 px-1 rounded border border-slate-200 truncate max-w-[85px]" title={lead.sumberLeads}>
                                      {lead.sumberLeads}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-1 px-1.5 text-center">
                                <span className={`px-1.5 py-0.5 rounded text-[7.5px] uppercase tracking-wider block ${getStatusBadge(lead.status)}`}>
                                  {lead.status}
                                </span>
                                {isCross && lead.surveyDate && (
                                  <span className={`text-[6.5px] font-bold block mt-0.5 font-mono ${isRencanaSurvei(lead.status) ? 'text-cyan-700' : 'text-emerald-700'}`}>
                                    {isRencanaSurvei(lead.status) ? "Jadwal: " : "Survei: "}{lead.surveyDate.split("T")[0]}
                                  </span>
                                )}
                              </td>
                              <td className="py-1 px-2 text-slate-700 max-w-[240px]">
                                {renderCleanNote(lead)}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 6. CATATAN EVALUASI CERDAS & RENCANA TINDAK LANJUT SALES */}
              <div className="border border-slate-300 p-2 bg-slate-50 rounded-xs text-[9px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold uppercase text-slate-900 text-[8px] block tracking-wide">
                    III. CATATAN EVALUASI & RENCANA AKSI KONVERSI (EXECUTIVE ACTION PLAN):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomNote(false);
                      setEvaluationNote(autoGeneratedEvaluation);
                    }}
                    className="no-print text-[8px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer"
                    title="Muat ulang evaluasi cerdas otomatis"
                  >
                    <RefreshCw className="w-2.5 h-2.5" />
                    <span>Reset Otomatis</span>
                  </button>
                </div>
                <textarea
                  value={evaluationNote}
                  onChange={(e) => {
                    setIsCustomNote(true);
                    setEvaluationNote(e.target.value);
                  }}
                  rows={3}
                  className="w-full bg-white border border-slate-250 p-1.5 rounded text-[8.5px] text-slate-800 leading-relaxed font-sans focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

            </div>

            {/* 7. LEMBAR TANDA TANGAN RESMI (3 Pihak: Sales, Supervisor/Manager, Direktur) */}
            <div className="mt-4 pt-3 border-t-2 border-slate-800">
              <div className="grid grid-cols-3 gap-6 text-center text-[9.5px]">
                
                {/* Kolom 1: Disiapkan Oleh Sales */}
                <div className="space-y-8">
                  <p className="uppercase text-slate-500 text-[7.5px] font-extrabold tracking-widest">
                    DISIAPKAN OLEH (SALES AGENT),
                  </p>
                  <div>
                    <span className="block border-b border-slate-400 pb-0.5 max-w-[160px] mx-auto font-bold text-slate-950">
                      {selectedAgentFilter === "ALL" ? (currentSalesName || "Tim Sales Eksekutif") : selectedAgentFilter}
                    </span>
                    <span className="text-[8px] text-slate-500 font-mono tracking-wider block mt-0.5">
                      Property Consultant
                    </span>
                  </div>
                </div>

                {/* Kolom 2: Diperiksa Oleh Direktur Marketing */}
                <div className="space-y-8">
                  <p className="uppercase text-slate-500 text-[7.5px] font-extrabold tracking-widest">
                    DIPERIKSA OLEH (DIREKTUR MARKETING),
                  </p>
                  <div>
                    <span className="block border-b border-slate-400 pb-0.5 max-w-[160px] mx-auto font-bold text-slate-950">
                      Steva Rizqi P
                    </span>
                    <span className="text-[8px] text-slate-500 font-mono tracking-wider block mt-0.5">
                      Direktur Marketing
                    </span>
                  </div>
                </div>

                {/* Kolom 3: Disetujui Oleh Direktur Utama */}
                <div className="space-y-8">
                  <p className="uppercase text-slate-500 text-[7.5px] font-extrabold tracking-widest">
                    DISETUJUI OLEH (DIREKTUR UTAMA),
                  </p>
                  <div>
                    <span className="block border-b border-slate-400 pb-0.5 max-w-[160px] mx-auto font-black text-slate-950">
                      Dudi Hermawan
                    </span>
                    <span className="text-[8px] text-slate-500 font-mono tracking-wider block mt-0.5">
                      Direktur Utama
                    </span>
                  </div>
                </div>

              </div>

              {/* Document footer notice */}
              <div className="mt-3 pt-1.5 border-t border-slate-200 flex items-center justify-between text-[7.5px] font-mono text-slate-400">
                <span>Dokumen Resmi BEST Property CRM System • Integritas Data Terlindungi</span>
                <span>
                  {totalLeads <= maxRowsToPrint
                    ? "Halaman 1 dari 1 (Executive 1-Pager)"
                    : `Halaman 1 (Menampilkan ${displayedLeads.length} Prospek Prioritas dari ${totalLeads} Total Data)`}
                </span>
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
