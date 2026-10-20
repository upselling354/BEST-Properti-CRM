import React, { createContext, useContext, useState, useEffect } from "react";
import { Lead, DailyActivity, TeamMember, PropertyProject, UserRole, FollowUpHistory, LeadStatus, UserActivityLog, Attendance, AdMetric, AdKpiTargets, ContentProduction, ContentKpiTargets, KPRMonitoring } from "../types";
import { initialLeads, initialActivities, initialProjects, initialTeamMembers } from "../dummyData";
import { collection, doc, getDocs, getDoc, setDoc, deleteDoc, onSnapshot } from "firebase/firestore";
import { db, auth } from "../firebase";
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from "firebase/auth";
import { standardizeSumberLeads } from "../utils/leadStandardizer";

interface CRMContextType {
  isQuotaExceeded: boolean;
  leads: Lead[];
  activities: DailyActivity[];
  projects: PropertyProject[];
  teamMembers: TeamMember[];
  currentUser: TeamMember | null;
  currentFilterProject: string;
  isDarkMode: boolean;
  notifications: Array<{ id: string; text: string; time: string; read: boolean; type: string; leadId?: string }>;
  login: (email: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  switchUserRole: (role: UserRole) => void;
  addLead: (lead: Omit<Lead, "id" | "createdAt" | "updatedAt" | "followUpHistory"> & { createdAt?: string }) => void;
  updateLead: (lead: Lead) => void;
  deleteLead: (id: string) => void;
  addActivity: (activity: Omit<DailyActivity, "id">) => void;
  addFollowUp: (leadId: string, history: Omit<FollowUpHistory, "id" | "date" | "performedBy">, nextStatus?: LeadStatus, nextStageChange?: number) => void;
  addTeamMember: (member: Omit<TeamMember, "id">) => void;
  updateTeamMember: (member: TeamMember) => void;
  deleteTeamMember: (id: string, soft?: boolean) => void;
  userActivityLogs: UserActivityLog[];
  addActivityLog: (userId: string, userName: string, action: string, details: string) => void;
  toggleDarkMode: () => void;
  setFilterProject: (projectName: string) => void;
  clearNotifications: () => void;
  readNotification: (id: string) => void;
  bulkAddLeads: (newLeadsList: Lead[]) => void;
  bulkUpdateLeads: (updatedLeadsList: Lead[]) => void;
  bulkAssignLeads: (leadIds: string[], salesId: string) => void;
  bulkUpdateLeadsStatus: (leadIds: string[], status: LeadStatus) => void;
  bulkUpdateLeadsCategory: (leadIds: string[], category: "Database Baru" | "Database Lama" | "Walk-In" | "Event") => void;
  bulkDeleteLeads: (leadIds: string[]) => void;
  addProject: (project: PropertyProject) => void;
  deleteProject: (id: string) => void;
  updateProject: (project: PropertyProject) => void;
  attendances: Attendance[];
  checkIn: (
    selfieBase64: string, 
    gpsString: string, 
    delayLabel?: "Hadir" | "Terlambat",
    accuracy?: number,
    address?: string,
    googleMaps?: string,
    radiusStatus?: "Dalam Radius" | "Luar Radius" | "N/A"
  ) => void;
  checkOut: (
    gpsString: string, 
    leadsFollowUp: number, 
    surveyCount: number, 
    bookingCount: number, 
    catatanAktivitas: string,
    accuracy?: number,
    address?: string,
    googleMaps?: string,
    radiusStatus?: "Dalam Radius" | "Luar Radius" | "N/A",
    canvassingLocation?: string,
    canvassingFlyers?: number,
    canvassingLeads?: number,
    canvassingPotential?: "Tinggi" | "Sedang" | "Rendah" | ""
  ) => void;
  submitLeaveRecord: (salesId: string, salesName: string, date: string, type: "Sakit" | "Izin", note: string) => void;
  dailyTargets: {
    waBlast: number;
    hunterIg: number;
    hunterTiktok: number;
    fuDatabaseLama: number;
    kontenHarian: number;
    postingSosmed: number;
    listingAktif: number;
    affiliateAgen: number;
    referral: number;
    liveTiktok: number;
    lokasiCanvas: number;
    leadsCanvas: number;
  };
  updateDailyTargets: (targets: {
    waBlast: number;
    hunterIg: number;
    hunterTiktok: number;
    fuDatabaseLama: number;
    kontenHarian: number;
    postingSosmed: number;
    listingAktif: number;
    affiliateAgen: number;
    referral: number;
    liveTiktok: number;
    lokasiCanvas: number;
    leadsCanvas: number;
  }) => void;
  kpiWeights: {
    waBlast: number;
    postingSosmed: number;
    liveTiktok: number;
    calls: number;
    fuDatabaseLama: number;
  };
  updateKpiWeights: (weights: {
    waBlast: number;
    postingSosmed: number;
    liveTiktok: number;
    calls: number;
    fuDatabaseLama: number;
  }) => void;
  attendanceSettings: {
    lateThreshold: string;
  };
  updateAttendanceSettings: (settings: { lateThreshold: string }) => void;
  adMetrics: AdMetric[];
  adKpiTargets: AdKpiTargets;
  addAdMetric: (metric: Omit<AdMetric, "id">) => void;
  updateAdMetric: (metric: AdMetric) => void;
  deleteAdMetric: (id: string) => void;
  updateAdKpiTargets: (targets: AdKpiTargets) => void;
  contentProductions: ContentProduction[];
  contentKpiTargets: ContentKpiTargets;
  addContentProduction: (content: Omit<ContentProduction, "id">) => void;
  updateContentProduction: (content: ContentProduction) => void;
  deleteContentProduction: (id: string) => void;
  updateContentKpiTargets: (targets: ContentKpiTargets) => void;
  kprs: KPRMonitoring[];
  addKPR: (kpr: Omit<KPRMonitoring, "id">) => void;
  updateKPR: (kpr: KPRMonitoring) => void;
  deleteKPR: (id: string) => void;
  cleanUpLeadSources: () => Promise<number>;
  metaPixelId: string;
  metaAccessToken: string;
  metaConversionLogs: Array<{ id: string; timestamp: string; eventName: string; leadName: string; status: "success" | "simulated" | "failed"; payload: any; response?: any; reason?: string }>;
  saveMetaSettings: (pixelId: string, accessToken: string) => void;
  triggerMetaConversion: (lead: Lead, previousStatus?: LeadStatus) => Promise<void>;
  clearMetaLogs: () => void;
}

const CRMContext = createContext<CRMContextType | undefined>(undefined);

const cleanUndefined = (obj: any): any => {
  const newObj = { ...obj };
  Object.keys(newObj).forEach(key => {
    if (newObj[key] === undefined) {
      delete newObj[key];
    }
  });
  return newObj;
};

const octoberSeedLeadsRaw = [
  // 14 Okt 2026 (7 leads real WA vs 10 leads Meta Ads)
  {
    id: "lead-oct-14-1",
    nama: "Aditya Pratama",
    nomorWa: "081298711001",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Cluster Jasmine",
    status: "Warm Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 2,
    catatan: "WA masuk dari iklan Meta jam 09:15. Tanya simulasi cicilan KPR syariah.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-14T09:15:00.000Z",
    updatedAt: "2026-10-14T10:00:00.000Z",
    inputtedBySales: false
  },
  {
    id: "lead-oct-14-2",
    nama: "Ibu Ratna Sari",
    nomorWa: "081387654321",
    sumberLeads: "Meta Ads (Instagram)",
    namaProyek: "Cluster Jasmine",
    status: "Survey",
    kategoriLeads: "Database Baru",
    followUpStage: 3,
    catatan: "Tertarik rumah tipe 45/90. Janji survey lokasi akhir pekan ini.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-14T10:30:00.000Z",
    updatedAt: "2026-10-14T11:00:00.000Z",
    inputtedBySales: false
  },
  {
    id: "lead-oct-14-3",
    nama: "Bapak Hendra Gunawan",
    nomorWa: "082199887711",
    sumberLeads: "Meta Ads (Facebook)",
    namaProyek: "Cluster Jasmine",
    status: "Warm Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 2,
    catatan: "Minta kirimkan brosur lengkap dan denah lokasi.",
    assignedSalesId: "user-3",
    assignedSalesName: "Sheli Clarissa",
    createdAt: "2026-10-14T11:45:00.000Z",
    updatedAt: "2026-10-14T12:00:00.000Z",
    inputtedBySales: false
  },
  {
    id: "lead-oct-14-4",
    nama: "Ibu Maya Anggraini",
    nomorWa: "085611223344",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Cluster Jasmine",
    status: "Survey",
    kategoriLeads: "Database Baru",
    followUpStage: 3,
    catatan: "Sudah dihubungi sales, konfirmasi mau lihat show unit tipe mezzanine.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-14T13:20:00.000Z",
    updatedAt: "2026-10-14T14:00:00.000Z",
    inputtedBySales: false
  },
  {
    id: "lead-oct-14-5",
    nama: "Bapak Budi Santoso",
    nomorWa: "081234567890",
    sumberLeads: "Meta Ads (Facebook)",
    namaProyek: "Cluster Jasmine",
    status: "Hot Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 4,
    catatan: "Budget cocok, siap booking bila skema pembayaran bertahap disetujui.",
    assignedSalesId: "user-3",
    assignedSalesName: "Sheli Clarissa",
    createdAt: "2026-10-14T14:10:00.000Z",
    updatedAt: "2026-10-14T15:00:00.000Z",
    inputtedBySales: false
  },
  {
    id: "lead-oct-14-6",
    nama: "Hj. Siti Fatimah",
    nomorWa: "087788990011",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Cluster Jasmine",
    status: "Booking",
    kategoriLeads: "Database Baru",
    followUpStage: 5,
    catatan: "Transfer booking fee tanda jadi unit C-04 via transfer bank.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-14T15:40:00.000Z",
    updatedAt: "2026-10-14T16:00:00.000Z",
    inputtedBySales: false
  },
  {
    id: "lead-oct-14-7",
    nama: "Dimas Wahyu",
    nomorWa: "081390112233",
    sumberLeads: "Meta Ads (Instagram)",
    namaProyek: "Cluster Jasmine",
    status: "Closing",
    kategoriLeads: "Database Baru",
    followUpStage: 6,
    catatan: "Akad jual beli unit B-02, DP 20% lunas.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-14T16:15:00.000Z",
    updatedAt: "2026-10-14T17:00:00.000Z",
    inputtedBySales: false
  },
  // 13 Okt 2026 (6 leads)
  {
    id: "lead-oct-13-1",
    nama: "Rizky Ramadhan",
    nomorWa: "081299112201",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Cluster Jasmine",
    status: "Survey",
    kategoriLeads: "Database Baru",
    followUpStage: 3,
    catatan: "Datang survey didampingi istri.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-13T09:30:00.000Z",
    updatedAt: "2026-10-13T10:00:00.000Z"
  },
  {
    id: "lead-oct-13-2",
    nama: "Eka Putri",
    nomorWa: "081399112202",
    sumberLeads: "Meta Ads (Instagram)",
    namaProyek: "Cluster Jasmine",
    status: "Warm Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 2,
    catatan: "Tanya promo DP 0%.",
    assignedSalesId: "user-3",
    assignedSalesName: "Sheli Clarissa",
    createdAt: "2026-10-13T11:00:00.000Z",
    updatedAt: "2026-10-13T11:30:00.000Z"
  },
  {
    id: "lead-oct-13-3",
    nama: "Bambang Irawan",
    nomorWa: "082199112203",
    sumberLeads: "Meta Ads (Facebook)",
    namaProyek: "Cluster Jasmine",
    status: "Hot Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 4,
    catatan: "Bandingkan tipe 36 dan tipe 45.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-13T13:45:00.000Z",
    updatedAt: "2026-10-13T14:00:00.000Z"
  },
  {
    id: "lead-oct-13-4",
    nama: "Nadia Utami",
    nomorWa: "085699112204",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Cluster Jasmine",
    status: "Survey",
    kategoriLeads: "Database Baru",
    followUpStage: 3,
    catatan: "Survey lokasi sukses.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-13T14:30:00.000Z",
    updatedAt: "2026-10-13T15:00:00.000Z"
  },
  {
    id: "lead-oct-13-5",
    nama: "Fajar Nugraha",
    nomorWa: "087799112205",
    sumberLeads: "Meta Ads (Instagram)",
    namaProyek: "Cluster Jasmine",
    status: "Warm Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 2,
    catatan: "Minta kalkulasi KPR tenor 15 tahun.",
    assignedSalesId: "user-3",
    assignedSalesName: "Sheli Clarissa",
    createdAt: "2026-10-13T15:20:00.000Z",
    updatedAt: "2026-10-13T16:00:00.000Z"
  },
  {
    id: "lead-oct-13-6",
    nama: "Wawan Setiawan",
    nomorWa: "081399112206",
    sumberLeads: "Meta Ads (Facebook)",
    namaProyek: "Cluster Jasmine",
    status: "Booking",
    kategoriLeads: "Database Baru",
    followUpStage: 5,
    catatan: "Pilih kavling pojok A-01, bayar UTJ.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-13T16:40:00.000Z",
    updatedAt: "2026-10-13T17:00:00.000Z"
  },
  // 12 Okt 2026 (9 leads)
  {
    id: "lead-oct-12-1",
    nama: "Anisa Fitri",
    nomorWa: "081288112201",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Puri Harmoni 3",
    status: "Survey",
    kategoriLeads: "Database Baru",
    followUpStage: 3,
    catatan: "Survey lokasi Puri Harmoni.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-12T09:00:00.000Z",
    updatedAt: "2026-10-12T10:00:00.000Z"
  },
  {
    id: "lead-oct-12-2",
    nama: "Budi Harsono",
    nomorWa: "081388112202",
    sumberLeads: "Meta Ads (Instagram)",
    namaProyek: "Puri Harmoni 3",
    status: "Hot Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 4,
    catatan: "Cek legalitas SHM dan IMB.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-12T10:15:00.000Z",
    updatedAt: "2026-10-12T11:00:00.000Z"
  },
  {
    id: "lead-oct-12-3",
    nama: "Citra Kirana",
    nomorWa: "082188112203",
    sumberLeads: "Meta Ads (Facebook)",
    namaProyek: "Puri Harmoni 3",
    status: "Closing",
    kategoriLeads: "Database Baru",
    followUpStage: 6,
    catatan: "Closing cash bertahap unit D-12.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-12T11:30:00.000Z",
    updatedAt: "2026-10-12T12:00:00.000Z"
  },
  {
    id: "lead-oct-12-4",
    nama: "Deni Saputra",
    nomorWa: "085688112204",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Puri Harmoni 3",
    status: "Warm Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 2,
    catatan: "Tanya akses tol terdekat.",
    assignedSalesId: "user-3",
    assignedSalesName: "Sheli Clarissa",
    createdAt: "2026-10-12T13:00:00.000Z",
    updatedAt: "2026-10-12T13:30:00.000Z"
  },
  {
    id: "lead-oct-12-5",
    nama: "Erwin Syahputra",
    nomorWa: "087788112205",
    sumberLeads: "Meta Ads (Instagram)",
    namaProyek: "Puri Harmoni 3",
    status: "Survey",
    kategoriLeads: "Database Baru",
    followUpStage: 3,
    catatan: "Survey unit contoh.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-12T14:15:00.000Z",
    updatedAt: "2026-10-12T15:00:00.000Z"
  },
  {
    id: "lead-oct-12-6",
    nama: "Fitri Handayani",
    nomorWa: "081388112206",
    sumberLeads: "Meta Ads (Facebook)",
    namaProyek: "Puri Harmoni 3",
    status: "Warm Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 2,
    catatan: "Follow up respon baik.",
    assignedSalesId: "user-3",
    assignedSalesName: "Sheli Clarissa",
    createdAt: "2026-10-12T15:30:00.000Z",
    updatedAt: "2026-10-12T16:00:00.000Z"
  },
  {
    id: "lead-oct-12-7",
    nama: "Gilang Permana",
    nomorWa: "081288112207",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Puri Harmoni 3",
    status: "Hot Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 4,
    catatan: "Sudah siapkan berkas KPR.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-12T16:00:00.000Z",
    updatedAt: "2026-10-12T16:30:00.000Z"
  },
  {
    id: "lead-oct-12-8",
    nama: "Hesti Susilowati",
    nomorWa: "082188112208",
    sumberLeads: "Meta Ads (Instagram)",
    namaProyek: "Puri Harmoni 3",
    status: "Warm Leads",
    kategoriLeads: "Database Baru",
    followUpStage: 2,
    catatan: "Tanya diskon biaya akad.",
    assignedSalesId: "user-3",
    assignedSalesName: "Sheli Clarissa",
    createdAt: "2026-10-12T16:45:00.000Z",
    updatedAt: "2026-10-12T17:00:00.000Z"
  },
  {
    id: "lead-oct-12-9",
    nama: "Iqbal Maulana",
    nomorWa: "085688112209",
    sumberLeads: "Meta Ads (Facebook)",
    namaProyek: "Puri Harmoni 3",
    status: "Booking",
    kategoriLeads: "Database Baru",
    followUpStage: 5,
    catatan: "Booking unit E-05.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-12T17:15:00.000Z",
    updatedAt: "2026-10-12T17:45:00.000Z"
  },
  // Sample leads for 10 Okt, 8 Okt, 5 Okt, 2 Okt, 1 Okt
  {
    id: "lead-oct-10-1",
    nama: "Joko Widodo S.",
    nomorWa: "081277112201",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Cluster Jasmine",
    status: "Survey",
    kategoriLeads: "Database Baru",
    followUpStage: 3,
    catatan: "Survey lokasi Cluster Jasmine.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-10T10:00:00.000Z",
    updatedAt: "2026-10-10T11:00:00.000Z"
  },
  {
    id: "lead-oct-10-2",
    nama: "Kartika Sari",
    nomorWa: "081377112202",
    sumberLeads: "Meta Ads (Instagram)",
    namaProyek: "Cluster Jasmine",
    status: "Closing",
    kategoriLeads: "Database Baru",
    followUpStage: 6,
    catatan: "Closing unit A-09.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-10T14:00:00.000Z",
    updatedAt: "2026-10-10T15:00:00.000Z"
  },
  {
    id: "lead-oct-08-1",
    nama: "Lukman Hakim",
    nomorWa: "082166112201",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Puri Harmoni 3",
    status: "Survey",
    kategoriLeads: "Database Baru",
    followUpStage: 3,
    catatan: "Survey show unit.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-08T11:00:00.000Z",
    updatedAt: "2026-10-08T12:00:00.000Z"
  },
  {
    id: "lead-oct-05-1",
    nama: "Mega Utami",
    nomorWa: "085655112201",
    sumberLeads: "Meta Ads (Facebook)",
    namaProyek: "Cluster Jasmine",
    status: "Booking",
    kategoriLeads: "Database Baru",
    followUpStage: 5,
    catatan: "Booking fee unit F-01.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-05T13:00:00.000Z",
    updatedAt: "2026-10-05T14:00:00.000Z"
  },
  {
    id: "lead-oct-01-1",
    nama: "Nugroho Santika",
    nomorWa: "081244112201",
    sumberLeads: "Meta Ads (WhatsApp Lead)",
    namaProyek: "Puri Harmoni 3",
    status: "Closing",
    kategoriLeads: "Database Baru",
    followUpStage: 6,
    catatan: "Closing KPR BSI unit B-07.",
    assignedSalesId: "user-2",
    assignedSalesName: "Adit Nugroho",
    createdAt: "2026-10-01T15:00:00.000Z",
  }
];

const octoberSeedLeads: Lead[] = octoberSeedLeadsRaw.map((l) => ({
  pekerjaan: "Wiraswasta / Karyawan",
  domisili: "Jakarta & Sekitarnya",
  typeMinat: "Tipe 45 / Cluster",
  pembayaran: "KPR" as const,
  kategoriLeads: "Database Baru" as const,
  followUpStage: 2,
  catatan: "Prospek masuk via Meta Ads WhatsApp",
  assignedSalesId: "user-2",
  assignedSalesName: "Adit Nugroho",
  followUpHistory: [],
  ...l
})) as Lead[];

export const CRMProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [leads, setLeads] = useState<Lead[]>(() => {
    const saved = localStorage.getItem("best_crm_leads");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const hasOctober = parsed.some((l: Lead) => l.createdAt && l.createdAt.startsWith("2026-10"));
          if (!hasOctober) {
            return [...octoberSeedLeads, ...parsed];
          }
          return parsed;
        }
      } catch (e) {
        console.error("Error parsing saved leads:", e);
      }
    }
    return [...octoberSeedLeads, ...initialLeads];
  });

  const [activities, setActivities] = useState<DailyActivity[]>(() => {
    const saved = localStorage.getItem("best_crm_activities");
    return saved ? JSON.parse(saved) : initialActivities;
  });

  const [projects, setProjects] = useState<PropertyProject[]>(() => {
    const saved = localStorage.getItem("best_crm_projects");
    return saved ? JSON.parse(saved) : initialProjects;
  });

  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => {
    const saved = localStorage.getItem("best_crm_team_members");
    return saved ? JSON.parse(saved) : initialTeamMembers;
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_team_members", JSON.stringify(teamMembers));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [teamMembers]);

  const [userActivityLogs, setUserActivityLogs] = useState<UserActivityLog[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_user_activity_logs", JSON.stringify(userActivityLogs));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [userActivityLogs]);

  const [currentUser, setCurrentUser] = useState<TeamMember | null>(() => {
    const saved = localStorage.getItem("best_crm_current_user");
    return saved ? JSON.parse(saved) : null; // Default to null so users land on login page
  });

  const [currentFilterProject, setFilterProject] = useState("All");
  const [isQuotaExceeded, setIsQuotaExceeded] = useState<boolean>(false);

  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem("best_crm_dark_mode");
    return saved ? JSON.parse(saved) === "true" : false;
  });

  const [notifications, setNotifications] = useState<Array<{ id: string; text: string; time: string; read: boolean; type: string; leadId?: string }>>([
    {
      id: "n-1",
      text: "WhatsApp Meta Lead baru masuk dari Facebook Ads: 'Roni Wijaya'",
      time: "5 menit yang lalu",
      read: false,
      type: "lead",
      leadId: "lead-7",
    },
    {
      id: "n-2",
      text: "Reminder: Lead 'Dewi Lestari' perlu follow up Tahap 6 (Negosiasi) hari ini!",
      time: "2 jam yang lalu",
      read: false,
      type: "reminder",
      leadId: "lead-2",
    },
    {
      id: "n-3",
      text: "Closing Lead 'Fahri Hamzah' dari sales 'Adit Nugroho' terkonfirmasi lunas oleh Finance.",
      time: "1 hari yang lalu",
      read: true,
      type: "closing",
      leadId: "lead-6",
    },
  ]);

  // Ensure "Roni Wijaya" is present in leads to keep the system fully integrated and aligned
  useEffect(() => {
    const roniExists = leads.some((l) => l.id === "lead-7" || l.nama === "Roni Wijaya");
    if (!roniExists) {
      const roniLead: Lead = {
        id: "lead-7",
        nama: "Roni Wijaya",
        nomorWa: "6289988776655",
        pekerjaan: "Pengusaha Muda",
        domisili: "Sleman",
        namaProyek: "Arcadia Townhouse",
        typeMinat: "Tipe 45 (Amaris)",
        sumberLeads: "Meta Ads Facebook",
        pembayaran: "Cash Keras",
        status: "Cold Leads",
        kategoriLeads: "Database Baru",
        followUpStage: 1,
        catatan: "Masuk via form iklan Meta Ads Facebook. Tertarik dengan perumahan Arcadia Townhouse Cimahi. No WA aktif.",
        assignedSalesId: "user-2", // Adit Nugroho
        createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(), // 5 minutes ago
        updatedAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
        lastFollowUpDate: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
        followUpHistory: [
          {
            id: "f-7-1",
            date: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
            stage: 1,
            note: "Data leads masuk dari iklan Meta Facebook Ads. Dialokasikan otomatis ke Sales Adit Nugroho.",
            status: "Tersambung",
            type: "whatsapp",
            performedBy: "System",
          },
        ],
      };
      setLeads((prev) => [roniLead, ...prev]);
      setDoc(doc(db, "leads", "lead-7"), roniLead).catch((e) => console.error(e));
    }
  }, []);


  // Persists state updates to LocalStorage debounced to prevent UI lag
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_leads", JSON.stringify(leads));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [leads]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_activities", JSON.stringify(activities));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [activities]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_projects", JSON.stringify(projects));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [projects]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_current_user", JSON.stringify(currentUser));
      } catch {}
    }, 200);
    return () => clearTimeout(timer);
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem("best_crm_dark_mode", String(isDarkMode));
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [isDarkMode]);

  // Sync state data with Firebase Firestore in real-time on mount using onSnapshot listeners
  useEffect(() => {
    let isSubscribed = true;

    // References for active real-time unsubscribers
    let unsubLeads: (() => void) | undefined;
    let unsubActivities: (() => void) | undefined;
    let unsubProjects: (() => void) | undefined;
    let unsubTeam: (() => void) | undefined;
    let unsubLogs: (() => void) | undefined;
    let unsubAttendance: (() => void) | undefined;
    let unsubAdMetrics: (() => void) | undefined;
    let unsubContentProductions: (() => void) | undefined;
    let unsubKPRs: (() => void) | undefined;

    const initializeAndSubscribe = async () => {
      // Only check auto-seeding once per client to save initial Firestore read quota
      if (localStorage.getItem("best_crm_initialized") !== "true") {
        try {
          const initDocRef = doc(db, "system_config", "init_state");
          const initDocSnap = await getDoc(initDocRef);
          
          if (!initDocSnap.exists()) {
            console.log("Database baru terdeteksi. Memulai auto-seeding data awal...");
            
            // Seed Leads if empty
            const leadsSnap = await getDocs(collection(db, "leads"));
          if (leadsSnap.empty) {
            for (const item of initialLeads) {
              await setDoc(doc(db, "leads", item.id), item);
            }
          }
          
          // Seed Activities if empty
          const activitiesSnap = await getDocs(collection(db, "activities"));
          if (activitiesSnap.empty) {
            for (const item of initialActivities) {
              await setDoc(doc(db, "activities", item.id), item);
            }
          }

          // Seed Projects if empty
          const projectsSnap = await getDocs(collection(db, "projects"));
          if (projectsSnap.empty) {
            for (const item of initialProjects) {
              await setDoc(doc(db, "projects", item.id), item);
            }
          }

          // Seed Team Members if empty
          const teamSnap = await getDocs(collection(db, "team_members"));
          if (teamSnap.empty) {
            for (const item of initialTeamMembers) {
              await setDoc(doc(db, "team_members", item.id), item);
            }
          }

          // Seed System logs if empty
          const logsSnap = await getDocs(collection(db, "user_activity_logs"));
          if (logsSnap.empty) {
            const defaultLogs: UserActivityLog[] = [
              {
                id: "log-1",
                userId: "user-4",
                userName: "Bambang Sudiro",
                action: "Login",
                timestamp: "2026-06-21T08:00:22Z",
                details: "Melakukan login sistem via Desktop Web"
              },
              {
                id: "log-2",
                userId: "user-1",
                userName: "Dhelia Amanda",
                action: "Perubahan Status Lead",
                timestamp: "2026-06-21T09:12:00Z",
                details: "Mengubah status lead Roni Wijaya menjadi Warm Leads"
              },
              {
                id: "log-3",
                userId: "user-2",
                userName: "Adit Nugroho",
                action: "Tambah Aktivitas",
                timestamp: "2026-06-21T10:15:22Z",
                details: "Melaporkan kunjungan survei unit perumahan Arcadia Townhouse"
              }
            ];
            for (const log of defaultLogs) {
              await setDoc(doc(db, "user_activity_logs", log.id), log);
            }
          }

          // Seed Attendances if empty
          const attsSnap = await getDocs(collection(db, "attendances"));
          if (attsSnap.empty) {
            const defaultAtts: Attendance[] = [
              {
                id: "att-1",
                salesId: "user-2",
                salesName: "Adit Nugroho",
                tanggal: "2026-06-20",
                checkInTime: "08:14:20",
                checkInGPS: "-7.75111, 110.37220 (Showroom Sleman)",
                checkInSelfie: "https://images.unsplash.com/photo-1560250097-0b93528c311a?w=150&auto=format&fit=crop&q=80",
                checkOutTime: "17:15:00",
                checkOutGPS: "-7.75120, 110.37250 (Showroom Sleman)",
                status: "Hadir",
                leadsFollowUp: 35,
                surveyCount: 2,
                bookingCount: 1,
                catatanAktivitas: "Pendampingan survey Budi Santoso berjalan lancar, dilanjut follow up leads Facebook Ads harian."
              },
              {
                id: "att-2",
                salesId: "user-3",
                salesName: "Sheli Clarissa",
                tanggal: "2026-06-20",
                checkInTime: "08:25:12",
                checkInGPS: "-7.75215, 110.37612 (Kantor Arcadia)",
                checkInSelfie: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
                checkOutTime: "17:05:00",
                checkOutGPS: "-7.75215, 110.37612 (Kantor Arcadia)",
                status: "Hadir",
                leadsFollowUp: 45,
                surveyCount: 0,
                bookingCount: 0,
                catatanAktivitas: "Follow up database lama lewat WA blast, kirim promo subsidi DP 0%."
              },
              {
                id: "att-3",
                salesId: "user-2",
                salesName: "Adit Nugroho",
                tanggal: "2026-06-21",
                checkInTime: "08:48:33",
                checkInGPS: "-7.75151, 110.37190 (Showroom Sleman)",
                checkInSelfie: "https://images.unsplash.com/photo-1560250097-0b93528c311a?w=150&auto=format&fit=crop&q=80",
                checkOutTime: "17:30:00",
                checkOutGPS: "-7.75160, 110.37210 (Showroom Sleman)",
                status: "Terlambat",
                leadsFollowUp: 28,
                surveyCount: 1,
                bookingCount: 0,
                catatanAktivitas: "Survey lokasi dengan Dr. Dewi. Terlambat bbrp menit ke kantor karena macet parah di Ringroad utara."
              },
              {
                id: "att-4",
                salesId: "user-3",
                salesName: "Sheli Clarissa",
                tanggal: "2026-06-21",
                checkInTime: "08:12:10",
                checkInGPS: "-7.75215, 110.37612 (Kantor Arcadia)",
                checkInSelfie: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
                checkOutTime: "17:00:20",
                checkOutGPS: "-7.75215, 110.37612 (Kantor Arcadia)",
                status: "Hadir",
                leadsFollowUp: 50,
                surveyCount: 0,
                bookingCount: 0,
                catatanAktivitas: "Fokus input database prospek baru dari event mall pameran mingguan."
              },
              {
                id: "att-5",
                salesId: "user-3",
                salesName: "Sheli Clarissa",
                tanggal: "2026-06-22",
                checkInTime: "08:15:30",
                checkInGPS: "-7.75215, 110.37612 (Kantor Arcadia)",
                checkInSelfie: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
                status: "Hadir"
              }
            ];
            for (const item of defaultAtts) {
              await setDoc(doc(db, "attendances", item.id), item);
            }
          }

          // Mark as seeded
          await setDoc(initDocRef, { seeded: true, createdAt: new Date().toISOString() });
          localStorage.setItem("best_crm_initialized", "true");
          console.log("Database initialized successfully.");
        } else {
          localStorage.setItem("best_crm_initialized", "true");
        }
      } catch (err) {
        console.warn("Auto-seeding skipped or errored:", err);
      }
    }

      const cleanupListeners = () => {
        if (unsubLeads) { unsubLeads(); unsubLeads = undefined; }
        if (unsubActivities) { unsubActivities(); unsubActivities = undefined; }
        if (unsubProjects) { unsubProjects(); unsubProjects = undefined; }
        if (unsubTeam) { unsubTeam(); unsubTeam = undefined; }
        if (unsubLogs) { unsubLogs(); unsubLogs = undefined; }
        if (unsubAttendance) { unsubAttendance(); unsubAttendance = undefined; }
        if (unsubAdMetrics) { unsubAdMetrics(); unsubAdMetrics = undefined; }
        if (unsubContentProductions) { unsubContentProductions(); unsubContentProductions = undefined; }
        if (unsubKPRs) { unsubKPRs(); unsubKPRs = undefined; }
      };

      const handleSyncError = (tag: string, error: any) => {
        const errStr = String(error?.message || error || "");
        if (
          errStr.includes("Quota limit exceeded") || 
          errStr.includes("Quota exceeded") || 
          error?.code === "resource-exhausted" ||
          errStr.includes("CANCELLED") ||
          errStr.includes("idle stream") ||
          errStr.includes("daily read units")
        ) {
          setIsQuotaExceeded(true);
          console.warn(`[Offline Mode] Firestore notice for ${tag}. Detaching listeners to prevent UI lag.`);
          cleanupListeners();
        } else {
          console.warn(`[Sync Notice] Sinkronisasi ${tag} tertunda:`, error?.message || error);
        }
      };

      if (!isSubscribed) return;

      // Set up listeners for active data collections with duplicate protection & safe fallback
      unsubLeads = onSnapshot(collection(db, "leads"), (snapshot) => {
        const seen = new Set<string>();
        const loadedLeads: Lead[] = [];
        for (const d of snapshot.docs) {
          const l = d.data() as Lead;
          if (l && l.id && !seen.has(l.id)) {
            seen.add(l.id);
            loadedLeads.push(l);
          }
        }
        if (loadedLeads.length > 0) {
          setLeads(loadedLeads);
        } else {
          setLeads(prev => prev.length > 0 ? prev : [...octoberSeedLeads, ...initialLeads]);
        }
      }, (error) => handleSyncError("data leads", error));

      unsubActivities = onSnapshot(collection(db, "activities"), (snapshot) => {
        const loadedActivities = snapshot.docs.map(d => d.data() as DailyActivity);
        if (loadedActivities.length > 0) {
          setActivities(loadedActivities);
        } else {
          setActivities(prev => prev.length > 0 ? prev : initialActivities);
        }
      }, (error) => handleSyncError("data activities", error));

      unsubProjects = onSnapshot(collection(db, "projects"), (snapshot) => {
        const loadedProjects = snapshot.docs.map(d => d.data() as PropertyProject);
        if (loadedProjects.length > 0) {
          setProjects(loadedProjects);
        } else {
          setProjects(prev => prev.length > 0 ? prev : initialProjects);
        }
      }, (error) => handleSyncError("data projects", error));

      unsubTeam = onSnapshot(collection(db, "team_members"), (snapshot) => {
        const loadedTeam = snapshot.docs.map(d => d.data() as TeamMember);
        if (loadedTeam.length > 0) {
          setTeamMembers(loadedTeam);
        } else {
          setTeamMembers(prev => prev.length > 0 ? prev : initialTeamMembers);
        }
      }, (error) => handleSyncError("data team_members", error));

      unsubLogs = onSnapshot(collection(db, "user_activity_logs"), (snapshot) => {
        const loadedLogs = snapshot.docs.map(d => d.data() as UserActivityLog);
        loadedLogs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setUserActivityLogs(loadedLogs);
      }, (error) => handleSyncError("data user_activity_logs", error));

      unsubAttendance = onSnapshot(collection(db, "attendances"), (snapshot) => {
        const loadedAtts = snapshot.docs.map(d => d.data() as Attendance);
        setAttendances(loadedAtts);
      }, (error) => handleSyncError("data attendances", error));

      unsubAdMetrics = onSnapshot(collection(db, "ad_metrics"), (snapshot) => {
        const loaded = snapshot.docs.map(d => d.data() as AdMetric);
        loaded.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setAdMetrics(loaded);
      }, (error) => handleSyncError("data ad_metrics", error));

      unsubContentProductions = onSnapshot(collection(db, "content_productions"), (snapshot) => {
        const loaded = snapshot.docs.map(d => d.data() as ContentProduction);
        loaded.sort((a, b) => new Date(b.targetDate).getTime() - new Date(a.targetDate).getTime());
        setContentProductions(loaded);
      }, (error) => handleSyncError("data content_productions", error));

      unsubKPRs = onSnapshot(collection(db, "kpr_monitorings"), (snapshot) => {
        const loaded = snapshot.docs.map(d => d.data() as KPRMonitoring);
        loaded.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
        setKprs(loaded);
      }, (error) => handleSyncError("data kpr_monitorings", error));

      // One-time load for static settings to eliminate 5 unnecessary live gRPC streaming connections
      try {
        const [targetsSnap, weightsSnap, attConfigSnap, adKpiSnap, contentKpiSnap] = await Promise.all([
          getDoc(doc(db, "settings", "daily_targets")),
          getDoc(doc(db, "settings", "kpi_weights")),
          getDoc(doc(db, "settings", "attendance_config")),
          getDoc(doc(db, "settings", "ad_kpi_targets")),
          getDoc(doc(db, "settings", "content_kpi_targets"))
        ]);
        if (targetsSnap.exists()) setDailyTargets(targetsSnap.data());
        if (weightsSnap.exists()) setKpiWeights(weightsSnap.data());
        if (attConfigSnap.exists()) setAttendanceSettings(attConfigSnap.data() as { lateThreshold: string });
        if (adKpiSnap.exists()) setAdKpiTargets(adKpiSnap.data() as AdKpiTargets);
        if (contentKpiSnap.exists()) setContentKpiTargets(contentKpiSnap.data() as ContentKpiTargets);
      } catch (settingsErr) {
        // Settings fall back to defaults and localStorage without issue
      }
    };

    initializeAndSubscribe();

    return () => {
      isSubscribed = false;
      if (unsubLeads) unsubLeads();
      if (unsubActivities) unsubActivities();
      if (unsubProjects) unsubProjects();
      if (unsubTeam) unsubTeam();
      if (unsubLogs) unsubLogs();
      if (unsubAttendance) unsubAttendance();
      if (unsubAdMetrics) unsubAdMetrics();
      if (unsubContentProductions) unsubContentProductions();
      if (unsubKPRs) unsubKPRs();
    };
  }, []);

  // Synchronize CRM session with standard Firebase Authentication state changer
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser && fbUser.email) {
        const found = teamMembers.find(m => m.email.toLowerCase() === fbUser.email!.toLowerCase());
        if (found && (!currentUser || currentUser.email.toLowerCase() !== found.email.toLowerCase())) {
          setCurrentUser(found);
          localStorage.setItem("best_crm_current_user", JSON.stringify(found));
        }
      }
    });
    return unsubAuth;
  }, [teamMembers, currentUser]);

  const addActivityLog = (userId: string, userName: string, action: string, details: string) => {
    const newLog: UserActivityLog = {
      id: "log-" + Date.now(),
      userId,
      userName,
      action,
      timestamp: new Date().toISOString(),
      details,
    };
    setUserActivityLogs((prev) => [newLog, ...prev]);
    setDoc(doc(db, "user_activity_logs", newLog.id), newLog).catch(e => console.error("Gagal simpan log:", e));
  };

  // Handle simulations
  const login = async (email: string, password?: string): Promise<{ success: boolean; error?: string }> => {
    const member = teamMembers.find((m) => m.email.toLowerCase() === email.toLowerCase());
    if (!member) {
      return { success: false, error: "Email akun tidak terdaftar di sistem BEST CRM!" };
    }
    if (member.isDeleted) {
      return { success: false, error: "Akun tersebut telah dihapus atau dinonaktifkan." };
    }
    if (member.status === "inactive") {
      return { success: false, error: "Akun Anda dinonaktifkan oleh Admin. Silakan hubungi tim administrasi." };
    }

    const securePassword = password || member.password || "BestPro123!";
    try {
      // 1. Attempt standard sign in using Firebase Authentication
      await signInWithEmailAndPassword(auth, email, securePassword);
    } catch (err: any) {
      // If Email/Password is disabled in Firebase Console, we bypass and use local/database verification
      if (err.code === "auth/operation-not-allowed") {
        console.warn("Firebase Auth Email/Password provider not enabled. Falling back to local/database verification.");
        if (password !== undefined && member.password !== password) {
          return { success: false, error: "Kata sandi yang Anda masukkan salah. Hubungi administrator jika Anda lupa." };
        }
      } else if (err.code === "auth/user-not-found" || err.code === "auth/invalid-credential" || err.code === "auth/invalid-email") {
        // 2. If the user doesn't exist yet on standard Auth, or standard credentials differ,
        // fallback to database check and auto-provision the user inside Firebase Auth on their first login
        if (password !== undefined && member.password !== password) {
          return { success: false, error: "Kata sandi yang Anda masukkan salah. Hubungi administrator jika Anda lupa." };
        }
        try {
          // Auto-enroll them securely into Firebase Authentication
          await createUserWithEmailAndPassword(auth, email, securePassword);
        } catch (signUpErr: any) {
          console.warn("Gagal auto-provisioning user di Firebase Auth (menggunakan database fallback):", signUpErr);
          // Allow login even if sign-up is not allowed due to provider configuration
        }
      } else {
        console.error("Firebase auth error:", err);
        // Fallback for other auth errors to ensure the user can always access the app
        if (password !== undefined && member.password !== password) {
          return { success: false, error: "Kata sandi yang Anda masukkan salah. Hubungi administrator jika Anda lupa." };
        }
      }
    }

    const now = new Date().toISOString();
    const updatedMember = { ...member, lastLogin: now };

    setTeamMembers((prev) => prev.map((m) => (m.id === member.id ? updatedMember : m)));
    setDoc(doc(db, "team_members", member.id), updatedMember).catch(e => console.error(e));
    setCurrentUser(updatedMember);

    addActivityLog(member.id, member.name, "Login", "Melakukan login sistem via Firebase Authentication");
    return { success: true };
  };

  const logout = async () => {
    if (currentUser) {
      addActivityLog(currentUser.id, currentUser.name, "Logout", "Keluar dari sistem secara manual");
    }
    await signOut(auth).catch(e => console.error("Firebase auth sign out error:", e));
    setCurrentUser(null);
  };

  const switchUserRole = (role: UserRole) => {
    const member = teamMembers.find((m) => m.role === role);
    if (member) {
      const now = new Date().toISOString();
      const updatedMember = { ...member, lastLogin: now };
      
      setTeamMembers((prev) => prev.map((m) => (m.id === member.id ? updatedMember : m)));
      setDoc(doc(db, "team_members", member.id), updatedMember).catch(e => console.error(e));
      setCurrentUser(updatedMember);
      
      addActivityLog(member.id, member.name, "Role Switch", `Beralih peran hak akses menjadi: ${role}`);

      // Trigger a notification when role is switched
      const newNotif = {
        id: "n-" + Date.now(),
        text: `Beralih ke hak akses role: ${role} (${member.name})`,
        time: "Baru saja",
        read: false,
        type: "system",
      };
      setNotifications((prev) => [newNotif, ...prev]);
    }
  };

  const addLead = (newLeadData: Omit<Lead, "id" | "createdAt" | "updatedAt" | "followUpHistory"> & { createdAt?: string }) => {
    const { createdAt, ...restData } = newLeadData;
    const finalCreatedAt = createdAt || new Date().toISOString();
    
    const validStatuses: LeadStatus[] = ["Cold Leads", "Warm Leads", "Hot Leads", "Survey", "Negosiasi", "Booking", "Closing", "Not Qualified (NQ)"];
    const sanitizedStatus = validStatuses.includes(restData.status) ? restData.status : "Cold Leads";

    const newLead: Lead = {
      ...restData,
      status: sanitizedStatus,
      id: "lead-" + Date.now(),
      inputtedBySalesId: currentUser?.id || "system",
      inputtedBySalesName: currentUser?.name || "System",
      createdAt: finalCreatedAt,
      updatedAt: finalCreatedAt,
      followUpHistory: [
        {
          id: "hist-" + Date.now(),
          date: finalCreatedAt,
          stage: newLeadData.followUpStage || 1,
          note: "Lead ditambahkan ke dalam sistem CRM dan ditugaskan kepada Sales.",
          status: "Database Baru",
          type: "system",
          performedBy: currentUser?.name || "System",
        },
      ],
    };

    setLeads((prev) => [newLead, ...prev]);
    setDoc(doc(db, "leads", newLead.id), newLead).catch(e => console.error(e));

    // Dispatch real-time notification
    setNotifications((prev) => [
      {
        id: "notif-" + Date.now(),
        text: `Lead baru berhasil dibuat: ${newLead.nama} (${newLead.namaProyek})`,
        time: "Baru saja",
        read: false,
        type: "lead",
        leadId: newLead.id,
      },
      ...prev,
    ]);

    // Update Project stock statistics if the project is being managed in CRM
    setProjects((prevProjects) =>
      prevProjects.map((p) => {
        if (p.name === newLead.namaProyek) {
          let updatedP = { ...p };
          if (newLead.status === "Booking") {
            updatedP = { ...p, unitBooking: p.unitBooking + 1, unitAvailable: Math.max(0, p.unitAvailable - 1) };
          } else if (newLead.status === "Closing") {
            updatedP = { ...p, unitSold: p.unitSold + 1, unitAvailable: Math.max(0, p.unitAvailable - 1) };
          }
          setDoc(doc(db, "projects", p.id), updatedP).catch(e => console.error(e));
          return updatedP;
        }
        return p;
      })
    );
  };

  const updateLead = (updatedLead: Lead) => {
    const oldLead = leads.find((l) => l.id === updatedLead.id);
    let statusChanged = false;
    let oldStatus: LeadStatus | undefined;
    if (oldLead && oldLead.status !== updatedLead.status) {
      handleProjectCountTransition(updatedLead.namaProyek, oldLead.status, updatedLead.status);
      statusChanged = true;
      oldStatus = oldLead.status;
    }
    const finalLead = { ...updatedLead, updatedAt: new Date().toISOString() };
    setLeads((prev) =>
      prev.map((l) => (l.id === updatedLead.id ? finalLead : l))
    );
    setDoc(doc(db, "leads", updatedLead.id), finalLead).catch(e => console.error(e));

    if (oldLead) {
      const pendingNotifs = [];

      // 1. Notify status changes
      if (statusChanged) {
        pendingNotifs.push({
          id: "notif-status-" + Date.now() + "-" + Math.random(),
          text: `Status lead '${updatedLead.nama}' diubah dari '${oldLead.status}' menjadi '${updatedLead.status}'`,
          time: "Baru saja",
          read: false,
          type: updatedLead.status === "Closing" ? "closing" : "lead",
          leadId: updatedLead.id,
        });
      }

      // 2. Notify assigned sales agent changes
      const salesChanged = oldLead.assignedSalesId !== updatedLead.assignedSalesId;
      if (salesChanged) {
        const newSales = teamMembers.find((m) => m.id === updatedLead.assignedSalesId);
        const newSalesName = newSales ? newSales.name : "Unassigned";
        pendingNotifs.push({
          id: "notif-sales-" + Date.now() + "-" + Math.random(),
          text: `Lead '${updatedLead.nama}' dipindahkan tugasnya ke sales '${newSalesName}'`,
          time: "Baru saja",
          read: false,
          type: "system",
          leadId: updatedLead.id,
        });
      }

      // 3. Notify follow-up stage changes
      const stageChanged = oldLead.followUpStage !== updatedLead.followUpStage;
      if (stageChanged) {
        pendingNotifs.push({
          id: "notif-stage-" + Date.now() + "-" + Math.random(),
          text: `Tahap follow up lead '${updatedLead.nama}' diperbarui ke Tahap ${updatedLead.followUpStage}`,
          time: "Baru saja",
          read: false,
          type: "lead",
          leadId: updatedLead.id,
        });
      }

      if (pendingNotifs.length > 0) {
        setNotifications((prev) => [...pendingNotifs, ...prev]);
      }
    }

    if (statusChanged && oldStatus) {
      triggerMetaConversion(finalLead, oldStatus);
    }
  };

  const deleteLead = (id: string) => {
    const leadToDelete = leads.find((l) => l.id === id);
    setLeads((prev) => prev.filter((l) => l.id !== id));
    deleteDoc(doc(db, "leads", id)).catch(e => console.error(e));

    if (leadToDelete) {
      setNotifications((prev) => [
        {
          id: "notif-" + Date.now(),
          text: `Lead '${leadToDelete.nama}' telah dihapus dari sistem.`,
          time: "Baru saja",
          read: false,
          type: "system",
        },
        ...prev,
      ]);
    }
  };

  const bulkAddLeads = (newLeadsList: Lead[]) => {
    setLeads((prev) => [...newLeadsList, ...prev]);
    for (const l of newLeadsList) {
      setDoc(doc(db, "leads", l.id), l).catch(e => console.error(e));
    }
  };

  const bulkUpdateLeads = (updatedLeadsList: Lead[]) => {
    setLeads((prev) =>
      prev.map((l) => {
        const matching = updatedLeadsList.find((update) => update.id === l.id);
        if (matching) {
          const finalLead = { ...matching, updatedAt: new Date().toISOString() };
          setDoc(doc(db, "leads", l.id), finalLead).catch(e => console.error(e));
          return finalLead;
        }
        return l;
      })
    );
  };

  const bulkAssignLeads = (leadIds: string[], salesId: string) => {
    setLeads((prev) =>
      prev.map((l) => {
        if (leadIds.includes(l.id)) {
          const finalLead = { ...l, assignedSalesId: salesId, updatedAt: new Date().toISOString() };
          setDoc(doc(db, "leads", l.id), finalLead).catch(e => console.error(e));
          return finalLead;
        }
        return l;
      })
    );
    const salesMember = teamMembers.find(t => t.id === salesId);
    const nameStr = salesMember ? salesMember.name : "Sales";
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Bulk Assign",
      `Mengalokasikan ${leadIds.length} leads secara massal kepada Sales ${nameStr}`
    );
  };

  const bulkUpdateLeadsStatus = (leadIds: string[], status: LeadStatus) => {
    setLeads((prev) =>
      prev.map((l) => {
        if (leadIds.includes(l.id)) {
          let statusChanged = false;
          let oldStatus: LeadStatus | undefined;
          if (l.status !== status) {
            handleProjectCountTransition(l.namaProyek, l.status, status);
            statusChanged = true;
            oldStatus = l.status;
          }
          const finalLead = { ...l, status, updatedAt: new Date().toISOString() };
          setDoc(doc(db, "leads", l.id), finalLead).catch(e => console.error(e));
          if (statusChanged && oldStatus) {
            triggerMetaConversion(finalLead, oldStatus);
          }
          return finalLead;
        }
        return l;
      })
    );
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Bulk Status Update",
      `Mengubah status untuk ${leadIds.length} leads secara massal menjadi ${status}`
    );
  };

  const bulkUpdateLeadsCategory = (leadIds: string[], category: "Database Baru" | "Database Lama" | "Walk-In" | "Event") => {
    setLeads((prev) =>
      prev.map((l) => {
        if (leadIds.includes(l.id)) {
          const finalLead = { ...l, kategoriLeads: category, updatedAt: new Date().toISOString() };
          setDoc(doc(db, "leads", l.id), finalLead).catch(e => console.error(e));
          return finalLead;
        }
        return l;
      })
    );
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Bulk Category Update",
      `Mengubah kategori untuk ${leadIds.length} leads secara massal menjadi ${category}`
    );
  };

  const bulkDeleteLeads = (leadIds: string[]) => {
    setLeads((prev) => prev.filter((l) => !leadIds.includes(l.id)));
    for (const id of leadIds) {
      deleteDoc(doc(db, "leads", id)).catch(e => console.error(e));
    }
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Bulk Delete Leads",
      `Menghapus ${leadIds.length} leads secara massal dari dalam database`
    );
  };

  const addProject = (proj: PropertyProject) => {
    setProjects((prev) => [...prev, proj]);
    setDoc(doc(db, "projects", proj.id), proj).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Tambah Project",
      `Menambah project properti baru: ${proj.name}`
    );
    setNotifications((prev) => [
      {
        id: "notif-" + Date.now(),
        text: `Project properti baru berhasil ditambahkan: ${proj.name}`,
        time: "Baru saja",
        read: false,
        type: "system",
      },
      ...prev,
    ]);
  };

  const deleteProject = (id: string) => {
    const projectToDelete = projects.find((p) => p.id === id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    deleteDoc(doc(db, "projects", id)).catch(e => console.error(e));
    if (projectToDelete) {
      addActivityLog(
        currentUser?.id || "system",
        currentUser?.name || "System",
        "Hapus Project",
        `Menghapus project properti: ${projectToDelete.name}`
      );
      setNotifications((prev) => [
        {
          id: "notif-" + Date.now(),
          text: `Project '${projectToDelete.name}' telah dihapus dari sistem.`,
          time: "Baru saja",
          read: false,
          type: "system",
        },
        ...prev,
      ]);
    }
  };

  const updateProject = (proj: PropertyProject) => {
    const existing = projects.find((p) => p.id === proj.id);
    const oldName = existing?.name;

    setProjects((prev) => prev.map((p) => (p.id === proj.id ? proj : p)));
    setDoc(doc(db, "projects", proj.id), proj).catch((e) => console.error(e));

    // Cascade update leads if project name was changed
    if (oldName && oldName !== proj.name) {
      setLeads((prev) =>
        prev.map((l) => (l.namaProyek === oldName ? { ...l, namaProyek: proj.name } : l))
      );
    }

    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update Project",
      `Memperbarui profil proyek dan alokasi stok: ${proj.name}`
    );

    setNotifications((prev) => [
      {
        id: "notif-" + Date.now(),
        text: `Data & alokasi stok project '${proj.name}' berhasil diperbarui.`,
        time: "Baru saja",
        read: false,
        type: "system",
      },
      ...prev,
    ]);
  };

  const addActivity = (actData: Omit<DailyActivity, "id">) => {
    const dateStr = actData.tanggal;
    const existingIndex = activities.findIndex(
      (a) => a.salesId === actData.salesId && a.tanggal === dateStr
    );

    if (existingIndex > -1) {
      const updatedAct = { ...activities[existingIndex], ...actData };
      setActivities((prev) =>
        prev.map((a, idx) =>
          idx === existingIndex
            ? updatedAct
            : a
        )
      );
      setDoc(doc(db, "activities", updatedAct.id), updatedAct).catch(e => console.error(e));
    } else {
      const newAct: DailyActivity = {
        ...actData,
        id: "act-" + Date.now(),
      };
      setActivities((prev) => [newAct, ...prev]);
      setDoc(doc(db, "activities", newAct.id), newAct).catch(e => console.error(e));
    }

    setNotifications((prev) => [
      {
        id: "notif-" + Date.now(),
        text: `Laporan aktivitas harian berhasil disimpan untuk tanggal ${dateStr}.`,
        time: "Baru saja",
        read: false,
        type: "system",
      },
      ...prev,
    ]);
  };

  const addFollowUp = (
    leadId: string,
    historyData: Omit<FollowUpHistory, "id" | "date" | "performedBy">,
    nextStatus?: LeadStatus,
    nextStageChange?: number
  ) => {
    let updatedLeadObj: Lead | null = null;
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id === leadId) {
          const newHistory: FollowUpHistory = {
            ...historyData,
            id: "hist-" + Date.now(),
            date: new Date().toISOString(),
            performedBy: currentUser?.name || "Helper",
          };

          const updatedHistoryList = [...l.followUpHistory, newHistory];
          const finalStatus = nextStatus || l.status;
          const finalStage = nextStageChange || l.followUpStage;

          if (finalStatus !== l.status) {
            handleProjectCountTransition(l.namaProyek, l.status, finalStatus);
          }

          const res = {
            ...l,
            status: finalStatus,
            followUpStage: finalStage,
            lastFollowUpDate: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            followUpHistory: updatedHistoryList,
            nextFollowUpDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          };
          updatedLeadObj = res;
          return res;
        }
        return l;
      })
    );

    const leadObj = leads.find((l) => l.id === leadId);

    if (updatedLeadObj) {
      setDoc(doc(db, "leads", leadId), updatedLeadObj).catch(e => console.error(e));
      const oldStatus = leadObj?.status;
      if (oldStatus && oldStatus !== (updatedLeadObj as Lead).status) {
        triggerMetaConversion(updatedLeadObj, oldStatus);
      }
    }

    if (leadObj) {
      addActivityLog(
        currentUser?.id || "unknown",
        currentUser?.name || "System",
        "Follow Up Prospek",
        `Melakukan follow up pada prospek '${leadObj.nama}' (${leadObj.namaProyek}). Status: ${leadObj.status} → ${nextStatus || leadObj.status}. Catatan: "${historyData.note}"`
      );

      setNotifications((prev) => [
        {
          id: "notif-" + Date.now(),
          text: `Aktivitas follow-up berhasil dicatat untuk '${leadObj.nama}' (Tahap ${historyData.stage}).`,
          time: "Baru saja",
          read: false,
          type: "reminder",
          leadId: leadObj.id,
        },
        ...prev,
      ]);
    }
  };

  const handleProjectCountTransition = (projectName: string, oldStatus: LeadStatus, newStatus: LeadStatus) => {
    setProjects((prevProjects) =>
      prevProjects.map((p) => {
        if (p.name !== projectName) return p;
        let diffAvailable = 0;
        let diffBooking = 0;
        let diffSold = 0;

        if (oldStatus === "Booking") {
          diffBooking -= 1;
          diffAvailable += 1;
        } else if (oldStatus === "Closing") {
          diffSold -= 1;
          diffAvailable += 1;
        }

        if (newStatus === "Booking") {
          diffBooking += 1;
          diffAvailable -= 1;
        } else if (newStatus === "Closing") {
          diffSold += 1;
          diffAvailable -= 1;
        }

        const updatedProj = {
          ...p,
          unitAvailable: Math.max(0, p.unitAvailable + diffAvailable),
          unitBooking: Math.max(0, p.unitBooking + diffBooking),
          unitSold: Math.max(0, p.unitSold + diffSold),
        };
        setDoc(doc(db, "projects", p.id), updatedProj).catch(e => console.error(e));
        return updatedProj;
      })
    );
  };

  const addTeamMember = (memberData: Omit<TeamMember, "id">) => {
    const newMember: TeamMember = {
      ...memberData,
      id: "member-" + Date.now(),
      status: memberData.status || "active",
      createdAt: memberData.createdAt || new Date().toISOString(),
      lastLogin: memberData.lastLogin || "-",
      permissions: memberData.permissions || [],
    };
    setTeamMembers((prev) => [...prev, newMember]);
    setDoc(doc(db, "team_members", newMember.id), newMember).catch(e => console.error(e));

    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Registrasi User baru",
      `Mendaftarkan user baru: ${newMember.name} (Role: ${newMember.role})`
    );

    setNotifications((prev) => [
      {
        id: "notif-" + Date.now(),
        text: `Anggota tim baru berhasil didaftarkan: ${newMember.name} (${newMember.role})`,
        time: "Baru saja",
        read: false,
        type: "system",
      },
      ...prev,
    ]);
  };

  const updateTeamMember = (updatedMember: TeamMember) => {
    setTeamMembers((prev) =>
      prev.map((m) => (m.id === updatedMember.id ? updatedMember : m))
    );
    setDoc(doc(db, "team_members", updatedMember.id), updatedMember).catch(e => console.error(e));
    if (currentUser && currentUser.id === updatedMember.id) {
      setCurrentUser(updatedMember);
    }
    
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Perubahan Data User",
      `Mengubah data profil user: ${updatedMember.name} (Role: ${updatedMember.role}, Status: ${updatedMember.status || "active"})`
    );
  };

  const deleteTeamMember = (id: string, soft: boolean = true) => {
    setTeamMembers((prev) =>
      prev.map((m) => {
        if (m.id === id) {
          const updated = { ...m, isDeleted: true, status: "inactive" as const };
          setDoc(doc(db, "team_members", id), updated).catch(e => console.error(e));
          return updated;
        }
        return m;
      })
    );
    
    const targetMember = teamMembers.find((m) => m.id === id);
    const targetName = targetMember ? targetMember.name : "Unknown User";

    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Hapus User",
      `Menghapus user (Soft Delete): ${targetName}`
    );
  };

  const [dailyTargets, setDailyTargets] = useState(() => {
    const saved = localStorage.getItem("best_crm_daily_targets");
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        lokasiCanvas: 2,
        leadsCanvas: 5,
        ...parsed,
      };
    }
    return {
      waBlast: 100,
      hunterIg: 15,
      hunterTiktok: 10,
      fuDatabaseLama: 20,
      kontenHarian: 1,
      postingSosmed: 2,
      listingAktif: 10,
      affiliateAgen: 3,
      referral: 1,
      liveTiktok: 1,
      lokasiCanvas: 2,
      leadsCanvas: 5,
    };
  });

  const [kpiWeights, setKpiWeights] = useState(() => {
    const saved = localStorage.getItem("best_crm_kpi_weights");
    return saved ? JSON.parse(saved) : {
      waBlast: 0.1,
      postingSosmed: 5,
      liveTiktok: 15,
      calls: 2,
      fuDatabaseLama: 1,
    };
  });

  const updateDailyTargets = (newTargets: {
    waBlast: number;
    hunterIg: number;
    hunterTiktok: number;
    fuDatabaseLama: number;
    kontenHarian: number;
    postingSosmed: number;
    listingAktif: number;
    affiliateAgen: number;
    referral: number;
    liveTiktok: number;
    lokasiCanvas: number;
    leadsCanvas: number;
  }) => {
    setDailyTargets(newTargets);
    localStorage.setItem("best_crm_daily_targets", JSON.stringify(newTargets));
    setDoc(doc(db, "settings", "daily_targets"), newTargets).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update KPI Target",
      "Mengubah konfigurasi target harian KPI Aktivitas Sales"
    );
  };

  const updateKpiWeights = (newWeights: {
    waBlast: number;
    postingSosmed: number;
    liveTiktok: number;
    calls: number;
    fuDatabaseLama: number;
  }) => {
    setKpiWeights(newWeights);
    localStorage.setItem("best_crm_kpi_weights", JSON.stringify(newWeights));
    setDoc(doc(db, "settings", "kpi_weights"), newWeights).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update Bobot KPI",
      "Mengubah bobot nilai performa aktivitas sales"
    );
  };

  const [attendanceSettings, setAttendanceSettings] = useState(() => {
    const saved = localStorage.getItem("best_crm_attendance_settings");
    return saved ? JSON.parse(saved) : { lateThreshold: "08:30" };
  });

  const updateAttendanceSettings = (newSettings: { lateThreshold: string }) => {
    setAttendanceSettings(newSettings);
    localStorage.setItem("best_crm_attendance_settings", JSON.stringify(newSettings));
    setDoc(doc(db, "settings", "attendance_config"), newSettings).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update Batas Absensi",
      `Mengubah jam batas terlambat masuk kerja menjadi ${newSettings.lateThreshold}`
    );
  };

  const [metaPixelId, setMetaPixelId] = useState<string>(() => {
    return localStorage.getItem("best_crm_meta_pixel_id") || "pixel_9081237731";
  });

  const [metaAccessToken, setMetaAccessToken] = useState<string>(() => {
    return localStorage.getItem("best_crm_meta_access_token") || "EAABw0b8df981237731dummytoken_CAPI";
  });

  const [metaConversionLogs, setMetaConversionLogs] = useState<Array<any>>(() => {
    const saved = localStorage.getItem("best_crm_meta_conversion_logs");
    return saved ? JSON.parse(saved) : [];
  });

  const saveMetaSettings = (pixelId: string, accessToken: string) => {
    setMetaPixelId(pixelId);
    setMetaAccessToken(accessToken);
    localStorage.setItem("best_crm_meta_pixel_id", pixelId);
    localStorage.setItem("best_crm_meta_access_token", accessToken);
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update Meta CAPI Config",
      `Mengubah konfigurasi Meta Ads Conversion API dengan Pixel ID: ${pixelId}`
    );
  };

  const clearMetaLogs = () => {
    setMetaConversionLogs([]);
    localStorage.removeItem("best_crm_meta_conversion_logs");
  };

  const triggerMetaConversion = async (lead: Lead, previousStatus?: LeadStatus) => {
    const status = lead.status;
    let eventName = "Lead";
    if (status === "Cold Leads" || status === "Warm Leads" || status === "Hot Leads") {
      eventName = "Lead";
    } else if (status === "Survey") {
      eventName = "Schedule";
    } else if (status === "Booking") {
      eventName = "InitiateCheckout";
    } else if (status === "Closing") {
      eventName = "Purchase";
    } else {
      eventName = "Lead";
    }

    try {
      const response = await fetch("/api/meta/conversion", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          pixelId: metaPixelId,
          accessToken: metaAccessToken,
          eventName,
          lead,
          previousStatus
        }),
      });

      const responseText = await response.text();
      let data: any = {};
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch (parseErr) {
        data = { message: `Gagal membaca respon JSON dari server (${response.status}): ${responseText || 'Kosong'}` };
      }

      const isSuccess = response.ok && data.success !== false;
      const extractedReason = data.reason || 
        data.response?.error?.message || 
        data.error || 
        data.message || 
        (isSuccess ? null : `Status HTTP Error: ${response.status}`);
      
      const newLog = {
        id: "capilog-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
        timestamp: new Date().toISOString(),
        eventName,
        leadName: lead.nama,
        status: data.mode === "simulation" ? "simulated" : (isSuccess ? "success" : "failed"),
        payload: data.payload || { status_transisi: `${previousStatus || "Prospek"} -> ${status}`, lead: lead.nama },
        response: data.response || null,
        reason: extractedReason
      };

      setMetaConversionLogs(prev => {
        const updated = [newLog, ...prev].slice(0, 50);
        localStorage.setItem("best_crm_meta_conversion_logs", JSON.stringify(updated));
        return updated;
      });

      setNotifications(prev => [
        {
          id: "notif-capi-" + Date.now(),
          text: `Meta CAPI Event '${eventName}' terkirim (${newLog.status}) untuk Lead '${lead.nama}'`,
          time: "Baru saja",
          read: false,
          type: "system",
          leadId: lead.id
        },
        ...prev
      ]);

    } catch (err: any) {
      const failedLog = {
        id: "capilog-" + Date.now(),
        timestamp: new Date().toISOString(),
        eventName,
        leadName: lead.nama,
        status: "failed",
        payload: { status_transisi: `${previousStatus || "Prospek"} -> ${status}`, lead: lead.nama },
        reason: `Jaringan/Client Error: ${err.message}`
      };

      setMetaConversionLogs(prev => {
        const updated = [failedLog, ...prev].slice(0, 50);
        localStorage.setItem("best_crm_meta_conversion_logs", JSON.stringify(updated));
        return updated;
      });
    }
  };

  const [adMetrics, setAdMetrics] = useState<AdMetric[]>(() => {
    const saved = localStorage.getItem("best_crm_ad_metrics");
    const defaultOctMetricsRaw = [
      {
        id: "ad-oct-14",
        date: "2026-10-14",
        platform: "Meta Ads",
        spend: 450000,
        impressions: 16500,
        clicks: 340,
        leads: 10,
        ctr: 2.06,
        cpc: 1323,
        cpl: 45000,
        cpm: 27272,
        campaignName: "Promo Rumah Syariah Cluster Jasmine",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-14T08:00:00.000Z",
        updatedAt: "2026-10-14T08:00:00.000Z"
      },
      {
        id: "ad-oct-13",
        date: "2026-10-13",
        platform: "Meta Ads",
        spend: 400000,
        impressions: 14200,
        clicks: 310,
        leads: 8,
        ctr: 2.18,
        cpc: 1290,
        cpl: 50000,
        cpm: 28169,
        campaignName: "Promo Rumah Syariah Cluster Jasmine",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-13T08:00:00.000Z",
        updatedAt: "2026-10-13T08:00:00.000Z"
      },
      {
        id: "ad-oct-12",
        date: "2026-10-12",
        platform: "Meta Ads",
        spend: 500000,
        impressions: 18000,
        clicks: 380,
        leads: 12,
        ctr: 2.11,
        cpc: 1315,
        cpl: 41666,
        cpm: 27777,
        campaignName: "Promo DP 0% Puri Harmoni",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-12T08:00:00.000Z",
        updatedAt: "2026-10-12T08:00:00.000Z"
      },
      {
        id: "ad-oct-11",
        date: "2026-10-11",
        platform: "Meta Ads",
        spend: 450000,
        impressions: 15000,
        clicks: 320,
        leads: 9,
        ctr: 2.13,
        cpc: 1406,
        cpl: 50000,
        cpm: 30000,
        campaignName: "Promo Rumah Syariah Cluster Jasmine",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-11T08:00:00.000Z",
        updatedAt: "2026-10-11T08:00:00.000Z"
      },
      {
        id: "ad-oct-10",
        date: "2026-10-10",
        platform: "Meta Ads",
        spend: 450000,
        impressions: 15500,
        clicks: 330,
        leads: 11,
        ctr: 2.12,
        cpc: 1363,
        cpl: 40909,
        cpm: 29032,
        campaignName: "Promo DP 0% Puri Harmoni",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-10T08:00:00.000Z",
        updatedAt: "2026-10-10T08:00:00.000Z"
      },
      {
        id: "ad-oct-09",
        date: "2026-10-09",
        platform: "Meta Ads",
        spend: 380000,
        impressions: 13500,
        clicks: 290,
        leads: 8,
        ctr: 2.15,
        cpc: 1310,
        cpl: 47500,
        cpm: 28148,
        campaignName: "Promo Rumah Syariah Cluster Jasmine",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-09T08:00:00.000Z",
        updatedAt: "2026-10-09T08:00:00.000Z"
      },
      {
        id: "ad-oct-08",
        date: "2026-10-08",
        platform: "Meta Ads",
        spend: 350000,
        impressions: 12000,
        clicks: 280,
        leads: 7,
        ctr: 2.33,
        cpc: 1250,
        cpl: 50000,
        cpm: 29166,
        campaignName: "Promo DP 0% Puri Harmoni",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-08T08:00:00.000Z",
        updatedAt: "2026-10-08T08:00:00.000Z"
      },
      {
        id: "ad-oct-07",
        date: "2026-10-07",
        platform: "Meta Ads",
        spend: 400000,
        impressions: 14000,
        clicks: 300,
        leads: 9,
        ctr: 2.14,
        cpc: 1333,
        cpl: 44444,
        cpm: 28571,
        campaignName: "Promo Rumah Syariah Cluster Jasmine",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-07T08:00:00.000Z",
        updatedAt: "2026-10-07T08:00:00.000Z"
      },
      {
        id: "ad-oct-06",
        date: "2026-10-06",
        platform: "Meta Ads",
        spend: 420000,
        impressions: 14500,
        clicks: 315,
        leads: 10,
        ctr: 2.17,
        cpc: 1333,
        cpl: 42000,
        cpm: 28965,
        campaignName: "Promo DP 0% Puri Harmoni",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-06T08:00:00.000Z",
        updatedAt: "2026-10-06T08:00:00.000Z"
      },
      {
        id: "ad-oct-05",
        date: "2026-10-05",
        platform: "Meta Ads",
        spend: 400000,
        impressions: 13800,
        clicks: 295,
        leads: 9,
        ctr: 2.13,
        cpc: 1355,
        cpl: 44444,
        cpm: 28985,
        campaignName: "Promo Rumah Syariah Cluster Jasmine",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-05T08:00:00.000Z",
        updatedAt: "2026-10-05T08:00:00.000Z"
      },
      {
        id: "ad-oct-04",
        date: "2026-10-04",
        platform: "Meta Ads",
        spend: 350000,
        impressions: 12000,
        clicks: 260,
        leads: 7,
        ctr: 2.16,
        cpc: 1346,
        cpl: 50000,
        cpm: 29166,
        campaignName: "Promo Rumah Syariah Cluster Jasmine",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-04T08:00:00.000Z",
        updatedAt: "2026-10-04T08:00:00.000Z"
      },
      {
        id: "ad-oct-03",
        date: "2026-10-03",
        platform: "Meta Ads",
        spend: 320000,
        impressions: 11500,
        clicks: 250,
        leads: 6,
        ctr: 2.17,
        cpc: 1280,
        cpl: 53333,
        cpm: 27826,
        campaignName: "Promo DP 0% Puri Harmoni",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-03T08:00:00.000Z",
        updatedAt: "2026-10-03T08:00:00.000Z"
      },
      {
        id: "ad-oct-02",
        date: "2026-10-02",
        platform: "Meta Ads",
        spend: 300000,
        impressions: 11000,
        clicks: 240,
        leads: 6,
        ctr: 2.18,
        cpc: 1250,
        cpl: 50000,
        cpm: 27272,
        campaignName: "Promo Rumah Syariah Cluster Jasmine",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-02T08:00:00.000Z",
        updatedAt: "2026-10-02T08:00:00.000Z"
      },
      {
        id: "ad-oct-01",
        date: "2026-10-01",
        platform: "Meta Ads",
        spend: 350000,
        impressions: 12500,
        clicks: 270,
        leads: 8,
        ctr: 2.16,
        cpc: 1296,
        cpl: 43750,
        cpm: 28000,
        campaignName: "Promo DP 0% Puri Harmoni",
        adAccount: "Akun Ads Utama (PT BEST)",
        inputtedById: "user-1",
        inputtedByName: "Tim Advertising",
        createdAt: "2026-10-01T08:00:00.000Z",
        updatedAt: "2026-10-01T08:00:00.000Z"
      },
      {
        id: "ad-1",
        date: "2026-06-24",
        platform: "Meta Ads",
        spend: 450000,
        impressions: 15000,
        clicks: 320,
        leads: 12,
        ctr: 2.13,
        cpc: 1406,
        cpl: 37500,
        cpm: 30000,
        cpa: 450000,
        inputtedById: "user-1",
        inputtedByName: "Admin Best CRM",
        createdAt: "2026-06-24T18:00:00.000Z",
        updatedAt: "2026-06-24T18:00:00.000Z"
      },
      {
        id: "ad-2",
        date: "2026-06-25",
        platform: "Meta Ads",
        spend: 500000,
        impressions: 18000,
        clicks: 290,
        leads: 10,
        ctr: 1.61,
        cpc: 1724,
        cpl: 50000,
        cpm: 27777,
        cpa: 500000,
        inputtedById: "user-1",
        inputtedByName: "Admin Best CRM",
        createdAt: "2026-06-25T18:00:00.000Z",
        updatedAt: "2026-06-25T18:00:00.000Z"
      },
      {
        id: "ad-3",
        date: "2026-06-26",
        platform: "TikTok Ads",
        spend: 600000,
        impressions: 25000,
        clicks: 450,
        leads: 14,
        ctr: 1.80,
        cpc: 1333,
        cpl: 42857,
        cpm: 24000,
        cpa: 600000,
        inputtedById: "user-1",
        inputtedByName: "Admin Best CRM",
        createdAt: "2026-06-26T18:00:00.000Z",
      }
    ];

    const defaultOctMetrics: AdMetric[] = defaultOctMetricsRaw.map(m => ({
      cpa: 450000,
      ...m
    }));

    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const hasOctober = parsed.some((m: AdMetric) => m.date && m.date.startsWith("2026-10"));
          if (!hasOctober) {
            return [...defaultOctMetrics.filter(m => m.date.startsWith("2026-10")), ...parsed];
          }
          return parsed;
        }
      } catch (e) {
        console.error("Error parsing saved ad metrics:", e);
      }
    }
    return defaultOctMetrics;
  });

  const [adKpiTargets, setAdKpiTargets] = useState<AdKpiTargets>(() => {
    const saved = localStorage.getItem("best_crm_ad_kpi_targets");
    return saved ? JSON.parse(saved) : {
      ctr: 1.5,
      cpc: 3000,
      cpl: 45000,
      cpm: 50000,
      cpa: 500000
    };
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_ad_metrics", JSON.stringify(adMetrics));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [adMetrics]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_ad_kpi_targets", JSON.stringify(adKpiTargets));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [adKpiTargets]);

  const addAdMetric = (newMetric: Omit<AdMetric, "id">) => {
    const id = "ad-" + Date.now();
    const metric: AdMetric = {
      ...newMetric,
      id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setAdMetrics(prev => [metric, ...prev]);
    setDoc(doc(db, "ad_metrics", id), metric).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Input Metrik Iklan",
      `Memasukkan laporan performa iklan untuk platform ${metric.platform} tanggal ${metric.date} (Spend: Rp ${metric.spend.toLocaleString("id-ID")})`
    );
  };

  const updateAdMetric = (updated: AdMetric) => {
    const finalMetric = {
      ...updated,
      updatedAt: new Date().toISOString()
    };
    setAdMetrics(prev => prev.map(item => item.id === updated.id ? finalMetric : item));
    setDoc(doc(db, "ad_metrics", updated.id), finalMetric).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update Metrik Iklan",
      `Memperbarui laporan performa iklan platform ${updated.platform} tanggal ${updated.date}`
    );
  };

  const deleteAdMetric = (id: string) => {
    const target = adMetrics.find(item => item.id === id);
    setAdMetrics(prev => prev.filter(item => item.id !== id));
    deleteDoc(doc(db, "ad_metrics", id)).catch(e => console.error(e));
    if (target) {
      addActivityLog(
        currentUser?.id || "system",
        currentUser?.name || "System",
        "Hapus Metrik Iklan",
        `Menghapus laporan performa iklan platform ${target.platform} tanggal ${target.date}`
      );
    }
  };

  const updateAdKpiTargets = (newTargets: AdKpiTargets) => {
    setAdKpiTargets(newTargets);
    setDoc(doc(db, "settings", "ad_kpi_targets"), newTargets).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update Target KPI Iklan",
      `Mengubah acuan standar target KPI iklan (CPL target: Rp ${newTargets.cpl.toLocaleString("id-ID")})`
    );
  };

  const [contentProductions, setContentProductions] = useState<ContentProduction[]>(() => {
    const saved = localStorage.getItem("best_crm_content_productions");
    if (saved) return JSON.parse(saved);
    return [];
  });

  const [contentKpiTargets, setContentKpiTargets] = useState<ContentKpiTargets>(() => {
    const saved = localStorage.getItem("best_crm_content_kpi_targets");
    return saved ? JSON.parse(saved) : {
      weeklyReelsTarget: 4,
      weeklyAdsTarget: 3
    };
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_content_productions", JSON.stringify(contentProductions));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [contentProductions]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_content_kpi_targets", JSON.stringify(contentKpiTargets));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [contentKpiTargets]);

  const addContentProduction = (newContent: Omit<ContentProduction, "id">) => {
    const id = "content-" + Date.now();
    const content: ContentProduction = {
      ...newContent,
      id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setContentProductions(prev => [content, ...prev]);
    setDoc(doc(db, "content_productions", id), cleanUndefined(content)).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Input Produksi Konten",
      `Membuat tugas konten baru: "${content.title}" (${content.type}, Target: ${content.targetDate})`
    );
  };

  const updateContentProduction = (updated: ContentProduction) => {
    const finalContent = {
      ...updated,
      updatedAt: new Date().toISOString()
    };
    setContentProductions(prev => prev.map(item => item.id === updated.id ? finalContent : item));
    setDoc(doc(db, "content_productions", updated.id), cleanUndefined(finalContent)).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update Produksi Konten",
      `Memperbarui status/informasi konten "${updated.title}" menjadi ${updated.status}`
    );
  };

  const deleteContentProduction = (id: string) => {
    const target = contentProductions.find(item => item.id === id);
    setContentProductions(prev => prev.filter(item => item.id !== id));
    deleteDoc(doc(db, "content_productions", id)).catch(e => console.error(e));
    if (target) {
      addActivityLog(
        currentUser?.id || "system",
        currentUser?.name || "System",
        "Hapus Produksi Konten",
        `Menghapus data tugas konten "${target.title}"`
      );
    }
  };

  const updateContentKpiTargets = (newTargets: ContentKpiTargets) => {
    setContentKpiTargets(newTargets);
    setDoc(doc(db, "settings", "content_kpi_targets"), newTargets).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update Target KPI Konten",
      `Mengubah target KPI Konten Mingguan (Reels: ${newTargets.weeklyReelsTarget}, Ads: ${newTargets.weeklyAdsTarget})`
    );
  };

  const [kprs, setKprs] = useState<KPRMonitoring[]>(() => {
    const saved = localStorage.getItem("best_crm_kprs");
    if (saved) return JSON.parse(saved);
    return [];
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_kprs", JSON.stringify(kprs));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [kprs]);

  const addKPR = (newKPR: Omit<KPRMonitoring, "id">) => {
    const id = "kpr-" + Date.now();
    const kpr: KPRMonitoring = {
      ...newKPR,
      id,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setKprs(prev => [kpr, ...prev]);
    setDoc(doc(db, "kpr_monitorings", id), cleanUndefined(kpr)).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Input Monitoring KPR",
      `Membuat pemantauan KPR baru untuk konsumen "${kpr.leadName}" di proyek ${kpr.projectName}`
    );
  };

  const updateKPR = (updated: KPRMonitoring) => {
    const finalKpr = {
      ...updated,
      updatedAt: new Date().toISOString()
    };
    setKprs(prev => prev.map(item => item.id === updated.id ? finalKpr : item));
    setDoc(doc(db, "kpr_monitorings", updated.id), cleanUndefined(finalKpr)).catch(e => console.error(e));
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update Monitoring KPR",
      `Memperbarui progress KPR konsumen "${updated.leadName}" (Bank: ${updated.bankName}, Status Approval: ${updated.creditApprovalStatus})`
    );
  };

  const deleteKPR = (id: string) => {
    const target = kprs.find(item => item.id === id);
    setKprs(prev => prev.filter(item => item.id !== id));
    deleteDoc(doc(db, "kpr_monitorings", id)).catch(e => console.error(e));
    if (target) {
      addActivityLog(
        currentUser?.id || "system",
        currentUser?.name || "System",
        "Hapus Monitoring KPR",
        `Menghapus data pemantauan KPR untuk konsumen "${target.leadName}"`
      );
    }
  };

  const cleanUpLeadSources = async (): Promise<number> => {
    let updatedCount = 0;
    const batchUpdates: Promise<void>[] = [];
    
    const updatedLeads = leads.map((lead) => {
      const standard = standardizeSumberLeads(lead.sumberLeads);
      if (standard !== lead.sumberLeads) {
        updatedCount++;
        const finalLead = { ...lead, sumberLeads: standard, updatedAt: new Date().toISOString() };
        batchUpdates.push(
          setDoc(doc(db, "leads", lead.id), finalLead).catch((e) =>
            console.error("Gagal membersihkan data lead ID " + lead.id, e)
          )
        );
        return finalLead;
      }
      return lead;
    });

    if (updatedCount > 0) {
      setLeads(updatedLeads);
      localStorage.setItem("best_crm_leads", JSON.stringify(updatedLeads));
      await Promise.all(batchUpdates);
      
      addActivityLog(
        currentUser?.id || "system",
        currentUser?.name || "System",
        "Data Cleaning",
        `Membersihkan & merapikan database sumber leads. Total data disesuaikan: ${updatedCount} leads.`
      );
    }
    
    return updatedCount;
  };

  const [attendances, setAttendances] = useState<Attendance[]>(() => {
    const saved = localStorage.getItem("best_crm_attendances");
    if (saved) return JSON.parse(saved);
    return [];
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("best_crm_attendances", JSON.stringify(attendances));
      } catch {}
    }, 400);
    return () => clearTimeout(timer);
  }, [attendances]);

  const checkIn = (
    selfieBase64: string, 
    gpsString: string, 
    delayLabel?: "Hadir" | "Terlambat",
    accuracy?: number,
    address?: string,
    googleMaps?: string,
    radiusStatus?: "Dalam Radius" | "Luar Radius" | "N/A"
  ) => {
    if (!currentUser) return;
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];
    const timeStr = now.toLocaleTimeString("id-ID", { hour12: false });
    
    const exists = attendances.some(att => att.salesId === currentUser.id && att.tanggal === todayStr);
    if (exists) return;

    let status: "Hadir" | "Terlambat" = "Hadir";
    if (delayLabel) {
      status = delayLabel;
    } else {
      const [hours, minutes] = timeStr.split(":").map(Number);
      const [limitHours, limitMinutes] = attendanceSettings.lateThreshold.split(":").map(Number);
      if (hours > limitHours || (hours === limitHours && minutes > limitMinutes)) {
        status = "Terlambat";
      }
    }

    const newRecord: Attendance = {
      id: "att-" + Date.now(),
      salesId: currentUser.id,
      salesName: currentUser.name,
      tanggal: todayStr,
      checkInTime: timeStr,
      checkInGPS: gpsString || "Lokasi tersimpan otomatis (-6.8682, 107.5453)",
      checkInSelfie: selfieBase64 || currentUser.avatar,
      checkInAccuracy: accuracy,
      checkInAddress: address,
      checkInGoogleMaps: googleMaps,
      checkInRadiusStatus: radiusStatus,
      status: status
    };

    setAttendances(prev => [newRecord, ...prev]);
    setDoc(doc(db, "attendances", newRecord.id), newRecord).catch(e => console.error(e));
    addActivityLog(
      currentUser.id,
      currentUser.name,
      "Absen Masuk (Check-In)",
      `Melakukan presensi masuk pada pukul ${timeStr} dengan status keaktifan ${status} (${radiusStatus || "N/A"})`
    );

    // Dispatch real-time notification
    setNotifications((prev) => [
      {
        id: "notif-" + Date.now(),
        text: `Presensi Masuk: ${currentUser.name} telah Check-In pukul ${timeStr} (${status}).`,
        time: "Baru saja",
        read: false,
        type: "system",
      },
      ...prev,
    ]);
  };

  const checkOut = (
    gpsString: string, 
    leadsFollowUp: number, 
    surveyCount: number, 
    bookingCount: number, 
    catatanAktivitas: string,
    accuracy?: number,
    address?: string,
    googleMaps?: string,
    radiusStatus?: "Dalam Radius" | "Luar Radius" | "N/A",
    canvassingLocation?: string,
    canvassingFlyers?: number,
    canvassingLeads?: number,
    canvassingPotential?: "Tinggi" | "Sedang" | "Rendah" | ""
  ) => {
    if (!currentUser) return;
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];
    const timeStr = now.toLocaleTimeString("id-ID", { hour12: false });

    setAttendances(prev => prev.map(att => {
      if (att.salesId === currentUser.id && att.tanggal === todayStr) {
        const updated = {
          ...att,
          checkOutTime: timeStr,
          checkOutGPS: gpsString || "Lokasi tersimpan otomatis (-6.8682, 107.5453)",
          checkOutAccuracy: accuracy,
          checkOutAddress: address,
          checkOutGoogleMaps: googleMaps,
          checkOutRadiusStatus: radiusStatus,
          leadsFollowUp,
          surveyCount,
          bookingCount,
          catatanAktivitas,
          ...(canvassingLocation !== undefined && { canvassingLocation }),
          ...(canvassingFlyers !== undefined && { canvassingFlyers }),
          ...(canvassingLeads !== undefined && { canvassingLeads }),
          ...(canvassingPotential !== undefined && { canvassingPotential }),
        };
        setDoc(doc(db, "attendances", att.id), updated).catch(e => console.error(e));
        return updated;
      }
      return att;
    }));

    addActivityLog(
      currentUser.id,
      currentUser.name,
      "Absen Pulang (Check-Out)",
      `Melakukan rekap akhir hari: follow-up<sup>${leadsFollowUp}</sup>, survey<sup>${surveyCount}</sup>, booking<sup>${bookingCount}</sup>` +
      (canvassingLocation ? ` | Canvassing: ${canvassingLocation} (${canvassingFlyers} flyer, ${canvassingLeads} leads)` : "")
    );

    // Dispatch real-time notification
    setNotifications((prev) => [
      {
        id: "notif-" + Date.now(),
        text: `Presensi Pulang: ${currentUser.name} telah Check-Out pukul ${timeStr} dengan rekap harian lengkap.`,
        time: "Baru saja",
        read: false,
        type: "system",
      },
      ...prev,
    ]);
  };

  const submitLeaveRecord = (salesId: string, salesName: string, date: string, type: "Sakit" | "Izin", note: string) => {
    const existsIndex = attendances.findIndex(att => att.salesId === salesId && att.tanggal === date);
    
    const leaveRecord: Attendance = {
      id: "att-" + Date.now(),
      salesId,
      salesName,
      tanggal: date,
      checkInTime: "--:--:--",
      checkInGPS: "Izin Resmi " + type,
      status: type,
      catatanAktivitas: note
    };

    if (existsIndex >= 0) {
      const existingId = attendances[existsIndex].id;
      const updatedRecord = { ...leaveRecord, id: existingId };
      setAttendances(prev => prev.map((att, i) => i === existsIndex ? updatedRecord : att));
      setDoc(doc(db, "attendances", existingId), updatedRecord).catch(e => console.error(e));
    } else {
      setAttendances(prev => [leaveRecord, ...prev]);
      setDoc(doc(db, "attendances", leaveRecord.id), leaveRecord).catch(e => console.error(e));
    }

    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      `Input Izin/Sakit (${type})`,
      `Mencatat izin ${type} untuk sales ${salesName} pada tanggal ${date}`
    );

    // Dispatch real-time notification
    setNotifications((prev) => [
      {
        id: "notif-" + Date.now(),
        text: `Pengajuan Izin: ${salesName} mencatatkan status ${type} untuk tanggal ${date}.`,
        time: "Baru saja",
        read: false,
        type: "system",
      },
      ...prev,
    ]);
  };

  const toggleDarkMode = () => {
    setIsDarkMode((prev) => !prev);
  };

  const clearNotifications = () => {
    setNotifications([]);
  };

  const readNotification = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  return (
    <CRMContext.Provider
      value={{
        isQuotaExceeded,
        leads,
        activities,
        projects,
        teamMembers,
        currentUser,
        currentFilterProject,
        isDarkMode,
        notifications,
        login,
        logout,
        switchUserRole,
        addLead,
        updateLead,
        deleteLead,
        addActivity,
        addFollowUp,
        addTeamMember,
        updateTeamMember,
        deleteTeamMember,
        userActivityLogs,
        addActivityLog,
        toggleDarkMode,
        setFilterProject,
        clearNotifications,
        readNotification,
        bulkAddLeads,
        bulkUpdateLeads,
        bulkAssignLeads,
        bulkUpdateLeadsStatus,
        bulkUpdateLeadsCategory,
        bulkDeleteLeads,
        addProject,
        deleteProject,
        updateProject,
        dailyTargets,
        updateDailyTargets,
        kpiWeights,
        updateKpiWeights,
        attendances,
        checkIn,
        checkOut,
        submitLeaveRecord,
        attendanceSettings,
        updateAttendanceSettings,
        adMetrics,
        adKpiTargets,
        addAdMetric,
        updateAdMetric,
        deleteAdMetric,
        updateAdKpiTargets,
        contentProductions,
        contentKpiTargets,
        addContentProduction,
        updateContentProduction,
        deleteContentProduction,
        updateContentKpiTargets,
        kprs,
        addKPR,
        updateKPR,
        deleteKPR,
        cleanUpLeadSources,
        metaPixelId,
        metaAccessToken,
        metaConversionLogs,
        saveMetaSettings,
        triggerMetaConversion,
        clearMetaLogs,
      }}
    >
      {children}
    </CRMContext.Provider>
  );
};

export const useCRM = () => {
  const context = useContext(CRMContext);
  if (context === undefined) {
    throw new Error("useCRM must be used within a CRMProvider");
  }
  return context;
};
