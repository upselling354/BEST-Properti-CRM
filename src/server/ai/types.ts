export type AiProviderId = "gemini" | "huggingface" | "openai";

export type AiGatewayStatus =
  | "CONNECTED"
  | "RATE_LIMITED"
  | "NOT_CONFIGURED"
  | "AUTH_ERROR"
  | "MODEL_ERROR"
  | "UPSTREAM_ERROR"
  | "NETWORK_ERROR"
  | "SERVER_ERROR"
  | "DEGRADED";

export type TaskType =
  | "text"
  | "chat"
  | "lead-analysis"
  | "whatsapp"
  | "predict"
  | "general"
  | "vision"
  | "structuredJson";

export interface AiRequestOptions {
  prompt: string;
  systemInstruction?: string;
  crmContext?: any;
  taskType?: TaskType;
  maxTokens?: number;
  simulateGeminiFailure?: boolean;
}

export interface AiResult {
  ok: boolean;
  provider: AiProviderId;
  model: string;
  status: AiGatewayStatus;
  content?: string;
  data?: any;
  fallbackUsed: boolean;
  primaryFailure?: string;
  requestId: string;
  latencyMs: number;
  message?: string;
  code?: number;
}

export interface ProviderHealth {
  id: AiProviderId;
  name: string;
  configured: boolean;
  status: AiGatewayStatus;
  model: string;
  message: string;
  lastCheck: string;
}

export interface AiHealthResponse {
  gateway: "UP" | "DOWN" | "DEGRADED";
  overallStatus: AiGatewayStatus;
  primaryProvider: AiProviderId;
  fallbackProvider: AiProviderId;
  circuitBreakerState: "CLOSED" | "OPEN" | "HALF_OPEN";
  providers: {
    gemini: ProviderHealth;
    huggingface: ProviderHealth;
  };
  metrics?: {
    requestsToday: number;
    geminiSuccess: number;
    fallbackUsed: number;
    rateLimited: number;
    avgLatencyMs: number;
  };
}
