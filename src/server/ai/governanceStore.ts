import crypto from "crypto";
import { DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL } from "./config";

export interface GlobalAiGovernanceConfig {
  emergencyKillSwitch: boolean;
  globalRpmLimit: number;
  globalDailyRequestLimit: number;
  globalMonthlyRequestLimit: number;
  globalMaxConcurrent: number;
  globalDailySpendLimitMicroUsd: number;
  globalMonthlySpendLimitMicroUsd: number;
  maxSingleRequestCostMicroUsd: number;
  unknownCostFallbackRatio: number; // e.g., 0.5 for output portion on ambiguous timeout/abort
  defaultPrimaryGeminiModel: string;
  defaultFallbackGeminiModel: string;
  webhookSystemDailyLimit: number;
  webhookSystemRpmLimit: number;
  updatedAt: string;
  updatedBy: string;
}

export interface UserAiQuotaConfig {
  userId: string;
  enabled: boolean;
  rpmLimit: number;
  dailyLimit: number;
  monthlyLimit: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  maxConcurrent: number;
  updatedAt: string;
  updatedBy: string;
}

export interface UsageLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  aiRole: string;
  feature: string;
  provider: string;
  model: string;
  status: "success" | "failed" | "aborted" | "blocked";
  inputTokens: number;
  outputTokens: number;
  costMicroUsd: number;
  costSource: "actual" | "estimated" | "unknown";
  durationMs: number;
  fallbackUsed: boolean;
  errorCode?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorRole: string;
  action: string;
  targetId: string;
  summary: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  prevHash: string;
  entryHash: string;
}

export interface ReserveParams {
  reservationId: string;
  userId: string;
  nowMs: number;
  minuteBucket: string;
  dayKey: string;
  monthKey: string;
  userRpmLimit: number;
  globalRpmLimit: number;
  userDailyLimit: number;
  globalDailyLimit: number;
  userMonthlyLimit: number;
  globalMonthlyLimit: number;
  userMaxConcurrent: number;
  globalMaxConcurrent: number;
  globalDailySpendLimitMicroUsd: number;
  globalMonthlySpendLimitMicroUsd: number;
  maxReservedCostMicroUsd: number;
  unknownCostMicroUsd: number;
  leaseDurationMs: number;
}

export interface ReserveResult {
  allowed: boolean;
  reason?: string;
  retryAfterSec?: number;
  reconciledCount: number;
}

export interface FinalizeParams {
  reservationId: string;
  targetState: "COMMITTED" | "REFUNDED" | "REFUNDED_WITH_UNKNOWN";
  settledCostMicroUsd: number;
  costBucket: "actual" | "estimated" | "unknown" | "none";
  inputTokens: number;
  outputTokens: number;
  refundDailyMonthly: boolean;
}

export const DEFAULT_GLOBAL_CONFIG: GlobalAiGovernanceConfig = {
  emergencyKillSwitch: false,
  globalRpmLimit: 60,
  globalDailyRequestLimit: 2000,
  globalMonthlyRequestLimit: 40000,
  globalMaxConcurrent: 10,
  globalDailySpendLimitMicroUsd: 5_000_000, // $5.00/day
  globalMonthlySpendLimitMicroUsd: 50_000_000, // $50.00/month
  maxSingleRequestCostMicroUsd: 250_000, // $0.25 max single request
  unknownCostFallbackRatio: 0.5,
  defaultPrimaryGeminiModel: DEFAULT_GEMINI_MODEL,
  defaultFallbackGeminiModel: FALLBACK_GEMINI_MODEL,
  webhookSystemDailyLimit: 500,
  webhookSystemRpmLimit: 15,
  updatedAt: new Date(0).toISOString(),
  updatedBy: "system-default",
};

export function createDefaultUserQuota(userId: string, aiRole: string): UserAiQuotaConfig {
  const isPrivileged = aiRole === "owner" || aiRole === "admin";
  return {
    userId,
    enabled: aiRole !== "viewer",
    rpmLimit: isPrivileged ? 20 : 8,
    dailyLimit: isPrivileged ? 300 : 80,
    monthlyLimit: isPrivileged ? 5000 : 1500,
    maxInputTokens: isPrivileged ? 16000 : 8000,
    maxOutputTokens: isPrivileged ? 2048 : 1200,
    maxConcurrent: isPrivileged ? 4 : 2,
    updatedAt: new Date().toISOString(),
    updatedBy: "system-default",
  };
}

/**
 * Returns Asia/Jakarta (WIB, UTC+7) time buckets so daily/monthly quota resets align with WIB midnight.
 */
export function getWibTimeBuckets(now = new Date()): {
  minuteBucket: string;
  dayKey: string;
  monthKey: string;
  nextDailyResetIso: string;
  nextMonthlyResetIso: string;
} {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibDate = new Date(now.getTime() + wibOffsetMs);
  const year = wibDate.getUTCFullYear();
  const month = String(wibDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(wibDate.getUTCDate()).padStart(2, "0");
  const hour = String(wibDate.getUTCHours()).padStart(2, "0");
  const minute = String(wibDate.getUTCMinutes()).padStart(2, "0");

  const nextDayUtcMs = Date.UTC(year, wibDate.getUTCMonth(), wibDate.getUTCDate() + 1, 0, 0, 0) - wibOffsetMs;
  const nextMonthUtcMs = Date.UTC(year, wibDate.getUTCMonth() + 1, 1, 0, 0, 0) - wibOffsetMs;

  return {
    minuteBucket: `${year}${month}${day}${hour}${minute}`,
    dayKey: `${year}-${month}-${day}`,
    monthKey: `${year}-${month}`,
    nextDailyResetIso: new Date(nextDayUtcMs).toISOString(),
    nextMonthlyResetIso: new Date(nextMonthUtcMs).toISOString(),
  };
}

// ======================== ATOMIC REDIS LUA SCRIPTS ========================

const RECONCILE_HELPER_LUA = `
local function reconcile_expired(nowMs, maxItems)
  local expired = redis.call('ZRANGEBYSCORE', 'ai:resv_index', '-inf', nowMs, 'LIMIT', 0, maxItems)
  local recovered = 0
  for _, rid in ipairs(expired) do
    local rKey = 'ai:resv:' .. rid
    local state = redis.call('HGET', rKey, 'state')
    if state == 'RESERVED' then
      local uid = redis.call('HGET', rKey, 'userId') or ''
      local dayKey = redis.call('HGET', rKey, 'dayKey') or ''
      local monthKey = redis.call('HGET', rKey, 'monthKey') or ''
      local phase = redis.call('HGET', rKey, 'phase') or 'PRE_DISPATCH'
      local resvCost = tonumber(redis.call('HGET', rKey, 'reservedCostMicroUsd') or '0')
      local unkCost = tonumber(redis.call('HGET', rKey, 'unknownCostMicroUsd') or '0')

      redis.call('HSET', rKey, 'state', 'RECOVERED_EXPIRED', 'recoveredAtMs', tostring(nowMs))
      redis.call('ZREM', 'ai:conc:global', rid)
      if uid ~= '' then
        redis.call('ZREM', 'ai:conc:user:' .. uid, rid)
      end

      if dayKey ~= '' and resvCost > 0 then
        local dResvKey = 'ai:spend_resv:g:d:' .. dayKey
        local curD = tonumber(redis.call('GET', dResvKey) or '0')
        local nextD = math.max(0, curD - resvCost)
        redis.call('SET', dResvKey, tostring(nextD), 'EX', 172800)
      end
      if monthKey ~= '' and resvCost > 0 then
        local mResvKey = 'ai:spend_resv:g:m:' .. monthKey
        local curM = tonumber(redis.call('GET', mResvKey) or '0')
        local nextM = math.max(0, curM - resvCost)
        redis.call('SET', mResvKey, tostring(nextM), 'EX', 3456000)
      end

      if phase == 'DISPATCHED' and unkCost > 0 then
        if dayKey ~= '' then
          redis.call('HINCRBY', 'ai:spend:g:d:' .. dayKey, 'unknown', unkCost)
          redis.call('EXPIRE', 'ai:spend:g:d:' .. dayKey, 172800)
        end
        if monthKey ~= '' then
          redis.call('HINCRBY', 'ai:spend:g:m:' .. monthKey, 'unknown', unkCost)
          redis.call('EXPIRE', 'ai:spend:g:m:' .. monthKey, 3456000)
        end
      end

      -- Fair quota refund for user daily/monthly count on crash/ambiguous timeout (RPM remains counted)
      if uid ~= '' and dayKey ~= '' then
        local udKey = 'ai:cnt:u:' .. uid .. ':d:' .. dayKey
        local curUD = tonumber(redis.call('GET', udKey) or '0')
        if curUD > 0 then redis.call('DECR', udKey) end
        local gdKey = 'ai:cnt:g:d:' .. dayKey
        local curGD = tonumber(redis.call('GET', gdKey) or '0')
        if curGD > 0 then redis.call('DECR', gdKey) end
      end
      if uid ~= '' and monthKey ~= '' then
        local umKey = 'ai:cnt:u:' .. uid .. ':m:' .. monthKey
        local curUM = tonumber(redis.call('GET', umKey) or '0')
        if curUM > 0 then redis.call('DECR', umKey) end
        local gmKey = 'ai:cnt:g:m:' .. monthKey
        local curGM = tonumber(redis.call('GET', gmKey) or '0')
        if curGM > 0 then redis.call('DECR', gmKey) end
      end

      recovered = recovered + 1
    end
    redis.call('ZREM', 'ai:resv_index', rid)
  end
  return recovered
end
`;

const ATOMIC_RESERVE_LUA = `
${RECONCILE_HELPER_LUA}

local nowMs = tonumber(ARGV[1])
local resvId = ARGV[2]
local uid = ARGV[3]
local minBucket = ARGV[4]
local dayKey = ARGV[5]
local monthKey = ARGV[6]
local userRpmLimit = tonumber(ARGV[7])
local globalRpmLimit = tonumber(ARGV[8])
local userDailyLimit = tonumber(ARGV[9])
local globalDailyLimit = tonumber(ARGV[10])
local userMonthlyLimit = tonumber(ARGV[11])
local globalMonthlyLimit = tonumber(ARGV[12])
local userMaxConc = tonumber(ARGV[13])
local globalMaxConc = tonumber(ARGV[14])
local globalDailySpendLimit = tonumber(ARGV[15])
local globalMonthlySpendLimit = tonumber(ARGV[16])
local maxReservedCost = tonumber(ARGV[17])
local unknownCost = tonumber(ARGV[18])
local leaseDurationMs = tonumber(ARGV[19])

-- Step 1: Bounded opportunistic recovery of expired leases (max 10 items)
local recovered = reconcile_expired(nowMs, 10)

-- Step 2: Clean expired concurrency members
local uConcKey = 'ai:conc:user:' .. uid
local gConcKey = 'ai:conc:global'
redis.call('ZREMRANGEBYSCORE', uConcKey, '-inf', nowMs)
redis.call('ZREMRANGEBYSCORE', gConcKey, '-inf', nowMs)

-- Step 3: Check RPM limits
local uRpmKey = 'ai:rpm:u:' .. uid .. ':' .. minBucket
local gRpmKey = 'ai:rpm:g:' .. minBucket
local uRpm = tonumber(redis.call('GET', uRpmKey) or '0')
if userRpmLimit > 0 and uRpm >= userRpmLimit then
  return {0, 'USER_RPM_EXCEEDED', 60, recovered}
end
local gRpm = tonumber(redis.call('GET', gRpmKey) or '0')
if globalRpmLimit > 0 and gRpm >= globalRpmLimit then
  return {0, 'GLOBAL_RPM_EXCEEDED', 60, recovered}
end

-- Step 4: Check Daily & Monthly Request Quotas
local uDayKey = 'ai:cnt:u:' .. uid .. ':d:' .. dayKey
local gDayKey = 'ai:cnt:g:d:' .. dayKey
local uMonthKey = 'ai:cnt:u:' .. uid .. ':m:' .. monthKey
local gMonthKey = 'ai:cnt:g:m:' .. monthKey

if userDailyLimit > 0 and tonumber(redis.call('GET', uDayKey) or '0') >= userDailyLimit then
  return {0, 'USER_DAILY_QUOTA_EXCEEDED', 3600, recovered}
end
if globalDailyLimit > 0 and tonumber(redis.call('GET', gDayKey) or '0') >= globalDailyLimit then
  return {0, 'GLOBAL_DAILY_QUOTA_EXCEEDED', 3600, recovered}
end
if userMonthlyLimit > 0 and tonumber(redis.call('GET', uMonthKey) or '0') >= userMonthlyLimit then
  return {0, 'USER_MONTHLY_QUOTA_EXCEEDED', 86400, recovered}
end
if globalMonthlyLimit > 0 and tonumber(redis.call('GET', gMonthKey) or '0') >= globalMonthlyLimit then
  return {0, 'GLOBAL_MONTHLY_QUOTA_EXCEEDED', 86400, recovered}
end

-- Step 5: Check Concurrency Limits
if userMaxConc > 0 and redis.call('ZCARD', uConcKey) >= userMaxConc then
  return {0, 'USER_CONCURRENCY_LIMIT', 5, recovered}
end
if globalMaxConc > 0 and redis.call('ZCARD', gConcKey) >= globalMaxConc then
  return {0, 'GLOBAL_CONCURRENCY_LIMIT', 5, recovered}
end

-- Step 6: Atomic Worst-Case Global Spend Reservation Check (committed + reserved + maxReservedCost <= limit)
local dSpendKey = 'ai:spend:g:d:' .. dayKey
local mSpendKey = 'ai:spend:g:m:' .. monthKey
local dResvKey = 'ai:spend_resv:g:d:' .. dayKey
local mResvKey = 'ai:spend_resv:g:m:' .. monthKey

local dCommitted = tonumber(redis.call('HGET', dSpendKey, 'actual') or '0')
  + tonumber(redis.call('HGET', dSpendKey, 'estimated') or '0')
  + tonumber(redis.call('HGET', dSpendKey, 'unknown') or '0')
local dReserved = tonumber(redis.call('GET', dResvKey) or '0')
if globalDailySpendLimit > 0 and (dCommitted + dReserved + maxReservedCost) > globalDailySpendLimit then
  return {0, 'GLOBAL_DAILY_SPEND_EXCEEDED', 3600, recovered}
end

local mCommitted = tonumber(redis.call('HGET', mSpendKey, 'actual') or '0')
  + tonumber(redis.call('HGET', mSpendKey, 'estimated') or '0')
  + tonumber(redis.call('HGET', mSpendKey, 'unknown') or '0')
local mReserved = tonumber(redis.call('GET', mResvKey) or '0')
if globalMonthlySpendLimit > 0 and (mCommitted + mReserved + maxReservedCost) > globalMonthlySpendLimit then
  return {0, 'GLOBAL_MONTHLY_SPEND_EXCEEDED', 86400, recovered}
end

-- Step 7: Commit Atomic Reservation
redis.call('INCR', uRpmKey)
redis.call('EXPIRE', uRpmKey, 120)
redis.call('INCR', gRpmKey)
redis.call('EXPIRE', gRpmKey, 120)

redis.call('INCR', uDayKey)
redis.call('EXPIRE', uDayKey, 172800)
redis.call('INCR', gDayKey)
redis.call('EXPIRE', gDayKey, 172800)

redis.call('INCR', uMonthKey)
redis.call('EXPIRE', uMonthKey, 3456000)
redis.call('INCR', gMonthKey)
redis.call('EXPIRE', gMonthKey, 3456000)

local expiresAtMs = nowMs + leaseDurationMs
redis.call('ZADD', uConcKey, expiresAtMs, resvId)
redis.call('EXPIRE', uConcKey, 300)
redis.call('ZADD', gConcKey, expiresAtMs, resvId)
redis.call('EXPIRE', gConcKey, 300)

redis.call('INCRBY', dResvKey, maxReservedCost)
redis.call('EXPIRE', dResvKey, 172800)
redis.call('INCRBY', mResvKey, maxReservedCost)
redis.call('EXPIRE', mResvKey, 3456000)

local rKey = 'ai:resv:' .. resvId
redis.call('HSET', rKey,
  'state', 'RESERVED',
  'phase', 'PRE_DISPATCH',
  'userId', uid,
  'dayKey', dayKey,
  'monthKey', monthKey,
  'reservedCostMicroUsd', tostring(maxReservedCost),
  'unknownCostMicroUsd', tostring(unknownCost),
  'createdAtMs', tostring(nowMs),
  'expiresAtMs', tostring(expiresAtMs)
)
redis.call('EXPIRE', rKey, 86400)

redis.call('ZADD', 'ai:resv_index', expiresAtMs, resvId)
redis.call('EXPIRE', 'ai:resv_index', 86400)

return {1, 'OK', 0, recovered}
`;

const ATOMIC_FINALIZE_LUA = `
local resvId = ARGV[1]
local targetState = ARGV[2]
local settledCost = tonumber(ARGV[3])
local costBucket = ARGV[4]
local inTokens = tonumber(ARGV[5])
local outTokens = tonumber(ARGV[6])
local refundQuota = tonumber(ARGV[7])
local nowMs = tonumber(ARGV[8])

local rKey = 'ai:resv:' .. resvId
local currentState = redis.call('HGET', rKey, 'state')
if currentState ~= 'RESERVED' then
  -- Idempotent guard: already finalized or recovered
  return {0, currentState or 'MISSING'}
end

local uid = redis.call('HGET', rKey, 'userId') or ''
local dayKey = redis.call('HGET', rKey, 'dayKey') or ''
local monthKey = redis.call('HGET', rKey, 'monthKey') or ''
local resvCost = tonumber(redis.call('HGET', rKey, 'reservedCostMicroUsd') or '0')

redis.call('HSET', rKey,
  'state', targetState,
  'settledCostMicroUsd', tostring(settledCost),
  'costBucket', costBucket,
  'finalizedAtMs', tostring(nowMs)
)

-- Release concurrency slots & expiry index
redis.call('ZREM', 'ai:conc:global', resvId)
if uid ~= '' then
  redis.call('ZREM', 'ai:conc:user:' .. uid, resvId)
end
redis.call('ZREM', 'ai:resv_index', resvId)

-- Release reserved spend (clamped >= 0)
if dayKey ~= '' and resvCost > 0 then
  local dResvKey = 'ai:spend_resv:g:d:' .. dayKey
  local curD = tonumber(redis.call('GET', dResvKey) or '0')
  redis.call('SET', dResvKey, tostring(math.max(0, curD - resvCost)), 'EX', 172800)
end
if monthKey ~= '' and resvCost > 0 then
  local mResvKey = 'ai:spend_resv:g:m:' .. monthKey
  local curM = tonumber(redis.call('GET', mResvKey) or '0')
  redis.call('SET', mResvKey, tostring(math.max(0, curM - resvCost)), 'EX', 3456000)
end

-- Commit settled spend into explicit bucket (actual | estimated | unknown)
if settledCost > 0 and (costBucket == 'actual' or costBucket == 'estimated' or costBucket == 'unknown') then
  if dayKey ~= '' then
    local dSpendKey = 'ai:spend:g:d:' .. dayKey
    redis.call('HINCRBY', dSpendKey, costBucket, settledCost)
    redis.call('EXPIRE', dSpendKey, 172800)
  end
  if monthKey ~= '' then
    local mSpendKey = 'ai:spend:g:m:' .. monthKey
    redis.call('HINCRBY', mSpendKey, costBucket, settledCost)
    redis.call('EXPIRE', mSpendKey, 3456000)
  end
end

-- Record token usage counters
if uid ~= '' and (inTokens > 0 or outTokens > 0) then
  if dayKey ~= '' then
    local tdKey = 'ai:tok:u:' .. uid .. ':d:' .. dayKey
    if inTokens > 0 then redis.call('HINCRBY', tdKey, 'in', inTokens) end
    if outTokens > 0 then redis.call('HINCRBY', tdKey, 'out', outTokens) end
    redis.call('EXPIRE', tdKey, 172800)
  end
  if monthKey ~= '' then
    local tmKey = 'ai:tok:u:' .. uid .. ':m:' .. monthKey
    if inTokens > 0 then redis.call('HINCRBY', tmKey, 'in', inTokens) end
    if outTokens > 0 then redis.call('HINCRBY', tmKey, 'out', outTokens) end
    redis.call('EXPIRE', tmKey, 3456000)
  end
end

-- Optional fair daily/monthly request quota refund (RPM stays recorded)
if refundQuota == 1 and uid ~= '' then
  if dayKey ~= '' then
    local udKey = 'ai:cnt:u:' .. uid .. ':d:' .. dayKey
    if tonumber(redis.call('GET', udKey) or '0') > 0 then redis.call('DECR', udKey) end
    local gdKey = 'ai:cnt:g:d:' .. dayKey
    if tonumber(redis.call('GET', gdKey) or '0') > 0 then redis.call('DECR', gdKey) end
  end
  if monthKey ~= '' then
    local umKey = 'ai:cnt:u:' .. uid .. ':m:' .. monthKey
    if tonumber(redis.call('GET', umKey) or '0') > 0 then redis.call('DECR', umKey) end
    local gmKey = 'ai:cnt:g:m:' .. monthKey
    if tonumber(redis.call('GET', gmKey) or '0') > 0 then redis.call('DECR', gmKey) end
  end
end

return {1, targetState}
`;

const RECONCILE_ONLY_LUA = `
${RECONCILE_HELPER_LUA}
return reconcile_expired(tonumber(ARGV[1]), tonumber(ARGV[2]))
`;

const RENEW_LEASE_LUA = `
local resvId = ARGV[1]
local uid = ARGV[2]
local newExpiresAtMs = tonumber(ARGV[3])
local rKey = 'ai:resv:' .. resvId
if redis.call('HGET', rKey, 'state') ~= 'RESERVED' then
  return 0
end
redis.call('HSET', rKey, 'expiresAtMs', tostring(newExpiresAtMs))
redis.call('ZADD', 'ai:conc:global', newExpiresAtMs, resvId)
redis.call('ZADD', 'ai:conc:user:' .. uid, newExpiresAtMs, resvId)
redis.call('ZADD', 'ai:resv_index', newExpiresAtMs, resvId)
return 1
`;

// ======================== UPSTASH REST CLIENT ========================

export class GovernanceStore {
  private getCredentials(): { url: string; token: string } | null {
    const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").trim().replace(/\/+$/, "");
    const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "").trim();
    if (!url || !token) return null;
    return { url, token };
  }

  public isConfigured(): boolean {
    return this.getCredentials() !== null;
  }

  public async command<T = any>(args: Array<string | number>, timeoutMs = 2500): Promise<T> {
    const creds = this.getCredentials();
    if (!creds) {
      throw new Error("GOVERNANCE_STORE_NOT_CONFIGURED: UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN belum diatur.");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(creds.url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(args),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        throw new Error(`Upstash Redis HTTP ${response.status}: ${errBody.slice(0, 160)}`);
      }

      const data: any = await response.json();
      if (data?.error) {
        throw new Error(`Upstash Redis error: ${data.error}`);
      }
      return data.result as T;
    } finally {
      clearTimeout(timer);
    }
  }

  public async pipeline(commands: Array<Array<string | number>>, timeoutMs = 2500): Promise<Array<{ result?: any; error?: string }>> {
    const creds = this.getCredentials();
    if (!creds) {
      throw new Error("GOVERNANCE_STORE_NOT_CONFIGURED: UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN belum diatur.");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${creds.url}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(commands),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        throw new Error(`Upstash Redis Pipeline HTTP ${response.status}: ${errBody.slice(0, 160)}`);
      }

      return (await response.json()) as Array<{ result?: any; error?: string }>;
    } finally {
      clearTimeout(timer);
    }
  }

  public async ping(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
    const start = Date.now();
    try {
      const res = await this.command<string>(["PING"], 2000);
      return { ok: res === "PONG", latencyMs: Date.now() - start };
    } catch (err: any) {
      return { ok: false, latencyMs: Date.now() - start, error: err?.message || "Redis unreachable" };
    }
  }

  // ---- Atomic Quota & Spend Operations ----

  public async atomicReserve(params: ReserveParams): Promise<ReserveResult> {
    const raw = await this.command<Array<any>>([
      "EVAL",
      ATOMIC_RESERVE_LUA,
      0,
      params.nowMs,
      params.reservationId,
      params.userId,
      params.minuteBucket,
      params.dayKey,
      params.monthKey,
      params.userRpmLimit,
      params.globalRpmLimit,
      params.userDailyLimit,
      params.globalDailyLimit,
      params.userMonthlyLimit,
      params.globalMonthlyLimit,
      params.userMaxConcurrent,
      params.globalMaxConcurrent,
      params.globalDailySpendLimitMicroUsd,
      params.globalMonthlySpendLimitMicroUsd,
      params.maxReservedCostMicroUsd,
      params.unknownCostMicroUsd,
      params.leaseDurationMs,
    ]);

    const ok = Number(raw?.[0]) === 1;
    return {
      allowed: ok,
      reason: ok ? undefined : String(raw?.[1] || "QUOTA_EXCEEDED"),
      retryAfterSec: Number(raw?.[2] || 0) || undefined,
      reconciledCount: Number(raw?.[3] || 0),
    };
  }

  public async markReservationDispatched(reservationId: string): Promise<void> {
    await this.command(["HSET", `ai:resv:${reservationId}`, "phase", "DISPATCHED"]);
  }

  public async renewReservationLease(reservationId: string, userId: string, newExpiresAtMs: number): Promise<boolean> {
    const res = await this.command<number>([
      "EVAL",
      RENEW_LEASE_LUA,
      0,
      reservationId,
      userId,
      newExpiresAtMs,
    ]);
    return Number(res) === 1;
  }

  public async atomicFinalize(params: FinalizeParams): Promise<{ finalized: boolean; state: string }> {
    const raw = await this.command<Array<any>>([
      "EVAL",
      ATOMIC_FINALIZE_LUA,
      0,
      params.reservationId,
      params.targetState,
      Math.max(0, Math.ceil(params.settledCostMicroUsd)),
      params.costBucket,
      Math.max(0, Math.ceil(params.inputTokens)),
      Math.max(0, Math.ceil(params.outputTokens)),
      params.refundDailyMonthly ? 1 : 0,
      Date.now(),
    ]);
    return {
      finalized: Number(raw?.[0]) === 1,
      state: String(raw?.[1] || "UNKNOWN"),
    };
  }

  public async reconcileExpiredReservations(maxItems = 25): Promise<number> {
    const count = await this.command<number>([
      "EVAL",
      RECONCILE_ONLY_LUA,
      0,
      Date.now(),
      maxItems,
    ]);
    return Number(count || 0);
  }

  // ---- Global Config & Per-User Quota Config ----

  public async getGlobalConfig(): Promise<GlobalAiGovernanceConfig> {
    const raw = await this.command<string | null>(["GET", "ai:config:global"]);
    if (!raw) return { ...DEFAULT_GLOBAL_CONFIG };
    try {
      return { ...DEFAULT_GLOBAL_CONFIG, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_GLOBAL_CONFIG };
    }
  }

  public async saveGlobalConfig(config: GlobalAiGovernanceConfig): Promise<void> {
    await this.command(["SET", "ai:config:global", JSON.stringify(config)]);
  }

  public async getUserQuota(userId: string, aiRole = "sales"): Promise<UserAiQuotaConfig> {
    const raw = await this.command<string | null>(["GET", `ai:quota:${userId}`]);
    if (!raw) return createDefaultUserQuota(userId, aiRole);
    try {
      return { ...createDefaultUserQuota(userId, aiRole), ...JSON.parse(raw), userId };
    } catch {
      return createDefaultUserQuota(userId, aiRole);
    }
  }

  public async saveUserQuota(quota: UserAiQuotaConfig): Promise<void> {
    await this.command(["SET", `ai:quota:${quota.userId}`, JSON.stringify(quota)]);
  }

  // ---- Usage & Spend Snapshots ----

  public async getGlobalSpendSnapshot(dayKey: string, monthKey: string): Promise<{
    daily: { actual: number; estimated: number; unknown: number; reserved: number; totalCommitted: number };
    monthly: { actual: number; estimated: number; unknown: number; reserved: number; totalCommitted: number };
    requests: { daily: number; monthly: number; activeConcurrent: number };
  }> {
    const results = await this.pipeline([
      ["HGETALL", `ai:spend:g:d:${dayKey}`],
      ["HGETALL", `ai:spend:g:m:${monthKey}`],
      ["GET", `ai:spend_resv:g:d:${dayKey}`],
      ["GET", `ai:spend_resv:g:m:${monthKey}`],
      ["GET", `ai:cnt:g:d:${dayKey}`],
      ["GET", `ai:cnt:g:m:${monthKey}`],
      ["ZCARD", "ai:conc:global"],
    ]);

    const parseHash = (arr: any): Record<string, number> => {
      const out: Record<string, number> = {};
      if (Array.isArray(arr)) {
        for (let i = 0; i < arr.length; i += 2) {
          out[String(arr[i])] = Number(arr[i + 1] || 0);
        }
      }
      return out;
    };

    const dHash = parseHash(results[0]?.result);
    const mHash = parseHash(results[1]?.result);
    const dActual = dHash.actual || 0;
    const dEst = dHash.estimated || 0;
    const dUnk = dHash.unknown || 0;
    const mActual = mHash.actual || 0;
    const mEst = mHash.estimated || 0;
    const mUnk = mHash.unknown || 0;

    return {
      daily: {
        actual: dActual,
        estimated: dEst,
        unknown: dUnk,
        reserved: Number(results[2]?.result || 0),
        totalCommitted: dActual + dEst + dUnk,
      },
      monthly: {
        actual: mActual,
        estimated: mEst,
        unknown: mUnk,
        reserved: Number(results[3]?.result || 0),
        totalCommitted: mActual + mEst + mUnk,
      },
      requests: {
        daily: Number(results[4]?.result || 0),
        monthly: Number(results[5]?.result || 0),
        activeConcurrent: Number(results[6]?.result || 0),
      },
    };
  }

  public async getUserUsageSnapshot(userId: string, dayKey: string, monthKey: string, minuteBucket: string): Promise<{
    rpmUsed: number;
    dailyUsed: number;
    monthlyUsed: number;
    activeConcurrent: number;
    dailyInputTokens: number;
    dailyOutputTokens: number;
    monthlyInputTokens: number;
    monthlyOutputTokens: number;
  }> {
    const results = await this.pipeline([
      ["GET", `ai:rpm:u:${userId}:${minuteBucket}`],
      ["GET", `ai:cnt:u:${userId}:d:${dayKey}`],
      ["GET", `ai:cnt:u:${userId}:m:${monthKey}`],
      ["ZCARD", `ai:conc:user:${userId}`],
      ["HGETALL", `ai:tok:u:${userId}:d:${dayKey}`],
      ["HGETALL", `ai:tok:u:${userId}:m:${monthKey}`],
    ]);

    const parseHash = (arr: any): Record<string, number> => {
      const out: Record<string, number> = {};
      if (Array.isArray(arr)) {
        for (let i = 0; i < arr.length; i += 2) {
          out[String(arr[i])] = Number(arr[i + 1] || 0);
        }
      }
      return out;
    };

    const td = parseHash(results[4]?.result);
    const tm = parseHash(results[5]?.result);

    return {
      rpmUsed: Number(results[0]?.result || 0),
      dailyUsed: Number(results[1]?.result || 0),
      monthlyUsed: Number(results[2]?.result || 0),
      activeConcurrent: Number(results[3]?.result || 0),
      dailyInputTokens: td.in || 0,
      dailyOutputTokens: td.out || 0,
      monthlyInputTokens: tm.in || 0,
      monthlyOutputTokens: tm.out || 0,
    };
  }

  // ---- Usage & Tamper-Evident Audit Streams ----

  public async appendUsageLog(entry: UsageLogEntry): Promise<void> {
    await this.command([
      "XADD",
      "ai:stream:usage",
      "MAXLEN",
      "~",
      5000,
      "*",
      "payload",
      JSON.stringify(entry),
    ]);
  }

  public async listUsageLogs(limit = 100): Promise<UsageLogEntry[]> {
    const safeLimit = Math.min(Math.max(1, limit), 1000);
    const raw = await this.command<Array<[string, string[]]>>([
      "XREVRANGE",
      "ai:stream:usage",
      "+",
      "-",
      "COUNT",
      safeLimit,
    ]);
    if (!Array.isArray(raw)) return [];
    const logs: UsageLogEntry[] = [];
    for (const item of raw) {
      const fields = item?.[1];
      if (!Array.isArray(fields)) continue;
      for (let i = 0; i < fields.length; i += 2) {
        if (fields[i] === "payload") {
          try {
            logs.push(JSON.parse(fields[i + 1]));
          } catch {}
        }
      }
    }
    return logs;
  }

  private getAuditHmacKey(): string {
    const key = (process.env.AI_AUDIT_HMAC_KEY || "").trim();
    if (key.length < 32) {
      throw new Error("AI_AUDIT_HMAC_KEY belum dikonfigurasi atau kurang dari 32 karakter.");
    }
    return key;
  }

  public computeAuditEntryHash(prevHash: string, canonicalPayload: string): string {
    return crypto
      .createHmac("sha256", this.getAuditHmacKey())
      .update(`${prevHash}|${canonicalPayload}`)
      .digest("hex");
  }

  public async appendAuditLog(input: {
    actorUserId: string;
    actorRole: string;
    action: string;
    targetId: string;
    summary: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  }): Promise<AuditLogEntry> {
    const prevHash = (await this.command<string | null>(["GET", "ai:audit:last_hash"])) || "GENESIS";
    const baseEntry = {
      id: `audit-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
      timestamp: new Date().toISOString(),
      actorUserId: input.actorUserId,
      actorRole: input.actorRole,
      action: input.action,
      targetId: input.targetId,
      summary: input.summary,
      before: input.before ?? null,
      after: input.after ?? null,
      prevHash,
    };

    const canonicalPayload = JSON.stringify(baseEntry);
    const entryHash = this.computeAuditEntryHash(prevHash, canonicalPayload);
    const fullEntry: AuditLogEntry = { ...baseEntry, entryHash };

    await this.pipeline([
      ["XADD", "ai:stream:audit", "MAXLEN", "~", 2000, "*", "payload", JSON.stringify(fullEntry)],
      ["SET", "ai:audit:last_hash", entryHash],
    ]);

    // Optional cold-archive forwarding (fire-and-forget, non-blocking)
    const archiveUrl = (process.env.ARCHIVE_WEBHOOK_URL || "").trim();
    if (archiveUrl) {
      const archiveToken = (process.env.ARCHIVE_WEBHOOK_TOKEN || "").trim();
      fetch(archiveUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(archiveToken ? { Authorization: `Bearer ${archiveToken}` } : {}),
        },
        body: JSON.stringify({ type: "best_crm_ai_audit", entry: fullEntry }),
      }).catch(() => {});
    }

    return fullEntry;
  }

  public async listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
    const safeLimit = Math.min(Math.max(1, limit), 2000);
    const raw = await this.command<Array<[string, string[]]>>([
      "XREVRANGE",
      "ai:stream:audit",
      "+",
      "-",
      "COUNT",
      safeLimit,
    ]);
    if (!Array.isArray(raw)) return [];
    const logs: AuditLogEntry[] = [];
    for (const item of raw) {
      const fields = item?.[1];
      if (!Array.isArray(fields)) continue;
      for (let i = 0; i < fields.length; i += 2) {
        if (fields[i] === "payload") {
          try {
            logs.push(JSON.parse(fields[i + 1]));
          } catch {}
        }
      }
    }
    return logs;
  }

  public async verifyAuditChain(): Promise<{
    valid: boolean;
    checkedCount: number;
    brokenAtId?: string;
    reason?: string;
  }> {
    const raw = await this.command<Array<[string, string[]]>>([
      "XRANGE",
      "ai:stream:audit",
      "-",
      "+",
    ]);
    if (!Array.isArray(raw) || raw.length === 0) {
      return { valid: true, checkedCount: 0 };
    }

    const entries: AuditLogEntry[] = [];
    for (const item of raw) {
      const fields = item?.[1];
      if (!Array.isArray(fields)) continue;
      for (let i = 0; i < fields.length; i += 2) {
        if (fields[i] === "payload") {
          try {
            entries.push(JSON.parse(fields[i + 1]));
          } catch {
            return { valid: false, checkedCount: entries.length, reason: "Corrupted JSON entry in audit stream" };
          }
        }
      }
    }

    let expectedPrevHash = entries[0].prevHash;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (i > 0 && e.prevHash !== expectedPrevHash) {
        return {
          valid: false,
          checkedCount: i,
          brokenAtId: e.id,
          reason: "Chain link mismatch (prevHash tidak cocok dengan entry sebelumnya).",
        };
      }
      const { entryHash, ...base } = e;
      const recomputed = this.computeAuditEntryHash(e.prevHash, JSON.stringify(base));
      if (recomputed !== entryHash) {
        return {
          valid: false,
          checkedCount: i,
          brokenAtId: e.id,
          reason: "HMAC signature mismatch (indikasi modifikasi log).",
        };
      }
      expectedPrevHash = entryHash;
    }

    const storedLastHash = await this.command<string | null>(["GET", "ai:audit:last_hash"]);
    if (storedLastHash && storedLastHash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: entries.length,
        brokenAtId: entries[entries.length - 1]?.id,
        reason: "Last hash pointer tidak cocok dengan entry terakhir stream.",
      };
    }

    return { valid: true, checkedCount: entries.length };
  }
}

export const governanceStore = new GovernanceStore();
