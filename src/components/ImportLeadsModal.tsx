import React, { useState, useRef, useEffect } from "react";
import { 
  X, 
  Upload, 
  FileSpreadsheet, 
  CheckCircle2, 
  AlertTriangle, 
  FileWarning, 
  Settings, 
  Download, 
  ChevronRight, 
  ChevronLeft, 
  Database, 
  Play, 
  Loader2,
  Trash2,
  HelpCircle,
  FileText
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { Lead, LeadStatus } from "../types";
import { standardizeSumberLeads } from "../utils/leadStandardizer";

interface ImportLeadsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// target CRM schema fields
interface CRMTargetField {
  key: string;
  label: string;
  required: boolean;
  patterns: string[];
}

const TARGET_FIELDS: CRMTargetField[] = [
  { key: "nama", label: "Nama Konsumen", required: true, patterns: ["nama", "nama konsumen", "customer name", "nama lengkap", "name"] },
  { key: "nomorWa", label: "Nomor WhatsApp", required: true, patterns: ["no. whatsapp", "no whatsapp", "nomor whatsapp", "no hp", "no wa", "whatsapp", "telepon", "mobile number", "no telp", "phone", "wa"] },
  { key: "assignedSales", label: "Sales PIC / Ditugaskan", required: false, patterns: ["sales", "sales pic", "assigned", "petugas", "agent", "pic", "sales person", "nama sales", "penanggung jawab"] },
  { key: "domisili", label: "Domisili", required: false, patterns: ["domisili", "kota", "alamat", "city", "address"] },
  { key: "pekerjaan", label: "Pekerjaan", required: false, patterns: ["pekerjaan", "profesi", "job", "occupation"] },
  { key: "namaProyek", label: "Nama Proyek", required: false, patterns: ["nama proyek", "proyek", "project", "nama residence", "cluster"] },
  { key: "typeMinat", label: "Tipe Unit Diminati", required: false, patterns: ["tipe", "tipe unit", "tipe rumah", "type minat", "tipe minat", "unit"] },
  { key: "sumberLeads", label: "Sumber Leads", required: false, patterns: ["sumber leads", "sumber", "source", "sumber lead", "channel"] },
  { key: "kategoriLeads", label: "Kategori Leads", required: false, patterns: ["kategori leads", "kategori", "lead category", "kategori lead", "category"] },
  { key: "status", label: "Status Leads", required: false, patterns: ["status", "status lead", "lead status"] },
  { key: "tanggalMasuk", label: "Tanggal / Waktu Masuk", required: false, patterns: ["waktu masuk", "tanggal masuk", "tgl masuk", "waktu", "tanggal", "tgl", "date", "created at", "created_at", "tanggal lead", "entry date", "timestamp"] },
  { key: "catatan", label: "Catatan Sales / Progres", required: false, patterns: ["catatan sales", "catatan", "keterangan sales", "keterangan", "notes", "catatan tambahan", "progres", "progress"] },
  { key: "updateTerakhir", label: "Update Terakhir", required: false, patterns: ["update terakhir", "updated at", "terakhir update", "last update", "update"] },
  { key: "tagPsikologi", label: "Tag / Profil Psikologi", required: false, patterns: ["tag psikologi", "tag", "tags", "profil", "psikologi", "kategori minat"] },
  { key: "email", label: "Email", required: false, patterns: ["email", "alamat email", "mail"] }
];

export const ImportLeadsModal: React.FC<ImportLeadsModalProps> = ({ isOpen, onClose }) => {
  const { 
    leads, 
    teamMembers, 
    projects, 
    currentUser, 
    bulkAddLeads, 
    bulkUpdateLeads, 
    addActivityLog 
  } = useCRM();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  
  // Parse state
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<any[][]>([]); // raw grid of sheet rows without header
  const [mapping, setMapping] = useState<Record<string, string>>({}); // targetKey -> sourceColumnHeader
  const [selectedMappingOverrides, setSelectedMappingOverrides] = useState<Record<string, string>>({});
  
  // Duplicate action state
  // "skip" = Lewati Data Duplikat, "update" = Update Data Lama, "new" = Tetap Buat Baru
  const [dupAction, setDupAction] = useState<"skip" | "update" | "new">("skip");
  
  // Importing results
  const [processedData, setProcessedData] = useState<{
    valid: any[];
    duplicates: any[];
    errors: any[];
    all: any[];
  }>({ valid: [], duplicates: [], errors: [], all: [] });

  // Import Progress standard
  const [importProgress, setImportProgress] = useState(0);
  const [importStatusText, setImportStatusText] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  
  // Final count
  const [importSummary, setImportSummary] = useState({
    total: 0,
    success: 0,
    updated: 0,
    skipped: 0,
    errors: 0
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Clean-up on close/open
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setFile(null);
      setHeaders([]);
      setRawRows([]);
      setMapping({});
      setSelectedMappingOverrides({});
      setDupAction("skip");
      setImportProgress(0);
      setIsImporting(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Helper: Download Template Import
  const downloadTemplate = () => {
    const templateHeaders = [
      "Nama Konsumen",
      "Nomor WA",
      "Domisili",
      "Pekerjaan",
      "Nama Proyek",
      "Tipe Unit Diminati",
      "Sumber Leads",
      "Kategori Leads",
      "Status",
      "Tanggal Masuk",
      "Catatan",
      "Email"
    ];
    
    const sampleRow = [
      "Ahmad Fauzi",
      "6281234567890",
      "Jakarta Selatan",
      "PNS",
      projects[0]?.name || "Arcadia Townhouse",
      "Tipe 36",
      "Canvasing",
      "Database Baru",
      "Cold Leads",
      new Date().toISOString().split("T")[0],
      "Tertarik unit hook 3 lantai di pojok timur",
      "ahmad.fauzi@example.com"
    ];

    const content = [
      templateHeaders.join(","),
      sampleRow.join(",")
    ].join("\n");

    const blob = new Blob(["\ufeff" + content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "template_import_leads_best_crm.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Helper: clean Phone Numbers
  const sanitizePhone = (val: any): string => {
    if (val === undefined || val === null) return "";
    let str = String(val).trim();
    // Keep digits only
    str = str.replace(/[^\d]/g, "");
    // If starts with 0, replace with 62
    if (str.startsWith("0")) {
      str = "62" + str.slice(1);
    }
    return str;
  };

  // Helper: parse flexible date formats from Excel/CSV
  const parseDateToISO = (val: any): string => {
    if (!val) return new Date().toISOString();
    if (typeof val === "number") {
      // Excel serial date format
      const parsed = new Date(Math.round((val - 25569) * 86400 * 1000));
      if (!isNaN(parsed.getTime())) return parsed.toISOString();
    }
    const str = String(val).trim();
    if (!str) return new Date().toISOString();

    // Match YYYY-MM-DD HH:mm:ss or YYYY-MM-DD HH:mm
    const ymdWithTime = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
    if (ymdWithTime) {
      const year = parseInt(ymdWithTime[1], 10);
      const month = parseInt(ymdWithTime[2], 10) - 1;
      const day = parseInt(ymdWithTime[3], 10);
      const hour = parseInt(ymdWithTime[4], 10);
      const min = parseInt(ymdWithTime[5], 10);
      const sec = ymdWithTime[6] ? parseInt(ymdWithTime[6], 10) : 0;
      const parsed = new Date(year, month, day, hour, min, sec);
      if (!isNaN(parsed.getTime())) return parsed.toISOString();
    }

    // Match DD/MM/YYYY HH:mm:ss or DD-MM-YYYY HH:mm
    const dmyWithTime = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
    if (dmyWithTime) {
      const day = parseInt(dmyWithTime[1], 10);
      const month = parseInt(dmyWithTime[2], 10) - 1;
      const year = parseInt(dmyWithTime[3], 10);
      const hour = parseInt(dmyWithTime[4], 10);
      const min = parseInt(dmyWithTime[5], 10);
      const sec = dmyWithTime[6] ? parseInt(dmyWithTime[6], 10) : 0;
      const parsed = new Date(year, month, day, hour, min, sec);
      if (!isNaN(parsed.getTime())) return parsed.toISOString();
    }

    // Match DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
    const dmyMatch = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
    if (dmyMatch) {
      const day = parseInt(dmyMatch[1], 10);
      const month = parseInt(dmyMatch[2], 10) - 1;
      const year = parseInt(dmyMatch[3], 10);
      const parsed = new Date(year, month, day, 12, 0, 0);
      if (!isNaN(parsed.getTime())) return parsed.toISOString();
    }

    // Match YYYY-MM-DD
    const ymdMatch = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
    if (ymdMatch) {
      const year = parseInt(ymdMatch[1], 10);
      const month = parseInt(ymdMatch[2], 10) - 1;
      const day = parseInt(ymdMatch[3], 10);
      const parsed = new Date(year, month, day, 12, 0, 0);
      if (!isNaN(parsed.getTime())) return parsed.toISOString();
    }

    const timestamp = Date.parse(str);
    if (!isNaN(timestamp)) {
      return new Date(timestamp).toISOString();
    }

    return new Date().toISOString();
  };

  // Drag & Drop event handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectedFile(e.target.files[0]);
    }
  };

  // Parsing file
  const handleSelectedFile = (selectedFile: File) => {
    const extension = selectedFile.name.split(".").pop()?.toLowerCase();
    if (!["xlsx", "xls", "csv"].includes(extension || "")) {
      alert("Format berkas tidak didukung! Pastikan menggunakan berkas Excel (.xlsx, .xls) atau CSV (.csv)");
      return;
    }
    setFile(selectedFile);
    parseFileData(selectedFile);
  };

  const parseFileData = (fileToParse: File) => {
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const XLSX = await import("xlsx");
        const data = e.target?.result;
        let workbook;
        if (fileToParse.name.endsWith(".csv")) {
          // Parse CSV with robust encoding/formatting fallback using XLSX
          workbook = XLSX.read(data, { type: "binary", codepage: 65001 }); // UTF-8
        } else {
          workbook = XLSX.read(data, { type: "binary" });
        }

        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        
        // Convert to array of arrays including blank rows to prevent misalignment
        const grid: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
        
        if (grid.length === 0) {
          alert("Berkas kosong atau tidak dapat dianalisis.");
          return;
        }

        // Header row
        const rawHeaders = grid[0].map(h => String(h || "").trim());
        setHeaders(rawHeaders);

        // Data rows
        const rows = grid.slice(1).filter(row => row.some(cell => cell !== ""));
        setRawRows(rows);

        // Perform AUTO MAPPING engine
        const autoMap: Record<string, string> = {};
        TARGET_FIELDS.forEach(field => {
          // find match by checking patterns
          const match = rawHeaders.find(h => {
            const hLower = h.toLowerCase();
            return field.patterns.some(pattern => hLower === pattern || hLower.includes(pattern));
          });
          if (match) {
            autoMap[field.key] = match;
          } else {
            autoMap[field.key] = ""; // unmapped
          }
        });
        setMapping(autoMap);
        setStep(2); // advance to mapping screen
      } catch (err: any) {
        console.error("Error reading file:", err);
        alert(`Gagal menganalisis berkas: ${err.message || err}`);
      }
    };

    reader.readAsBinaryString(fileToParse);
  };

  // Execute actual Data mapping to CRM lead format
  const computeProcessedData = () => {
    const valid: any[] = [];
    const duplicates: any[] = [];
    const errors: any[] = [];
    const all: any[] = [];

    // existing Leads phone numbers map
    const existingPhones = new Map<string, Lead>(leads.map(l => [sanitizePhone(l.nomorWa), l]));

    rawRows.forEach((row, idx) => {
      const getFileCellValue = (targetKey: string): string => {
        const fileColName = mapping[targetKey];
        if (!fileColName) return "";
        const colIdx = headers.indexOf(fileColName);
        if (colIdx === -1) return "";
        return String(row[colIdx] || "").trim();
      };

      const rawNama = getFileCellValue("nama");
      const rawWa = getFileCellValue("nomorWa");
      const cleanPhone = sanitizePhone(rawWa);
      const email = getFileCellValue("email");
      const domisili = getFileCellValue("domisili") || "-";
      const pekerjaan = getFileCellValue("pekerjaan") || "-";
      
      // Auto-Classification / default projects / defaults
      let projectInput = getFileCellValue("namaProyek");
      // Pick matching project or default to first
      let matchedProj = projects.find(p => p.name.toLowerCase() === projectInput.toLowerCase());
      const namaProyek = matchedProj ? matchedProj.name : (projects[0]?.name || "Arcadia Townhouse");
      
      let typeInput = getFileCellValue("typeMinat");
      const defaultTypesList = matchedProj ? matchedProj.typeUnits : (projects[0]?.typeUnits || ["Tipe 36", "Tipe 45"]);
      const typeMinat = typeInput || defaultTypesList[0];

      const sumberInput = getFileCellValue("sumberLeads");
      const sumberLeads = standardizeSumberLeads(sumberInput || "Canvasing");

      const kategoriInput = getFileCellValue("kategoriLeads");
      const kategoriLeads = (kategoriInput === "Database Baru" || kategoriInput === "Database Lama" || kategoriInput === "Walk-In" || kategoriInput === "Event") 
        ? kategoriInput 
        : "Database Baru";

      // Status lead classification handles
      const statusInput = getFileCellValue("status");
      let status: LeadStatus = "Cold Leads";
      if (statusInput) {
        const lowerStatus = statusInput.toLowerCase().trim();
        if (lowerStatus.includes("rencana") || lowerStatus.includes("jadwal") || lowerStatus.includes("appointment") || lowerStatus.includes("janji survei") || lowerStatus.includes("janji survey")) status = "Rencana Survei";
        else if (lowerStatus === "hot" || lowerStatus.includes("hot")) status = "Hot Leads";
        else if (lowerStatus === "warm" || lowerStatus.includes("warm")) status = "Warm Leads";
        else if (lowerStatus === "cold" || lowerStatus.includes("cold")) status = "Cold Leads";
        else if (lowerStatus.includes("survey") || lowerStatus.includes("visit")) status = "Survey";
        else if (lowerStatus.includes("nego")) status = "Negosiasi";
        else if (lowerStatus.includes("booking") || lowerStatus.includes("utj")) status = "Booking";
        else if (lowerStatus.includes("refund") || lowerStatus.includes("batal")) status = "Refund";
        else if (lowerStatus.includes("closing") || lowerStatus.includes("akad")) status = "Closing";
        else if (lowerStatus.includes("not qualified") || lowerStatus.includes("nq") || lowerStatus.includes("reject") || lowerStatus.includes("tolak")) status = "Not Qualified (NQ)";
      }

      let catatan = getFileCellValue("catatan") || "-";
      const tagPsikologi = getFileCellValue("tagPsikologi");
      if (tagPsikologi && tagPsikologi.trim() !== "") {
        catatan = catatan !== "-" ? `${catatan} | [Profil: ${tagPsikologi.trim()}]` : `[Profil: ${tagPsikologi.trim()}]`;
      }

      // Check survey date extraction from notes (e.g. "[HASIL VISIT] Tgl: 2026-11-14 | Kesan: Sangat Tertarik")
      let surveyDate: string | undefined = undefined;
      const visitDateMatch = catatan.match(/(?:\[HASIL VISIT\]|\bvisit\b|\bsurvey\b)[^\d]*(\d{4}[-\/]\d{1,2}[-\/]\d{1,2})/i) || 
                             catatan.match(/(?:Tgl|Tanggal)[:\s]*(\d{4}[-\/]\d{1,2}[-\/]\d{1,2})/i);
      if (visitDateMatch) {
        surveyDate = visitDateMatch[1].replace(/\//g, "-");
      }

      // Check Follow-Up stage from notes (e.g. "[FU 2/7]")
      let followUpStage = 1;
      const fuMatch = catatan.match(/\[(?:FU|Follow[\s-]?Up)\s*(\d+)(?:\/(\d+))?\]/i);
      if (fuMatch) {
        followUpStage = Math.max(1, Math.min(14, parseInt(fuMatch[1], 10)));
      }

      const rawTanggal = getFileCellValue("tanggalMasuk");
      const resolvedCreatedAt = rawTanggal ? parseDateToISO(rawTanggal) : new Date().toISOString();

      const rawUpdate = getFileCellValue("updateTerakhir");
      const resolvedUpdatedAt = rawUpdate ? parseDateToISO(rawUpdate) : resolvedCreatedAt;

      // Smart Sales PIC matching from Excel file
      const salesInput = getFileCellValue("assignedSales");
      let assignedSalesId = "";
      let assignedSalesName = "";

      if (salesInput && salesInput.trim() !== "") {
        const trimmedSales = salesInput.trim();
        const lowerSales = trimmedSales.toLowerCase();

        // 1. Exact match with teamMembers
        const exactMember = teamMembers.find(m => m.name.toLowerCase() === lowerSales);
        if (exactMember) {
          assignedSalesId = exactMember.id;
          assignedSalesName = exactMember.name;
        } else {
          // 2. Partial/fuzzy match
          const partialMember = teamMembers.find(m => 
            m.name.toLowerCase().includes(lowerSales) || lowerSales.includes(m.name.toLowerCase())
          );
          if (partialMember) {
            assignedSalesId = partialMember.id;
            assignedSalesName = partialMember.name;
          } else if (lowerSales.includes("admin") || lowerSales.includes("best")) {
            // 3. Admin / Admin BEST match
            const adminMember = teamMembers.find(m => m.role === "Admin" || m.name.toLowerCase().includes("best") || m.name.toLowerCase().includes("admin"));
            if (adminMember) {
              assignedSalesId = adminMember.id;
              assignedSalesName = adminMember.name;
            } else {
              assignedSalesId = trimmedSales;
              assignedSalesName = trimmedSales;
            }
          } else {
            // 4. Preserved as is (e.g. Skillbrick, Haqqi) so no data is lost
            assignedSalesId = trimmedSales;
            assignedSalesName = trimmedSales;
          }
        }
      } else {
        // Fallback if no Sales column in file
        const getFallbackSalesId = () => {
          const activeSales = teamMembers.find(m => m.role === "Sales" && !m.isDeleted && (m.status || "active") === "active");
          if (activeSales) return { id: activeSales.id, name: activeSales.name };
          const activeManager = teamMembers.find(m => (m.role === "Manager" || m.role === "Admin") && !m.isDeleted && (m.status || "active") === "active");
          if (activeManager) return { id: activeManager.id, name: activeManager.name };
          const anyActive = teamMembers.find(m => !m.isDeleted && (m.status || "active") === "active");
          return anyActive ? { id: anyActive.id, name: anyActive.name } : { id: "member-1782082458776", name: "BEST Properti" };
        };

        const defaultSales = (currentUser?.role === "Sales")
          ? { id: currentUser.id, name: currentUser.name }
          : getFallbackSalesId();
        
        assignedSalesId = defaultSales.id;
        assignedSalesName = defaultSales.name;
      }

      const mappedLead = {
        index: idx + 1,
        nama: rawNama || `Prospect Tanpa Nama ${idx + 1}`,
        nomorWa: cleanPhone || rawWa, // fallback
        email,
        domisili,
        pekerjaan,
        namaProyek,
        typeMinat,
        sumberLeads,
        kategoriLeads,
        pembayaran: "KPR" as const, // default payment
        status,
        followUpStage,
        catatan,
        surveyDate,
        createdAt: resolvedCreatedAt,
        updatedAt: resolvedUpdatedAt,
        assignedSalesId,
        assignedSalesName,
        inputtedBySalesId: currentUser?.id || "system",
        inputtedBySalesName: currentUser?.name || "System Importer"
      };

      if (!rawWa || cleanPhone.length < 8) {
        errors.push({ ...mappedLead, reason: "Nomor WhatsApp tidak valid/kosong" });
      } else if (existingPhones.has(cleanPhone)) {
        duplicates.push({ 
          ...mappedLead, 
          existingLead: existingPhones.get(cleanPhone),
          reason: `Nomor sudah terdaftar: ${existingPhones.get(cleanPhone)?.nama}` 
        });
      } else {
        valid.push(mappedLead);
      }
      all.push(mappedLead);
    });

    setProcessedData({ valid, duplicates, errors, all });
    setStep(3); // advance to preview & duplicate strategy page
  };

  // Run the full Import flow
  const handleProceedImport = () => {
    setIsImporting(true);
    setImportProgress(5);
    setImportStatusText("Mempersiapkan integrasi database...");

    const { valid, duplicates, errors } = processedData;
    let finalToImport: Lead[] = [];
    let updatedCount = 0;
    let successCount = 0;
    let skippedCount = 0;

    // First, process direct valid leads (no duplicates)
    valid.forEach((row, i) => {
      const itemCreatedAt = row.createdAt || new Date().toISOString();
      const newLeadObj: Lead = {
        id: `lead-import-${Date.now()}-${idxToHex(i)}-${Math.floor(Math.random() * 1000)}`,
        nama: row.nama,
        nomorWa: row.nomorWa,
        pekerjaan: row.pekerjaan,
        domisili: row.domisili,
        email: row.email,
        namaProyek: row.namaProyek,
        typeMinat: row.typeMinat,
        sumberLeads: row.sumberLeads,
        pembayaran: row.pembayaran,
        status: row.status,
        kategoriLeads: row.kategoriLeads,
        followUpStage: row.followUpStage || 1,
        catatan: row.catatan,
        surveyDate: row.surveyDate,
        assignedSalesId: row.assignedSalesId,
        assignedSalesName: row.assignedSalesName,
        inputtedBySalesId: row.inputtedBySalesId || "system",
        inputtedBySalesName: row.inputtedBySalesName || "System Importer",
        createdAt: itemCreatedAt,
        updatedAt: row.updatedAt || itemCreatedAt,
        followUpHistory: [
          {
            id: `hist-import-${Date.now()}-${i}`,
            date: itemCreatedAt,
            stage: row.followUpStage || 1,
            note: `Diimpor secara massal dari berkas ${file?.name || "database"}. PIC: ${row.assignedSalesName || "-"}. Sumber: ${row.sumberLeads}${row.surveyDate ? ` (Tgl Visit: ${row.surveyDate})` : ""}`,
            status: row.status,
            type: "system",
            performedBy: currentUser?.name || "System Importer"
          }
        ]
      };
      finalToImport.push(newLeadObj);
      successCount++;
    });

    // Strategy for duplicate leads
    if (dupAction === "new") {
      // Tetap buat baru, append suffix/index
      duplicates.forEach((row, i) => {
        const uniqueSuffix = `lead-import-dup-${Date.now()}-${idxToHex(i)}-${Math.floor(Math.random() * 1000)}`;
        const itemCreatedAt = row.createdAt || new Date().toISOString();
        const newLeadObj: Lead = {
          id: uniqueSuffix,
          nama: `${row.nama} (Import Dup)`,
          nomorWa: `${row.nomorWa}`,
          pekerjaan: row.pekerjaan,
          domisili: row.domisili,
          email: row.email,
          namaProyek: row.namaProyek,
          typeMinat: row.typeMinat,
          sumberLeads: row.sumberLeads,
          pembayaran: row.pembayaran,
          status: row.status,
          kategoriLeads: row.kategoriLeads,
          followUpStage: row.followUpStage || 1,
          catatan: row.catatan,
          surveyDate: row.surveyDate,
          assignedSalesId: row.assignedSalesId,
          assignedSalesName: row.assignedSalesName,
          inputtedBySalesId: row.inputtedBySalesId || "system",
          inputtedBySalesName: row.inputtedBySalesName || "System Importer",
          createdAt: itemCreatedAt,
          updatedAt: row.updatedAt || itemCreatedAt,
          followUpHistory: [
            {
              id: `hist-import-dup-${Date.now()}-${i}`,
              date: itemCreatedAt,
              stage: row.followUpStage || 1,
              note: `Diimpor ganda atas permintaan user dari berkas ${file?.name || "database"}. PIC: ${row.assignedSalesName || "-"}.`,
              status: row.status,
              type: "system",
              performedBy: currentUser?.name || "System Importer"
            }
          ]
        };
        finalToImport.push(newLeadObj);
        successCount++;
      });
    } else if (dupAction === "update") {
      // Update existing lead records with the new file fields
      duplicates.forEach((row) => {
        if (row.existingLead) {
          const oldLead = row.existingLead as Lead;
          const updatedLead: Lead = {
            ...oldLead,
            nama: row.nama || oldLead.nama,
            domisili: row.domisili !== "-" ? row.domisili : oldLead.domisili,
            pekerjaan: row.pekerjaan !== "-" ? row.pekerjaan : oldLead.pekerjaan,
            email: row.email || oldLead.email,
            namaProyek: row.namaProyek || oldLead.namaProyek,
            typeMinat: row.typeMinat || oldLead.typeMinat,
            sumberLeads: row.sumberLeads || oldLead.sumberLeads,
            status: row.status || oldLead.status,
            kategoriLeads: row.kategoriLeads || oldLead.kategoriLeads,
            surveyDate: row.surveyDate || oldLead.surveyDate,
            assignedSalesId: row.assignedSalesId || oldLead.assignedSalesId,
            assignedSalesName: row.assignedSalesName || oldLead.assignedSalesName,
            catatan: `${oldLead.catatan}\n[Update Massal ${new Date().toLocaleDateString('id-ID')}]: ${row.catatan}`,
            updatedAt: row.updatedAt || new Date().toISOString()
          };
          bulkUpdateLeads([updatedLead]); // trigger context single or chunk updates
          updatedCount++;
        }
      });
    } else {
      // Skip duplicate leads
      skippedCount += duplicates.length;
    }

    // Perform bulk insertion in dynamic steps/timer to simulate high-performance handling
    let currentPrg = 10;
    const interval = setInterval(() => {
      currentPrg += 20;
      if (currentPrg >= 90) {
        clearInterval(interval);
        
        // Save leads and register log
        bulkAddLeads(finalToImport);
        
        // Audit log registration
        addActivityLog(
          currentUser?.id || "system",
          currentUser?.name || "System Importer",
          "Import Leads",
          `Impor data prospek massal dari file '${file?.name}' (${valid.length + duplicates.length} total baris dibaca). Hasil: ${successCount} baru disimpan, ${updatedCount} diperbarui, ${skippedCount} dilewati, ${errors.length} gagal.`
        );

        setImportSummary({
          total: processedData.all.length,
          success: successCount,
          updated: updatedCount,
          skipped: skippedCount,
          errors: errors.length
        });
        
        setImportProgress(100);
        setImportStatusText("Selesai! Database Leads berhasil disinkronisasi.");
        setIsImporting(false);
        setStep(4);
      } else {
        setImportProgress(currentPrg);
        setImportStatusText(`Memetakan dan mendaftarkan ${finalToImport.length} baris prospek ke database...`);
      }
    }, 400);
  };

  const idxToHex = (num: number): string => num.toString(16);

  const handleFieldMapChange = (fieldKey: string, fileHeader: string) => {
    setMapping(prev => ({ ...prev, [fieldKey]: fileHeader }));
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-850 flex flex-col max-h-[90vh]">
        
        {/* Header bar styled like GoHighLevel */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 dark:bg-blue-950 rounded-lg flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Portal Import Data Leads</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Unggah list prospek CRM untuk diklasifikasikan, divalidasi, dan diassign secara kilat.</p>
            </div>
          </div>
          
          <button 
            onClick={onClose}
            className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-400 dark:text-slate-300 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dynamic Stepper */}
        <div className="px-8 py-4 bg-slate-100/50 dark:bg-slate-950/20 border-b border-slate-150 dark:border-slate-850 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-5 w-full justify-around max-w-2xl mx-auto">
            <div className={`flex items-center gap-1.5 ${step === 1 ? 'text-blue-600' : 'text-slate-400'}`}>
              <span className={`w-5 h-5 font-mono text-[10px] rounded-full flex items-center justify-center border ${step === 1 ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/10' : 'border-slate-300'}`}>1</span>
              <span>Upload File</span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
            <div className={`flex items-center gap-1.5 ${step === 2 ? 'text-blue-600' : 'text-slate-400'}`}>
              <span className={`w-5 h-5 font-mono text-[10px] rounded-full flex items-center justify-center border ${step === 2 ? 'border-blue-600 bg-blue-50' : 'border-slate-300'}`}>2</span>
              <span>Mapping Kolom</span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
            <div className={`flex items-center gap-1.5 ${step === 3 ? 'text-blue-600' : 'text-slate-400'}`}>
              <span className={`w-5 h-5 font-mono text-[10px] rounded-full flex items-center justify-center border ${step === 3 ? 'border-blue-600 bg-blue-50' : 'border-slate-300'}`}>3</span>
              <span>Preview & Duplikat</span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
            <div className={`flex items-center gap-1.5 ${step === 4 ? 'text-blue-600' : 'text-slate-400'}`}>
              <span className={`w-5 h-5 font-mono text-[10px] rounded-full flex items-center justify-center border ${step === 4 ? 'border-blue-600 bg-blue-50' : 'border-slate-300'}`}>4</span>
              <span>Selesai</span>
            </div>
          </div>
        </div>

        {/* Modal Viewport content container */}
        <div className="flex-1 overflow-y-auto p-6 font-sans">
          
          {/* STEP 1: UPLOAD FILE DRAG AND DROP */}
          {step === 1 && (
            <div className="space-y-6 max-w-xl mx-auto py-4">
              <div className="text-center space-y-1.5">
                <h4 className="text-sm font-bold text-slate-700 dark:text-slate-100">Siapkan & Unggah Berkas Kontak Anda</h4>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Sistem kami menganalisis format kolom secara cerdas. Unggah file spreadsheet penjualan properti Anda, baik yang bersumber dari telesales, lead ads, canvasing lapangan, live TikTok, maupun marketplace.
                </p>
              </div>

              {/* Drag Area */}
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all ${
                  dragActive 
                    ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20' 
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/20'
                }`}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                />
                <FileSpreadsheet className="w-12 h-12 text-slate-400 dark:text-slate-500 mx-auto mb-4 animate-bounce duration-500" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Tarik dan jatuhkan berkas di sini atau klik untuk merambah</p>
                <p className="text-[10px] text-slate-400 mt-1">Dukungan format: .xlsx, .xls, .csv hingga maksimal 10.000 data</p>
              </div>

              {/* Help Download Template Banner */}
              <div className="bg-slate-50 dark:bg-slate-950/50 rounded-xl p-4 border border-slate-150 dark:border-slate-850 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-50 dark:bg-amber-950/30 rounded-lg text-amber-600">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="text-[11px] font-bold text-slate-700 dark:text-slate-300">Belum memiliki pola ekspor?</h5>
                    <p className="text-[9.5px] text-slate-400">Unduh template CSV standar kami untuk mengimpor dengan kecocokan kolom 100% instan.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={downloadTemplate}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] rounded-lg transition-transform hover:-translate-y-0.5 shadow-sm"
                >
                  <Download className="w-3 h-3" />
                  <span>Unduh Template</span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: AUTO & MANUAL MAPPING */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="bg-blue-50 dark:bg-blue-950/35 border border-blue-100 dark:border-blue-900 p-4 rounded-xl flex items-start gap-3">
                <Settings className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-[11px] font-bold text-blue-800 dark:text-blue-400">Pemetaan Kolom Otomatis (Auto Columns Mapping)</h4>
                  <p className="text-[10px] text-blue-600/80 leading-relaxed mt-0.5">
                    Sistem otomatis menganalisis dan mencocokkan kolom header file Anda ke database CRM kami. Pastikan semua kolom wajib di bawah ini telah terpetakan dengan benar, atau sesuaikan secara manual.
                  </p>
                </div>
              </div>

              {/* Mapping table list */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-805 text-slate-400 font-bold uppercase tracking-wider text-[9px]">
                      <th className="py-2.5 px-4 pl-5">Field Target CRM</th>
                      <th className="py-2.5 px-4">Kewajiban</th>
                      <th className="py-2.5 px-4">Kolom Sumber di Berkas Anda</th>
                      <th className="py-2.5 px-4">Status Kecocokan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {TARGET_FIELDS.map(field => {
                      const fileCol = mapping[field.key];
                      const isMapped = fileCol && fileCol !== "";
                      
                      return (
                        <tr key={field.key} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/10">
                          <td className="py-2 px-4 pl-5 font-bold text-slate-700 dark:text-slate-300">
                            {field.label}
                          </td>
                          <td className="py-2 px-4">
                            {field.required ? (
                              <span className="text-[9px] font-bold text-red-500 bg-red-50 dark:bg-red-950/30 px-2 py-0.5 rounded-full">WAJIB</span>
                            ) : (
                              <span className="text-[9px] font-medium text-slate-400">Opsional</span>
                            )}
                          </td>
                          <td className="py-2 px-4">
                            <select
                              value={fileCol}
                              onChange={(e) => handleFieldMapChange(field.key, e.target.value)}
                              className="bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-300 text-[11px] font-semibold border border-slate-200 dark:border-slate-850 rounded-lg p-1.5 focus:ring-1 focus:ring-blue-500 w-full max-w-xs cursor-pointer"
                            >
                              <option value="">-- Abaikan Kolom Ini --</option>
                              {headers.map(h => (
                                <option key={h} value={h}>{h}</option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-4">
                            {isMapped ? (
                              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                <span>Terpetakan Otomatis</span>
                              </span>
                            ) : field.required ? (
                              <span className="text-[10px] font-bold text-red-500 bg-red-50 dark:bg-red-950/30 px-2.5 py-1 rounded-lg inline-flex items-center gap-1 animate-pulse">
                                <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                <span>Harus Dipetakan</span>
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium text-slate-400">Diabaikan (Kosong)</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Actions panel */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-200 font-bold rounded-lg text-xs flex items-center gap-1 transition-transform border border-slate-250 dark:border-slate-750"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Kembali</span>
                </button>

                <button
                  type="button"
                  onClick={computeProcessedData}
                  disabled={!mapping["nama"] || !mapping["nomorWa"]}
                  className={`px-5 py-2 font-bold rounded-lg text-xs flex items-center gap-1 transition-transform hover:-translate-y-0.5 shadow-md ${
                    mapping["nama"] && mapping["nomorWa"]
                      ? 'bg-blue-600 hover:bg-blue-700 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <span>Lanjutkan ke Pratinjau</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: PREVIEW TABLE & DUPLICATION RESOLUTION */}
          {step === 3 && (
            <div className="space-y-5">
              
              {/* Top analytics counter blocks to convey HubSpot quality */}
              <div className="grid grid-cols-4 gap-4">
                <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-850">
                  <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">Total Baris File</span>
                  <span className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mt-1 block">
                    {processedData.all.length} <span className="text-xs font-normal text-slate-500">Record</span>
                  </span>
                </div>
                <div className="bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 rounded-xl border border-emerald-500/10 dark:border-emerald-500/5">
                  <span className="text-[9px] uppercase font-bold text-emerald-600 block tracking-wider">Data Valid</span>
                  <span className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 block">
                    {processedData.valid.length} <span className="text-xs font-normal text-emerald-500">Normal</span>
                  </span>
                </div>
                <div className="bg-amber-50/40 dark:bg-amber-950/20 p-3.5 rounded-xl border border-amber-500/10 dark:border-amber-500/5">
                  <span className="text-[9px] uppercase font-bold text-amber-600 block tracking-wider">Terdeteksi Duplikat (WA)</span>
                  <span className="text-xl font-extrabold text-amber-700 dark:text-amber-400 mt-1 block">
                    {processedData.duplicates.length} <span className="text-xs font-normal text-amber-500">Ada di CRM</span>
                  </span>
                </div>
                <div className="bg-red-50/40 dark:bg-red-950/20 p-3.5 rounded-xl border border-red-500/10 dark:border-red-500/5">
                  <span className="text-[9px] uppercase font-bold text-red-600 block tracking-wider">Format Data Error</span>
                  <span className="text-xl font-extrabold text-red-700 dark:text-red-400 mt-1 block">
                    {processedData.errors.length} <span className="text-xs font-normal text-red-500">Baris</span>
                  </span>
                </div>
              </div>

              {/* Duplicate behavior options selector */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm space-y-3">
                <h5 className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200 uppercase tracking-wide flex items-center gap-1.5 text-blue-600">
                  <Settings className="w-4 h-4 shrink-0 text-blue-500" />
                  <span>Pilih Aturan/Resolusi Data Duplikasi WA</span>
                </h5>
                <div className="grid grid-cols-3 gap-3.5">
                  <label className={`border rounded-xl p-3 flex flex-col justify-between cursor-pointer transition-all ${
                    dupAction === "skip" 
                      ? 'border-blue-600 bg-blue-50/20 dark:bg-blue-950/10 text-blue-700 dark:text-blue-300' 
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50/50'
                  }`}>
                    <div className="flex items-center gap-1.5">
                      <input 
                        type="radio" 
                        name="dup" 
                        checked={dupAction === "skip"}
                        onChange={() => setDupAction("skip")}
                        className="text-blue-600"
                      />
                      <span className="text-xs font-bold">Lewati Data Duplikat</span>
                    </div>
                    <p className="text-[9.5px] text-slate-400 mt-1.5 leading-relaxed">
                      Lompati kontak duplikat dan prioritaskan menyimpan data baru saja guna menghindari penumpukan ganda.
                    </p>
                  </label>

                  <label className={`border rounded-xl p-3 flex flex-col justify-between cursor-pointer transition-all ${
                    dupAction === "update" 
                      ? 'border-blue-600 bg-blue-50/20 dark:bg-blue-950/10 text-blue-700 dark:text-blue-300' 
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50/50'
                  }`}>
                    <div className="flex items-center gap-1.5">
                      <input 
                        type="radio" 
                        name="dup" 
                        checked={dupAction === "update"}
                        onChange={() => setDupAction("update")}
                        className="text-blue-600"
                      />
                      <span className="text-xs font-bold">Update Data Lama</span>
                    </div>
                    <p className="text-[9.5px] text-slate-400 mt-1.5 leading-relaxed">
                      Gabungkan/Timpa kolom kosong dari berkas baru langsung ke dalam profile prospek lama yang sudah ada di CRM.
                    </p>
                  </label>

                  <label className={`border rounded-xl p-3 flex flex-col justify-between cursor-pointer transition-all ${
                    dupAction === "new" 
                      ? 'border-blue-600 bg-blue-50/20 dark:bg-blue-950/10 text-blue-700 dark:text-blue-300' 
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50/50'
                  }`}>
                    <div className="flex items-center gap-1.5">
                      <input 
                        type="radio" 
                        name="dup" 
                        checked={dupAction === "new"}
                        onChange={() => setDupAction("new")}
                        className="text-blue-600"
                      />
                      <span className="text-xs font-bold">Tetap Buat Data Baru</span>
                    </div>
                    <p className="text-[9.5px] text-slate-400 mt-1.5 leading-relaxed">
                      Membiarkan pembuatan data ganda secara utuh di database (mungkin memicu duplikasi kontak sales).
                    </p>
                  </label>
                </div>
              </div>

              {/* Table Pratinjau HubSpot style */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
                <div className="bg-slate-50 dark:bg-slate-950 p-3 border-b border-slate-200 dark:border-slate-850 flex items-center justify-between">
                  <h6 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Tabel Pratinjau Impor (15 Data Teratas)</h6>
                  <span className="text-[9.5px] text-slate-400">Total data siap tayang: {processedData.all.length} prospek</span>
                </div>
                <div className="overflow-x-auto max-h-[180px]">
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead className="bg-slate-100/50 dark:bg-slate-950/80 sticky top-0 text-slate-500 font-bold border-b border-slate-150">
                      <tr>
                        <th className="py-2 px-3 pl-4"># Row</th>
                        <th className="py-2 px-3">Waktu Masuk</th>
                        <th className="py-2 px-3">Nama Konsumen</th>
                        <th className="py-2 px-3">Nomor WA</th>
                        <th className="py-2 px-3">Sales PIC</th>
                        <th className="py-2 px-3">Sumber</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Catatan / Keterangan</th>
                        <th className="py-2 px-3">Status Diagnosa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/40">
                      {processedData.all.slice(0, 15).map((row, i) => {
                        const isErr = processedData.errors.some(e => e.index === row.index);
                        const isDup = processedData.duplicates.some(d => d.index === row.index);
                        const displayDate = row.createdAt ? row.createdAt.replace("T", " ").substring(0, 16) : "-";
                        
                        return (
                          <tr key={row.index} className="hover:bg-slate-55 dark:hover:bg-slate-850/20 text-slate-600 dark:text-slate-400">
                            <td className="py-2 px-3 pl-4 font-mono font-bold text-slate-400">{row.index}</td>
                            <td className="py-2 px-3 font-mono text-[10px] text-slate-500 whitespace-nowrap">{displayDate}</td>
                            <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">{row.nama}</td>
                            <td className="py-2 px-3 font-mono text-[10px]">+{row.nomorWa}</td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                                {row.assignedSalesName || "Unassigned"}
                              </span>
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">{row.sumberLeads}</td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">{row.status}</span>
                            </td>
                            <td className="py-2 px-3 max-w-xs truncate text-[10px]">
                              <span title={row.catatan}>{row.catatan}</span>
                              {row.surveyDate && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                  📍 Visit: {row.surveyDate}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {isErr ? (
                                <span className="px-1.5 py-0.5 rounded text-[8.5px] font-bold bg-red-100 text-red-800">EMPTY PHONE</span>
                              ) : isDup ? (
                                <span className="px-1.5 py-0.5 rounded text-[8.5px] font-bold bg-amber-100 text-amber-800">DUPLIKAT WA</span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[8.5px] font-bold bg-emerald-100 text-emerald-800">VALID / SIAP</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {processedData.all.length === 0 && (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-slate-400">Berkas tidak memiliki data valid yang bisa terbaca.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-200 font-bold rounded-lg text-xs flex items-center gap-1 transition-transform border border-slate-250 dark:border-slate-750"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Ubah Mapping</span>
                </button>

                <button
                  type="button"
                  onClick={handleProceedImport}
                  className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs flex items-center gap-2 transition-transform hover:-translate-y-0.5 shadow-md shadow-blue-500/10"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Mulai Sinkronisasi Import Massal</span>
                </button>
              </div>

            </div>
          )}

          {/* STEP 4: PROGRESS OVERLAY / SUCCESS SUMMARY */}
          {step === 4 && (
            <div className="text-center py-6 max-w-md mx-auto space-y-6">
              <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-2 animate-bounce">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              
              <div className="space-y-1.5">
                <h4 className="text-base font-bold text-slate-800 dark:text-slate-100">Impor Berhasil Diselesaikan!</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Laporan sinkronisasi massal Anda berhasil diinput langsung kedalam basis data utama CRM dan direkam dalam riwayat aktivitas log.
                </p>
              </div>

              {/* Progress Detail Table Box */}
              <div className="bg-slate-50 dark:bg-slate-950/50 p-4 rounded-2xl border border-slate-150 dark:border-slate-850/80 divide-y divide-slate-200/50 text-left font-sans text-xs space-y-2.5">
                <div className="flex justify-between font-medium text-slate-500 pb-1.5">
                  <span>Metrik Lapangan</span>
                  <span>Hasil Akhir Baris</span>
                </div>
                
                <div className="flex justify-between py-2 text-slate-700 dark:text-slate-350">
                  <span className="font-semibold text-slate-600">Total Kontak Dibaca</span>
                  <span className="font-bold font-mono">{importSummary.total} Baris</span>
                </div>
                <div className="flex justify-between py-2 text-slate-700 dark:text-slate-350">
                  <span className="font-semibold text-emerald-600">Leads Baru Masuk</span>
                  <span className="font-bold font-mono text-emerald-600">+{importSummary.success} Lead</span>
                </div>
                <div className="flex justify-between py-2 text-slate-700 dark:text-slate-350">
                  <span className="font-semibold text-blue-600">Leads Lama Diperbarui</span>
                  <span className="font-bold font-mono text-blue-600">+{importSummary.updated} Updated</span>
                </div>
                <div className="flex justify-between py-2 text-slate-700 dark:text-slate-350">
                  <span className="font-semibold text-amber-500">Duplikat Dilewati (Skip)</span>
                  <span className="font-bold font-mono text-amber-500">{importSummary.skipped} Skip</span>
                </div>
                <div className="flex justify-between pt-2 text-slate-700 dark:text-slate-350">
                  <span className="font-semibold text-red-500">Data Error (Dilewati)</span>
                  <span className="font-bold font-mono text-red-500">{importSummary.errors} Error</span>
                </div>
              </div>

              <div className="bg-blue-50 dark:bg-blue-950/30 p-3 rounded-xl text-[10px] text-slate-500 text-center border border-blue-150/40">
                Data hasil import sekarang telah terdelegasi otomatis ke Sales Team pendamping, bisa diubah status massal, dipindahkan, diedit, dan diberi catatan langsung di papan Kanban atau tabel database.
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 bg-blue-800 hover:bg-blue-900 text-white font-bold rounded-xl text-xs transition-transform hover:-translate-y-0.5"
              >
                Kembali ke Database Leads
              </button>
            </div>
          )}

          {/* ACTIVE IMPORTING LOADER GLASS PANEL OVERLAY */}
          {isImporting && (
            <div className="absolute inset-0 bg-white/95 dark:bg-slate-900/95 z-50 flex flex-col justify-center items-center p-8 space-y-4">
              <Loader2 className="w-12 h-12 text-blue-600 dark:text-blue-400 animate-spin" />
              <div className="text-center space-y-2 max-w-xs">
                <span className="text-xs font-bold text-slate-755 dark:text-slate-200">{importStatusText}</span>
                <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden border border-slate-200/50">
                  <div className="h-full bg-blue-600 transition-all duration-300" style={{ width: `${importProgress}%` }} />
                </div>
                <span className="text-[10px] font-bold text-slate-400">{importProgress}% Terproses</span>
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
};
