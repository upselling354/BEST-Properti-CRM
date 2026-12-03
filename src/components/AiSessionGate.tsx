import React, { useEffect, useState } from "react";
import { ShieldCheck, Lock, AlertTriangle, RefreshCw, KeyRound, LogOut } from "lucide-react";
import { auth } from "../firebase";
import { useCRM } from "../context/CRMContext";
import {
  AiSessionStatusResponse,
  establishAiSessionWithFirebase,
  establishAiSessionWithPasscode,
  getAiSessionStatus,
  logoutAiSession,
} from "../lib/geminiClient";

interface AiSessionGateProps {
  compact?: boolean;
  onSessionChange?: (status: AiSessionStatusResponse) => void;
}

export const AiSessionGate: React.FC<AiSessionGateProps> = ({ compact = false, onSessionChange }) => {
  const { currentUser } = useCRM();
  const [status, setStatus] = useState<AiSessionStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshStatus = async () => {
    setLoading(true);
    const res = await getAiSessionStatus();
    setStatus(res);
    onSessionChange?.(res);
    setLoading(false);
  };

  useEffect(() => {
    refreshStatus();
  }, [currentUser?.id]);

  const handleFirebaseSync = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    const res = await establishAiSessionWithFirebase();
    if (!res.success) {
      setErrorMsg(res.error || "Gagal menyinkronkan sesi AI via Firebase Auth.");
    } else {
      await refreshStatus();
    }
    setSubmitting(false);
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = currentUser?.email || currentUser?.id || "";
    if (!identifier || !passcode.trim()) {
      setErrorMsg("Masukkan AI Passcode yang diberikan Admin/Owner.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    const res = await establishAiSessionWithPasscode(identifier, passcode.trim());
    if (!res.success) {
      setErrorMsg(res.error || "AI Passcode tidak valid.");
    } else {
      setPasscode("");
      await refreshStatus();
    }
    setSubmitting(false);
  };

  const handleLogoutAi = async () => {
    setSubmitting(true);
    await logoutAiSession();
    await refreshStatus();
    setSubmitting(false);
  };

  if (loading && !status) {
    return null;
  }

  if (status && !status.configured) {
    return (
      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
        <div className="space-y-0.5">
          <div className="font-bold">AI Governance Server Belum Dikonfigurasi Lengkap</div>
          <p className="text-[11px] opacity-90">
            Fitur AI berada dalam mode aman (fail-closed) hingga variabel server ({status.missing?.join(", ") || "Upstash Redis & AI_SESSION_SECRET"}) diisi di Vercel / Secrets. Seluruh fitur CRM lain tetap berjalan normal.
          </p>
        </div>
      </div>
    );
  }

  if (status?.authenticated && status.session) {
    const q = status.quotaSummary;
    const resetTimeWib = q?.nextDailyResetIso
      ? new Date(q.nextDailyResetIso).toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Jakarta",
        })
      : "00:00";

    return (
      <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 flex-wrap">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-bold text-slate-800 dark:text-slate-100">{status.session.displayName}</span>
          <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase font-mono text-[10px]">
            {status.session.aiRole}
          </span>
          {q?.emergencyKillSwitch ? (
            <span className="px-2 py-0.5 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-bold">
              Kill Switch Aktif
            </span>
          ) : q ? (
            <span className="text-slate-600 dark:text-slate-400">
              Sisa Hari Ini: <strong className="text-slate-900 dark:text-slate-100">{q.dailyRemaining}/{q.dailyLimit}</strong>
              {!compact && (
                <>
                  {" · "}Bulan Ini: <strong className="text-slate-900 dark:text-slate-100">{q.monthlyRemaining}/{q.monthlyLimit}</strong>
                  {" · "}Reset {resetTimeWib} WIB
                </>
              )}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={refreshStatus}
            disabled={loading}
            className="p-1 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            title="Refresh kuota AI"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleLogoutAi}
            disabled={submitting}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            title="Kunci kembali sesi AI"
          >
            <LogOut className="w-3 h-3" />
            <span>Kunci AI</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-slate-900 border border-blue-200 dark:border-slate-800 space-y-2.5 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Lock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-slate-900 dark:text-slate-100">Aktifkan Sesi AI Terverifikasi</div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Sesi AI berlaku 12 jam lewat cookie HttpOnly aman. Masukkan AI Passcode khusus Anda atau sinkronkan akun Firebase.
            </p>
          </div>
        </div>
        {auth.currentUser && (
          <button
            type="button"
            onClick={handleFirebaseSync}
            disabled={submitting}
            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-[11px] shrink-0 transition-colors"
          >
            {submitting ? "Memproses..." : "Sinkronkan Firebase"}
          </button>
        )}
      </div>

      <form onSubmit={handlePasscodeSubmit} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder={`Masukkan AI Passcode untuk ${currentUser?.name || "akun Anda"} (min. 6 karakter)`}
            autoComplete="current-password"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          type="submit"
          disabled={submitting || !passcode.trim()}
          className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs transition-colors"
        >
          {submitting ? "Verifikasi..." : "Aktifkan AI"}
        </button>
      </form>

      {errorMsg && (
        <div className="text-[11px] text-red-600 dark:text-red-400 font-medium">{errorMsg}</div>
      )}
    </div>
  );
};
