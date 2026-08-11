import { HfInference } from "@huggingface/inference";
import { AiGatewayStatus, AiRequestOptions, ProviderHealth } from "../types";

export class HuggingFaceProvider {
  public readonly id = "huggingface";
  public readonly name = "Hugging Face";

  public getModel(): string {
    return process.env.HF_MODEL || "Qwen/Qwen2.5-Coder-32B-Instruct";
  }

  public isConfigured(): boolean {
    const token = process.env.HF_TOKEN;
    return Boolean(token && token.trim() !== "" && token !== "MY_HF_TOKEN");
  }

  private getClient(): HfInference | null {
    if (!this.isConfigured()) return null;
    return new HfInference(process.env.HF_TOKEN!.trim());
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
      msg.includes("Unauthorized") ||
      msg.includes("Invalid token") ||
      msg.includes("Bearer token")
    ) {
      return { status: "AUTH_ERROR", code: 401, message: "HF_TOKEN Hugging Face tidak valid atau tidak memiliki akses." };
    }

    if (msg.includes("429") || msg.includes("Rate limit") || msg.includes("too many requests") || code === 429) {
      return { status: "RATE_LIMITED", code: 429, message: "Batas kuota / rate limit Hugging Face Inference API tercapai." };
    }

    if (msg.includes("404") || msg.includes("Model not found") || msg.includes("is currently loading") || code === 404) {
      return { status: "MODEL_ERROR", code: 404, message: `Model Hugging Face '${this.getModel()}' sedang dimuat atau tidak ditemukan.` };
    }

    if (msg.includes("500") || msg.includes("502") || msg.includes("503") || msg.includes("504") || code >= 500) {
      return { status: "UPSTREAM_ERROR", code: code >= 500 ? code : 500, message: `Hugging Face API upstream mengalami gangguan (HTTP ${code}).` };
    }

    if (msg.includes("ETIMEDOUT") || msg.includes("ECONNRESET") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
      return { status: "NETWORK_ERROR", code: 504, message: "Gagal terhubung ke jaringan Hugging Face API." };
    }

    return { status: "SERVER_ERROR", code: 500, message: msg || "Kesalahan internal pada Hugging Face Provider." };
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
        message: "HF_TOKEN belum dikonfigurasi pada server environment.",
      };
    }

    const client = this.getClient();
    if (!client) {
      return {
        success: false,
        status: "NOT_CONFIGURED",
        code: 400,
        message: "Gagal menginisialisasi Hugging Face SDK client.",
      };
    }

    const modelName = this.getModel();
    const fullPrompt = options.crmContext
      ? `\n--- [DATA CONTEXT BEST CRM] ---\n${typeof options.crmContext === "string" ? options.crmContext : JSON.stringify(options.crmContext, null, 2)}\n------------------------------\n\n${options.prompt}`
      : options.prompt;

    try {
      const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [];
      if (options.systemInstruction) {
        messages.push({ role: "system", content: options.systemInstruction });
      }
      messages.push({ role: "user", content: fullPrompt });

      const response = await client.chatCompletion({
        model: modelName,
        messages,
        max_tokens: options.maxTokens || 1200,
      });

      const text = response.choices[0]?.message?.content || "";
      return {
        success: true,
        content: text,
        status: "CONNECTED",
        code: 200,
      };
    } catch (err: any) {
      const classified = this.classifyError(err);
      return {
        success: false,
        status: classified.status,
        code: classified.code,
        message: classified.message,
      };
    }
  }

  public async healthCheck(): Promise<ProviderHealth> {
    const configured = this.isConfigured();
    const model = this.getModel();

    if (!configured) {
      return {
        id: "huggingface",
        name: this.name,
        configured: false,
        status: "NOT_CONFIGURED",
        model,
        message: "HF_TOKEN belum dikonfigurasi pada Cloud Run Secret Manager.",
        lastCheck: new Date().toISOString(),
      };
    }

    const res = await this.generateText({ prompt: "Jawab hanya OK.", taskType: "text", maxTokens: 10 });
    return {
      id: "huggingface",
      name: this.name,
      configured: true,
      status: res.status,
      model,
      message: res.success ? "Layanan Hugging Face Fallback aktif dan merespons normal." : res.message || "Gagal melakukan health check Hugging Face.",
      lastCheck: new Date().toISOString(),
    };
  }
}

export const huggingFaceProvider = new HuggingFaceProvider();
