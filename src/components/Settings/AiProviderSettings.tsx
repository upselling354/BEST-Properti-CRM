import React, { useState, useEffect } from "react";
import {
  Sparkles,
  Cpu,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Sliders,
  ShieldCheck,
  Zap,
  Info,
  Lock,
  ArrowRight,
  Server,
  Activity,
  Layers,
  KeyRound,
  ExternalLink,
} from "lucide-react";
import {
  getAiConfig,
  saveAiConfig,
  testAiProvider,
  getAiHealth,
  triggerFailoverTest,
  extractErrorMessage,
} from "../../lib/geminiClient";

interface ProviderInfo {
  provider: "gemini" | "openai" | "huggingface";
  name: string;
  configured: boolean;
  maskedKey: string;
  model: string;
  capabilities: string[];
  isPrimary: boolean;
  priorityRank: number;
}

interface AiProviderSettingsProps {
  userRole?: string;
  userId?: string;
}

export const AiProviderSettings: React.FC<AiProviderSettingsProps> = ({ userRole = "admin", userId }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [routing, setRouting] = useState({
    primary: "gemini" as "gemini" | "openai" | "huggingface",
    fallback1: "openai" as "gemini" | "openai" | "huggingface",
    fallback2: "huggingface" as "gemini" | "openai" | "huggingface",
  });

  const [testResults, setTestResults] = useState<
    Record<
      string,
      {
        testing: boolean;
        success?: boolean;
        status?: string;
        message?: string;
        latencyMs?: number;
      }
    >
  >({
    gemini: { testing: false },
    openai: { testing: false },
    huggingface: { testing: false },
  });

  const [activeKeyModal, setActiveKeyModal] = useState<"gemini" | "openai" | "huggingface" | null>(null);
  const [inputKey, setInputKey] = useState("");
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [notification, setNotification] = useState<{ type: "success" | "error" | "info"; message: string } | null>(null);

  // Health and metrics
  const [healthData, setHealthData] = useState<any>(null);
  const [failoverTesting, setFailoverTesting] = useState(false);
  const [failoverResult, setFailoverResult] = useState<any>(null);

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const [configData, health] = await Promise.all([
        getAiConfig(userRole),
        getAiHealth(),
      ]);

      if (configData) {
        setProviders(configData.providers || []);
        if (configData.routing) {
          setRouting({
            primary: configData.routing.primary || "gemini",
            fallback1: configData.routing.fallback1 || "openai",
            fallback2: configData.routing.fallback2 || "huggingface",
          });
        }
      }
      if (health) {
        setHealthData(health);
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message: extractErrorMessage(err, "Gagal memuat data konfigurasi AI."),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, [userRole]);

  const handleTestConnection = async (providerId: "gemini" | "openai" | "huggingface") => {
    setTestResults((prev) => ({
      ...prev,
      [providerId]: { testing: true },
    }));

    try {
      const result = await testAiProvider(providerId);
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          testing: false,
          success: result.success,
          status: result.status,
          message: result.message,
          latencyMs: result.latencyMs,
        },
      }));

      if (result.success) {
        setNotification({
          type: "success",
          message: `Koneksi ${providerId.toUpperCase()} Berhasil! Latency: ${result.latencyMs || 0}ms`,
        });
      } else {
        setNotification({
          type: "error",
          message: `Uji koneksi ${providerId.toUpperCase()} Gagal: ${result.message || result.status}`,
        });
      }
    } catch (err: any) {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          testing: false,
          success: false,
          status: "ERROR",
          message: extractErrorMessage(err, "Koneksi gagal."),
        },
      }));
    }
  };

  const handleRoutingChange = (slot: "primary" | "fallback1" | "fallback2", value: "gemini" | "openai" | "huggingface") => {
    const allProviders: Array<"gemini" | "openai" | "huggingface"> = ["gemini", "openai", "huggingface"];
    const current = { ...routing, [slot]: value };

    // Automatically resolve duplicate slot selection
    if (slot === "primary") {
      if (current.fallback1 === value) {
        current.fallback1 = allProviders.find((p) => p !== value && p !== current.fallback2) || "openai";
      }
      if (current.fallback2 === value) {
        current.fallback2 = allProviders.find((p) => p !== value && p !== current.fallback1) || "huggingface";
      }
    } else if (slot === "fallback1") {
      if (current.primary === value) {
        current.primary = allProviders.find((p) => p !== value && p !== current.fallback2) || "gemini";
      }
      if (current.fallback2 === value) {
        current.fallback2 = allProviders.find((p) => p !== value && p !== current.primary) || "huggingface";
      }
    } else if (slot === "fallback2") {
      if (current.primary === value) {
        current.primary = allProviders.find((p) => p !== value && p !== current.fallback1) || "gemini";
      }
      if (current.fallback1 === value) {
        current.fallback1 = allProviders.find((p) => p !== value && p !== current.primary) || "openai";
      }
    }

    setRouting(current);
  };

  const handleSaveRouting = async () => {
    setSaving(true);
    try {
      const res = await saveAiConfig(
        {
          routing,
          userId,
        },
        userRole
      );

      if (res.success) {
        setNotification({
          type: "success",
          message: "Konfigurasi urutan prioritas AI Provider berhasil disimpan.",
        });
        await fetchConfig();
      } else {
        setNotification({
          type: "error",
          message: res.error || "Gagal menyimpan konfigurasi routing.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message: extractErrorMessage(err, "Gagal menghubungi server."),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveApiKey = async () => {
    if (!activeKeyModal) return;
    if (!inputKey || inputKey.trim() === "") {
      setNotification({ type: "error", message: "API Key tidak boleh kosong." });
      return;
    }

    setModalSubmitting(true);
    try {
      const res = await saveAiConfig(
        {
          provider: activeKeyModal,
          apiKey: inputKey.trim(),
          userId,
        },
        userRole
      );

      if (res.success) {
        setNotification({
          type: "success",
          message: res.message || `API Key untuk ${activeKeyModal.toUpperCase()} berhasil diperbarui.`,
        });
        setActiveKeyModal(null);
        setInputKey("");
        await fetchConfig();
        // Automatically trigger connection test
        handleTestConnection(activeKeyModal);
      } else {
        setNotification({
          type: "error",
          message: res.error || "Gagal memperbarui API Key.",
        });
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message: extractErrorMessage(err, "Gagal menyimpan API Key."),
      });
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleRunFailoverTest = async () => {
    setFailoverTesting(true);
    setFailoverResult(null);
    try {
      const res = await triggerFailoverTest();
      setFailoverResult(res);
      if (res.ok || res.success) {
        setNotification({
          type: "success",
          message: `Uji Failover Sukses! Dialihkan ke: ${(res.provider || "Fallback").toUpperCase()}`,
        });
      } else {
        setNotification({
          type: "error",
          message: `Uji Failover Gagal: ${res.message || "Unknown error"}`,
        });
      }
    } catch (err: any) {
      setFailoverResult({ ok: false, message: extractErrorMessage(err) });
    } finally {
      setFailoverTesting(false);
    }
  };

  const getStatusBadge = (provider: ProviderInfo) => {
    const test = testResults[provider.provider];
    const status = test?.status || (provider.configured ? "CONNECTED" : "NOT_CONFIGURED");

    switch (status) {
      case "CONNECTED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Connected
          </span>
        );
      case "NOT_CONFIGURED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20">
            <AlertTriangle className="w-3.5 h-3.5" />
            Not Configured
          </span>
        );
      case "AUTH_ERROR":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <KeyRound className="w-3.5 h-3.5" />
            Auth Error
          </span>
        );
      case "RATE_LIMIT":
      case "RATE_LIMITED":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Zap className="w-3.5 h-3.5" />
            Rate Limit
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            <XCircle className="w-3.5 h-3.5" />
            Error
          </span>
        );
    }
  };

  const getPriorityLabel = (providerId: string) => {
    if (routing.primary === providerId) {
      return (
        <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-blue-600 text-white">
          Primary
        </span>
      );
    }
    if (routing.fallback1 === providerId) {
      return (
        <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
          Fallback 1
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20">
        Fallback 2
      </span>
    );
  };

  return (
    <div id="ai-provider-settings-container" className="space-y-8 max-w-5xl">
      {/* Header Info */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Cpu className="w-6 h-6 text-blue-600" />
            Multi-AI Provider Configuration
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Kelola integrasi Google Gemini, OpenAI, dan Hugging Face dengan failover otomatis dan circuit breaker.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            id="refresh-ai-config-btn"
            onClick={fetchConfig}
            disabled={loading}
            className="px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Status
          </button>
        </div>
      </div>

      {/* Notifications */}
      {notification && (
        <div
          className={`p-4 rounded-xl text-sm flex items-start justify-between gap-3 border ${
            notification.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200"
              : notification.type === "error"
              ? "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200"
              : "bg-blue-500/10 border-blue-500/30 text-blue-800 dark:text-blue-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            <span>{notification.message}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-xs font-bold uppercase opacity-60 hover:opacity-100"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Provider Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* 1. Google Gemini Card */}
        {(() => {
          const gemini = providers.find((p) => p.provider === "gemini") || {
            provider: "gemini" as const,
            name: "Google Gemini",
            configured: true,
            maskedKey: "AIza••••••••92x",
            model: "gemini-3.1-flash-lite",
            capabilities: ["GENERAL_CHAT", "CRM_ANALYSIS", "WHATSAPP_COPY", "LEAD_SCORING"],
            isPrimary: routing.primary === "gemini",
            priorityRank: 1,
          };
          const test = testResults.gemini;

          return (
            <div
              id="card-ai-gemini"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between hover:border-blue-500/40 transition"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold">
                      G
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                        Google Gemini
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {gemini.model}
                      </p>
                    </div>
                  </div>
                  {getPriorityLabel("gemini")}
                </div>

                <div className="space-y-3 my-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Status Gateway:</span>
                    {getStatusBadge(gemini)}
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-500 font-medium">API Key Mask:</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {gemini.maskedKey}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-medium">Storage:</span>
                      <span className="text-slate-700 dark:text-slate-300 font-mono text-[10px]">
                        Cloud Run / Secret Manager
                      </span>
                    </div>
                  </div>

                  {test.message && (
                    <div
                      className={`text-[11px] p-2.5 rounded-lg border ${
                        test.success
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {test.message}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  id="test-gemini-btn"
                  onClick={() => handleTestConnection("gemini")}
                  disabled={test.testing}
                  className="flex-1 py-2 px-3 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-900/30 text-slate-700 dark:text-slate-300 hover:text-blue-600 transition flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${test.testing ? "animate-spin" : ""}`} />
                  {test.testing ? "Testing..." : "Test Connection"}
                </button>
                <button
                  id="update-key-gemini-btn"
                  onClick={() => {
                    setActiveKeyModal("gemini");
                    setInputKey("");
                  }}
                  className="p-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                  title="Update Gemini API Key"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })()}

        {/* 2. OpenAI Card */}
        {(() => {
          const openai = providers.find((p) => p.provider === "openai") || {
            provider: "openai" as const,
            name: "OpenAI (ChatGPT)",
            configured: false,
            maskedKey: "Not Configured",
            model: "gpt-4o-mini",
            capabilities: ["GENERAL_CHAT", "CRM_ANALYSIS", "WHATSAPP_COPY", "LEAD_SCORING"],
            isPrimary: routing.primary === "openai",
            priorityRank: 2,
          };
          const test = testResults.openai;

          return (
            <div
              id="card-ai-openai"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between hover:border-emerald-500/40 transition"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center font-bold">
                      O
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                        OpenAI (ChatGPT)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {openai.model}
                      </p>
                    </div>
                  </div>
                  {getPriorityLabel("openai")}
                </div>

                <div className="space-y-3 my-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Status Gateway:</span>
                    {getStatusBadge(openai)}
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-500 font-medium">API Key Mask:</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {openai.maskedKey}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-medium">Storage:</span>
                      <span className="text-slate-700 dark:text-slate-300 font-mono text-[10px]">
                        Cloud Run / Secret Manager
                      </span>
                    </div>
                  </div>

                  {test.message && (
                    <div
                      className={`text-[11px] p-2.5 rounded-lg border ${
                        test.success
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {test.message}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  id="test-openai-btn"
                  onClick={() => handleTestConnection("openai")}
                  disabled={test.testing}
                  className="flex-1 py-2 px-3 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-slate-700 dark:text-slate-300 hover:text-emerald-600 transition flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${test.testing ? "animate-spin" : ""}`} />
                  {test.testing ? "Testing..." : "Test Connection"}
                </button>
                <button
                  id="update-key-openai-btn"
                  onClick={() => {
                    setActiveKeyModal("openai");
                    setInputKey("");
                  }}
                  className="p-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                  title="Update OpenAI API Key"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })()}

        {/* 3. Hugging Face Card */}
        {(() => {
          const hf = providers.find((p) => p.provider === "huggingface") || {
            provider: "huggingface" as const,
            name: "Hugging Face Inference",
            configured: false,
            maskedKey: "Not Configured",
            model: "meta-llama/Llama-3.2-3B-Instruct",
            capabilities: ["GENERAL_CHAT", "CRM_ANALYSIS", "WHATSAPP_COPY"],
            isPrimary: routing.primary === "huggingface",
            priorityRank: 3,
          };
          const test = testResults.huggingface;

          return (
            <div
              id="card-ai-huggingface"
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between hover:border-amber-500/40 transition"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold">
                      H
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                        Hugging Face
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                        {hf.model}
                      </p>
                    </div>
                  </div>
                  {getPriorityLabel("huggingface")}
                </div>

                <div className="space-y-3 my-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Status Gateway:</span>
                    {getStatusBadge(hf)}
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-500 font-medium">API Key Mask:</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {hf.maskedKey}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-medium">Storage:</span>
                      <span className="text-slate-700 dark:text-slate-300 font-mono text-[10px]">
                        Cloud Run / Secret Manager
                      </span>
                    </div>
                  </div>

                  {test.message && (
                    <div
                      className={`text-[11px] p-2.5 rounded-lg border ${
                        test.success
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {test.message}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  id="test-huggingface-btn"
                  onClick={() => handleTestConnection("huggingface")}
                  disabled={test.testing}
                  className="flex-1 py-2 px-3 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-900/30 text-slate-700 dark:text-slate-300 hover:text-amber-600 transition flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${test.testing ? "animate-spin" : ""}`} />
                  {test.testing ? "Testing..." : "Test Connection"}
                </button>
                <button
                  id="update-key-huggingface-btn"
                  onClick={() => {
                    setActiveKeyModal("huggingface");
                    setInputKey("");
                  }}
                  className="p-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
                  title="Update Hugging Face API Key"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {/* AI Routing Priority Setup */}
      <div id="ai-routing-section" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base flex items-center gap-2">
              <Sliders className="w-5 h-5 text-blue-600" />
              AI Routing & Failover Priority
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Atur urutan eksekusi model AI. Sistem akan secara otomatis mengalihkan (failover) ke fallback berikutnya jika terjadi timeout, kuota habis (429), atau gangguan upstream.
            </p>
          </div>
          <button
            id="save-ai-routing-btn"
            onClick={handleSaveRouting}
            disabled={saving}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            {saving ? "Menyimpan..." : "Simpan Urutan Routing"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Primary Slot */}
          <div className="p-4 rounded-xl border-2 border-blue-500/30 bg-blue-500/[0.02]">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] flex items-center justify-center font-bold">1</span>
                Primary Provider
              </label>
              <span className="text-[10px] font-semibold text-blue-600">Prioritas Utama</span>
            </div>
            <select
              id="select-primary-provider"
              value={routing.primary}
              onChange={(e) => handleRoutingChange("primary", e.target.value as any)}
              className="w-full text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="gemini">Google Gemini (Default)</option>
              <option value="openai">OpenAI (ChatGPT)</option>
              <option value="huggingface">Hugging Face Inference</option>
            </select>
          </div>

          {/* Fallback 1 Slot */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] flex items-center justify-center font-bold">2</span>
                Fallback #1
              </label>
              <span className="text-[10px] font-semibold text-slate-500">Cadangan Pertama</span>
            </div>
            <select
              id="select-fallback1-provider"
              value={routing.fallback1}
              onChange={(e) => handleRoutingChange("fallback1", e.target.value as any)}
              className="w-full text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="openai">OpenAI (ChatGPT)</option>
              <option value="gemini">Google Gemini</option>
              <option value="huggingface">Hugging Face Inference</option>
            </select>
          </div>

          {/* Fallback 2 Slot */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] flex items-center justify-center font-bold">3</span>
                Fallback #2
              </label>
              <span className="text-[10px] font-semibold text-slate-500">Cadangan Kedua</span>
            </div>
            <select
              id="select-fallback2-provider"
              value={routing.fallback2}
              onChange={(e) => handleRoutingChange("fallback2", e.target.value as any)}
              className="w-full text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="huggingface">Hugging Face Inference</option>
              <option value="openai">OpenAI (ChatGPT)</option>
              <option value="gemini">Google Gemini</option>
            </select>
          </div>
        </div>
      </div>

      {/* Diagnostics & Failover Simulation Test */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-600" />
              Observability & Failover Diagnostics
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Uji ketahanan arsitektur AI Gateway untuk memastikan transisi ke provider cadangan berjalan mulus tanpa downtime.
            </p>
          </div>
          <button
            id="run-failover-test-btn"
            onClick={handleRunFailoverTest}
            disabled={failoverTesting}
            className="px-4 py-2 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold rounded-xl transition flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            <Zap className={`w-3.5 h-3.5 ${failoverTesting ? "animate-spin" : ""}`} />
            {failoverTesting ? "Menjalankan Uji..." : "Uji Simulasi Failover"}
          </button>
        </div>

        {healthData && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-4">
            <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl">
              <span className="text-[11px] text-slate-500 font-medium">Total AI Requests:</span>
              <p className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {healthData.metrics?.totalRequests || 0}
              </p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl">
              <span className="text-[11px] text-slate-500 font-medium">Primary Success:</span>
              <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {healthData.metrics?.primarySuccessCount || 0}
              </p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl">
              <span className="text-[11px] text-slate-500 font-medium">Failovers Used:</span>
              <p className="text-base font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                {healthData.metrics?.fallbackSuccessCount || 0}
              </p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl">
              <span className="text-[11px] text-slate-500 font-medium">Gateway Health:</span>
              <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {healthData.status || "OK"}
              </p>
            </div>
          </div>
        )}

        {failoverResult && (
          <div
            className={`p-4 rounded-xl border text-xs ${
              failoverResult.ok || failoverResult.success
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-100"
                : "bg-rose-500/10 border-rose-500/30 text-rose-900 dark:text-rose-100"
            }`}
          >
            <div className="flex items-center justify-between font-bold mb-1">
              <span>Hasil Uji Simulasi Failover:</span>
              <span>Provider: {(failoverResult.provider || "openai").toUpperCase()}</span>
            </div>
            <p className="mt-1 text-slate-700 dark:text-slate-300">
              {failoverResult.content || failoverResult.text || failoverResult.message || "Simulasi sukses diarahkan ke fallback."}
            </p>
          </div>
        )}
      </div>

      {/* Modal Update API Key */}
      {activeKeyModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-600" />
                Update {activeKeyModal.toUpperCase()} API Key
              </h3>
              <button
                onClick={() => setActiveKeyModal(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Kunci API disimpan secara aman di backend Cloud Run dan Google Cloud Secret Manager. Kunci tidak akan pernah diekspos ke frontend atau disimpan di storage browser.
            </p>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Kunci API Baru ({activeKeyModal === "gemini" ? "AIza..." : activeKeyModal === "openai" ? "sk-..." : "hf_..."}):
              </label>
              <input
                id="input-api-key-modal"
                type="password"
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                placeholder={`Masukkan API key ${activeKeyModal}...`}
                className="w-full text-xs font-mono p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3">
              <button
                onClick={() => setActiveKeyModal(null)}
                disabled={modalSubmitting}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition"
              >
                Batal
              </button>
              <button
                id="submit-api-key-modal"
                onClick={handleSaveApiKey}
                disabled={modalSubmitting || !inputKey.trim()}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition flex items-center gap-1.5 disabled:opacity-50"
              >
                {modalSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                {modalSubmitting ? "Menyimpan..." : "Simpan Kunci"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
