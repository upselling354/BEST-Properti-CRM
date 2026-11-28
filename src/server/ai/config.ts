/**
 * Shared AI Model configuration constants across BEST CRM
 * Uses active, high-reliability Gemini text models with automatic lightweight fallback.
 */

const DEPRECATED_OR_DISALLOWED = new Set([
  "gemini-1.5-flash",
  "gemini-1.5-pro",
  "gemini-pro",
  "gemini-2.0-flash",
  "gemini-2.0-pro",
  "gemini-2.0-flash-thinking",
  "gemini-2.5-flash",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-flash-latest",
]);

export function sanitizeGeminiModel(model?: string): string {
  if (!model) return "gemini-3.1-flash-lite";
  const trimmed = model.trim().replace(/^models\//, "");
  if (
    DEPRECATED_OR_DISALLOWED.has(trimmed) ||
    trimmed.includes("1.5") ||
    trimmed.includes("2.0") ||
    trimmed.includes("3.8-flash")
  ) {
    return "gemini-3.1-flash-lite";
  }
  if (trimmed.startsWith("gemini-")) {
    return trimmed;
  }
  return "gemini-3.1-flash-lite";
}

export const DEFAULT_GEMINI_MODEL = sanitizeGeminiModel(process.env.GEMINI_MODEL);
export const FALLBACK_GEMINI_MODEL = "gemini-4-hydrogen";

export const DEFAULT_OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
export const DEFAULT_HUGGINGFACE_MODEL = process.env.HUGGINGFACE_MODEL || "Qwen/Qwen2.5-7B-Instruct";
