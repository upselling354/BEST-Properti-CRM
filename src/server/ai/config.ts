/**
 * Shared AI Model configuration constants across BEST CRM
 * Ensures consistent default model aliases across geminiService and geminiProvider.
 */

function sanitizeGeminiModel(model?: string): string {
  if (!model) return "gemini-3.6-flash";
  const trimmed = model.trim();
  if (trimmed.startsWith("gemini-") || trimmed.startsWith("models/gemini-")) {
    return trimmed;
  }
  return "gemini-3.6-flash";
}

export const DEFAULT_GEMINI_MODEL = sanitizeGeminiModel(process.env.GEMINI_MODEL);
export const FALLBACK_GEMINI_MODEL = "gemini-3.6-flash";

export const DEFAULT_OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
export const DEFAULT_HUGGINGFACE_MODEL = process.env.HUGGINGFACE_MODEL || "meta-llama/Llama-3.2-3B-Instruct";
