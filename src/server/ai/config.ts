/**
 * Shared AI Model configuration & pricing constants across BEST CRM.
 * Verified against active @google/genai text models:
 * - gemini-3.1-flash-lite: active lightweight primary model
 * - gemini-4-hydrogen: active fast fallback model
 */

const DEPRECATED_OR_DISALLOWED = new Set([
  "gemini-1.5-flash",
  "gemini-1.5-pro",
  "gemini-pro",
  "gemini-2.0-flash",
  "gemini-2.0-pro",
  "gemini-2.0-flash-thinking",
  "gemini-2.5-flash",
  "gemini-flash-latest",
  "gemini-3.8-flash",
]);

export const VERIFIED_GEMINI_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
] as const;

export type VerifiedGeminiModel = (typeof VERIFIED_GEMINI_MODELS)[number];

export interface ModelPricingPerMillionUsd {
  inputUsdPer1M: number;
  outputUsdPer1M: number;
}

// Paid-tier reference pricing (USD per 1M tokens) used for atomic spend reservation & cost accounting.
// Output price includes thinking tokens where applicable.
export const MODEL_PRICING_USD_PER_1M: Record<string, ModelPricingPerMillionUsd> = {
  "gemini-3.1-flash-lite": { inputUsdPer1M: 0.25, outputUsdPer1M: 1.50 },
  "gemini-4-hydrogen": { inputUsdPer1M: 1.50, outputUsdPer1M: 7.50 },
  "gpt-4o-mini": { inputUsdPer1M: 0.15, outputUsdPer1M: 0.60 },
  "gpt-4o": { inputUsdPer1M: 2.50, outputUsdPer1M: 10.00 },
  "Qwen/Qwen2.5-7B-Instruct": { inputUsdPer1M: 0.20, outputUsdPer1M: 0.60 },
};

const DEFAULT_CONSERVATIVE_PRICING: ModelPricingPerMillionUsd = {
  inputUsdPer1M: 1.50,
  outputUsdPer1M: 7.50,
};

export function getModelPricing(model: string): ModelPricingPerMillionUsd {
  const normalized = (model || "").trim().replace(/^models\//, "");
  return MODEL_PRICING_USD_PER_1M[normalized] || DEFAULT_CONSERVATIVE_PRICING;
}

/**
 * Compute integer micro-USD cost ($1.00 = 1,000,000 microUsd) to avoid floating-point drift in Redis Lua.
 */
export function computeCostMicroUsd(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = getModelPricing(model);
  const safeIn = Math.max(0, Math.ceil(inputTokens));
  const safeOut = Math.max(0, Math.ceil(outputTokens));
  // Since pricing is USD per 1,000,000 tokens and 1 USD = 1,000,000 microUsd,
  // 1 token costs exactly `pricing.inputUsdPer1M` microUsd!
  const rawMicroUsd = safeIn * pricing.inputUsdPer1M + safeOut * pricing.outputUsdPer1M;
  return Math.max(0, Math.ceil(rawMicroUsd));
}

export function sanitizeGeminiModel(model?: string): string {
  if (!model) return "gemini-3.1-flash-lite";
  const trimmed = model.trim().replace(/^models\//, "");
  if (
    DEPRECATED_OR_DISALLOWED.has(trimmed) ||
    trimmed.includes("1.5") ||
    trimmed.includes("2.0") ||
    trimmed === "gemini-2.5-flash"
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

