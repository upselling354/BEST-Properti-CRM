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

export interface AiSessionInfo {
  userId: string;
  displayName: string;
  email: string;
  aiRole: "owner" | "admin" | "sales" | "viewer";
  authMethod: "firebase" | "passcode";
  expiresAt: string;
}

export interface AiQuotaSummary {
  enabled: boolean;
  emergencyKillSwitch: boolean;
  rpmLimit: number;
  rpmUsed: number;
  dailyLimit: number;
  dailyUsed: number;
  dailyRemaining: number;
  monthlyLimit: number;
  monthlyUsed: number;
  monthlyRemaining: number;
  nextDailyResetIso: string;
  nextMonthlyResetIso: string;
}

export interface AiSessionStatusResponse {
  configured: boolean;
  missing?: string[];
  authenticated: boolean;
  bootstrapClaimed: boolean;
  code?: string;
  session?: AiSessionInfo;
  quotaSummary?: AiQuotaSummary | null;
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
 * Read readable CSRF double-submit cookie set by /api/auth/session
 */
export function getAiCsrfToken(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)best_crm_ai_csrf=([^;]+)/);
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function buildAiHeaders(includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (includeJson) {
    headers["Content-Type"] = "application/json";
  }
  const csrf = getAiCsrfToken();
  if (csrf) {
    headers["X-CSRF-Token"] = csrf;
  }
  return headers;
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
      return "Sesi AI belum aktif atau Anda tidak memiliki izin. Aktifkan sesi AI di bagian atas panel atau hubungi Admin/Owner.";
    case "RATE_LIMITED":
    case "RATE_LIMIT":
      return "Batas kuota atau rate limit AI tercapai. Silakan tunggu atau hubungi Admin/Owner untuk penyesuaian kuota.";
    case "MODEL_ERROR":
    case "MODEL_UNAVAILABLE":
      return "Model AI yang dipilih tidak tersedia atau sedang offline.";
    case "TIMEOUT":
      return "Koneksi ke AI Provider mengalami timeout (batas waktu tercapai).";
    case "UPSTREAM_ERROR":
      return "Layanan AI provider upstream sedang mengalami gangguan sementara. Silakan coba ulang beberapa detik lagi.";
    case "GATEWAY_ROUTING_ERROR":
      return "Endpoint /api backend tidak merespon sebagai JSON (mengembalikan halaman HTML). Pastikan aplikasi dibuka melalui server aktif atau muat ulang halaman.";
    case "NETWORK_ERROR":
      return "BEST AI Gateway tidak dapat menjangkau server backend. Pastikan server aktif dan koneksi internet stabil.";
    case "SERVER_ERROR":
    case "ERROR":
      return "Terjadi kesalahan pada AI Gateway server atau AI Governance belum dikonfigurasi lengkap.";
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

// ======================== AI SESSION AUTH LIFECYCLE ========================

let inflightFirebaseSessionPromise: Promise<{ success: boolean; error?: string; code?: string }> | null = null;

export async function getAiSessionStatus(): Promise<AiSessionStatusResponse> {
  try {
    const res = await fetch("/api/auth/session", {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    if (res.headers.get("content-type")?.includes("application/json")) {
      return await res.json();
    }
  } catch {}
  return {
    configured: false,
    authenticated: false,
    bootstrapClaimed: false,
  };
}

/**
 * Single-flight deduplicated Firebase ID Token -> HttpOnly AI Session exchange.
 */
export async function establishAiSessionWithFirebase(): Promise<{
  success: boolean;
  session?: AiSessionInfo;
  code?: string;
  error?: string;
}> {
  if (inflightFirebaseSessionPromise) {
    return inflightFirebaseSessionPromise;
  }

  inflightFirebaseSessionPromise = (async () => {
    try {
      const fbUser = auth.currentUser;
      if (!fbUser) {
        return { success: false, code: "NO_FIREBASE_USER", error: "Tidak ada sesi Firebase Auth aktif." };
      }
      const idToken = await fbUser.getIdToken();
      const res = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "include",
        headers: buildAiHeaders(true),
        body: JSON.stringify({ method: "firebase", idToken }),
      });
      const data = await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
      return data;
    } catch (err: any) {
      return { success: false, error: extractErrorMessage(err, "Gagal membuat sesi AI.") };
    } finally {
      inflightFirebaseSessionPromise = null;
    }
  })();

  return inflightFirebaseSessionPromise;
}

export async function establishAiSessionWithPasscode(
  identifier: string,
  passcode: string
): Promise<{ success: boolean; session?: AiSessionInfo; code?: string; error?: string }> {
  try {
    const res = await fetch("/api/auth/session", {
      method: "POST",
      credentials: "include",
      headers: buildAiHeaders(true),
      body: JSON.stringify({ method: "passcode", identifier, passcode }),
    });
    return await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
  } catch (err: any) {
    return { success: false, error: extractErrorMessage(err, "Gagal menghubungi server autentikasi AI.") };
  }
}

export async function logoutAiSession(): Promise<void> {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
      headers: buildAiHeaders(false),
    });
  } catch {}
}

export async function bootstrapAiOwner(payload: {
  bootstrapToken: string;
  userId?: string;
  displayName?: string;
  email: string;
  initialPasscode?: string;
  useFirebaseToken?: boolean;
}): Promise<{ success: boolean; message?: string; error?: string; owner?: any }> {
  try {
    const idToken =
      payload.useFirebaseToken && auth.currentUser
        ? await auth.currentUser.getIdToken().catch(() => "")
        : "";
    const res = await fetch("/api/ai/admin/bootstrap-owner", {
      method: "POST",
      credentials: "include",
      headers: buildAiHeaders(true),
      body: JSON.stringify({
        bootstrapToken: payload.bootstrapToken,
        userId: payload.userId,
        displayName: payload.displayName,
        email: payload.email,
        initialPasscode: payload.initialPasscode || undefined,
        ...(idToken ? { idToken } : {}),
      }),
    });
    return await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
  } catch (err: any) {
    return { success: false, error: extractErrorMessage(err, "Gagal melakukan bootstrap Owner.") };
  }
}

// ======================== AI GOVERNANCE ADMIN API CLIENT ========================

export async function getAiAdminOverview(): Promise<any> {
  const res = await fetch("/api/ai/admin/overview", {
    method: "GET",
    credentials: "include",
    headers: buildAiHeaders(false),
  });
  return await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
}

export async function updateAiGlobalConfig(payload: Record<string, any>): Promise<any> {
  const res = await fetch("/api/ai/admin/global-config", {
    method: "PUT",
    credentials: "include",
    headers: buildAiHeaders(true),
    body: JSON.stringify(payload),
  });
  return await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
}

export async function upsertAiIdentity(payload: {
  userId: string;
  displayName: string;
  email: string;
  aiRole: "owner" | "admin" | "sales" | "viewer";
  status: "active" | "suspended" | "revoked";
  newPasscode?: string;
  phoneForWeakCheck?: string;
}): Promise<any> {
  const res = await fetch("/api/ai/admin/identities", {
    method: "POST",
    credentials: "include",
    headers: buildAiHeaders(true),
    body: JSON.stringify(payload),
  });
  return await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
}

export async function revokeAiIdentity(userId: string): Promise<any> {
  const res = await fetch(`/api/ai/admin/identities/${encodeURIComponent(userId)}/revoke`, {
    method: "POST",
    credentials: "include",
    headers: buildAiHeaders(true),
    body: JSON.stringify({}),
  });
  return await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
}

export async function updateAiUserQuota(
  userId: string,
  payload: {
    enabled?: boolean;
    rpmLimit?: number;
    dailyLimit?: number;
    monthlyLimit?: number;
    maxInputTokens?: number;
    maxOutputTokens?: number;
    maxConcurrent?: number;
  }
): Promise<any> {
  const res = await fetch(`/api/ai/admin/quotas/${encodeURIComponent(userId)}`, {
    method: "PUT",
    credentials: "include",
    headers: buildAiHeaders(true),
    body: JSON.stringify(payload),
  });
  return await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }));
}

export async function getAiUsageLogs(limit = 100): Promise<any> {
  const res = await fetch(`/api/ai/admin/usage-logs?limit=${limit}`, {
    method: "GET",
    credentials: "include",
    headers: buildAiHeaders(false),
  });
  return await res.json().catch(() => ({ success: false, logs: [] }));
}

export async function getAiAuditLogs(limit = 100): Promise<any> {
  const res = await fetch(`/api/ai/admin/audit-logs?limit=${limit}`, {
    method: "GET",
    credentials: "include",
    headers: buildAiHeaders(false),
  });
  return await res.json().catch(() => ({ success: false, logs: [] }));
}

export async function verifyAiAuditChain(): Promise<any> {
  const res = await fetch("/api/ai/admin/audit-logs/verify", {
    method: "GET",
    credentials: "include",
    headers: buildAiHeaders(false),
  });
  return await res.json().catch(() => ({ success: false, valid: false }));
}

export async function downloadAiLogsExport(type: "usage" | "audit", format: "csv" | "ndjson"): Promise<{ ok: boolean; error?: string }> {
  try {
    const endpoint = type === "audit" ? `/api/ai/admin/audit-logs/export?format=${format}` : `/api/ai/admin/usage-logs/export?format=${format}`;
    const res = await fetch(endpoint, {
      method: "GET",
      credentials: "include",
      headers: buildAiHeaders(false),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      return { ok: false, error: extractErrorMessage(errData.error, `HTTP ${res.status}`) };
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `best-crm-ai-${type}-${new Date().toISOString().slice(0, 10)}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: extractErrorMessage(err, "Gagal mengunduh ekspor log.") };
  }
}

// ======================== AI PROVIDER DIAGNOSTICS & GATEWAY CALLS ========================

export async function testAiProvider(provider: "gemini" | "openai" | "huggingface"): Promise<{
  success: boolean;
  provider: string;
  status: string;
  message?: string;
  model?: string;
  latencyMs?: number;
}> {
  try {
    const res = await fetch(`/api/ai/test/${provider}`, {
      method: "POST",
      credentials: "include",
      headers: buildAiHeaders(true),
      body: JSON.stringify({}),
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

export async function getAiProvidersStatus(): Promise<any> {
  try {
    const res = await fetch("/api/ai/providers/status", {
      method: "GET",
      credentials: "include",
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
    const res = await fetch("/api/ai/config", {
      method: "GET",
      credentials: "include",
      headers: buildAiHeaders(false),
    });
    if (res.ok) {
      return await res.json();
    }
    return null;
  } catch {
    return null;
  }
}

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
    const res = await fetch("/api/ai/config", {
      method: "POST",
      credentials: "include",
      headers: buildAiHeaders(true),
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

export async function getHuggingFaceStatus(): Promise<any> {
  try {
    const res = await fetch("/api/ai/providers/huggingface/status", {
      method: "GET",
      credentials: "include",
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
  } catch {
    return {
      id: "huggingface",
      configured: false,
      status: "NETWORK_ERROR",
      message: "Tidak dapat terhubung ke server BEST.",
    };
  }
}

export async function getAiHealth(): Promise<any> {
  try {
    const res = await fetch("/api/ai/health", {
      method: "GET",
      credentials: "include",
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

export async function triggerFailoverTest(): Promise<any> {
  try {
    const res = await fetch("/api/ai/test/failover", {
      method: "POST",
      credentials: "include",
      headers: buildAiHeaders(true),
      body: JSON.stringify({}),
    });
    if (res.headers.get("content-type")?.includes("application/json")) {
      return await res.json();
    }
    return { ok: false, message: "Respon server non-JSON saat uji failover." };
  } catch (err: any) {
    return { ok: false, message: `Gagal menjalankan uji failover: ${extractErrorMessage(err)}` };
  }
}

export async function getGeminiStatus(): Promise<GeminiStatus> {
  try {
    const res = await fetch("/api/ai/gemini/status", {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      return await res.json();
    }
    const text = await res.text();
    return {
      provider: "gemini",
      configured: false,
      status: "NETWORK_ERROR",
      message: `Server HTTP ${res.status}: ${text.slice(0, 100)}`,
      lastCheck: new Date().toISOString(),
    };
  } catch {
    return {
      provider: "gemini",
      configured: false,
      status: "NETWORK_ERROR",
      message: "BEST AI Gateway tidak dapat dijangkau. Pastikan server backend aktif.",
      lastCheck: new Date().toISOString(),
    };
  }
}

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
        credentials: "include",
        headers: buildAiHeaders(true),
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

      // Never retry on 401/403/429 or explicit kill-switch; only retry transient 502/504 hiccups
      if (attempt < maxAttempts && [502, 504].includes(response.status)) {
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

