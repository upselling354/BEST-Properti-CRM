import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL } from "./ai/config";

export { DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL };

export interface GeminiStatusResponse {
  provider: "gemini";
  configured: boolean;
  status: "CONNECTED" | "RATE_LIMITED" | "NOT_CONFIGURED" | "AUTH_ERROR" | "MODEL_ERROR" | "UPSTREAM_ERROR" | "NETWORK_ERROR" | "SERVER_ERROR";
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

export interface StructuredAiLog {
  requestId: string;
  timestamp: string;
  provider: "gemini";
  feature: string;
  model: string;
  configured: boolean;
  status: "success" | "rate_limited" | "auth_error" | "model_error" | "upstream_error" | "network_error" | "server_error";
  latencyMs: number;
  attempt: number;
  errorCode?: number;
  errorName?: string;
  errorMessage?: string;
}

function logAiEvent(log: StructuredAiLog) {
  console.log(`[Gemini Gateway] ${JSON.stringify(log)}`);
}

// Request Queue Control
const MAX_CONCURRENT_GEMINI_REQUESTS = 3;
let activeRequestsCount = 0;
const requestQueue: Array<() => void> = [];

async function acquireQueueSlot(): Promise<void> {
  if (activeRequestsCount < MAX_CONCURRENT_GEMINI_REQUESTS) {
    activeRequestsCount++;
    return;
  }
  return new Promise<void>((resolve) => {
    requestQueue.push(() => {
      activeRequestsCount++;
      resolve();
    });
  });
}

function releaseQueueSlot(): void {
  activeRequestsCount--;
  if (requestQueue.length > 0) {
    const next = requestQueue.shift();
    if (next) next();
  }
}

// Single instance cache
let aiInstance: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key.trim() === "" || key === "MY_GEMINI_API_KEY") {
    return null;
  }
  return key.trim();
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKey() !== null;
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  // Re-initialize if API Key changed in process.env
  if (!aiInstance || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    aiInstance = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiInstance;
}

function isAuthError(error: any): boolean {
  if (!error) return false;
  const errorStr = typeof error === "string" ? error : error.message || JSON.stringify(error);
  if (
    errorStr.includes("401") ||
    errorStr.includes("403") ||
    errorStr.includes("UNAUTHENTICATED") ||
    errorStr.includes("PERMISSION_DENIED") ||
    errorStr.includes("invalid authentication") ||
    errorStr.includes("API key not valid")
  ) {
    return true;
  }
  return false;
}

// Check if an error is transient/retryable (includes upstream 500, 502, 503, 504, rate limits, timeouts)
function isRetryableError(error: any): boolean {
  if (!error) return false;
  const errorStr = typeof error === "string" ? error : error.message || JSON.stringify(error);
  
  if (
    errorStr.includes("429") ||
    errorStr.includes("RESOURCE_EXHAUSTED") ||
    errorStr.includes("Quota exceeded") ||
    errorStr.includes("500") ||
    errorStr.includes("502") ||
    errorStr.includes("503") ||
    errorStr.includes("504") ||
    errorStr.includes("INTERNAL") ||
    errorStr.includes("UNAVAILABLE") ||
    errorStr.includes("ETIMEDOUT") ||
    errorStr.includes("ECONNRESET")
  ) {
    return true;
  }

  if (
    error.status === 429 || error.status === 500 || error.status === 502 || error.status === 503 || error.status === 504 ||
    error.code === 429 || error.code === 500 || error.code === 502 || error.code === 503 || error.code === 504
  ) {
    return true;
  }

  return false;
}

export function classifyGeminiError(err: any): {
  status: "CONNECTED" | "RATE_LIMITED" | "NOT_CONFIGURED" | "AUTH_ERROR" | "MODEL_ERROR" | "UPSTREAM_ERROR" | "NETWORK_ERROR" | "SERVER_ERROR";
  code: number;
  message: string;
} {
  if (!err) {
    return { status: "CONNECTED", code: 200, message: "OK" };
  }
  const msg = typeof err === "string" ? err : err.message || String(err);
  const statusNum = err.status || err.code || err.statusCode || 500;

  if (isAuthError(err)) {
    return { status: "AUTH_ERROR", code: 401, message: "API Key Google Gemini tidak valid atau tidak memiliki izin." };
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("Quota exceeded") || statusNum === 429) {
    return { status: "RATE_LIMITED", code: 429, message: "Batas kuota/rate limit Gemini tercapai." };
  }
  if (msg.includes("404") || msg.includes("NOT_FOUND") || msg.includes("not found") || statusNum === 404) {
    return { status: "MODEL_ERROR", code: 404, message: "Model AI tidak ditemukan atau tidak didukung pada proyek ini." };
  }
  if (msg.includes("500") || msg.includes("502") || msg.includes("503") || msg.includes("504") || msg.includes("INTERNAL") || statusNum >= 500) {
    return { status: "UPSTREAM_ERROR", code: statusNum >= 500 ? statusNum : 500, message: `Google Gemini API upstream mengalami gangguan (HTTP ${statusNum}).` };
  }
  if (msg.includes("ETIMEDOUT") || msg.includes("ECONNRESET") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
    return { status: "NETWORK_ERROR", code: 504, message: "Gagal terhubung ke jaringan Google Gemini API." };
  }

  return { status: "SERVER_ERROR", code: 500, message: msg || "Terjadi kesalahan internal pada gateway." };
}

/**
 * Execute a Gemini request with Queueing, Exponential Backoff, and Structured Logging
 */
export async function executeGeminiRequest<T>(
  featureName: string,
  requestFn: (ai: GoogleGenAI, model: string) => Promise<T>,
  overrideModel?: string
): Promise<{
  success: boolean;
  data?: T;
  status: "CONNECTED" | "RATE_LIMITED" | "NOT_CONFIGURED" | "AUTH_ERROR" | "MODEL_ERROR" | "UPSTREAM_ERROR" | "NETWORK_ERROR" | "SERVER_ERROR";
  code?: number;
  error?: string;
  requestId?: string;
}> {
  const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const modelToUse = overrideModel || DEFAULT_GEMINI_MODEL;
  const normalizedModel = modelToUse.startsWith("models/") ? modelToUse : `models/${modelToUse}`;
  const configured = isGeminiConfigured();

  const ai = getGeminiClient();
  if (!ai || !configured) {
    logAiEvent({
      requestId,
      timestamp: new Date().toISOString(),
      provider: "gemini",
      feature: featureName,
      model: modelToUse,
      configured: false,
      status: "server_error",
      latencyMs: 0,
      attempt: 0,
      errorMessage: "GEMINI_API_KEY is not configured",
    });
    return {
      success: false,
      status: "NOT_CONFIGURED",
      code: 400,
      error: "GEMINI_API_KEY belum dikonfigurasi pada server environment.",
      requestId,
    };
  }

  await acquireQueueSlot();
  const startTime = Date.now();
  let attempt = 0;
  const maxRetries = 3;

  try {
    while (attempt <= maxRetries) {
      attempt++;
      try {
        console.log(`[Gemini Gateway] SDK call started. requestId=${requestId}, feature=${featureName}, model=${normalizedModel}, attempt=${attempt}`);
        const result = await requestFn(ai, normalizedModel);
        const latencyMs = Date.now() - startTime;
        console.log(`[Gemini Gateway] SDK call completed successfully. requestId=${requestId}, latency=${latencyMs}ms`);

        logAiEvent({
          requestId,
          timestamp: new Date().toISOString(),
          provider: "gemini",
          feature: featureName,
          model: modelToUse,
          configured: true,
          status: "success",
          latencyMs,
          attempt,
        });

        return { success: true, data: result, status: "CONNECTED", code: 200, requestId };
      } catch (err: any) {
        const latencyMs = Date.now() - startTime;
        const classified = classifyGeminiError(err);

        console.error(`[Gemini Test/Gateway] SDK call failed. requestId=${requestId}, attempt=${attempt}/${maxRetries}`, {
          model: modelToUse,
          configured,
          status: classified.status,
          code: classified.code,
          name: err?.name || "Error",
          message: err?.message || String(err),
        });

        if (classified.status === "AUTH_ERROR") {
          logAiEvent({
            requestId,
            timestamp: new Date().toISOString(),
            provider: "gemini",
            feature: featureName,
            model: modelToUse,
            configured: true,
            status: "auth_error",
            latencyMs,
            attempt,
            errorCode: 401,
            errorName: err?.name,
            errorMessage: err?.message || String(err),
          });
          return {
            success: false,
            status: "AUTH_ERROR",
            code: 401,
            error: "API Key Google Gemini tidak valid atau tidak diizinkan.",
            requestId,
          };
        }

        if (isRetryableError(err) && attempt < maxRetries) {
          // Exponential backoff with jitter: 1s, 2s, 4s + random jitter
          const baseDelay = Math.pow(2, attempt - 1) * 1000;
          const jitter = Math.floor(Math.random() * 300);
          const delay = baseDelay + jitter;

          console.warn(`[Gemini Gateway] Retryable transient error on attempt ${attempt}. Retrying in ${delay}ms... (requestId=${requestId})`);
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }

        logAiEvent({
          requestId,
          timestamp: new Date().toISOString(),
          provider: "gemini",
          feature: featureName,
          model: modelToUse,
          configured: true,
          status: classified.status === "RATE_LIMITED" ? "rate_limited" : classified.status === "MODEL_ERROR" ? "model_error" : classified.status === "UPSTREAM_ERROR" ? "upstream_error" : classified.status === "NETWORK_ERROR" ? "network_error" : "server_error",
          latencyMs,
          attempt,
          errorCode: classified.code,
          errorName: err?.name,
          errorMessage: err?.message || String(err),
        });

        return {
          success: false,
          status: classified.status,
          code: classified.code,
          error: err?.message || classified.message,
          requestId,
        };
      }
    }

    return {
      success: false,
      status: "RATE_LIMITED",
      code: 429,
      error: "Sistem mencapai batas maksimum percobaan koneksi ke Gemini API.",
      requestId,
    };
  } finally {
    releaseQueueSlot();
  }
}

/**
 * Lightweight connection test for Gemini with Primary & Fallback diagnostic
 */
export async function testGeminiConnection(): Promise<GeminiStatusResponse> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return {
      provider: "gemini",
      configured: false,
      status: "NOT_CONFIGURED",
      message: "GEMINI_API_KEY tidak ditemukan pada Cloud Run Environment / Secret.",
      lastCheck: new Date().toISOString(),
    };
  }

  // 1. Test Primary Model
  const primaryResult = await executeGeminiRequest("connection-test", async (ai, model) => {
    const response = await ai.models.generateContent({
      model,
      contents: "OK",
      config: {
        maxOutputTokens: 10,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return response.text;
  }, DEFAULT_GEMINI_MODEL);

  if (primaryResult.success) {
    return {
      provider: "gemini",
      configured: true,
      status: "CONNECTED",
      model: DEFAULT_GEMINI_MODEL,
      code: 200,
      message: "Koneksi Gemini API aktif dan merespons dengan normal.",
      requestId: primaryResult.requestId,
      primaryModel: DEFAULT_GEMINI_MODEL,
      primaryStatus: "CONNECTED",
      lastCheck: new Date().toISOString(),
    };
  }

  // 2. If Primary Model fails, run Fallback Model diagnostic for debugging
  console.warn(`[Gemini Gateway Diagnostic] Primary model '${DEFAULT_GEMINI_MODEL}' returned '${primaryResult.status}'. Testing fallback model '${FALLBACK_GEMINI_MODEL}'...`);

  const fallbackResult = await executeGeminiRequest("diagnostic-fallback-test", async (ai, model) => {
    const response = await ai.models.generateContent({
      model,
      contents: "OK",
      config: {
        maxOutputTokens: 10,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return response.text;
  }, FALLBACK_GEMINI_MODEL);

  return {
    provider: "gemini",
    configured: true,
    status: primaryResult.status,
    model: DEFAULT_GEMINI_MODEL,
    code: primaryResult.code || 500,
    message: primaryResult.error || "Gagal melakukan pengujian koneksi ke Gemini API.",
    requestId: primaryResult.requestId,
    primaryModel: DEFAULT_GEMINI_MODEL,
    primaryStatus: primaryResult.status,
    fallbackModel: FALLBACK_GEMINI_MODEL,
    fallbackStatus: fallbackResult.status,
    lastCheck: new Date().toISOString(),
  };
}

