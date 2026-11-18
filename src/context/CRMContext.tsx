import React, { createContext, useContext, useState, useEffect } from "react";
import { Lead, DailyActivity, TeamMember, PropertyProject, UserRole, FollowUpHistory, LeadStatus, UserActivityLog, Attendance, AdMetric, AdKpiTargets, ContentProduction, ContentKpiTargets, KPRMonitoring } from "../types";
import { initialLeads, initialActivities, initialProjects, initialTeamMembers } from "../dummyData";
import { collection, doc, getDocs, getDoc, setDoc, deleteDoc, onSnapshot, query, where, limit, orderBy, getCountFromServer } from "firebase/firestore";
import { db, auth } from "../firebase";
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from "firebase/auth";
import { standardizeSumberLeads } from "../utils/leadStandardizer";
import { 
  getPendingMutations, 
  enqueuePendingMutation, 
  removePendingMutation, 
  flushPendingMutations, 
  getSyncMetrics,
  clearFailedMutations,
  retryFailedMutations,
  recoverInterruptedMutations,
  isQuotaError, 
  isOfflineError, 
  isPermissionError,
  updateMutationStatus,
  SyncStatus,
  SyncMetrics 
} from "../utils/syncManager";

export type { SyncStatus, SyncMetrics };

interface CRMContextType {
  isQuotaExceeded: boolean;
  syncStatus: SyncStatus;
  pendingMutationsCount: number;
  failedMutationsCount: number;
  syncNow: () => Promise<void>;
  clearFailed: () => void;
  retryFailed: () => Promise<void>;
  lastSyncTime: string;
  leads: Lead[];
  activities: DailyActivity[];
  projects: PropertyProject[];
  teamMembers: TeamMember[];
  activeTeamMembers: TeamMember[];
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
  reconcileLeadStatuses: () => Promise<{ updatedCount: number; restoredCold: number; restoredWarm: number; restoredHot: number; restoredRencanaSurvei: number; restoredNQ: number; keptSurvey: number }>;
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

const normalizeIsoDate = (val: any, leadId?: string): string => {
  if (val === null || val === undefined || val === "") {
    if (typeof leadId === "string" && leadId.startsWith("lead-178")) {
      const ts = Number(leadId.replace("lead-", ""));
      if (!isNaN(ts) && ts > 0) return new Date(ts).toISOString();
    }
    return "";
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed.startsWith("T") && typeof leadId === "string" && leadId.startsWith("lead-178")) {
      const ts = Number(leadId.replace("lead-", ""));
      if (!isNaN(ts) && ts > 0) return new Date(ts).toISOString();
    }
    if (/^\d{9,15}$/.test(trimmed)) {
      const num = Number(trimmed);
      const ms = num < 1_000_000_000_000 ? num * 1000 : num;
      const d = new Date(ms);
      return isNaN(d.getTime()) ? "" : d.toISOString();
    }
    return val;
  }
  if (typeof val?.toDate === "function") {
    try {
      return val.toDate().toISOString();
    } catch {
      return "";
    }
  }
  if (typeof val?.seconds === "number") {
    return new Date(val.seconds * 1000).toISOString();
  }
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? "" : val.toISOString();
  }
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "";
    const ms = val < 1_000_000_000_000 ? val * 1000 : val;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? "" : d.toISOString();
  }
  return String(val);
};

export const CRMProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [leads, setLeads] = useState<Lead[]>(() => {
    const saved = localStorage.getItem("best_crm_leads");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const seen = new Set<string>();
          const deduped: Lead[] = [];
          for (const l of parsed) {
            if (l && l.id && !seen.has(l.id)) {
              l.createdAt = normalizeIsoDate(l.createdAt, l.id);
              if (l.updatedAt) l.updatedAt = normalizeIsoDate(l.updatedAt, l.id);
              if (l.lastFollowUpDate) l.lastFollowUpDate = normalizeIsoDate(l.lastFollowUpDate, l.id);
              if (Array.isArray(l.followUpHistory)) {
                l.followUpHistory = l.followUpHistory.map((h: any) =>
                  h && h.date ? { ...h, date: normalizeIsoDate(h.date, l.id) } : h
                );
              }
              seen.add(l.id);
              deduped.push(l);
            }
          }
          const hasOctober = deduped.some((l: Lead) => typeof l.createdAt === "string" && l.createdAt.startsWith("2026-10"));
          if (!hasOctober) {
            for (const l of octoberSeedLeads) {
              if (l && l.id && !seen.has(l.id)) {
                seen.add(l.id);
                deduped.push(l);
              }
            }
          }
          return deduped;
        }
      } catch (e) {
        console.error("Error parsing saved leads:", e);
      }
    }
    const combined = [...octoberSeedLeads, ...initialLeads];
    const seen = new Set<string>();
    const deduped: Lead[] = [];
    for (const l of combined) {
      if (l && l.id && !seen.has(l.id)) {
        seen.add(l.id);
        deduped.push(l);
      }
    }
    return deduped;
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
    const saved = typeof window !== "undefined" ? localStorage.getItem("best_crm_team_members") : null;
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const seen = new Set<string>();
          const deduped: TeamMember[] = [];
          for (const m of parsed) {
            if (m && m.id && !seen.has(m.id) && !m.isDeleted && m.status !== "inactive") {
              // Exclude legacy dummy / deleted test accounts
              if (m.id === "user-1" || m.id === "user-2" || m.id === "user-3") continue;
              if (m.id === "member-1792474582048" || m.id === "member-1792474654147" || m.id === "member-1792685150823") continue;
              if (m.id === "member-1782211741579" || m.id === "member-1782234755954" || m.id === "member-1782957111570" || m.id === "member-1782960967208") continue;
              seen.add(m.id);
              deduped.push(m);
            }
          }
          if (deduped.length > 0) {
            return deduped;
          }
        }
      } catch (e) {
        console.error("Error parsing saved team members:", e);
      }
    }
    return initialTeamMembers;
  });

  const activeTeamMembers = React.useMemo(() => {
    const seenNames = new Set<string>();
    return teamMembers.filter((m) => {
      if (!m || m.isDeleted || (m.status && m.status === "inactive")) return false;
      if (m.id === "user-1" || m.id === "user-2" || m.id === "user-3") return false;
      if (m.id === "member-1792474582048" || m.id === "member-1792474654147" || m.id === "member-1792685150823") return false;
      if (m.id === "member-1782211741579" || m.id === "member-1782234755954" || m.id === "member-1782957111570" || m.id === "member-1782960967208") return false;
      const key = (m.name || "").trim().toLowerCase();
      if (!key) return false;
      if (seenNames.has(key)) return false;
      seenNames.add(key);
      return true;
    });
  }, [teamMembers]);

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
  const [isQuotaExceeded, setIsQuotaExceeded] = useState<boolean>(() => {
    return typeof sessionStorage !== "undefined" && sessionStorage.getItem("best_crm_quota_exceeded") === "true";
  });

  const [pendingMutationsCount, setPendingMutationsCount] = useState<number>(() => {
    return getSyncMetrics().pendingCount;
  });
  const [failedMutationsCount, setFailedMutationsCount] = useState<number>(() => {
    return getSyncMetrics().failedCount;
  });

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => {
    if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("best_crm_quota_exceeded") === "true") {
      return "QUOTA_EXCEEDED";
    }
    const metrics = getSyncMetrics();
    if (metrics.failedCount > 0 && metrics.pendingCount === 0) return "SYNC_ERROR";
    return metrics.pendingCount > 0 ? "PENDING_MUTATIONS" : "ONLINE_SYNCED";
  });

  const [lastSyncTime, setLastSyncTime] = useState<string>(() => {
    return new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  });

  const refreshSyncState = () => {
    const metrics = getSyncMetrics();
    setPendingMutationsCount(metrics.pendingCount);
    setFailedMutationsCount(metrics.failedCount);

    if (isQuotaExceeded) {
      setSyncStatus("QUOTA_EXCEEDED");
    } else if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSyncStatus("OFFLINE");
    } else if (metrics.failedCount > 0 && metrics.pendingCount === 0) {
      setSyncStatus("SYNC_ERROR");
    } else if (metrics.pendingCount > 0) {
      setSyncStatus("PENDING_MUTATIONS");
    } else {
      setSyncStatus("ONLINE_SYNCED");
    }
  };

  useEffect(() => {
    sessionStorage.setItem("best_crm_quota_exceeded", String(isQuotaExceeded));
  }, [isQuotaExceeded]);

  // Robust network listeners for online/offline events
  useEffect(() => {
    const handleOnline = () => {
      console.log("[Network] Online event detected. Checking pending mutations...");
      if (!isQuotaExceeded) {
        syncNow();
      }
    };
    const handleOffline = () => {
      console.warn("[Network] Offline event detected. Entering offline mode.");
      setSyncStatus("OFFLINE");
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [isQuotaExceeded]);

  // Auto-flush pending mutations upon app mount if user is logged in and online
  useEffect(() => {
    if (currentUser && typeof navigator !== "undefined" && navigator.onLine && !isQuotaExceeded) {
      const timer = setTimeout(() => {
        syncNow();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [currentUser?.id]);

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

  // Safe mutation handler with deterministic ID, deduplication, and lifecycle tracking
  const persistMutation = async (
    collectionName: string,
    docId: string,
    action: "set" | "delete",
    payload?: any
  ) => {
    // 1. Immediately enqueue locally in this browser so data is safe
    const mutation = enqueuePendingMutation(collectionName, docId, action, payload);
    refreshSyncState();

    // 2. If quota is already exceeded, keep in local queue to prevent quota drain
    if (isQuotaExceeded) {
      setSyncStatus("QUOTA_EXCEEDED");
      return;
    }

    // 3. Attempt immediate Firestore write
    try {
      const docRef = doc(db, collectionName, docId);
      if (action === "delete") {
        await deleteDoc(docRef);
      } else {
        await setDoc(docRef, cleanUndefined(payload), { merge: true });
      }
      // Write succeeded: remove from pending queue
      removePendingMutation(mutation.id);
      refreshSyncState();
      setLastSyncTime(new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }));
    } catch (err: any) {
      if (isQuotaError(err)) {
        setIsQuotaExceeded(true);
        setSyncStatus("QUOTA_EXCEEDED");
        console.warn(`[Firestore Quota] Limit kuota harian tercapai saat menyimpan ${collectionName}/${docId}. Data disimpan aman secara lokal.`);
      } else if (isOfflineError(err)) {
        setSyncStatus("OFFLINE");
        console.warn(`[Offline] Disimpan ke antrean lokal (${collectionName}/${docId}).`);
      } else if (isPermissionError(err)) {
        updateMutationStatus(mutation.id, "failed", err?.message || "Permission denied");
        console.error(`[Firestore Permission] Izin ditolak saat menyimpan ${collectionName}/${docId}. Mutasi dikarantina.`);
      } else {
        updateMutationStatus(mutation.id, "pending", err?.message || "Transient error");
        console.warn(`[Sync Pending] Operasi tertunda di antrean lokal:`, err?.message || err);
      }
      refreshSyncState();
    }
  };

  // Controlled manual or automated sync trigger
  const syncNow = async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSyncStatus("OFFLINE");
      return;
    }

    const res = await flushPendingMutations(db, () => {
      setIsQuotaExceeded(true);
      setSyncStatus("QUOTA_EXCEEDED");
    });

    refreshSyncState();

    if (res.quotaExceeded) {
      setIsQuotaExceeded(true);
      setSyncStatus("QUOTA_EXCEEDED");
      return;
    }

    if (isQuotaExceeded) {
      setIsQuotaExceeded(false);
      sessionStorage.removeItem("best_crm_quota_exceeded");
    }

    setLastSyncTime(new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }));
  };

  const clearFailed = () => {
    clearFailedMutations();
    refreshSyncState();
  };

  const retryFailed = async () => {
    retryFailedMutations();
    refreshSyncState();
    await syncNow();
  };

  // Ensure "Roni Wijaya" is present in leads to keep the system fully integrated and aligned
  useEffect(() => {
    setLeads((prev) => {
      const seen = new Set<string>();
      const deduped: Lead[] = [];
      for (const l of prev) {
        if (l && l.id && !seen.has(l.id)) {
          seen.add(l.id);
          deduped.push(l);
        }
      }
      const roniExists = deduped.some((l) => l.id === "lead-7" || l.nama === "Roni Wijaya");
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
        persistMutation("leads", "lead-7", "set", roniLead);
        return [roniLead, ...deduped];
      }
      return deduped;
    });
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

  // Sync state data with Firebase Firestore:
  // - Only attaches listeners when currentUser is authenticated (0 reads on login page)
  // - Uses role-scoped queries (Sales only reads assigned leads)
  // - Applies strict limits to prevent reading entire historical collections
  // - Distinguishes actual quota errors from transient stream timeouts
  useEffect(() => {
    if (!currentUser) {
      return;
    }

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
      if (isQuotaError(error)) {
        setIsQuotaExceeded(true);
        setSyncStatus("QUOTA_EXCEEDED");
        console.warn(`[Firestore Quota] Limit kuota harian tercapai untuk ${tag}. Beralih ke Mode Penyimpanan Lokal aman.`);
        cleanupListeners();
      } else if (isOfflineError(error)) {
        setSyncStatus("OFFLINE");
        console.warn(`[Firestore Offline] Koneksi jaringan terputus untuk ${tag}. Menggunakan cache lokal.`);
      } else {
        // Normal transient stream disconnection / sleep recovery: do NOT mark quota exceeded
        console.log(`[Firestore Notice] Info koneksi ${tag}:`, error?.message || error);
      }
    };

    const initializeAndSubscribe = async () => {
      // 1. Efficient initial auto-seed check (uses single doc get or limit(1) to avoid reading whole collections)
      if (localStorage.getItem("best_crm_initialized") !== "true") {
        try {
          const initDocRef = doc(db, "system_config", "init_state");
          const initDocSnap = await getDoc(initDocRef);
          
          if (!initDocSnap.exists()) {
            console.log("Database baru terdeteksi. Memeriksa auto-seeding data awal secara hemat...");
            
            const leadsSnap = await getDocs(query(collection(db, "leads"), limit(1)));
            if (leadsSnap.empty) {
              for (const item of initialLeads) {
                await setDoc(doc(db, "leads", item.id), item);
              }
            }
            
            const activitiesSnap = await getDocs(query(collection(db, "activities"), limit(1)));
            if (activitiesSnap.empty) {
              for (const item of initialActivities) {
                await setDoc(doc(db, "activities", item.id), item);
              }
            }

            const projectsSnap = await getDocs(query(collection(db, "projects"), limit(1)));
            if (projectsSnap.empty) {
              for (const item of initialProjects) {
                await setDoc(doc(db, "projects", item.id), item);
              }
            }

            const teamSnap = await getDocs(query(collection(db, "team_members"), limit(1)));
            if (teamSnap.empty) {
              for (const item of initialTeamMembers) {
                await setDoc(doc(db, "team_members", item.id), item);
              }
            }

            await setDoc(initDocRef, { seeded: true, createdAt: new Date().toISOString() });
            localStorage.setItem("best_crm_initialized", "true");
          } else {
            localStorage.setItem("best_crm_initialized", "true");
          }
        } catch (err) {
          console.warn("Auto-seeding check skipped:", err);
        }
      }

      if (!isSubscribed) return;

      // 2. Scoped Real-time Queries with Role-Filtering & Limits
      try {
        // Leads: Real-time query ordered by newest first (desc) so current updates appear immediately
        const leadsQuery = currentUser.role === "Sales"
          ? query(collection(db, "leads"), where("assignedSalesId", "==", currentUser.id), orderBy("createdAt", "desc"), limit(500))
          : query(collection(db, "leads"), orderBy("createdAt", "desc"), limit(2000));

        unsubLeads = onSnapshot(leadsQuery, (snapshot) => {
          const seen = new Set<string>();
          const loadedLeads: Lead[] = [];
          for (const d of snapshot.docs) {
            const raw = d.data() as Lead;
            if (raw && raw.id && !seen.has(raw.id)) {
              const normalizedCreatedAt = normalizeIsoDate(raw.createdAt, raw.id);
              const l: Lead = {
                ...raw,
                createdAt: normalizedCreatedAt,
                updatedAt: raw.updatedAt ? normalizeIsoDate(raw.updatedAt, raw.id) : normalizedCreatedAt,
                ...(raw.lastFollowUpDate ? { lastFollowUpDate: normalizeIsoDate(raw.lastFollowUpDate, raw.id) } : {}),
                ...(Array.isArray(raw.followUpHistory)
                  ? {
                      followUpHistory: raw.followUpHistory.map((h) =>
                        h && h.date ? { ...h, date: normalizeIsoDate(h.date, raw.id) } : h
                      )
                    }
                  : {}),
              };
              seen.add(l.id);
              loadedLeads.push(l);
            }
          }
          if (loadedLeads.length > 0) {
            // Guarantee strictly descending chronological order
            loadedLeads.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
            setLeads(loadedLeads);
          } else {
            setLeads(prev => prev.length > 0 ? prev : [...octoberSeedLeads, ...initialLeads]);
          }
        }, (error) => handleSyncError("data leads", error));

        // Activities: Scoped with limit, ordered newest first
        const activitiesQuery = currentUser.role === "Sales"
          ? query(collection(db, "activities"), where("salesId", "==", currentUser.id), orderBy("tanggal", "desc"), limit(200))
          : query(collection(db, "activities"), orderBy("tanggal", "desc"), limit(500));

        unsubActivities = onSnapshot(activitiesQuery, (snapshot) => {
          const loadedActivities = snapshot.docs.map(d => d.data() as DailyActivity);
          if (loadedActivities.length > 0) {
            loadedActivities.sort((a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime());
            setActivities(loadedActivities);
          } else {
            setActivities(prev => prev.length > 0 ? prev : initialActivities);
          }
        }, (error) => handleSyncError("data activities", error));

        // Projects: limit(50)
        unsubProjects = onSnapshot(query(collection(db, "projects"), limit(50)), (snapshot) => {
          const loadedProjects = snapshot.docs.map(d => d.data() as PropertyProject);
          if (loadedProjects.length > 0) {
            setProjects(loadedProjects);
          } else {
            setProjects(prev => prev.length > 0 ? prev : initialProjects);
          }
        }, (error) => handleSyncError("data projects", error));

        // Team members: limit(50)
        unsubTeam = onSnapshot(query(collection(db, "team_members"), limit(50)), (snapshot) => {
          const loadedTeam = snapshot.docs.map(d => d.data() as TeamMember);
          if (loadedTeam.length > 0) {
            setTeamMembers(loadedTeam);
          } else {
            setTeamMembers(prev => prev.length > 0 ? prev : initialTeamMembers);
          }
        }, (error) => handleSyncError("data team_members", error));

        // Activity logs: ordered newest first, limit(200)
        unsubLogs = onSnapshot(query(collection(db, "user_activity_logs"), orderBy("timestamp", "desc"), limit(200)), (snapshot) => {
          const loadedLogs = snapshot.docs.map(d => d.data() as UserActivityLog);
          loadedLogs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          setUserActivityLogs(loadedLogs);
        }, (error) => handleSyncError("data user_activity_logs", error));

        // Attendance: Scoped if Sales, ordered newest first, limit(500)
        const attendanceQuery = currentUser.role === "Sales"
          ? query(collection(db, "attendances"), where("salesId", "==", currentUser.id), orderBy("tanggal", "desc"), limit(200))
          : query(collection(db, "attendances"), orderBy("tanggal", "desc"), limit(500));

        unsubAttendance = onSnapshot(attendanceQuery, (snapshot) => {
          const loadedAtts = snapshot.docs.map(d => d.data() as Attendance);
          loadedAtts.sort((a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime());
          setAttendances(loadedAtts);
        }, (error) => handleSyncError("data attendances", error));

        // Ad Metrics: ordered newest first, limit(1000)
        unsubAdMetrics = onSnapshot(query(collection(db, "ad_metrics"), orderBy("date", "desc"), limit(1000)), (snapshot) => {
          const loaded = snapshot.docs.map(d => d.data() as AdMetric);
          loaded.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          setAdMetrics(loaded);
        }, (error) => handleSyncError("data ad_metrics", error));

        // Content Productions: ordered newest first, limit(500)
        unsubContentProductions = onSnapshot(query(collection(db, "content_productions"), orderBy("targetDate", "desc"), limit(500)), (snapshot) => {
          const loaded = snapshot.docs.map(d => d.data() as ContentProduction);
          loaded.sort((a, b) => new Date(b.targetDate).getTime() - new Date(a.targetDate).getTime());
          setContentProductions(loaded);
        }, (error) => handleSyncError("data content_productions", error));

        // KPRs: ordered newest first, limit(500)
        unsubKPRs = onSnapshot(query(collection(db, "kpr_monitorings"), orderBy("updatedAt", "desc"), limit(500)), (snapshot) => {
          const loaded = snapshot.docs.map(d => d.data() as KPRMonitoring);
          loaded.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
          setKprs(loaded);
        }, (error) => handleSyncError("data kpr_monitorings", error));

        // One-time load for static settings (eliminated unnecessary live streams)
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
        // Settings fall back to defaults and localStorage safely
      }
    };

    initializeAndSubscribe();

    return () => {
      isSubscribed = false;
      cleanupListeners();
    };
  }, [currentUser?.id, currentUser?.role]);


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
    persistMutation("user_activity_logs", newLog.id, "set", newLog);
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
    persistMutation("team_members", member.id, "set", updatedMember);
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
      persistMutation("team_members", member.id, "set", updatedMember);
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
    
    const validStatuses: LeadStatus[] = ["Cold Leads", "Warm Leads", "Hot Leads", "Rencana Survei", "Survey", "Negosiasi", "Booking", "Refund", "Closing", "Not Qualified (NQ)"];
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
    persistMutation("leads", newLead.id, "set", newLead);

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
          persistMutation("projects", p.id, "set", updatedP);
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
    persistMutation("leads", updatedLead.id, "set", finalLead);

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
    persistMutation("leads", id, "delete");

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
      persistMutation("leads", l.id, "set", l);
    }
  };

  const bulkUpdateLeads = (updatedLeadsList: Lead[]) => {
    setLeads((prev) =>
      prev.map((l) => {
        const matching = updatedLeadsList.find((update) => update.id === l.id);
        if (matching) {
          const finalLead = { ...matching, updatedAt: new Date().toISOString() };
          persistMutation("leads", l.id, "set", finalLead);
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
          persistMutation("leads", l.id, "set", finalLead);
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
          persistMutation("leads", l.id, "set", finalLead);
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
          persistMutation("leads", l.id, "set", finalLead);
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
      persistMutation("leads", id, "delete");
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
    persistMutation("projects", proj.id, "set", proj);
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
    persistMutation("projects", id, "delete");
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
    persistMutation("projects", proj.id, "set", proj);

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
      persistMutation("activities", updatedAct.id, "set", updatedAct);
    } else {
      const newAct: DailyActivity = {
        ...actData,
        id: "act-" + Date.now(),
      };
      setActivities((prev) => [newAct, ...prev]);
      persistMutation("activities", newAct.id, "set", newAct);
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
      persistMutation("leads", leadId, "set", updatedLeadObj);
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
          diffAvailable += 1;
        }

        const updatedProj = {
          ...p,
          unitAvailable: Math.max(0, p.unitAvailable + diffAvailable),
          unitBooking: Math.max(0, p.unitBooking + diffBooking),
          unitSold: Math.max(0, p.unitSold + diffSold),
        };
        persistMutation("projects", p.id, "set", updatedProj);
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
    persistMutation("team_members", newMember.id, "set", newMember);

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
    persistMutation("team_members", updatedMember.id, "set", updatedMember);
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
          persistMutation("team_members", id, "set", updated);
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
    persistMutation("settings", "daily_targets", "set", newTargets);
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
    persistMutation("settings", "kpi_weights", "set", newWeights);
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
    persistMutation("settings", "attendance_config", "set", newSettings);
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
    } else if (status === "Rencana Survei") {
      eventName = "Schedule";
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
    persistMutation("ad_metrics", id, "set", metric);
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
    persistMutation("ad_metrics", updated.id, "set", finalMetric);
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
    persistMutation("ad_metrics", id, "delete");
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
    persistMutation("settings", "ad_kpi_targets", "set", newTargets);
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
    persistMutation("content_productions", id, "set", cleanUndefined(content));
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
    persistMutation("content_productions", updated.id, "set", cleanUndefined(finalContent));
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
    persistMutation("content_productions", id, "delete");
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
    persistMutation("settings", "content_kpi_targets", "set", newTargets);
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
    persistMutation("kpr_monitorings", id, "set", cleanUndefined(kpr));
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
    persistMutation("kpr_monitorings", updated.id, "set", cleanUndefined(finalKpr));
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
    persistMutation("kpr_monitorings", id, "delete");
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
    
    const updatedLeads = leads.map((lead) => {
      const standard = standardizeSumberLeads(lead.sumberLeads);
      if (standard !== lead.sumberLeads) {
        updatedCount++;
        const finalLead = { ...lead, sumberLeads: standard, updatedAt: new Date().toISOString() };
        persistMutation("leads", lead.id, "set", finalLead);
        return finalLead;
      }
      return lead;
    });

    if (updatedCount > 0) {
      setLeads(updatedLeads);
      localStorage.setItem("best_crm_leads", JSON.stringify(updatedLeads));
      
      addActivityLog(
        currentUser?.id || "system",
        currentUser?.name || "System",
        "Data Cleaning",
        `Membersihkan & merapikan database sumber leads. Total data disesuaikan: ${updatedCount} leads.`
      );
    }
    
    return updatedCount;
  };

  const reconcileLeadStatuses = async (): Promise<{ updatedCount: number; restoredCold: number; restoredWarm: number; restoredHot: number; restoredRencanaSurvei: number; restoredNQ: number; keptSurvey: number }> => {
    let updatedCount = 0;
    let restoredCold = 0;
    let restoredWarm = 0;
    let restoredHot = 0;
    let restoredRencanaSurvei = 0;
    let restoredNQ = 0;
    let keptSurvey = 0;

    const updatedLeads = leads.map((lead) => {
      // Only audit leads currently marked as Survey/Rencana Survei, or leads that have a scheduled surveyDate / planned notes
      const cat = (lead.catatan || "").toLowerCase();
      const hasSurveyDate = Boolean(lead.surveyDate && lead.surveyDate.trim().length > 0 && lead.surveyDate !== "-");
      const hasPlannedSurveyInNotes = cat.includes("rencana survey") || cat.includes("janji survey") || cat.includes("jadwal survey") || cat.includes("mau survey") || cat.includes("siap survey");

      if (lead.status !== "Survey" && lead.status !== "Rencana Survei" && !hasSurveyDate && !hasPlannedSurveyInNotes) {
        return lead;
      }

      // 1. Check if physical survey has ALREADY occurred
      const hasVisitLog = (lead.followUpHistory || []).some((h) => 
        h.type === "visit" || 
        (h.status || "").toLowerCase().includes("selesai survey") || 
        (h.status || "").toLowerCase().includes("sudah survey") || 
        (h.note || "").toLowerCase().includes("[hasil visit]")
      );
      const hasVisitInNotes = cat.includes("[hasil visit]") || cat.includes("sudah survey") || cat.includes("selesai survey");

      if (hasVisitLog || hasVisitInNotes) {
        keptSurvey++;
        if (lead.status !== "Survey") {
          updatedCount++;
          const finalLead: Lead = {
            ...lead,
            status: "Survey",
            updatedAt: new Date().toISOString()
          };
          persistMutation("leads", lead.id, "set", finalLead);
          return finalLead;
        }
        return lead;
      }

      // 2. If lead has an active scheduled surveyDate or planned survey in notes, it is "Rencana Survei" (Appointment)
      if (hasSurveyDate || hasPlannedSurveyInNotes) {
        if (lead.status !== "Rencana Survei") {
          updatedCount++;
          restoredRencanaSurvei++;
          const finalLead: Lead = {
            ...lead,
            status: "Rencana Survei",
            updatedAt: new Date().toISOString()
          };
          persistMutation("leads", lead.id, "set", finalLead);
          return finalLead;
        }
        return lead;
      }

      // 3. Lead was falsely set to Survey without physical visit proof or appointment!
      // Reconstruct authentic status from user history and notes
      const isNQ = cat.includes("bi checking jelek") || cat.includes("blokir") || cat.includes("salah sambung") || cat.includes("tidak berminat") || cat.includes("lokasi kurang cocok");
      const userHist = (lead.followUpHistory || []).filter((h) => h.type !== "system" && h.status && h.status !== "Database Baru");
      const lastUserHist = userHist[userHist.length - 1];

      let targetStatus: LeadStatus = "Cold Leads";
      if (isNQ || (lastUserHist && (lastUserHist.status === "Not Qualified (NQ)" || (lastUserHist.note || "").toLowerCase().includes("reject")))) {
        targetStatus = "Not Qualified (NQ)";
        restoredNQ++;
      } else if (lastUserHist && lastUserHist.status) {
        if (lastUserHist.status === "Hot Leads") {
          targetStatus = "Hot Leads";
          restoredHot++;
        } else if (lastUserHist.status === "Warm Leads") {
          targetStatus = "Warm Leads";
          restoredWarm++;
        } else {
          targetStatus = "Cold Leads";
          restoredCold++;
        }
      } else {
        targetStatus = "Cold Leads";
        restoredCold++;
      }

      if (targetStatus !== lead.status) {
        updatedCount++;
        const finalLead: Lead = {
          ...lead,
          status: targetStatus,
          updatedAt: new Date().toISOString()
        };
        persistMutation("leads", lead.id, "set", finalLead);
        return finalLead;
      }
      return lead;
    });

    if (updatedCount > 0) {
      setLeads(updatedLeads);
      try {
        localStorage.setItem("best_crm_leads", JSON.stringify(updatedLeads));
      } catch {}

      addActivityLog(
        currentUser?.id || "system",
        currentUser?.name || "System",
        "Data Audit & Reconciliation",
        `Sinkronisasi status leads: ${updatedCount} disesuaikan (${restoredCold} Cold, ${restoredWarm} Warm, ${restoredHot} Hot, ${restoredRencanaSurvei} Rencana Survei, ${restoredNQ} NQ). Survei Fisik Terverifikasi: ${keptSurvey}.`
      );
    }

    return { updatedCount, restoredCold, restoredWarm, restoredHot, restoredRencanaSurvei, restoredNQ, keptSurvey };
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
    persistMutation("attendances", newRecord.id, "set", newRecord);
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
        persistMutation("attendances", att.id, "set", updated);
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
      persistMutation("attendances", existingId, "set", updatedRecord);
    } else {
      setAttendances(prev => [leaveRecord, ...prev]);
      persistMutation("attendances", leaveRecord.id, "set", leaveRecord);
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
        syncStatus,
        pendingMutationsCount,
        failedMutationsCount,
        syncNow,
        clearFailed,
        retryFailed,
        lastSyncTime,
        leads,
        activities,
        projects,
        teamMembers,
        activeTeamMembers,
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
        reconcileLeadStatuses,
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
