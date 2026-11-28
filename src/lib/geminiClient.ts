import { auth } from "../firebase";

export interface GeminiStatus {
  provider: "gemini";
  configured: boolean;
  status: "CONNECTED" | "RATE_LIMITED" | "NOT_CONFIGURED" | "AUTH_ERROR" | "MODEL_ERROR" | "UPSTREAM_ERROR" | "NETWORK_ERROR" | "SERVER_ERROR" | "ERROR";
  model?: string;
  code?: number;
  message?: string;
  lastCheck?: string;
  requestId?: string;
  primaryModel?: string;
  primaryStatus?: string;
  fallbackModel?: string;
  fallbackStatus?: string;
}

export class AiGatewayError extends Error {
  status: string;
  code?: number;
  requestId?: string;

  constructor(message: string, status = "SERVER_ERROR", code?: number, requestId?: string) {
    super(message);
    this.name = "AiGatewayError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

/**
 * Safely extract human-readable error message string from any input (prevents [object Object])
 */
export function extractErrorMessage(value: unknown, fallback = "Terjadi kesalahan pada layanan AI Gateway."): string {
  if (!value) return fallback;
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.message || fallback;
  if (typeof value === "object") {
    const obj = value as any;
    if (typeof obj.message === "string" && obj.message) return obj.message;
    if (typeof obj.error === "string" && obj.error) return extractErrorMessage(obj.error, fallback);
    if (typeof obj.details === "string" && obj.details) return obj.details;
    if (typeof obj.statusText === "string" && obj.statusText) return obj.statusText;
    try {
      return JSON.stringify(value);
    } catch {
      return fallback;
    }
  }
  return String(value);
}

/**
 * Get actionable user guidance based on actual Gateway Status
 */
export function getStatusGuidance(status?: string): string {
  switch (status) {
    case "NOT_CONFIGURED":
      return "API Key belum dikonfigurasi pada server BEST CRM.";
    case "AUTH_ERROR":
      return "Kredensial API Key tidak valid atau izin ditolak (401/403).";
    case "RATE_LIMITED":
    case "RATE_LIMIT":
      return "Layanan sedang mencapai batas kuota (rate limit 429). Silakan tunggu beberapa saat lagi.";
    case "MODEL_ERROR":
    case "MODEL_UNAVAILABLE":
      return "Model AI yang dipilih tidak tersedia atau sedang offline.";
    case "TIMEOUT":
      return "Koneksi ke AI Provider mengalami timeout (batas waktu tercapai).";
    case "UPSTREAM_ERROR":
      return "Layanan AI provider upstream sedang mengalami gangguan sementara. Silakan coba ulang beberapa detik lagi.";
    case "GATEWAY_ROUTING_ERROR":
      return "Endpoint /api backend tidak merespon sebagai JSON (mengembalikan halaman HTML). Pastikan aplikasi dibuka melalui server aktif (bukan hosting statis) atau muat ulang halaman (Refresh).";
    case "NETWORK_ERROR":
      return "BEST AI Gateway tidak dapat menjangkau server backend. Pastikan server aktif dan koneksi internet stabil.";
    case "SERVER_ERROR":
    case "ERROR":
      return "Terjadi kesalahan pada AI Gateway server.";
    default:
      return "Silakan periksa konfigurasi server atau coba beberapa saat lagi.";
  }
}

export function parseGeminiError(error: any, status?: string): string {
  const msg = extractErrorMessage(error);
  if (status && status !== "CONNECTED" && status !== "ERROR") {
    return `${msg}\n\n**Petunjuk:** ${getStatusGuidance(status)}`;
  }
  return msg;
}

/**
 * Test individual AI provider connection (Gemini, OpenAI, Hugging Face)
 */
export async function testAiProvider(provider: "gemini" | "openai" | "huggingface"): Promise<{
  success: boolean;
  provider: string;
  status: string;
  message?: string;
  model?: string;
  latencyMs?: number;
}> {
  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => "") : "";
    const res = await fetch(`/api/ai/test/${provider}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
    });
    const data = await res.json().catch(() => ({
      success: false,
      provider,
      status: "ERROR",
      message: `HTTP ${res.status}: ${res.statusText}`,
    }));
    return data;
  } catch (err: any) {
    return {
      success: false,
      provider,
      status: "NETWORK_ERROR",
      message: extractErrorMessage(err, "Gagal menghubungi server."),
    };
  }
}

/**
 * Get AI provider statuses
 */
export async function getAiProvidersStatus(): Promise<any> {
  try {
    const res = await fetch("/api/ai/providers/status", {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (res.headers.get("content-type")?.includes("application/json")) {
      return await res.json();
    }
    return {};
  } catch {
    return {};
  }
}

/**
 * Get AI Admin configuration info (masked keys & priority)
 */
export async function getAiConfig(_userRole?: string): Promise<{
  providers: Array<{
    provider: "gemini" | "openai" | "huggingface";
    name: string;
    configured: boolean;
    maskedKey: string;
    model: string;
    capabilities: string[];
    isPrimary: boolean;
    priorityRank: number;
  }>;
  routing: {
    primary: "gemini" | "openai" | "huggingface";
    fallback1: "gemini" | "openai" | "huggingface";
    fallback2: "gemini" | "openai" | "huggingface";
  };
} | null> {
  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => "") : "";
    const res = await fetch("/api/ai/config", {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
    });
    if (res.ok) {
      return await res.json();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Save AI configuration & routing priority
 */
export async function saveAiConfig(
  payload: {
    routing?: {
      primary: string;
      fallback1: string;
      fallback2: string;
    };
    apiKey?: string;
    provider?: string;
    userId?: string;
  },
  _userRole?: string
): Promise<{ success: boolean; message?: string; error?: string; routing?: any; providers?: any }> {
  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => "") : "";
    const res = await fetch("/api/ai/config", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err: any) {
    return {
      success: false,
      error: extractErrorMessage(err, "Gagal menghubungi server untuk menyimpan konfigurasi."),
    };
  }
}

/**
 * Fetch status of Hugging Face fallback provider (backward compatible)
 */
export async function getHuggingFaceStatus(): Promise<any> {
  try {
    const res = await fetch("/api/ai/providers/huggingface/status", {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (res.headers.get("content-type")?.includes("application/json")) {
      return await res.json();
    }
    return {
      id: "huggingface",
      configured: false,
      status: "NETWORK_ERROR",
      message: `Server HTTP ${res.status}`,
    };
  } catch (err: any) {
    return {
      id: "huggingface",
      configured: false,
      status: "NETWORK_ERROR",
      message: "Tidak dapat terhubung ke server BEST.",
    };
  }
}

/**
 * Fetch overall AI Health & Metrics
 */
export async function getAiHealth(): Promise<any> {
  try {
    const res = await fetch("/api/ai/health", {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (res.headers.get("content-type")?.includes("application/json")) {
      return await res.json();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Test Failover Diagnostic
 */
export async function triggerFailoverTest(): Promise<any> {
  try {
    const res = await fetch("/api/ai/test/failover", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
    });
    if (res.headers.get("content-type")?.includes("application/json")) {
      return await res.json();
    }
    return { ok: false, message: "Respon server non-JSON saat uji failover." };
  } catch (err: any) {
    return { ok: false, message: `Gagal menjalankan uji failover: ${extractErrorMessage(err)}` };
  }
}

/**
 * Fetch status of the server-side Gemini gateway
 */
export async function getGeminiStatus(): Promise<GeminiStatus> {
  try {
    const res = await fetch("/api/ai/gemini/status", {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await res.json();
      return data;
    }
    const text = await res.text();
    return {
      provider: "gemini",
      configured: false,
      status: "NETWORK_ERROR",
      message: `Server HTTP ${res.status}: ${text.slice(0, 100)}`,
      lastCheck: new Date().toISOString(),
    };
  } catch (err: any) {
    return {
      provider: "gemini",
      configured: false,
      status: "NETWORK_ERROR",
      message: "BEST AI Gateway tidak dapat dijangkau. Pastikan server backend aktif.",
      lastCheck: new Date().toISOString(),
    };
  }
}

/**
 * Call server-side Gemini Gateway endpoint
 */
export async function callGeminiApi(
  endpoint: "/api/gemini/general" | "/api/gemini/analyze" | "/api/gemini/whatsapp" | "/api/gemini/predict",
  bodyPayload: any,
  systemInstruction?: string,
  _modelName?: string
): Promise<any> {
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          ...bodyPayload,
          systemInstruction,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      let data: any = null;

      if (contentType.includes("application/json")) {
        data = await response.json().catch(() => null);
      } else {
        const rawText = await response.text().catch(() => "");
        const trimmed = rawText.trim().toLowerCase();
        const isHtml = trimmed.startsWith("<!doctype html") || trimmed.startsWith("<html");

        if (isHtml) {
          data = {
            success: false,
            status: "GATEWAY_ROUTING_ERROR",
            code: response.status,
            error: `Endpoint ${endpoint} mengembalikan halaman HTML (HTTP ${response.status}), bukan respon API JSON.`,
          };
        } else {
          data = {
            success: false,
            status: "NETWORK_ERROR",
            code: response.status,
            error: `Respon server non-JSON (HTTP ${response.status}): ${rawText.slice(0, 100)}`,
          };
        }
      }

      if (response.ok && data && data.success !== false) {
        return data;
      }

      // Retry once on transient HTTP 502/503/504 gateway hiccup
      if (attempt < maxAttempts && [502, 503, 504].includes(response.status)) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        continue;
      }

      const rawError = data?.error || data?.message || `Server HTTP ${response.status}: ${response.statusText}`;
      const cleanErrorStr = extractErrorMessage(rawError);
      const gatewayStatus =
        data?.status ||
        (response.status === 401 || response.status === 403
          ? "AUTH_ERROR"
          : response.status === 429
          ? "RATE_LIMITED"
          : "SERVER_ERROR");

      return {
        success: false,
        status: gatewayStatus,
        code: data?.code || response.status,
        error: cleanErrorStr,
        requestId: data?.requestId,
      };
    } catch (err: any) {
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        continue;
      }
      console.error(`Gemini Gateway API call to ${endpoint} failed:`, err);
      return {
        success: false,
        status: "NETWORK_ERROR",
        error: "BEST AI Gateway tidak dapat dijangkau. Silakan periksa koneksi internet atau muat ulang halaman.",
      };
    }
  }

  return {
    success: false,
    status: "SERVER_ERROR",
    error: "Gagal memproses permintaan ke BEST AI Gateway.",
  };
}
