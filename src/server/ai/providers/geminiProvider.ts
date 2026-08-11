import { GoogleGenAI } from "@google/genai";
import { AiGatewayStatus, AiRequestOptions, ProviderHealth } from "../types";

export class GeminiProvider {
  public readonly id = "gemini";
  public readonly name = "Google Gemini";

  private client: GoogleGenAI | null = null;
  private cachedKey: string | null = null;

  public getModel(): string {
    return process.env.GEMINI_MODEL || "gemini-3.6-flash";
  }

  public isConfigured(): boolean {
    const key = process.env.GEMINI_API_KEY;
    return Boolean(key && key.trim() !== "" && key !== "MY_GEMINI_API_KEY");
  }

  private getClient(): GoogleGenAI | null {
    if (!this.isConfigured()) return null;
    const currentKey = process.env.GEMINI_API_KEY!.trim();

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

  public classifyError(err: any): { status: AiGatewayStatus; code: number; message: string } {
    if (!err) {
      return { status: "CONNECTED", code: 200, message: "OK" };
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
      return { status: "AUTH_ERROR", code: 401, message: "API Key Google Gemini tidak valid atau tidak memiliki izin." };
    }

    if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("Quota exceeded") || code === 429) {
      return { status: "RATE_LIMITED", code: 429, message: "Batas kuota / rate limit Gemini tercapai." };
    }

    if (msg.includes("404") || msg.includes("NOT_FOUND") || msg.includes("not found") || code === 404) {
      return { status: "MODEL_ERROR", code: 404, message: `Model Gemini '${this.getModel()}' tidak ditemukan atau tidak tersedia.` };
    }

    if (
      msg.includes("500") ||
      msg.includes("502") ||
      msg.includes("503") ||
      msg.includes("504") ||
      msg.includes("INTERNAL") ||
      code >= 500
    ) {
      return { status: "UPSTREAM_ERROR", code: code >= 500 ? code : 500, message: `Google Gemini API upstream mengalami gangguan (HTTP ${code}).` };
    }

    if (msg.includes("ETIMEDOUT") || msg.includes("ECONNRESET") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
      return { status: "NETWORK_ERROR", code: 504, message: "Gagal terhubung ke jaringan Google Gemini API." };
    }

    return { status: "SERVER_ERROR", code: 500, message: msg || "Kesalahan internal pada Gemini Provider." };
  }

  public async generateText(options: AiRequestOptions): Promise<{
    success: boolean;
    content?: string;
    status: AiGatewayStatus;
    code: number;
    message?: string;
  }> {
    if (!this.isConfigured()) {
      return {
        success: false,
        status: "NOT_CONFIGURED",
        code: 400,
        message: "GEMINI_API_KEY belum dikonfigurasi pada server environment.",
      };
    }

    const client = this.getClient();
    if (!client) {
      return {
        success: false,
        status: "NOT_CONFIGURED",
        code: 400,
        message: "Gagal menginisialisasi Gemini SDK client.",
      };
    }

    const modelName = this.getModel();
    const prompt = options.crmContext
      ? `\n--- [DATA CONTEXT BEST CRM] ---\n${typeof options.crmContext === "string" ? options.crmContext : JSON.stringify(options.crmContext, null, 2)}\n------------------------------\n\n${options.prompt}`
      : options.prompt;

    const maxRetries = 2; // Retry transient up to 2 additional attempts
    let attempt = 0;

    while (attempt <= maxRetries) {
      attempt++;
      try {
        const response = await client.models.generateContent({
          model: modelName,
          contents: prompt,
          config: options.systemInstruction
            ? { systemInstruction: options.systemInstruction }
            : undefined,
        });

        const text = response.text || "";
        return {
          success: true,
          content: text,
          status: "CONNECTED",
          code: 200,
        };
      } catch (err: any) {
        const classified = this.classifyError(err);
        const isTransient = classified.status === "RATE_LIMITED" || classified.status === "UPSTREAM_ERROR" || classified.status === "NETWORK_ERROR";

        if (isTransient && attempt <= maxRetries) {
          const delay = Math.pow(2, attempt) * 500 + Math.floor(Math.random() * 200);
          console.warn(`[GeminiProvider] Transient error (${classified.status}). Retrying attempt ${attempt + 1} in ${delay}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }

        return {
          success: false,
          status: classified.status,
          code: classified.code,
          message: classified.message,
        };
      }
    }

    return {
      success: false,
      status: "RATE_LIMITED",
      code: 429,
      message: "Batas maksimum percobaan koneksi ke Google Gemini tercapai.",
    };
  }

  public async healthCheck(): Promise<ProviderHealth> {
    const configured = this.isConfigured();
    const model = this.getModel();

    if (!configured) {
      return {
        id: "gemini",
        name: this.name,
        configured: false,
        status: "NOT_CONFIGURED",
        model,
        message: "GEMINI_API_KEY tidak ditemukan pada Cloud Run Secret Manager / Environment.",
        lastCheck: new Date().toISOString(),
      };
    }

    const res = await this.generateText({ prompt: "OK", taskType: "text" });
    return {
      id: "gemini",
      name: this.name,
      configured: true,
      status: res.status,
      model,
      message: res.success ? "Layanan Google Gemini aktif dan merespons normal." : res.message || "Gagal melakukan health check Gemini.",
      lastCheck: new Date().toISOString(),
    };
  }
}

export const geminiProvider = new GeminiProvider();
