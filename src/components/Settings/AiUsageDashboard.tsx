import React, { useEffect, useState } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  Download,
  UserPlus,
  Ban,
  Save,
  Activity,
  DollarSign,
  Users,
  FileText,
  Lock,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { useCRM } from "../../context/CRMContext";
import {
  AiSessionStatusResponse,
  bootstrapAiOwner,
  downloadAiLogsExport,
  extractErrorMessage,
  getAiAdminOverview,
  getAiAuditLogs,
  getAiSessionStatus,
  getAiUsageLogs,
  revokeAiIdentity,
  updateAiGlobalConfig,
  updateAiUserQuota,
  upsertAiIdentity,
  verifyAiAuditChain,
} from "../../lib/geminiClient";
import { AiSessionGate } from "../AiSessionGate";

function formatUsdFromMicro(microUsd: number): string {
  const usd = (Number(microUsd) || 0) / 1_000_000;
  return `$${usd.toFixed(4)}`;
}

export const AiUsageDashboard: React.FC = () => {
  const { currentUser, activeTeamMembers } = useCRM();

  const [sessionStatus, setSessionStatus] = useState<AiSessionStatusResponse | null>(null);
  const [overview, setOverview] = useState<any>(null);
  const [usageLogs, setUsageLogs] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditVerifyResult, setAuditVerifyResult] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<"users" | "global" | "usage" | "audit">("users");

  // Bootstrap Owner state (one-time)
  const [bootstrapToken, setBootstrapToken] = useState("");
  const [bootstrapEmail, setBootstrapEmail] = useState(currentUser?.email || "");
  const [bootstrapPasscode, setBootstrapPasscode] = useState("");

  // Enroll / update identity form state
  const [selectedTeamMemberId, setSelectedTeamMemberId] = useState("");
  const [enrollRole, setEnrollRole] = useState<"owner" | "admin" | "sales" | "viewer">("sales");
  const [enrollPasscode, setEnrollPasscode] = useState("");

  // Per-user quota editing draft map
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, any>>({});

  // Global config form draft
  const [globalDraft, setGlobalDraft] = useState<any>(null);

  const isOwner = sessionStatus?.session?.aiRole === "owner";
  const isAdminOrOwner = sessionStatus?.session?.aiRole === "owner" || sessionStatus?.session?.aiRole === "admin";

  const loadAdminData = async (sess: AiSessionStatusResponse) => {
    if (!sess.configured || !sess.authenticated || (sess.session?.aiRole !== "owner" && sess.session?.aiRole !== "admin")) {
      setOverview(null);
      setUsageLogs([]);
      setAuditLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [ov, uLogs, aLogs] = await Promise.all([
        getAiAdminOverview(),
        getAiUsageLogs(100),
        getAiAuditLogs(100),
      ]);
      if (ov?.success) {
        setOverview(ov);
        setGlobalDraft({
          ...ov.globalConfig,
          dailySpendUsd: ((ov.globalConfig?.globalDailySpendLimitMicroUsd || 0) / 1_000_000).toFixed(2),
          monthlySpendUsd: ((ov.globalConfig?.globalMonthlySpendLimitMicroUsd || 0) / 1_000_000).toFixed(2),
          maxSingleRequestUsd: ((ov.globalConfig?.maxSingleRequestCostMicroUsd || 0) / 1_000_000).toFixed(4),
        });
        const drafts: Record<string, any> = {};
        for (const u of ov.users || []) {
          drafts[u.identity.userId] = { ...u.quota };
        }
        setQuotaDrafts(drafts);
      }
      if (uLogs?.logs) setUsageLogs(uLogs.logs);
      if (aLogs?.logs) setAuditLogs(aLogs.logs);
    } finally {
      setLoading(false);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    const sess = await getAiSessionStatus();
    setSessionStatus(sess);
    await loadAdminData(sess);
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction("bootstrap");
    setNotice(null);
    const res = await bootstrapAiOwner({
      bootstrapToken: bootstrapToken.trim(),
      userId: currentUser?.id || `owner-${Date.now()}`,
      displayName: currentUser?.name || "Owner BEST CRM",
      email: bootstrapEmail.trim(),
      initialPasscode: bootstrapPasscode.trim() || undefined,
      useFirebaseToken: true,
    });
    if (res.success) {
      setBootstrapToken("");
      setBootstrapPasscode("");
      setNotice({ type: "success", text: res.message || "Bootstrap Owner berhasil!" });
      await loadAll();
    } else {
      setNotice({ type: "error", text: extractErrorMessage(res.error, "Bootstrap Owner gagal.") });
    }
    setBusyAction(null);
  };

  const handleToggleKillSwitch = async () => {
    if (!overview?.globalConfig || !isOwner) return;
    const nextVal = !overview.globalConfig.emergencyKillSwitch;
    setBusyAction("killswitch");
    setNotice(null);
    const res = await updateAiGlobalConfig({ emergencyKillSwitch: nextVal });
    if (res.success) {
      setNotice({
        type: "success",
        text: nextVal
          ? "Emergency Kill Switch AKTIF. Seluruh akses AI dihentikan sementara; CRM non-AI tetap normal."
          : "Emergency Kill Switch DINONAKTIFKAN. Layanan AI aktif kembali.",
      });
      await loadAll();
    } else {
      setNotice({ type: "error", text: extractErrorMessage(res.error) });
    }
    setBusyAction(null);
  };

  const handleSaveGlobalConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalDraft) return;
    setBusyAction("global");
    setNotice(null);
    const res = await updateAiGlobalConfig({
      globalRpmLimit: Number(globalDraft.globalRpmLimit),
      globalDailyRequestLimit: Number(globalDraft.globalDailyRequestLimit),
      globalMonthlyRequestLimit: Number(globalDraft.globalMonthlyRequestLimit),
      globalMaxConcurrent: Number(globalDraft.globalMaxConcurrent),
      globalDailySpendLimitMicroUsd: Math.round(Number(globalDraft.dailySpendUsd || 0) * 1_000_000),
      globalMonthlySpendLimitMicroUsd: Math.round(Number(globalDraft.monthlySpendUsd || 0) * 1_000_000),
      maxSingleRequestCostMicroUsd: Math.round(Number(globalDraft.maxSingleRequestUsd || 0) * 1_000_000),
      defaultPrimaryGeminiModel: globalDraft.defaultPrimaryGeminiModel,
      defaultFallbackGeminiModel: globalDraft.defaultFallbackGeminiModel,
    });
    if (res.success) {
      setNotice({ type: "success", text: "Konfigurasi global AI Governance berhasil disimpan." });
      await loadAll();
    } else {
      setNotice({ type: "error", text: extractErrorMessage(res.error) });
    }
    setBusyAction(null);
  };

  const handleEnrollUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const member = activeTeamMembers.find((m) => m.id === selectedTeamMemberId);
    if (!member) {
      setNotice({ type: "error", text: "Pilih anggota tim dari daftar terlebih dahulu." });
      return;
    }
    setBusyAction("enroll");
    setNotice(null);
    const res = await upsertAiIdentity({
      userId: member.id,
      displayName: member.name,
      email: member.email,
      aiRole: enrollRole,
      status: "active",
      newPasscode: enrollPasscode.trim() || undefined,
      phoneForWeakCheck: member.phone,
    });
    if (res.success) {
      setEnrollPasscode("");
      setSelectedTeamMemberId("");
      setNotice({ type: "success", text: `Identitas AI untuk ${member.name} berhasil disimpan di Upstash Registry.` });
      await loadAll();
    } else {
      setNotice({ type: "error", text: extractErrorMessage(res.error) });
    }
    setBusyAction(null);
  };

  const handleSaveUserQuota = async (userId: string) => {
    const draft = quotaDrafts[userId];
    if (!draft) return;
    setBusyAction(`quota-${userId}`);
    setNotice(null);
    const res = await updateAiUserQuota(userId, {
      enabled: Boolean(draft.enabled),
      rpmLimit: Number(draft.rpmLimit),
      dailyLimit: Number(draft.dailyLimit),
      monthlyLimit: Number(draft.monthlyLimit),
      maxInputTokens: Number(draft.maxInputTokens),
      maxOutputTokens: Number(draft.maxOutputTokens),
      maxConcurrent: Number(draft.maxConcurrent),
    });
    if (res.success) {
      setNotice({ type: "success", text: "Kuota AI pengguna berhasil diperbarui." });
      await loadAll();
    } else {
      setNotice({ type: "error", text: extractErrorMessage(res.error) });
    }
    setBusyAction(null);
  };

  const handleRevokeUser = async (userId: string, name: string) => {
    setBusyAction(`revoke-${userId}`);
    setNotice(null);
    const res = await revokeAiIdentity(userId);
    if (res.success) {
      setNotice({ type: "success", text: `Akses AI untuk ${name} dicabut instan (${res.revokedSessions || 0} sesi dihapus).` });
      await loadAll();
    } else {
      setNotice({ type: "error", text: extractErrorMessage(res.error) });
    }
    setBusyAction(null);
  };

  const handleVerifyAudit = async () => {
    setBusyAction("verify-audit");
    const res = await verifyAiAuditChain();
    setAuditVerifyResult(res);
    setBusyAction(null);
  };

  const handleExport = async (type: "usage" | "audit", format: "csv" | "ndjson") => {
    setBusyAction(`export-${type}-${format}`);
    const res = await downloadAiLogsExport(type, format);
    if (!res.ok) {
      setNotice({ type: "error", text: res.error || "Gagal mengunduh ekspor." });
    }
    setBusyAction(null);
  };

  return (
    <div className="space-y-5">
      {/* Header & Session Gate */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4.5 h-4.5 text-emerald-600" />
              <span>AI Governance, Kuota Pengguna & Kontrol Biaya (Upstash Server-Only)</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Seluruh identitas AI, kuota atomik, batas anggaran, dan audit log disimpan terpisah di Upstash Redis backend-only (terisolasi dari CRM CRUD).
            </p>
          </div>
          {isAdminOrOwner && (
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh Data</span>
            </button>
          )}
        </div>

        <AiSessionGate
          onSessionChange={(s) => {
            setSessionStatus(s);
            loadAdminData(s);
          }}
        />

        {notice && (
          <div
            className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
              notice.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                : "bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800"
            }`}
          >
            {notice.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}

        {/* One-Time Atomic Owner Bootstrap Form (visible only when server configured & not yet claimed) */}
        {sessionStatus?.configured && !sessionStatus.bootstrapClaimed && (
          <form
            onSubmit={handleBootstrap}
            className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-900 dark:text-indigo-200">
              <Lock className="w-4 h-4 text-indigo-600" />
              <span>Bootstrap Owner Pertama (One-Time Atomic Claim)</span>
            </div>
            <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300">
              Masukkan <code>AI_BOOTSTRAP_TOKEN</code> dari Vercel Environment Variables untuk mengklaim hak akses Owner AI Governance secara permanen. Setelah sukses, segera hapus <code>AI_BOOTSTRAP_TOKEN</code> dari Vercel.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <input
                type="email"
                required
                value={bootstrapEmail}
                onChange={(e) => setBootstrapEmail(e.target.value)}
                placeholder="Email Owner (sesuai AI_BOOTSTRAP_OWNER_EMAIL)"
                className="px-3 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-950 text-xs"
              />
              <input
                type="password"
                required
                value={bootstrapToken}
                onChange={(e) => setBootstrapToken(e.target.value)}
                placeholder="AI_BOOTSTRAP_TOKEN"
                className="px-3 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-950 text-xs font-mono"
              />
              <input
                type="password"
                value={bootstrapPasscode}
                onChange={(e) => setBootstrapPasscode(e.target.value)}
                placeholder="Opsional: AI Passcode Owner (min 6 char)"
                className="px-3 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busyAction === "bootstrap"}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold"
            >
              {busyAction === "bootstrap" ? "Memverifikasi..." : "Klaim Owner AI Governance"}
            </button>
          </form>
        )}
      </div>

      {/* Admin / Owner Governance Controls */}
      {isAdminOrOwner && overview && (
        <div className="space-y-5">
          {/* Emergency Kill Switch + Spend Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div
              className={`p-4 rounded-2xl border ${
                overview.globalConfig?.emergencyKillSwitch
                  ? "bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase text-slate-500">Emergency Kill Switch</span>
                <ShieldAlert className={`w-4 h-4 ${overview.globalConfig?.emergencyKillSwitch ? "text-red-600" : "text-slate-400"}`} />
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-2">
                {overview.globalConfig?.emergencyKillSwitch ? "AI DIHENTIKAN" : "AI AKTIF NORMAL"}
              </div>
              {isOwner ? (
                <button
                  type="button"
                  onClick={handleToggleKillSwitch}
                  disabled={busyAction === "killswitch"}
                  className={`w-full py-1.5 rounded-lg text-xs font-bold text-white transition-colors ${
                    overview.globalConfig?.emergencyKillSwitch
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-red-600 hover:bg-red-700"
                  }`}
                >
                  {overview.globalConfig?.emergencyKillSwitch ? "Aktifkan Kembali AI" : "Hentikan Semua AI"}
                </button>
              ) : (
                <div className="text-[10px] text-slate-500">Khusus kontrol Owner</div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-bold uppercase text-slate-500">Biaya Hari Ini (WIB)</span>
                <DollarSign className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 font-mono">
                {formatUsdFromMicro(overview.spendSnapshot?.daily?.totalCommitted)}
              </div>
              <div className="text-[10px] text-slate-500 space-y-0.5 mt-1 font-mono">
                <div>Limit: {formatUsdFromMicro(overview.globalConfig?.globalDailySpendLimitMicroUsd)}</div>
                <div>
                  Actual {formatUsdFromMicro(overview.spendSnapshot?.daily?.actual)} · Est {formatUsdFromMicro(overview.spendSnapshot?.daily?.estimated)} · Unk {formatUsdFromMicro(overview.spendSnapshot?.daily?.unknown)}
                </div>
                <div>Reserved in-flight: {formatUsdFromMicro(overview.spendSnapshot?.daily?.reserved)}</div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-bold uppercase text-slate-500">Biaya Bulan Ini (WIB)</span>
                <DollarSign className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 font-mono">
                {formatUsdFromMicro(overview.spendSnapshot?.monthly?.totalCommitted)}
              </div>
              <div className="text-[10px] text-slate-500 space-y-0.5 mt-1 font-mono">
                <div>Limit: {formatUsdFromMicro(overview.globalConfig?.globalMonthlySpendLimitMicroUsd)}</div>
                <div>
                  Actual {formatUsdFromMicro(overview.spendSnapshot?.monthly?.actual)} · Unk {formatUsdFromMicro(overview.spendSnapshot?.monthly?.unknown)}
                </div>
                <div>Request: {overview.spendSnapshot?.requests?.monthly || 0} / {overview.globalConfig?.globalMonthlyRequestLimit}</div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-bold uppercase text-slate-500">Trafik & Upstash Store</span>
                <Activity className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {overview.spendSnapshot?.requests?.daily || 0} req/hari
              </div>
              <div className="text-[10px] text-slate-500 space-y-0.5 mt-1">
                <div>Concurrent aktif: {overview.spendSnapshot?.requests?.activeConcurrent || 0} / {overview.globalConfig?.globalMaxConcurrent}</div>
                <div>Redis: {overview.redis?.ok ? `Connected (${overview.redis.latencyMs}ms)` : "Error"}</div>
                <div>Model: {overview.globalConfig?.defaultPrimaryGeminiModel}</div>
              </div>
            </div>
          </div>

          {/* Sub-navigation */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            {[
              { id: "users", label: `Identitas & Kuota User (${overview.users?.length || 0})`, icon: Users },
              { id: "global", label: "Batas Global & Model", icon: ShieldCheck },
              { id: "usage", label: `Riwayat Pemakaian (${usageLogs.length})`, icon: Activity },
              { id: "audit", label: `Audit Log Berantai (${auditLogs.length})`, icon: FileText },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id as any)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    activeSubTab === tab.id
                      ? "bg-slate-900 dark:bg-blue-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: Users Identity & Quota */}
          {activeSubTab === "users" && (
            <div className="space-y-4">
              {/* Enroll Team Member Form */}
              <form
                onSubmit={handleEnrollUser}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-blue-600" />
                  <span>Daftarkan / Perbarui Identitas & AI Passcode Anggota Tim (Upstash Registry)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <select
                    value={selectedTeamMemberId}
                    onChange={(e) => setSelectedTeamMemberId(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="">-- Pilih Anggota Tim CRM --</option>
                    {activeTeamMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.email})
                      </option>
                    ))}
                  </select>

                  <select
                    value={enrollRole}
                    onChange={(e) => setEnrollRole(e.target.value as any)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                  >
                    <option value="sales">AI Role: Sales</option>
                    <option value="viewer">AI Role: Viewer</option>
                    {isOwner && <option value="admin">AI Role: Admin</option>}
                    {isOwner && <option value="owner">AI Role: Owner</option>}
                  </select>

                  <input
                    type="password"
                    value={enrollPasscode}
                    onChange={(e) => setEnrollPasscode(e.target.value)}
                    placeholder="AI Passcode baru (min 6 char, scrypt)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />

                  <button
                    type="submit"
                    disabled={busyAction === "enroll" || !selectedTeamMemberId}
                    className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold"
                  >
                    {busyAction === "enroll" ? "Menyimpan..." : "Simpan ke Registry"}
                  </button>
                </div>
              </form>

              {/* Per-User Quota Table */}
              <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-[10px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-3">Pengguna & Role</th>
                      <th className="p-3">Aktif AI</th>
                      <th className="p-3">RPM</th>
                      <th className="p-3">Harian (Pakai/Limit)</th>
                      <th className="p-3">Bulanan (Pakai/Limit)</th>
                      <th className="p-3">Max In / Out Token</th>
                      <th className="p-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(overview.users || []).map((row: any) => {
                      const uid = row.identity.userId;
                      const draft = quotaDrafts[uid] || row.quota;
                      const setField = (field: string, value: any) =>
                        setQuotaDrafts((prev) => ({ ...prev, [uid]: { ...draft, [field]: value } }));
                      return (
                        <tr key={uid} className="hover:bg-slate-50/60 dark:hover:bg-slate-950/40">
                          <td className="p-3">
                            <div className="font-bold text-slate-900 dark:text-slate-100">{row.identity.displayName}</div>
                            <div className="text-[10px] text-slate-500">{row.identity.email}</div>
                            <div className="flex items-center gap-1.5 mt-1">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] uppercase font-mono">
                                {row.identity.aiRole}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  row.identity.status === "active"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-red-100 text-red-700"
                                }`}
                              >
                                {row.identity.status}
                              </span>
                              {row.identity.hasPasscode && (
                                <span className="text-[10px] text-slate-400">Passcode set</span>
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            <input
                              type="checkbox"
                              checked={Boolean(draft.enabled)}
                              onChange={(e) => setField("enabled", e.target.checked)}
                              className="w-4 h-4 accent-blue-600"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              min={1}
                              value={draft.rpmLimit}
                              onChange={(e) => setField("rpmLimit", e.target.value)}
                              className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                            />
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-slate-500">{row.usage.dailyUsed}/</span>
                              <input
                                type="number"
                                min={0}
                                value={draft.dailyLimit}
                                onChange={(e) => setField("dailyLimit", e.target.value)}
                                className="w-20 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                              />
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-slate-500">{row.usage.monthlyUsed}/</span>
                              <input
                                type="number"
                                min={0}
                                value={draft.monthlyLimit}
                                onChange={(e) => setField("monthlyLimit", e.target.value)}
                                className="w-20 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                              />
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={256}
                                value={draft.maxInputTokens}
                                onChange={(e) => setField("maxInputTokens", e.target.value)}
                                className="w-20 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                                title="Max Input Tokens"
                              />
                              <span>/</span>
                              <input
                                type="number"
                                min={64}
                                value={draft.maxOutputTokens}
                                onChange={(e) => setField("maxOutputTokens", e.target.value)}
                                className="w-16 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                                title="Max Output Tokens"
                              />
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSaveUserQuota(uid)}
                                disabled={busyAction === `quota-${uid}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold"
                              >
                                <Save className="w-3 h-3" />
                                <span>Simpan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRevokeUser(uid, row.identity.displayName)}
                                disabled={busyAction === `revoke-${uid}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-red-700 text-[11px] font-bold"
                                title="Cabut seluruh sesi & akses AI user ini sekarang"
                              >
                                <Ban className="w-3 h-3" />
                                <span>Revoke</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: Global Limits & Verified Models */}
          {activeSubTab === "global" && globalDraft && (
            <form
              onSubmit={handleSaveGlobalConfig}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Global RPM Limit</label>
                  <input
                    type="number"
                    min={1}
                    value={globalDraft.globalRpmLimit}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, globalRpmLimit: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Global Daily Requests</label>
                  <input
                    type="number"
                    min={1}
                    value={globalDraft.globalDailyRequestLimit}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, globalDailyRequestLimit: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Global Monthly Requests</label>
                  <input
                    type="number"
                    min={1}
                    value={globalDraft.globalMonthlyRequestLimit}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, globalMonthlyRequestLimit: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Global Daily Spend Limit (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={globalDraft.dailySpendUsd}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, dailySpendUsd: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Global Monthly Spend Limit (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={globalDraft.monthlySpendUsd}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, monthlySpendUsd: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Global Max Concurrent</label>
                  <input
                    type="number"
                    min={1}
                    value={globalDraft.globalMaxConcurrent}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, globalMaxConcurrent: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Primary Gemini Model</label>
                  <select
                    value={globalDraft.defaultPrimaryGeminiModel}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, defaultPrimaryGeminiModel: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  >
                    {(overview.verifiedModels || ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]).map((m: string) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Fallback Gemini Model</label>
                  <select
                    value={globalDraft.defaultFallbackGeminiModel}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, defaultFallbackGeminiModel: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  >
                    {(overview.verifiedModels || ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]).map((m: string) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Max Single Request Cost (USD)</label>
                  <input
                    type="number"
                    step="0.001"
                    min={0.001}
                    value={globalDraft.maxSingleRequestUsd}
                    onChange={(e) => setGlobalDraft({ ...globalDraft, maxSingleRequestUsd: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction === "global"}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{busyAction === "global" ? "Menyimpan..." : "Simpan Batas Global"}</span>
              </button>
            </form>
          )}

          {/* TAB 3: Usage Logs */}
          {activeSubTab === "usage" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  Menampilkan {usageLogs.length} aktivitas AI terakhir (tanpa prompt/PII)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleExport("usage", "csv")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport("usage", "ndjson")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export NDJSON</span>
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-[10px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2.5">Waktu</th>
                      <th className="p-2.5">User</th>
                      <th className="p-2.5">Fitur / Model</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5">Tokens (In/Out)</th>
                      <th className="p-2.5">Biaya & Sumber</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {usageLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="p-2.5 font-mono text-slate-500">{new Date(l.timestamp).toLocaleString("id-ID")}</td>
                        <td className="p-2.5 font-bold">{l.userName} <span className="text-[10px] font-normal text-slate-400">({l.aiRole})</span></td>
                        <td className="p-2.5 font-mono">{l.feature} · {l.model}</td>
                        <td className="p-2.5">
                          <span className={`px-1.5 py-0.5 rounded font-bold uppercase text-[10px] ${
                            l.status === "success" ? "bg-emerald-100 text-emerald-700" : l.status === "blocked" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"
                          }`}>
                            {l.status}{l.errorCode ? ` (${l.errorCode})` : ""}
                          </span>
                        </td>
                        <td className="p-2.5 font-mono">{l.inputTokens} / {l.outputTokens}</td>
                        <td className="p-2.5 font-mono">{formatUsdFromMicro(l.costMicroUsd)} ({l.costSource})</td>
                      </tr>
                    ))}
                    {usageLogs.length === 0 && (
                      <tr><td colSpan={6} className="p-6 text-center text-slate-400">Belum ada catatan penggunaan AI.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: Tamper-Evident Audit Logs */}
          {activeSubTab === "audit" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleVerifyAudit}
                    disabled={busyAction === "verify-audit"}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Verifikasi Rantai Hash Audit</span>
                  </button>
                  {auditVerifyResult && (
                    <span className={`text-xs font-bold ${auditVerifyResult.valid ? "text-emerald-600" : "text-red-600"}`}>
                      {auditVerifyResult.valid
                        ? `VALID (${auditVerifyResult.checkedCount} entri terverifikasi)`
                        : `TERDETEKSI ANOMALI: ${auditVerifyResult.reason}`}
                    </span>
                  )}
                </div>
                {isOwner && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleExport("audit", "ndjson")}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export NDJSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport("audit", "csv")}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-[10px] uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-2.5">Waktu</th>
                      <th className="p-2.5">Aktor</th>
                      <th className="p-2.5">Aksi</th>
                      <th className="p-2.5">Ringkasan</th>
                      <th className="p-2.5">Entry Hash (HMAC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditLogs.map((a) => (
                      <tr key={a.id}>
                        <td className="p-2.5 font-mono text-slate-500">{new Date(a.timestamp).toLocaleString("id-ID")}</td>
                        <td className="p-2.5 font-mono">{a.actorUserId} ({a.actorRole})</td>
                        <td className="p-2.5 font-bold font-mono">{a.action}</td>
                        <td className="p-2.5">{a.summary}</td>
                        <td className="p-2.5 font-mono text-[10px] text-slate-400">{String(a.entryHash || "").slice(0, 14)}…</td>
                      </tr>
                    ))}
                    {auditLogs.length === 0 && (
                      <tr><td colSpan={5} className="p-6 text-center text-slate-400">Belum ada audit log.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
