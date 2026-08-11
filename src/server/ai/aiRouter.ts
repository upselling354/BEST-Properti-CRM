import { geminiProvider } from "./providers/geminiProvider";
import { huggingFaceProvider } from "./providers/huggingFaceProvider";
import { primaryCircuitBreaker } from "./circuitBreaker";
import { AiHealthResponse, AiRequestOptions, AiResult, AiGatewayStatus, TaskType } from "./types";

interface RouterMetrics {
  requestsToday: number;
  geminiSuccess: number;
  fallbackUsed: number;
  rateLimited: number;
  totalLatencyMs: number;
}

class AiRouter {
  private metrics: RouterMetrics = {
    requestsToday: 0,
    geminiSuccess: 0,
    fallbackUsed: 0,
    rateLimited: 0,
    totalLatencyMs: 0,
  };

  public getPrimaryProviderId(): "gemini" {
    return (process.env.AI_PRIMARY_PROVIDER as "gemini") || "gemini";
  }

  public getFallbackProviderId(): "huggingface" {
    return (process.env.AI_FALLBACK_PROVIDER as "huggingface") || "huggingface";
  }

  public isTaskSupportedByFallback(taskType?: TaskType): boolean {
    if (!taskType) return true;
    // Fallback supports text, chat, lead-analysis, whatsapp, predict, general
    // Vision or multimodal tasks would return false unless explicit
    if (taskType === "vision") return false;
    return true;
  }

  public async executeTask(options: AiRequestOptions): Promise<AiResult> {
    const startTime = Date.now();
    this.metrics.requestsToday++;
    const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // 1. Check if Gemini failure simulation is forced
    const isSimulatedFailure = Boolean(options.simulateGeminiFailure);

    // 2. Try Primary Provider (Gemini)
    const canTryPrimary = primaryCircuitBreaker.canAttemptPrimary() && !isSimulatedFailure;
    let geminiErrorStatus: AiGatewayStatus | null = null;
    let primaryFailureMessage = "";

    if (canTryPrimary) {
      const primaryRes = await geminiProvider.generateText(options);
      const latency = Date.now() - startTime;

      if (primaryRes.success && primaryRes.content) {
        primaryCircuitBreaker.recordSuccess();
        this.metrics.geminiSuccess++;
        this.metrics.totalLatencyMs += latency;

        return {
          ok: true,
          provider: "gemini",
          model: geminiProvider.getModel(),
          status: "CONNECTED",
          content: primaryRes.content,
          fallbackUsed: false,
          requestId,
          latencyMs: latency,
        };
      }

      geminiErrorStatus = primaryRes.status;
      primaryFailureMessage = primaryRes.message || "Gagal dari Google Gemini Primary Provider.";

      if (geminiErrorStatus === "RATE_LIMITED") {
        this.metrics.rateLimited++;
      }

      // Record transient failure in circuit breaker
      const isTransient =
        geminiErrorStatus === "RATE_LIMITED" ||
        geminiErrorStatus === "UPSTREAM_ERROR" ||
        geminiErrorStatus === "NETWORK_ERROR";
      primaryCircuitBreaker.recordFailure(isTransient);
    } else {
      if (isSimulatedFailure) {
        geminiErrorStatus = "UPSTREAM_ERROR";
        primaryFailureMessage = "Simulasi kegagalan sementara Google Gemini API aktif (Uji Failover).";
      } else {
        geminiErrorStatus = "DEGRADED";
        primaryFailureMessage = `Google Gemini Circuit Breaker dalam kondisi ${primaryCircuitBreaker.getState()}.`;
      }
    }

    // 3. Determine if Fallback to Hugging Face is allowed
    const isEligibleForFailover =
      geminiErrorStatus === "RATE_LIMITED" ||
      geminiErrorStatus === "UPSTREAM_ERROR" ||
      geminiErrorStatus === "NETWORK_ERROR" ||
      geminiErrorStatus === "DEGRADED" ||
      isSimulatedFailure;

    const taskSupported = this.isTaskSupportedByFallback(options.taskType);
    const hfConfigured = huggingFaceProvider.isConfigured();

    if (isEligibleForFailover && taskSupported && hfConfigured) {
      console.log(`[AiRouter] Triggering Hugging Face Failover for requestId: ${requestId} (Reason: ${geminiErrorStatus})`);
      const hfRes = await huggingFaceProvider.generateText(options);
      const latency = Date.now() - startTime;

      if (hfRes.success && hfRes.content) {
        this.metrics.fallbackUsed++;
        this.metrics.totalLatencyMs += latency;

        return {
          ok: true,
          provider: "huggingface",
          model: huggingFaceProvider.getModel(),
          status: "DEGRADED", // DEGRADED indicates running via Fallback Provider
          content: hfRes.content,
          fallbackUsed: true,
          primaryFailure: primaryFailureMessage,
          requestId,
          latencyMs: latency,
        };
      }

      // If Hugging Face also failed
      return {
        ok: false,
        provider: "huggingface",
        model: huggingFaceProvider.getModel(),
        status: hfRes.status,
        code: hfRes.code,
        message: `Primary (Gemini): ${primaryFailureMessage} | Fallback (Hugging Face): ${hfRes.message}`,
        fallbackUsed: true,
        primaryFailure: primaryFailureMessage,
        requestId,
        latencyMs: Date.now() - startTime,
      };
    }

    // 4. Return Primary Error if failover was not triggered or not configured
    const latency = Date.now() - startTime;
    return {
      ok: false,
      provider: "gemini",
      model: geminiProvider.getModel(),
      status: geminiErrorStatus || "SERVER_ERROR",
      code: geminiErrorStatus === "AUTH_ERROR" ? 401 : geminiErrorStatus === "RATE_LIMITED" ? 429 : 500,
      message: primaryFailureMessage + (!hfConfigured ? " (Hugging Face Fallback belum dikonfigurasi)." : ""),
      fallbackUsed: false,
      requestId,
      latencyMs: latency,
    };
  }

  public async getOverallHealth(): Promise<AiHealthResponse> {
    const [geminiHealth, hfHealth] = await Promise.all([
      geminiProvider.healthCheck(),
      huggingFaceProvider.healthCheck(),
    ]);

    let overallStatus: AiGatewayStatus = "CONNECTED";
    let gateway: "UP" | "DOWN" | "DEGRADED" = "UP";

    if (geminiHealth.status === "CONNECTED") {
      overallStatus = "CONNECTED";
      gateway = "UP";
    } else if (hfHealth.status === "CONNECTED") {
      overallStatus = "DEGRADED";
      gateway = "DEGRADED";
    } else if (!geminiHealth.configured) {
      overallStatus = "NOT_CONFIGURED";
      gateway = "DOWN";
    } else {
      overallStatus = geminiHealth.status;
      gateway = "DOWN";
    }

    const avgLatency =
      this.metrics.requestsToday > 0
        ? Math.round(this.metrics.totalLatencyMs / this.metrics.requestsToday)
        : 0;

    return {
      gateway,
      overallStatus,
      primaryProvider: "gemini",
      fallbackProvider: "huggingface",
      circuitBreakerState: primaryCircuitBreaker.getState(),
      providers: {
        gemini: geminiHealth,
        huggingface: hfHealth,
      },
      metrics: {
        requestsToday: this.metrics.requestsToday,
        geminiSuccess: this.metrics.geminiSuccess,
        fallbackUsed: this.metrics.fallbackUsed,
        rateLimited: this.metrics.rateLimited,
        avgLatencyMs: avgLatency,
      },
    };
  }
}

export const aiRouter = new AiRouter();
