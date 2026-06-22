import React, { createContext, useContext, useState, useEffect } from "react";
import { Lead, DailyActivity, TeamMember, PropertyProject, UserRole, FollowUpHistory, LeadStatus, UserActivityLog, Attendance } from "../types";
import { initialLeads, initialActivities, initialProjects, initialTeamMembers } from "../dummyData";

interface CRMContextType {
  leads: Lead[];
  activities: DailyActivity[];
  projects: PropertyProject[];
  teamMembers: TeamMember[];
  currentUser: TeamMember | null;
  currentFilterProject: string;
  isDarkMode: boolean;
  notifications: Array<{ id: string; text: string; time: string; read: boolean; type: string }>;
  login: (email: string, password?: string) => { success: boolean; error?: string };
  logout: () => void;
  switchUserRole: (role: UserRole) => void;
  addLead: (lead: Omit<Lead, "id" | "createdAt" | "updatedAt" | "followUpHistory">) => void;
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
  checkIn: (selfieBase64: string, gpsString: string, delayLabel?: "Hadir" | "Terlambat") => void;
  checkOut: (gpsString: string, leadsFollowUp: number, surveyCount: number, bookingCount: number, catatanAktivitas: string) => void;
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
}

const CRMContext = createContext<CRMContextType | undefined>(undefined);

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

  const [userActivityLogs, setUserActivityLogs] = useState<UserActivityLog[]>(() => {
    const saved = localStorage.getItem("best_crm_user_activity_logs");
    if (saved) return JSON.parse(saved);
    return [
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
  });

  useEffect(() => {
    localStorage.setItem("best_crm_user_activity_logs", JSON.stringify(userActivityLogs));
  }, [userActivityLogs]);

  const [currentUser, setCurrentUser] = useState<TeamMember | null>(() => {
    const saved = localStorage.getItem("best_crm_current_user");
    return saved ? JSON.parse(saved) : initialTeamMembers[3]; // Default to Admin/Bambang Sudiro for demo completeness
  });

  const [currentFilterProject, setFilterProject] = useState("All");

  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem("best_crm_dark_mode");
    return saved ? JSON.parse(saved) === "true" : false;
  });

  const [notifications, setNotifications] = useState<Array<{ id: string; text: string; time: string; read: boolean; type: string }>>([
    {
      id: "n-1",
      text: "WhatsApp Meta Lead baru masuk dari Facebook Ads: 'Roni Wijaya'",
      time: "5 menit yang lalu",
      read: false,
      type: "lead",
    },
    {
      id: "n-2",
      text: "Reminder: Lead 'Dewi Lestari' perlu follow up Tahap 6 (Negosiasi) hari ini!",
      time: "2 jam yang lalu",
      read: false,
      type: "reminder",
    },
    {
      id: "n-3",
      text: "Closing dari sales 'Adit Nugroho' terkonfirmasi lunas oleh Finance.",
      time: "1 hari yang lalu",
      read: true,
      type: "closing",
    },
  ]);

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
  };

  // Handle simulations
  const login = (email: string, password?: string): { success: boolean; error?: string } => {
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
    if (password !== undefined && member.password !== password) {
      return { success: false, error: "Kata sandi yang Anda masukkan salah. Hubungi administrator jika Anda lupa." };
    }

    const now = new Date().toISOString();
    const updatedMember = { ...member, lastLogin: now };

    setTeamMembers((prev) => prev.map((m) => (m.id === member.id ? updatedMember : m)));
    setCurrentUser(updatedMember);

    addActivityLog(member.id, member.name, "Login", "Melakukan login sistem via Desktop Web");
    return { success: true };
  };

  const logout = () => {
    if (currentUser) {
      addActivityLog(currentUser.id, currentUser.name, "Logout", "Keluar dari sistem secara manual");
    }
    setCurrentUser(null);
  };

  const switchUserRole = (role: UserRole) => {
    const member = teamMembers.find((m) => m.role === role);
    if (member) {
      const now = new Date().toISOString();
      const updatedMember = { ...member, lastLogin: now };
      
      setTeamMembers((prev) => prev.map((m) => (m.id === member.id ? updatedMember : m)));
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

  const addLead = (newLeadData: Omit<Lead, "id" | "createdAt" | "updatedAt" | "followUpHistory">) => {
    const newLead: Lead = {
      ...newLeadData,
      id: "lead-" + Date.now(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      followUpHistory: [
        {
          id: "hist-" + Date.now(),
          date: new Date().toISOString(),
          stage: newLeadData.followUpStage || 1,
          note: "Lead ditambahkan ke dalam sistem CRM dan ditugaskan kepada Sales.",
          status: "Database Baru",
          type: "system",
          performedBy: currentUser?.name || "System",
        },
      ],
    };

    setLeads((prev) => [newLead, ...prev]);

    // Dispatch real-time notification
    setNotifications((prev) => [
      {
        id: "notif-" + Date.now(),
        text: `Lead baru berhasil dibuat: ${newLead.nama} (${newLead.namaProyek})`,
        time: "Baru saja",
        read: false,
        type: "lead",
      },
      ...prev,
    ]);

    // Update Project stock statistics if the project is being managed in CRM
    setProjects((prevProjects) =>
      prevProjects.map((p) => {
        if (p.name === newLead.namaProyek) {
          if (newLead.status === "Booking") {
            return { ...p, unitBooking: p.unitBooking + 1, unitAvailable: Math.max(0, p.unitAvailable - 1) };
          } else if (newLead.status === "Closing") {
            return { ...p, unitSold: p.unitSold + 1, unitAvailable: Math.max(0, p.unitAvailable - 1) };
          }
        }
        return p;
      })
    );
  };

  const updateLead = (updatedLead: Lead) => {
    const oldLead = leads.find((l) => l.id === updatedLead.id);
    if (oldLead && oldLead.status !== updatedLead.status) {
      handleProjectCountTransition(updatedLead.namaProyek, oldLead.status, updatedLead.status);
    }
    setLeads((prev) =>
      prev.map((l) => (l.id === updatedLead.id ? { ...updatedLead, updatedAt: new Date().toISOString() } : l))
    );
  };

  const deleteLead = (id: string) => {
    const leadToDelete = leads.find((l) => l.id === id);
    setLeads((prev) => prev.filter((l) => l.id !== id));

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
  };

  const bulkUpdateLeads = (updatedLeadsList: Lead[]) => {
    setLeads((prev) =>
      prev.map((l) => {
        const matching = updatedLeadsList.find((update) => update.id === l.id);
        return matching ? { ...matching, updatedAt: new Date().toISOString() } : l;
      })
    );
  };

  const bulkAssignLeads = (leadIds: string[], salesId: string) => {
    setLeads((prev) =>
      prev.map((l) => (leadIds.includes(l.id) ? { ...l, assignedSalesId: salesId, updatedAt: new Date().toISOString() } : l))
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
          if (l.status !== status) {
            handleProjectCountTransition(l.namaProyek, l.status, status);
          }
          return { ...l, status, updatedAt: new Date().toISOString() };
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
      prev.map((l) => (leadIds.includes(l.id) ? { ...l, kategoriLeads: category, updatedAt: new Date().toISOString() } : l))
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
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Bulk Delete Leads",
      `Menghapus ${leadIds.length} leads secara massal dari dalam database`
    );
  };

  const addProject = (proj: PropertyProject) => {
    setProjects((prev) => [...prev, proj]);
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
  };

  const addActivity = (actData: Omit<DailyActivity, "id">) => {
    const dateStr = actData.tanggal;
    const existingIndex = activities.findIndex(
      (a) => a.salesId === actData.salesId && a.tanggal === dateStr
    );

    if (existingIndex > -1) {
      // Overwrite or add harian activity
      setActivities((prev) =>
        prev.map((a, idx) =>
          idx === existingIndex
            ? { ...a, ...actData }
            : a
        )
      );
    } else {
      const newAct: DailyActivity = {
        ...actData,
        id: "act-" + Date.now(),
      };
      setActivities((prev) => [newAct, ...prev]);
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

          // If transitioning to booking/closing, update project quantity counts in context
          if (finalStatus !== l.status) {
            handleProjectCountTransition(l.namaProyek, l.status, finalStatus);
          }

          return {
            ...l,
            status: finalStatus,
            followUpStage: finalStage,
            lastFollowUpDate: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            followUpHistory: updatedHistoryList,
            // Automatically calculate the next follow up window
            nextFollowUpDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // next 24 Hours default
          };
        }
        return l;
      })
    );

    // Create a real notifications indicator
    const leadObj = leads.find((l) => l.id === leadId);
    if (leadObj) {
      // Automatic log with precise timestamp and category for managers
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

        // roll back old status effect on project counts
        if (oldStatus === "Booking") {
          diffBooking -= 1;
          diffAvailable += 1;
        } else if (oldStatus === "Closing") {
          diffSold -= 1;
          diffAvailable += 1;
        }

        // apply new status effect on project counts
        if (newStatus === "Booking") {
          diffBooking += 1;
          diffAvailable -= 1;
        } else if (newStatus === "Closing") {
          diffSold += 1;
          diffAvailable -= 1;
        }

        return {
          ...p,
          unitAvailable: Math.max(0, p.unitAvailable + diffAvailable),
          unitBooking: Math.max(0, p.unitBooking + diffBooking),
          unitSold: Math.max(0, p.unitSold + diffSold),
        };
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

    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Registrasi User baru",
      `Mendaftarkan user baru: ${newMember.name} (Role: ${newMember.role})`
    );

    // Send a real-time notification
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
          return { ...m, isDeleted: true, status: "inactive" as const };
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
    return saved ? JSON.parse(saved) : {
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
  }) => {
    setDailyTargets(newTargets);
    localStorage.setItem("best_crm_daily_targets", JSON.stringify(newTargets));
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
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Update Bobot KPI",
      "Mengubah bobot nilai performa aktivitas sales"
    );
  };

  const [attendances, setAttendances] = useState<Attendance[]>(() => {
    const saved = localStorage.getItem("best_crm_attendances");
    if (saved) return JSON.parse(saved);
    return [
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
  });

  useEffect(() => {
    localStorage.setItem("best_crm_attendances", JSON.stringify(attendances));
  }, [attendances]);

  const checkIn = (selfieBase64: string, gpsString: string, delayLabel?: "Hadir" | "Terlambat") => {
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
      if (hours > 8 || (hours === 8 && minutes > 30)) {
        status = "Terlambat";
      }
    }

    const newRecord: Attendance = {
      id: "att-" + Date.now(),
      salesId: currentUser.id,
      salesName: currentUser.name,
      tanggal: todayStr,
      checkInTime: timeStr,
      checkInGPS: gpsString || "Lokasi tersimpan otomatis (-7.7511, 110.3722)",
      checkInSelfie: selfieBase64 || currentUser.avatar,
      status: status
    };

    setAttendances(prev => [newRecord, ...prev]);
    addActivityLog(
      currentUser.id,
      currentUser.name,
      "Absen Masuk (Check-In)",
      `Melakukan presensi masuk pada pukul ${timeStr} dengan status keaktifan ${status}`
    );
  };

  const checkOut = (gpsString: string, leadsFollowUp: number, surveyCount: number, bookingCount: number, catatanAktivitas: string) => {
    if (!currentUser) return;
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];
    const timeStr = now.toLocaleTimeString("id-ID", { hour12: false });

    setAttendances(prev => prev.map(att => {
      if (att.salesId === currentUser.id && att.tanggal === todayStr) {
        return {
          ...att,
          checkOutTime: timeStr,
          checkOutGPS: gpsString || "Lokasi tersimpan otomatis (-7.7512, 110.3725)",
          leadsFollowUp,
          surveyCount,
          bookingCount,
          catatanAktivitas
        };
      }
      return att;
    }));

    addActivityLog(
      currentUser.id,
      currentUser.name,
      "Absen Pulang (Check-Out)",
      `Melakukan rekap akhir hari: follow-up<sup>${leadsFollowUp}</sup>, survey<sup>${surveyCount}</sup>, booking<sup>${bookingCount}</sup>`
    );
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
      setAttendances(prev => prev.map((att, i) => i === existsIndex ? leaveRecord : att));
    } else {
      setAttendances(prev => [leaveRecord, ...prev]);
    }

    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      `Input Izin/Sakit (${type})`,
      `Mencatat izin ${type} untuk sales ${salesName} pada tanggal ${date}`
    );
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
