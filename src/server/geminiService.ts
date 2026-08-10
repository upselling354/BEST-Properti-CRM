import { GoogleGenAI } from "@google/genai";

export const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";

export interface GeminiStatusResponse {
  provider: "gemini";
  configured: boolean;
  status: "CONNECTED" | "RATE_LIMITED" | "NOT_CONFIGURED" | "AUTH_ERROR" | "ERROR";
  model?: string;
  code?: number;
  message?: string;
  lastCheck?: string;
}

export interface StructuredAiLog {
  provider: "gemini";
  feature: string;
  model: string;
  status: "success" | "rate_limited" | "auth_error" | "error";
  latencyMs: number;
  attempt: number;
  errorCode?: number;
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

  if (!aiInstance) {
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

// Helper to check if an error is a rate limit or transient error
function isRetryableError(error: any): boolean {
  if (!error) return false;
  const errorStr = typeof error === "string" ? error : error.message || JSON.stringify(error);
  
  if (
    errorStr.includes("429") ||
    errorStr.includes("RESOURCE_EXHAUSTED") ||
    errorStr.includes("Quota exceeded") ||
    errorStr.includes("503") ||
    errorStr.includes("UNAVAILABLE") ||
    errorStr.includes("ETIMEDOUT") ||
    errorStr.includes("ECONNRESET")
  ) {
    return true;
  }

  // Check numeric status code
  if (error.status === 429 || error.status === 503 || error.code === 429 || error.code === 503) {
    return true;
  }

  return false;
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

/**
 * Execute a Gemini request with Queueing, Exponential Backoff, and Structured Logging
 */
export async function executeGeminiRequest<T>(
  featureName: string,
  requestFn: (ai: GoogleGenAI, model: string) => Promise<T>
): Promise<{ success: boolean; data?: T; status: "CONNECTED" | "RATE_LIMITED" | "AUTH_ERROR" | "NOT_CONFIGURED" | "ERROR"; error?: string }> {
  const ai = getGeminiClient();
  if (!ai) {
    logAiEvent({
      provider: "gemini",
      feature: featureName,
      model: DEFAULT_GEMINI_MODEL,
      status: "error",
      latencyMs: 0,
      attempt: 0,
      errorMessage: "GEMINI_API_KEY is not configured",
    });
    return {
      success: false,
      status: "NOT_CONFIGURED",
      error: "GEMINI_API_KEY belum dikonfigurasi di server environment.",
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
        const result = await requestFn(ai, DEFAULT_GEMINI_MODEL);
        const latencyMs = Date.now() - startTime;
        logAiEvent({
          provider: "gemini",
          feature: featureName,
          model: DEFAULT_GEMINI_MODEL,
          status: "success",
          latencyMs,
          attempt,
        });
        return { success: true, data: result, status: "CONNECTED" };
      } catch (err: any) {
        const latencyMs = Date.now() - startTime;

        if (isAuthError(err)) {
          logAiEvent({
            provider: "gemini",
            feature: featureName,
            model: DEFAULT_GEMINI_MODEL,
            status: "auth_error",
            latencyMs,
            attempt,
            errorCode: 401,
            errorMessage: err?.message || String(err),
          });
          return {
            success: false,
            status: "AUTH_ERROR",
            error: "API Key Google Gemini tidak valid atau tidak diizinkan.",
          };
        }

        if (isRetryableError(err)) {
          if (attempt <= maxRetries) {
            // Exponential backoff with jitter: 1s, 2s, 4s + random jitter
            const baseDelay = Math.pow(2, attempt - 1) * 1000;
            const jitter = Math.floor(Math.random() * 300);
            const delay = baseDelay + jitter;

            console.warn(`[Gemini Gateway] Rate limit/transient error on attempt ${attempt}. Retrying in ${delay}ms...`);
            await new Promise((resolve) => setTimeout(resolve, delay));
            continue;
          }

          logAiEvent({
            provider: "gemini",
            feature: featureName,
            model: DEFAULT_GEMINI_MODEL,
            status: "rate_limited",
            latencyMs,
            attempt,
            errorCode: 429,
            errorMessage: "Quota / Rate limit exceeded after retries",
          });
          return {
            success: false,
            status: "RATE_LIMITED",
            error: "Gemini berhasil dikonfigurasi, tetapi layanan sedang mencapai batas quota/rate limit.",
          };
        }

        // Non-retryable error
        logAiEvent({
          provider: "gemini",
          feature: featureName,
          model: DEFAULT_GEMINI_MODEL,
          status: "error",
          latencyMs,
          attempt,
          errorMessage: err?.message || String(err),
        });
        return {
          success: false,
          status: "ERROR",
          error: err?.message || "Gagal memproses permintaan AI.",
        };
      }
    }

    return {
      success: false,
      status: "RATE_LIMITED",
      error: "Gemini berhasil dikonfigurasi, tetapi layanan sedang mencapai batas quota/rate limit.",
    };
  } finally {
    releaseQueueSlot();
  }
}

/**
 * Lightweight connection test for Gemini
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

  const result = await executeGeminiRequest("connection-test", async (ai, model) => {
    const response = await ai.models.generateContent({
      model,
      contents: "Reply only with OK",
    });
    return response.text;
  });

  if (result.success) {
    return {
      provider: "gemini",
      configured: true,
      status: "CONNECTED",
      model: DEFAULT_GEMINI_MODEL,
      message: "Koneksi Gemini API aktif dan merespons dengan normal.",
      lastCheck: new Date().toISOString(),
    };
  }

  if (result.status === "RATE_LIMITED") {
    return {
      provider: "gemini",
      configured: true,
      status: "RATE_LIMITED",
      model: DEFAULT_GEMINI_MODEL,
      code: 429,
      message: "Gemini berhasil dikonfigurasi, tetapi layanan sedang mencapai batas quota/rate limit.",
      lastCheck: new Date().toISOString(),
    };
  }

  if (result.status === "AUTH_ERROR") {
    return {
      provider: "gemini",
      configured: true,
      status: "AUTH_ERROR",
      model: DEFAULT_GEMINI_MODEL,
      code: 401,
      message: "API Key Google Gemini tidak valid (AUTH_ERROR). Pastikan API Key di Cloud Run Environment valid.",
      lastCheck: new Date().toISOString(),
    };
  }

  return {
    provider: "gemini",
    configured: true,
    status: "ERROR",
    model: DEFAULT_GEMINI_MODEL,
    message: result.error || "Gagal melakukan pengujian koneksi ke Gemini API.",
    lastCheck: new Date().toISOString(),
  };
}
