import React, { useState, Suspense, lazy } from "react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { DashboardView } from "./DashboardView";
import { LoginPage } from "./LoginPage";
import { useCRM } from "../context/CRMContext";

// Code-split heavy views to ensure initial application load is ultra-fast & lightweight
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
  const { currentUser, isQuotaExceeded } = useCRM();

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
    return <LoginPage />;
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

        {/* Firestore Quota Exceeded Alert Banner */}
        {isQuotaExceeded && (
          <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800/80 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold px-2 py-0.5 bg-amber-200/80 dark:bg-amber-900/80 rounded text-[10px] tracking-wide uppercase shrink-0">
                Mode Lokal
              </span>
              <span>
                Batas kuota gratis Firestore (Free daily read units) telah tercapai. Sinkronisasi Firestore dijeda, aplikasi tetap aktif menggunakan penyimpanan lokal.
              </span>
            </div>
            <a
              href="https://console.firebase.google.com/project/citric-zepplin-8tj8l/firestore/databases/ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647/data?openUpgradeDialog=true"
              target="_blank"
              rel="noreferrer"
              className="font-medium underline hover:text-amber-900 dark:hover:text-amber-100 shrink-0 text-amber-700 dark:text-amber-300 ml-auto sm:ml-0"
            >
              Atur / Upgrade Kuota Firestore →
            </a>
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
