import crypto from "crypto";
import type express from "express";
import { getAdminAuth } from "../firebaseAdmin";
import { governanceStore } from "./governanceStore";
import {
  AiGovernanceRole,
  AiIdentityRecord,
  aiIdentityRegistry,
  timingSafeStringEqual,
  verifyAiPasscode,
} from "./identityRegistry";

export const AI_SESSION_COOKIE = "best_crm_ai_session";
export const AI_CSRF_COOKIE = "best_crm_ai_csrf";
export const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours
const AUTH_RATE_LIMIT_MAX_ATTEMPTS = 5;
const AUTH_RATE_LIMIT_WINDOW_SECONDS = 15 * 60; // 15 minutes

export interface ActiveAiSession {
  sid: string;
  userId: string;
  displayName: string;
  email: string;
  aiRole: AiGovernanceRole;
  tokenVersion: number;
  csrfSecret: string;
  authMethod: "firebase" | "passcode";
  createdAt: string;
  expiresAt: string;
}

declare global {
  namespace Express {
    interface Request {
      aiSession?: ActiveAiSession;
      rawBody?: Buffer;
    }
  }
}

export function getSessionSecret(): string | null {
  const secret = (process.env.AI_SESSION_SECRET || "").trim();
  if (secret.length < 32) {
    return null; // Fail-closed: NEVER use deterministic fallback
  }
  return secret;
}

export function isAiGovernanceConfigured(): {
  ready: boolean;
  missing: string[];
} {
  const missing: string[] = [];
  if (!governanceStore.isConfigured()) missing.push("UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN");
  if (!getSessionSecret()) missing.push("AI_SESSION_SECRET (>= 32 chars)");
  if ((process.env.AI_AUDIT_HMAC_KEY || "").trim().length < 32) missing.push("AI_AUDIT_HMAC_KEY (>= 32 chars)");
  return { ready: missing.length === 0, missing };
}

function signSessionId(sid: string, secret: string): string {
  const sig = crypto.createHmac("sha256", secret).update(sid).digest("base64url");
  return `${sid}.${sig}`;
}

function verifySignedSessionCookie(cookieValue: string, secret: string): string | null {
  const dotIdx = cookieValue.indexOf(".");
  if (dotIdx <= 0) return null;
  const sid = cookieValue.slice(0, dotIdx);
  const sig = cookieValue.slice(dotIdx + 1);
  if (!sid || !sig) return null;
  const expectedSig = crypto.createHmac("sha256", secret).update(sid).digest("base64url");
  if (!timingSafeStringEqual(sig, expectedSig)) return null;
  return sid;
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

function isSecureRequest(req: express.Request): boolean {
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "").toLowerCase();
  return proto.includes("https") || Boolean(process.env.VERCEL || process.env.NODE_ENV === "production");
}

function buildCookieString(
  name: string,
  value: string,
  options: { httpOnly: boolean; secure: boolean; sameSite: "Lax" | "None" | "Strict"; maxAge: number }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${options.maxAge}`,
    `SameSite=${options.sameSite}`,
  ];
  if (options.httpOnly) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  return parts.join("; ");
}

export function setAiSessionCookies(req: express.Request, res: express.Response, signedSid: string, csrfToken: string): void {
  const secure = isSecureRequest(req);
  // Use SameSite=None when running over HTTPS (supports AI Studio iframe preview & Vercel), Lax on local HTTP
  const sameSite: "Lax" | "None" = secure ? "None" : "Lax";
  res.setHeader("Set-Cookie", [
    buildCookieString(AI_SESSION_COOKIE, signedSid, {
      httpOnly: true,
      secure,
      sameSite,
      maxAge: SESSION_TTL_SECONDS,
    }),
    buildCookieString(AI_CSRF_COOKIE, csrfToken, {
      httpOnly: false,
      secure,
      sameSite,
      maxAge: SESSION_TTL_SECONDS,
    }),
  ]);
}

export function clearAiSessionCookies(req: express.Request, res: express.Response): void {
  const secure = isSecureRequest(req);
  const sameSite: "Lax" | "None" = secure ? "None" : "Lax";
  res.setHeader("Set-Cookie", [
    buildCookieString(AI_SESSION_COOKIE, "", { httpOnly: true, secure, sameSite, maxAge: 0 }),
    buildCookieString(AI_CSRF_COOKIE, "", { httpOnly: false, secure, sameSite, maxAge: 0 }),
  ]);
}

function getClientIpHash(req: express.Request): string {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  const ip = forwarded || req.ip || req.socket?.remoteAddress || "unknown";
  return crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

export async function checkAuthRateLimit(req: express.Request): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const key = `ai:auth_rl:${getClientIpHash(req)}`;
  const count = Number((await governanceStore.command<string | null>(["GET", key])) || "0");
  if (count >= AUTH_RATE_LIMIT_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: AUTH_RATE_LIMIT_WINDOW_SECONDS };
  }
  return { allowed: true };
}

export async function recordAuthFailure(req: express.Request): Promise<void> {
  const key = `ai:auth_rl:${getClientIpHash(req)}`;
  await governanceStore.pipeline([
    ["INCR", key],
    ["EXPIRE", key, AUTH_RATE_LIMIT_WINDOW_SECONDS],
  ]);
}

export async function clearAuthFailures(req: express.Request): Promise<void> {
  const key = `ai:auth_rl:${getClientIpHash(req)}`;
  await governanceStore.command(["DEL", key]).catch(() => {});
}

export function isTrustedOrigin(req: express.Request): boolean {
  const origin = String(req.headers.origin || "").trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").trim().toLowerCase();

  // Same-origin / non-browser requests without Origin header (checked via CSRF token on state-changing routes)
  if (!origin) return true;

  let originHost = "";
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  if (host && originHost === host) return true;

  const allowedEnv = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (allowedEnv.includes(origin.toLowerCase()) || allowedEnv.includes(originHost)) {
    return true;
  }

  // Allow APP_URL configured by AI Studio runtime
  const appUrl = (process.env.APP_URL || "").trim().toLowerCase();
  if (appUrl) {
    try {
      if (new URL(appUrl).host.toLowerCase() === originHost) return true;
    } catch {}
  }

  return false;
}

export async function createServerSession(
  identity: AiIdentityRecord,
  authMethod: "firebase" | "passcode"
): Promise<{ session: ActiveAiSession; signedSid: string; csrfToken: string }> {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error("AI_SESSION_SECRET belum dikonfigurasi pada server.");
  }

  const sid = crypto.randomBytes(24).toString("base64url");
  const csrfToken = crypto.randomBytes(24).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

  const session: ActiveAiSession = {
    sid,
    userId: identity.userId,
    displayName: identity.displayName,
    email: identity.email,
    aiRole: identity.aiRole,
    tokenVersion: identity.tokenVersion,
    csrfSecret: csrfToken,
    authMethod,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };

  await governanceStore.pipeline([
    ["SET", `ai:sess:${sid}`, JSON.stringify(session), "EX", SESSION_TTL_SECONDS],
    ["SADD", `ai:user_sess:${identity.userId}`, sid],
    ["EXPIRE", `ai:user_sess:${identity.userId}`, SESSION_TTL_SECONDS],
  ]);

  return {
    session,
    signedSid: signSessionId(sid, secret),
    csrfToken,
  };
}

export async function destroyServerSession(req: express.Request): Promise<void> {
  const secret = getSessionSecret();
  if (!secret || !governanceStore.isConfigured()) return;
  const cookies = parseCookies(req.headers.cookie);
  const rawCookie = cookies[AI_SESSION_COOKIE];
  if (!rawCookie) return;
  const sid = verifySignedSessionCookie(rawCookie, secret);
  if (!sid) return;
  const rawSession = await governanceStore.command<string | null>(["GET", `ai:sess:${sid}`]).catch(() => null);
  if (rawSession) {
    try {
      const parsed = JSON.parse(rawSession) as ActiveAiSession;
      await governanceStore.pipeline([
        ["DEL", `ai:sess:${sid}`],
        ["SREM", `ai:user_sess:${parsed.userId}`, sid],
      ]);
      return;
    } catch {}
  }
  await governanceStore.command(["DEL", `ai:sess:${sid}`]).catch(() => {});
}

/**
 * Resolve & validate active AI session strictly from HttpOnly cookie + Upstash Redis Identity Registry.
 */
export async function resolveAiSession(req: express.Request): Promise<{
  ok: true;
  session: ActiveAiSession;
  identity: AiIdentityRecord;
} | {
  ok: false;
  status: number;
  code: string;
  error: string;
}> {
  const cfg = isAiGovernanceConfigured();
  if (!cfg.ready) {
    return {
      ok: false,
      status: 503,
      code: "GOVERNANCE_NOT_CONFIGURED",
      error: `Layanan AI Governance belum dikonfigurasi lengkap pada server (${cfg.missing.join(", ")}).`,
    };
  }

  const secret = getSessionSecret()!;
  const cookies = parseCookies(req.headers.cookie);
  const rawCookie = cookies[AI_SESSION_COOKIE];

  if (!rawCookie) {
    return {
      ok: false,
      status: 401,
      code: "AI_SESSION_REQUIRED",
      error: "Sesi AI belum aktif. Silakan aktifkan sesi AI terlebih dahulu.",
    };
  }

  const sid = verifySignedSessionCookie(rawCookie, secret);
  if (!sid) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_SESSION_SIGNATURE",
      error: "Sesi AI tidak valid. Silakan aktifkan ulang sesi AI.",
    };
  }

  try {
    const rawSession = await governanceStore.command<string | null>(["GET", `ai:sess:${sid}`]);
    if (!rawSession) {
      return {
        ok: false,
        status: 401,
        code: "SESSION_EXPIRED",
        error: "Sesi AI telah kedaluwarsa atau dicabut. Silakan masuk ulang.",
      };
    }

    const session = JSON.parse(rawSession) as ActiveAiSession;
    const identity = await aiIdentityRegistry.getByUserId(session.userId);
    if (!identity || identity.status !== "active") {
      await governanceStore.command(["DEL", `ai:sess:${sid}`]).catch(() => {});
      return {
        ok: false,
        status: 401,
        code: "IDENTITY_REVOKED",
        error: "Akses AI Anda tidak aktif atau telah dicabut oleh Admin/Owner.",
      };
    }

    if (identity.tokenVersion !== session.tokenVersion || identity.aiRole !== session.aiRole) {
      await governanceStore.command(["DEL", `ai:sess:${sid}`]).catch(() => {});
      return {
        ok: false,
        status: 401,
        code: "SESSION_INVALIDATED",
        error: "Hak akses AI Anda telah diperbarui. Silakan aktifkan ulang sesi AI.",
      };
    }

    return { ok: true, session, identity };
  } catch (err: any) {
    return {
      ok: false,
      status: 503,
      code: "GOVERNANCE_STORE_UNAVAILABLE",
      error: "Server autentikasi AI sedang tidak dapat dijangkau (fail-closed). Fitur CRM lain tetap berjalan normal.",
    };
  }
}

/**
 * Authenticate a user to establish a new AI HttpOnly session via:
 * - Path A: Verified Firebase ID Token matched against Upstash Redis AI Identity Registry (NEVER Firestore)
 * - Path B: Dedicated server-hashed AI Passcode verified via scrypt against Upstash Redis AI Identity Registry
 */
export async function authenticateForAiSession(params: {
  method: "firebase" | "passcode";
  idToken?: string;
  identifier?: string; // email or userId
  passcode?: string;
}): Promise<{ ok: true; identity: AiIdentityRecord } | { ok: false; status: number; code: string; error: string }> {
  if (params.method === "firebase") {
    const token = (params.idToken || "").trim();
    if (!token) {
      return { ok: false, status: 400, code: "MISSING_TOKEN", error: "Firebase ID Token wajib disertakan." };
    }
    try {
      const auth = await getAdminAuth();
      const decoded = await auth.verifyIdToken(token);
      const identity = await aiIdentityRegistry.getByFirebaseIdentity(decoded.uid, decoded.email);
      if (!identity) {
        return {
          ok: false,
          status: 403,
          code: "AI_NOT_ENROLLED",
          error: "Akun Firebase Anda belum terdaftar pada AI Identity Registry. Hubungi Owner/Admin.",
        };
      }
      if (identity.status !== "active") {
        return {
          ok: false,
          status: 403,
          code: "AI_ACCESS_SUSPENDED",
          error: "Akses AI akun Anda sedang dinonaktifkan atau dicabut.",
        };
      }
      return { ok: true, identity };
    } catch {
      return {
        ok: false,
        status: 401,
        code: "INVALID_FIREBASE_TOKEN",
        error: "Verifikasi Firebase ID Token gagal atau token sudah kedaluwarsa.",
      };
    }
  }

  // Path B: Dedicated AI Passcode verified exclusively via Upstash Redis scrypt hash
  const identifier = (params.identifier || "").trim();
  const passcode = (params.passcode || "").trim();
  if (!identifier || !passcode) {
    return { ok: false, status: 400, code: "MISSING_CREDENTIALS", error: "Identitas pengguna dan AI Passcode wajib diisi." };
  }

  const identity = identifier.includes("@")
    ? await aiIdentityRegistry.getByEmail(identifier)
    : await aiIdentityRegistry.getByUserId(identifier);

  if (!identity || !identity.aiPasscodeHash) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_AI_PASSCODE",
      error: "Identitas tidak terdaftar atau AI Passcode tidak valid.",
    };
  }

  if (identity.status !== "active") {
    return {
      ok: false,
      status: 403,
      code: "AI_ACCESS_SUSPENDED",
      error: "Akses AI akun Anda sedang dinonaktifkan atau dicabut.",
    };
  }

  const verified = await verifyAiPasscode(passcode, identity.aiPasscodeHash);
  if (!verified) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_AI_PASSCODE",
      error: "AI Passcode yang Anda masukkan salah.",
    };
  }

  return { ok: true, identity };
}

// ======================== EXPRESS MIDDLEWARES ========================

export function requireCsrfAndOrigin(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return next();
  }

  if (!isTrustedOrigin(req)) {
    res.status(403).json({
      success: false,
      status: "AUTH_ERROR",
      code: "UNTRUSTED_ORIGIN",
      error: "Permintaan ditolak: Origin tidak termasuk daftar domain tepercaya.",
    });
    return;
  }

  const session = req.aiSession;
  if (session) {
    const cookies = parseCookies(req.headers.cookie);
    const cookieCsrf = cookies[AI_CSRF_COOKIE] || "";
    const headerCsrf = String(req.headers["x-csrf-token"] || "").trim();
    if (
      !headerCsrf ||
      !cookieCsrf ||
      !timingSafeStringEqual(headerCsrf, cookieCsrf) ||
      !timingSafeStringEqual(headerCsrf, session.csrfSecret)
    ) {
      res.status(403).json({
        success: false,
        status: "AUTH_ERROR",
        code: "INVALID_CSRF_TOKEN",
        error: "Validasi CSRF gagal. Silakan muat ulang halaman dan coba lagi.",
      });
      return;
    }
  }

  next();
}

export async function requireAiAuth(req: express.Request, res: express.Response, next: express.NextFunction): Promise<void> {
  if (req.method === "OPTIONS") {
    res.sendStatus(200);
    return;
  }
  const result = await resolveAiSession(req);
  if (result.ok === false) {
    res.status(result.status).json({
      success: false,
      status: result.status === 503 ? "SERVER_ERROR" : "AUTH_ERROR",
      code: result.code,
      error: result.error,
    });
    return;
  }
  req.aiSession = result.session;
  requireCsrfAndOrigin(req, res, next);
}

export function requireAiRole(allowedRoles: AiGovernanceRole[]) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction): Promise<void> => {
    if (req.method === "OPTIONS") {
      res.sendStatus(200);
      return;
    }
    const result = await resolveAiSession(req);
    if (result.ok === false) {
      res.status(result.status).json({
        success: false,
        status: result.status === 503 ? "SERVER_ERROR" : "AUTH_ERROR",
        code: result.code,
        error: result.error,
      });
      return;
    }
    if (!allowedRoles.includes(result.session.aiRole)) {
      res.status(403).json({
        success: false,
        status: "AUTH_ERROR",
        code: "INSUFFICIENT_AI_ROLE",
        error: `Akses ditolak: Role '${result.session.aiRole}' tidak memiliki izin untuk operasi ini.`,
      });
      return;
    }
    req.aiSession = result.session;
    requireCsrfAndOrigin(req, res, next);
  };
}
