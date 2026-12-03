import { AIProvider } from "./AIProvider";
import { ProviderCircuitBreaker } from "./circuitBreaker";
import { geminiProvider } from "./providers/geminiProvider";
import { huggingFaceProvider } from "./providers/huggingFaceProvider";
import { openAiProvider } from "./providers/openAiProvider";
import { loadRoutingConfigFromFirestore, saveRoutingConfigToFirestore } from "./routingPersistence";
import { aiSecretService } from "./secretService";
import {
  AICapability,
  AIErrorCategory,
  AIProviderId,
  AIProviderResult,
  AIProviderRoutingConfig,
  AIStatus,
  AITask,
  OverallAIHealth,
  ProviderConfigInfo,
  ProviderHealth,
} from "./types";

export class AIProviderRouter {
  private providers: Record<AIProviderId, AIProvider>;
  private circuitBreakers: Record<AIProviderId, ProviderCircuitBreaker>;

  // Routing priority order
  private routingConfig: AIProviderRoutingConfig = {
    primary: (process.env.AI_PRIMARY_PROVIDER as AIProviderId) || "gemini",
    fallback1: (process.env.AI_FALLBACK_PROVIDER as AIProviderId) || "openai",
    fallback2: (process.env.AI_SECONDARY_FALLBACK_PROVIDER as AIProviderId) || "huggingface",
  };

  // Metrics cache
  private metrics = {
    totalRequests: 0,
    primarySuccessCount: 0,
    fallbackSuccessCount: 0,
    totalFailures: 0,
    lastFailoverAt: undefined as string | undefined,
    lastFailoverReason: undefined as string | undefined,
  };

  constructor() {
    this.providers = {
      gemini: geminiProvider,
      openai: openAiProvider,
      huggingface: huggingFaceProvider,
    };

    this.circuitBreakers = {
      gemini: new ProviderCircuitBreaker("gemini", 3, 60000),
      openai: new ProviderCircuitBreaker("openai", 3, 60000),
      huggingface: new ProviderCircuitBreaker("huggingface", 3, 60000),
    };

    this.normalizeRoutingConfig();
  }

  /**
   * Cold-start initialization from persistent Firestore config
   */
  public async initFromPersistence(): Promise<void> {
    try {
      const persisted = await loadRoutingConfigFromFirestore();
      this.routingConfig = persisted;
      this.normalizeRoutingConfig();
      console.log(`[AIRouter] Initialized routing from persistence: Primary=${this.routingConfig.primary}`);
    } catch (err: any) {
      console.warn("[AIRouter] Could not load persisted routing, using env defaults:", err?.message || err);
    }
  }

  private normalizeRoutingConfig(): void {
    const allProviders: AIProviderId[] = ["gemini", "openai", "huggingface"];
    const chosen = new Set<AIProviderId>();

    if (allProviders.includes(this.routingConfig.primary)) {
      chosen.add(this.routingConfig.primary);
    } else {
      this.routingConfig.primary = "gemini";
      chosen.add("gemini");
    }

    if (allProviders.includes(this.routingConfig.fallback1) && !chosen.has(this.routingConfig.fallback1)) {
      chosen.add(this.routingConfig.fallback1);
    } else {
      const next = allProviders.find((p) => !chosen.has(p)) || "openai";
      this.routingConfig.fallback1 = next;
      chosen.add(next);
    }

    if (allProviders.includes(this.routingConfig.fallback2) && !chosen.has(this.routingConfig.fallback2)) {
      chosen.add(this.routingConfig.fallback2);
    } else {
      const next = allProviders.find((p) => !chosen.has(p)) || "huggingface";
      this.routingConfig.fallback2 = next;
      chosen.add(next);
    }
  }

  public getRoutingConfig(): AIProviderRoutingConfig {
    return { ...this.routingConfig };
  }

  public setRoutingConfig(newConfig: Partial<AIProviderRoutingConfig>): AIProviderRoutingConfig {
    if (newConfig.primary) this.routingConfig.primary = newConfig.primary;
    if (newConfig.fallback1) this.routingConfig.fallback1 = newConfig.fallback1;
    if (newConfig.fallback2) this.routingConfig.fallback2 = newConfig.fallback2;
    this.normalizeRoutingConfig();
    return this.getRoutingConfig();
  }

  public getProvider(id: AIProviderId): AIProvider | undefined {
    return this.providers[id];
  }

  public getOrderedProviders(): AIProvider[] {
    const list: AIProvider[] = [];
    const ids = [this.routingConfig.primary, this.routingConfig.fallback1, this.routingConfig.fallback2];
    for (const id of ids) {
      if (this.providers[id] && !list.some((p) => p.id === id)) {
        list.push(this.providers[id]);
      }
    }
    return list;
  }

  public isFailoverEligible(category?: AIErrorCategory): boolean {
    if (!category) return false;
    const eligibleCategories: AIErrorCategory[] = [
      "TIMEOUT",
      "RATE_LIMIT",
      "NETWORK_ERROR",
      "PROVIDER_ERROR",
      "UPSTREAM_ERROR",
      "MODEL_UNAVAILABLE",
      "NOT_CONFIGURED",
      "AUTH_ERROR",
    ];
    return eligibleCategories.includes(category);
  }

  public async executeTask(task: AITask): Promise<AIProviderResult> {
    this.metrics.totalRequests++;
    const orderedAll = this.getOrderedProviders();
    const ordered = task.allowFallback === false ? orderedAll.slice(0, 1) : orderedAll;
    const attempts: AIProviderResult["attempts"] = [];
    let primaryFailure: AIProviderResult["primaryFailure"] = undefined;

    for (let index = 0; index < ordered.length; index++) {
      if (task.signal?.aborted) {
        this.metrics.totalFailures++;
        throw {
          category: "TIMEOUT" as AIErrorCategory,
          provider: ordered[index].id,
          message: "Permintaan AI dibatalkan karena melewati batas waktu eksekusi.",
          aborted: true,
          primaryFailure,
          attempts,
        };
      }

      if (index > 0 && task.deadlineMs && task.deadlineMs - Date.now() < 5000) {
        break;
      }

      const provider = ordered[index];
      const isPrimary = index === 0;
      const circuitBreaker = this.circuitBreakers[provider.id];

      // Check capability support
      if (task.operation && !provider.supportsCapability(task.operation)) {
        console.warn(`[AIRouter] Skipping ${provider.name} for task '${task.operation}': capability not supported.`);
        continue;
      }

      // Check simulated failure for test endpoints
      const shouldSimulateFailure =
        (task.simulateGeminiFailure && provider.id === "gemini") ||
        task.simulateFailureProvider === provider.id;

      if (shouldSimulateFailure) {
        console.warn(`[AIRouter] Simulating intentional failover for provider ${provider.id}...`);
        primaryFailure = {
          provider: provider.id,
          errorCategory: "PROVIDER_ERROR",
          message: `Simulated intentional failover on ${provider.name}`,
        };
        attempts.push({
          provider: provider.id,
          status: "failed",
          durationMs: 10,
          errorCategory: "PROVIDER_ERROR",
          message: "Simulated intentional failure",
        });
        continue;
      }

      // Check circuit breaker
      if (!circuitBreaker.canAttempt()) {
        console.warn(`[AIRouter] Circuit for ${provider.name} is OPEN. Skipping to next fallback provider.`);
        attempts.push({
          provider: provider.id,
          status: "failed",
          durationMs: 0,
          errorCategory: "PROVIDER_ERROR",
          message: `Circuit Breaker is OPEN for ${provider.name}`,
        });
        if (isPrimary && !primaryFailure) {
          primaryFailure = {
            provider: provider.id,
            errorCategory: "PROVIDER_ERROR",
            message: `Circuit Breaker is OPEN for primary provider ${provider.name}`,
          };
        }
        continue;
      }

      // Check configuration
      if (!provider.isConfigured()) {
        attempts.push({
          provider: provider.id,
          status: "failed",
          durationMs: 0,
          errorCategory: "NOT_CONFIGURED",
          message: `${provider.name} API Key belum dikonfigurasi.`,
        });
        if (isPrimary && !primaryFailure) {
          primaryFailure = {
            provider: provider.id,
            errorCategory: "NOT_CONFIGURED",
            message: `${provider.name} API Key belum dikonfigurasi.`,
          };
        }
        continue;
      }

      // Execute request
      const start = Date.now();
      try {
        const result = await provider.generate(task);
        const latencyMs = Date.now() - start;

        // Record success in circuit breaker
        circuitBreaker.recordSuccess();

        if (isPrimary) {
          this.metrics.primarySuccessCount++;
        } else {
          this.metrics.fallbackSuccessCount++;
          this.metrics.lastFailoverAt = new Date().toISOString();
          this.metrics.lastFailoverReason = primaryFailure?.message || "Primary provider unavailable";
        }

        // Observability Log (zero prompt/PII)
        console.log(
          JSON.stringify({
            aiLog: true,
            provider: provider.id,
            model: result.model,
            operation: task.operation || "GENERAL_CHAT",
            status: "success",
            latencyMs,
            fallbackUsed: !isPrimary,
            cached: Boolean(result.cached),
          })
        );

        attempts.push({
          provider: provider.id,
          status: "success",
          durationMs: latencyMs,
        });

        return {
          text: result.text,
          provider: provider.id,
          model: result.model,
          durationMs: latencyMs,
          usage: result.usage,
          cached: result.cached,
          fallbackUsed: !isPrimary,
          primaryFailure,
          attempts,
        };
      } catch (err: any) {
        const latencyMs = Date.now() - start;
        const category: AIErrorCategory = err.category || provider.classifyError(err).category;
        const isTransient: boolean = err.isTransient ?? true;
        const errorMessage = err.message || "Unknown provider failure";
        const aborted = Boolean(err?.aborted || task.signal?.aborted);

        // Record circuit breaker failure
        circuitBreaker.recordFailure(isTransient);

        // Observability Log
        console.warn(
          JSON.stringify({
            aiLog: true,
            provider: provider.id,
            operation: task.operation || "GENERAL_CHAT",
            status: "failed",
            latencyMs,
            errorCategory: category,
            aborted,
          })
        );

        attempts.push({
          provider: provider.id,
          status: "failed",
          durationMs: latencyMs,
          errorCategory: category,
          message: errorMessage,
        });

        if (isPrimary && !primaryFailure) {
          primaryFailure = {
            provider: provider.id,
            errorCategory: category,
            message: errorMessage,
          };
        }

        if (aborted) {
          this.metrics.totalFailures++;
          throw {
            category: "TIMEOUT" as AIErrorCategory,
            provider: provider.id,
            message: errorMessage,
            aborted: true,
            primaryFailure,
            attempts,
          };
        }

        // Check if failover is allowed for this error
        const failoverAllowed = this.isFailoverEligible(category);
        if (!failoverAllowed) {
          // Hard client/validation/permission error: do not silently retry
          this.metrics.totalFailures++;
          throw {
            category,
            provider: provider.id,
            message: errorMessage,
            attempts,
          };
        }

        console.warn(`[AIRouter] ${provider.name} failed with ${category}. Attempting next available provider...`);
      }
    }

    // All available providers exhausted
    this.metrics.totalFailures++;
    const primaryReason = primaryFailure?.message ? ` (${primaryFailure.message})` : "";
    throw {
      category: (primaryFailure?.errorCategory || "PROVIDER_ERROR") as AIErrorCategory,
      provider: primaryFailure?.provider || this.routingConfig.primary,
      message: `Semua provider AI tidak dapat melayani permintaan saat ini.${primaryReason}`,
      primaryFailure,
      attempts,
    };
  }

  public async getOverallHealth(): Promise<OverallAIHealth> {
    const providersHealth: Record<AIProviderId, ProviderHealth> = {} as any;
    let anyConnected = false;
    let allConnected = true;

    for (const [id, provider] of Object.entries(this.providers) as [AIProviderId, AIProvider][]) {
      const cb = this.circuitBreakers[id];
      const health = await provider.healthCheck(cb.getState());
      providersHealth[id] = health;

      if (health.status === "CONNECTED") {
        anyConnected = true;
      } else {
        allConnected = false;
      }
    }

    const overallStatus: "OK" | "DEGRADED" | "DOWN" = allConnected
      ? "OK"
      : anyConnected
      ? "DEGRADED"
      : "DOWN";

    return {
      status: overallStatus,
      primaryProvider: this.routingConfig.primary,
      fallbackProvider: this.routingConfig.fallback1,
      secondaryFallbackProvider: this.routingConfig.fallback2,
      providers: providersHealth,
      metrics: { ...this.metrics },
    };
  }

  public getProviderConfigInfos(): ProviderConfigInfo[] {
    const ids: AIProviderId[] = ["gemini", "openai", "huggingface"];
    return ids.map((id) => {
      const p = this.providers[id];
      const isPrimary = this.routingConfig.primary === id;
      let priorityRank = 3;
      if (this.routingConfig.primary === id) priorityRank = 1;
      else if (this.routingConfig.fallback1 === id) priorityRank = 2;

      return {
        provider: id,
        name: p.name,
        configured: p.isConfigured(),
        maskedKey: p.getMaskedKey(),
        model: p.getModel(),
        capabilities: p.capabilities,
        isPrimary,
        priorityRank,
      };
    });
  }

  public async getProvidersStatus(): Promise<Record<AIProviderId, { configured: boolean; status: AIStatus; maskedKey: string; model: string }>> {
    const result: Record<AIProviderId, { configured: boolean; status: AIStatus; maskedKey: string; model: string }> = {} as any;

    for (const [id, provider] of Object.entries(this.providers) as [AIProviderId, AIProvider][]) {
      const configured = provider.isConfigured();
      let status: AIStatus = "NOT_CONFIGURED";
      if (configured) {
        if (this.circuitBreakers[id].getState() === "OPEN") {
          status = "ERROR";
        } else {
          status = "CONNECTED";
        }
      }

      result[id] = {
        configured,
        status,
        maskedKey: provider.getMaskedKey(),
        model: provider.getModel(),
      };
    }

    return result;
  }
}

export const aiRouter = new AIProviderRouter();
