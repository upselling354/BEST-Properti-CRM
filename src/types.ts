export type UserRole = "Admin" | "Manager" | "Sales" | "CS" | "Owner" | "Marketing";

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  password?: string;
  pin?: string;
  role: UserRole;
  phone: string;
  avatar: string;
  assignedProject?: string;
  kpiTarget: {
    calls: number;
    surveys: number;
    closings: number;
    whatsappBlast: number;
    postingSosmed: number;
  };
  status?: "active" | "inactive";
  permissions?: string[];
  createdAt?: string;
  lastLogin?: string;
  isDeleted?: boolean;
}

export interface UserActivityLog {
  id: string;
  userId: string;
  userName: string;
  action: string;
  timestamp: string;
  details: string;
}

export type LeadStatus =
  | "Cold Leads"
  | "Warm Leads"
  | "Hot Leads"
  | "Rencana Survei"
  | "Survey"
  | "Negosiasi"
  | "Booking"
  | "Refund"
  | "Closing"
  | "Not Qualified (NQ)";

export interface FollowUpHistory {
  id: string;
  date: string;
  stage: number; // 1 to 14
  note: string;
  status: string;
  type: "whatsapp" | "call" | "visit" | "system";
  performedBy: string;
}

export interface MetaAdHistoryEntry {
  code: string;
  detectedAt: string;
  providerMessageId: string;
  messageText?: string;
  source?: "auto" | "manual";
  performedBy?: string;
}

export type LeadQualityCategory = "Suspect" | "Spam" | "NQ";

export interface Lead {
  id: string;
  nama: string;
  nomorWa: string;
  pekerjaan: string;
  domisili: string;
  email?: string;
  namaProyek: string;
  typeMinat: string;
  sumberLeads: string;
  pembayaran: "KPR" | "Cash Bertahap" | "Cash Keras";
  status: LeadStatus;
  leadQuality?: LeadQualityCategory;
  nqReason?: string;
  kategoriLeads: "Database Baru" | "Database Lama" | "Walk-In" | "Event";
  followUpStage: number; // 1-14
  catatan: string;
  notesUpdatedAt?: string;
  assignedSalesId: string;
  createdAt: string;
  updatedAt: string;
  lastFollowUpDate?: string;
  nextFollowUpDate?: string;
  followUpHistory: FollowUpHistory[];
  surveyDate?: string;
  noWhatsapp?: string;
  assignedSalesName?: string;
  inputtedBySalesId?: string;
  inputtedBySalesName?: string;
  isSimulation?: boolean;
  lastInboundAt?: string;
  inboundCount?: number;
  lastInboundSource?: string;
  metaAdCode?: string;
  latestMetaAdCode?: string;
  metaAdHistory?: MetaAdHistoryEntry[];
  metaAdFirstSeenAt?: string;
  metaAdLastSeenAt?: string;
}

export interface DailyActivity {
  id: string;
  salesId: string;
  tanggal: string; // YYYY-MM-DD
  kontenHarian: number;
  listingAktif: number;
  hunterIg: number;
  hunterTiktok: number;
  affiliateAgen: number;
  referral: number;
  fuDatabaseLama: number;
  postingSosmed: number;
  waBlast: number;
  liveTiktok: number;
  lokasiCanvas?: number;
  leadsCanvas?: number;
}

export interface ProjectUnitType {
  id: string;
  name: string;
  price: number; // in IDR
  surfaceArea?: number; // LT (m2)
  buildingArea?: number; // LB (m2)
  stockAvailable?: number;
  stockBooking?: number;
  stockSold?: number;
}

export interface PropertyProject {
  id: string;
  name: string;
  location: string;
  typeUnits: string[];
  unitTypes?: ProjectUnitType[];
  totalUnits: number;
  unitAvailable: number;
  unitBooking: number;
  unitSold: number;
  priceStart: number; // in IDR
  priceListUrl: string;
  marketingKitUrl: string;
  description: string;
}

export interface Attendance {
  id: string;
  salesId: string;
  salesName: string;
  tanggal: string; // YYYY-MM-DD
  checkInTime: string; // HH:mm:ss
  checkInGPS?: string; // Coordinates or location name
  checkInSelfie?: string; // Base64 data URL
  checkInAccuracy?: number; // GPS accuracy in meters
  checkInAddress?: string; // Geocoded address
  checkInGoogleMaps?: string; // Google Maps link
  checkInRadiusStatus?: "Dalam Radius" | "Luar Radius" | "N/A";
  checkOutTime?: string; // HH:mm:ss
  checkOutGPS?: string;
  checkOutAccuracy?: number; // GPS accuracy in meters
  checkOutAddress?: string; // Geocoded address
  checkOutGoogleMaps?: string; // Google Maps link
  checkOutRadiusStatus?: "Dalam Radius" | "Luar Radius" | "N/A";
  catatanAktivitas?: string;
  status: "Hadir" | "Terlambat" | "Sakit" | "Izin" | "Alpa";
  
  // Daily Activities captured upon check-out
  leadsFollowUp?: number;
  surveyCount?: number;
  bookingCount?: number;

  // Option B: Canvassing Tracking fields
  canvassingLocation?: string;
  canvassingFlyers?: number;
  canvassingLeads?: number;
  canvassingPotential?: "Tinggi" | "Sedang" | "Rendah" | "";
}

export interface AdMetric {
  id: string;
  date: string; // YYYY-MM-DD
  platform: string; // "Meta Ads", "Google Ads", "TikTok Ads", etc.
  adAccount?: string; // Nama/ID Akun Iklan, e.g., "Akun Iklan Utama"
  campaignName?: string; // Nama Campaign, e.g., "Promo Ramadhan"
  spend: number; // Spend / Anggaran, Rp
  impressions: number; // Impressions / Jangkauan
  clicks: number; // Klik / Clicks
  leads: number; // Prospek / Leads
  surveys?: number; // Kunjungan / Survei
  closings?: number; // Closing Konsumen
  ctr: number; // Click-Through Rate, %
  cpc: number; // Cost Per Click, Rp
  cpl: number; // Cost Per Lead, Rp
  cpm: number; // Cost Per Mille (1000 Impressions), Rp
  cps?: number; // Cost Per Survey / Kunjungan, Rp
  cpa: number; // Cost Per Acquisition (CPA) / Closing, Rp
  inputtedById?: string;
  inputtedByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdKpiTargets {
  ctr: number; // Target CTR, e.g., 1.5%
  cpc: number; // Target CPC, e.g., 3000
  cpl: number; // Target CPL, e.g., 45000
  cpm: number; // Target CPM, e.g., 50000
  cps?: number; // Target CPS, e.g., 300000
  cpa: number; // Target CPA, e.g., 500000
}

export interface ContentProduction {
  id: string;
  title: string;
  type: "Reels" | "Ads";
  status: "Ideation" | "Scripting" | "Filming" | "Editing" | "Ready" | "Posted";
  targetDate: string; // YYYY-MM-DD
  publishDate?: string; // YYYY-MM-DD
  videoUrl?: string; // Link to social media / ad manager
  editorId: string; // ID of the content team member
  editorName: string; // Name of the content team member
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  platforms?: string[]; // e.g. ["Instagram", "TikTok", "YouTube Shorts", "Facebook", "Meta Ads"]
  caption?: string; // Copywriting caption
  checklist?: { // Subtask checklist status
    script: boolean;
    filming: boolean;
    editing: boolean;
    thumbnail: boolean;
    caption: boolean;
  };
}

export interface ContentKpiTargets {
  weeklyReelsTarget: number; // Target reels per week (e.g. 3-5, default 4)
  weeklyAdsTarget: number;   // Target video ads per week (default 3)
}

export interface KPRDocumentChecklist {
  ktp: boolean;
  kk: boolean;
  npwp: boolean;
  slipGaji: boolean;
  rekeningKoran: boolean;
  spt: boolean;
  skk: boolean; // Surat Keterangan Kerja
}

export interface KPRMonitoring {
  id: string;
  leadId: string;
  leadName: string;
  projectName: string;
  unitType: string;
  unitPrice: number;
  bankName: string;
  documentChecklist: KPRDocumentChecklist;
  coachingStatus: "Belum Mulai" | "Proses Coaching" | "Selesai Coaching" | "Tidak Perlu";
  coachingCompleteDate?: string; // YYYY-MM-DD
  documentCompleteDate?: string; // YYYY-MM-DD
  interviewStatus: "Belum Dijadwalkan" | "Dijadwalkan" | "Selesai" | "Ditolak / Reschedule";
  interviewDate?: string; // YYYY-MM-DD
  creditApprovalStatus: "Menunggu" | "Disetujui" | "Ditolak" | "Banding";
  approvedPlafon: number;
  targetAkadDate?: string; // YYYY-MM-DD
  notes?: string;
  updatedAt?: string;
  createdAt?: string;
}

export interface ChatConversation {
  id: string;
  customerName: string;
  phone: string;
  deviceId: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
  assignedCsId?: string;
  assignedCsName?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  providerMessageId: string;
  direction: "inbound" | "outbound";
  text: string;
  status: "sent" | "delivered" | "read" | "received" | "failed";
  createdAt: string;
  senderName?: string;
}

export interface ChatDevice {
  id: string;
  name: string;
  phone: string;
  status: "connected" | "disconnected" | "connecting";
  createdAt?: string;
  updatedAt?: string;
}




