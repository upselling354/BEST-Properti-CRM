import React, { useState, useEffect } from "react";
import { 
  Users, 
  UserPlus, 
  Search, 
  Filter, 
  RotateCcw, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Key, 
  Trash2, 
  Edit3, 
  Smartphone, 
  Mail, 
  FileCheck, 
  Clock, 
  ChevronRight, 
  Fingerprint, 
  Eye, 
  EyeOff, 
  Share2, 
  History, 
  Lock, 
  Check, 
  HelpCircle,
  Copy,
  TrendingUp,
  ShieldCheck,
  Undo2
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { TeamMember, UserRole, UserActivityLog } from "../types";
import { motion, AnimatePresence } from "motion/react";

const ALL_PERMISSIONS = [
  "Kelola Leads",
  "Kelola Sales",
  "Kelola Marketing",
  "Kelola Proyek",
  "Kelola User",
  "Melihat Dashboard Owner",
  "Export Data",
  "Import Data"
];

const DEFAULT_PERMISSIONS: Record<UserRole, string[]> = {
  Admin: ["Kelola Leads", "Kelola Sales", "Kelola Marketing", "Kelola Proyek", "Kelola User", "Melihat Dashboard Owner", "Export Data", "Import Data"],
  Owner: ["Kelola Leads", "Kelola Sales", "Kelola Marketing", "Kelola Proyek", "Kelola User", "Melihat Dashboard Owner", "Export Data", "Import Data"],
  Manager: ["Kelola Leads", "Kelola Sales", "Kelola Marketing", "Kelola Proyek", "Export Data", "Import Data"],
  Sales: ["Kelola Leads", "Kelola Sales", "Export Data"],
  Marketing: ["Kelola Leads", "Kelola Marketing", "Export Data"],
  CS: ["Kelola Leads", "Export Data"]
};

export const UserManagementView: React.FC = () => {
  const { currentUser } = useCRM();

  if (currentUser?.role !== "Admin" && currentUser?.role !== "Owner") {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200 dark:border-slate-800 text-center space-y-4 max-w-2xl mx-auto my-12 shadow-lg">
        <div className="w-16 h-16 bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mx-auto">
          <AlertTriangle className="w-8 h-8 animate-pulse" />
        </div>
        <h3 className="text-lg font-bold text-slate-850 dark:text-slate-100">Akses Ditolak (Access Denied)</h3>
        <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
          Mohon maaf, modul **User Management** ini bersistem proteksi tingkat tinggi dan hanya boleh dibuka oleh peran **Super Admin** atau **Owner** saja.
        </p>
        <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-150 dark:border-slate-850 text-[11px] text-slate-500 max-w-md mx-auto animate-none">
          <p className="font-bold text-slate-700 dark:text-slate-400 mb-1 flex items-center justify-center gap-1.5 uppercase tracking-wider">
            <span>Kontak Administrator</span>
          </p>
          Silakan hubungi Super Admin Utama atau Direktur BEST Property untuk mengajukan permohonan hak akses ke area kerja ini.
        </div>
      </div>
    );
  }

  return <UserManagementViewInner />;
};

const UserManagementViewInner: React.FC = () => {
  const {
    teamMembers,
    addTeamMember,
    updateTeamMember,
    deleteTeamMember,
    userActivityLogs,
    addActivityLog,
    currentUser,
    ensureUserActivityLogsLoaded
  } = useCRM();

  useEffect(() => {
    ensureUserActivityLogsLoaded();
  }, [ensureUserActivityLogsLoaded]);

  // Navigation tabs inside User Management
  const [activeTab, setActiveTab] = useState<"users" | "logs">("users");

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<string>("All"); // All, Active, Inactive, SoftDeleted

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Modal states
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  // Loaded user for edit / reset / delete actions
  const [selectedUser, setSelectedUser] = useState<TeamMember | null>(null);

  // Notification notification popups
  const [showToast, setShowToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const triggerToast = (type: "success" | "error", message: string) => {
    setShowToast({ type, message });
    setTimeout(() => setShowToast(null), 3000);
  };

  // Form states - Add New User
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPhone, setNewUserPhone] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>("Sales");
  const [newUserStatus, setNewUserStatus] = useState<"active" | "inactive">("active");
  const [newUserPermissions, setNewUserPermissions] = useState<string[]>(DEFAULT_PERMISSIONS["Sales"]);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newUserTargetCalls, setNewUserTargetCalls] = useState(100);
  const [newUserTargetSurveys, setNewUserTargetSurveys] = useState(15);
  const [newUserTargetClosings, setNewUserTargetClosings] = useState(3);
  const [newUserTargetWhatsappBlast, setNewUserTargetWhatsappBlast] = useState(100);
  const [newUserTargetPostingSosmed, setNewUserTargetPostingSosmed] = useState(10);
  const [newUserPin, setNewUserPin] = useState("");

  // Form states - Edit User
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState<UserRole>("Sales");
  const [editStatus, setEditStatus] = useState<"active" | "inactive">("active");
  const [editPermissions, setEditPermissions] = useState<string[]>([]);
  const [editTargetCalls, setEditTargetCalls] = useState(100);
  const [editTargetSurveys, setEditTargetSurveys] = useState(15);
  const [editTargetClosings, setEditTargetClosings] = useState(3);
  const [editTargetWhatsappBlast, setEditTargetWhatsappBlast] = useState(100);
  const [editTargetPostingSosmed, setEditTargetPostingSosmed] = useState(10);
  const [editPin, setEditPin] = useState("");

  // Reset Password states
  const [newResetPassword, setNewResetPassword] = useState("");
  const [newResetPin, setNewResetPin] = useState("");
  const [showResetNotifier, setShowResetNotifier] = useState(false);
  const [notifierChannel, setNotifierChannel] = useState<"whatsapp" | "email">("whatsapp");

  // Handle Role change in Add form to pre-populate default permissions
  const handleAddRoleChange = (role: UserRole) => {
    setNewUserRole(role);
    setNewUserPermissions(DEFAULT_PERMISSIONS[role] || []);
  };

  // Handle Role change in Edit form to pre-populate default permissions
  const handleEditRoleChange = (role: UserRole) => {
    setEditRole(role);
    setEditPermissions(DEFAULT_PERMISSIONS[role] || []);
  };

  // Toggle single permission checkbox
  const toggleAddPermission = (perm: string) => {
    setNewUserPermissions(prev => 
      prev.includes(perm) ? prev.filter(p => p !== perm) : [...prev, perm]
    );
  };

  const toggleEditPermission = (perm: string) => {
    setEditPermissions(prev => 
      prev.includes(perm) ? prev.filter(p => p !== perm) : [...prev, perm]
    );
  };

  // Submit Add User action
  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim() || !newUserPhone.trim() || !newUserPassword.trim()) {
      triggerToast("error", "Harap isi seluruh kolom wajib yang bertanda bintang (*)");
      return;
    }

    // Check duplicate email
    const duplicate = teamMembers.find(m => m.email.toLowerCase() === newUserEmail.trim().toLowerCase());
    if (duplicate) {
      triggerToast("error", "Akun email tersebut telah digunakan oleh personil lain.");
      return;
    }

    addTeamMember({
      name: newUserName.trim(),
      email: newUserEmail.trim().toLowerCase(),
      phone: newUserPhone.trim(),
      password: newUserPassword,
      pin: newUserPin.trim() || undefined,
      role: newUserRole,
      avatar: `https://images.unsplash.com/photo-${1500000000000 + Math.floor(Math.random() * 900000)}?w=150&auto=format&fit=crop&q=80`,
      assignedProject: "Arcadia Townhouse",
      kpiTarget: {
        calls: Number(newUserTargetCalls) || 0,
        surveys: Number(newUserTargetSurveys) || 0,
        closings: Number(newUserTargetClosings) || 0,
        whatsappBlast: Number(newUserTargetWhatsappBlast) || 0,
        postingSosmed: Number(newUserTargetPostingSosmed) || 0
      },
      status: newUserStatus,
      permissions: newUserPermissions,
      createdAt: new Date().toISOString(),
      lastLogin: "-",
      isDeleted: false
    });

    triggerToast("success", `User baru ${newUserName} berhasil didaftarkan!`);
    setIsAddOpen(false);

    // Reset fields
    setNewUserName("");
    setNewUserEmail("");
    setNewUserPhone("");
    setNewUserPassword("");
    setNewUserPin("");
    setNewUserRole("Sales");
    setNewUserStatus("active");
    setNewUserPermissions(DEFAULT_PERMISSIONS["Sales"]);
    setNewUserTargetCalls(100);
    setNewUserTargetSurveys(15);
    setNewUserTargetClosings(3);
    setNewUserTargetWhatsappBlast(100);
    setNewUserTargetPostingSosmed(10);
  };

  // Open Edit User Modal with existing values
  const handleOpenEdit = (user: TeamMember) => {
    setSelectedUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditPhone(user.phone);
    setEditPin(user.pin || (user.phone ? user.phone.replace(/\D/g, "").slice(-4) || "1234" : "1234"));
    setEditRole(user.role);
    setEditStatus(user.status || "active");
    setEditPermissions(user.permissions || DEFAULT_PERMISSIONS[user.role] || []);
    setEditTargetCalls(user.kpiTarget?.calls ?? 100);
    setEditTargetSurveys(user.kpiTarget?.surveys ?? 15);
    setEditTargetClosings(user.kpiTarget?.closings ?? 3);
    setEditTargetWhatsappBlast(user.kpiTarget?.whatsappBlast ?? 100);
    setEditTargetPostingSosmed(user.kpiTarget?.postingSosmed ?? 10);
    setIsEditOpen(true);
  };

  // Submit Edit User action
  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    if (!editName.trim() || !editEmail.trim() || !editPhone.trim()) {
      triggerToast("error", "Nama, email, dan nomor WhatsApp tidak boleh kosong!");
      return;
    }

    const updated: TeamMember = {
      ...selectedUser,
      name: editName.trim(),
      email: editEmail.trim().toLowerCase(),
      phone: editPhone.trim(),
      pin: editPin.trim() || undefined,
      role: editRole,
      status: editStatus,
      permissions: editPermissions,
      kpiTarget: {
        calls: Number(editTargetCalls) || 0,
        surveys: Number(editTargetSurveys) || 0,
        closings: Number(editTargetClosings) || 0,
        whatsappBlast: Number(editTargetWhatsappBlast) || 0,
        postingSosmed: Number(editTargetPostingSosmed) || 0
      }
    };

    updateTeamMember(updated);
    triggerToast("success", `Profil user ${editName} berhasil diupdate.`);
    setIsEditOpen(false);
    setSelectedUser(null);
  };

  // Quick Account Status Toggle (Active / Inactive) directly from the list page
  const handleToggleStatus = (user: TeamMember) => {
    const nextStatus = (user.status || "active") === "active" ? "inactive" : "active";
    const updated: TeamMember = {
      ...user,
      status: nextStatus
    };
    updateTeamMember(updated);
    triggerToast("success", `Status akun ${user.name} diubah menjadi ${nextStatus === "active" ? "AKTIFF" : "NONAKTIF"}`);
    
    // Add custom activity log
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Status Toggle",
      `Mengubah status akun user ${user.name} menjadi ${nextStatus.toUpperCase()}`
    );
  };

  // Soft Delete confirmations
  const handleOpenDelete = (user: TeamMember) => {
    setSelectedUser(user);
    setIsDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = () => {
    if (!selectedUser) return;
    deleteTeamMember(selectedUser.id, true);
    triggerToast("success", `Akses user ${selectedUser.name} telah dinonaktifkan & dihapus dari list aktif.`);
    setIsDeleteConfirmOpen(false);
    setSelectedUser(null);
  };

  // Restore soft-deleted users
  const handleRestoreUser = (user: TeamMember) => {
    const updated: TeamMember = {
      ...user,
      isDeleted: false,
      status: "active"
    };
    updateTeamMember(updated);
    triggerToast("success", `Akses user ${user.name} berhasil dipulihkan.`);
    
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Ubah Data User",
      `Memulihkan account user: ${user.name}`
    );
  };

  // Clear simulated reset details
  const handleOpenReset = (user: TeamMember) => {
    setSelectedUser(user);
    // Generate a secure mock password
    const vocab = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    let pass = "";
    for (let i = 0; i < 8; i++) pass += vocab.charAt(Math.floor(Math.random() * vocab.length));
    setNewResetPassword(pass);
    setNewResetPin(user.pin || (user.phone ? user.phone.replace(/\D/g, "").slice(-4) || "1234" : "1234"));
    setShowResetNotifier(false);
    setIsResetOpen(true);
  };

  // Submit Password Reset
  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    if (!newResetPassword.trim() || newResetPassword.length < 4) {
      triggerToast("error", "Kata sandi baru minimal memiliki 4 karakter!");
      return;
    }

    const updated: TeamMember = {
      ...selectedUser,
      password: newResetPassword,
      pin: newResetPin.trim() || undefined
    };

    updateTeamMember(updated);
    
    // Log the reset
    addActivityLog(
      currentUser?.id || "system",
      currentUser?.name || "System",
      "Sandi Reset",
      `Me-reset kata sandi untuk akun user: ${selectedUser.name}`
    );

    setShowResetNotifier(true);
  };

  // Copy notification string helper
  const getSimulatedNotificationString = (): string => {
    if (!selectedUser) return "";
    return `Yth. Rekan BEST Property: *${selectedUser.name}* (Role: ${selectedUser.role}).\nAdministrator Anda telah melakukan perubahan/reset kredensial baru untuk akses masuk ke Aplikasi CRM BEST Property:\n\n🔑 *Email*: ${selectedUser.email}\n🔑 *Sandi*: ${newResetPassword}\n🔒 *PIN Cepat (4-Digit)*: ${newResetPin || selectedUser.pin || (selectedUser.phone ? selectedUser.phone.replace(/\D/g, "").slice(-4) || "1234" : "1234")}\n\nSilakan masuk melalui portal web CRM secara aman. Anda juga dapat mengubah PIN privat secara mandiri kapan saja di menu profil akun Anda. Terima kasih!\n_https://bestproperty.co.id/_`;
  };

  const handleCopyNotificationText = () => {
    navigator.clipboard.writeText(getSimulatedNotificationString());
    triggerToast("success", "Template pesan notifikasi berhasil disalin!");
  };

  // Calculate statistics counts
  const isRealUser = (m: TeamMember) => !["user-1", "user-2", "user-3"].includes(m.id);
  const totalCount = teamMembers.filter(m => isRealUser(m) && !m.isDeleted).length;
  const activeCount = teamMembers.filter(m => isRealUser(m) && !m.isDeleted && (m.status || "active") === "active").length;
  const inactiveCount = teamMembers.filter(m => isRealUser(m) && !m.isDeleted && m.status === "inactive").length;
  const deletedCount = teamMembers.filter(m => isRealUser(m) && m.isDeleted).length;

  const roleCounts = teamMembers.reduce((acc, m) => {
    if (!isRealUser(m) || m.isDeleted) return acc;
    acc[m.role] = (acc[m.role] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Filtration logic
  const filteredUsers = teamMembers.filter(u => {
    if (!isRealUser(u)) return false;
    // Soft Delete filter
    if (statusFilter === "SoftDeleted") {
      if (!u.isDeleted) return false;
    } else {
      if (u.isDeleted) return false;
      if (statusFilter !== "All" && (u.status || "active") !== statusFilter.toLowerCase()) return false;
    }

    // Role Filter
    if (roleFilter !== "All" && u.role !== roleFilter) return false;

    // Search query matches (name, email, phone)
    const matchQuery = searchQuery.toLowerCase().trim();
    if (matchQuery) {
      const matchName = u.name.toLowerCase().includes(matchQuery);
      const matchEmail = u.email.toLowerCase().includes(matchQuery);
      const matchPhone = u.phone.includes(matchQuery);
      const matchRole = u.role.toLowerCase().includes(matchQuery);
      if (!matchName && !matchEmail && !matchPhone && !matchRole) return false;
    }

    return true;
  });

  // Pagination bounds
  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage) || 1;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const paginatedUsers = filteredUsers.slice(indexOfFirstItem, indexOfLastItem);

  const formatTimestamp = (dateString?: string) => {
    if (!dateString || dateString === "-") return "-";
    try {
      const d = new Date(dateString);
      if (isNaN(d.getTime())) return dateString;
      return d.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric"
      }) + " - " + d.toLocaleTimeString("id", { hour: '2-digit', minute: '2-digit' });
    } catch {
      return dateString;
    }
  };

  return (
    <div className="space-y-6" id="user-management-view">
      {/* 10. STATISTICS BENCHMARK BOARD */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Users */}
        <motion.div 
          whileHover={{ y: -2 }}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between"
        >
          <div className="space-y-1">
            <span className="text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider text-[10px]">Total Personil Aktif</span>
            <h3 className="text-2xl font-extrabold text-slate-800 dark:text-slate-50">{totalCount}</h3>
            <p className="text-[10px] text-emerald-500 font-bold flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Memiliki Akses CRM</span>
            </p>
          </div>
          <div className="p-3 bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 rounded-xl">
            <Users className="w-6 h-6" />
          </div>
        </motion.div>

        {/* Card 2: Active Accounts */}
        <motion.div 
          whileHover={{ y: -2 }}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between"
        >
          <div className="space-y-1">
            <span className="text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider text-[10px]">Akun Aktif</span>
            <h3 className="text-2xl font-extrabold text-slate-800 dark:text-slate-50">{activeCount}</h3>
            <p className="text-[10px] text-blue-500 font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
              <span>Dapat Login</span>
            </p>
          </div>
          <div className="p-3 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </motion.div>

        {/* Card 3: Inactive Accounts */}
        <motion.div 
          whileHover={{ y: -2 }}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between"
        >
          <div className="space-y-1">
            <span className="text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider text-[10px]">Dinonaktifkan</span>
            <h3 className="text-2xl font-extrabold text-slate-800 dark:text-slate-50">{inactiveCount}</h3>
            <p className="text-[10px] text-orange-500 font-bold flex items-center gap-0.5">
              <span>Sandi ditangguhkan</span>
            </p>
          </div>
          <div className="p-3 bg-orange-100 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 rounded-xl">
            <XCircle className="w-6 h-6" />
          </div>
        </motion.div>

        {/* Card 4: Soft Deleted Users */}
        <motion.div 
          whileHover={{ y: -2 }}
          className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between"
        >
          <div className="space-y-1">
            <span className="text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider text-[10px]">Terhapus (Soft Delete)</span>
            <h3 className="text-2xl font-extrabold text-slate-800 dark:text-slate-50">{deletedCount}</h3>
            <button 
              type="button" 
              onClick={() => setStatusFilter("SoftDeleted")}
              className="text-[10px] text-blue-600 hover:underline font-bold block"
            >
              Lihat User Terhapus &rarr;
            </button>
          </div>
          <div className="p-3 bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded-xl">
            <Trash2 className="w-6 h-6" />
          </div>
        </motion.div>
      </div>

      {/* Role allocation visualization bar breakdown */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
        <h4 className="text-[11px] font-extrabold text-slate-400 uppercase tracking-widest flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-orange-500" />
          <span>Statistik Persebaran Peran (Role Assignment)</span>
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {(["Owner", "Admin", "Manager", "Sales", "Marketing", "CS"] as const).map(role => {
            const count = roleCounts[role] || 0;
            const pct = totalCount > 0 ? (count / totalCount) * 100 : 0;
            return (
              <div key={role} className="bg-slate-50 dark:bg-slate-950/60 rounded-xl p-2.5 border border-slate-200/40 dark:border-slate-850">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-slate-650 dark:text-slate-300">{role === "CS" ? "Customer Service" : role}</span>
                  <span className="font-bold text-blue-600 dark:text-blue-450">{count}</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
                  <div 
                    className={`h-full rounded-full ${
                      role === "Admin" || role === "Owner" ? "bg-red-500" :
                      role === "Manager" ? "bg-purple-500" :
                      role === "Sales" ? "bg-blue-500" :
                      role === "Marketing" ? "bg-orange-500" : "bg-teal-500"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Primary Container with Navigation and Filter controls */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Navigation Tabs Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50/50 dark:bg-slate-950/20 border-b border-slate-150 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setActiveTab("users")}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === "users"
                  ? "bg-blue-800 text-white shadow-md shadow-blue-900/10"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 hover:bg-slate-100/50 dark:hover:bg-slate-800/40"
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Daftar Akses Personil</span>
            </button>
            <button
              onClick={() => setActiveTab("logs")}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === "logs"
                  ? "bg-blue-800 text-white shadow-md shadow-blue-900/10"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 hover:bg-slate-100/50 dark:hover:bg-slate-800/40"
              }`}
            >
              <History className="w-4 h-4 text-orange-500" />
              <span>User Activity Logs</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === "users" && (
              <button
                type="button"
                onClick={() => setIsAddOpen(true)}
                className="px-3.5 py-2 bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm hover:shadow transition-all cursor-pointer"
                id="btn-add-member"
              >
                <UserPlus className="w-3.5 h-3.5 text-orange-400" />
                <span>Tambah User Baru</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab 1: User Directory */}
        {activeTab === "users" && (
          <div className="p-6 space-y-4">
            {/* Filter and Search Controls */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Search String */}
              <div className="md:col-span-5 relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                  <Search className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="Cari user (Nama, Email, Telepon, Role)..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                />
              </div>

              {/* Role Select Filter */}
              <div className="md:col-span-3 flex items-center gap-2">
                <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="All">Semua Role</option>
                  <option value="Admin">Super Admin</option>
                  <option value="Owner">Owner</option>
                  <option value="Manager">Manager</option>
                  <option value="Sales">Sales</option>
                  <option value="Marketing">Marketing</option>
                  <option value="CS">Customer Service</option>
                </select>
              </div>

              {/* Status Select Filter */}
              <div className="md:col-span-3 flex items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="All">Semua Status Akun</option>
                  <option value="Active">Akun Aktif</option>
                  <option value="Inactive">Akun Nonaktif</option>
                  <option value="SoftDeleted">Terhapus (Soft Delete)</option>
                </select>
              </div>

              {/* Clear filters trigger */}
              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setRoleFilter("All");
                    setStatusFilter("All");
                    setCurrentPage(1);
                  }}
                  title="Reset Filter"
                  className="p-2 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Main Table List */}
            <div className="overflow-x-auto border border-slate-200/60 dark:border-slate-850 rounded-2xl">
              <table className="w-full text-left border-collapse table-auto">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 text-[10px] uppercase font-bold tracking-wider text-slate-450 dark:text-slate-400 border-b border-slate-150 dark:border-slate-850">
                    <th className="px-5 py-3">Nama Lengkap & Atribut</th>
                    <th className="px-5 py-3">Kontak Kredensial</th>
                    <th className="px-5 py-3">Role Sistem</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Last Login</th>
                    <th className="px-5 py-3 text-right">Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150 dark:divide-slate-850">
                  {paginatedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-12 px-4 space-y-2">
                        <AlertTriangle className="w-8 h-8 text-orange-400 mx-auto" />
                        <h4 className="font-bold text-slate-700 dark:text-slate-300">Tidak ada data user ditemukan</h4>
                        <p className="text-xs text-slate-400">Silakan sesuaikan filter pencarian atau buat user baru.</p>
                      </td>
                    </tr>
                  ) : (
                    paginatedUsers.map((user) => {
                      const isActive = (user.status || "active") === "active";
                      const isDeleted = user.isDeleted;
                      return (
                        <tr 
                          key={user.id}
                          className="hover:bg-slate-50/50 dark:hover:bg-slate-950/25 transition-colors text-xs text-slate-750 dark:text-slate-200 font-medium"
                        >
                          {/* Nama */}
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-3">
                              <img 
                                src={user.avatar} 
                                alt={user.name} 
                                referrerPolicy="no-referrer"
                                className={`w-8.5 h-8.5 rounded-full object-cover border border-slate-200 dark:border-slate-850 ${isDeleted ? "grayscale opacity-50" : ""}`}
                              />
                              <div>
                                <h4 className="font-bold text-slate-800 dark:text-slate-100 text-xs flex items-center gap-1.5">
                                  <span>{user.name}</span>
                                  {isDeleted && (
                                    <span className="text-[8px] bg-red-100 dark:bg-red-950/40 text-red-700 dark:text-red-400 px-1 py-0.2 rounded uppercase tracking-wider font-extrabold font-mono">
                                      Soft-Deleted
                                    </span>
                                  )}
                                </h4>
                                <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                                  <span>ID: {user.id}</span>
                                  <span>&bull;</span>
                                  <span>Dibuat: {formatTimestamp(user.createdAt || "2026-01-10T08:00:00Z").split(" - ")[0]}</span>
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Email & Phone */}
                          <td className="px-5 py-3 space-y-1">
                            <div className="flex items-center gap-1.5 text-slate-650 dark:text-slate-305">
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              <span className="font-mono text-[11px] font-semibold">{user.email}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-slate-500">
                              <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                              <span>{user.phone || "-"}</span>
                            </div>
                            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold flex-wrap">
                              <Key className="w-3 h-3 text-amber-500 shrink-0" />
                              <span className="text-amber-600 dark:text-amber-400">PIN: {user.pin || (user.phone ? user.phone.replace(/\D/g, "").slice(-4) || "1234" : "1234")}</span>
                              {user.pin ? (
                                <span className="text-[8.5px] px-1.5 py-0.2 rounded font-sans font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">Privat</span>
                              ) : (
                                <span className="text-[8.5px] px-1.5 py-0.2 rounded font-sans font-medium bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700">Default WA</span>
                              )}
                            </div>
                          </td>

                          {/* Role */}
                          <td className="px-5 py-3">
                            <span className={`text-[10px] uppercase font-extrabold tracking-wider px-2 py-0.5 rounded border ${
                              user.role === "Admin" || user.role === "Owner" ? "bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border-red-200/50 dark:border-red-900/30" :
                              user.role === "Manager" ? "bg-purple-50 dark:bg-purple-950/20 text-purple-600 dark:text-purple-400 border-purple-200/50 dark:border-purple-900/30" :
                              user.role === "Sales" ? "bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 border-blue-200/50 dark:border-blue-900/30" :
                              user.role === "Marketing" ? "bg-orange-50 dark:bg-orange-950/20 text-orange-600 dark:text-orange-400 border-orange-200/50 dark:border-orange-900/30" :
                              "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-200/50 dark:border-emerald-900/30"
                            }`}>
                              {user.role === "Admin" ? "Super Admin" : user.role === "CS" ? "Customer Service" : user.role}
                            </span>
                          </td>

                          {/* Status */}
                          <td className="px-5 py-3">
                            {isDeleted ? (
                              <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Disuspend</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(user)}
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-all flex items-center gap-1 cursor-pointer ${
                                  isActive 
                                    ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-900/40 hover:bg-emerald-100/50" 
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700 hover:bg-slate-200/50"
                                }`}
                                title="Klik untuk mengubah status"
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${isActive ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`}></span>
                                <span>{isActive ? "Aktif" : "Nonaktif"}</span>
                              </button>
                            )}
                          </td>

                          {/* Last Login */}
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-1.5 text-slate-500">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="font-mono text-[10px] whitespace-nowrap">{formatTimestamp(user.lastLogin || "-")}</span>
                            </div>
                          </td>

                          {/* Quick Actions */}
                          <td className="px-5 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {isDeleted ? (
                                <button
                                  type="button"
                                  onClick={() => handleRestoreUser(user)}
                                  className="p-1.5 text-sky-500 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/30 rounded-lg border border-sky-200/50 dark:border-sky-900/35 flex items-center gap-1 text-[10px] font-bold cursor-pointer"
                                  title="Pulihkan Akun"
                                >
                                  <Undo2 className="w-3.5 h-3.5" />
                                  <span>Pulihkan</span>
                                </button>
                              ) : (
                                <>
                                  {/* Reset Password */}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReset(user)}
                                    className="p-1.5 text-amber-600 hover:text-orange-500 hover:bg-amber-100/40 rounded-lg cursor-pointer"
                                    title="Reset Password"
                                  >
                                    <Key className="w-4 h-4" />
                                  </button>

                                  {/* Edit */}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(user)}
                                    className="p-1.5 text-blue-600 hover:text-blue-500 hover:bg-blue-100/40 rounded-lg cursor-pointer"
                                    title="Edit User"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>

                                  {/* Soft-Delete */}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDelete(user)}
                                    className="p-1.5 text-red-600 hover:text-red-500 hover:bg-red-100/45 rounded-lg cursor-pointer animate-none"
                                    title="Soft Delete User"
                                    disabled={user.id === "user-4"} // Protect Super Admin Bambang
                                  >
                                    <Trash2 className={`w-4 h-4 ${user.id === "user-4" ? "opacity-35" : ""}`} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {filteredUsers.length > 0 && (
              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                  Menampilkan {indexOfFirstItem + 1} s/d {Math.min(indexOfLastItem, filteredUsers.length)} dari {filteredUsers.length} user
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 disabled:opacity-40 text-xs font-bold rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                  >
                    Sebelumnya
                  </button>
                  <span className="text-xs font-bold px-3 text-slate-600 dark:text-slate-350 bg-slate-100 dark:bg-slate-800 py-1.5 rounded-lg">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 disabled:opacity-40 text-xs font-bold rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
                  >
                    Selanjutnya
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Activity Logs */}
        {activeTab === "logs" && (
          <div className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-slate-800 dark:text-slate-50">Audit Trail & Log Aktivitas Sistem</h3>
                <p className="text-xs text-slate-400 mt-0.5">Riwayat login, perubahan set data, dan reset password real-time.</p>
              </div>

              {/* Quick Search Action */}
              <div className="relative w-full sm:w-72">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <Search className="w-3.5 h-3.5" />
                </span>
                <input
                  type="text"
                  placeholder="Cari aktivitas..."
                  className="w-full pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none"
                  onChange={(e) => {
                    // search logic can filter log strings directly
                    setSearchQuery(e.target.value);
                  }}
                  value={searchQuery}
                />
              </div>
            </div>

            {/* Logs Table with elegant code indicators */}
            <div className="border border-slate-200/60 dark:border-slate-850 rounded-2xl overflow-hidden font-sans">
              <table className="w-full text-left border-collapse table-auto">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 text-[10px] uppercase font-bold tracking-wider text-slate-450 dark:text-slate-400 border-b border-slate-150 dark:border-slate-850">
                    <th className="px-5 py-3">User Terkait</th>
                    <th className="px-5 py-3">Aksi / Event</th>
                    <th className="px-5 py-3">Detail Aktivitas</th>
                    <th className="px-5 py-3">Timestamp Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150 dark:divide-slate-850 font-medium text-xs text-slate-700 dark:text-slate-300">
                  {userActivityLogs
                    .filter(log => {
                      if (!searchQuery) return true;
                      const q = searchQuery.toLowerCase();
                      return (
                        log.userName.toLowerCase().includes(q) ||
                        log.action.toLowerCase().includes(q) ||
                        log.details.toLowerCase().includes(q)
                      );
                    })
                    .map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-950/20 transition-colors">
                        <td className="px-5 py-3">
                          <strong className="text-slate-800 dark:text-slate-200 block text-xs">{log.userName}</strong>
                          <span className="text-[10px] text-slate-400">ID: {log.userId}</span>
                        </td>
                        <td className="px-5 py-3">
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded border uppercase tracking-wider font-mono ${
                            log.action === "Login" ? "bg-emerald-55/15 text-emerald-600 dark:text-emerald-450 border-emerald-500/20" :
                            log.action === "Logout" ? "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400" :
                            log.action === "Hapus User" ? "bg-red-55/15 text-red-650 dark:text-red-400 border-red-500/20" :
                            "bg-blue-55/15 text-blue-605 dark:text-blue-400 border-blue-500/20"
                          }`}>
                            {log.action}
                          </span>
                        </td>
                        <td className="px-5 py-3 font-semibold text-slate-650 dark:text-slate-300">
                          {log.details}
                        </td>
                        <td className="px-5 py-3 text-slate-400 font-mono text-[10px]">
                          {formatTimestamp(log.timestamp)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ==================== AISTUDIO POPUPS & MODALS ==================== */}

      {/* 2. ADD USER SLIDEOVER MODAL */}
      {isAddOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800/80 mb-6 font-sans">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-orange-500" />
                  <span>Daftarkan Akun User Baru</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Tambahkan kredensial untuk agen marketing, sales, atau supervisor pro.</p>
              </div>
              <button 
                onClick={() => setIsAddOpen(false)}
                className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              >
                &times;
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Nama Lengkap */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Nama Lengkap User *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Andi Wijaya"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none"
                  />
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Email Utama (Kredensial) *</label>
                  <input
                    type="email"
                    required
                    placeholder="andi@bestproperty.com"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none"
                  />
                </div>

                {/* Nomor WhasApp */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Nomor WhatsApp *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: 62812345678"
                    value={newUserPhone}
                    onChange={(e) => setNewUserPhone(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none"
                  />
                </div>

                {/* Password input */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Kata Sandi Akses *</label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      required
                      placeholder="Masukkan password baru"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      className="w-full p-2.5 pr-10 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-650"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Select Role */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Pilih Role Akses Utama</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => handleAddRoleChange(e.target.value as UserRole)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none"
                  >
                    <option value="Admin">Super Admin</option>
                    <option value="Owner">Owner</option>
                    <option value="Manager">Manager</option>
                    <option value="Sales">Sales</option>
                    <option value="Marketing">Marketing</option>
                    <option value="CS">Customer Service (CS)</option>
                  </select>
                </div>

                {/* Select Status */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Status Akun</label>
                  <select
                    value={newUserStatus}
                    onChange={(e) => setNewUserStatus(e.target.value as "active" | "inactive")}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none"
                  >
                    <option value="active">Aktif (Bisa Login)</option>
                    <option value="inactive">Nonaktif (Sandi Ditangguhkan)</option>
                  </select>
                </div>

                {/* 4 Digit PIN Cepat (Opsional) */}
                <div className="space-y-1.5 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-amber-500" />
                      <span>PIN Cepat 4-Digit (Opsional)</span>
                    </label>
                    <span className="text-[10px] text-slate-400">Default: 4 digit nomor WA</span>
                  </div>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="Kosongkan jika ingin default 4 digit no. WA"
                    value={newUserPin}
                    onChange={(e) => setNewUserPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono tracking-widest font-bold"
                  />
                </div>
              </div>

              {/* Individual KPI Targets for New User */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span>Target KPI Individu Bulanan Baru</span>
                  <span className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider">Tentukan target volume awal</span>
                </h4>
                
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {/* Target Closing */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Target Closing (Unit)</label>
                    <input
                      type="number"
                      min="0"
                      value={newUserTargetClosings}
                      onChange={(e) => setNewUserTargetClosings(Number(e.target.value))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Target Survey */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Target Survey (Kunjungan)</label>
                    <input
                      type="number"
                      min="0"
                      value={newUserTargetSurveys}
                      onChange={(e) => setNewUserTargetSurveys(Number(e.target.value))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Target Calls */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Target Calls / Follow-Up</label>
                    <input
                      type="number"
                      min="0"
                      value={newUserTargetCalls}
                      onChange={(e) => setNewUserTargetCalls(Number(e.target.value))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Target WA Blast */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Target WA Blast</label>
                    <input
                      type="number"
                      min="0"
                      value={newUserTargetWhatsappBlast}
                      onChange={(e) => setNewUserTargetWhatsappBlast(Number(e.target.value))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Target Posting Sosmed */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Target Posting Sosmed</label>
                    <input
                      type="number"
                      min="0"
                      value={newUserTargetPostingSosmed}
                      onChange={(e) => setNewUserTargetPostingSosmed(Number(e.target.value))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* 6. PERMISSIONS & PRIVILEGE MANAGERS */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-805 space-y-3">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span>6. Hak Akses (Permissions Privilege)</span>
                  <span className="text-[10px] text-orange-500 uppercase font-bold tracking-wider">Auto-fill berdasarkan role preset</span>
                </h4>
                
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {ALL_PERMISSIONS.map((perm) => {
                    const isChecked = newUserPermissions.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => toggleAddPermission(perm)}
                        className={`p-2.5 border text-left rounded-xl text-[10px] sm:text-[11px] font-bold flex items-center gap-2 transition-all cursor-pointer ${
                          isChecked 
                            ? "bg-blue-50 border-blue-600 text-blue-700 dark:bg-blue-950/20 dark:border-blue-700 dark:text-blue-400" 
                            : "bg-slate-50 border-slate-200 text-slate-500 dark:bg-slate-950 dark:border-slate-800 hover:bg-slate-100"
                        }`}
                      >
                        <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                          isChecked ? "bg-blue-600 border-blue-600 text-white" : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        }`}>
                          {isChecked && <Check className="w-2.5 h-2.5" />}
                        </div>
                        <span className="truncate">{perm}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800 mt-6">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold rounded-xl transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-805 hover:bg-blue-900 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-1 cursor-pointer"
                >
                  <FileCheck className="w-4 h-4 text-orange-400 animate-none" />
                  <span>Daftarkan & Simpan</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* 3. EDIT USER MODAL */}
      {isEditOpen && selectedUser && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-6">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-blue-600 animate-none" />
                  <span>Edit Data Kredensial User</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">Ubah role, email, informasi WhatsApp, atau privilege hak akses.</p>
              </div>
              <button 
                onClick={() => setIsEditOpen(false)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-pointer"
              >
                &times;
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Nama Lengkap */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Nama Lengkap User *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none"
                  />
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Alamat Email *</label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none"
                  />
                </div>

                {/* Nomor WhasApp */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Nomor WhatsApp *</label>
                  <input
                    type="text"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none"
                  />
                </div>

                {/* Status Toggle */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Status Akun</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as "active" | "inactive")}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none"
                  >
                    <option value="active">Aktif (Dapat Login)</option>
                    <option value="inactive">Nonaktif (Banned / Ditangguhkan)</option>
                  </select>
                </div>

                {/* Role */}
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400">Ubah Role Utama</label>
                  <select
                    value={editRole}
                    onChange={(e) => handleEditRoleChange(e.target.value as UserRole)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none"
                  >
                    <option value="Admin">Super Admin</option>
                    <option value="Owner">Owner</option>
                    <option value="Manager">Manager</option>
                    <option value="Sales">Sales</option>
                    <option value="Marketing">Marketing</option>
                    <option value="CS">Customer Service (CS)</option>
                  </select>
                </div>

                {/* 4 Digit PIN Cepat */}
                <div className="space-y-1.5 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-amber-500" />
                      <span>PIN Cepat Privat (4 Digit Angka)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const cleanDigits = (editPhone || "").replace(/\D/g, "");
                        setEditPin(cleanDigits.length >= 4 ? cleanDigits.slice(-4) : "1234");
                      }}
                      className="text-[10.5px] text-orange-600 dark:text-orange-400 hover:underline font-semibold cursor-pointer"
                    >
                      Reset ke 4 Digit No. WA
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="Contoh: 1234"
                    value={editPin}
                    onChange={(e) => setEditPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono tracking-widest font-black text-slate-800 dark:text-slate-100"
                  />
                  <p className="text-[10px] text-slate-400">
                    PIN 4 digit privat yang dipakai oleh user ini saat login cepat. User juga dapat menggantinya secara mandiri kapan saja di area profil Topbar.
                  </p>
                </div>
              </div>

              {/* Individual KPI Targets */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <h4 className="text-xs font-bold text-slate-850 dark:text-slate-200 flex items-center justify-between">
                  <span>Target KPI Individu Bulanan (Periode Berjalan)</span>
                  <span className="text-[9px] text-emerald-600 font-bold uppercase tracking-wider">Menentukan akurasi grafik pencapaian</span>
                </h4>
                
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {/* Target Closing */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Target Closing (Unit)</label>
                    <input
                      type="number"
                      min="0"
                      value={editTargetClosings}
                      onChange={(e) => setEditTargetClosings(Number(e.target.value))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Target Survey */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Target Survey (Kunjungan)</label>
                    <input
                      type="number"
                      min="0"
                      value={editTargetSurveys}
                      onChange={(e) => setEditTargetSurveys(Number(e.target.value))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Target Calls */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Target Calls / Follow-Up</label>
                    <input
                      type="number"
                      min="0"
                      value={editTargetCalls}
                      onChange={(e) => setEditTargetCalls(Number(e.target.value))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Target WA Blast */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Target WA Blast</label>
                    <input
                      type="number"
                      min="0"
                      value={editTargetWhatsappBlast}
                      onChange={(e) => setEditTargetWhatsappBlast(Number(e.target.value))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono"
                    />
                  </div>

                  {/* Target Posting Sosmed */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Target Posting Sosmed</label>
                    <input
                      type="number"
                      min="0"
                      value={editTargetPostingSosmed}
                      onChange={(e) => setEditTargetPostingSosmed(Number(e.target.value))}
                      className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs rounded-xl focus:outline-none font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Permissions */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <h4 className="text-xs font-bold text-slate-850 dark:text-slate-200 flex items-center justify-between">
                  <span>Sesuaikan Hak Akses (Custom Override)</span>
                  <span className="text-[9px] text-blue-600 font-bold uppercase tracking-wider">Menentukan visibilitas menu</span>
                </h4>
                
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {ALL_PERMISSIONS.map((perm) => {
                    const isChecked = editPermissions.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => toggleEditPermission(perm)}
                        className={`p-2.5 border text-left rounded-xl text-[10px] sm:text-[11px] font-bold flex items-center gap-2 transition-all cursor-pointer ${
                          isChecked 
                            ? "bg-blue-50 border-blue-600 text-blue-700 dark:bg-blue-950/20 dark:border-blue-700 dark:text-blue-400" 
                            : "bg-slate-50 border-slate-200 text-slate-500 dark:bg-slate-950 dark:border-slate-800 hover:bg-slate-100"
                        }`}
                      >
                        <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                          isChecked ? "bg-blue-600 border-blue-600 text-white" : "border-slate-300 dark:border-slate-700 bg-white"
                        }`}>
                          {isChecked && <Check className="w-2.5 h-2.5" />}
                        </div>
                        <span className="truncate">{perm}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800 mt-6 col-span-2">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(false)}
                  className="px-4 py-2.5 border border-slate-200 dark:border-slate-805 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-teal-400 animate-none" />
                  <span>Update & Simpan</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* 8. RESET PASSWORD FLOW DIALOG */}
      {isResetOpen && selectedUser && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-5">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <Key className="w-5 h-5 text-amber-500 shrink-0" />
                <span>Reset Password & Kirim Notifikasi</span>
              </h3>
              <button onClick={() => setIsResetOpen(false)} className="p-1 rounded bg-slate-50 dark:bg-slate-800 text-slate-400 cursor-pointer">&times;</button>
            </div>

            {!showResetNotifier ? (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-150 dark:border-slate-850 text-xs space-y-1.5">
                  <p className="text-slate-450 uppercase tracking-widest font-bold">User Terpilih</p>
                  <p className="font-extrabold text-slate-800 dark:text-slate-100 text-sm">{selectedUser.name}</p>
                  <p className="text-slate-500">Email Utama: <strong className="font-mono text-blue-650 dark:text-blue-400">{selectedUser.email}</strong></p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Ketik Kata Sandi Baru *</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      placeholder="Masukkan password kustom baru"
                      value={newResetPassword}
                      onChange={(e) => setNewResetPassword(e.target.value)}
                      className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const vocab = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
                        let pass = "";
                        for (let i = 0; i < 8; i++) pass += vocab.charAt(Math.floor(Math.random() * vocab.length));
                        setNewResetPassword(pass);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-blue-600 dark:text-blue-400 underline"
                      title="Generate Sandi Random"
                    >
                      Acak Sandi
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400">Password disarankan minimal 4 karakter kombinasi huruf & angka.</p>
                </div>

                {/* 4 Digit PIN Login Cepat */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">4 Digit PIN Login Cepat</label>
                    <button
                      type="button"
                      onClick={() => {
                        const cleanDigits = (selectedUser.phone || "").replace(/\D/g, "");
                        setNewResetPin(cleanDigits.length >= 4 ? cleanDigits.slice(-4) : "1234");
                      }}
                      className="text-[10px] text-orange-600 dark:text-orange-400 font-bold hover:underline cursor-pointer"
                    >
                      Reset ke No. WA
                    </button>
                  </div>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="4 digit angka"
                    value={newResetPin}
                    onChange={(e) => setNewResetPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold tracking-widest rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <p className="text-[10px] text-slate-400">PIN 4-digit yang dipakai sales untuk login cepat.</p>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800 mt-5">
                  <button
                    type="button"
                    onClick={() => setIsResetOpen(false)}
                    className="px-4 py-2 border border-slate-200 dark:border-slate-800 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl shadow-sm cursor-pointer"
                  >
                    Reset & Ganti Sandi
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-5 animate-scale-up">
                {/* 8. INSTANT NOTIF TEMPLATES WITH INTERACTION */}
                <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-900/30 text-emerald-800 dark:text-emerald-400 rounded-2xl flex items-start gap-2.5 text-xs font-semibold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <strong className="block text-emerald-850">Reset Sandi Sukses!</strong>
                    <span>Sandi berhasil diupdate. Silakan kirimkan notifikasi kredensial kredensial baru di bawah ini:</span>
                  </div>
                </div>

                {/* Select Notifier Channel */}
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Pilih Platform Distribusi Notifikasi</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setNotifierChannel("whatsapp")}
                      className={`py-2 text-center text-xs font-bold border rounded-xl transition-all cursor-pointer ${
                        notifierChannel === "whatsapp" 
                          ? "bg-teal-500 border-teal-500 text-white shadow" 
                          : "bg-slate-50 text-slate-650 border-slate-200"
                      }`}
                    >
                      WhatsApp blast
                    </button>
                    <button
                      onClick={() => setNotifierChannel("email")}
                      className={`py-2 text-center text-xs font-bold border rounded-xl transition-all cursor-pointer ${
                        notifierChannel === "email" 
                          ? "bg-blue-600 border-blue-600 text-white shadow" 
                          : "bg-slate-50 text-slate-650 border-slate-200"
                      }`}
                    >
                      Email Utama
                    </button>
                  </div>
                </div>

                {/* Rich Notification Template Box */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Template Pesan Notifikasi</span>
                    <button 
                      onClick={handleCopyNotificationText}
                      className="text-xs text-blue-600 hover:underline flex items-center gap-1 font-bold cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Kredensial</span>
                    </button>
                  </div>
                  <pre className="w-full p-4 bg-slate-950 text-emerald-400 text-[11px] font-mono rounded-xl overflow-x-auto whitespace-pre-wrap leading-relaxed border border-slate-800 select-all">
                    {getSimulatedNotificationString()}
                  </pre>
                </div>

                {/* Simulated Notification Actions */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 font-bold block">
                    Kirim pesan ke: <span className="font-mono">{selectedUser.phone}</span>
                  </span>
                  
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        // Open WhatsApp simulator or mock alert
                        triggerToast("success", `Notifikasi berhasil diproduksi & dikirim via API ${notifierChannel.toUpperCase()} ke nomor ${selectedUser.phone}!`);
                        setIsResetOpen(false);
                      }}
                      className={`px-4 py-2 text-white text-xs font-bold rounded-xl flex items-center gap-1 shadow-sm transition-all cursor-pointer scale-100 hover:scale-102 ${
                        notifierChannel === "whatsapp" ? "bg-teal-650 hover:bg-teal-700" : "bg-blue-750 hover:bg-blue-800"
                      }`}
                    >
                      <Share2 className="w-3.5 h-3.5 text-white animate-pulse" />
                      <span>Kirim Sekarang</span>
                    </button>
                    <button
                      onClick={() => setIsResetOpen(false)}
                      className="px-3.5 py-2 border border-slate-200 dark:border-slate-800 text-xs font-bold rounded-xl cursor-pointer"
                    >
                      Selesai
                    </button>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* 4. CONFIRM SOFT DELETE MODAL */}
      {isDeleteConfirmOpen && selectedUser && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in">
          <motion.div 
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-sm w-full border border-slate-200 dark:border-slate-850 shadow-2xl"
          >
            <div className="text-center space-y-3">
              <div className="w-12 h-12 bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6 animate-bounce" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">Konfirmasi Penghapusan User</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Apakah Anda yakin ingin menghapus akses masuk dari user <strong>{selectedUser.name}</strong>? 
                <br />
                <span className="text-blue-600 dark:text-blue-400 font-bold block mt-1.5">
                  &bull; Ini adalah Soft Delete. Data & KPI lama personil tidak hilang permanen, namun mereka segera ditangguhkan dari akses masuk sistem.
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2.5 mt-6 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setIsDeleteConfirmOpen(false)}
                className="w-full py-2 border border-slate-200 dark:border-slate-800 text-xs font-bold rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="w-full py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer animate-none"
              >
                Hapus Akses
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Elegant Toast notifications popups */}
      {showToast && (
        <div className="fixed bottom-6 right-6 z-50 animate-scale-up">
          <div className={`p-4 rounded-2xl flex items-center gap-2.5 shadow-xl border text-xs font-bold text-white ${
            showToast.type === "success" 
              ? "bg-slate-900 border-slate-800 dark:bg-slate-800 dark:border-slate-700" 
              : "bg-red-900 border-red-800"
          }`}>
            {showToast.type === "success" ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <AlertTriangle className="w-5 h-5 text-orange-400" />}
            <span>{showToast.message}</span>
          </div>
        </div>
      )}

    </div>
  );
};
