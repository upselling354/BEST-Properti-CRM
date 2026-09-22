import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { AIProvider, maskApiKey } from "../AIProvider";
import { DEFAULT_GEMINI_MODEL } from "../config";
import { aiSecretService } from "../secretService";
import {
  AICapability,
  AIErrorCategory,
  AIProviderResult,
  AIStatus,
  AITask,
  ProviderHealth,
  TestConnectionResponse,
} from "../types";

// Token limit allocation tailored for Gemini Free Tier quotas (15 RPM / 1M TPM)
const DEFAULT_TOKEN_BUDGETS: Record<AICapability, number> = {
  CRM_ANALYSIS: 750,
  WHATSAPP_COPY: 350,
  LEAD_SCORING: 300,
  GENERAL_CHAT: 800,
};

// Lightweight LRU/TTL in-memory cache to save 100% of tokens on repeated requests
interface CachedResponse {
  text: string;
  model: string;
  timestamp: number;
}
const responseCache = new Map<string, CachedResponse>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes TTL

function getCacheKey(task: AITask): string {
  const contextSnippet = task.crmContext
    ? typeof task.crmContext === "string"
      ? task.crmContext.slice(0, 100)
      : (task.crmContext.id || task.crmContext.nama || JSON.stringify(task.crmContext).slice(0, 100))
    : "";
  return `${task.operation || "GENERAL"}_${task.prompt.trim()}_${contextSnippet}`;
}

// Compact context compressor to minimize prompt token footprint on the Free Tier
function compressCrmContext(context: any): string {
  if (!context) return "";
  if (typeof context === "string") {
    return context.length > 2500 ? context.substring(0, 2500) + "..." : context;
  }
  try {
    const shallow = { ...context };
    // Strip verbose or redundant arrays
    if (Array.isArray(shallow.followUpHistory) && shallow.followUpHistory.length > 2) {
      shallow.followUpHistory = shallow.followUpHistory.slice(-2);
    }
    if (Array.isArray(shallow.leads) && shallow.leads.length > 10) {
      shallow.leads = shallow.leads.slice(0, 10);
    }
    // Compact JSON without whitespace indentation
    const serialized = JSON.stringify(shallow);
    return serialized.length > 2500 ? serialized.substring(0, 2500) + "...}" : serialized;
  } catch {
    return String(context).substring(0, 1500);
  }
}

// Free Tier RPM Rate-Limiter Guard (Smooths requests to respect 15 RPM limit)
const recentRequestTimestamps: number[] = [];
async function throttleForFreeTier(): Promise<void> {
  const now = Date.now();
  while (recentRequestTimestamps.length > 0 && now - recentRequestTimestamps[0] > 60000) {
    recentRequestTimestamps.shift();
  }
  if (recentRequestTimestamps.length >= 13) {
    const oldest = recentRequestTimestamps[0];
    const delay = Math.min(2500, Math.max(500, 60000 - (now - oldest) + 200));
    console.log(`[Gemini Free Tier Guard] Approaching 15 RPM quota (${recentRequestTimestamps.length} calls in last 60s). Smoothing request by ${delay}ms...`);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  recentRequestTimestamps.push(Date.now());
}

export class GeminiProvider implements AIProvider {
  public readonly id = "gemini" as const;
  public readonly name = "Google Gemini";
  public readonly capabilities: AICapability[] = [
    "GENERAL_CHAT",
    "CRM_ANALYSIS",
    "WHATSAPP_COPY",
    "LEAD_SCORING",
  ];

  private client: GoogleGenAI | null = null;
  private cachedKey: string | null = null;

  public getModel(): string {
    return DEFAULT_GEMINI_MODEL;
  }

  public isConfigured(): boolean {
    const key = aiSecretService.getSecretSync("gemini");
    return Boolean(key && key.trim() !== "" && key !== "MY_GEMINI_API_KEY");
  }

  public getMaskedKey(): string {
    return maskApiKey(aiSecretService.getSecretSync("gemini"));
  }

  public supportsCapability(capability?: AICapability): boolean {
    if (!capability) return true;
    return this.capabilities.includes(capability);
  }

  private async getClient(): Promise<GoogleGenAI | null> {
    const currentKey = await aiSecretService.getSecret("gemini");
    if (!currentKey || currentKey.trim() === "" || currentKey === "MY_GEMINI_API_KEY") {
      return null;
    }

    if (!this.client || this.cachedKey !== currentKey) {
      this.cachedKey = currentKey;
      this.client = new GoogleGenAI({
        apiKey: currentKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    }
    return this.client;
  }

  public classifyError(err: any): { category: AIErrorCategory; isTransient: boolean; message: string } {
    if (!err) {
      return { category: "PROVIDER_ERROR", isTransient: false, message: "Unknown error" };
    }
    const msg = typeof err === "string" ? err : err.message || String(err);
    const code = err.status || err.code || err.statusCode || 500;

    if (
      msg.includes("401") ||
      msg.includes("403") ||
      msg.includes("UNAUTHENTICATED") ||
      msg.includes("PERMISSION_DENIED") ||
      msg.includes("invalid authentication") ||
      msg.includes("API key not valid")
    ) {
      return {
        category: "AUTH_ERROR",
        isTransient: false,
        message: "API Key Google Gemini tidak valid atau izin ditolak (401/403).",
      };
    }

    if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("Quota exceeded") || code === 429) {
      return {
        category: "RATE_LIMIT",
        isTransient: true,
        message: "Batas kuota atau rate limit Google Gemini terlampaui (429).",
      };
    }

    if (msg.includes("404") || msg.includes("NOT_FOUND") || msg.includes("not found") || code === 404) {
      return {
        category: "MODEL_UNAVAILABLE",
        isTransient: false,
        message: `Model Gemini '${this.getModel()}' tidak ditemukan atau tidak didukung.`,
      };
    }

    if (msg.includes("ETIMEDOUT") || msg.includes("timeout") || msg.includes("Deadline exceeded") || code === 504) {
      return {
        category: "TIMEOUT",
        isTransient: true,
        message: "Koneksi ke Google Gemini mengalami timeout.",
      };
    }

    if (msg.includes("ECONNRESET") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
      return {
        category: "NETWORK_ERROR",
        isTransient: true,
        message: "Gagal terhubung ke server Google Gemini API (Network Error).",
      };
    }

    if (msg.includes("500") || msg.includes("502") || msg.includes("503") || code >= 500) {
      return {
        category: "UPSTREAM_ERROR",
        isTransient: true,
        message: `Layanan upstream Google Gemini mengalami gangguan (HTTP ${code}).`,
      };
    }

    return {
      category: "PROVIDER_ERROR",
      isTransient: false,
      message: msg || "Kesalahan tidak terduga pada provider Google Gemini.",
    };
  }

  public async generate(task: AITask): Promise<AIProviderResult> {
    const startTime = Date.now();

    if (!this.isConfigured()) {
      throw {
        category: "NOT_CONFIGURED" as AIErrorCategory,
        message: "GEMINI_API_KEY belum dikonfigurasi pada server.",
        isTransient: false,
      };
    }

    // 1. Cache hit optimization: return cached response if request is identical within TTL (0 tokens)
    const cacheKey = getCacheKey(task);
    const cached = responseCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      console.log(`[Gemini Free Tier Cache] Cache HIT for task '${task.operation || "GENERAL"}'. 0 tokens consumed.`);
      return {
        text: cached.text,
        provider: this.id,
        model: cached.model,
        durationMs: 0,
      };
    }

    const client = await this.getClient();
    if (!client) {
      throw {
        category: "NOT_CONFIGURED" as AIErrorCategory,
        message: "Gagal menginisialisasi Google Gemini client.",
        isTransient: false,
      };
    }

    const rawModel = this.getModel();
    const model = rawModel.startsWith("models/") ? rawModel : `models/${rawModel}`;
    
    // 2. Token-saving Context Compression
    let promptContent = task.prompt;
    if (task.crmContext) {
      const compressed = compressCrmContext(task.crmContext);
      promptContent = `--- [DATA CONTEXT BEST CRM] ---\n${compressed}\n------------------------------\n\n${task.prompt}`;
    }

    // 3. Operation-specific token budget to keep output compact and within Free Tier quotas
    const tokenLimit =
      task.maxOutputTokens ||
      (task.operation && DEFAULT_TOKEN_BUDGETS[task.operation] ? DEFAULT_TOKEN_BUDGETS[task.operation] : 600);

    try {
      // 4. Rate-limiting smoothing for Free Tier 15 RPM
      await throttleForFreeTier();

      // 5. Generate content with low thinking level for minimum latency & minimal token consumption
      const response = await client.models.generateContent({
        model,
        contents: promptContent,
        config: {
          systemInstruction: task.systemInstruction,
          temperature: task.temperature ?? 0.7,
          maxOutputTokens: tokenLimit,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const text = response.text || "";
      const durationMs = Date.now() - startTime;

      // Save to memory cache for future duplicate calls
      if (text && text.trim().length > 0) {
        if (responseCache.size > 150) {
          const firstKey = responseCache.keys().next().value;
          if (firstKey) responseCache.delete(firstKey);
        }
        responseCache.set(cacheKey, {
          text,
          model: rawModel,
          timestamp: Date.now(),
        });
      }

      return {
        text,
        provider: this.id,
        model: rawModel,
        durationMs,
      };
    } catch (err: any) {
      const classified = this.classifyError(err);
      throw {
        ...classified,
        durationMs: Date.now() - startTime,
      };
    }
  }

  public async testConnection(): Promise<TestConnectionResponse> {
    const startTime = Date.now();
    if (!this.isConfigured()) {
      return {
        success: false,
        provider: this.id,
        status: "NOT_CONFIGURED",
        message: "GEMINI_API_KEY belum diisi.",
      };
    }

    try {
      const res = await this.generate({
        prompt: "Reply only with OK",
        systemInstruction: "You are a healthcheck bot. Reply strictly with the word 'OK'.",
        temperature: 0.1,
        maxOutputTokens: 10,
      });

      return {
        success: true,
        provider: this.id,
        status: "CONNECTED",
        message: "Koneksi Google Gemini berhasil dan aktif (Free Tier).",
        model: res.model,
        latencyMs: Date.now() - startTime,
      };
    } catch (err: any) {
      const category = err.category || this.classifyError(err).category;
      return {
        success: false,
        provider: this.id,
        status: category === "AUTH_ERROR" ? "AUTH_ERROR" : category === "RATE_LIMIT" ? "RATE_LIMIT" : category === "TIMEOUT" ? "TIMEOUT" : "ERROR",
        message: err.message || "Gagal menghubungi Google Gemini API.",
        model: this.getModel(),
        latencyMs: Date.now() - startTime,
      };
    }
  }

  public async healthCheck(circuitState: "CLOSED" | "OPEN" | "HALF_OPEN" = "CLOSED"): Promise<ProviderHealth> {
    const configured = this.isConfigured();
    const model = this.getModel();

    if (!configured) {
      return {
        id: this.id,
        name: this.name,
        configured: false,
        status: "NOT_CONFIGURED",
        model,
        circuitBreakerState: circuitState,
        capabilities: this.capabilities,
        lastCheck: new Date().toISOString(),
        error: "GEMINI_API_KEY belum dikonfigurasi.",
        errorCategory: "NOT_CONFIGURED",
      };
    }

    if (circuitState === "OPEN") {
      return {
        id: this.id,
        name: this.name,
        configured: true,
        status: "ERROR",
        model,
        circuitBreakerState: "OPEN",
        capabilities: this.capabilities,
        lastCheck: new Date().toISOString(),
        error: "Circuit breaker is OPEN (cooldown in progress).",
        errorCategory: "PROVIDER_ERROR",
      };
    }

    const testRes = await this.testConnection();
    return {
      id: this.id,
      name: this.name,
      configured: true,
      status: testRes.status as AIStatus,
      model,
      circuitBreakerState: circuitState,
      capabilities: this.capabilities,
      lastCheck: new Date().toISOString(),
      latencyMs: testRes.latencyMs,
      error: testRes.success ? undefined : testRes.message,
      errorCategory: testRes.success ? undefined : (testRes.status as AIErrorCategory),
    };
  }
}

export const geminiProvider = new GeminiProvider();
