import {
  AICapability,
  AIErrorCategory,
  AIProviderId,
  AIProviderResult,
  AITask,
  ProviderHealth,
  TestConnectionResponse,
} from "./types";

export interface AIProvider {
  readonly id: AIProviderId;
  readonly name: string;
  readonly capabilities: AICapability[];

  isConfigured(): boolean;
  getMaskedKey(): string;
  getModel(): string;
  supportsCapability(capability?: AICapability): boolean;
  generate(task: AITask): Promise<AIProviderResult>;
  testConnection(): Promise<TestConnectionResponse>;
  healthCheck(circuitState?: "CLOSED" | "OPEN" | "HALF_OPEN"): Promise<ProviderHealth>;
  classifyError(error: any): { category: AIErrorCategory; isTransient: boolean; message: string };
}

export function maskApiKey(key?: string | null): string {
  if (!key || typeof key !== "string" || key.trim() === "") {
    return "Not Configured";
  }
  const trimmed = key.trim();
  if (trimmed.length <= 8) {
    return "••••••••";
  }
  const prefix = trimmed.substring(0, Math.min(6, Math.floor(trimmed.length / 3)));
  const suffix = trimmed.substring(trimmed.length - Math.min(4, Math.floor(trimmed.length / 4)));
  return `${prefix}••••••••••••${suffix}`;
}
