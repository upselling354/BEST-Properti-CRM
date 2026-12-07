import React, { useState, useEffect, Suspense, lazy } from "react";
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
  ExternalLink,
  Cpu,
  Copy,
  AlertTriangle,
  MessageSquare,
  Activity,
  Wifi,
  Server,
  Radio
} from "lucide-react";
import { useCRM } from "../context/CRMContext";
import { 
  callGeminiApi, 
  getGeminiStatus, 
  getHuggingFaceStatus, 
  getAiHealth, 
  testAiProvider,
  triggerFailoverTest, 
  GeminiStatus 
} from "../lib/geminiClient";
import { UserRole } from "../types";
import { motion, AnimatePresence } from "motion/react";
import { ShieldCheck, Zap } from "lucide-react";
const AiProviderSettings = lazy(() => import("./Settings/AiProviderSettings").then(m => ({ default: m.AiProviderSettings })));
const AiUsageDashboard = lazy(() => import("./Settings/AiUsageDashboard").then(m => ({ default: m.AiUsageDashboard })));
const WaAutomationSettingsPanel = lazy(() => import("./Settings/WaAutomationSettingsPanel").then(m => ({ default: m.WaAutomationSettingsPanel })));
import { db } from "../firebase";
import { doc, getDoc, setDoc, deleteDoc, onSnapshot } from "firebase/firestore";
import { crmApiFetch } from "../lib/authFetch";
import {
  downloadCsvFile,
  resolveLatestSalesNote,
  resolveLeadAssignedSalesName,
  resolveLeadInputterName,
  resolveLeadQualityLabel,
} from "../utils/leadExportUtils";

export const SettingsView: React.FC = () => {
  const { 
    currentUser, 
    teamMembers, 
    activeTeamMembers,
    leads, 
    projects,
    activities,
    addTeamMember,
    metaPixelId,
    metaAccessToken,
    metaConversionLogs,
    saveMetaSettings,
    clearMetaLogs,
    isQuotaExceeded
  } = useCRM();

  // Active navigation tab inside Settings
  const [activeTab, setActiveTab] = useState<"team" | "ai-config" | "integrations">("ai-config");

  // Local state inputs for Meta Settings
  const [pixelIdInput, setPixelIdInput] = useState(metaPixelId);
  const [accessTokenInput, setAccessTokenInput] = useState(metaAccessToken);
  const [showToken, setShowToken] = useState(false);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

  // Server-Side Multi-Provider AI Gateway State
  const [geminiStatus, setGeminiStatus] = useState<GeminiStatus | null>(null);
  const [checkingGeminiStatus, setCheckingGeminiStatus] = useState(false);

  const [hfStatus, setHfStatus] = useState<any>(null);
  const [checkingHfStatus, setCheckingHfStatus] = useState(false);

  const [aiHealth, setAiHealth] = useState<any>(null);
  const [checkingOverallHealth, setCheckingOverallHealth] = useState(false);

  const [failoverTesting, setFailoverTesting] = useState(false);
  const [failoverResult, setFailoverResult] = useState<any>(null);

  const handleCheckGeminiConnection = async () => {
    setCheckingGeminiStatus(true);
    try {
      const testRes: any = await testAiProvider("gemini");
      if (testRes?.status === "AUTH_ERROR") {
        const passive = await getGeminiStatus();
        setGeminiStatus({
          ...passive,
          message:
            testRes?.message ||
            testRes?.error ||
            "Aktifkan Sesi AI Admin terlebih dahulu untuk melakukan uji koneksi live.",
        });
      } else {
        setGeminiStatus({
          provider: "gemini",
          configured: testRes?.status !== "NOT_CONFIGURED",
          status: (testRes?.status || (testRes?.success ? "CONNECTED" : "ERROR")) as GeminiStatus["status"],
          model: testRes?.model,
          message:
            testRes?.message ||
            testRes?.error ||
            (testRes?.success ? "Koneksi Google Gemini terverifikasi." : "Uji koneksi Gemini gagal."),
          lastCheck: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      setGeminiStatus({
        provider: "gemini",
        configured: false,
        status: "ERROR",
        message: err?.message || "Gagal terhubung ke server BEST AI Gateway.",
        lastCheck: new Date().toISOString(),
      });
    } finally {
      setCheckingGeminiStatus(false);
    }
  };

  const handleCheckHuggingFace = async () => {
    setCheckingHfStatus(true);
    try {
      const testRes: any = await testAiProvider("huggingface");
      if (testRes?.status === "AUTH_ERROR") {
        const passive = await getHuggingFaceStatus();
        setHfStatus({
          ...passive,
          message:
            testRes?.message ||
            testRes?.error ||
            "Aktifkan Sesi AI Admin terlebih dahulu untuk melakukan uji koneksi live.",
        });
      } else {
        setHfStatus({
          id: "huggingface",
          configured: testRes?.status !== "NOT_CONFIGURED",
          status: testRes?.status || (testRes?.success ? "CONNECTED" : "ERROR"),
          model: testRes?.model,
          message:
            testRes?.message ||
            testRes?.error ||
            (testRes?.success ? "Koneksi Hugging Face terverifikasi." : "Uji koneksi Hugging Face gagal."),
          lastCheck: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      setHfStatus({
        id: "huggingface",
        configured: false,
        status: "ERROR",
        message: err?.message || "Gagal terhubung ke Hugging Face Fallback provider.",
      });
    } finally {
      setCheckingHfStatus(false);
    }
  };

  const fetchAllAiStatus = async () => {
    setCheckingOverallHealth(true);
    try {
      const [health, gStatus, hStatus] = await Promise.all([
        getAiHealth(),
        getGeminiStatus(),
        getHuggingFaceStatus(),
      ]);
      if (health) {
        const normalizedOverall =
          health.status === "OK"
            ? "CONNECTED"
            : health.overallStatus || health.status || "DEGRADED";
        setAiHealth({ ...health, overallStatus: normalizedOverall });
      }
      if (gStatus && typeof gStatus === "object") {
        setGeminiStatus(gStatus);
      } else if (typeof health?.providers?.gemini === "string") {
        setGeminiStatus({
          provider: "gemini",
          configured: health.providers.gemini !== "NOT_CONFIGURED",
          status: health.providers.gemini as GeminiStatus["status"],
        });
      }
      if (hStatus && typeof hStatus === "object") {
        setHfStatus(hStatus);
      } else if (typeof health?.providers?.huggingface === "string") {
        setHfStatus({
          id: "huggingface",
          configured: health.providers.huggingface !== "NOT_CONFIGURED",
          status: health.providers.huggingface,
        });
      }
    } catch {
      const [gStatus, hStatus] = await Promise.all([getGeminiStatus(), getHuggingFaceStatus()]);
      setGeminiStatus(gStatus);
      setHfStatus(hStatus);
    } finally {
      setCheckingOverallHealth(false);
    }
  };

  const handleTestFailover = async () => {
    setFailoverTesting(true);
    setFailoverResult(null);
    try {
      const res = await triggerFailoverTest();
      setFailoverResult(res);
      await fetchAllAiStatus();
    } catch (err: any) {
      setFailoverResult({
        ok: false,
        message: `Gagal menjalankan uji failover: ${err?.message || String(err)}`,
      });
    } finally {
      setFailoverTesting(false);
    }
  };

  useEffect(() => {
    if (activeTab === "integrations") {
      fetchAllAiStatus();
    }
  }, [activeTab]);

  useEffect(() => {
    fetchRotatorConfig();
    fetchFonnteConfig().finally(() => {
      runFullDiagnosticAudit();
    });

    if (isQuotaExceeded) {
      return;
    }

    let cancelled = false;
    let unsubRotator: (() => void) | undefined;

    const timer = setTimeout(() => {
      if (cancelled) return;
      // Real-time listener for sales_rotator_config so lastSalesNotify & counts update instantly
      unsubRotator = onSnapshot(
        doc(db, "settings", "sales_rotator_config"),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as any;
          if (typeof data.autoRotateEnabled === "boolean") setAutoRotateSales(data.autoRotateEnabled);
          if (typeof data.notifySalesViaWhatsApp === "boolean") setNotifySalesViaWa(data.notifySalesViaWhatsApp);
          if (Array.isArray(data.excludedMemberIds)) setExcludedRotatorSalesIds(data.excludedMemberIds);
          if (data.assignmentCounts && typeof data.assignmentCounts === "object") setRotatorCounts(data.assignmentCounts);
          if (typeof data.lastAssignedSalesId === "string") setLastRotatedSalesId(data.lastAssignedSalesId);
          if (typeof data.lastAssignedSalesName === "string") setLastRotatedSalesName(data.lastAssignedSalesName);
          if (data.totalRotated !== undefined) setTotalRotatedCount(Number(data.totalRotated || 0));
          if (data.lastSalesNotify && typeof data.lastSalesNotify === "object") {
            setLastSalesNotify(data.lastSalesNotify);
          }
        },
        (err) => {
          console.warn("Firestore rotator snapshot warning:", err);
        }
      );
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (unsubRotator) unsubRotator();
    };
  }, [isQuotaExceeded]);

  // Fonnte WhatsApp Gateway Integration State
  const [fonnteToken, setFonnteToken] = useState("");
  const [showFonnteToken, setShowFonnteToken] = useState(false);
  const [fonnteStatus, setFonnteStatus] = useState<"CONNECTED" | "DISCONNECTED" | "NOT_CONFIGURED" | "ERROR" | null>(null);
  const [fonnteDeviceInfo, setFonnteDeviceInfo] = useState<{ phone?: string; deviceName?: string } | null>(null);
  const [fonnteTestMessage, setFonnteTestMessage] = useState<string | null>(null);
  const [fonnteTesting, setFonnteTesting] = useState(false);
  const [fonnteSaving, setFonnteSaving] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [customPublicDomain, setCustomPublicDomain] = useState(() => {
    return localStorage.getItem("best_crm_custom_webhook_domain") || "";
  });
  const [isEditingCustomDomain, setIsEditingCustomDomain] = useState(false);

  const isLocalOrInternal = typeof window !== "undefined" && (
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname.includes("run.app") ||
    window.location.hostname.includes("googleusercontent.com")
  );

  const effectiveOrigin = (customPublicDomain && customPublicDomain.trim())
    ? (customPublicDomain.startsWith("http") ? customPublicDomain.trim() : `https://${customPublicDomain.trim()}`)
    : (typeof window !== "undefined" ? window.location.origin : "https://domain-anda.com");

  const dynamicWebhookUrl = `${effectiveOrigin.replace(/\/$/, "")}/api/webhooks/whatsapp`;

  interface DiagnosticCheckState {
    serverGateway: { status: "IDLE" | "CHECKING" | "OK" | "FAILED"; message?: string };
    webhookEndpoint: { status: "IDLE" | "CHECKING" | "OK" | "FAILED"; message?: string };
    fonnteConfig: { status: "IDLE" | "CHECKING" | "OK" | "FAILED"; message?: string };
    realWebhookSignal: { status: "IDLE" | "CHECKING" | "RECEIVED" | "NONE"; message?: string; log?: any };
    payloadParser: { status: "IDLE" | "CHECKING" | "OK" | "FAILED"; message?: string };
    firestoreStorage: { status: "IDLE" | "CHECKING" | "OK" | "FAILED"; message?: string };
    lastChecked?: string;
  }

  const [webhookDebugInfo, setWebhookDebugInfo] = useState<{
    webhookReceived: string;
    realWebhookReceived?: boolean;
    lastWebhookLog: any;
    recentMessagesCount: number;
    recentMessages: any[];
  } | null>(null);
  const [checkingWebhookDebug, setCheckingWebhookDebug] = useState(false);
  const [simulatingWebhook, setSimulatingWebhook] = useState(false);
  const [simulateResult, setSimulateResult] = useState<{ success: boolean; message: string; details?: any } | null>(null);
  const [diagnosticAudit, setDiagnosticAudit] = useState<DiagnosticCheckState>({
    serverGateway: { status: "IDLE" },
    webhookEndpoint: { status: "IDLE" },
    fonnteConfig: { status: "IDLE" },
    realWebhookSignal: { status: "IDLE" },
    payloadParser: { status: "IDLE" },
    firestoreStorage: { status: "IDLE" },
  });

  // Safe HTTP Fetch Helper: checks status & content-type, prevents JSON syntax crash on HTML/text 500 errors
  const safeFetchJson = async (url: string, options?: RequestInit): Promise<{ ok: boolean; status: number; data?: any; rawText?: string; error?: string }> => {
    try {
      const res = await crmApiFetch(url, options);
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (contentType.includes("application/json")) {
        try {
          const data = await res.json();
          return { ok: res.ok, status: res.status, data };
        } catch (jsonErr: any) {
          return { ok: false, status: res.status, error: `Format JSON tidak valid dari ${url}: ${jsonErr?.message}` };
        }
      } else {
        const text = await res.text();
        const cleanSnippet = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
        return {
          ok: false,
          status: res.status,
          rawText: cleanSnippet,
          error: `Endpoint ${url} mengembalikan non-JSON (HTTP ${res.status}): "${cleanSnippet || "Server Error / HTML"}"`
        };
      }
    } catch (netErr: any) {
      return { ok: false, status: 0, error: `Koneksi jaringan ke ${url} gagal: ${netErr?.message || "Network Error"}` };
    }
  };

  const fetchWebhookDebug = async () => {
    setCheckingWebhookDebug(true);
    try {
      const result = await safeFetchJson("/api/chat/debug-webhook");
      if (result.ok && result.data) {
        setWebhookDebugInfo(result.data);
      } else {
        console.warn("[DebugWebhook Check Notice]:", result.error);
      }
    } finally {
      setCheckingWebhookDebug(false);
    }
  };

  // Comprehensive 6-Point Diagnostic Audit (Steps A, B, C, D, E, F)
  const runFullDiagnosticAudit = async () => {
    setCheckingWebhookDebug(true);
    setDiagnosticAudit(prev => ({
      ...prev,
      serverGateway: { status: "CHECKING", message: "Memeriksa gateway server..." },
      webhookEndpoint: { status: "CHECKING", message: "Memeriksa endpoint webhook..." },
      fonnteConfig: { status: "CHECKING", message: "Memeriksa kredensial Fonnte..." },
      realWebhookSignal: { status: "CHECKING", message: "Mengecek sinyal webhook Fonnte..." },
      payloadParser: { status: "CHECKING", message: "Mengecek kesiapan parser..." },
      firestoreStorage: { status: "CHECKING", message: "Mengecek penyimpanan Firestore..." },
    }));

    // Step A: Backend server availability
    const healthResult = await safeFetchJson("/api/health");
    const serverOk = healthResult.ok;
    const serverState: { status: "OK" | "FAILED"; message: string } = serverOk
      ? { status: "OK", message: `Server API Gateway online & siap menerima request (HTTP ${healthResult.status})` }
      : { status: "FAILED", message: healthResult.error || `Server gateway gagal merespons (HTTP ${healthResult.status})` };

    // Step B: Webhook endpoint accessible
    const endpointResult = await safeFetchJson("/api/webhooks/whatsapp");
    const endpointOk = endpointResult.ok;
    const endpointState: { status: "OK" | "FAILED"; message: string } = endpointOk
      ? { status: "OK", message: "Endpoint /api/webhooks/whatsapp aktif (HTTP 200) & siap menerima POST Fonnte" }
      : { status: "FAILED", message: endpointResult.error || `Endpoint tidak dapat diakses (HTTP ${endpointResult.status})` };

    // Step C: Fonnte config (resolve from React state, localStorage, Firestore, or server API to prevent mount race conditions)
    let resolvedToken = fonnteToken.trim();
    if (!resolvedToken || resolvedToken.includes("NOT_CONFIGURED")) {
      const savedLocal = (localStorage.getItem("best_crm_fonnte_token") || "").trim();
      if (savedLocal) {
        resolvedToken = savedLocal;
      }
    }
    if (!resolvedToken || resolvedToken.includes("NOT_CONFIGURED")) {
      try {
        const snap = await getDoc(doc(db, "settings", "fonnte_config"));
        if (snap.exists()) {
          const data = snap.data();
          if (data?.token && typeof data.token === "string" && data.token.trim() !== "") {
            const tok = data.token.trim();
            const masked = tok.length > 8 ? `${tok.slice(0, 4)}••••••••${tok.slice(-4)}` : tok;
            resolvedToken = masked;
            setFonnteToken(masked);
            setFonnteStatus((prev) => prev || "CONNECTED");
          }
        }
      } catch {
        // fallback handled below
      }
    }
    if ((!resolvedToken || resolvedToken.includes("NOT_CONFIGURED")) && serverOk) {
      const cfgResult = await safeFetchJson("/api/chat/fonnte-config");
      if (cfgResult.ok && cfgResult.data?.configured) {
        resolvedToken = cfgResult.data.maskedToken || "CONFIGURED";
        setFonnteToken(cfgResult.data.maskedToken || "");
        setFonnteStatus((prev) => prev || "CONNECTED");
      }
    }
    const hasConfig = resolvedToken !== "" && !resolvedToken.includes("NOT_CONFIGURED");
    const fonnteState: { status: "OK" | "FAILED"; message: string } = hasConfig
      ? { status: "OK", message: `Token Fonnte tersimpan (${fonnteDeviceInfo?.phone ? `WA: +${fonnteDeviceInfo.phone}` : "Token Ready"})` }
      : { status: "FAILED", message: "Token Fonnte belum tersimpan di CRM. Masukkan token di Section 1." };

    // Step D, E, F: Read debug webhook from server/Firestore
    const debugResult = await safeFetchJson("/api/chat/debug-webhook");
    let realSignalState: { status: "RECEIVED" | "NONE"; message: string; log?: any } = {
      status: "NONE",
      message: "Belum ada sinyal webhook apapun yang diterima server."
    };
    let parserState: { status: "OK" | "FAILED"; message: string } = {
      status: "OK",
      message: "Parser payload Fonnte siap memproses sender, name, message."
    };
    let firestoreState: { status: "OK" | "FAILED"; message: string } = {
      status: "OK",
      message: "Koleksi Firestore (leads & chat_messages) siap menampung data."
    };

    if (debugResult.ok && debugResult.data) {
      setWebhookDebugInfo(debugResult.data);
      const isReal = debugResult.data.realWebhookReceived;
      const lastLog = debugResult.data.lastWebhookLog;
      const count = debugResult.data.recentMessagesCount || 0;

      if (isReal && lastLog && typeof lastLog === "object") {
        realSignalState = {
          status: "RECEIVED",
          message: `Sinyal REAL Fonnte diterima dari +${lastLog.sender} (${new Date(lastLog.timestamp).toLocaleString("id-ID")})`,
          log: lastLog
        };
      } else if (debugResult.data.webhookReceived === "SIMULATION_ONLY") {
        realSignalState = {
          status: "NONE",
          message: "Tercatat pengujian simulasi internal, tetapi belum ada sinyal webhook asli dari md.fonnte.com."
        };
      }

      if (lastLog && typeof lastLog === "object") {
        const isLogSuccess =
          lastLog.status === "processed_success" ||
          lastLog.status === "ping_acknowledged" ||
          lastLog.status === "ignored_duplicate";
        if (!isLogSuccess && (lastLog.status === "error" || lastLog.error)) {
          parserState = { status: "FAILED", message: `Validasi/Parser gagal: ${lastLog.error || "Terjadi kesalahan validasi payload"}` };
        } else {
          parserState = { status: "OK", message: `Parser sukses (${lastLog.status || "OK"}). Field diterima: [${(lastLog.rawFieldNames || []).join(", ")}]` };
        }
      }

      if (count > 0 || (lastLog && typeof lastLog === "object")) {
        firestoreState = { status: "OK", message: `Firestore tersinkronisasi (${count} pesan terekam & log webhook tersimpan).` };
      }
    } else if (!serverOk) {
      realSignalState = { status: "NONE", message: "Server offline, status sinyal belum dapat diperbarui." };
      parserState = { status: "FAILED", message: "Server offline." };
      firestoreState = { status: "FAILED", message: "Koneksi ke backend server gagal." };
    }

    setDiagnosticAudit({
      serverGateway: serverState,
      webhookEndpoint: endpointState,
      fonnteConfig: fonnteState,
      realWebhookSignal: realSignalState,
      payloadParser: parserState,
      firestoreStorage: firestoreState,
      lastChecked: new Date().toLocaleTimeString("id-ID")
    });
    setCheckingWebhookDebug(false);
  };

  const handleSimulateWebhookLead = async () => {
    setSimulatingWebhook(true);
    setSimulateResult(null);
    try {
      const randomDigits = Math.floor(10000000 + Math.random() * 90000000);
      const testPhone = `62812${randomDigits}`;
      const dummyNames = ["Budi Santoso", "Dewi Lestari", "Agus Setiawan", "Rina Wulandari", "Hendra Pratama", "Siti Nurhaliza"];
      const randomName = dummyNames[Math.floor(Math.random() * dummyNames.length)];

      const endpoint = "/api/webhooks/whatsapp";
      const result = await safeFetchJson(endpoint, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "X-Simulation-Test": "true"
        },
        body: JSON.stringify({
          sender: testPhone,
          name: randomName,
          message: "Halo admin, saya tertarik dengan informasi promo rumah dan simulasi KPR.",
          device: "test-simulasi-ui"
        })
      });

      if (result.ok && result.data && result.data.success) {
        const assignedInfo = result.data.assignedSalesName
          ? ` ke Sales PIC: ${result.data.assignedSalesName}`
          : "";
        setSimulateResult({
          success: true,
          message: `[Simulasi Sukses] Lead atas nama "${result.data.customerName || randomName}" (${testPhone}) berhasil dibuat di Firestore & dibagikan${assignedInfo}!`,
          details: result.data
        });
        await Promise.all([fetchWebhookDebug(), fetchRotatorConfig()]);
        // Update Firestore & parser check in diagnostic audit
        setDiagnosticAudit(prev => ({
          ...prev,
          payloadParser: { status: "OK", message: "Parser payload berhasil memproses simulasi webhook." },
          firestoreStorage: { status: "OK", message: "Penyimpanan Firestore diverifikasi: Lead dan riwayat pesan berhasil ditulis." }
        }));
      } else {
        const errorMsg = result.data?.error || result.error || `Server merespons HTTP ${result.status}`;
        setSimulateResult({
          success: false,
          message: `[Simulasi Gagal pada ${endpoint}]: ${errorMsg}`
        });
      }
    } catch (err: any) {
      setSimulateResult({
        success: false,
        message: `Koneksi ke endpoint webhook gagal: ${err?.message || "Network Error"}`
      });
    } finally {
      setSimulatingWebhook(false);
    }
  };

  const [cleaningSimLeads, setCleaningSimLeads] = useState(false);
  const handleCleanSimulatedLeads = async () => {
    setCleaningSimLeads(true);
    try {
      const simLeads = leads.filter(l => l.isSimulation || l.sumberLeads === "Simulasi Webhook (Uji Diagnostik)");
      if (simLeads.length === 0) {
        setSimulateResult({
          success: true,
          message: "Tidak ada data lead simulasi yang perlu dibersihkan."
        });
        return;
      }
      for (const lead of simLeads) {
        await deleteDoc(doc(db, "leads", lead.id));
      }
      setSimulateResult({
        success: true,
        message: `Berhasil membersihkan ${simLeads.length} lead simulasi pengujian dari database!`
      });
      await runFullDiagnosticAudit();
    } catch (e: any) {
      setSimulateResult({
        success: false,
        message: `Gagal membersihkan lead simulasi: ${e?.message || e}`
      });
    } finally {
      setCleaningSimLeads(false);
    }
  };

  const fetchFonnteConfig = async () => {
    try {
      // 1. Try reading directly from Firestore
      const snap = await getDoc(doc(db, "settings", "fonnte_config"));
      if (snap.exists()) {
        const data = snap.data();
        if (data?.token && typeof data.token === "string" && data.token.trim() !== "") {
          const tok = data.token.trim();
          const masked = tok.length > 8 ? `${tok.slice(0, 4)}••••••••${tok.slice(-4)}` : tok;
          setFonnteToken(masked);
          setFonnteStatus("CONNECTED");
          return;
        }
      }
    } catch (dbErr) {
      console.warn("Could not read fonnte_config from Firestore directly:", dbErr);
    }

    // 2. Check localStorage fallback
    const savedLocal = localStorage.getItem("best_crm_fonnte_token");
    if (savedLocal && savedLocal.trim() !== "") {
      const tok = savedLocal.trim();
      const masked = tok.length > 8 ? `${tok.slice(0, 4)}••••••••${tok.slice(-4)}` : tok;
      setFonnteToken(masked);
      setFonnteStatus("CONNECTED");
      return;
    }

    // 3. Fallback: try backend API safely
    try {
      const res = await crmApiFetch("/api/chat/fonnte-config");
      if (res.ok && res.headers.get("content-type")?.includes("application/json")) {
        const data = await res.json();
        if (data && data.configured) {
          setFonnteToken(data.maskedToken || "");
          setFonnteStatus("CONNECTED");
          return;
        }
      }
    } catch {
      // ignore
    }

    setFonnteStatus("NOT_CONFIGURED");
  };

  const handleTestFonnteConnection = async (tokenOverride?: string) => {
    setFonnteTesting(true);
    setFonnteTestMessage(null);
    let resolvedToken = (tokenOverride !== undefined ? tokenOverride : fonnteToken).trim();

    // If token is masked (contains bullet dots), retrieve real token from localStorage or Firestore
    if (resolvedToken.includes("••")) {
      const local = localStorage.getItem("best_crm_fonnte_token");
      if (local && !local.includes("••")) {
        resolvedToken = local;
      } else {
        try {
          const snap = await getDoc(doc(db, "settings", "fonnte_config"));
          if (snap.exists() && snap.data()?.token) {
            resolvedToken = snap.data()?.token;
          }
        } catch {
          // ignore
        }
      }
    }

    if (!resolvedToken || resolvedToken.includes("••")) {
      setFonnteStatus("NOT_CONFIGURED");
      setFonnteTestMessage("Masukkan Token API Fonnte Anda terlebih dahulu.");
      setFonnteTesting(false);
      return;
    }

    // 1. Try server backend first
    try {
      const res = await crmApiFetch("/api/chat/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resolvedToken })
      });
      if (res.ok && res.headers.get("content-type")?.includes("application/json")) {
        const data = await res.json();
        setFonnteStatus(data.status);
        setFonnteDeviceInfo({
          phone: data.phone,
          deviceName: data.deviceName
        });
        setFonnteTestMessage(data.message || (data.success ? "Berhasil terhubung ke Fonnte!" : "Gagal terhubung"));
        setFonnteTesting(false);
        return;
      }
    } catch (serverErr) {
      console.warn("Backend test connection failed, falling back to direct Fonnte API check:", serverErr);
    }

    // 2. Direct fallback to Fonnte official API (works universally in all browser environments)
    try {
      const res = await fetch("https://api.fonnte.com/device", {
        method: "POST",
        headers: {
          "Authorization": resolvedToken
        }
      });
      if (res.ok) {
        const data = await res.json();
        const statusStr = (data.device_status || data.status || "").toString().toUpperCase();
        const isConnect = statusStr === "CONNECT" || statusStr === "CONNECTED" || data.status === true;
        const phone = data.device || data.phone || data.number || "";
        const name = data.name || "Perangkat Fonnte";

        if (isConnect) {
          setFonnteStatus("CONNECTED");
          setFonnteDeviceInfo({ phone, deviceName: name });
          setFonnteTestMessage(`Berhasil terhubung ke Fonnte! Perangkat: ${name} (${phone})`);
        } else if (data.reason === "token invalid" || data.status === false) {
          setFonnteStatus("ERROR");
          setFonnteTestMessage("Token API Fonnte tidak valid. Silakan periksa kembali token dari md.fonnte.com.");
        } else {
          setFonnteStatus("DISCONNECTED");
          setFonnteDeviceInfo({ phone, deviceName: name });
          setFonnteTestMessage(`Perangkat WhatsApp Fonnte (${phone}) dalam status DISCONNECTED. Silakan hubungkan WhatsApp via scan QR di md.fonnte.com.`);
        }
      } else {
        setFonnteStatus("ERROR");
        setFonnteTestMessage("Gagal memverifikasi ke Fonnte API (HTTP " + res.status + ")");
      }
    } catch (directErr: any) {
      setFonnteStatus("ERROR");
      setFonnteTestMessage("Koneksi gagal: " + (directErr?.message || "Tidak dapat menghubungi server Fonnte"));
    } finally {
      setFonnteTesting(false);
    }
  };

  const handleSaveFonnteToken = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    let cleanToken = fonnteToken.trim();

    // If token is masked, retrieve real token from localStorage or Firestore
    if (cleanToken.includes("••")) {
      const local = localStorage.getItem("best_crm_fonnte_token");
      if (local && !local.includes("••")) {
        cleanToken = local;
      } else {
        try {
          const snap = await getDoc(doc(db, "settings", "fonnte_config"));
          if (snap.exists() && snap.data()?.token) {
            cleanToken = snap.data()?.token;
          }
        } catch {
          // ignore
        }
      }
    }

    if (!cleanToken || cleanToken.includes("••")) {
      alert("Mohon masukkan Token API Fonnte Anda!");
      return;
    }

    setFonnteSaving(true);
    setFonnteTestMessage(null);

    try {
      // 1. Direct authoritative save to Firebase Firestore database (works on all domains, including Vercel!)
      await setDoc(doc(db, "settings", "fonnte_config"), {
        token: cleanToken,
        configured: true,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      // 2. Save locally for instant persistence in current browser
      localStorage.setItem("best_crm_fonnte_token", cleanToken);

      // 3. Inform server backend safely if available
      try {
        const res = await crmApiFetch("/api/chat/fonnte-config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: cleanToken })
        });
        if (res.ok && res.headers.get("content-type")?.includes("application/json")) {
          const data = await res.json();
          if (data?.deviceInfo) {
            setFonnteStatus(data.deviceInfo.status);
            setFonnteDeviceInfo({
              phone: data.deviceInfo.phone,
              deviceName: data.deviceInfo.deviceName
            });
            setFonnteTestMessage(data.message || "Token Fonnte berhasil disimpan!");
          }
        }
      } catch (backendErr) {
        console.warn("[Fonnte] Serverless sync skipped:", backendErr);
      }

      // 4. Test token with Fonnte directly to update status indicator
      await handleTestFonnteConnection(cleanToken);

      alert("✓ Konfigurasi Token API Fonnte berhasil disimpan ke database!");
    } catch (err: any) {
      console.error("Gagal menyimpan token ke Firestore:", err);
      localStorage.setItem("best_crm_fonnte_token", cleanToken);
      alert("Token disimpan secara lokal di browser Anda!");
    } finally {
      setFonnteSaving(false);
    }
  };

  const handleCopyWebhookUrl = () => {
    navigator.clipboard.writeText(dynamicWebhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2500);
  };

  // Webhook Simulator & Sales Round-Robin Rotator state
  const [waWebhookUrl, setWaWebhookUrl] = useState("https://api.bestpropertycrm.com/v1/webhook/whatsapp");
  const [autoRotateSales, setAutoRotateSales] = useState(true);
  const [notifySalesViaWa, setNotifySalesViaWa] = useState(false);
  const [excludedRotatorSalesIds, setExcludedRotatorSalesIds] = useState<string[]>([]);
  const [rotatorCounts, setRotatorCounts] = useState<Record<string, number>>({});
  const [lastRotatedSalesId, setLastRotatedSalesId] = useState<string>("");
  const [lastRotatedSalesName, setLastRotatedSalesName] = useState<string>("");
  const [totalRotatedCount, setTotalRotatedCount] = useState<number>(0);
  const [lastSalesNotify, setLastSalesNotify] = useState<{
    success: boolean;
    salesName: string;
    targetPhone: string;
    leadName: string;
    timestamp: string;
    error?: string | null;
  } | null>(null);
  const [savingRotatorConfig, setSavingRotatorConfig] = useState(false);
  const [testingSalesNotify, setTestingSalesNotify] = useState(false);
  const [rotatorSaveFeedback, setRotatorSaveFeedback] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const handleTestSalesNotify = async () => {
    setTestingSalesNotify(true);
    setRotatorSaveFeedback(null);
    try {
      const targetId = nextTurnSalesId || eligibleRotatorPool[0]?.id || "";
      const res = await safeFetchJson("/api/chat/test-sales-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ salesId: targetId })
      });
      if (res.ok && res.data) {
        setLastSalesNotify({
          success: Boolean(res.data.success),
          salesName: res.data.salesName || "Sales PIC",
          targetPhone: res.data.targetPhone || "",
          leadName: "[Uji Tes Notifikasi PIC]",
          timestamp: res.data.timestamp || new Date().toISOString(),
          error: res.data.error || null
        });
        if (res.data.success) {
          setRotatorSaveFeedback(`Tes notifikasi WA berhasil dikirim ke ${res.data.salesName} (+${res.data.targetPhone})!`);
        } else {
          setRotatorSaveFeedback(`Gagal kirim tes WA: ${res.data.error || "Periksa koneksi/token Fonnte."}`);
        }
      } else {
        setRotatorSaveFeedback(res.error || "Gagal menghubungi endpoint tes notifikasi WA.");
      }
    } catch (err: any) {
      setRotatorSaveFeedback(`Gagal menjalankan tes notifikasi: ${err?.message || err}`);
    } finally {
      setTestingSalesNotify(false);
    }
  };

  const fetchRotatorConfig = async () => {
    try {
      const snap = await getDoc(doc(db, "settings", "sales_rotator_config"));
      if (snap.exists()) {
        const data = snap.data() as any;
        if (typeof data.autoRotateEnabled === "boolean") setAutoRotateSales(data.autoRotateEnabled);
        if (typeof data.notifySalesViaWhatsApp === "boolean") setNotifySalesViaWa(data.notifySalesViaWhatsApp);
        if (Array.isArray(data.excludedMemberIds)) setExcludedRotatorSalesIds(data.excludedMemberIds);
        if (data.assignmentCounts && typeof data.assignmentCounts === "object") setRotatorCounts(data.assignmentCounts);
        setLastRotatedSalesId(data.lastAssignedSalesId || "");
        setLastRotatedSalesName(data.lastAssignedSalesName || "");
        setTotalRotatedCount(Number(data.totalRotated || 0));
        if (data.lastSalesNotify && typeof data.lastSalesNotify === "object") {
          setLastSalesNotify(data.lastSalesNotify);
        }
        return;
      }
    } catch (err) {
      console.warn("Could not read sales_rotator_config from Firestore:", err);
    }

    try {
      const res = await safeFetchJson("/api/chat/rotator-config");
      if (res.ok && res.data?.config) {
        const cfg = res.data.config;
        setAutoRotateSales(cfg.autoRotateEnabled !== false);
        setNotifySalesViaWa(Boolean(cfg.notifySalesViaWhatsApp));
        setExcludedRotatorSalesIds(Array.isArray(cfg.excludedMemberIds) ? cfg.excludedMemberIds : []);
        setRotatorCounts(cfg.assignmentCounts || {});
        setLastRotatedSalesId(cfg.lastAssignedSalesId || "");
        setLastRotatedSalesName(cfg.lastAssignedSalesName || "");
        setTotalRotatedCount(Number(cfg.totalRotated || 0));
        if (cfg.lastSalesNotify && typeof cfg.lastSalesNotify === "object") {
          setLastSalesNotify(cfg.lastSalesNotify);
        }
      }
    } catch {}
  };

  const saveRotatorSettings = async (overrides: {
    autoRotateEnabled?: boolean;
    notifySalesViaWhatsApp?: boolean;
    excludedMemberIds?: string[];
    resetCounts?: boolean;
  }) => {
    setSavingRotatorConfig(true);
    setRotatorSaveFeedback(null);

    const nextAutoRotate = overrides.autoRotateEnabled !== undefined ? overrides.autoRotateEnabled : autoRotateSales;
    const nextNotifyWa = overrides.notifySalesViaWhatsApp !== undefined ? overrides.notifySalesViaWhatsApp : notifySalesViaWa;
    const nextExcluded = overrides.excludedMemberIds !== undefined ? overrides.excludedMemberIds : excludedRotatorSalesIds;
    const nextCounts = overrides.resetCounts ? {} : rotatorCounts;
    const nextLastId = overrides.resetCounts ? "" : lastRotatedSalesId;
    const nextLastName = overrides.resetCounts ? "" : lastRotatedSalesName;
    const nextTotal = overrides.resetCounts ? 0 : totalRotatedCount;

    setAutoRotateSales(nextAutoRotate);
    setNotifySalesViaWa(nextNotifyWa);
    setExcludedRotatorSalesIds(nextExcluded);
    if (overrides.resetCounts) {
      setRotatorCounts({});
      setLastRotatedSalesId("");
      setLastRotatedSalesName("");
      setTotalRotatedCount(0);
    }

    const payloadToStore = {
      autoRotateEnabled: nextAutoRotate,
      includeRoles: ["Sales"],
      excludedMemberIds: nextExcluded,
      notifySalesViaWhatsApp: nextNotifyWa,
      assignmentCounts: nextCounts,
      lastAssignedSalesId: nextLastId,
      lastAssignedSalesName: nextLastName,
      totalRotated: nextTotal,
      updatedAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, "settings", "sales_rotator_config"), payloadToStore, { merge: true });
      try {
        await safeFetchJson("/api/chat/rotator-config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            autoRotateEnabled: nextAutoRotate,
            notifySalesViaWhatsApp: nextNotifyWa,
            excludedMemberIds: nextExcluded,
            includeRoles: ["Sales"],
            resetCounts: Boolean(overrides.resetCounts)
          })
        });
      } catch {}
      setRotatorSaveFeedback(
        overrides.resetCounts
          ? "Hitungan antrean rotator di-reset ke 0."
          : "Pengaturan distribusi Sales tersimpan otomatis."
      );
      setTimeout(() => setRotatorSaveFeedback(null), 3000);
    } catch (err: any) {
      console.error("Gagal menyimpan konfigurasi rotator sales:", err);
      setRotatorSaveFeedback("Gagal menyimpan pengaturan rotator ke database.");
    } finally {
      setSavingRotatorConfig(false);
    }
  };

  const rotatorRolePool = React.useMemo(() => {
    const salesOnly = activeTeamMembers.filter((m) => m.role === "Sales");
    const base = salesOnly.length > 0 ? salesOnly : activeTeamMembers.filter((m) => m.role === "CS");
    return [...base].sort((a, b) => {
      const ca = a.createdAt || "";
      const cb = b.createdAt || "";
      if (ca && cb && ca !== cb) return ca.localeCompare(cb);
      return a.id.localeCompare(b.id);
    });
  }, [activeTeamMembers]);

  const eligibleRotatorPool = React.useMemo(() => {
    const excludedSet = new Set(excludedRotatorSalesIds);
    const active = rotatorRolePool.filter((m) => !excludedSet.has(m.id));
    return active.length > 0 ? active : rotatorRolePool;
  }, [rotatorRolePool, excludedRotatorSalesIds]);

  const nextTurnSalesId = React.useMemo(() => {
    if (eligibleRotatorPool.length === 0) return "";
    if (!autoRotateSales) return eligibleRotatorPool[0].id;
    const lastIdx = lastRotatedSalesId ? eligibleRotatorPool.findIndex((m) => m.id === lastRotatedSalesId) : -1;
    const nextIdx = lastIdx >= 0 ? (lastIdx + 1) % eligibleRotatorPool.length : 0;
    return eligibleRotatorPool[nextIdx].id;
  }, [eligibleRotatorPool, autoRotateSales, lastRotatedSalesId]);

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

    const headers = [
      "ID",
      "Nama Prospek",
      "WhatsApp",
      "Pekerjaan",
      "Domisili",
      "Proyek",
      "Tipe Minat",
      "Status",
      "Kualitas Leads",
      "Kategori",
      "Sumber",
      "Penginput Database",
      "Sales Assigned",
      "Catatan Terbaru Sales",
      "Tanggal Masuk"
    ];

    const rows = leads.map(l => [
      l.id,
      l.nama,
      `+${l.nomorWa}`,
      l.pekerjaan || "-",
      l.domisili || "-",
      l.namaProyek,
      l.typeMinat,
      l.status,
      resolveLeadQualityLabel(l),
      l.kategoriLeads,
      l.sumberLeads,
      resolveLeadInputterName(l, teamMembers),
      resolveLeadAssignedSalesName(l, teamMembers),
      resolveLatestSalesNote(l),
      l.createdAt
    ]);

    downloadCsvFile(headers, rows, `best_crm_leads_export_${new Date().toISOString().split('T')[0]}.csv`);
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
            id="tab-ai-config-btn"
            onClick={() => setActiveTab("ai-config")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-all ${
              activeTab === "ai-config"
                ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-slate-50 shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <Cpu className="w-4 h-4 text-blue-600" />
            <span>AI Configuration</span>
          </button>
          <button
            type="button"
            id="tab-team-btn"
            onClick={() => setActiveTab("team")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-all ${
              activeTab === "team"
                ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-slate-50 shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <Users className="w-4 h-4 text-indigo-600" />
            <span>Anggota Tim ({activeTeamMembers.length})</span>
          </button>
          <button
            type="button"
            id="tab-integrations-btn"
            onClick={() => setActiveTab("integrations")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition-all ${
              activeTab === "integrations"
                ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-slate-50 shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <Globe className="w-4 h-4 text-orange-500" />
            <span>Integrasi & Webhook</span>
          </button>
        </div>
      </div>

      {activeTab === "ai-config" ? (
        /* ======================== TAB: AI CONFIGURATION, GOVERNANCE & MULTI PROVIDERS ======================== */
        <div className="space-y-6">
          <Suspense fallback={<div className="h-48 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />}>
            <AiUsageDashboard />
            <AiProviderSettings userRole={currentUser?.role} userId={currentUser?.id} />
          </Suspense>
        </div>
      ) : activeTab === "team" ? (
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
                  <p className="text-[10px] text-slate-400">Total {activeTeamMembers.length} registrasi personil aktif terintegrasi di sistem</p>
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
              {activeTeamMembers.map((member) => (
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
            {/* Card Multi-Provider AI Gateway */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-xl shadow-sm">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      BEST Multi-Provider AI Gateway
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Server-Side AI Provider dengan Automatic Failover & Circuit Breaker
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-3 py-1 text-[11px] font-bold rounded-full flex items-center gap-1.5 ${
                    aiHealth?.overallStatus === "CONNECTED"
                      ? "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800"
                      : aiHealth?.overallStatus === "DEGRADED"
                      ? "bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${
                      aiHealth?.overallStatus === "CONNECTED" ? "bg-emerald-500 animate-pulse" : aiHealth?.overallStatus === "DEGRADED" ? "bg-amber-500" : "bg-slate-400"
                    }`} />
                    Gateway: {aiHealth?.overallStatus || "CONNECTED"}
                  </span>
                  <button
                    type="button"
                    onClick={fetchAllAiStatus}
                    disabled={checkingOverallHealth}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingOverallHealth ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>

              {/* Grid 2 Provider Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* PRIMARY PROVIDER: Google Gemini */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-3 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-[10px] font-extrabold uppercase rounded">
                          Primary
                        </span>
                        <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200">Google Gemini</h4>
                      </div>
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                        geminiStatus?.status === "CONNECTED"
                          ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300"
                          : geminiStatus?.status === "NOT_CONFIGURED"
                          ? "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                          : "bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300"
                      }`}>
                        {geminiStatus?.status || "CONNECTED"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <span className="text-slate-400 text-[9.5px] uppercase font-semibold block">Model</span>
                        <span className="font-mono font-bold text-purple-600 dark:text-purple-400">{geminiStatus?.model || "gemini-3.1-flash-lite"}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[9.5px] uppercase font-semibold block">Source</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Cloud Run Secret</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[9.5px] uppercase font-semibold block">Credential</span>
                        <span className="font-mono text-slate-600 dark:text-slate-400">••••••••••••••••</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[9.5px] uppercase font-semibold block">Variable</span>
                        <span className="font-mono font-bold text-blue-600 dark:text-blue-400">GEMINI_API_KEY</span>
                      </div>
                    </div>

                    {geminiStatus?.message && (
                      <p className="text-[10.5px] text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-950 p-2 rounded-lg border border-slate-100 dark:border-slate-800 leading-snug">
                        {geminiStatus.message}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleCheckGeminiConnection}
                      disabled={checkingGeminiStatus}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {checkingGeminiStatus ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                      <span>[ Uji Gemini ]</span>
                    </button>
                  </div>
                </div>

                {/* FALLBACK PROVIDER: Hugging Face */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-3 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold uppercase rounded">
                          Fallback
                        </span>
                        <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200">Hugging Face</h4>
                      </div>
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                        hfStatus?.status === "CONNECTED"
                          ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300"
                          : hfStatus?.status === "NOT_CONFIGURED"
                          ? "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                          : "bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-300"
                      }`}>
                        {hfStatus?.status || "NOT_CONFIGURED"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <span className="text-slate-400 text-[9.5px] uppercase font-semibold block">Model</span>
                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{hfStatus?.model || "Qwen/Qwen2.5-7B-Instruct"}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[9.5px] uppercase font-semibold block">Source</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Cloud Run Secret</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[9.5px] uppercase font-semibold block">Credential</span>
                        <span className="font-mono text-slate-600 dark:text-slate-400">••••••••••••••••</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[9.5px] uppercase font-semibold block">Variable</span>
                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400">HF_TOKEN</span>
                      </div>
                    </div>

                    {hfStatus?.message ? (
                      <p className="text-[10.5px] text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-950 p-2 rounded-lg border border-slate-100 dark:border-slate-800 leading-snug">
                        {hfStatus.message}
                      </p>
                    ) : (
                      <p className="text-[10.5px] text-slate-600 dark:text-slate-400 bg-amber-50/80 dark:bg-amber-950/40 p-2 rounded-lg border border-amber-200/80 dark:border-amber-900 leading-snug">
                        Hugging Face belum dikonfigurasi. Tambahkan <strong>HF_TOKEN</strong> pada Cloud Run Secret Manager jika ingin mengaktifkan fallback.
                      </p>
                    )}
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleCheckHuggingFace}
                      disabled={checkingHfStatus}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {checkingHfStatus ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                      <span>[ Uji Hugging Face ]</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Failover Policy & Diagnostics */}
              <div className="p-4 rounded-xl border border-purple-200 dark:border-purple-900 bg-purple-50/50 dark:bg-purple-950/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <h4 className="font-bold text-xs text-slate-800 dark:text-slate-200">
                      Automatic Failover Policy
                    </h4>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-purple-700 dark:text-purple-300">
                    Gemini → Hugging Face (ENABLED)
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Jika Google Gemini mengalami rate limit, gangguan server (500/503), atau masalah jaringan, BEST AI Gateway secara otomatis mengalihkan permintaan ke Hugging Face tanpa merusak sesi user.
                </p>

                {failoverResult && (
                  <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-purple-200 dark:border-purple-800 text-[11px] space-y-1">
                    <p className="font-bold text-purple-700 dark:text-purple-300">
                      Hasil Uji Failover: {failoverResult.ok ? "SUKSES" : "PROSES DENGAN KENDALA"}
                    </p>
                    <p className="text-slate-600 dark:text-slate-400">
                      Provider Digunakan: <strong className="uppercase">{failoverResult.provider}</strong> | Fallback Used: <strong>{failoverResult.fallbackUsed ? "YES (Simulasi Sesuai Ekspektasi)" : "NO"}</strong>
                    </p>
                    {failoverResult.content && (
                      <p className="text-slate-500 text-[10.5px] italic bg-slate-50 dark:bg-slate-950 p-2 rounded">
                        "{failoverResult.content.slice(0, 150)}..."
                      </p>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleTestFailover}
                    disabled={failoverTesting}
                    className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {failoverTesting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                    <span>[ Uji Failover ]</span>
                  </button>
                </div>
              </div>

              {/* Guidance for Non-Technical Admin */}
              <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/80 text-[11px] text-blue-900 dark:text-blue-200 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5 text-blue-800 dark:text-blue-200">
                  <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Petunjuk Konfigurasi Cloud Run Secret Manager / Environment:</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[10.5px] font-mono pt-1">
                  <div>• GEMINI_API_KEY (Wajib Primary - Free Tier)</div>
                  <div>• HF_TOKEN (Opsional Fallback)</div>
                  <div>• GEMINI_MODEL (Default: gemini-3.1-flash-lite)</div>
                  <div>• HF_MODEL (Default: Qwen/Qwen2.5-7B-Instruct)</div>
                </div>
              </div>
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

            {/* Card 1: Webhook WhatsApp & Auto Rotation (Fonnte Integration) */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center text-emerald-600">
                    <MessageSquare className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                      Integrasi WhatsApp Gateway & Webhook (Fonnte)
                    </h3>
                    <p className="text-[10px] text-slate-400">Sinkronisasi pesan masuk otomatis menjadi Lead dan balas chat real-time</p>
                  </div>
                </div>

                {/* Connection Status Badge */}
                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                    fonnteStatus === "CONNECTED"
                      ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      : fonnteStatus === "DISCONNECTED"
                      ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                      : fonnteStatus === "ERROR"
                      ? "bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${
                      fonnteStatus === "CONNECTED" ? "bg-emerald-500 animate-pulse" :
                      fonnteStatus === "DISCONNECTED" ? "bg-amber-500" :
                      fonnteStatus === "ERROR" ? "bg-red-500" : "bg-slate-400"
                    }`} />
                    <span>
                      {fonnteStatus === "CONNECTED" ? "Terhubung & Aktif" :
                       fonnteStatus === "DISCONNECTED" ? "Device Terputus (Scan QR)" :
                       fonnteStatus === "ERROR" ? "Koneksi Bermasalah" : "Belum Dikonfigurasi"}
                    </span>
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Hubungkan nomor WhatsApp resmi CS/Sales melalui layanan <strong>Fonnte</strong> (md.fonnte.com). Setiap calon pembeli yang mengirim pesan chat ke WhatsApp otomatis didaftarkan sebagai <strong>Lead Prospek Baru</strong> di status Cold Leads, dialokasikan ke sales bergilir (Round-Robin), dan riwayat percakapannya tercatat di Inbox Chat CRM.
              </p>

              {/* SECTION A: Input Manual Token API Fonnte */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>1. Token API Fonnte (Input Manual)</span>
                  </label>
                  <a
                    href="https://md.fonnte.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 font-semibold"
                  >
                    Buka Dashboard Fonnte <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showFonnteToken ? "text" : "password"}
                      value={fonnteToken}
                      onChange={(e) => setFonnteToken(e.target.value)}
                      placeholder="Masukkan Token API Fonnte dari md.fonnte.com..."
                      className="w-full pl-3 pr-10 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowFonnteToken(!showFonnteToken)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1"
                      title={showFonnteToken ? "Sembunyikan" : "Tampilkan"}
                    >
                      {showFonnteToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSaveFonnteToken()}
                      disabled={fonnteSaving || !fonnteToken.trim()}
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      {fonnteSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      <span>{fonnteSaving ? "Menyimpan..." : "Simpan Token"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTestFonnteConnection()}
                      disabled={fonnteTesting}
                      className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
                    >
                      {fonnteTesting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                      <span>{fonnteTesting ? "Menguji..." : "Uji Koneksi"}</span>
                    </button>
                  </div>
                </div>

                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Token ini digunakan oleh sistem BEST CRM untuk mengirim pesan WhatsApp balasan dan memverifikasi koneksi perangkat.
                </p>

                {/* Device Info & Diagnostic message if available */}
                {fonnteTestMessage && (
                  <div className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                    fonnteStatus === "CONNECTED"
                      ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200"
                      : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200"
                  }`}>
                    {fonnteStatus === "CONNECTED" ? (
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 space-y-0.5">
                      <p className="font-semibold">{fonnteTestMessage}</p>
                      {fonnteDeviceInfo?.phone && (
                        <p className="text-[11px] opacity-90 font-mono">
                          Nomor WA: +{fonnteDeviceInfo.phone} {fonnteDeviceInfo.deviceName ? `(${fonnteDeviceInfo.deviceName})` : ""}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION B: Webhook URL untuk di-Copas ke Fonnte */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>2. Target Webhook URL BEST CRM (Salin & Tempel ke Fonnte)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsEditingCustomDomain(!isEditingCustomDomain)}
                    className="text-[10.5px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    <span>{isEditingCustomDomain ? "Tutup Domain Kustom" : "Ganti Domain Publik (ngrok/Vercel)"}</span>
                  </button>
                </div>

                {isEditingCustomDomain && (
                  <div className="p-3 bg-blue-50/70 dark:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-900/60 space-y-2 text-xs">
                    <p className="text-[11px] text-blue-900 dark:text-blue-200">
                      Jika Anda menggunakan <strong>ngrok</strong> (contoh: <code className="bg-white/80 dark:bg-slate-900 px-1 py-0.5 rounded text-[10px]">https://xxx.ngrok-free.app</code>) atau domain production Vercel/VPS, masukkan domain tersebut di bawah agar Webhook URL yang disalin otomatis mengarah ke sana:
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={customPublicDomain}
                        onChange={(e) => setCustomPublicDomain(e.target.value)}
                        placeholder="Contoh: https://my-crm.vercel.app atau https://xxx.ngrok-free.app"
                        className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          localStorage.setItem("best_crm_custom_webhook_domain", customPublicDomain.trim());
                          setIsEditingCustomDomain(false);
                        }}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs"
                      >
                        Terapkan
                      </button>
                      {customPublicDomain && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomPublicDomain("");
                            localStorage.removeItem("best_crm_custom_webhook_domain");
                          }}
                          className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-lg text-xs"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={dynamicWebhookUrl}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-emerald-600 dark:text-emerald-400 text-xs select-all outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopyWebhookUrl}
                    className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer shadow-sm"
                  >
                    {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedWebhook ? "Tersalin!" : "Salin URL"}</span>
                  </button>
                </div>

                {isLocalOrInternal && !customPublicDomain && (
                  <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/60 rounded-lg flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong>Perhatian Jaringan (Localhost / Sandbox):</strong> Server Fonnte berada di cloud publik (<code className="font-mono text-[10px]">api.fonnte.com</code>) dan <strong>tidak dapat menjangkau alamat localhost atau preview privat</strong>. Agar Fonnte dapat mengirimkan pesan masuk secara live ke komputer ini, gunakan <strong>ngrok</strong> (<code className="font-mono text-[10px]">ngrok http 3000</code>) atau pasang Webhook URL dari domain produksi yang telah dideploy publik.
                    </p>
                  </div>
                )}

                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Tempelkan (Paste) URL Webhook di atas ke menu <strong>Device &gt; Webhook URL</strong> pada dashboard Fonnte Anda di <a href="https://md.fonnte.com" target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 font-semibold underline">md.fonnte.com</a>.
                </p>
              </div>

              {/* SECTION C: Live Webhook Diagnostics & 6-Point System Audit */}
              <div className="p-4 rounded-xl bg-slate-900 text-white border border-slate-800 space-y-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <div>
                      <h4 className="font-bold text-xs uppercase tracking-wider text-slate-200">
                        3. Pusat Diagnostik Sinyal Webhook & Audit Integrasi
                      </h4>
                      <p className="text-[10px] text-slate-400">
                        Audit otomatis 6 lapisan: Gateway, Endpoint, Kredensial, Sinyal Nyata Fonnte, Parser, & Firestore
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={runFullDiagnosticAudit}
                      disabled={checkingWebhookDebug}
                      className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10.5px] rounded-lg font-medium flex items-center gap-1.5 transition-colors border border-slate-700 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${checkingWebhookDebug ? "animate-spin text-blue-400" : ""}`} />
                      <span>{checkingWebhookDebug ? "Mengaudit..." : "Audit Ulang Semua Sinyal"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSimulateWebhookLead}
                      disabled={simulatingWebhook}
                      className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[10.5px] rounded-lg font-bold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
                    >
                      <Sparkles className={`w-3 h-3 ${simulatingWebhook ? "animate-spin" : ""}`} />
                      <span>{simulatingWebhook ? "Menguji..." : "Kirim Simulasi Webhook (Uji Lokal)"}</span>
                    </button>
                    {leads.some(l => l.isSimulation || l.sumberLeads === "Simulasi Webhook (Uji Diagnostik)") && (
                      <button
                        type="button"
                        onClick={handleCleanSimulatedLeads}
                        disabled={cleaningSimLeads}
                        className="px-2.5 py-1.5 bg-red-950/70 hover:bg-red-900/80 text-red-300 text-[10.5px] rounded-lg font-medium flex items-center gap-1.5 transition-colors border border-red-800/80 cursor-pointer"
                        title="Hapus lead yang dibuat khusus untuk pengujian simulasi"
                      >
                        <Trash2 className={`w-3 h-3 ${cleaningSimLeads ? "animate-spin" : ""}`} />
                        <span>{cleaningSimLeads ? "Membersihkan..." : "Bersihkan Lead Simulasi"}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Banner Hasil Uji Simulasi */}
                {simulateResult && (
                  <div className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                    simulateResult.success
                      ? "bg-emerald-950/80 border-emerald-700 text-emerald-200"
                      : "bg-red-950/80 border-red-700 text-red-200"
                  }`}>
                    {simulateResult.success ? <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
                    <div className="space-y-1 flex-1">
                      <p className="font-bold">{simulateResult.message}</p>
                      {simulateResult.success ? (
                        <p className="text-[10.5px] text-emerald-300/90 leading-relaxed">
                          Pipa pemrosesan backend Express, parser data lead, pembuatan lead otomatis di Firestore, dan pembagian ke sales berjalan lancar. Buka tab <strong>Leads Management</strong> untuk melihat lead baru ini.
                        </p>
                      ) : (
                        <p className="text-[10.5px] text-red-300/90 leading-relaxed">
                          Pemeriksaan mendalam: Pastikan backend server online dan konfigurasi routing deployment dapat diakses publik.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* 6-Point Audit Checklist Grid */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 uppercase tracking-wider font-bold">
                    <span>Hasil Audit 6 Titik Integrasi:</span>
                    {diagnosticAudit.lastChecked && (
                      <span className="font-normal font-mono normal-case">Terakhir dicek: {diagnosticAudit.lastChecked}</span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                    
                    {/* A. Server API Gateway */}
                    <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5">
                          <Server className="w-3.5 h-3.5 text-blue-400" />
                          <span className="font-bold text-[11px] text-slate-200">A. Server API Gateway</span>
                        </div>
                        <span className={`px-1.5 py-0.5 text-[9.5px] rounded font-bold font-mono ${
                          diagnosticAudit.serverGateway.status === "OK" ? "bg-emerald-950 text-emerald-400 border border-emerald-800" :
                          diagnosticAudit.serverGateway.status === "CHECKING" ? "bg-blue-950 text-blue-300" :
                          "bg-red-950 text-red-400 border border-red-800"
                        }`}>
                          {diagnosticAudit.serverGateway.status === "OK" ? "ONLINE" :
                           diagnosticAudit.serverGateway.status === "CHECKING" ? "MEMERIKSA..." : "OFFLINE"}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        {diagnosticAudit.serverGateway.message || "Endpoint /api/health"}
                      </p>
                    </div>

                    {/* B. Webhook Endpoint */}
                    <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5">
                          <Wifi className="w-3.5 h-3.5 text-indigo-400" />
                          <span className="font-bold text-[11px] text-slate-200">B. Endpoint Webhook</span>
                        </div>
                        <span className={`px-1.5 py-0.5 text-[9.5px] rounded font-bold font-mono ${
                          diagnosticAudit.webhookEndpoint.status === "OK" ? "bg-emerald-950 text-emerald-400 border border-emerald-800" :
                          diagnosticAudit.webhookEndpoint.status === "CHECKING" ? "bg-blue-950 text-blue-300" :
                          "bg-red-950 text-red-400 border border-red-800"
                        }`}>
                          {diagnosticAudit.webhookEndpoint.status === "OK" ? "AKTIF (200)" :
                           diagnosticAudit.webhookEndpoint.status === "CHECKING" ? "MEMERIKSA..." : "ERROR"}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        {diagnosticAudit.webhookEndpoint.message || "/api/webhooks/whatsapp"}
                      </p>
                    </div>

                    {/* C. Fonnte Configuration */}
                    <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-amber-400" />
                          <span className="font-bold text-[11px] text-slate-200">C. Kredensial Fonnte</span>
                        </div>
                        <span className={`px-1.5 py-0.5 text-[9.5px] rounded font-bold font-mono ${
                          diagnosticAudit.fonnteConfig.status === "OK" ? "bg-emerald-950 text-emerald-400 border border-emerald-800" :
                          diagnosticAudit.fonnteConfig.status === "CHECKING" ? "bg-blue-950 text-blue-300" :
                          "bg-amber-950 text-amber-300 border border-amber-800"
                        }`}>
                          {diagnosticAudit.fonnteConfig.status === "OK" ? "TERPASANG" :
                           diagnosticAudit.fonnteConfig.status === "CHECKING" ? "MEMERIKSA..." : "BELUM ADA"}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        {diagnosticAudit.fonnteConfig.message || "Token Fonnte untuk pesan keluar"}
                      </p>
                    </div>

                    {/* D. Real Webhook Signal */}
                    <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5">
                          <Radio className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="font-bold text-[11px] text-slate-200">D. Sinyal Fonnte Real</span>
                        </div>
                        <span className={`px-1.5 py-0.5 text-[9.5px] rounded font-bold font-mono ${
                          diagnosticAudit.realWebhookSignal.status === "RECEIVED" ? "bg-emerald-950 text-emerald-400 border border-emerald-800 animate-pulse" :
                          diagnosticAudit.realWebhookSignal.status === "CHECKING" ? "bg-blue-950 text-blue-300" :
                          "bg-amber-950 text-amber-400 border border-amber-800"
                        }`}>
                          {diagnosticAudit.realWebhookSignal.status === "RECEIVED" ? "DITERIMA" :
                           diagnosticAudit.realWebhookSignal.status === "CHECKING" ? "MEMERIKSA..." : "BELUM ADA SINYAL"}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        {diagnosticAudit.realWebhookSignal.message || "Sinyal HTTP POST nyata dari md.fonnte.com"}
                      </p>
                    </div>

                    {/* E. Payload Parser */}
                    <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                          <span className="font-bold text-[11px] text-slate-200">E. Parser & Validasi</span>
                        </div>
                        <span className={`px-1.5 py-0.5 text-[9.5px] rounded font-bold font-mono ${
                          diagnosticAudit.payloadParser.status === "OK" ? "bg-emerald-950 text-emerald-400 border border-emerald-800" :
                          diagnosticAudit.payloadParser.status === "CHECKING" ? "bg-blue-950 text-blue-300" :
                          "bg-red-950 text-red-400 border border-red-800"
                        }`}>
                          {diagnosticAudit.payloadParser.status === "OK" ? "SIAP / VALID" :
                           diagnosticAudit.payloadParser.status === "CHECKING" ? "MEMERIKSA..." : "ERROR"}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        {diagnosticAudit.payloadParser.message || "Ekstraksi sender, name, message"}
                      </p>
                    </div>

                    {/* F. Firestore Persistence */}
                    <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5">
                          <Database className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="font-bold text-[11px] text-slate-200">F. Penyimpanan Firestore</span>
                        </div>
                        <span className={`px-1.5 py-0.5 text-[9.5px] rounded font-bold font-mono ${
                          diagnosticAudit.firestoreStorage.status === "OK" ? "bg-emerald-950 text-emerald-400 border border-emerald-800" :
                          diagnosticAudit.firestoreStorage.status === "CHECKING" ? "bg-blue-950 text-blue-300" :
                          "bg-red-950 text-red-400 border border-red-800"
                        }`}>
                          {diagnosticAudit.firestoreStorage.status === "OK" ? "TERVERIFIKASI" :
                           diagnosticAudit.firestoreStorage.status === "CHECKING" ? "MEMERIKSA..." : "PENDING"}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        {diagnosticAudit.firestoreStorage.message || "Koleksi leads & chat_messages"}
                      </p>
                    </div>

                  </div>
                </div>

                {/* Detail Sinyal & Riwayat Pesan Masuk */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                  <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 space-y-1.5">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                      Status Log Webhook Terakhir
                    </span>
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${
                        webhookDebugInfo?.realWebhookReceived ? "bg-emerald-400 animate-pulse" :
                        webhookDebugInfo?.webhookReceived === "SIMULATION_ONLY" ? "bg-cyan-400" : "bg-amber-400"
                      }`} />
                      <span className="font-bold font-mono text-[11px] text-slate-200">
                        {webhookDebugInfo?.realWebhookReceived
                          ? `SINYAL REAL FONNTE DITERIMA (${webhookDebugInfo.lastWebhookLog?.status || "OK"})`
                          : webhookDebugInfo?.webhookReceived === "SIMULATION_ONLY"
                          ? "TERCATAT UJI SIMULASI (BELUM ADA SINYAL REAL DARI FONNTE)"
                          : "BELUM ADA SINYAL WEBHOOK DARI FONNTE"}
                      </span>
                    </div>
                    {webhookDebugInfo?.lastWebhookLog && typeof webhookDebugInfo.lastWebhookLog === "object" ? (
                      <div className="pt-1 text-[10.5px] text-slate-400 space-y-0.5 font-mono">
                        <p>Waktu: <span className="text-slate-200">{new Date(webhookDebugInfo.lastWebhookLog.timestamp).toLocaleString("id-ID")}</span></p>
                        <p>Tipe: <span className={webhookDebugInfo.lastWebhookLog.isSimulation ? "text-cyan-400" : "text-emerald-400"}>
                          {webhookDebugInfo.lastWebhookLog.isSimulation ? "Simulasi UI (Lokal)" : "Webhook Asli Fonnte"}
                        </span></p>
                        <p>Pengirim: <span className="text-emerald-400">+{webhookDebugInfo.lastWebhookLog.sender}</span></p>
                        <p className="truncate">Pesan: <span className="text-slate-300 italic">"{webhookDebugInfo.lastWebhookLog.message}"</span></p>
                      </div>
                    ) : (
                      <p className="text-[10.5px] text-amber-300/80 leading-relaxed pt-1">
                        Server CRM belum pernah menerima kiriman HTTP POST dari Fonnte. Salin URL di Section B ke Webhook URL di md.fonnte.com.
                      </p>
                    )}
                  </div>

                  <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 space-y-1.5">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                      Riwayat Pesan Masuk Terakhir ({webhookDebugInfo?.recentMessagesCount || 0} pesan)
                    </span>
                    {webhookDebugInfo?.recentMessages && webhookDebugInfo.recentMessages.length > 0 ? (
                      <div className="space-y-1.5 max-h-24 overflow-y-auto pr-1">
                        {webhookDebugInfo.recentMessages.slice(0, 3).map((msg: any, i: number) => (
                          <div key={i} className="text-[10px] p-1.5 bg-slate-900 rounded border border-slate-800 flex items-center justify-between gap-2">
                            <div className="truncate flex-1">
                              <span className="font-bold text-slate-200">{msg.customerName}</span>
                              <span className="text-slate-400 ml-1">({msg.phone})</span>
                              <p className="text-slate-400 italic truncate">"{msg.text}"</p>
                            </div>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-400 font-mono text-[9px] shrink-0">
                              {msg.leadAction === "created" ? "Lead Baru" : "Update"}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10.5px] text-slate-500 italic pt-1">
                        Belum ada pesan yang terekam di database.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* SECTION D: Panduan Langkah Demi Langkah */}
              <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/60 space-y-2.5 text-xs">
                <h4 className="font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                  <Info className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Panduan Praktis Menghubungkan Fonnte ke BEST CRM:</span>
                </h4>
                <ol className="list-decimal pl-5 space-y-1.5 text-slate-700 dark:text-slate-300 text-[11px] leading-relaxed">
                  <li>
                    Buka <a href="https://md.fonnte.com" target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 font-semibold underline inline-flex items-center gap-0.5">md.fonnte.com <ExternalLink className="w-2.5 h-2.5" /></a> dan masuk ke akun Anda.
                  </li>
                  <li>
                    Salin <strong>Token API</strong> perangkat Anda, tempelkan ke kolom <strong>Token API Fonnte</strong> di atas, lalu klik <strong>Simpan Token</strong>.
                  </li>
                  <li>
                    Klik tombol <strong>Salin URL</strong> pada kolom <strong>Target Webhook URL</strong> di atas.
                  </li>
                  <li>
                    Di dashboard Fonnte, masuk menu <strong>Device</strong> &gt; klik <strong>Edit</strong> (icon pensil) pada perangkat WhatsApp Anda.
                  </li>
                  <li>
                    Tempelkan (Paste) URL ke kolom <strong>Webhook URL</strong>.
                  </li>
                  <li>
                    <strong className="text-emerald-600 dark:text-emerald-400">Penting:</strong> Pastikan opsi <strong>Auto Read</strong> disetel ke <strong>"On"</strong> (aktif). Di Fonnte <em>tidak ada centang "Incoming Message"</em> karena Fonnte secara default otomatis meneruskan semua pesan masuk ke Webhook URL tersebut!
                  </li>
                  <li>
                    Klik <strong>Simpan / Save</strong> di Fonnte. Selesai! Kini setiap chat masuk langsung otomatis terkirim ke BEST CRM.
                  </li>
                </ol>
              </div>

              {/* SECTION E: Auto Rotation Setting (Persisted Round-Robin + WA Notification) */}
              <div className="p-4 bg-slate-50/80 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800 rounded-xl text-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
                    <FileCheck2 className="w-4 h-4 text-orange-500" />
                    <span>Auto-Rotation Sales Leads (Round Robin Terpersisten)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                      Total Rotasi: {totalRotatedCount} lead
                    </span>
                    <button
                      type="button"
                      disabled={savingRotatorConfig}
                      onClick={() => saveRotatorSettings({ resetCounts: true })}
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      title="Reset hitungan & mulai antrean dari Sales pertama"
                    >
                      <RefreshCw className={`w-3 h-3 ${savingRotatorConfig ? "animate-spin" : ""}`} />
                      <span>Reset Hitungan</span>
                    </button>
                  </div>
                </div>

                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Ketika pesan WhatsApp baru masuk dari prospek baru, sistem membagi tugas follow-up secara bergilir adil (<strong>1-by-1 cyclic</strong>) dan menyimpan posisi antrean di Firestore sehingga tetap adil meskipun server restart.
                </p>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="auto-rot-fonnte"
                      checked={autoRotateSales}
                      disabled={savingRotatorConfig}
                      onChange={(e) => saveRotatorSettings({ autoRotateEnabled: e.target.checked })}
                      className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                    />
                    <label htmlFor="auto-rot-fonnte" className="font-semibold text-slate-700 dark:text-slate-300 cursor-pointer text-[11px]">
                      Aktifkan Pembagian Bergilir Adil (Round Robin) ke Tim Sales
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="checkbox"
                      id="notify-sales-wa"
                      checked={notifySalesViaWa}
                      disabled={savingRotatorConfig}
                      onChange={(e) => saveRotatorSettings({ notifySalesViaWhatsApp: e.target.checked })}
                      className="rounded text-emerald-600 focus:ring-0 cursor-pointer"
                    />
                    <label htmlFor="notify-sales-wa" className="font-semibold text-slate-700 dark:text-slate-300 cursor-pointer text-[11px]">
                      Kirim Notifikasi WA Otomatis ke Sales PIC saat Lead Baru Masuk (via Fonnte)
                    </label>
                    <button
                      type="button"
                      disabled={testingSalesNotify || eligibleRotatorPool.length === 0}
                      onClick={handleTestSalesNotify}
                      className="px-2 py-0.5 rounded-md border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-[10px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      title="Kirim pesan WA percobaan sekarang ke Sales PIC urutan berikutnya untuk memastikan notifikasi bekerja"
                    >
                      <Zap className={`w-3 h-3 ${testingSalesNotify ? "animate-pulse" : ""}`} />
                      <span>{testingSalesNotify ? "Mengirim Tes..." : "Tes Kirim Notif WA"}</span>
                    </button>
                    {notifySalesViaWa && fonnteStatus !== "CONNECTED" && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        Pastikan Device Fonnte berstatus CONNECTED agar pesan terkirim
                      </span>
                    )}
                  </div>
                </div>

                {!autoRotateSales && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10.5px] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Pembagian bergilir (Round Robin) saat ini tidak dicentang — semua lead baru otomatis masuk ke{" "}
                      <strong>{eligibleRotatorPool[0]?.name || "Sales pertama"}</strong> saja.
                    </span>
                  </div>
                )}

                {notifySalesViaWa && lastSalesNotify && (
                  <div
                    className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] flex items-center gap-1.5 ${
                      lastSalesNotify.success
                        ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {lastSalesNotify.success ? (
                      <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {lastSalesNotify.success
                        ? `Notifikasi WA terakhir terkirim ke ${lastSalesNotify.salesName} (+${lastSalesNotify.targetPhone}) untuk lead "${lastSalesNotify.leadName}" (${new Date(lastSalesNotify.timestamp).toLocaleString("id-ID")}).`
                        : `Notifikasi WA terakhir ke ${lastSalesNotify.salesName} (+${lastSalesNotify.targetPhone}) gagal: ${lastSalesNotify.error || "Cek koneksi/kuota Fonnte"}.`}
                    </span>
                  </div>
                )}

                {notifySalesViaWa && !lastSalesNotify && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[10.5px] flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0 text-blue-500" />
                    <span>
                      Notifikasi WA dikirim otomatis hanya saat ada <strong>prospek baru pertama kali chat</strong> (bukan balasan dari nomor yang sudah tersimpan sebelumnya).
                    </span>
                  </div>
                )}

                {rotatorSaveFeedback && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-medium flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{rotatorSaveFeedback}</span>
                  </div>
                )}

                {/* Active Sales Rotator Pool & Live Quota Breakdown */}
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-blue-600" />
                      <span>Antrean & Kuota Rotator Tim Sales ({eligibleRotatorPool.length} Aktif dari {rotatorRolePool.length})</span>
                    </span>
                    {lastRotatedSalesName && (
                      <span className="text-slate-500 dark:text-slate-400">
                        Terakhir ke: <strong className="text-slate-700 dark:text-slate-200">{lastRotatedSalesName}</strong>
                      </span>
                    )}
                  </div>

                  {rotatorRolePool.length === 0 ? (
                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[10.5px] text-amber-800 dark:text-amber-300">
                      Belum ada anggota tim dengan role <strong>Sales</strong> yang aktif. Tambahkan sales di tab Manajemen Tim agar rotator dapat berjalan.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {rotatorRolePool.map((member) => {
                        const isExcluded = excludedRotatorSalesIds.includes(member.id);
                        const isIncluded = !isExcluded;
                        const isNext = member.id === nextTurnSalesId;
                        const count = rotatorCounts[member.id] || 0;
                        const hasPhone = Boolean(member.phone && member.phone.replace(/\D/g, "").length >= 9);

                        return (
                          <div
                            key={member.id}
                            className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                              isIncluded
                                ? isNext
                                  ? "bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800"
                                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                                : "bg-slate-100/70 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800/60 opacity-65"
                            }`}
                          >
                            <label className="flex items-start gap-2 cursor-pointer min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={isIncluded}
                                disabled={savingRotatorConfig}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  let nextExcluded: string[];
                                  if (checked) {
                                    nextExcluded = excludedRotatorSalesIds.filter((id) => id !== member.id);
                                  } else {
                                    if (eligibleRotatorPool.length <= 1 && isIncluded) {
                                      setRotatorSaveFeedback("Minimal 1 Sales harus tetap aktif dalam antrean rotator.");
                                      return;
                                    }
                                    nextExcluded = [...excludedRotatorSalesIds, member.id];
                                  }
                                  saveRotatorSettings({ excludedMemberIds: nextExcluded });
                                }}
                                className="mt-0.5 rounded text-blue-600 focus:ring-0 cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-[11px] text-slate-800 dark:text-slate-100 truncate">
                                    {member.name}
                                  </span>
                                  {isNext && autoRotateSales && (
                                    <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-bold">
                                      Giliran Berikutnya
                                    </span>
                                  )}
                                  {!isIncluded && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[9px] font-semibold">
                                      Dijeda
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                  {member.phone || "No. WA belum diisi"} {member.assignedProject ? `• ${member.assignedProject}` : ""}
                                </div>
                                {notifySalesViaWa && !hasPhone && isIncluded && (
                                  <div className="text-[9.5px] text-amber-600 dark:text-amber-400 font-medium">
                                    No. WA Sales kosong (notifikasi WA dilewati)
                                  </div>
                                )}
                              </div>
                            </label>
                            <div className="shrink-0 text-right">
                              <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono font-bold text-[10.5px]">
                                {count} lead
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Card 1B: Otomatisasi WA Fonnte (Reminder FU 1-5 & Rekap Leads Harian) */}
            <Suspense fallback={<div className="h-48 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />}>
              <WaAutomationSettingsPanel
                effectiveOrigin={effectiveOrigin}
                fonnteStatus={fonnteStatus}
                activeTeamMembers={activeTeamMembers}
              />
            </Suspense>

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

            {/* Penyelarasan Data Cloud (PC & HP) */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5">
              <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2 text-blue-600 dark:text-blue-400">
                <RefreshCw className="w-4.5 h-4.5" />
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Penyelarasan Data Cloud (PC & HP)</h3>
              </div>
              
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Gunakan tombol ini jika data di Handphone atau PC Anda berbeda dengan rekan tim. Fitur ini hanya menyelaraskan cache memori lokal browser di perangkat ini dan menarik data terbaru dari Cloud Firestore (Database cloud Anda tetap aman 100% dan tidak pernah terhapus).
              </p>

              <button
                onClick={() => {
                  localStorage.removeItem("best_crm_initialized");
                  localStorage.removeItem("best_crm_leads");
                  localStorage.removeItem("best_crm_activities");
                  localStorage.removeItem("best_crm_projects");
                  localStorage.removeItem("best_crm_attendances");
                  localStorage.removeItem("best_crm_user_activity_logs");
                  window.location.reload();
                }}
                className="w-full py-2 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-xs font-bold rounded-xl border border-blue-200 dark:border-blue-800 transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Bersihkan Cache & Tarik Data Terbaru Cloud
              </button>
            </div>

            {/* Wipe / Factory Reset Tool */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3.5">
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
