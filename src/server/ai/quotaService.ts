import crypto from "crypto";
import type express from "express";
import { aiRouter } from "./aiRouter";
import { computeCostMicroUsd, DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL, sanitizeGeminiModel } from "./config";
import {
  GlobalAiGovernanceConfig,
  governanceStore,
  getWibTimeBuckets,
  UserAiQuotaConfig,
} from "./governanceStore";
import { ActiveAiSession } from "./sessionAuth";
import { AICapability, AIProviderResult, AITask } from "./types";

// Vercel serverless maxDuration is 30s -> cap safe AI execution timeout at 22s (8s headroom)
export const VERCEL_SAFE_MAX_TIMEOUT_MS = 22_000;

export const FEATURE_TIMEOUT_MS: Record<string, number> = {
  WEBHOOK_EXTRACTION: 10_000,
  WHATSAPP_COPY: 15_000,
  CRM_ANALYSIS: 20_000,
  LEAD_SCORING: 20_000,
  GENERAL_CHAT: 20_000,
};

export const FEATURE_DEFAULT_MAX_OUTPUT_TOKENS: Record<string, number> = {
  WEBHOOK_EXTRACTION: 250,
  WHATSAPP_COPY: 550,
  LEAD_SCORING: 650,
  CRM_ANALYSIS: 1200,
  GENERAL_CHAT: 1400,
};

export interface GovernedExecutionResult {
  ok: true;
  result: AIProviderResult;
  governance: {
    reservationId: string;
    costMicroUsd: number;
    costSource: "actual" | "estimated" | "unknown";
    inputTokens: number;
    outputTokens: number;
  };
}

export interface GovernedExecutionError {
  ok: false;
  httpStatus: number;
  status: string;
  code: string;
  error: string;
  retryAfterSec?: number;
}

function estimateInputTokensUpperBound(task: AITask): number {
  const promptLen = (task.prompt || "").length;
  const sysLen = (task.systemInstruction || "").length;
  let ctxLen = 0;
  if (task.crmContext) {
    try {
      const s = typeof task.crmContext === "string" ? task.crmContext : JSON.stringify(task.crmContext);
      ctxLen = Math.min(s.length, 4000); // Mirrors provider context compression cap
    } catch {
      ctxLen = 1800;
    }
  }
  return Math.ceil((promptLen + sysLen + ctxLen) / 3) + 256;
}

function mapReserveReasonToIndonesian(reason: string): string {
  switch (reason) {
    case "USER_RPM_EXCEEDED":
      return "Batas permintaan AI per menit Anda tercapai. Mohon tunggu sebentar lalu coba lagi.";
    case "GLOBAL_RPM_EXCEEDED":
      return "Lalu lintas AI tim sedang padat (batas global per menit tercapai). Coba lagi dalam beberapa detik.";
    case "USER_DAILY_QUOTA_EXCEEDED":
      return "Kuota penggunaan AI harian Anda sudah habis. Kuota akan direset otomatis pukul 00:00 WIB.";
    case "GLOBAL_DAILY_QUOTA_EXCEEDED":
      return "Kuota AI harian global tim telah mencapai batas maksimal.";
    case "USER_MONTHLY_QUOTA_EXCEEDED":
      return "Kuota penggunaan AI bulanan Anda sudah habis. Hubungi Admin/Owner untuk penyesuaian.";
    case "GLOBAL_MONTHLY_QUOTA_EXCEEDED":
      return "Kuota AI bulanan global tim telah mencapai batas maksimal.";
    case "USER_CONCURRENCY_LIMIT":
      return "Masih ada permintaan AI Anda yang sedang diproses. Tunggu hingga selesai sebelum mengirim lagi.";
    case "GLOBAL_CONCURRENCY_LIMIT":
      return "Antrean pemrosesan AI tim sedang penuh. Silakan coba beberapa detik lagi.";
    case "GLOBAL_DAILY_SPEND_EXCEEDED":
      return "Batas anggaran biaya AI harian tim telah tercapai. Hubungi Owner untuk penyesuaian limit.";
    case "GLOBAL_MONTHLY_SPEND_EXCEEDED":
      return "Batas anggaran biaya AI bulanan tim telah tercapai. Hubungi Owner untuk penyesuaian limit.";
    default:
      return "Batas kuota penggunaan AI tercapai.";
  }
}

async function finalizeWithRetry(params: Parameters<typeof governanceStore.atomicFinalize>[0]): Promise<void> {
  const delays = [0, 150, 400];
  for (let i = 0; i < delays.length; i++) {
    if (delays[i] > 0) {
      await new Promise((resolve) => setTimeout(resolve, delays[i]));
    }
    try {
      await governanceStore.atomicFinalize(params);
      return;
    } catch (err: any) {
      if (i === delays.length - 1) {
        console.error(
          JSON.stringify({
            aiGovernanceAlert: true,
            event: "FINALIZE_FAILED_WILL_AUTO_RECOVER",
            reservationId: params.reservationId,
            targetState: params.targetState,
            error: err?.message || String(err),
          })
        );
      }
    }
  }
}

export class AiQuotaService {
  /**
   * Execute an AI request through the full atomic governance lifecycle:
   * Kill-switch check -> Input cap -> Worst-case spend calc -> Atomic Reserve ->
   * AbortController execution -> Atomic Finalize (actual/estimated/unknown) -> Usage Log.
   */
  public async executeGovernedTask(params: {
    session: ActiveAiSession;
    feature: AICapability | "WEBHOOK_EXTRACTION";
    task: AITask;
    req?: express.Request;
  }): Promise<GovernedExecutionResult | GovernedExecutionError> {
    const { session, feature, task, req } = params;

    if (!governanceStore.isConfigured()) {
      return {
        ok: false,
        httpStatus: 503,
        status: "SERVER_ERROR",
        code: "GOVERNANCE_NOT_CONFIGURED",
        error: "Penyimpanan AI Governance (Upstash Redis) belum dikonfigurasi pada server.",
      };
    }

    const startTime = Date.now();
    const buckets = getWibTimeBuckets(new Date(startTime));

    let globalCfg: GlobalAiGovernanceConfig;
    let userQuota: UserAiQuotaConfig;
    try {
      [globalCfg, userQuota] = await Promise.all([
        governanceStore.getGlobalConfig(),
        governanceStore.getUserQuota(session.userId, session.aiRole),
      ]);
    } catch {
      return {
        ok: false,
        httpStatus: 503,
        status: "SERVER_ERROR",
        code: "GOVERNANCE_STORE_UNAVAILABLE",
        error: "Server AI Governance sedang tidak dapat dijangkau (fail-closed).",
      };
    }

    // 1. Emergency Kill Switch
    if (globalCfg.emergencyKillSwitch) {
      return {
        ok: false,
        httpStatus: 503,
        status: "SERVER_ERROR",
        code: "EMERGENCY_KILL_SWITCH_ACTIVE",
        error: "Layanan AI sementara dinonaktifkan oleh Owner (Emergency Kill Switch aktif). Fitur CRM lain tetap normal.",
      };
    }

    // 2. Per-user AI enabled check
    if (!userQuota.enabled) {
      return {
        ok: false,
        httpStatus: 403,
        status: "AUTH_ERROR",
        code: "USER_AI_DISABLED",
        error: "Akses fitur AI untuk akun Anda sedang dinonaktifkan oleh Admin/Owner.",
      };
    }

    // 3. Input & Output token upper bounds
    const estimatedInputTokens = estimateInputTokensUpperBound(task);
    if (userQuota.maxInputTokens > 0 && estimatedInputTokens > userQuota.maxInputTokens) {
      return {
        ok: false,
        httpStatus: 400,
        status: "INVALID_REQUEST",
        code: "INPUT_TOKEN_LIMIT_EXCEEDED",
        error: `Ukuran prompt melebihi batas maksimum input Anda (${estimatedInputTokens} > ${userQuota.maxInputTokens} estimasi token).`,
      };
    }

    const featureDefaultOut = FEATURE_DEFAULT_MAX_OUTPUT_TOKENS[feature] || 1024;
    const effectiveMaxOutputTokens = Math.min(
      task.maxOutputTokens || featureDefaultOut,
      userQuota.maxOutputTokens > 0 ? userQuota.maxOutputTokens : featureDefaultOut
    );

    // 4. Compute worst-case spend reservation across active model chain
    const primaryModel = sanitizeGeminiModel(globalCfg.defaultPrimaryGeminiModel || DEFAULT_GEMINI_MODEL);
    const fallbackModel = sanitizeGeminiModel(globalCfg.defaultFallbackGeminiModel || FALLBACK_GEMINI_MODEL);
    const primaryMaxCost = computeCostMicroUsd(primaryModel, estimatedInputTokens, effectiveMaxOutputTokens);
    const fallbackMaxCost =
      primaryModel !== fallbackModel
        ? computeCostMicroUsd(fallbackModel, estimatedInputTokens, effectiveMaxOutputTokens)
        : 0;

    let allowFallback = task.allowFallback !== false && primaryModel !== fallbackModel;
    let maxReservedCostMicroUsd = allowFallback ? primaryMaxCost + fallbackMaxCost : primaryMaxCost;

    // If combined worst-case exceeds single-request ceiling, restrict to primary model only
    if (
      allowFallback &&
      globalCfg.maxSingleRequestCostMicroUsd > 0 &&
      maxReservedCostMicroUsd > globalCfg.maxSingleRequestCostMicroUsd &&
      primaryMaxCost <= globalCfg.maxSingleRequestCostMicroUsd
    ) {
      allowFallback = false;
      maxReservedCostMicroUsd = primaryMaxCost;
    }

    if (
      globalCfg.maxSingleRequestCostMicroUsd > 0 &&
      maxReservedCostMicroUsd > globalCfg.maxSingleRequestCostMicroUsd
    ) {
      return {
        ok: false,
        httpStatus: 400,
        status: "INVALID_REQUEST",
        code: "MAX_SINGLE_REQUEST_COST_EXCEEDED",
        error: "Estimasi biaya maksimum permintaan ini melampaui batas biaya per-request yang ditetapkan Owner.",
      };
    }

    // Conservative unknown cost applied if request aborts/times out after upstream dispatch
    const unknownRatio = Math.min(1, Math.max(0.1, Number(globalCfg.unknownCostFallbackRatio ?? 0.5)));
    const unknownCostMicroUsd = computeCostMicroUsd(
      primaryModel,
      estimatedInputTokens,
      Math.ceil(effectiveMaxOutputTokens * unknownRatio)
    );

    // 5. Compute safe timeout & lease duration (lease ALWAYS > timeout)
    const requestedTimeout = FEATURE_TIMEOUT_MS[feature] || 20_000;
    const effectiveTimeoutMs = Math.min(requestedTimeout, VERCEL_SAFE_MAX_TIMEOUT_MS);
    const leaseDurationMs = Math.min(effectiveTimeoutMs + 10_000, 35_000);

    const reservationId = `resv-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;

    // 6. Atomic Reserve in Upstash Redis
    let reserveRes;
    try {
      reserveRes = await governanceStore.atomicReserve({
        reservationId,
        userId: session.userId,
        nowMs: startTime,
        minuteBucket: buckets.minuteBucket,
        dayKey: buckets.dayKey,
        monthKey: buckets.monthKey,
        userRpmLimit: userQuota.rpmLimit,
        globalRpmLimit: globalCfg.globalRpmLimit,
        userDailyLimit: userQuota.dailyLimit,
        globalDailyLimit: globalCfg.globalDailyRequestLimit,
        userMonthlyLimit: userQuota.monthlyLimit,
        globalMonthlyLimit: globalCfg.globalMonthlyRequestLimit,
        userMaxConcurrent: userQuota.maxConcurrent,
        globalMaxConcurrent: globalCfg.globalMaxConcurrent,
        globalDailySpendLimitMicroUsd: globalCfg.globalDailySpendLimitMicroUsd,
        globalMonthlySpendLimitMicroUsd: globalCfg.globalMonthlySpendLimitMicroUsd,
        maxReservedCostMicroUsd,
        unknownCostMicroUsd,
        leaseDurationMs,
      });
    } catch {
      return {
        ok: false,
        httpStatus: 503,
        status: "SERVER_ERROR",
        code: "GOVERNANCE_STORE_UNAVAILABLE",
        error: "Gagal melakukan reservasi kuota AI (server governance tidak dapat dijangkau).",
      };
    }

    if (!reserveRes.allowed) {
      // Log blocked attempt (non-blocking)
      governanceStore
        .appendUsageLog({
          id: `use-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          timestamp: new Date().toISOString(),
          userId: session.userId,
          userName: session.displayName,
          aiRole: session.aiRole,
          feature,
          provider: "governance",
          model: primaryModel,
          status: "blocked",
          inputTokens: 0,
          outputTokens: 0,
          costMicroUsd: 0,
          costSource: "actual",
          durationMs: Date.now() - startTime,
          fallbackUsed: false,
          errorCode: reserveRes.reason,
        })
        .catch(() => {});

      return {
        ok: false,
        httpStatus: 429,
        status: "RATE_LIMITED",
        code: reserveRes.reason || "QUOTA_EXCEEDED",
        error: mapReserveReasonToIndonesian(reserveRes.reason || "QUOTA_EXCEEDED"),
        retryAfterSec: reserveRes.retryAfterSec,
      };
    }

    // 7. Prepare real AbortController + client-disconnect hook + optional lease heartbeat
    const controller = new AbortController();
    const deadlineMs = Date.now() + effectiveTimeoutMs;
    const timeoutHandle = setTimeout(() => controller.abort(), effectiveTimeoutMs);
    const onClientClose = () => {
      if (!controller.signal.aborted) {
        controller.abort();
      }
    };
    req?.on("close", onClientClose);

    // Heartbeat renewal (relevant for non-Vercel container runtimes; harmless no-op if request finishes <10s)
    const heartbeatHandle = setInterval(() => {
      governanceStore.renewReservationLease(reservationId, session.userId, Date.now() + 15_000).catch(() => {});
    }, 10_000);

    try {
      // Mark reservation as DISPATCHED right before hitting upstream SDK
      await governanceStore.markReservationDispatched(reservationId).catch(() => {});

      const result = await aiRouter.executeTask({
        ...task,
        operation: feature === "WEBHOOK_EXTRACTION" ? "CRM_ANALYSIS" : feature,
        maxOutputTokens: effectiveMaxOutputTokens,
        signal: controller.signal,
        deadlineMs,
        allowFallback,
        preferredGeminiModel: primaryModel,
        fallbackGeminiModel: fallbackModel,
      });

      const inTokens = result.usage?.inputTokens ?? estimatedInputTokens;
      const outTokens = result.usage?.outputTokens ?? Math.ceil((result.text || "").length / 3.5);
      const costSource: "actual" | "estimated" = result.usage?.source === "actual" ? "actual" : "estimated";
      const settledCostMicroUsd = result.cached ? 0 : computeCostMicroUsd(result.model, inTokens, outTokens);

      await finalizeWithRetry({
        reservationId,
        targetState: "COMMITTED",
        settledCostMicroUsd,
        costBucket: costSource,
        inputTokens: inTokens,
        outputTokens: outTokens,
        refundDailyMonthly: false,
      });

      governanceStore
        .appendUsageLog({
          id: `use-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          timestamp: new Date().toISOString(),
          userId: session.userId,
          userName: session.displayName,
          aiRole: session.aiRole,
          feature,
          provider: result.provider,
          model: result.model,
          status: "success",
          inputTokens: inTokens,
          outputTokens: outTokens,
          costMicroUsd: settledCostMicroUsd,
          costSource,
          durationMs: Date.now() - startTime,
          fallbackUsed: Boolean(result.fallbackUsed),
        })
        .catch(() => {});

      return {
        ok: true,
        result,
        governance: {
          reservationId,
          costMicroUsd: settledCostMicroUsd,
          costSource,
          inputTokens: inTokens,
          outputTokens: outTokens,
        },
      };
    } catch (err: any) {
      const isAmbiguousAbort = Boolean(err?.aborted || controller.signal.aborted || err?.category === "TIMEOUT");
      const settledCost = isAmbiguousAbort ? unknownCostMicroUsd : 0;

      await finalizeWithRetry({
        reservationId,
        targetState: isAmbiguousAbort ? "REFUNDED_WITH_UNKNOWN" : "REFUNDED",
        settledCostMicroUsd: settledCost,
        costBucket: isAmbiguousAbort ? "unknown" : "none",
        inputTokens: 0,
        outputTokens: 0,
        refundDailyMonthly: true, // Fair quota refund when user got no answer (RPM remains counted)
      });

      governanceStore
        .appendUsageLog({
          id: `use-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          timestamp: new Date().toISOString(),
          userId: session.userId,
          userName: session.displayName,
          aiRole: session.aiRole,
          feature,
          provider: err?.provider || "gemini",
          model: primaryModel,
          status: isAmbiguousAbort ? "aborted" : "failed",
          inputTokens: 0,
          outputTokens: 0,
          costMicroUsd: settledCost,
          costSource: isAmbiguousAbort ? "unknown" : "actual",
          durationMs: Date.now() - startTime,
          fallbackUsed: false,
          errorCode: err?.category || "PROVIDER_ERROR",
        })
        .catch(() => {});

      return {
        ok: false,
        httpStatus: isAmbiguousAbort ? 504 : err?.category === "RATE_LIMIT" ? 429 : 502,
        status: err?.category || (isAmbiguousAbort ? "TIMEOUT" : "ERROR"),
        code: err?.category || "AI_EXECUTION_FAILED",
        error: err?.message || "Gagal memproses permintaan AI.",
      };
    } finally {
      clearTimeout(timeoutHandle);
      clearInterval(heartbeatHandle);
      req?.off("close", onClientClose);
    }
  }
}

export const aiQuotaService = new AiQuotaService();
