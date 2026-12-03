import React, { useState, Suspense, lazy } from "react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { useCRM } from "../context/CRMContext";

// Code-split heavy views (including LoginPage and DashboardView) for ultra-fast initial load
const LoginPage = lazy(() => import("./LoginPage").then(m => ({ default: m.LoginPage })));
const DashboardView = lazy(() => import("./DashboardView").then(m => ({ default: m.DashboardView })));
const LeadsManagementView = lazy(() => import("./LeadsManagementView").then(m => ({ default: m.LeadsManagementView })));
const KanbanPipelineView = lazy(() => import("./KanbanPipelineView").then(m => ({ default: m.KanbanPipelineView })));
const ActivityMonitoringView = lazy(() => import("./ActivityMonitoringView").then(m => ({ default: m.ActivityMonitoringView })));
const ProjectManagementView = lazy(() => import("./ProjectManagementView").then(m => ({ default: m.ProjectManagementView })));
const ReportingView = lazy(() => import("./ReportingView").then(m => ({ default: m.ReportingView })));
const AiAssistantView = lazy(() => import("./AiAssistantView").then(m => ({ default: m.AiAssistantView })));
const SettingsView = lazy(() => import("./SettingsView").then(m => ({ default: m.SettingsView })));
const UserManagementView = lazy(() => import("./UserManagementView").then(m => ({ default: m.UserManagementView })));
const AttendanceView = lazy(() => import("./AttendanceView").then(m => ({ default: m.AttendanceView })));
const ContentProductionView = lazy(() => import("./ContentProductionView").then(m => ({ default: m.ContentProductionView })));
const KPRMonitoringView = lazy(() => import("./KPRMonitoringView").then(m => ({ default: m.KPRMonitoringView })));
const DocumentAutomationView = lazy(() => import("./DocumentAutomation/DocumentAutomationView").then(m => ({ default: m.DocumentAutomationView })));
const ChatCrmView = lazy(() => import("./ChatCrmView").then(m => ({ default: m.ChatCrmView })));

const ViewLoadingSkeleton = () => (
  <div className="space-y-6 animate-pulse p-2" id="view-loading-skeleton">
    <div className="flex justify-between items-center">
      <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-lg w-48" />
      <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-lg w-28" />
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
      <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
      <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
      <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-xl" />
    </div>
    <div className="h-80 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
  </div>
);

export const Layout: React.FC = () => {
  const { currentUser, isQuotaExceeded, syncStatus, pendingMutationsCount, syncNow } = useCRM();
  const [isRetryingSync, setIsRetryingSync] = useState(false);

  // Navigation states
  const [currentView, setView] = useState("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return typeof window !== "undefined" ? window.innerWidth < 1024 : true;
  });

  // Cross-tab deep linking trigger state for when a user clicks review on Dashboard Alert
  const [selectedLeadExternal, setSelectedLeadExternal] = useState<any>(null);

  const handleDeepLinkToLead = (lead: any) => {
    setSelectedLeadExternal(lead);
    setView("leads");
  };

  // Render proper child views based on active navigation id
  const renderViewContent = () => {
    switch (currentView) {
      case "dashboard":
        return (
          <DashboardView 
            setView={setView} 
            setSelectedLead={setSelectedLeadExternal} 
            onSelectLead={handleDeepLinkToLead} 
          />
        );
      case "chat-crm":
        return <ChatCrmView />;
      case "leads":
        return (
          <LeadsManagementView 
            selectedLeadExternal={selectedLeadExternal} 
            setSelectedLeadExternal={setSelectedLeadExternal} 
          />
        );
      case "kanban":
        return <KanbanPipelineView />;
      case "absensi":
        return <AttendanceView />;
      case "content":
        return <ContentProductionView />;
      case "kpr":
        return <KPRMonitoringView />;
      case "doc-automation":
        return <DocumentAutomationView />;
      case "activity":
        return <ActivityMonitoringView />;
      case "projects":
        return <ProjectManagementView />;
      case "reporting":
      case "reporting-harian":
      case "reporting-iklan":
      case "reporting-bulanan":
      case "reporting-sales":
      case "reporting-export":
      case "reporting-rewards":
        return <ReportingView initialSubView={currentView} setView={setView} />;
      case "ai-assistant":
        return <AiAssistantView />;
      case "user-management":
        return <UserManagementView />;
      case "settings":
        return <SettingsView />;
      default:
        return (
          <DashboardView 
            setView={setView} 
            setSelectedLead={setSelectedLeadExternal} 
            onSelectLead={handleDeepLinkToLead} 
          />
        );
    }
  };

  // Render login screen if user is logged out
  if (!currentUser) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950" />}>
        <LoginPage />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans antialiased transition-colors duration-200 overflow-x-hidden">
      
      {/* Mobile Backdrop Overlay (Visible only below lg when sidebar is open) */}
      {!sidebarCollapsed && (
        <div 
          onClick={() => setSidebarCollapsed(true)}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-40 lg:hidden transition-all duration-350 cursor-pointer animate-fade-in"
          id="sidebar-overlay"
        />
      )}

      {/* Sidebar Navigation Drawer */}
      <Sidebar 
        currentView={currentView} 
        setView={setView} 
        collapsed={sidebarCollapsed} 
        setCollapsed={setSidebarCollapsed} 
      />

      {/* Main Scaffold panel */}
      <div 
        className={`transition-all duration-300 min-h-screen flex flex-col pl-0 ${
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        {/* Global Toolbar Header */}
        <Topbar 
          collapsed={sidebarCollapsed} 
          setCollapsed={setSidebarCollapsed} 
          onSelectLead={handleDeepLinkToLead}
        />

        {/* Firestore Quota Exceeded or Offline Notification Banner */}
        {isQuotaExceeded && (
          <div className="bg-amber-50 dark:bg-amber-950/70 border-b border-amber-200 dark:border-amber-800 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start sm:items-center gap-2">
              <span className="font-bold px-2 py-0.5 bg-amber-200 dark:bg-amber-900 rounded text-[10px] tracking-wide uppercase shrink-0 text-amber-900 dark:text-amber-200">
                Mode Lokal Aktif
              </span>
              <span>
                Batas kuota gratis Firestore (Free daily read units) tercapai. Data Anda <strong>100% aman tersimpan di penyimpanan lokal</strong> (IndexedDB & Cache). Sinkronisasi cloud dijeda sementara dan dapat dicoba ulang kapan saja.
                {pendingMutationsCount > 0 && (
                  <span className="ml-1.5 font-semibold text-blue-700 dark:text-blue-300">
                    ({pendingMutationsCount} perubahan tersimpan dalam antrean lokal browser ini).
                  </span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0 ml-auto md:ml-0">
              <button
                onClick={async () => {
                  setIsRetryingSync(true);
                  try {
                    await syncNow();
                  } finally {
                    setTimeout(() => setIsRetryingSync(false), 400);
                  }
                }}
                disabled={isRetryingSync}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-medium text-[11px] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isRetryingSync ? "Mencoba Sinkronisasi..." : "Coba Sinkronkan Antrean"}
              </button>
              <a
                href="https://console.firebase.google.com/project/citric-zepplin-8tj8l/firestore/databases/ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647/data?openUpgradeDialog=true"
                target="_blank"
                rel="noreferrer"
                className="font-medium underline hover:text-amber-950 dark:hover:text-amber-100 text-amber-800 dark:text-amber-300"
              >
                Upgrade Kuota Firebase →
              </a>
            </div>
          </div>
        )}

        {/* Offline Banner when not quota exceeded but network dropped with pending mutations */}
        {!isQuotaExceeded && syncStatus === "OFFLINE" && pendingMutationsCount > 0 && (
          <div className="bg-slate-100 dark:bg-slate-900 border-b border-slate-300 dark:border-slate-800 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold px-2 py-0.5 bg-slate-200 dark:bg-slate-800 rounded text-[10px] tracking-wide uppercase shrink-0">
                Mode Offline
              </span>
              <span>
                Koneksi internet terputus. <strong>{pendingMutationsCount} perubahan tersimpan secara lokal</strong> dan akan otomatis disinkronkan saat jaringan pulih.
              </span>
            </div>
          </div>
        )}

        {/* Primary Page Canvas (Fluid containers preventing page stretching!) */}
        <main className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl w-full mx-auto space-y-6">
          <Suspense fallback={<ViewLoadingSkeleton />}>
            {renderViewContent()}
          </Suspense>
        </main>
      </div>

    </div>
  );
};
