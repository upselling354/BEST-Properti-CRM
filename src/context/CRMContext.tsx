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

export const CRMProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [leads, setLeads] = useState<Lead[]>(() => {
    const saved = localStorage.getItem("best_crm_leads");
    return saved ? JSON.parse(saved) : initialLeads;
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
    localStorage.setItem("best_crm_team_members", JSON.stringify(teamMembers));
  }, [teamMembers]);

  const [userActivityLogs, setUserActivityLogs] = useState<UserActivityLog[]>([]);

  useEffect(() => {
    localStorage.setItem("best_crm_user_activity_logs", JSON.stringify(userActivityLogs));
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

  // Deduplicate leads to prevent React duplicate key errors (e.g. lead-7)
  useEffect(() => {
    const seen = new Set<string>();
    let hasDuplicate = false;
    for (const l of leads) {
      if (!l || !l.id || seen.has(l.id)) {
        hasDuplicate = true;
        break;
      }
      seen.add(l.id);
    }
    if (hasDuplicate) {
      const cleaned: Lead[] = [];
      const seenClean = new Set<string>();
      for (const l of leads) {
        if (l && l.id && !seenClean.has(l.id)) {
          cleaned.push(l);
          seenClean.add(l.id);
        }
      }
      setLeads(cleaned);
    }
  }, [leads]);

  // Persists state updates to LocalStorage to fulfill durable persistence requirements
  useEffect(() => {
    localStorage.setItem("best_crm_leads", JSON.stringify(leads));
  }, [leads]);

  useEffect(() => {
    localStorage.setItem("best_crm_activities", JSON.stringify(activities));
  }, [activities]);

  useEffect(() => {
    localStorage.setItem("best_crm_projects", JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    localStorage.setItem("best_crm_current_user", JSON.stringify(currentUser));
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

    // References for unsubscribers
    let unsubLeads: (() => void) | undefined;
    let unsubActivities: (() => void) | undefined;
    let unsubProjects: (() => void) | undefined;
    let unsubTeam: (() => void) | undefined;
    let unsubLogs: (() => void) | undefined;
    let unsubAttendance: (() => void) | undefined;
    let unsubTargets: (() => void) | undefined;
    let unsubWeights: (() => void) | undefined;
    let unsubAttendanceConfig: (() => void) | undefined;
    let unsubAdMetrics: (() => void) | undefined;
    let unsubAdKpi: (() => void) | undefined;
    let unsubContentProductions: (() => void) | undefined;
    let unsubContentKpis: (() => void) | undefined;
    let unsubKPRs: (() => void) | undefined;

    const initializeAndSubscribe = async () => {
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
          console.log("Database initialized successfully.");
        }
      } catch (err) {
        console.warn("Auto-seeding skipped or errored:", err);
      }

      const handleSyncError = (tag: string, error: any) => {
        const errStr = String(error?.message || error || "");
        if (errStr.includes("Quota limit exceeded") || errStr.includes("Quota exceeded") || error?.code === "resource-exhausted") {
          setIsQuotaExceeded(true);
          console.warn(`[Offline Mode] Firestore quota limit reached for ${tag}. App continues running on local storage.`);
        } else {
          console.error(`Gagal sinkronisasi ${tag} dari Firebase:`, error);
        }
      };

      if (!isSubscribed) return;

      // Set up listeners. We just map the loaded documents. No auto-seeding here!
      // This ensures that if they are cleared later, they stay empty.
      unsubLeads = onSnapshot(collection(db, "leads"), (snapshot) => {
        const loadedLeads = snapshot.docs.map(d => d.data() as Lead);
        setLeads(loadedLeads);
      }, (error) => handleSyncError("data leads", error));

      unsubActivities = onSnapshot(collection(db, "activities"), (snapshot) => {
        const loadedActivities = snapshot.docs.map(d => d.data() as DailyActivity);
        setActivities(loadedActivities);
      }, (error) => handleSyncError("data activities", error));

      unsubProjects = onSnapshot(collection(db, "projects"), (snapshot) => {
        const loadedProjects = snapshot.docs.map(d => d.data() as PropertyProject);
        setProjects(loadedProjects);
      }, (error) => handleSyncError("data projects", error));

      unsubTeam = onSnapshot(collection(db, "team_members"), (snapshot) => {
        const loadedTeam = snapshot.docs.map(d => d.data() as TeamMember);
        setTeamMembers(loadedTeam);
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

      unsubTargets = onSnapshot(doc(db, "settings", "daily_targets"), async (snapshot) => {
        if (snapshot.exists()) {
          setDailyTargets(snapshot.data());
        } else {
          const defaultTargets = {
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
          };
          await setDoc(doc(db, "settings", "daily_targets"), defaultTargets).catch((e) => handleSyncError("daily_targets setDoc", e));
          setDailyTargets(defaultTargets);
        }
      }, (error) => handleSyncError("settings daily_targets", error));

      unsubWeights = onSnapshot(doc(db, "settings", "kpi_weights"), async (snapshot) => {
        if (snapshot.exists()) {
          setKpiWeights(snapshot.data());
        } else {
          const defaultWeights = {
            waBlast: 0.1,
            postingSosmed: 5,
            liveTiktok: 15,
            calls: 2,
            fuDatabaseLama: 1,
          };
          await setDoc(doc(db, "settings", "kpi_weights"), defaultWeights).catch((e) => handleSyncError("kpi_weights setDoc", e));
          setKpiWeights(defaultWeights);
        }
      }, (error) => handleSyncError("settings kpi_weights", error));

      unsubAttendanceConfig = onSnapshot(doc(db, "settings", "attendance_config"), async (snapshot) => {
        if (snapshot.exists()) {
          setAttendanceSettings(snapshot.data() as { lateThreshold: string });
        } else {
          const defaultConfig = { lateThreshold: "08:30" };
          await setDoc(doc(db, "settings", "attendance_config"), defaultConfig).catch((e) => handleSyncError("attendance_config setDoc", e));
          setAttendanceSettings(defaultConfig);
        }
      }, (error) => handleSyncError("settings attendance_config", error));

      unsubAdMetrics = onSnapshot(collection(db, "ad_metrics"), (snapshot) => {
        const loaded = snapshot.docs.map(d => d.data() as AdMetric);
        loaded.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setAdMetrics(loaded);
      }, (error) => handleSyncError("data ad_metrics", error));

      unsubAdKpi = onSnapshot(doc(db, "settings", "ad_kpi_targets"), async (snapshot) => {
        if (snapshot.exists()) {
          setAdKpiTargets(snapshot.data() as AdKpiTargets);
        } else {
          const defaultKpis: AdKpiTargets = {
            ctr: 1.5,
            cpc: 3000,
            cpl: 45000,
            cpm: 50000,
            cps: 300000,
            cpa: 500000
          };
          await setDoc(doc(db, "settings", "ad_kpi_targets"), defaultKpis).catch((e) => handleSyncError("ad_kpi_targets setDoc", e));
          setAdKpiTargets(defaultKpis);
        }
      }, (error) => handleSyncError("settings ad_kpi_targets", error));

      unsubContentProductions = onSnapshot(collection(db, "content_productions"), (snapshot) => {
        const loaded = snapshot.docs.map(d => d.data() as ContentProduction);
        loaded.sort((a, b) => new Date(b.targetDate).getTime() - new Date(a.targetDate).getTime());
        setContentProductions(loaded);
      }, (error) => handleSyncError("data content_productions", error));

      unsubContentKpis = onSnapshot(doc(db, "settings", "content_kpi_targets"), async (snapshot) => {
        if (snapshot.exists()) {
          setContentKpiTargets(snapshot.data() as ContentKpiTargets);
        } else {
          const defaultKpis: ContentKpiTargets = {
            weeklyReelsTarget: 4,
            weeklyAdsTarget: 3
          };
          await setDoc(doc(db, "settings", "content_kpi_targets"), defaultKpis).catch((e) => handleSyncError("content_kpi_targets setDoc", e));
          setContentKpiTargets(defaultKpis);
        }
      }, (error) => handleSyncError("settings content_kpi_targets", error));

      unsubKPRs = onSnapshot(collection(db, "kpr_monitorings"), (snapshot) => {
        const loaded = snapshot.docs.map(d => d.data() as KPRMonitoring);
        loaded.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
        setKprs(loaded);
      }, (error) => handleSyncError("data kpr_monitorings", error));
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
      if (unsubTargets) unsubTargets();
      if (unsubWeights) unsubWeights();
      if (unsubAttendanceConfig) unsubAttendanceConfig();
      if (unsubAdMetrics) unsubAdMetrics();
      if (unsubAdKpi) unsubAdKpi();
      if (unsubContentProductions) unsubContentProductions();
      if (unsubContentKpis) unsubContentKpis();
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
    setProjects((prev) => prev.map((p) => (p.id === proj.id ? proj : p)));
    setDoc(doc(db, "projects", proj.id), proj).catch(e => console.error(e));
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
    if (saved) return JSON.parse(saved);
    return [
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
        updatedAt: "2026-06-26T18:00:00.000Z"
      }
    ];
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
    localStorage.setItem("best_crm_ad_metrics", JSON.stringify(adMetrics));
  }, [adMetrics]);

  useEffect(() => {
    localStorage.setItem("best_crm_ad_kpi_targets", JSON.stringify(adKpiTargets));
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
    localStorage.setItem("best_crm_content_productions", JSON.stringify(contentProductions));
  }, [contentProductions]);

  useEffect(() => {
    localStorage.setItem("best_crm_content_kpi_targets", JSON.stringify(contentKpiTargets));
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
    localStorage.setItem("best_crm_kprs", JSON.stringify(kprs));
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
    localStorage.setItem("best_crm_attendances", JSON.stringify(attendances));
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
