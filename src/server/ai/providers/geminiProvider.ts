import crypto from "crypto";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { AIProvider, maskApiKey } from "../AIProvider";
import { DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL } from "../config";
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

// Token limit allocation tailored for crisp, complete CRM responses
const DEFAULT_TOKEN_BUDGETS: Record<AICapability, number> = {
  CRM_ANALYSIS: 1200,
  WHATSAPP_COPY: 550,
  LEAD_SCORING: 650,
  GENERAL_CHAT: 1400,
};

// Lightweight LRU/TTL in-memory cache to save tokens on repeated requests
interface CachedResponse {
  text: string;
  model: string;
  timestamp: number;
}
const responseCache = new Map<string, CachedResponse>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes TTL

function getCacheKey(task: AITask, activePrimaryModel: string): string {
  const contextSerialized = task.crmContext
    ? typeof task.crmContext === "string"
      ? task.crmContext
      : JSON.stringify(task.crmContext)
    : "";
  const raw = JSON.stringify({
    op: task.operation || "GENERAL",
    model: task.preferredGeminiModel || activePrimaryModel,
    fallback: task.fallbackGeminiModel || FALLBACK_GEMINI_MODEL,
    sys: task.systemInstruction || "",
    maxOut: task.maxOutputTokens || 0,
    prompt: task.prompt.trim(),
    ctx: contextSerialized,
  });
  return crypto.createHash("sha256").update(raw).digest("hex");
}

// Compact context compressor to keep prompt payload lean and fast
function compressCrmContext(context: any): string {
  if (!context) return "";
  if (typeof context === "string") {
    return context.length > 3500 ? context.substring(0, 3500) + "..." : context;
  }
  try {
    const shallow = { ...context };
    if (Array.isArray(shallow.followUpHistory) && shallow.followUpHistory.length > 3) {
      shallow.followUpHistory = shallow.followUpHistory.slice(-3);
    }
    if (Array.isArray(shallow.leads) && shallow.leads.length > 12) {
      shallow.leads = shallow.leads.slice(0, 12);
    }
    const serialized = JSON.stringify(shallow);
    return serialized.length > 3500 ? serialized.substring(0, 3500) + "...}" : serialized;
  } catch {
    return String(context).substring(0, 1800);
  }
}

// Free Tier RPM Rate-Limiter Guard (Smooths bursts without blocking normal traffic)
const recentRequestTimestamps: number[] = [];
async function throttleForFreeTier(): Promise<void> {
  const now = Date.now();
  while (recentRequestTimestamps.length > 0 && now - recentRequestTimestamps[0] > 60000) {
    recentRequestTimestamps.shift();
  }
  if (recentRequestTimestamps.length >= 13) {
    const oldest = recentRequestTimestamps[0];
    const delay = Math.min(2500, Math.max(500, 60000 - (now - oldest) + 200));
    console.log(`[Gemini Guard] Approaching RPM threshold (${recentRequestTimestamps.length} calls/60s). Smoothing by ${delay}ms...`);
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
  private modelCooldownUntil = new Map<string, number>();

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

  public classifyError(err: any): { category: AIErrorCategory; isTransient: boolean; message: string; isHardInvalidKey?: boolean } {
    if (!err) {
      return { category: "PROVIDER_ERROR", isTransient: false, message: "Unknown error" };
    }
    const msg = typeof err === "string" ? err : err.message || String(err);
    const code = Number(err.status || err.code || err.statusCode || 0);

    const isExplicitInvalidKey =
      msg.includes("API_KEY_INVALID") ||
      msg.includes("API key not valid") ||
      msg.includes("invalid authentication") ||
      msg.includes("UNAUTHENTICATED") ||
      code === 401 ||
      /\bHTTP\s*401\b/i.test(msg);

    const isExplicitPermissionDenied =
      code === 403 ||
      msg.includes("PERMISSION_DENIED") ||
      /\bHTTP\s*403\b/i.test(msg);

    if (isExplicitInvalidKey || isExplicitPermissionDenied) {
      const reasonSnippet = msg
        .replace(/AIza[0-9A-Za-z_-]+/g, "[REDACTED]")
        .replace(/AQ\.[0-9A-Za-z._-]+/g, "[REDACTED]")
        .slice(0, 140);
      return {
        category: "AUTH_ERROR",
        isTransient: false,
        isHardInvalidKey: isExplicitInvalidKey && !isExplicitPermissionDenied,
        message: isExplicitPermissionDenied
          ? `Akses ke model Gemini ditolak (403): ${reasonSnippet}`
          : "API Key Google Gemini tidak valid atau belum aktif (401).",
      };
    }

    if (code === 429 || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("Quota exceeded") || /\b429\b/.test(msg)) {
      return {
        category: "RATE_LIMIT",
        isTransient: true,
        message: "Batas kuota atau rate limit Google Gemini terlampaui (429).",
      };
    }

    if (code === 404 || msg.includes("NOT_FOUND") || msg.includes("not found")) {
      return {
        category: "MODEL_UNAVAILABLE",
        isTransient: true,
        message: `Model Gemini '${this.getModel()}' tidak ditemukan atau tidak didukung.`,
      };
    }

    if (
      err?.name === "AbortError" ||
      msg.includes("ETIMEDOUT") ||
      msg.includes("timeout") ||
      msg.includes("aborted") ||
      msg.includes("Deadline exceeded") ||
      code === 504
    ) {
      return {
        category: "TIMEOUT",
        isTransient: true,
        message: "Koneksi ke Google Gemini dibatalkan karena batas waktu (timeout).",
      };
    }

    if (msg.includes("ECONNRESET") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
      return {
        category: "NETWORK_ERROR",
        isTransient: true,
        message: "Gagal terhubung ke server Google Gemini API (Network Error).",
      };
    }

    if (code >= 500 || /\b(500|502|503|504)\b/.test(msg) || msg.includes("UNAVAILABLE") || msg.includes("INTERNAL")) {
      return {
        category: "UPSTREAM_ERROR",
        isTransient: true,
        message: `Layanan upstream Google Gemini mengalami gangguan sementara (HTTP ${code || 503}).`,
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

    if (task.signal?.aborted) {
      throw {
        category: "TIMEOUT" as AIErrorCategory,
        message: "Permintaan AI dibatalkan sebelum dikirim ke Google Gemini.",
        isTransient: true,
        aborted: true,
      };
    }

    if (!this.isConfigured()) {
      throw {
        category: "NOT_CONFIGURED" as AIErrorCategory,
        message: "GEMINI_API_KEY belum dikonfigurasi pada server.",
        isTransient: false,
      };
    }

    // 1. Cache hit optimization: return cached response if request is identical within TTL
    const cacheKey = getCacheKey(task, this.getModel());
    const cached = responseCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return {
        text: cached.text,
        provider: this.id,
        model: cached.model,
        durationMs: 0,
        cached: true,
        usage: {
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          source: "actual",
        },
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

    // Build ordered candidate Gemini models, preferring models not in temporary upstream cooldown
    const primaryModel = (task.preferredGeminiModel || this.getModel()).replace(/^models\//, "");
    const fallbackModel = (task.fallbackGeminiModel || FALLBACK_GEMINI_MODEL).replace(/^models\//, "");
    const allowFallback = task.allowFallback !== false;
    const baseCandidates =
      !allowFallback || primaryModel === fallbackModel
        ? [primaryModel]
        : [primaryModel, fallbackModel];
    const nowMs = Date.now();
    const candidateModels = [...baseCandidates].sort((a, b) => {
      const aCooling = (this.modelCooldownUntil.get(a) || 0) > nowMs ? 1 : 0;
      const bCooling = (this.modelCooldownUntil.get(b) || 0) > nowMs ? 1 : 0;
      return aCooling - bCooling;
    });

    // 2. Context compression
    let promptContent = task.prompt;
    if (task.crmContext) {
      const compressed = compressCrmContext(task.crmContext);
      promptContent = `--- [DATA CONTEXT BEST CRM] ---\n${compressed}\n------------------------------\n\n${task.prompt}`;
    }

    // 3. Operation-specific output token budget
    const tokenLimit =
      task.maxOutputTokens ||
      (task.operation && DEFAULT_TOKEN_BUDGETS[task.operation] ? DEFAULT_TOKEN_BUDGETS[task.operation] : 1024);

    // 4. Rate-limiting smoothing
    await throttleForFreeTier();

    let lastError: any = null;

    for (let i = 0; i < candidateModels.length; i++) {
      if (task.signal?.aborted) {
        throw {
          category: "TIMEOUT" as AIErrorCategory,
          message: "Permintaan ke Google Gemini dibatalkan (timeout/disconnect).",
          isTransient: true,
          aborted: true,
          durationMs: Date.now() - startTime,
        };
      }

      if (i > 0 && task.deadlineMs && task.deadlineMs - Date.now() < 5000) {
        break;
      }

      const candidateModel = candidateModels[i];
      const isGemini4Series = candidateModel.startsWith("gemini-4-");
      const isFlashLite = candidateModel.includes("flash-lite");

      const modelConfig: Record<string, any> = {
        systemInstruction: task.systemInstruction,
        maxOutputTokens: tokenLimit,
      };
      if (task.signal) {
        modelConfig.abortSignal = task.signal;
      }
      if (isGemini4Series) {
        // Per @google/genai guidelines: do not pass temperature/topP/topK to Gemini 4 models; use ThinkingLevel.LOW for fast responses
        modelConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      } else if (isFlashLite) {
        modelConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
      }

      try {
        const response = await client.models.generateContent({
          model: candidateModel,
          contents: promptContent,
          config: modelConfig,
        });

        const text = (response.text || "").trim();
        if (!text) {
          throw new Error(`Model ${candidateModel} mengembalikan respon kosong.`);
        }

        // Clear any previous cooldown on success
        this.modelCooldownUntil.delete(candidateModel);

        const durationMs = Date.now() - startTime;

        // Extract actual token usage from SDK usageMetadata (fallback to conservative estimation if omitted)
        const meta: any = (response as any).usageMetadata;
        let usage: AIProviderResult["usage"];
        if (meta && (typeof meta.promptTokenCount === "number" || typeof meta.candidatesTokenCount === "number")) {
          const inputTokens = Math.max(0, Number(meta.promptTokenCount || 0));
          const outputTokens = Math.max(
            0,
            Number(meta.candidatesTokenCount || 0) + Number(meta.thoughtsTokenCount || 0)
          );
          const totalTokens = Number(meta.totalTokenCount || inputTokens + outputTokens);
          usage = { inputTokens, outputTokens, totalTokens, source: "actual" };
        } else {
          const estIn = Math.ceil((promptContent.length + (task.systemInstruction?.length || 0)) / 3);
          const estOut = Math.ceil(text.length / 3.5);
          usage = { inputTokens: estIn, outputTokens: estOut, totalTokens: estIn + estOut, source: "estimated" };
        }

        // Save to memory cache for future duplicate calls
        if (responseCache.size > 150) {
          const firstKey = responseCache.keys().next().value;
          if (firstKey) responseCache.delete(firstKey);
        }
        responseCache.set(cacheKey, {
          text,
          model: candidateModel,
          timestamp: Date.now(),
        });

        return {
          text,
          provider: this.id,
          model: candidateModel,
          durationMs,
          usage,
        };
      } catch (err: any) {
        const classified = this.classifyError(err);
        lastError = {
          ...classified,
          aborted: Boolean(task.signal?.aborted || err?.name === "AbortError"),
          durationMs: Date.now() - startTime,
        };

        if (lastError.aborted) {
          throw lastError;
        }

        // Invalidate cached client/secret on auth error so fresh env/secret is picked up
        if (classified.category === "AUTH_ERROR") {
          this.client = null;
          this.cachedKey = null;
          aiSecretService.invalidateCache("gemini");
          if (classified.isHardInvalidKey) {
            throw lastError;
          }
          // On model-specific 403 PERMISSION_DENIED, allow trying the next candidate Gemini model
        }
        if (classified.category === "UPSTREAM_ERROR" || classified.category === "RATE_LIMIT" || classified.category === "TIMEOUT") {
          this.modelCooldownUntil.set(candidateModel, Date.now() + 2 * 60 * 1000);
        }
      }
    }

    throw lastError || {
      category: "PROVIDER_ERROR" as AIErrorCategory,
      message: "Gagal mendapatkan respon dari Google Gemini.",
      isTransient: true,
      durationMs: Date.now() - startTime,
    };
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
        maxOutputTokens: 256,
      });

      return {
        success: true,
        provider: this.id,
        status: "CONNECTED",
        message: `Koneksi Google Gemini berhasil dan aktif (${res.model}).`,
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

    return {
      id: this.id,
      name: this.name,
      configured: true,
      status: "CONNECTED",
      model,
      circuitBreakerState: circuitState,
      capabilities: this.capabilities,
      lastCheck: new Date().toISOString(),
    };
  }
}

export const geminiProvider = new GeminiProvider();
