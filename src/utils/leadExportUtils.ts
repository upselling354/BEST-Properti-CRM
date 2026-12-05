import { FollowUpHistory, Lead, TeamMember } from "../types";
import { resolveLeadQuality } from "./leadQuality";

/**
 * Resolve nama penginput database secara konsisten dengan tampilan tabel CRM.
 */
export function resolveLeadInputterName(lead: Lead, teamMembers: TeamMember[]): string {
  const byId = lead.inputtedBySalesId
    ? teamMembers.find((m) => m.id === lead.inputtedBySalesId)?.name
    : undefined;
  return (lead.inputtedBySalesName || byId || "System").trim() || "System";
}

/**
 * Resolve nama Sales yang ditugaskan (Assigned) secara konsisten dengan tampilan tabel CRM.
 */
export function resolveLeadAssignedSalesName(lead: Lead, teamMembers: TeamMember[]): string {
  const assignedRaw = (lead.assignedSalesId || "").trim();
  const matchedMember = assignedRaw
    ? teamMembers.find(
        (m) =>
          m.id === assignedRaw ||
          (m.name && m.name.trim().toLowerCase() === assignedRaw.toLowerCase())
      )
    : undefined;

  return (
    (lead.assignedSalesName || "").trim() ||
    matchedMember?.name ||
    (assignedRaw && assignedRaw.toLowerCase() !== "unassigned" ? assignedRaw : "Unassigned")
  );
}

/**
 * Resolve label Kualitas Leads yang ringkas & rapi untuk filter/pivot Excel.
 */
export function resolveLeadQualityLabel(lead: Lead): string {
  const q = resolveLeadQuality(lead);
  if (q === "Spam") return "Spam";
  if (q === "Suspect") return "Suspect";
  if (q === "NQ") return "NQ";
  return "Valid (Progressed)";
}

function isAutoOrSystemNote(rawNote: string): boolean {
  const lower = (rawNote || "").trim().toLowerCase();
  if (!lower || lower === "-") return true;

  return (
    lower.startsWith("[lead otomatis masuk") ||
    lower.startsWith("[simulasi uji") ||
    lower.startsWith("[pesan whatsapp masuk") ||
    lower.startsWith("[🔁 masuk kembali") ||
    lower.startsWith("[masuk kembali") ||
    lower.startsWith("lead ditambahkan ke dalam sistem") ||
    lower.startsWith("follow up dinaikkan ke tahap") ||
    lower.startsWith("status dipromosikan otomatis") ||
    lower.startsWith("status diubah secara manual") ||
    lower.startsWith("klasifikasi 1-klik:")
  );
}

function cleanQuickFeedbackWrapper(note: string): string {
  const trimmed = (note || "").trim();
  const match = trimmed.match(/^Catatan Cepat:\s*"([\s\S]+)"$/i);
  if (match && match[1]) {
    return match[1].trim();
  }
  return trimmed;
}

/**
 * Mengambil catatan terbaru yang diupdate oleh Sales/CS/Admin.
 * Memprioritaskan catatan manual terbaru dari riwayat follow-up Sales atau edit catatan klien terakhir,
 * dibandingkan pesan otomatis sistem / inbound WA awal.
 */
export function resolveLatestSalesNote(lead: Lead): string {
  const history = Array.isArray(lead.followUpHistory) ? lead.followUpHistory : [];

  // Urutkan riwayat dari yang paling baru berdasarkan timestamp (tie-break ke index lebih akhir)
  const sortedDesc: FollowUpHistory[] = history
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ta = new Date(a.item?.date || 0).getTime() || 0;
      const tb = new Date(b.item?.date || 0).getTime() || 0;
      if (tb !== ta) return tb - ta;
      return b.index - a.index;
    })
    .map((entry) => entry.item);

  const latestSalesFollowUp = sortedDesc.find((h) => {
    if (!h) return false;
    const note = (h.note || "").trim();
    if (!note) return false;
    if (h.type === "system") return false;
    if ((h.performedBy || "").trim() === "Konsumen (WhatsApp)") return false;
    return !isAutoOrSystemNote(note);
  });

  const rawCatatan = (lead.catatan || "").trim();
  const hasManualCatatan = rawCatatan.length > 0 && !isAutoOrSystemNote(rawCatatan);

  if (latestSalesFollowUp && hasManualCatatan) {
    const histTs = new Date(latestSalesFollowUp.date || 0).getTime() || 0;
    const notesTs = lead.notesUpdatedAt ? new Date(lead.notesUpdatedAt).getTime() || 0 : 0;

    // Jika Sales mengedit catatan manual (Edit Cepat / Edit Data) setelah riwayat follow-up terakhir (>3 detik)
    if (notesTs > 0 && notesTs - histTs > 3000) {
      return rawCatatan;
    }
    return cleanQuickFeedbackWrapper(latestSalesFollowUp.note);
  }

  if (latestSalesFollowUp) {
    return cleanQuickFeedbackWrapper(latestSalesFollowUp.note);
  }

  if (hasManualCatatan) {
    return rawCatatan;
  }

  // Fallback jika belum ada catatan manual dari Sales sama sekali
  if (rawCatatan && rawCatatan !== "-") {
    return rawCatatan;
  }

  const latestAnyNote = sortedDesc.find((h) => (h?.note || "").trim().length > 0)?.note;
  return (latestAnyNote || "-").trim() || "-";
}

/**
 * Sanitasi nilai sel CSV agar tidak pecah baris di Excel.
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? "-")
    .replace(/\r?\n+/g, " | ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return `"${(str || "-").replace(/"/g, '""')}"`;
}

/**
 * Sanitasi nilai sel Excel TSV (.xls) agar tab/baris baru tidak merusak kolom.
 */
export function sanitizeTsvCell(value: unknown): string {
  const str = String(value ?? "-")
    .replace(/\t+/g, " ")
    .replace(/\r?\n+/g, " | ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return str || "-";
}

/**
 * Trigger download file CSV UTF-8 BOM berbasis Blob (aman untuk karakter #, &, %, emoji, dan data ribuan baris).
 */
export function downloadCsvFile(headers: string[], rows: unknown[][], filename: string): void {
  const csvLines = [
    headers.map((h) => sanitizeCsvCell(h)).join(","),
    ...rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(",")),
  ].join("\n");

  const blob = new Blob(["\ufeff" + csvLines], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
