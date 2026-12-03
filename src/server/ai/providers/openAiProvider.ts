import OpenAI from "openai";
import { AIProvider, maskApiKey } from "../AIProvider";
import { DEFAULT_OPENAI_MODEL } from "../config";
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

export class OpenAIProvider implements AIProvider {
  public readonly id = "openai" as const;
  public readonly name = "OpenAI (ChatGPT)";
  public readonly capabilities: AICapability[] = [
    "GENERAL_CHAT",
    "CRM_ANALYSIS",
    "WHATSAPP_COPY",
    "LEAD_SCORING",
  ];

  private client: OpenAI | null = null;
  private cachedKey: string | null = null;

  public getModel(): string {
    return DEFAULT_OPENAI_MODEL;
  }

  public isConfigured(): boolean {
    const key = aiSecretService.getSecretSync("openai");
    return Boolean(key && key.trim() !== "" && key !== "MY_OPENAI_API_KEY");
  }

  public getMaskedKey(): string {
    return maskApiKey(aiSecretService.getSecretSync("openai"));
  }

  public supportsCapability(capability?: AICapability): boolean {
    if (!capability) return true;
    return this.capabilities.includes(capability);
  }

  private async getClient(): Promise<OpenAI | null> {
    const currentKey = await aiSecretService.getSecret("openai");
    if (!currentKey || currentKey.trim() === "" || currentKey === "MY_OPENAI_API_KEY") {
      return null;
    }

    if (!this.client || this.cachedKey !== currentKey) {
      this.cachedKey = currentKey;
      this.client = new OpenAI({
        apiKey: currentKey,
      });
    }
    return this.client;
  }

  public classifyError(err: any): { category: AIErrorCategory; isTransient: boolean; message: string } {
    if (!err) {
      return { category: "PROVIDER_ERROR", isTransient: false, message: "Unknown error" };
    }
    const msg = typeof err === "string" ? err : err.message || String(err);
    const code = err.status || err.statusCode || err.code || 500;

    if (
      msg.includes("401") ||
      msg.includes("403") ||
      msg.includes("invalid_api_key") ||
      msg.includes("Incorrect API key") ||
      msg.includes("AuthenticationError") ||
      code === 401 ||
      code === 403
    ) {
      return {
        category: "AUTH_ERROR",
        isTransient: false,
        message: "API Key OpenAI tidak valid atau autentikasi ditolak (401/403).",
      };
    }

    if (
      msg.includes("429") ||
      msg.includes("insufficient_quota") ||
      msg.includes("rate_limit_exceeded") ||
      msg.includes("RateLimitError") ||
      code === 429
    ) {
      return {
        category: "RATE_LIMIT",
        isTransient: true,
        message: "Batas kuota atau rate limit OpenAI terlampaui (429).",
      };
    }

    if (
      msg.includes("404") ||
      msg.includes("model_not_found") ||
      msg.includes("The model does not exist") ||
      code === 404
    ) {
      return {
        category: "MODEL_UNAVAILABLE",
        isTransient: false,
        message: `Model OpenAI '${this.getModel()}' tidak ditemukan atau akun tidak memiliki akses.`,
      };
    }

    if (
      msg.includes("ETIMEDOUT") ||
      msg.includes("timeout") ||
      msg.includes("Timeout") ||
      code === 504
    ) {
      return {
        category: "TIMEOUT",
        isTransient: true,
        message: "Koneksi ke OpenAI API mengalami timeout.",
      };
    }

    if (msg.includes("ECONNRESET") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
      return {
        category: "NETWORK_ERROR",
        isTransient: true,
        message: "Gagal terhubung ke server OpenAI API (Network Error).",
      };
    }

    if (code === 400 || msg.includes("invalid_request_error")) {
      return {
        category: "INVALID_REQUEST",
        isTransient: false,
        message: `Permintaan ke OpenAI tidak valid: ${msg}`,
      };
    }

    if (code >= 500 || msg.includes("InternalServerError")) {
      return {
        category: "UPSTREAM_ERROR",
        isTransient: true,
        message: `Server OpenAI upstream mengalami gangguan (HTTP ${code}).`,
      };
    }

    return {
      category: "PROVIDER_ERROR",
      isTransient: false,
      message: msg || "Kesalahan tidak terduga pada provider OpenAI.",
    };
  }

  public async generate(task: AITask): Promise<AIProviderResult> {
    const startTime = Date.now();

    if (!this.isConfigured()) {
      throw {
        category: "NOT_CONFIGURED" as AIErrorCategory,
        message: "OPENAI_API_KEY belum dikonfigurasi pada server.",
        isTransient: false,
      };
    }

    const client = await this.getClient();
    if (!client) {
      throw {
        category: "NOT_CONFIGURED" as AIErrorCategory,
        message: "Gagal menginisialisasi OpenAI client.",
        isTransient: false,
      };
    }

    const model = this.getModel();
    let promptContent = task.prompt;
    if (task.crmContext) {
      const contextStr = typeof task.crmContext === "string"
        ? task.crmContext
        : JSON.stringify(task.crmContext, null, 2);
      promptContent = `--- [DATA CONTEXT BEST CRM] ---\n${contextStr}\n------------------------------\n\n${task.prompt}`;
    }

    const messages: Array<{ role: "system" | "user"; content: string }> = [];
    if (task.systemInstruction) {
      messages.push({ role: "system", content: task.systemInstruction });
    }
    messages.push({ role: "user", content: promptContent });

    try {
      // Prioritize modern OpenAI Chat Completions API with AbortSignal propagation
      const response = await client.chat.completions.create(
        {
          model,
          messages,
          temperature: task.temperature ?? 0.7,
          max_tokens: task.maxOutputTokens ?? 2048,
        },
        task.signal ? { signal: task.signal } : undefined
      );

      const text = response.choices?.[0]?.message?.content || "";
      const durationMs = Date.now() - startTime;

      const u = response.usage;
      const usage: AIProviderResult["usage"] =
        u && (typeof u.prompt_tokens === "number" || typeof u.completion_tokens === "number")
          ? {
              inputTokens: Math.max(0, u.prompt_tokens || 0),
              outputTokens: Math.max(0, u.completion_tokens || 0),
              totalTokens: Math.max(0, u.total_tokens || (u.prompt_tokens || 0) + (u.completion_tokens || 0)),
              source: "actual",
            }
          : {
              inputTokens: Math.ceil((promptContent.length + (task.systemInstruction?.length || 0)) / 3),
              outputTokens: Math.ceil(text.length / 3.5),
              totalTokens:
                Math.ceil((promptContent.length + (task.systemInstruction?.length || 0)) / 3) +
                Math.ceil(text.length / 3.5),
              source: "estimated",
            };

      return {
        text,
        provider: this.id,
        model,
        durationMs,
        usage,
      };
    } catch (err: any) {
      const isAbort = Boolean(task.signal?.aborted || err?.name === "AbortError" || err?.name === "APIUserAbortError");
      const classified = isAbort
        ? {
            category: "TIMEOUT" as AIErrorCategory,
            isTransient: true,
            message: "Koneksi ke OpenAI API dibatalkan (timeout/disconnect).",
          }
        : this.classifyError(err);
      throw {
        ...classified,
        aborted: isAbort,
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
        message: "OPENAI_API_KEY belum diisi.",
      };
    }

    try {
      const res = await this.generate({
        prompt: "Reply only with OK",
        systemInstruction: "You are a health check bot. Reply strictly with the word 'OK'.",
        temperature: 0.1,
        maxOutputTokens: 10,
      });

      return {
        success: true,
        provider: this.id,
        status: "CONNECTED",
        message: "Koneksi OpenAI berhasil dan aktif.",
        model: res.model,
        latencyMs: Date.now() - startTime,
      };
    } catch (err: any) {
      const category = err.category || this.classifyError(err).category;
      return {
        success: false,
        provider: this.id,
        status: category === "AUTH_ERROR" ? "AUTH_ERROR" : category === "RATE_LIMIT" ? "RATE_LIMIT" : category === "TIMEOUT" ? "TIMEOUT" : "ERROR",
        message: err.message || "Gagal menghubungi OpenAI API.",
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
        error: "OPENAI_API_KEY belum dikonfigurasi.",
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

export const openAiProvider = new OpenAIProvider();
