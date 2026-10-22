import React, { useState } from "react";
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
  Trash2
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { UserRole } from "../types";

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
    syncNow,
    clearFailed,
    retryFailed,
    lastSyncTime
  } = useCRM();

  const [showSyncPopover, setShowSyncPopover] = useState(false);
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showNotifPopover, setShowNotifPopover] = useState(false);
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
                        title="Coba kirim ulang mutasi yang gagal"
                      >
                        <RefreshCw className="w-3 h-3" /> Coba Lagi Error
                      </button>
                      <button
                        onClick={clearFailed}
                        className="py-1.5 px-3 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg font-medium transition-all flex items-center gap-1 text-[11px] cursor-pointer"
                        title="Bersihkan riwayat mutasi yang gagal"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus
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

        {/* Profile Avatar / Quick Details */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800 hidden md:flex">
          {currentUser && (
            <div className="text-right">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{currentUser.name}</p>
              <p className="text-[10px] text-slate-400 leading-none">{currentUser.role === 'Admin' ? 'Direktur Penjualan' : currentUser.role}</p>
            </div>
          )}
        </div>

      </div>
    </header>
  );
};
