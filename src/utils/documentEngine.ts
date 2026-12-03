import { DocumentTemplate, GeneratedDocument, AIValidationResult, ApprovalStatus } from "../types/document";
import { Lead, PropertyProject } from "../types";
import { terbilang, formatRupiah, getRomanMonth } from "./terbilang";

/**
 * Generate Auto Number based on template format pattern
 * Pattern e.g. "{000}/ UTJ / ARC / {ROMAN_MONTH} / {YYYY}"
 */
export function generateDocNumber(template: DocumentTemplate, existingCount: number): string {
  const now = new Date();
  const year = now.getFullYear().toString();
  const yearShort = year.substring(2);
  const month = (now.getMonth() + 1).toString().padStart(2, "0");
  const romanMonth = getRomanMonth(now.getMonth());
  const seq = (existingCount + 1).toString().padStart(3, "0");
  const seq2 = (existingCount + 1).toString().padStart(2, "0");
  const seq4 = (existingCount + 1).toString().padStart(4, "0");

  let result = template.autoNumberFormat || "{000}/ DOC / {YYYY}";
  result = result.replace("{0000}", seq4);
  result = result.replace("{000}", seq);
  result = result.replace("{00}", seq2);
  result = result.replace("{YYYY}", year);
  result = result.replace("{YY}", yearShort);
  result = result.replace("{MM}", month);
  result = result.replace("{ROMAN_MONTH}", romanMonth);

  return result;
}

/**
 * Escape untrusted characters before inserting dynamic values into HTML markup
 */
export function escapeHtml(value: unknown): string {
  const str = value !== undefined && value !== null ? String(value) : "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Strip dangerous tags, inline event handlers, and unsafe URI schemes from document HTML
 */
export function sanitizeDocumentHtml(html: string): string {
  if (!html) return "";

  const stripWithRegex = (raw: string): string =>
    raw
      .replace(/<\s*(script|iframe|object|embed|form|base|meta|link)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
      .replace(/<\s*(script|iframe|object|embed|form|base|meta|link)\b[^>]*\/?>/gi, "")
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/(href|src|action|formaction)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi, "$1=\"#\"");

  if (typeof window !== "undefined" && typeof DOMParser !== "undefined") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, "text/html");
      const blockedTags = ["script", "iframe", "object", "embed", "form", "base", "meta", "link"];
      blockedTags.forEach((tag) => {
        doc.querySelectorAll(tag).forEach((el) => el.remove());
      });

      doc.querySelectorAll("*").forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          const val = attr.value.trim().toLowerCase();
          if (name.startsWith("on") || name === "srcdoc") {
            el.removeAttribute(attr.name);
            continue;
          }
          if (
            (name === "href" || name === "src" || name === "action" || name === "formaction") &&
            (val.startsWith("javascript:") || val.startsWith("vbscript:") || val.startsWith("data:text/html"))
          ) {
            el.setAttribute(attr.name, "#");
          }
        }
      });

      return doc.body.innerHTML;
    } catch {
      return stripWithRegex(html);
    }
  }

  return stripWithRegex(html);
}

/**
 * Replace placeholders in HTML template string with escaped consumer & project data
 */
export function renderDocumentContent(
  templateHtml: string,
  data: Record<string, any>
): string {
  let rendered = templateHtml;

  // Global regex replacement for all keys with HTML-escaped values
  Object.keys(data).forEach((key) => {
    const val = escapeHtml(data[key]);
    const regex = new RegExp(`{{\\s*${key}\\s*}}`, "g");
    rendered = rendered.replace(regex, val);
  });

  return sanitizeDocumentHtml(rendered);
}

/**
 * Construct placeholder dictionary from selected Lead & Project
 */
export function buildPlaceholderMapFromLead(
  lead?: Lead,
  project?: PropertyProject,
  customValues: Record<string, any> = {}
): Record<string, any> {
  const now = new Date();
  const formattedDate = `${now.getDate()} ${["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"][now.getMonth()]} ${now.getFullYear()}`;

  const amount = customValues.amount || customValues.harga_setelah_diskon || 5000000;
  const hargaResmi = customValues.harga_resmi || project?.priceStart || 700000000;
  const diskonRp = customValues.diskon_rp || 0;
  const hargaDeal = customValues.harga_setelah_diskon || (hargaResmi - diskonRp);
  
  const utjRp = customValues.uang_tanda_jadi || customValues.booking_fee_rp || 5000000;
  const um1Rp = customValues.angsuran_um_1 || 20000000;
  const pelunasanRp = customValues.pelunasan_rp || (hargaDeal - utjRp - um1Rp);

  return {
    no_dokumen: customValues.no_dokumen || "AUTO-GEN-001",
    panggilan_konsumen: customValues.panggilan_konsumen || "Tuan / Nyonya",
    nama_konsumen: lead?.nama || "Dwi Agustina M.Pd",
    no_ktp: customValues.no_ktp || "3277024412920000",
    alamat_ktp: lead?.domisili || "Puri Cipageran Indah 1C-134, Cimahi Utara",
    alamat_surat: customValues.alamat_surat || lead?.domisili || "Puri Cipageran Indah 1C-134, Cimahi Utara",
    no_telp_hp: lead?.nomorWa || "081234567890",
    email_konsumen: lead?.email || "konsumen@gmail.com",
    
    // Project & Unit Data
    nama_pt: customValues.nama_pt || "PT ARCADIA LAND PROPERTINDO",
    nama_proyek: project?.name || lead?.namaProyek || "Arcadia Townhouse Cimahi",
    nama_komplek: project?.name || "Arcadia Townhouse",
    nama_cluster: customValues.nama_cluster || "Arcadia Townhouse Cimahi",
    is_rumah: customValues.is_rumah !== undefined ? customValues.is_rumah : " v ",
    is_ruko: customValues.is_ruko !== undefined ? customValues.is_ruko : " ",
    unit_blok: customValues.unit_blok || "Blok A No. 05",
    type_luas_bangunan: customValues.type_luas_bangunan || "50",
    luas_tanah: customValues.luas_tanah || "72",
    kota_proyek: customValues.kota_proyek || "Cimahi",
    
    // Financial Amounts
    uang_jumlah_rp: formatRupiah(amount).replace("Rp", "").trim(),
    terbilang_uang: terbilang(amount),
    harga_resmi: formatRupiah(hargaResmi).replace("Rp", "").trim(),
    diskon_rp: diskonRp > 0 ? formatRupiah(diskonRp).replace("Rp", "").trim() : "-",
    harga_setelah_diskon: formatRupiah(hargaDeal).replace("Rp", "").trim(),
    terbilang_harga: terbilang(hargaDeal),
    
    uang_tanda_jadi: formatRupiah(utjRp).replace("Rp", "").trim(),
    booking_fee_rp: formatRupiah(utjRp).replace("Rp", "").trim(),
    tgl_utj: customValues.tgl_utj || formattedDate,
    angsuran_um_1: formatRupiah(um1Rp).replace("Rp", "").trim(),
    tgl_um_1: customValues.tgl_um_1 || "7 Hari Sejak UTJ",
    pelunasan_rp: formatRupiah(pelunasanRp).replace("Rp", "").trim(),
    plafond_kpr_rp: formatRupiah(pelunasanRp).replace("Rp", "").trim(),
    metode_pelunasan: lead?.pembayaran || "KPR / Pembiayaan Bank",
    
    // Keterangan
    untuk_pembayaran: customValues.untuk_pembayaran || "Pembayaran Uang Tanda Jadi & Angsuran Pertama",
    no_spkb: customValues.no_spkb || "01/ SPKB / ARC / III / 2026",
    catatan_khusus: customValues.catatan_khusus || "Sudah termasuk garansi retensi bangunan 60 hari & free kanopi promo.",
    jadwal_stb: customValues.jadwal_stb || "6 Bulan sejak Akad Kredit",
    
    // Officers & Signatures
    tanggal_dokumen: formattedDate,
    nama_kasir_sales: customValues.nama_kasir_sales || "Hendra Wijaya",
    jabatan_penerima: customValues.jabatan_penerima || "Sales Inhouse",
    is_materai: customValues.is_materai || "v",
    pembayaran_via_rek: customValues.pembayaran_via_rek || "BCA 2780324018",
    nama_pemilik_rek: customValues.nama_pemilik_rek || "Dudi Hermawan",
    nama_pembeli: lead?.nama || "Dwi Agustina M.Pd",
    nama_marketing: customValues.nama_marketing || lead?.inputtedBySalesName || "Hendra Sales",
    nama_finance: customValues.nama_finance || "Siti Kasir",
    nama_direktur: customValues.nama_direktur || "Dudi Hermawan",
    
    ...customValues
  };
}

/**
 * AI & Rule Validator for Documents
 * Checks missing data, NIK length (16 digits), amount consistency, DP rules, promo, etc.
 */
export function validateDocumentData(
  template: DocumentTemplate,
  values: Record<string, any>,
  project?: PropertyProject
): AIValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const suggestions: string[] = [];

  // 1. Mandatory Data Verification
  if (!values.nama_konsumen || values.nama_konsumen.trim() === "") {
    errors.push("Nama konsumen wajib diisi.");
  }
  
  if (template.category === "SPKB / SPR" || template.category === "SKJB" || template.category === "Pernyataan KPR") {
    if (!values.no_ktp || values.no_ktp.trim() === "") {
      errors.push("Nomor KTP/NIK konsumen belum diisi.");
    } else if (values.no_ktp.replace(/\D/g, "").length !== 16) {
      warnings.push("Nomor NIK KTP idealnya terdiri dari 16 digit angka.");
    }
  }

  // 2. Financial Amount Checks
  if (template.category === "Tanda Terima" || template.category === "Kuitansi") {
    const amountVal = Number(String(values.uang_jumlah_rp || 0).replace(/\D/g, ""));
    if (amountVal <= 0) {
      errors.push("Nominal uang yang diterima harus lebih dari Rp 0.");
    } else if (amountVal < 5000000 && template.code === "MKT-01") {
      warnings.push("Nominal UTJ standar pengembang adalah minimal Rp 5.000.000.");
    }
  }

  if (template.category === "SPKB / SPR") {
    const hargaResmi = Number(String(values.harga_resmi || 0).replace(/\D/g, ""));
    const hargaDeal = Number(String(values.harga_setelah_diskon || 0).replace(/\D/g, ""));
    const utj = Number(String(values.uang_tanda_jadi || 0).replace(/\D/g, ""));
    const um1 = Number(String(values.angsuran_um_1 || 0).replace(/\D/g, ""));
    const pelunasan = Number(String(values.pelunasan_rp || 0).replace(/\D/g, ""));

    if (hargaResmi <= 0) {
      errors.push("Harga resmi unit belum diisi.");
    }

    if (project && project.priceStart && hargaDeal < (project.priceStart * 0.8)) {
      warnings.push(`Harga deal (Rp ${values.harga_setelah_diskon}) berada >20% di bawah harga pricelist proyek (${formatRupiah(project.priceStart)}). Diperlukan persetujuan Manager/Owner.`);
    }

    if ((utj + um1 + pelunasan) !== hargaDeal && hargaDeal > 0) {
      warnings.push("Rincian pembayaran (UTJ + UM1 + Pelunasan) belum sama dengan Total Harga Setelah Diskon.");
      suggestions.push("Pastikan kalkulasi skema pembayaran seimbang sebelum dokumen dicetak.");
    }
  }

  // 3. Address & Contact Checks
  if (!values.no_telp_hp || values.no_telp_hp.trim() === "") {
    warnings.push("Nomor HP/WhatsApp konsumen belum diisi.");
  }

  // Score Calculation
  let score = 100;
  score -= errors.length * 30;
  score -= warnings.length * 10;
  score = Math.max(0, score);

  const isPassed = errors.length === 0;

  if (isPassed && warnings.length === 0) {
    suggestions.push("Semua data valid & lengkap! Dokumen siap diterbitkan dan dikirim ke konsumen.");
  }

  return {
    isPassed,
    score,
    errors,
    warnings,
    suggestions,
    checkedAt: new Date().toISOString()
  };
}

/**
 * Initial Demo Generated Documents Archive
 */
export const initialGeneratedDocuments: GeneratedDocument[] = [
  {
    id: "doc-001",
    docNumber: "001/ UTJ / ARC / III / 2026",
    templateId: "tpl-mkt-01",
    templateCode: "MKT-01",
    templateTitle: "Tanda Terima Pembayaran UTJ (Uang Tanda Jadi)",
    category: "Tanda Terima",
    version: "v1.0",
    leadId: "lead-001",
    leadName: "Dwi Agustina M.Pd",
    leadPhone: "081234567890",
    projectName: "Arcadia Townhouse Cimahi",
    unitBlock: "Blok A No. 01",
    amount: 5000000,
    pembayaranType: "KPR",
    placeholderValues: {},
    renderedContentHtml: "",
    approvalStatus: "Approved",
    approvalHistory: [
      { id: "app-1", role: "Sales", userName: "Hendra Wijaya", status: "Approved", date: "2026-03-01 10:00" },
      { id: "app-2", role: "Manager", userName: "Rina Manager", status: "Approved", date: "2026-03-01 11:30" }
    ],
    signature: {
      consumerSigned: true,
      consumerName: "Dwi Agustina M.Pd",
      consumerSignDate: "2026-03-01 14:00",
      directorSigned: true,
      directorName: "Dudi Hermawan",
      directorSignDate: "2026-03-01 12:00",
      isLocked: true,
      signatureHash: "DIGI-SIGN-883921-ARC"
    },
    aiValidation: {
      isPassed: true,
      score: 100,
      errors: [],
      warnings: [],
      suggestions: ["Data lengkap dan terverifikasi."],
      checkedAt: "2026-03-01T10:00:00.000Z"
    },
    createdByUserId: "user-sales-1",
    createdByUserName: "Hendra Wijaya",
    createdAt: "2026-03-01T10:00:00.000Z",
    updatedAt: "2026-03-01T14:00:00.000Z",
    pdfGenerated: true
  },
  {
    id: "doc-002",
    docNumber: "03/ SPKB / ARC / III / 2026",
    templateId: "tpl-mkt-02",
    templateCode: "MKT-02",
    templateTitle: "Surat Pesanan Kavling & Bangunan (SPKB)",
    category: "SPKB / SPR",
    version: "v1.0",
    leadId: "lead-002",
    leadName: "Rury Desti Iryanty",
    leadPhone: "081987654321",
    projectName: "Arcadia Townhouse Cimahi",
    unitBlock: "Blok A No. 05",
    unitType: "Type 50/72",
    buildingArea: 50,
    landArea: 72,
    amount: 700000000,
    pembayaranType: "KPR",
    placeholderValues: {},
    renderedContentHtml: "",
    approvalStatus: "Approved",
    approvalHistory: [
      { id: "app-3", role: "Sales", userName: "Hendra Wijaya", status: "Approved", date: "2026-03-04 09:00" },
      { id: "app-4", role: "Manager", userName: "Rina Manager", status: "Approved", date: "2026-03-04 10:15" }
    ],
    signature: {
      consumerSigned: true,
      consumerName: "Rury Desti Iryanty",
      consumerSignDate: "2026-03-04 15:00",
      directorSigned: true,
      directorName: "Dudi Hermawan",
      directorSignDate: "2026-03-04 11:00",
      isLocked: true,
      signatureHash: "DIGI-SIGN-992102-ARC"
    },
    aiValidation: {
      isPassed: true,
      score: 100,
      errors: [],
      warnings: [],
      suggestions: ["Data lengkap."],
      checkedAt: "2026-03-04T09:00:00.000Z"
    },
    createdByUserId: "user-sales-1",
    createdByUserName: "Hendra Wijaya",
    createdAt: "2026-03-04T09:00:00.000Z",
    updatedAt: "2026-03-04T15:00:00.000Z",
    pdfGenerated: true
  }
];
