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
  RotateCw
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
    syncNow,
    lastSyncTime
  } = useCRM();

  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showNotifPopover, setShowNotifPopover] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      await syncNow();
    } finally {
      setTimeout(() => setIsSyncing(false), 300);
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
        
        {/* Controlled Cloud Sync Status & Action Button */}
        <button
          onClick={handleManualSync}
          disabled={isSyncing}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
            isQuotaExceeded || syncStatus === "QUOTA_EXCEEDED"
              ? "bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300"
              : pendingMutationsCount > 0
              ? "bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300"
              : syncStatus === "OFFLINE"
              ? "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
              : "bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300"
          }`}
          title={
            isQuotaExceeded || syncStatus === "QUOTA_EXCEEDED"
              ? "Mode Cache Lokal Aktif (Batas Kuota Cloud Tercapai). Data aman tersimpan di perangkat ini. Klik untuk mencoba sinkronisasi antrean."
              : pendingMutationsCount > 0
              ? `${pendingMutationsCount} perubahan tersimpan lokal menunggu sinkronisasi ke server. Klik untuk kirim sekarang.`
              : syncStatus === "OFFLINE"
              ? "Koneksi jaringan offline. Semua perubahan tersimpan lokal."
              : `Sinkronisasi Cloud Aktif (Pembaruan terakhir: ${lastSyncTime}). Klik untuk menyegarkan.`
          }
        >
          <RotateCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-orange-500" : ""}`} />
          <span className="hidden lg:inline">
            {isQuotaExceeded || syncStatus === "QUOTA_EXCEEDED"
              ? "Mode Lokal (Batas Kuota)"
              : pendingMutationsCount > 0
              ? `${pendingMutationsCount} Menunggu Sync`
              : syncStatus === "OFFLINE"
              ? "Mode Offline"
              : "Sync Cloud"}
          </span>
          {pendingMutationsCount > 0 && (
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse shrink-0" />
          )}
        </button>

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
                    className="text-[10px] hover:underline text-red-500 font-semibold"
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
