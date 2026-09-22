/**
 * Shared AI Model configuration constants across BEST CRM
 * Optimized for 100% Free Tier compatibility (Google AI Studio Free Tier).
 * Prioritizes high-throughput, zero-cost Gemini Flash models (gemini-3.8-flash / gemini-flash-latest).
 */

const DEPRECATED_OR_DISALLOWED = new Set([
  "gemini-1.5-flash",
  "gemini-1.5-pro",
  "gemini-pro",
  "gemini-2.0-flash",
  "gemini-2.0-pro",
  "gemini-2.0-flash-thinking",
  "gemini-3.6-flash",
]);

function sanitizeGeminiModel(model?: string): string {
  if (!model) return "gemini-3.8-flash";
  const trimmed = model.trim().replace(/^models\//, "");
  if (DEPRECATED_OR_DISALLOWED.has(trimmed) || trimmed.includes("pro") || trimmed.includes("2.0")) {
    return "gemini-3.8-flash";
  }
  if (trimmed.startsWith("gemini-")) {
    return trimmed;
  }
  return "gemini-3.8-flash";
}

export const DEFAULT_GEMINI_MODEL = sanitizeGeminiModel(process.env.GEMINI_MODEL);
export const FALLBACK_GEMINI_MODEL = "gemini-flash-latest";

export const DEFAULT_OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
export const DEFAULT_HUGGINGFACE_MODEL = process.env.HUGGINGFACE_MODEL || "meta-llama/Llama-3.2-3B-Instruct";
