import { AIProvider, maskApiKey } from "../AIProvider";
import { DEFAULT_HUGGINGFACE_MODEL } from "../config";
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

export class HuggingFaceProvider implements AIProvider {
  public readonly id = "huggingface" as const;
  public readonly name = "Hugging Face Inference";
  public readonly capabilities: AICapability[] = [
    "GENERAL_CHAT",
    "CRM_ANALYSIS",
    "WHATSAPP_COPY",
    "LEAD_SCORING",
  ];

  public getModel(): string {
    return DEFAULT_HUGGINGFACE_MODEL;
  }

  private getKey(): string | null {
    return aiSecretService.getSecretSync("huggingface");
  }

  public isConfigured(): boolean {
    const key = this.getKey();
    return Boolean(key && key.trim() !== "" && key !== "MY_HF_TOKEN");
  }

  public getMaskedKey(): string {
    return maskApiKey(this.getKey());
  }

  public supportsCapability(capability?: AICapability): boolean {
    if (!capability) return true;
    return this.capabilities.includes(capability);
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
      msg.includes("Invalid token") ||
      msg.includes("Unauthorized") ||
      code === 401 ||
      code === 403
    ) {
      return {
        category: "AUTH_ERROR",
        isTransient: false,
        message: "API Key / Token Hugging Face tidak valid atau izin ditolak (401/403).",
      };
    }

    if (
      msg.includes("429") ||
      msg.includes("Rate limit reached") ||
      msg.includes("Too Many Requests") ||
      code === 429
    ) {
      return {
        category: "RATE_LIMIT",
        isTransient: true,
        message: "Batas kuota atau rate limit Hugging Face Inference tercapai (429).",
      };
    }

    if (
      msg.includes("404") ||
      msg.includes("Model not found") ||
      msg.includes("is currently loading") ||
      msg.includes("not available") ||
      code === 404 ||
      code === 503
    ) {
      return {
        category: "MODEL_UNAVAILABLE",
        isTransient: true,
        message: `Model Hugging Face '${this.getModel()}' sedang dimuat atau tidak tersedia pada serverless inference.`,
      };
    }

    if (msg.includes("ETIMEDOUT") || msg.includes("timeout") || code === 504) {
      return {
        category: "TIMEOUT",
        isTransient: true,
        message: "Koneksi ke Hugging Face Inference API mengalami timeout.",
      };
    }

    if (msg.includes("ECONNRESET") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
      return {
        category: "NETWORK_ERROR",
        isTransient: true,
        message: "Gagal terhubung ke jaringan Hugging Face API (Network Error).",
      };
    }

    if (code >= 500) {
      return {
        category: "UPSTREAM_ERROR",
        isTransient: true,
        message: `Hugging Face upstream server mengalami gangguan (HTTP ${code}).`,
      };
    }

    return {
      category: "PROVIDER_ERROR",
      isTransient: false,
      message: msg || "Kesalahan tidak terduga pada provider Hugging Face.",
    };
  }

  public async generate(task: AITask): Promise<AIProviderResult> {
    const startTime = Date.now();

    if (!this.isConfigured()) {
      throw {
        category: "NOT_CONFIGURED" as AIErrorCategory,
        message: "HUGGINGFACE_API_KEY / HF_TOKEN belum dikonfigurasi pada server.",
        isTransient: false,
      };
    }

    const key = this.getKey()!.trim();
    const model = this.getModel();

    const messages: Array<{ role: "system" | "user"; content: string }> = [];
    if (task.systemInstruction) {
      messages.push({ role: "system", content: task.systemInstruction });
    }
    if (task.crmContext) {
      const contextStr = typeof task.crmContext === "string"
        ? task.crmContext
        : JSON.stringify(task.crmContext);
      const compactContext = contextStr.length > 3500 ? contextStr.slice(0, 3500) + "...}" : contextStr;
      messages.push({
        role: "user",
        content: `--- [DATA CONTEXT BEST CRM] ---\n${compactContext}\n------------------------------\n\n${task.prompt}`,
      });
    } else {
      messages.push({ role: "user", content: task.prompt });
    }

    // Active Hugging Face Router OpenAI-compatible Chat Completions endpoint
    const url = "https://router.huggingface.co/v1/chat/completions";

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000); // 20s timeout

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "User-Agent": "aistudio-build",
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: task.maxOutputTokens ?? 1024,
          temperature: task.temperature ?? 0.7,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        let errorData: any = {};
        try {
          errorData = JSON.parse(errorText);
        } catch {
          errorData = { error: errorText };
        }

        const errorMsg =
          (typeof errorData.error === "object" ? errorData.error?.message : errorData.error) ||
          errorData.message ||
          errorText ||
          `HTTP ${response.status}`;
        throw {
          status: response.status,
          message: errorMsg,
        };
      }

      const data = await response.json();
      let generatedText = "";
      if (data?.choices?.[0]?.message?.content) {
        generatedText = data.choices[0].message.content;
      } else if (Array.isArray(data) && data[0]?.generated_text) {
        generatedText = data[0].generated_text;
      } else if (typeof data === "object" && data?.generated_text) {
        generatedText = data.generated_text;
      } else if (typeof data === "string") {
        generatedText = data;
      }

      const durationMs = Date.now() - startTime;
      return {
        text: generatedText.trim(),
        provider: this.id,
        model,
        durationMs,
      };
    } catch (err: any) {
      clearTimeout(timeoutId);
      const isAbort = err.name === "AbortError";
      const classified = this.classifyError(isAbort ? { status: 504, message: "ETIMEDOUT: Hugging Face request timed out after 20s" } : err);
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
        message: "HUGGINGFACE_API_KEY / HF_TOKEN belum diisi.",
      };
    }

    try {
      const res = await this.generate({
        prompt: "Reply only with OK",
        systemInstruction: "Reply strictly with the word 'OK'.",
        temperature: 0.1,
        maxOutputTokens: 10,
      });

      return {
        success: true,
        provider: this.id,
        status: "CONNECTED",
        message: "Koneksi Hugging Face Inference berhasil dan aktif.",
        model: res.model,
        latencyMs: Date.now() - startTime,
      };
    } catch (err: any) {
      const category = err.category || this.classifyError(err).category;
      return {
        success: false,
        provider: this.id,
        status: category === "AUTH_ERROR" ? "AUTH_ERROR" : category === "RATE_LIMIT" ? "RATE_LIMIT" : category === "TIMEOUT" ? "TIMEOUT" : "ERROR",
        message: err.message || "Gagal menghubungi Hugging Face Inference API.",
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
        error: "HUGGINGFACE_API_KEY / HF_TOKEN belum dikonfigurasi.",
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

export const huggingFaceProvider = new HuggingFaceProvider();
