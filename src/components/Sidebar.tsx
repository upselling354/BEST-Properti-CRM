import React, { useState, useEffect } from "react";
import { 
  History, 
  LayoutDashboard, 
  Users, 
  Trello, 
  Building2, 
  FileSpreadsheet, 
  Sparkles, 
  Settings, 
  LogOut, 
  Smartphone,
  ShieldAlert,
  X,
  UserCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  Target,
  CalendarDays,
  CalendarCheck,
  TrendingDown,
  FolderDown,
  Film,
  CheckSquare,
  Coins,
  FileCheck,
  MessageSquare,
  KeyRound
} from "lucide-react";
import { useCRM } from "../context/CRMContext";

interface SidebarProps {
  currentView: string;
  setView: (view: string) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  currentView, 
  setView, 
  collapsed, 
  setCollapsed,
}) => {
  const { currentUser, logout, switchUserRole } = useCRM();
  const [reportingExpanded, setReportingExpanded] = useState(true);

  // Keep reporting submenu open when switching to any reporting view
  useEffect(() => {
    if (currentView.startsWith("reporting")) {
      setReportingExpanded(true);
    }
  }, [currentView]);

  const menuItems = [
    { id: "dashboard", name: "Dashboard Utama", icon: LayoutDashboard, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "chat-crm", name: "Chat CRM", icon: MessageSquare, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "leads", name: "Leads Management", icon: Users, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "kanban", name: "Pipeline Kanban", icon: Trello, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "absensi", name: "Absensi & Presensi", icon: CalendarCheck, roles: ["Owner", "Manager", "Admin", "Sales", "CS", "Marketing"] },
    { id: "content", name: "Produksi Konten", icon: Film, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "kpr", name: "Monitoring KPR", icon: CheckSquare, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "doc-automation", name: "Otomatisasi Dokumen", icon: FileCheck, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "activity", name: "Aktivitas Sales", icon: History, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "projects", name: "Project & Stocks", icon: Building2, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "reporting", name: "Laporan & Analitik", icon: FileSpreadsheet, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "ai-assistant", name: "AI Assistant (Gemini)", icon: Sparkles, roles: ["Admin", "Manager", "Sales", "CS", "Owner", "Marketing"] },
    { id: "user-management", name: "User Management", icon: UserCheck, roles: ["Admin", "Owner"] },
    { id: "settings", name: "Pengaturan Sistem", icon: Settings, roles: ["Admin", "Manager", "Owner"] },
  ];

  // Filter menu items by user role permissions
  const filteredMenuItems = menuItems.filter(item => {
    if (!currentUser) return false;
    return item.roles.includes(currentUser.role);
  });

  const reportingSubItems = [
    { id: "reporting-harian", name: "Laporan Harian", icon: Clock },
    { id: "reporting-iklan", name: "Efektivitas Iklan", icon: Target },
    { id: "reporting-bulanan", name: "Laporan Mingguan/Bulanan", icon: CalendarDays },
    { id: "reporting-sales", name: "Laporan Per Sales", icon: UserCheck },
    { id: "reporting-rewards", name: "Reward & Insentif", icon: Coins },
    { id: "reporting-export", name: "Kemudahan Export", icon: FolderDown },
  ];

  return (
    <div 
      id="crm-sidebar"
      className={`fixed top-0 left-0 h-full bg-slate-900 text-white flex flex-col z-50 lg:z-30 transition-all duration-300 border-r border-slate-800 
        ${collapsed 
          ? "-translate-x-full lg:translate-x-0 w-64 lg:w-20" 
          : "translate-x-0 w-64"
        }`}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800 bg-slate-950 shrink-0">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-9 h-9 rounded-lg bg-orange-600 flex items-center justify-center font-bold text-lg shrink-0 shadow-lg shadow-orange-600/20 text-white font-sans">
            B
          </div>
          {(!collapsed || (collapsed && window.innerWidth < 1024)) && (
            <div className="font-bold text-sm tracking-widest text-slate-100 flex flex-col uppercase">
              <span>BEST PRO</span>
              <span className="text-[10px] text-orange-500 font-medium tracking-tight whitespace-nowrap lowercase font-mono">property crm</span>
            </div>
          )}
        </div>
        {/* Close Button on mobile */}
        {(!collapsed || (collapsed && window.innerWidth < 1024)) && (
          <button 
            type="button"
            onClick={() => setCollapsed(true)}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 lg:hidden cursor-pointer"
            title="Tutup Menu"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        )}
      </div>

      {/* User Mini Profile with Quick PIN Access */}
      {currentUser && (
        <div className={`p-3.5 border-b border-slate-800/80 bg-slate-950/40 shrink-0 ${collapsed ? "lg:text-center" : ""}`}>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("open-change-pin-modal"))}
              className="relative group shrink-0 cursor-pointer"
              title="Klik untuk Ubah PIN Privat"
            >
              <img 
                src={currentUser.avatar} 
                alt={currentUser.name} 
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border-2 border-orange-500/80 group-hover:scale-105 group-hover:border-orange-400 transition-all shrink-0"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-slate-900 border border-slate-700 rounded-full flex items-center justify-center text-orange-400 group-hover:bg-orange-500 group-hover:text-white transition-colors">
                <KeyRound className="w-2 h-2" />
              </span>
            </button>
            {(!collapsed || (collapsed && window.innerWidth < 1024)) && (
              <div className="min-w-0 flex-1 text-left">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-sm font-semibold truncate text-slate-200">{currentUser.name}</p>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent("open-change-pin-modal"))}
                    className="p-1 text-slate-400 hover:text-orange-400 hover:bg-slate-850 rounded-md transition-colors cursor-pointer"
                    title="Ubah PIN Privat Anda"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-orange-400" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className={`text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded font-bold ${
                    currentUser.role === "Admin" || currentUser.role === "Owner" ? "bg-red-500/20 text-red-400 border border-red-500/30" :
                    currentUser.role === "Manager" || currentUser.role === "Marketing" ? "bg-purple-500/20 text-purple-400 border border-purple-500/30" :
                    currentUser.role === "Sales" ? "bg-blue-500/20 text-blue-400 border border-blue-500/30" :
                    "bg-green-500/20 text-green-400 border border-green-500/30"
                  }`}>
                    {currentUser.role}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate">{currentUser.assignedProject || "All Projects"}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Navigation Links */}
      <div className="flex-1 py-4 overflow-y-auto space-y-1.5 px-3">
        {filteredMenuItems.map((item) => {
          const IconComponent = item.icon;
          const isMainActive = currentView === item.id || (item.id === "reporting" && currentView.startsWith("reporting"));
          
          if (item.id === "reporting") {
            return (
              <div key={item.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setView("reporting-harian");
                    setReportingExpanded(!reportingExpanded);
                    if (window.innerWidth < 1024) {
                      setCollapsed(true);
                    }
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-lg text-left text-sm transition-all duration-200 group relative cursor-pointer ${
                    isMainActive
                      ? "bg-blue-800 text-white font-semibold shadow-md shadow-blue-900/30"
                      : "text-slate-400 hover:bg-slate-800/60 hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <IconComponent 
                      className={`w-5 h-5 shrink-0 transition-transform group-hover:scale-105 ${
                        isMainActive ? "text-orange-500" : "text-slate-400 group-hover:text-slate-100"
                      }`} 
                    />
                    {(!collapsed || (collapsed && window.innerWidth < 1024)) && (
                      <span className="truncate">{item.name}</span>
                    )}
                  </div>
                  {(!collapsed || (collapsed && window.innerWidth < 1024)) && (
                    reportingExpanded ? <ChevronDown className="w-4 h-4 ml-auto text-slate-400" /> : <ChevronRight className="w-4 h-4 ml-auto text-slate-400" />
                  )}
                  {collapsed && (
                    <div className="absolute left-full ml-2 px-2.5 py-1 bg-slate-950 text-white text-xs font-semibold rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 z-50 whitespace-nowrap shadow-xl border border-slate-800 lg:block hidden">
                      {item.name}
                    </div>
                  )}
                </button>

                {/* Submenu rendering */}
                {reportingExpanded && (!collapsed || (collapsed && window.innerWidth < 1024)) && (
                  <div className="pl-6 border-l border-slate-800 ml-5.5 mt-1 space-y-1">
                    {reportingSubItems.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = currentView === sub.id || (sub.id === "reporting-harian" && currentView === "reporting");
                      return (
                        <button
                          key={sub.id}
                          onClick={() => {
                            setView(sub.id);
                            if (window.innerWidth < 1024) {
                              setCollapsed(true);
                            }
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-left text-xs transition-all duration-150 cursor-pointer ${
                            isSubActive 
                              ? "text-orange-400 font-bold bg-slate-800/80" 
                              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/30"
                          }`}
                        >
                          <SubIcon className={`w-3.5 h-3.5 ${isSubActive ? "text-orange-400" : "text-slate-500"}`} />
                          <span className="truncate">{sub.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          const isActive = currentView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setView(item.id);
                // On mobile and tablet force-close the overlay automatically
                if (window.innerWidth < 1024) {
                  setCollapsed(true);
                }
              }}
              className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-lg text-left text-sm transition-all duration-200 group relative cursor-pointer ${
                isActive
                  ? "bg-blue-800 text-white font-semibold shadow-md shadow-blue-900/30"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-white"
              }`}
            >
              <IconComponent 
                className={`w-5 h-5 shrink-0 transition-transform group-hover:scale-105 ${
                  isActive ? "text-orange-500" : "text-slate-400 group-hover:text-slate-100"
                }`} 
              />
              {(!collapsed || (collapsed && window.innerWidth < 1024)) ? (
                <span className="truncate">{item.name}</span>
              ) : null}
              {collapsed && (
                <div className="absolute left-full ml-2 px-2.5 py-1 bg-slate-950 text-white text-xs font-semibold rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 z-50 whitespace-nowrap shadow-xl border border-slate-800 lg:block hidden">
                  {item.name}
                </div>
              )}
            </button>
          );
        })}
      </div>



      {/* Logout Footer */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/40">
        <button 
          onClick={logout}
          className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-lg text-left text-sm text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-all duration-200 group relative`}
        >
          <LogOut className="w-5 h-5 shrink-0 text-red-500" />
          {!collapsed && <span>Keluar Akun</span>}
          {collapsed && (
            <div className="absolute left-full ml-2 px-2.5 py-1 bg-slate-950 text-white text-xs font-semibold rounded opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 z-50 whitespace-nowrap shadow-xl border border-red-900/30 text-red-400">
              Keluar Akun
            </div>
          )}
        </button>
      </div>
    </div>
  );
};
