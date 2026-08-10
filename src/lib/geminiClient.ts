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

export function parseGeminiError(error: any): string {
  if (!error) return "Gagal terhubung ke Google Gemini API.";
  let msg = typeof error === "string" ? error : error.message || String(error);

  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("RATE_LIMITED") || msg.includes("Quota exceeded")) {
    return "Gemini berhasil dikonfigurasi, tetapi layanan sedang mencapai batas quota/rate limit. Coba kembali beberapa saat lagi atau periksa quota/billing Gemini API.";
  }
  if (msg.includes("UNAUTHENTICATED") || msg.includes("401") || msg.includes("AUTH_ERROR") || msg.includes("invalid authentication")) {
    return "API Key Google Gemini pada server tidak valid atau tidak diizinkan (HTTP 401). Mohon periksa kembali GEMINI_API_KEY di Cloud Run Environment / Secret.";
  }

  return msg;
}

/**
 * Fetch status of the server-side Gemini gateway
 */
export async function getGeminiStatus(): Promise<GeminiStatus> {
  try {
    const res = await fetch("/api/ai/gemini/status", {
      method: "GET",
      headers: { "Accept": "application/json" },
    });
    if (res.ok) {
      const data = await res.json();
      return data;
    }
    const errData = await res.json().catch(() => null);
    return {
      provider: "gemini",
      configured: errData?.configured ?? true,
      status: errData?.status || "ERROR",
      message: errData?.message || `Server error (${res.status})`,
      lastCheck: new Date().toISOString(),
    };
  } catch (err: any) {
    return {
      provider: "gemini",
      configured: false,
      status: "ERROR",
      message: err?.message || "Tidak dapat menghubungi server BEST.",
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
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({
        ...bodyPayload,
        systemInstruction,
      }),
    });

    const data = await response.json().catch(() => null);

    if (response.ok && data) {
      return data;
    }

    if (data && data.error) {
      return {
        success: false,
        status: data.status || "ERROR",
        error: data.error,
      };
    }

    return {
      success: false,
      status: "ERROR",
      error: `Server HTTP ${response.status}: ${response.statusText}`,
    };
  } catch (err: any) {
    console.error(`Gemini Gateway API call to ${endpoint} failed:`, err);
    return {
      success: false,
      status: "ERROR",
      error: parseGeminiError(err),
    };
  }
}
