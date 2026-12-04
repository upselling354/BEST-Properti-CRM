import React, { useState, useEffect } from "react";
import { 
  Menu, 
  Bell, 
  Sun, 
  Moon, 
  ChevronDown, 
  Briefcase, 
  ShieldCheck, 
  X, 
  MessageSquare, 
  RotateCw,
  Laptop,
  CheckCircle2,
  AlertTriangle,
  CloudOff,
  Cloud,
  RefreshCw,
  Trash2,
  KeyRound,
  Lock,
  LogOut,
  Eye,
  EyeOff,
  User,
  Smartphone,
  Shield,
  Check
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { UserRole } from "../types";
import { getMutationDisplayInfo } from "../utils/syncManager";

interface TopbarProps {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  onSelectLead?: (lead: any) => void;
}

export const Topbar: React.FC<TopbarProps> = ({ collapsed, setCollapsed, onSelectLead }) => {
  const { 
    currentUser, 
    projects, 
    currentFilterProject, 
    setFilterProject, 
    isDarkMode, 
    toggleDarkMode, 
    switchUserRole,
    notifications,
    readNotification,
    clearNotifications,
    leads,
    isQuotaExceeded,
    syncStatus,
    pendingMutationsCount,
    failedMutationsCount,
    failedMutations,
    syncNow,
    clearFailed,
    retryFailed,
    retrySingleFailedMutation,
    dismissFailedMutation,
    lastSyncTime,
    updateTeamMember,
    logout,
    addActivityLog
  } = useCRM();

  const [showSyncPopover, setShowSyncPopover] = useState(false);
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showNotifPopover, setShowNotifPopover] = useState(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [confirmPinInput, setConfirmPinInput] = useState("");
  const [showPinPlain, setShowPinPlain] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState<string | null>(null);
  const [isSavingPin, setIsSavingPin] = useState(false);

  useEffect(() => {
    const handleOpenPin = () => {
      setShowProfileDropdown(false);
      setIsPinModalOpen(true);
      setPinError(null);
      setPinSuccess(null);
      setCurrentPinInput("");
      setNewPinInput("");
      setConfirmPinInput("");
    };
    window.addEventListener("open-change-pin-modal", handleOpenPin);
    return () => window.removeEventListener("open-change-pin-modal", handleOpenPin);
  }, []);

  const getCurrentExpectedPin = (): string => {
    if (!currentUser) return "1234";
    if (currentUser.pin && currentUser.pin.trim()) {
      return currentUser.pin.trim();
    }
    const cleanDigits = (currentUser.phone || "").replace(/\D/g, "");
    return cleanDigits.length >= 4 ? cleanDigits.slice(-4) : "1234";
  };

  const handleSaveNewPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setPinError(null);
    setPinSuccess(null);

    const expectedPin = getCurrentExpectedPin();
    if (currentPinInput.trim() !== expectedPin) {
      setPinError("PIN Lama salah! Jika belum pernah diubah, ketik 4 digit terakhir nomor WhatsApp Anda.");
      return;
    }

    const cleanNewPin = newPinInput.replace(/\D/g, "");
    if (cleanNewPin.length !== 4) {
      setPinError("PIN Baru harus tepat 4 digit angka (0-9)!");
      return;
    }

    if (cleanNewPin !== confirmPinInput.replace(/\D/g, "")) {
      setPinError("Konfirmasi PIN Baru tidak cocok!");
      return;
    }

    setIsSavingPin(true);
    try {
      const updatedUser = {
        ...currentUser,
        pin: cleanNewPin
      };
      updateTeamMember(updatedUser);
      if (addActivityLog) {
        addActivityLog(
          currentUser.id,
          currentUser.name,
          "Ubah PIN Privat",
          `${currentUser.name} berhasil memperbarui 4 digit PIN privat login mandiri.`
        );
      }
      setPinSuccess("PIN privat Anda berhasil diperbarui 100%! Mulai sekarang, gunakan PIN baru ini untuk login.");
      setTimeout(() => {
        setIsPinModalOpen(false);
        setPinSuccess(null);
        setCurrentPinInput("");
        setNewPinInput("");
        setConfirmPinInput("");
      }, 1500);
    } catch (err: any) {
      setPinError(err?.message || "Gagal menyimpan PIN baru. Silakan coba kembali.");
    } finally {
      setIsSavingPin(false);
    }
  };
  const [isSyncing, setIsSyncing] = useState(false);

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      await syncNow();
    } finally {
      setTimeout(() => setIsSyncing(false), 400);
    }
  };

  const handleRetryFailed = async () => {
    setIsSyncing(true);
    try {
      await retryFailed();
    } finally {
      setTimeout(() => setIsSyncing(false), 400);
    }
  };

  const handleRetrySingleFailed = async (id: string) => {
    setIsSyncing(true);
    try {
      await retrySingleFailedMutation(id);
    } finally {
      setTimeout(() => setIsSyncing(false), 400);
    }
  };

  const rolesList: UserRole[] = ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"];
  const unreadNotifCount = notifications.filter(n => !n.read).length;

  return (
    <header 
      id="crm-topbar"
      className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-20 shadow-sm"
    >
      {/* Left side actions */}
      <div className="flex items-center gap-3">
        <button 
          onClick={() => setCollapsed(!collapsed)}
          className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Global Project Filter - visible on both mobile and desktop */}
        <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-100 dark:bg-slate-800 pl-2.5 sm:pl-3 pr-2 py-1.5 rounded-lg text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-medium border border-slate-200 dark:border-slate-700 max-w-[160px] sm:max-w-none">
          <Briefcase className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-500 shrink-0" />
          <span className="hidden md:inline text-xs text-slate-400 dark:text-slate-400">Proyek:</span>
          <select
            value={currentFilterProject}
            onChange={(e) => setFilterProject(e.target.value)}
            className="bg-transparent border-none font-semibold text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-0 cursor-pointer pr-2 truncate max-w-[110px] sm:max-w-none"
            title="Filter Proyek Aktif"
          >
            <option value="All">Semua Proyek</option>
            {projects.map((p) => (
              <option key={p.id} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Right side controls */}
      <div className="flex items-center gap-2 sm:gap-3">
        
        {/* Controlled Cloud Sync Status & Action Button with Details Popover */}
        <div className="relative">
          <button
            onClick={() => setShowSyncPopover(!showSyncPopover)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
              isQuotaExceeded || syncStatus === "QUOTA_EXCEEDED"
                ? "bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300"
                : failedMutationsCount > 0
                ? "bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                : pendingMutationsCount > 0
                ? "bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                : syncStatus === "OFFLINE"
                ? "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                : "bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300"
            }`}
            title="Klik untuk membuka status antrean sinkronisasi browser ini"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-orange-500" : ""}`} />
            <span className="hidden lg:inline">
              {isQuotaExceeded || syncStatus === "QUOTA_EXCEEDED"
                ? "Mode Lokal (Batas Kuota)"
                : failedMutationsCount > 0
                ? `${failedMutationsCount} Gagal Sync (Browser Ini)`
                : pendingMutationsCount > 0
                ? `${pendingMutationsCount} Menunggu Sync (Browser Ini)`
                : syncStatus === "OFFLINE"
                ? "Offline (Browser Ini)"
                : "Tersinkron di Browser Ini"}
            </span>
            {pendingMutationsCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse shrink-0" />
            )}
            {failedMutationsCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
            )}
            <ChevronDown className="w-3 h-3 opacity-60 ml-0.5" />
          </button>

          {/* Sync Details Popover */}
          {showSyncPopover && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-950 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 z-50 overflow-hidden text-xs">
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Laptop className="w-4 h-4 text-blue-500" /> Sinkronisasi Browser Ini
                </span>
                <button 
                  onClick={() => setShowSyncPopover(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <div className="p-2.5 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 rounded-lg text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                  BEST CRM menyimpan antrean perubahan lokal <strong>secara terpisah di masing-masing browser</strong> untuk menjamin keamanan data offline. Jumlah antrean berbeda wajar terjadi antar-browser sebelum sinkronisasi selesai.
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                    <div className="text-slate-400 text-[10px] font-medium">Menunggu Kirim</div>
                    <div className="text-base font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                      {pendingMutationsCount} perubahan
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                    <div className="text-slate-400 text-[10px] font-medium">Mutasi Gagal</div>
                    <div className={`text-base font-bold mt-0.5 ${failedMutationsCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-500"}`}>
                      {failedMutationsCount} error
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex justify-between items-center">
                    <span>Status Jaringan:</span>
                    <span className={`font-semibold flex items-center gap-1 ${
                      typeof navigator !== "undefined" && !navigator.onLine 
                        ? "text-slate-500" 
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        typeof navigator !== "undefined" && !navigator.onLine ? "bg-slate-400" : "bg-emerald-500"
                      }`}></span>
                      {typeof navigator !== "undefined" && !navigator.onLine ? "Offline" : "Online"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Pembaruan Server Terakhir:</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{lastSyncTime}</span>
                  </div>
                </div>

                {failedMutations.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center justify-between">
                      <span>Detail Item Gagal ({failedMutations.length})</span>
                      <span className="text-[10px] font-normal text-slate-400">Hanya cache browser ini</span>
                    </div>
                    <div className="max-h-44 overflow-y-auto space-y-2 pr-0.5">
                      {failedMutations.map((mut) => {
                        const info = getMutationDisplayInfo(mut);
                        return (
                          <div
                            key={mut.id}
                            className="p-2.5 rounded-lg bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50 space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                    {info.collectionLabel}
                                  </span>
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-semibold">
                                    {info.actionLabel}
                                  </span>
                                </div>
                                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                                  {info.itemLabel}
                                </div>
                              </div>
                              <span className="text-[9.5px] text-slate-400 shrink-0">{info.formattedTime}</span>
                            </div>
                            <p className="text-[10.5px] text-rose-700/90 dark:text-rose-300/90 leading-snug break-words">
                              Penyebab: {info.errorLabel}
                            </p>
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <button
                                type="button"
                                onClick={() => handleRetrySingleFailed(mut.id)}
                                disabled={isSyncing}
                                className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                              >
                                <RefreshCw className="w-2.5 h-2.5" /> Coba Lagi
                              </button>
                              <button
                                type="button"
                                onClick={() => dismissFailedMutation(mut.id)}
                                className="px-2 py-1 rounded text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100/70 dark:hover:bg-rose-900/40 flex items-center gap-1 cursor-pointer"
                                title="Hapus antrean macet ini dari browser lokal (tidak menghapus data di cloud)"
                              >
                                <Trash2 className="w-2.5 h-2.5" /> Abaikan
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    onClick={handleManualSync}
                    disabled={isSyncing}
                    className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                    {isSyncing ? "Menyinkronkan ke Cloud..." : "Kirim Antrean Sekarang"}
                  </button>

                  {failedMutationsCount > 0 && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={handleRetryFailed}
                        disabled={isSyncing}
                        className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-medium transition-all flex items-center justify-center gap-1 text-[11px] cursor-pointer"
                        title="Coba kirim ulang semua mutasi yang gagal"
                      >
                        <RefreshCw className="w-3 h-3" /> Coba Lagi Semua
                      </button>
                      <button
                        onClick={clearFailed}
                        className="py-1.5 px-3 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg font-medium transition-all flex items-center gap-1 text-[11px] cursor-pointer"
                        title="Bersihkan riwayat antrean gagal di browser lokal"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus Semua
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Secure Verified Role Badge */}
        {currentUser && (
          <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/50 text-xs font-bold shadow-sm">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-450 shrink-0" />
            <span className="hidden md:inline">Akses:</span>
            <span className="capitalize">{currentUser.role === 'Admin' ? 'Super Admin' : currentUser.role}</span>
          </div>
        )}

        {/* Dark Mode Custom Toggle */}
        <button
          onClick={toggleDarkMode}
          className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
        >
          {isDarkMode ? <Sun className="w-5 h-5 text-yellow-400" /> : <Moon className="w-5 h-5 text-slate-600" />}
        </button>

        {/* Notifications Popover */}
        <div className="relative">
          <button
            onClick={() => setShowNotifPopover(!showNotifPopover)}
            className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative"
            title="Sistem Notifikasi"
          >
            <Bell className="w-5 h-5" />
            {unreadNotifCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-red-500 rounded-full text-[10px] text-white font-bold flex items-center justify-center animate-pulse">
                {unreadNotifCount}
              </span>
            )}
          </button>

          {showNotifPopover && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-950 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 z-50 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="font-semibold text-xs text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-orange-500" /> Notifikasi CRM
                </span>
                {notifications.length > 0 && (
                  <button
                    onClick={clearNotifications}
                    className="text-[10px] hover:underline text-red-500 font-semibold cursor-pointer"
                  >
                    Bersihkan Semua
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    Tidak ada notifikasi aktif.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div 
                      key={n.id} 
                      onClick={() => {
                        readNotification(n.id);
                        if (n.leadId && onSelectLead) {
                          const targetLead = leads.find((l) => l.id === n.leadId);
                          if (targetLead) {
                            onSelectLead(targetLead);
                          }
                        }
                        setShowNotifPopover(false);
                      }}
                      className={`p-3.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors cursor-pointer ${
                        !n.read ? "bg-blue-50/20 dark:bg-blue-950/10 font-medium" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-slate-700 dark:text-slate-300 line-clamp-2">{n.text}</span>
                        {!n.read && (
                          <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0 mt-1" />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-1">{n.time}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Avatar & Interactive Account Dropdown */}
        <div className="relative pl-2 border-l border-slate-200 dark:border-slate-800">
          {currentUser && (
            <button
              onClick={() => setShowProfileDropdown(!showProfileDropdown)}
              className="flex items-center gap-2 p-1 sm:px-2 sm:py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left group cursor-pointer"
              title="Profil & Pengaturan PIN Privat"
            >
              <div className="relative">
                <img 
                  src={currentUser.avatar || "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&auto=format&fit=crop&q=80"} 
                  alt={currentUser.name} 
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border-2 border-orange-500/80 group-hover:scale-105 transition-transform shrink-0"
                />
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
              </div>
              <div className="hidden md:block text-left">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
                  {currentUser.name}
                </p>
                <p className="text-[10px] text-slate-400 leading-none">
                  {currentUser.role === 'Admin' ? 'Direktur Penjualan' : currentUser.role}
                </p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-transform" />
            </button>
          )}

          {/* Profile Dropdown Menu */}
          {showProfileDropdown && currentUser && (
            <>
              <div 
                className="fixed inset-0 z-40" 
                onClick={() => setShowProfileDropdown(false)} 
              />
              <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-950 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 z-50 animate-fade-in font-sans">
                {/* User Identity Card */}
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
                  <img 
                    src={currentUser.avatar || "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&auto=format&fit=crop&q=80"} 
                    alt={currentUser.name} 
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border-2 border-orange-500/80 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {currentUser.name}
                    </h4>
                    <p className="text-[11px] text-slate-400 truncate">
                      {currentUser.email}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={`text-[9.5px] uppercase tracking-wider font-extrabold px-1.5 py-0.2 rounded border ${
                        currentUser.role === "Admin" || currentUser.role === "Owner" ? "bg-red-500/10 text-red-500 border-red-500/30" :
                        currentUser.role === "Manager" ? "bg-purple-500/10 text-purple-500 border-purple-500/30" :
                        "bg-blue-500/10 text-blue-500 border-blue-500/30"
                      }`}>
                        {currentUser.role}
                      </span>
                      {currentUser.phone && (
                        <span className="text-[10px] text-slate-400 font-mono truncate">
                          WA: {currentUser.phone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* PIN Security Badge Status */}
                <div className={`p-2.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                  currentUser.pin 
                    ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300"
                    : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300"
                }`}>
                  {currentUser.pin ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <p className="font-bold text-[11px]">
                      {currentUser.pin ? "PIN Privat Kustom Aktif" : "PIN Masih Standar Default"}
                    </p>
                    <p className="text-[10px] opacity-80 leading-relaxed">
                      {currentUser.pin 
                        ? "Data leads dan komisi Anda aman terlindungi."
                        : "Saat ini memakai 4 digit no. WA. Segera ubah ke PIN rahasia Anda!"}
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="space-y-1.5 pt-1">
                  <button
                    onClick={() => {
                      setShowProfileDropdown(false);
                      setIsPinModalOpen(true);
                      setPinError(null);
                      setPinSuccess(null);
                      setCurrentPinInput("");
                      setNewPinInput("");
                      setConfirmPinInput("");
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/40 dark:hover:bg-orange-900/50 text-orange-700 dark:text-orange-300 font-bold text-xs border border-orange-200 dark:border-orange-800/60 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-orange-500 group-hover:rotate-12 transition-transform" />
                      <span>Ubah 4 Digit PIN Privat</span>
                    </div>
                    <span className="text-[10px] bg-orange-200/60 dark:bg-orange-800/60 px-1.5 py-0.5 rounded font-mono">
                      Keamanan
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setShowProfileDropdown(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 p-2.5 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Keluar dari Akun</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

      </div>

      {/* ========================================================= */}
      {/* MODAL UBAH 4 DIGIT PIN PRIVAT MANDIRI UNTUK SEMUA USER   */}
      {/* ========================================================= */}
      {isPinModalOpen && currentUser && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in font-sans">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl relative space-y-5">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center text-orange-600 dark:text-orange-400 shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Ubah 4 Digit PIN Privat
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Akun: <span className="font-semibold text-slate-700 dark:text-slate-300">{currentUser.name}</span> ({currentUser.role})
                  </p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Notification alert states */}
            {pinError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2 animate-shake">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <span>{pinError}</span>
              </div>
            )}

            {pinSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                <span>{pinSuccess}</span>
              </div>
            )}

            {/* Form Fields */}
            <form onSubmit={handleSaveNewPin} className="space-y-4">
              {/* Field 1: PIN Saat Ini */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    PIN Lama / Saat Ini *
                  </label>
                  <span className="text-[10px] text-slate-400 italic">
                    (Default: 4 digit no. WA)
                  </span>
                </div>
                <input
                  type={showPinPlain ? "text" : "password"}
                  maxLength={4}
                  required
                  placeholder="Ketik 4 digit PIN lama"
                  value={currentPinInput}
                  onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-center font-mono text-base tracking-widest font-black text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
                <p className="text-[10px] text-slate-400">
                  Jika belum pernah diubah, ketik 4 digit terakhir nomor WhatsApp terdaftar Anda.
                </p>
              </div>

              {/* Field 2: PIN Baru */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    4 Digit PIN Baru *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPinPlain(!showPinPlain)}
                    className="text-[11px] text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {showPinPlain ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showPinPlain ? "Sembunyikan" : "Perlihatkan"}</span>
                  </button>
                </div>
                <input
                  type={showPinPlain ? "text" : "password"}
                  maxLength={4}
                  required
                  placeholder="Ketik 4 digit angka baru (0-9)"
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-center font-mono text-base tracking-widest font-black text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
              </div>

              {/* Field 3: Konfirmasi PIN Baru */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Ulangi Konfirmasi PIN Baru *
                </label>
                <input
                  type={showPinPlain ? "text" : "password"}
                  maxLength={4}
                  required
                  placeholder="Ketik ulang 4 digit PIN baru"
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-center font-mono text-base tracking-widest font-black text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
              </div>

              {/* Modal Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPinModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingPin || newPinInput.length !== 4 || confirmPinInput.length !== 4}
                  className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-orange-600/20 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {isSavingPin ? (
                    <>
                      <RotateCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Simpan PIN Baru</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
};
