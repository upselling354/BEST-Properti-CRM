export type AIProviderId = "gemini" | "openai" | "huggingface";

export type AIErrorCategory =
  | "NOT_CONFIGURED"
  | "AUTH_ERROR"
  | "RATE_LIMIT"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "PROVIDER_ERROR"
  | "UPSTREAM_ERROR"
  | "MODEL_UNAVAILABLE"
  | "INVALID_REQUEST"
  | "VALIDATION_ERROR"
  | "PERMISSION_ERROR"
  | "MALFORMED_CRM_CONTEXT";

export type AIStatus =
  | "CONNECTED"
  | "NOT_CONFIGURED"
  | "AUTH_ERROR"
  | "RATE_LIMIT"
  | "TIMEOUT"
  | "ERROR";

export type AICapability =
  | "GENERAL_CHAT"
  | "CRM_ANALYSIS"
  | "WHATSAPP_COPY"
  | "LEAD_SCORING";

export type AICostSource = "actual" | "estimated" | "unknown";

export interface AITokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  source: AICostSource;
}

export interface AITask {
  prompt: string;
  systemInstruction?: string;
  crmContext?: any;
  operation?: AICapability;
  temperature?: number;
  maxOutputTokens?: number;
  simulateGeminiFailure?: boolean;
  simulateFailureProvider?: AIProviderId;
  signal?: AbortSignal;
  deadlineMs?: number;
  allowFallback?: boolean;
  preferredGeminiModel?: string;
  fallbackGeminiModel?: string;
}

export interface AIProviderResult {
  text: string;
  provider: AIProviderId;
  model: string;
  durationMs: number;
  usage?: AITokenUsage;
  cached?: boolean;
  fallbackUsed?: boolean;
  primaryFailure?: {
    provider: AIProviderId;
    errorCategory: AIErrorCategory;
    message: string;
  };
  attempts?: Array<{
    provider: AIProviderId;
    status: "success" | "failed";
    durationMs: number;
    errorCategory?: AIErrorCategory;
    message?: string;
  }>;
}

export interface ProviderHealth {
  id: AIProviderId;
  name: string;
  configured: boolean;
  status: AIStatus;
  model: string;
  circuitBreakerState: "CLOSED" | "OPEN" | "HALF_OPEN";
  lastCheck?: string;
  latencyMs?: number;
  capabilities: AICapability[];
  error?: string;
  errorCategory?: AIErrorCategory;
}

export interface OverallAIHealth {
  status: "OK" | "DEGRADED" | "DOWN";
  primaryProvider: AIProviderId;
  fallbackProvider: AIProviderId;
  secondaryFallbackProvider?: AIProviderId;
  providers: Record<AIProviderId, ProviderHealth>;
  metrics: {
    totalRequests: number;
    primarySuccessCount: number;
    fallbackSuccessCount: number;
    totalFailures: number;
    lastFailoverAt?: string;
    lastFailoverReason?: string;
  };
}

export interface ProviderConfigInfo {
  provider: AIProviderId;
  name: string;
  configured: boolean;
  maskedKey: string;
  model: string;
  capabilities: AICapability[];
  isPrimary: boolean;
  priorityRank: number; // 1 = Primary, 2 = Fallback 1, 3 = Fallback 2
}

export interface AIProviderRoutingConfig {
  primary: AIProviderId;
  fallback1: AIProviderId;
  fallback2: AIProviderId;
}

export interface TestConnectionResponse {
  success: boolean;
  provider: AIProviderId;
  status: AIStatus | AIErrorCategory;
  message?: string;
  model?: string;
  latencyMs?: number;
}
