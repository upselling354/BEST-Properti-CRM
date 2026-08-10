import React, { useState } from "react";
import { 
  Settings, 
  HelpCircle, 
  Download, 
  UserCheck, 
  RefreshCw, 
  ShieldAlert, 
  Database, 
  Globe, 
  CheckCircle,
  FileCheck2,
  Users,
  UserPlus,
  Mail,
  Lock,
  Phone,
  Shield,
  Target,
  X,
  Plus,
  Sparkles,
  Award,
  Contact2,
  Key,
  Terminal,
  Check,
  XCircle,
  Info,
  Trash2,
  Eye,
  EyeOff,
  ExternalLink
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { callGeminiApi } from "../lib/geminiClient";
import { UserRole } from "../types";
import { motion, AnimatePresence } from "motion/react";

export const SettingsView: React.FC = () => {
  const { 
    currentUser, 
    teamMembers, 
    leads, 
    projects,
    activities,
    addTeamMember,
    metaPixelId,
    metaAccessToken,
    metaConversionLogs,
    saveMetaSettings,
    clearMetaLogs
  } = useCRM();

  // Active navigation tab inside Settings
  const [activeTab, setActiveTab] = useState<"integrations" | "team">("team");

  // Local state inputs for Meta Settings
  const [pixelIdInput, setPixelIdInput] = useState(metaPixelId);
  const [accessTokenInput, setAccessTokenInput] = useState(metaAccessToken);
  const [showToken, setShowToken] = useState(false);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

  // Gemini API Key State
  const [geminiApiKeyInput, setGeminiApiKeyInput] = useState(() => {
    return localStorage.getItem("custom_gemini_api_key") || "";
  });
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [geminiTestStatus, setGeminiTestStatus] = useState<{
    status: "idle" | "testing" | "success" | "error" | "simulation";
    message: string;
  }>({ status: "idle", message: "" });
  const [savingGeminiKey, setSavingGeminiKey] = useState(false);

  const handleTestGeminiKey = async () => {
    setTestingGemini(true);
    setGeminiTestStatus({ status: "testing", message: "Menghubungkan ke API Google Gemini..." });
    const trimmedKey = geminiApiKeyInput.trim();

    if (trimmedKey) {
      if (trimmedKey.startsWith("AQ.")) {
        setTestingGemini(false);
        setGeminiTestStatus({
          status: "error",
          message: "Format Kunci Tidak Sesuai: Kunci yang diawali dengan 'AQ...' adalah token sesi browser, BUKAN API Key resmi. API Key resmi Google AI Studio selalu berawalan 'AIzaSy...'. Silakan dapatkan API Key yang valid dari Google AI Studio.",
        });
        return;
      }
      localStorage.getItem("custom_gemini_api_key") !== trimmedKey && localStorage.setItem("custom_gemini_api_key", trimmedKey);
    }

    try {
      const data = await callGeminiApi("/api/gemini/general", {
        prompt: "Tes koneksi API Key Google Gemini"
      });

      if (data.success) {
        if (data.mode === "simulation") {
          setGeminiTestStatus({
            status: "simulation",
            message: "API Key tidak terpasang di server & input kosong, asisten berjalan dalam Mode Simulasi.",
          });
        } else {
          setGeminiTestStatus({
            status: "success",
            message: "Koneksi Berhasil! Model Gemini-2.0-flash aktif dan siap melayani seluruh fitur AI.",
          });
        }
      } else {
        setGeminiTestStatus({
          status: "error",
          message: `Gagal terhubung: ${data.error || "Pemeriksaan Kunci Gagal."}`,
        });
      }
    } catch (err: any) {
      setGeminiTestStatus({
        status: "error",
        message: `Terjadi kesalahan jaringan: ${err.message}`,
      });
    } finally {
      setTestingGemini(false);
    }
  };

  const handleSaveGeminiKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedKey = geminiApiKeyInput.trim();
    if (trimmedKey && trimmedKey.startsWith("AQ.")) {
      alert("⚠️ Perhatian: Kunci berawalan 'AQ...' yang Anda masukkan adalah token sesi browser, BUKAN API Key Google Gemini resmi.\n\nAPI Key resmi selalu berawalan 'AIzaSy...'. Mohon pastikan Anda menyalin API Key dari https://aistudio.google.com/app/apikey");
    }
    setSavingGeminiKey(true);
    localStorage.setItem("custom_gemini_api_key", trimmedKey);
    setTimeout(() => {
      setSavingGeminiKey(false);
      alert("Konfigurasi API Key Google Gemini berhasil disimpan di browser Anda!");
    }, 400);
  };

  // Webhook Simulator state
  const [waWebhookUrl, setWaWebhookUrl] = useState("https://api.bestpropertycrm.com/v1/webhook/whatsapp");
  const [autoRotateSales, setAutoRotateSales] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  // Add Member Modal toggle
  const [showAddModal, setShowAddModal] = useState(false);

  // Form registration states
  const [newMember, setNewMember] = useState({
    name: "",
    email: "",
    password: "",
    role: "Sales" as UserRole,
    phone: "628",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    assignedProject: "Arcadia Townhouse",
    calls: 100,
    surveys: 15,
    closings: 2,
    whatsappBlast: 50,
    postingSosmed: 3,
  });

  const [formError, setFormError] = useState<string | null>(null);

  // Standard elegant avatar options
  const avatarPresets = [
    { name: "Pria Jas", url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80" },
    { name: "Wanita Kacamata", url: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80" },
    { name: "Pria Muda", url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80" },
    { name: "Wanita Senyum", url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80" },
    { name: "Pria Bisnis", url: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80" },
    { name: "Wanita Blazer", url: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80" },
  ];

  const handleSaveSimulatedSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setTimeout(() => {
      setSavingSettings(false);
      saveMetaSettings(pixelIdInput, accessTokenInput);
      alert("Konfigurasi Webhook & Meta Conversion API berhasil disimpan!");
    }, 800);
  };

  // Real browser dynamic CSV exporter for Leads
  const exportLeadsToCSV = () => {
    if (leads.length === 0) return;

    // Build headers Row
    const headers = ["ID", "Nama Prospek", "WhatsApp", "Pekerjaan", "Domisili", "Proyek", "Tipe Minat", "Status", "Kategori", "Sumber", "Tanggal Masuk"];
    
    // Build rows contents
    const rows = leads.map(l => [
      l.id,
      `"${l.nama.replace(/"/g, '""')}"`,
      l.nomorWa,
      `"${l.pekerjaan.replace(/"/g, '""')}"`,
      `"${l.domisili.replace(/"/g, '""')}"`,
      `"${l.namaProyek.replace(/"/g, '""')}"`,
      `"${l.typeMinat.replace(/"/g, '""')}"`,
      `"${l.status}"`,
      `"${l.kategoriLeads}"`,
      `"${l.sumberLeads}"`,
      l.createdAt
    ]);

    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `best_crm_leads_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Reset to initial dummy spreadsheet databases
  const handlePurgeDatabase = () => {
    if (confirm("Apakah Anda yakin ingin mengatur ulang data CRM? Tindakan ini akan menghapus data yang baru Anda tambahkan dan mengembalikan data bawaan spreadsheet 'Arcadia Townhouse'.")) {
      localStorage.removeItem("best_crm_leads");
      localStorage.removeItem("best_crm_activities");
      localStorage.removeItem("best_crm_team_members");
      localStorage.removeItem("best_crm_projects");
      localStorage.removeItem("best_crm_current_user");
      alert("Database dibersihkan. Refresh halaman untuk memuat ulang data default.");
      window.location.reload();
    }
  };

  const handleAddMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!newMember.name.trim() || !newMember.email.trim() || !newMember.phone.trim()) {
      setFormError("Mohon lengkapi seluruh kolom profil wajib (Nama, Email, Telepon)!");
      return;
    }

    if (!newMember.email.includes("@")) {
      setFormError("Format alamat surel/email tidak valid!");
      return;
    }

    const emailTaken = teamMembers.some(
      m => m.email.toLowerCase() === newMember.email.trim().toLowerCase()
    );

    if (emailTaken) {
      setFormError(`Sistem mendeteksi email "${newMember.email}" sudah digunakan oleh personil lain!`);
      return;
    }

    // Call dynamic context add
    addTeamMember({
      name: newMember.name.trim(),
      email: newMember.email.trim().toLowerCase(),
      password: newMember.password.trim() || "password123",
      role: newMember.role,
      phone: newMember.phone.trim(),
      avatar: newMember.avatar,
      assignedProject: newMember.role === "Admin" ? undefined : newMember.assignedProject,
      kpiTarget: {
        calls: Number(newMember.calls) || 0,
        surveys: Number(newMember.surveys) || 0,
        closings: Number(newMember.closings) || 0,
        whatsappBlast: Number(newMember.whatsappBlast) || 0,
        postingSosmed: Number(newMember.postingSosmed) || 0,
      }
    });

    // Reset Form Input State
    setNewMember({
      name: "",
      email: "",
      password: "",
      role: "Sales" as UserRole,
      phone: "628",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
      assignedProject: projects[0]?.name || "Arcadia Townhouse",
      calls: 100,
      surveys: 15,
      closings: 2,
      whatsappBlast: 50,
      postingSosmed: 3,
    });

    setShowAddModal(false);
  };

  const handleRoleChangePresets = (selectedRole: UserRole) => {
    // Fill realistic target indicators based on role
    let calls = 100;
    let surveys = 5;
    let closings = 1;
    let waBlast = 50;
    let posting = 2;

    if (selectedRole === "Sales") {
      calls = 150;
      surveys = 15;
      closings = 4;
      waBlast = 80;
      posting = 3;
    } else if (selectedRole === "Manager") {
      calls = 80;
      surveys = 20;
      closings = 10;
      waBlast = 20;
      posting = 1;
    } else if (selectedRole === "CS") {
      calls = 250;
      surveys = 2;
      closings = 0;
      waBlast = 150;
      posting = 0;
    } else if (selectedRole === "Admin") {
      calls = 20;
      surveys = 0;
      closings = 0;
      waBlast = 10;
      posting = 0;
    }

    setNewMember(prev => ({
      ...prev,
      role: selectedRole,
      calls,
      surveys,
      closings,
      whatsappBlast: waBlast,
      postingSosmed: posting
    }));
  };

  return (
    <div className="space-y-6">
      
      {/* Visual Title Grid */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 font-sans tracking-tight">System Configuration & User Management</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Kelola hak akses role personil, tambahkan agen baru, hubungkan webhook, dan cadangkan spreadsheet.</p>
        </div>

        {/* Tab Selector Pill Button Group */}
        <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200/60 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab("team")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-all ${
              activeTab === "team"
                ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-slate-50 shadow-sm"
                : "text-slate-550 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <Users className="w-4 h-4 text-blue-600" />
            <span>Anggota Tim ({teamMembers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("integrations")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-all ${
              activeTab === "integrations"
                ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-slate-50 shadow-sm"
                : "text-slate-550 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <Globe className="w-4 h-4 text-orange-500" />
            <span>Integrasi & Webhook</span>
          </button>
        </div>
      </div>

      {activeTab === "team" ? (
        /* ======================== TAB 2: TEAM & MEMBERS LIST & CREATE ======================== */
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 flex items-center justify-center text-blue-600">
                  <Contact2 className="w-4.5 h-4.5 text-blue-600" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Daftar Akun Pengguna Aktif</h3>
                  <p className="text-[10px] text-slate-400">Total registrasi terenkripsi di spreadsheet terintegrasi</p>
                </div>
              </div>

              {/* Action trigger button */}
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-900/15 cursor-pointer hover:scale-102 transition-all shrink-0"
              >
                <UserPlus className="w-4.5 h-4.5" />
                <span>Tambah Anggota Tim</span>
              </button>
            </div>

            {/* Team Grid cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {teamMembers.map((member) => (
                <div 
                  key={member.id}
                  className="bg-slate-50 dark:bg-slate-950/50 rounded-2xl border border-slate-200/70 dark:border-slate-805/40 p-4 relative group hover:border-blue-500/40 hover:shadow-md transition-all duration-200 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    
                    {/* Header: Avatar, Name, Role */}
                    <div className="flex items-start gap-3">
                      <div className="relative shrink-0">
                        <img 
                          src={member.avatar} 
                          alt={member.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-800"
                        />
                        <span className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 ${
                          member.role === "Admin" ? "bg-red-500" :
                          member.role === "Manager" ? "bg-purple-500" :
                          member.role === "Sales" ? "bg-emerald-500" : "bg-sky-500"
                        }`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className={`inline-block text-[9px] font-extrabold uppercase tracking-wide px-1.5 py-0.25 rounded-md mb-1 ${
                          member.role === "Admin" ? "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400" :
                          member.role === "Manager" ? "bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400" :
                          member.role === "Sales" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" :
                          "bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-450"
                        }`}>
                          {member.role}
                        </span>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">{member.name}</h4>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                          <Mail className="w-3 h-3 text-slate-405 shrink-0" />
                          <span className="truncate">{member.email}</span>
                        </div>
                      </div>
                    </div>

                    {/* Meta info phone, project assigned */}
                    <div className="text-[10px] text-slate-600 dark:text-slate-400 space-y-1 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium">WhatsApp:</span>
                        <span className="font-mono font-bold text-slate-850 dark:text-slate-200">+{member.phone}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-medium font-sans">Proyek:</span>
                        <span className="font-medium text-slate-800 dark:text-slate-350">{member.assignedProject || "Seluruh Proyek"}</span>
                      </div>
                    </div>

                    {/* Target KPI Section */}
                    {member.kpiTarget && (
                      <div className="pt-2 border-t border-slate-205/60 dark:border-slate-800">
                        <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-400 block mb-1.5 flex items-center gap-1">
                          <Target className="w-3 h-3 text-orange-500" />
                          <span>Target KPI Harian & Bulanan</span>
                        </span>
                        
                        <div className="grid grid-cols-2 gap-1.5 text-[9.5px]">
                          <div className="flex items-center justify-between p-1 bg-white/45 dark:bg-slate-900/30 rounded px-1.5 border border-slate-100 dark:border-slate-800/50">
                            <span className="text-slate-400">Telfon:</span>
                            <span className="font-bold font-mono text-slate-700 dark:text-slate-300">{member.kpiTarget.calls}</span>
                          </div>
                          <div className="flex items-center justify-between p-1 bg-white/45 dark:bg-slate-900/30 rounded px-1.5 border border-slate-100 dark:border-slate-800/50">
                            <span className="text-slate-400">Survei:</span>
                            <span className="font-bold font-mono text-slate-700 dark:text-slate-300">{member.kpiTarget.surveys}</span>
                          </div>
                          <div className="flex items-center justify-between p-1 bg-white/45 dark:bg-slate-900/30 rounded px-1.5 border border-slate-100 dark:border-slate-800/50">
                            <span className="text-slate-400">WA Blast:</span>
                            <span className="font-bold font-mono text-slate-700 dark:text-slate-300">{member.kpiTarget.whatsappBlast || 0}</span>
                          </div>
                          <div className="flex items-center justify-between p-1 bg-white/45 dark:bg-slate-900/30 rounded px-1.5 border border-slate-100 dark:border-slate-800/50">
                            <span className="text-slate-400">Closing:</span>
                            <span className="font-bold font-mono text-slate-705 dark:text-slate-300">{member.kpiTarget.closings}</span>
                          </div>
                        </div>
                      </div>
                    )}

                  </div>

                  <div className="text-[9px] text-slate-400 dark:text-slate-500 italic text-right mt-3 pt-2 border-t border-slate-100 dark:border-slate-800/30 flex items-center justify-between">
                    <span className="font-bold">ID: {member.id}</span>
                    <span>Sandi: {member.password ? "••••••" : "Tidak Diset"}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* ======================== TAB 1: PREVIOUS ORIGINAL SYSTEM & INTEGRATIONS ======================== */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Card Gemini AI & API Key Configuration */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4.5 h-4.5 text-purple-600 dark:text-purple-400" />
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Google Gemini AI API Key
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border border-purple-100 dark:border-purple-900/50 uppercase">
                  Gemini-2.0-Flash Active
                </span>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Konfigurasikan Kunci API Google Gemini untuk mengaktifkan fitur Asisten AI, Analisis Kualitas Lead, Prediksi Probability Closing, dan Pembuat Draf Pesan WhatsApp Follow-up Otomatis.
              </p>

              <form onSubmit={handleSaveGeminiKey} className="space-y-4">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Key className="w-3.5 h-3.5 text-slate-400" />
                      <span>Google Gemini API Key *</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowGeminiKey(!showGeminiKey)}
                      className="text-[9px] text-purple-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      {showGeminiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showGeminiKey ? "Sembunyikan" : "Tampilkan"}</span>
                    </button>
                  </label>
                  <div className="relative flex items-center gap-2">
                    <input
                      type={showGeminiKey ? "text" : "password"}
                      value={geminiApiKeyInput}
                      onChange={(e) => setGeminiApiKeyInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-purple-500"
                      placeholder="Masukkan AIzaSy... (Atau kosongkan jika menggunakan Secrets Server)"
                    />
                    <button
                      type="button"
                      onClick={handleTestGeminiKey}
                      disabled={testingGemini}
                      className="px-3 py-2 bg-purple-100 dark:bg-purple-950/80 hover:bg-purple-200 dark:hover:bg-purple-900 text-purple-700 dark:text-purple-300 font-bold rounded-lg text-[11px] shrink-0 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {testingGemini ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                      <span>{testingGemini ? "Menguji..." : "Uji Koneksi"}</span>
                    </button>
                  </div>
                  <div className="mt-2.5 p-2.5 rounded-lg bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/80 text-[10.5px] text-blue-900 dark:text-blue-200 space-y-1">
                    <p className="font-bold flex items-center gap-1 text-blue-700 dark:text-blue-300">
                      <span>💡 Panduan API Key Resmi Google Gemini:</span>
                    </p>
                    <p>
                      • API Key resmi dari Google AI Studio <strong>wajib berawalan `AIzaSy...`</strong>.
                    </p>
                    <p>
                      • Jika kunci diawali `AQ...`, itu adalah token sesi browser sementara (bukan API Key). Silakan buka <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="underline font-bold hover:text-blue-600">Google AI Studio API Keys</a> untuk membuat kunci resmi.
                    </p>
                  </div>

                  <div className="flex items-center justify-between mt-1.5 text-[9.5px]">
                    <span className="text-slate-400">
                      Kunci tersimpan aman secara lokal di browser Anda untuk memanggil endpoint server AI.
                    </span>
                    <a
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-purple-600 dark:text-purple-400 hover:underline font-medium flex items-center gap-0.5"
                    >
                      <span>Dapatkan API Key Gratis</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>

                {geminiTestStatus.status !== "idle" && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                      geminiTestStatus.status === "success"
                        ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                        : geminiTestStatus.status === "error"
                        ? "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300"
                        : geminiTestStatus.status === "simulation"
                        ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300"
                        : "bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800 text-purple-800 dark:text-purple-300"
                    }`}
                  >
                    {geminiTestStatus.status === "testing" && <RefreshCw className="w-4 h-4 animate-spin shrink-0 mt-0.5" />}
                    {geminiTestStatus.status === "success" && <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                    {geminiTestStatus.status === "error" && <XCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                    {geminiTestStatus.status === "simulation" && <Info className="w-4 h-4 shrink-0 mt-0.5" />}
                    <div className="space-y-0.5">
                      <p className="font-semibold text-[11px] leading-tight">
                        {geminiTestStatus.status === "testing" && "Sedang Menguji Kunci API..."}
                        {geminiTestStatus.status === "success" && "Status Koneksi: AKTIF (200 OK)"}
                        {geminiTestStatus.status === "error" && "Status Koneksi: GAGAL"}
                        {geminiTestStatus.status === "simulation" && "Status Koneksi: MODE SIMULASI"}
                      </p>
                      <p className="text-[10px] opacity-90">{geminiTestStatus.message}</p>
                    </div>
                  </div>
                )}

                <div className="border-t border-slate-100 dark:border-slate-800 pt-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingGeminiKey}
                    className="px-5 py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-purple-900/10 cursor-pointer"
                  >
                    {savingGeminiKey ? "Menyimpan..." : "Simpan API Key Gemini"}
                  </button>
                </div>
              </form>
            </div>

            {/* Card 0: Integrasi Otomatis Ping CRM */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Phone className="w-4.5 h-4.5 text-emerald-500" />
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Integrasi Otomatis Ping CRM</h3>
                </div>
                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50 uppercase animate-pulse">
                  Connected & Active
                </span>
              </div>

              <div className="space-y-3.5 text-xs text-slate-500">
                <p className="leading-relaxed">
                  Hubungkan database <strong>BEST CRM</strong> dengan akun <strong>Ping CRM</strong> Anda secara real-time. Ketika chat WhatsApp baru masuk ke nomor admin CS masing-masing, data prospek (Nama, Telepon, Tanggal, dan CS Penerima) akan otomatis terdaftar di BEST CRM tanpa input manual.
                </p>

                {/* Webhook URL copy section */}
                <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-150 dark:border-slate-850 rounded-xl space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Target Webhook URL (Salin ke Panel Ping CRM)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={`${window.location.origin}/api/webhooks/ping-crm`}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-emerald-600 dark:text-emerald-400 text-[11px] focus:outline-none focus:ring-0"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/api/webhooks/ping-crm`);
                        alert("URL Webhook berhasil disalin!");
                      }}
                      className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-[11px] shrink-0 transition-colors cursor-pointer"
                    >
                      Salin URL
                    </button>
                  </div>
                  <span className="text-[9px] text-slate-400 block mt-1">
                    Masukkan URL di atas ke kolom <strong>Webhook URL</strong> pada menu Integrasi / Webhook di panel Ping CRM Anda.
                  </span>
                </div>
              </div>
            </div>

            {/* Card 1: Webhook WhatsApp & Auto Rotation */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <Globe className="w-4.5 h-4.5 text-blue-600" />
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Sumber Data & Webhook WhatsApp</h3>
              </div>

              <form onSubmit={handleSaveSimulatedSettings} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">WhatsApp Gateway Callback Token Verification</label>
                    <input
                      type="password"
                      value="******************************"
                      disabled
                      className="w-full px-3 py-2 rounded-lg border border-slate-250 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-950/60 font-mono text-slate-400 cursor-not-allowed"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">WhatsApp Webhook Target URL</label>
                    <input
                      type="text"
                      required
                      value={waWebhookUrl}
                      onChange={(e) => setWaWebhookUrl(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-slate-800 dark:text-slate-100 focus:outline-none"
                    />
                    <span className="text-[9.5px] text-slate-400 mt-1 block">Semua rekam aktivitas follow up (tahapan 1-14) akan diteruskan ke webhook HTTP POST di atas jika dikonfigurasi.</span>
                  </div>
                </div>

                <div className="p-3.5 bg-blue-50/50 dark:bg-blue-950/15 border border-blue-100 dark:border-blue-900 rounded-xl text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-blue-700 dark:text-blue-400 leading-none">
                    <FileCheck2 className="w-4 h-4 text-orange-500" />
                    <span>Auto-Rotation Sales Leads (Round Robin)</span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Ketika prospek baru masuk melalui Meta Ads, sistem secara otomatis akan membagikan tugas tindak lanjut kepada tim sales secara merata.
                  </p>
                  <div className="pt-2 flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="auto-rot"
                      checked={autoRotateSales}
                      onChange={(e) => setAutoRotateSales(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                    />
                    <label htmlFor="auto-rot" className="font-semibold text-slate-700 dark:text-slate-350 cursor-pointer text-[10px]">Aktifkan Pembagian Round Robin Adil</label>
                  </div>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-5 py-2.5 bg-blue-800 hover:bg-blue-900 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-blue-900/10 cursor-pointer"
                  >
                    {savingSettings ? "Menyimpan..." : "Simpan Konfigurasi Webhook"}
                  </button>
                </div>
              </form>
            </div>

            {/* Card 2: Meta Ads Conversion API (CAPI) Integration */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4.5 h-4.5 text-blue-600" />
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Meta Ads Conversion API (CAPI)</h3>
                </div>
                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900 uppercase">
                  Otomatis & Real-Time
                </span>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Kirimkan data aktivitas prospek secara server-side ke Meta Ads Manager ketika terjadi perubahan status leads. CAPI membantu meningkatkan akurasi atribusi iklan Facebook Anda dan mengoptimalkan Cost Per Lead (CPL) secara cerdas.
              </p>

              <form onSubmit={handleSaveSimulatedSettings} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1 flex items-center gap-1">
                      <Key className="w-3.5 h-3.5 text-slate-400" />
                      <span>Meta Ads Pixel ID *</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={pixelIdInput}
                      onChange={(e) => setPixelIdInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-slate-800 dark:text-slate-200 focus:outline-none"
                      placeholder="Contoh: 9081237731"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1 flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Shield className="w-3.5 h-3.5 text-slate-400" />
                        <span>Meta Access Token (CAPI) *</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowToken(!showToken)}
                        className="text-[9px] text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showToken ? "Sembunyikan" : "Tampilkan"}</span>
                      </button>
                    </label>
                    <div className="relative">
                      <input
                        type={showToken ? "text" : "password"}
                        required
                        value={accessTokenInput}
                        onChange={(e) => setAccessTokenInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-slate-800 dark:text-slate-200 focus:outline-none"
                        placeholder="EAABw..."
                      />
                    </div>
                  </div>
                </div>

                {/* Event mapping info helper */}
                <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-150 dark:border-slate-850 rounded-xl">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-blue-500" />
                    <span>Pemetaan Event Status BEST CRM ke Meta Ads (Conversion API)</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10.5px]">
                    <div className="flex items-center justify-between p-1.5 rounded bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">Prospek (Cold, Warm, Hot)</span>
                      <span className="font-bold font-mono text-blue-600">→ Lead</span>
                    </div>
                    <div className="flex items-center justify-between p-1.5 rounded bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">Kunjungan Survei (Survey)</span>
                      <span className="font-bold font-mono text-purple-600">→ Schedule</span>
                    </div>
                    <div className="flex items-center justify-between p-1.5 rounded bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">Tanda Jadi (Booking)</span>
                      <span className="font-bold font-mono text-yellow-600">→ InitiateCheckout</span>
                    </div>
                    <div className="flex items-center justify-between p-1.5 rounded bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                      <span className="text-slate-500">Akad / Pelunasan (Closing)</span>
                      <span className="font-bold font-mono text-emerald-600">→ Purchase</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-5 py-2.5 bg-blue-800 hover:bg-blue-900 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-blue-900/15 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{savingSettings ? "Menyimpan..." : "Simpan Konfigurasi Meta Ads CAPI"}</span>
                  </button>
                </div>
              </form>

              {/* Event logs terminal log screen */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Terminal className="w-4 h-4 text-emerald-500" />
                    <h4 className="text-[11px] font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                      Konsol Real-Time Event Meta CAPI Logs
                    </h4>
                  </div>
                  {metaConversionLogs.length > 0 && (
                    <button
                      onClick={clearMetaLogs}
                      className="flex items-center gap-1 px-2.5 py-1 text-[9.5px] font-bold text-red-650 bg-red-50 hover:bg-red-100 rounded-lg border border-red-205 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Bersihkan Logs</span>
                    </button>
                  )}
                </div>

                {metaConversionLogs.length === 0 ? (
                  <div className="bg-slate-950 rounded-xl p-4 border border-slate-850 text-center font-mono text-[10px] text-slate-500">
                    <span className="block mb-1">📟 Menunggu Event Transisi Status Leads...</span>
                    <span className="text-[9px] text-slate-600">
                      Pindahkan status leads di halaman pipeline (Kanban) atau perbarui status lead untuk melihat JSON payload Meta CAPI dikirim di sini secara instan.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {metaConversionLogs.map((log) => (
                      <div 
                        key={log.id} 
                        className="bg-slate-950 border border-slate-850 rounded-xl overflow-hidden text-[10.5px] font-mono shadow-inner text-left"
                      >
                        <div 
                          onClick={() => setSelectedLogId(selectedLogId === log.id ? null : log.id)}
                          className="p-3 flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-slate-900/60 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${
                              log.status === "success" 
                                ? "bg-emerald-500 animate-pulse" 
                                : (log.status === "simulated" ? "bg-blue-500 animate-pulse" : "bg-red-500")
                            }`} />
                            <span className="text-slate-450 text-[9px]">
                              {new Date(log.timestamp).toLocaleTimeString("id-ID")}
                            </span>
                            <span className="font-bold text-slate-100">{log.eventName}</span>
                            <span className="text-slate-400">({log.leadName})</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                              log.status === "success"
                                ? "bg-emerald-950/85 text-emerald-400 border border-emerald-900"
                                : (log.status === "simulated" 
                                    ? "bg-blue-950/85 text-blue-400 border border-blue-900"
                                    : "bg-red-950/85 text-red-400 border border-red-900")
                            }`}>
                              {log.status === "success" ? "LIVE SENT" : (log.status === "simulated" ? "SIMULASI" : "FAILED")}
                            </span>
                            <span className="text-slate-400 text-[10px]">
                              {selectedLogId === log.id ? "▲" : "▼"}
                            </span>
                          </div>
                        </div>

                        {selectedLogId === log.id && (
                          <div className="px-3 pb-3 border-t border-slate-850 bg-slate-950 pt-2.5 space-y-2.5 text-[10px] leading-relaxed text-slate-300">
                            {log.reason && (
                              <div className="p-2 bg-slate-900 text-blue-400 border border-blue-950 rounded-lg">
                                <span className="font-bold">Keterangan:</span> {log.reason}
                              </div>
                            )}
                            <div className="space-y-1">
                              <div className="text-slate-450 uppercase text-[8.5px] font-bold tracking-wider">Payload Event JSON:</div>
                              <pre className="bg-slate-900 p-2 rounded-lg border border-slate-850 overflow-x-auto text-[10px] text-emerald-400 max-h-48 text-left">
                                {JSON.stringify(log.payload, null, 2)}
                              </pre>
                            </div>
                            {log.response && (
                              <div className="space-y-1">
                                <div className="text-slate-450 uppercase text-[8.5px] font-bold tracking-wider">Respon Facebook Server:</div>
                                <pre className="bg-slate-900 p-2 rounded-lg border border-slate-850 overflow-x-auto text-[10px] text-slate-300 text-left font-mono">
                                  {JSON.stringify(log.response, null, 2)}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            
            {/* Export Data Module */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5">
              <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                <Database className="w-4.5 h-4.5 text-orange-500" />
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Ekspor Database & CSV</h3>
              </div>
              
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Unduh salinan penuh seluruh data leads saat ini langsung ke komputer Anda dalam format yang kompatibel dengan Microsoft Excel atau Google Sheets.
              </p>

              <button
                onClick={exportLeadsToCSV}
                className="w-full py-2.5 bg-slate-900 dark:bg-blue-600 hover:bg-slate-805 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all hover:opacity-90 shadow shadow-slate-950/20 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0 text-orange-400" />
                <span>Unduh CSV Leads Database ({leads.length} Records)</span>
              </button>
            </div>

            {/* Wipe / Factory Reset Tool */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-808 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5">
              <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2 text-red-500">
                <ShieldAlert className="w-4.5 h-4.5" />
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Database Purge & Reset</h3>
              </div>
              
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Tindakan ini akan menghapus permanen semua modifikasi data klien, catatan follow-up, serta log harian dari cache browser and menyetel ulang data default.
              </p>

              <button
                onClick={handlePurgeDatabase}
                className="w-full py-2 bg-red-50 hover:bg-red-100 text-red-650 text-xs font-bold rounded-xl border border-red-205 transition-colors cursor-pointer"
              >
                Muat Ulang Data Default Sheet
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ======================= REGISTRATION MODAL FORM DIALOG ======================= */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-55 flex items-center justify-center p-4 overflow-y-auto">
            
            {/* Dark Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAddModal(false)}
              className="fixed inset-0 bg-slate-950"
            />

            {/* Modal Dialog Card Container */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ type: "spring", duration: 0.45 }}
              className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-205 dark:border-slate-800 rounded-3xl shadow-2xl z-10 overflow-hidden my-8"
            >
              {/* Blue glowing header highlight effect */}
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-blue-500 via-sky-600 to-indigo-600" />

              {/* Header */}
              <div className="h-16 flex items-center justify-between px-6 sm:px-8 border-b border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-blue-600" />
                  <span className="font-extrabold text-sm text-slate-900 dark:text-slate-100">Registrasi Anggota Tim Baru</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-650 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-all"
                  title="Tutup form"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddMemberSubmit} className="p-6 sm:p-8 space-y-5 max-h-[75vh] overflow-y-auto">
                {formError && (
                  <div className="p-3.5 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 border border-red-200/50 dark:border-red-900/30 rounded-xl flex items-start gap-2 text-xs font-semibold leading-relaxed">
                    <ShieldAlert className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Profil Utama fields group */}
                <div>
                  <h4 className="text-[10px] uppercase font-extrabold tracking-wider text-slate-400 mb-3 block">1. Profil Utama & Akses Otentikasi</h4>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    
                    {/* Full Name */}
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-450 block mb-1">Nama Lengkap *</label>
                      <input
                        type="text"
                        required
                        placeholder="contoh: Sarah Amelia"
                        value={newMember.name}
                        onChange={(e) => setNewMember(prev => ({ ...prev, name: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-150 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    {/* Role Selection dropdown */}
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-450 block mb-1">Role / Peran Akses *</label>
                      <select
                        value={newMember.role}
                        onChange={(e) => handleRoleChangePresets(e.target.value as UserRole)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-150 font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="Sales">Sales (Agent Follow-Up)</option>
                        <option value="Manager">Manager (Supervisory & Projects)</option>
                        <option value="CS">CS (Customer Relations)</option>
                        <option value="Admin">Admin (Full System Dashboard)</option>
                      </select>
                    </div>

                    {/* Email */}
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-450 block mb-1">Alamat Email Kerja *</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Mail className="w-4 h-4" /></span>
                        <input
                          type="email"
                          required
                          placeholder="sarah@bestproperty.com"
                          value={newMember.email}
                          onChange={(e) => setNewMember(prev => ({ ...prev, email: e.target.value }))}
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-850 dark:text-slate-150 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    {/* Password */}
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-450 block mb-1">Password Akses Baru *</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Lock className="w-4 h-4" /></span>
                        <input
                          type="text"
                          placeholder="kosongkan untuk default: password123"
                          value={newMember.password}
                          onChange={(e) => setNewMember(prev => ({ ...prev, password: e.target.value }))}
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-850 dark:text-slate-150 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    {/* Phone WhatsApp */}
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-450 block mb-1">No. WhatsApp * (Format Angka)</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Phone className="w-4 h-4" /></span>
                        <input
                          type="text"
                          required
                          placeholder="contoh: 628123456789"
                          value={newMember.phone}
                          onChange={(e) => setNewMember(prev => ({ ...prev, phone: e.target.value }))}
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-850 dark:text-slate-150 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>

                    {/* Assigned Project (Disabled for Admin) */}
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-450 block mb-1">
                        Penugasan Proyek Perumahan {newMember.role === "Admin" && "(Tidak Berlaku untuk Admin)"}
                      </label>
                      <select
                        disabled={newMember.role === "Admin"}
                        value={newMember.assignedProject}
                        onChange={(e) => setNewMember(prev => ({ ...prev, assignedProject: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-150 disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="All Projects">Seluruh Proyek (All Proyek)</option>
                        {projects.map(p => (
                          <option key={p.id} value={p.name}>{p.name}</option>
                        ))}
                      </select>
                    </div>

                  </div>
                </div>

                {/* KPI Targets Fields Group */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-805">
                  <div className="flex items-center gap-1.5 mb-3">
                    <Target className="w-4 h-4 text-blue-600 shrink-0" />
                    <h4 className="text-[10px] uppercase font-extrabold tracking-wider text-slate-400 block">2. Standard Target KPI Performa ({newMember.role})</h4>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                    {/* Calls Goal */}
                    <div>
                      <label className="text-[9px] uppercase font-bold text-slate-450 block mb-1">Calls (Telepon Harian)</label>
                      <input
                        type="number"
                        min="0"
                        value={newMember.calls}
                        onChange={(e) => setNewMember(prev => ({ ...prev, calls: Number(e.target.value) || 0 }))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-center font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* Surveys Goal */}
                    <div>
                      <label className="text-[9px] uppercase font-bold text-slate-450 block mb-1 font-sans">Surveys (Survey Lokasi)</label>
                      <input
                        type="number"
                        min="0"
                        value={newMember.surveys}
                        onChange={(e) => setNewMember(prev => ({ ...prev, surveys: Number(e.target.value) || 0 }))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-center font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* Closings Goal */}
                    <div>
                      <label className="text-[9px] uppercase font-bold text-slate-450 block mb-1">Unit Closings (Bulanan)</label>
                      <input
                        type="number"
                        min="0"
                        value={newMember.closings}
                        onChange={(e) => setNewMember(prev => ({ ...prev, closings: Number(e.target.value) || 0 }))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-center font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* WA Blast Goal */}
                    <div>
                      <label className="text-[9px] uppercase font-bold text-slate-450 block mb-1">WA Blast (Pesan/Hari)</label>
                      <input
                        type="number"
                        min="0"
                        value={newMember.whatsappBlast}
                        onChange={(e) => setNewMember(prev => ({ ...prev, whatsappBlast: Number(e.target.value) || 0 }))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-center font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* Posting Goal */}
                    <div className="col-span-2 sm:col-span-1">
                      <label className="text-[9px] uppercase font-bold text-slate-450 block mb-1">Posting (Sosmed/Hari)</label>
                      <input
                        type="number"
                        min="0"
                        value={newMember.postingSosmed}
                        onChange={(e) => setNewMember(prev => ({ ...prev, postingSosmed: Number(e.target.value) || 0 }))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-center font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Avatar Presets Selection Grid */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-805">
                  <div className="flex items-center gap-1.5 mb-3">
                    <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                    <h4 className="text-[10px] uppercase font-extrabold tracking-wider text-slate-400 block">3. Pilih Foto Profil Anggota Tim (Avatar)</h4>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 pt-1">
                    {avatarPresets.map((avatarItem, idx) => {
                      const isSelected = newMember.avatar === avatarItem.url;
                      return (
                        <div
                          key={idx}
                          onClick={() => setNewMember(prev => ({ ...prev, avatar: avatarItem.url }))}
                          className={`relative border-2 rounded-2xl p-1 text-center cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-all ${
                            isSelected 
                              ? "border-blue-500 bg-blue-50/25 dark:bg-blue-950/20" 
                              : "border-slate-150 dark:border-slate-800/80"
                          }`}
                        >
                          <img 
                            src={avatarItem.url} 
                            alt={avatarItem.name} 
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-xl object-cover mx-auto"
                          />
                          <p className="text-[9px] text-slate-450 mt-1 font-semibold leading-none truncate">{avatarItem.name}</p>
                          {isSelected && (
                            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-bold shadow">✓</span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3">
                    <label className="text-[9px] uppercase font-bold text-slate-450 block mb-1">Atau Masukkan URL Gambar Berbeda (Opsional)</label>
                    <input
                      type="text"
                      placeholder="https://example.com/folder/photo.jpg"
                      value={newMember.avatar}
                      onChange={(e) => setNewMember(prev => ({ ...prev, avatar: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[10.5px] font-mono text-slate-700 dark:text-slate-300 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Footer buttons of action */}
                <div className="pt-4 border-t border-slate-155 dark:border-slate-805/80 flex flex-col sm:flex-row sm:items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="order-2 sm:order-1 px-5 py-2.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-650 dark:text-slate-300 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    Batalkan Registrasi
                  </button>
                  <button
                    type="submit"
                    className="order-1 sm:order-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-900/10 hover:scale-102 cursor-pointer transition-all flex items-center justify-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Daftarkan Anggota Baru</span>
                  </button>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
