export type DocumentCategory = 
  | "Tanda Terima"
  | "Kuitansi"
  | "SPKB / SPR"
  | "SKJB"
  | "Pernyataan KPR"
  | "Invoice"
  | "Lainnya";

export type ApprovalStatus = 
  | "Draft"
  | "Pending Review Sales"
  | "Pending Manager Approval"
  | "Approved"
  | "Rejected";

export interface ApprovalRecord {
  id: string;
  role: string;
  userName: string;
  status: "Approved" | "Rejected" | "Pending";
  date: string;
  note?: string;
}

export interface DigitalSignature {
  consumerSigned?: boolean;
  consumerName?: string;
  consumerSignDate?: string;
  directorSigned?: boolean;
  directorName?: string;
  directorSignDate?: string;
  isLocked: boolean;
  signatureHash?: string;
}

export interface AIValidationResult {
  isPassed: boolean;
  score: number; // 0 - 100
  errors: string[];
  warnings: string[];
  suggestions: string[];
  checkedAt: string;
}

export interface DynamicClause {
  id: string;
  conditionKey: string; // e.g. "pembayaran === 'KPR'"
  conditionLabel: string;
  clauseTitle: string;
  clauseContent: string;
}

export interface DocumentTemplate {
  id: string;
  code: string; // e.g., "MKT-01", "MKT-02", "SKJB-01", "SKP-KPR", "KUITANSI-01"
  title: string;
  category: DocumentCategory;
  version: string; // e.g., "v1.0", "v2.0 Syariah"
  description: string;
  headerLogo?: string;
  companyName: string;
  projectName: string;
  autoNumberFormat: string; // e.g. "KW-{YYYY}-{0000}" or "03/ SPKB / ARC / {ROMAN_MONTH} / {YYYY}"
  placeholders: string[]; // e.g., ["nama_konsumen", "nik", "alamat_ktp", "no_hp", "unit_blok", ...]
  defaultContentHtml: string;
  dynamicClauses?: DynamicClause[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedDocument {
  id: string;
  docNumber: string; // Auto numbered e.g. "01/ SPKB / ARC / III / 2026"
  templateId: string;
  templateCode: string;
  templateTitle: string;
  category: DocumentCategory;
  version: string;
  leadId: string;
  leadName: string;
  leadPhone: string;
  leadEmail?: string;
  projectName: string;
  unitBlock: string;
  unitType?: string;
  buildingArea?: number;
  landArea?: number;
  amount: number;
  pembayaranType: "KPR" | "Cash Bertahap" | "Cash Keras";
  placeholderValues: Record<string, any>;
  renderedContentHtml: string;
  approvalStatus: ApprovalStatus;
  approvalHistory: ApprovalRecord[];
  signature: DigitalSignature;
  aiValidation: AIValidationResult;
  createdByUserId: string;
  createdByUserName: string;
  createdAt: string;
  updatedAt: string;
  pdfGenerated?: boolean;
}
