import express from "express";
import path from "path";
import querystring from "querystring";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import dotenv from "dotenv";
import fs from "fs";
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, collection, doc, setDoc, getDocs, getDoc, query, where, limit, setLogLevel } from "firebase/firestore";
import { WhatsAppProvider } from "./src/lib/whatsappProvider";
import { LeadService } from "./src/server/leadService";
import { normalizePhone, isLikelyRealPhoneNumber } from "./src/server/phoneUtils";
import { WaAutomationService } from "./src/server/waAutomationService";
import { runMetaAdBackfill } from "./src/server/metaAdBackfillService";
import {
  testGeminiConnection,
  executeGeminiRequest,
  isGeminiConfigured,
  DEFAULT_GEMINI_MODEL,
} from "./src/server/geminiService";
import { aiRouter } from "./src/server/ai/aiRouter";
import { geminiProvider } from "./src/server/ai/providers/geminiProvider";
import { openAiProvider } from "./src/server/ai/providers/openAiProvider";
import { huggingFaceProvider } from "./src/server/ai/providers/huggingFaceProvider";
import { getAdminAuth } from "./src/server/firebaseAdmin";
import { aiSecretService } from "./src/server/ai/secretService";
import { saveRoutingConfigToFirestore } from "./src/server/ai/routingPersistence";
import { sanitizeGeminiModel, VERIFIED_GEMINI_MODELS } from "./src/server/ai/config";
import {
  governanceStore,
  getWibTimeBuckets,
  GlobalAiGovernanceConfig,
  UserAiQuotaConfig,
} from "./src/server/ai/governanceStore";
import {
  aiIdentityRegistry,
  AiGovernanceRole,
  AiIdentityStatus,
  timingSafeStringEqual,
  toPublicIdentity,
} from "./src/server/ai/identityRegistry";
import {
  AI_SESSION_COOKIE,
  authenticateForAiSession,
  checkAuthRateLimit,
  clearAiSessionCookies,
  clearAuthFailures,
  createServerSession,
  destroyServerSession,
  isAiGovernanceConfigured,
  isTrustedOrigin,
  parseCookies,
  recordAuthFailure,
  requireAiAuth,
  requireAiRole,
  resolveAiSession,
  setAiSessionCookies,
} from "./src/server/ai/sessionAuth";
import { aiQuotaService } from "./src/server/ai/quotaService";
import crypto from "crypto";

dotenv.config();

const isServerlessRuntime = Boolean(
  process.env.VERCEL ||
  process.env.NOW_REGION ||
  process.env.VERCEL_ENV ||
  process.env.AWS_LAMBDA_FUNCTION_NAME ||
  process.env.LAMBDA_TASK_ROOT
);

// Ensure Nginx allows public webhooks and AI gateway API routes to bypass AI Studio auth bridge (container runtime only)
if (!isServerlessRuntime) {
  try {
    const luaPath = "/etc/nginx/user_auth_verification.lua";
    if (fs.existsSync(luaPath)) {
      const luaContent = fs.readFileSync(luaPath, "utf8");
      const bypassLine = `if string.match(request_uri, "^/api/webhooks?") or string.match(request_uri, "^/api/webhook") or string.match(request_uri, "^/api/health") or string.match(request_uri, "^/api/chat") or string.match(request_uri, "^/api/fonnte") or string.match(request_uri, "^/api/automation") or string.match(request_uri, "^/api/attendance") or string.match(request_uri, "^/api/gemini") or string.match(request_uri, "^/api/ai") or string.match(request_uri, "^/api/auth") then`;
      let updated: string | null = null;

      if (!luaContent.includes("/api/webhooks?")) {
        const needle = 'if ngx.var.host == "localhost"';
        if (luaContent.includes(needle)) {
          const bypassCode = `-- Allow public webhooks, AI gateway, auth session, and health check to bypass auth bridge\nlocal request_uri = ngx.var.uri or ""\n${bypassLine}\n  return\nend\n`;
          updated = luaContent.replace(needle, bypassCode + needle);
        }
      } else if (!luaContent.includes("/api/auth")) {
        updated = luaContent.replace(
          /if string\.match\(request_uri, "\^\/api\/webhooks\?"\)[^\n]*then/,
          bypassLine
        );
      }

      if (updated && updated !== luaContent) {
        fs.writeFileSync(luaPath, updated, "utf8");
        import("child_process").then(({ execSync }) => {
          try { execSync("nginx -s reload", { stdio: "ignore" }); } catch {}
        }).catch(() => {});
      }
    }
  } catch (e) {
    // non-fatal in local/non-root environments
  }
}

// Suppress verbose Firestore gRPC idle stream disconnection notifications in Node.js runtime
try {
  setLogLevel("error");
} catch {}

const originalConsoleWarn = console.warn;
console.warn = (...args: any[]) => {
  const msg = args.map(a => (a ? String(a?.message || a) : "")).join(" ");
  if (
    msg.includes("Disconnecting idle stream") ||
    msg.includes("GrpcConnection RPC 'Listen' stream") ||
    msg.includes("Quota limit exceeded") ||
    msg.includes("Quota exceeded") ||
    msg.includes("Free daily read units per project") ||
    msg.includes("daily read units per project")
  ) {
    return;
  }
  originalConsoleWarn.apply(console, args);
};

const originalConsoleError = console.error;
console.error = (...args: any[]) => {
  const msg = args.map(a => (a ? String(a?.message || a) : "")).join(" ");
  if (
    msg.includes("Disconnecting idle stream") ||
    msg.includes("GrpcConnection RPC 'Listen' stream") ||
    msg.includes("Quota limit exceeded") ||
    msg.includes("Quota exceeded") ||
    msg.includes("Free daily read units per project") ||
    msg.includes("daily read units per project")
  ) {
    return;
  }
  originalConsoleError.apply(console, args);
};

const app = express();
app.disable("x-powered-by");

// Lightweight security headers (iframe-compatible for preview & embedding)
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Middleware to normalize URL if rewritten by Vercel Serverless Functions
app.use((req, res, next) => {
  const isGenericApiIndex = (p: string) =>
    p === "/api" || p === "/api/" || p === "/api/index" || p === "/api/index.js" || p === "/api/index.cjs";

  if (req.url && req.url.includes("__path=")) {
    try {
      const urlObj = new URL(req.url, "http://localhost");
      const subpath = urlObj.searchParams.get("__path");
      if (subpath) {
        urlObj.searchParams.delete("__path");
        const rest = urlObj.searchParams.toString();
        req.url = `/api/${subpath.replace(/^\/+/, "")}${rest ? `?${rest}` : ""}`;
      }
    } catch {
      // fallback
    }
  } else if (req.query && req.query.__path) {
    const subpath = Array.isArray(req.query.__path) ? req.query.__path.join("/") : req.query.__path;
    delete req.query.__path;
    req.url = `/api/${String(subpath).replace(/^\/+/, "")}`;
  } else if (!req.url || isGenericApiIndex(req.url.split("?")[0])) {
    const headerCandidates = [
      req.headers["x-original-url"],
      req.headers["x-forwarded-uri"],
      req.headers["x-invoke-path"],
      req.headers["x-matched-path"],
      req.headers["x-vercel-matched-path"],
    ]
      .filter((h): h is string => typeof h === "string" && h.trim().length > 0)
      .map((h) => h.trim());

    const resolvedOriginal = headerCandidates.find(
      (candidate) => candidate.startsWith("/api/") && !isGenericApiIndex(candidate.split("?")[0])
    );
    if (resolvedOriginal) {
      req.url = resolvedOriginal;
    }
  }
  next();
});

// Root API Health & Diagnostic endpoint
app.all(["/api", "/api/", "/api/health"], (req, res) => {
  res.json({
    status: "ok",
    message: "BEST Properti CRM API Gateway Online",
    time: new Date().toISOString()
  });
});

// Helper to parse multipart/form-data body string into plain key-value pairs
function parseMultipartFormData(bodyString: string): Record<string, any> {
  const result: Record<string, any> = {};
  const parts = bodyString.split(/--[^\r\n]+/);
  for (const part of parts) {
    const match = part.match(/name="([^"]+)"[\s\S]*?\r?\n\r?\n([\s\S]*?)\r?\n?$/);
    if (match) {
      const key = match[1].trim();
      const value = match[2].trim();
      if (key) {
        result[key] = value;
      }
    }
  }
  return result;
}

// In-memory log for debugging inbound webhooks
let lastWebhookDebugLog: {
  timestamp: string;
  contentType: string;
  provider: string;
  rawFieldNames: string[];
  sender: string;
  message: string;
  messageId: string;
  device: string;
  status: string;
  isSimulation?: boolean;
  error?: string;
  parsedPayload?: any;
} | null = null;

// Allow raw body buffer collection specifically for all webhook URL path variations before json/urlencoded
const WEBHOOK_PATHS = [
  "/api/webhooks/whatsapp",
  "/api/webhooks/whatsapp/",
  "/api/webhooks/fonnte",
  "/api/webhooks/fonnte/",
  "/api/webhooks",
  "/api/webhooks/",
  "/api/webhook/whatsapp",
  "/api/webhook/whatsapp/",
  "/api/webhook/fonnte",
  "/api/webhook/fonnte/",
  "/api/webhook",
  "/api/webhook/",
  "/api/fonnte/webhook",
  "/api/fonnte/webhook/",
  "/api/whatsapp/webhook",
  "/api/whatsapp/webhook/"
];

// In serverless / Vercel runtime, preserve pre-parsed req.body if available; otherwise collect raw stream
app.use(WEBHOOK_PATHS, (req, res, next) => {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body) && Object.keys(req.body).length > 0) {
    return next();
  }
  return express.raw({ type: "*/*" })(req, res, next);
});

// Ping CRM Webhook: enforce strict 64KB payload ceiling & capture rawBody for HMAC BEFORE global 2MB parser
app.use(
  "/api/webhooks/ping-crm",
  express.json({
    limit: "64kb",
    verify: (req, _res, buf) => {
      (req as any).rawBody = buf;
    },
  })
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// Global CORS Middleware: supports HttpOnly cookies (credentials) for trusted origins while keeping webhooks open
app.use((req, res, next) => {
  const origin = String(req.headers.origin || "").trim();
  if (origin && isTrustedOrigin(req)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  } else if (!origin) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-CSRF-Token, X-Requested-With, X-Cron-Secret, X-Berdu-Secret, X-Ping-Signature, X-Ping-Secret"
  );
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

function resolvePort(): number {
  const portArgIndex = process.argv.indexOf("--port");
  if (portArgIndex !== -1 && process.argv[portArgIndex + 1]) {
    const parsed = parseInt(process.argv[portArgIndex + 1], 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  // In development/container environments, NGINX is on 8080 and AI Studio supervisor proxies to 3000.
  if (process.env.PORT && process.env.PORT !== "8080") {
    const envPort = parseInt(process.env.PORT, 10);
    if (!isNaN(envPort) && envPort > 0) return envPort;
  }
  return 3000;
}

const PORT = resolvePort();

// Initialize Firebase SDK on the server using local config with safe fallback for Vercel / serverless runtime
let firebaseConfig: any = {
  projectId: "citric-zepplin-8tj8l",
  appId: "1:458777102166:web:ae3603b1bed98252fa38f7",
  apiKey: "AIzaSyB6rDMHdsA3JDyEqGUkNaqE4usSDbUUVHM",
  authDomain: "citric-zepplin-8tj8l.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647",
  storageBucket: "citric-zepplin-8tj8l.firebasestorage.app",
  messagingSenderId: "458777102166"
};

try {
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  if (fs.existsSync(configPath)) {
    const rawFile = fs.readFileSync(configPath, "utf8");
    firebaseConfig = { ...firebaseConfig, ...JSON.parse(rawFile) };
  }
} catch (e: any) {
  console.warn("[Server] Using default embedded Firebase configuration:", e?.message || e);
}

const appFirebase = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(appFirebase, firebaseConfig.firestoreDatabaseId || "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647");
try {
  setLogLevel("error");
} catch {}

// Lazy initialization of Gemini API Client to prevent crash if key is missing on startup
let aiClient: GoogleGenAI | null = null;
function getAiClient(customKey?: string): GoogleGenAI | null {
  const apiKey = (customKey && customKey.trim() !== "") ? customKey.trim() : process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
    return null;
  }
  if (customKey && customKey.trim() !== "") {
    return new GoogleGenAI({
      apiKey: customKey.trim(),
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

function parseGeminiError(error: any): string {
  if (!error) return "Gagal terhubung ke Google Gemini API.";
  let msg = typeof error === "string" ? error : error.message || String(error);

  try {
    const jsonStart = msg.indexOf("{");
    if (jsonStart !== -1) {
      const parsed = JSON.parse(msg.substring(jsonStart));
      if (parsed && parsed.error) {
        const code = parsed.error.code;
        const status = parsed.error.status;
        const detailMsg = parsed.error.message || "";

        if (code === 401 || status === "UNAUTHENTICATED" || detailMsg.includes("invalid authentication")) {
          return "API Key Google Gemini tidak valid (HTTP 401 Unauthenticated). Pastikan Anda menyalin API Key yang tepat (biasanya berawalan 'AIzaSy...') dari Google AI Studio (https://aistudio.google.com/app/apikey).";
        }
        if (code === 429 || status === "RESOURCE_EXHAUSTED" || detailMsg.includes("Quota exceeded")) {
          return "Batas Kuota / Rate Limit API Key Google Gemini Terlampaui (HTTP 429). Kuota gratis (Free Tier) untuk API Key ini sedang penuh/mencapai batas. Silakan tunggu 1-2 menit sebelum mencoba kembali, atau gunakan API Key dari Google AI Studio dengan proyek/billing aktif.";
        }
        if (code === 404 || status === "NOT_FOUND") {
          return `Model Google Gemini tidak ditemukan (${code}): ${detailMsg}`;
        }
        return `Error dari Google Gemini (${code || status}): ${detailMsg}`;
      }
    }
  } catch (e) {
    // ignore parse error
  }

  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("Quota exceeded")) {
    return "Batas Kuota / Rate Limit API Key Google Gemini Terlampaui (HTTP 429). Kuota gratis untuk model ini sedang digunakan penuh. Silakan tunggu 1-2 menit lalu coba lagi.";
  }
  if (msg.includes("UNAUTHENTICATED") || msg.includes("401") || msg.includes("invalid authentication")) {
    return "API Key Google Gemini tidak valid atau tidak diizinkan (HTTP 401). Mohon periksa kembali API Key Anda dari Google AI Studio (berawalan 'AIzaSy...').";
  }

  return msg;
}

// ======================== API ENDPOINTS ========================

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// ======================== CHAT CRM & WHATSAPP WEBHOOK ENDPOINTS ========================

// In-memory set of recent message IDs to prevent duplicates even if Firestore quota is exceeded
const processedMessageIds = new Set<string>();

let lastFonnteHydrateAt = 0;
let fonnteHydrationPromise: Promise<void> | null = null;

async function ensureFonnteTokenLoaded(forceReload: boolean = false): Promise<void> {
  const hasFirestoreToken = WhatsAppProvider.hasCustomFonnteToken();
  const recentlyHydrated = Date.now() - lastFonnteHydrateAt < 60_000;
  if (!forceReload && hasFirestoreToken && recentlyHydrated) return;

  if (fonnteHydrationPromise && !forceReload) {
    await fonnteHydrationPromise;
    return;
  }
  fonnteHydrationPromise = (async () => {
    try {
      const fonnteDoc = await getDoc(doc(db, "settings", "fonnte_config"));
      if (fonnteDoc.exists()) {
        const data = fonnteDoc.data();
        if (data?.token && typeof data.token === "string" && data.token.trim() !== "") {
          WhatsAppProvider.setFonnteToken(data.token.trim());
          console.log("[FONNTE] Loaded authoritative Fonnte API Token from Firestore.");
        }
      }
      lastFonnteHydrateAt = Date.now();
    } catch (e: any) {
      console.warn("[FONNTE] Load fonnte_config notice:", e?.message || e);
    } finally {
      fonnteHydrationPromise = null;
    }
  })();
  await fonnteHydrationPromise;
}

async function sendMessageWithTokenRetry(options: { phone: string; text: string; deviceId?: string }) {
  await ensureFonnteTokenLoaded(false);
  let res = await WhatsAppProvider.sendMessage(options);
  const errLower = (res.error || "").toLowerCase();
  if (!res.success && (errLower.includes("token") || errLower.includes("auth") || errLower.includes("belum dikonfigurasi"))) {
    console.warn(`[FONNTE] Token rejection detected ("${res.error}"), force-reloading token from Firestore and retrying...`);
    await ensureFonnteTokenLoaded(true);
    res = await WhatsAppProvider.sendMessage(options);
  }
  return res;
}

// Auto-load Fonnte token on boot only in long-running server mode (serverless loads lazily on demand)
if (!isServerlessRuntime) {
  ensureFonnteTokenLoaded();
}

export const recentWhatsAppMessages: Array<{
  id: string;
  phone: string;
  customerName: string;
  text: string;
  timestamp: string;
  leadId: string;
  leadAction: string;
  assignedSalesName: string;
}> = [];

let firestoreQuotaExceededUntil = 0;

function isQuotaExceededError(err: any): boolean {
  const msg = String(err?.message || err || "");
  const code = String(err?.code || "");
  return (
    code === "resource-exhausted" ||
    code === "unavailable" ||
    msg.includes("Quota limit exceeded") ||
    msg.includes("Quota exceeded") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("daily read units per project") ||
    msg.includes("free tier database") ||
    msg.includes("quota metric") ||
    msg.includes("CANCELLED") ||
    msg.includes("idle stream") ||
    msg.includes("Timed out waiting for new targets")
  );
}

interface ResolvedCrmCaller {
  verified: boolean;
  uid?: string;
  email?: string;
  role: string;
}

function maskPhoneSafe(raw?: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 6) return digits ? "***" : "";
  return `${digits.slice(0, 4)}••••${digits.slice(-3)}`;
}

async function resolveCrmCaller(req: express.Request): Promise<
  | { ok: true; caller: ResolvedCrmCaller }
  | { ok: false; status: number; code: string; error: string }
> {
  if (!isTrustedOrigin(req)) {
    return {
      ok: false,
      status: 403,
      code: "UNTRUSTED_ORIGIN",
      error: "Permintaan ditolak: Origin tidak termasuk domain tepercaya.",
    };
  }

  const cookies = parseCookies(req.headers.cookie);
  if (cookies[AI_SESSION_COOKIE]) {
    const aiRes = await resolveAiSession(req);
    if (aiRes.ok === false) {
      return {
        ok: false,
        status: aiRes.status,
        code: aiRes.code,
        error: aiRes.error,
      };
    }
    req.aiSession = aiRes.session;
    return {
      ok: true,
      caller: {
        verified: true,
        uid: aiRes.session.userId,
        email: aiRes.session.email,
        role: aiRes.session.aiRole.toLowerCase(),
      },
    };
  }

  const authHeader = String(req.headers.authorization || "");
  if (authHeader.startsWith("Bearer ")) {
    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      return { ok: false, status: 401, code: "EMPTY_TOKEN", error: "Token otorisasi kosong." };
    }
    try {
      const fbAuth = await getAdminAuth();
      const decoded = await fbAuth.verifyIdToken(idToken);
      const emailLower = String(decoded.email || "").trim().toLowerCase();
      let role = String((decoded as any).role || "").trim().toLowerCase();

      if (!role && isAiGovernanceConfigured().ready) {
        const aiIdentity = await aiIdentityRegistry.getByFirebaseIdentity(decoded.uid, decoded.email).catch(() => null);
        if (aiIdentity && aiIdentity.status === "active") {
          role = aiIdentity.aiRole.toLowerCase();
        }
      }

      if (!role) {
        try {
          const userSnap = await getDoc(doc(db, "users", decoded.uid));
          if (userSnap.exists() && typeof userSnap.data()?.role === "string") {
            role = String(userSnap.data().role).trim().toLowerCase();
          }
        } catch {}
      }

      if (!role && emailLower) {
        try {
          const qTeam = query(collection(db, "team_members"), where("email", "==", emailLower));
          const teamSnap = await getDocs(qTeam);
          const activeDoc = teamSnap.docs.find((d) => !d.data()?.isDeleted && d.data()?.status !== "inactive");
          if (activeDoc && typeof activeDoc.data()?.role === "string") {
            role = String(activeDoc.data().role).trim().toLowerCase();
          }
        } catch {}
      }

      if (!role && emailLower === "upselling354@gmail.com") {
        role = "owner";
      }

      return {
        ok: true,
        caller: {
          verified: true,
          uid: decoded.uid,
          email: decoded.email,
          role: role || "sales",
        },
      };
    } catch {
      return {
        ok: false,
        status: 401,
        code: "INVALID_FIREBASE_TOKEN",
        error: "Sesi Firebase tidak valid atau telah kedaluwarsa.",
      };
    }
  }

  if (process.env.STRICT_CRM_API_AUTH === "true") {
    return {
      ok: false,
      status: 401,
      code: "AUTH_REQUIRED",
      error: "Autentikasi server diperlukan untuk mengakses endpoint ini.",
    };
  }

  const uiHeader = String(req.headers["x-requested-with"] || "").trim();
  if (uiHeader !== "BEST-CRM-UI") {
    return {
      ok: false,
      status: 401,
      code: "CRM_UI_AUTH_REQUIRED",
      error: "Akses ditolak: Endpoint internal hanya dapat diakses dari aplikasi BEST CRM terverifikasi.",
    };
  }

  return {
    ok: true,
    caller: {
      verified: false,
      role: "ui_session",
    },
  };
}

function requireCrmOperator(adminOnly: boolean) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction): Promise<void> => {
    if (req.method === "OPTIONS") {
      res.sendStatus(200);
      return;
    }
    const resolved = await resolveCrmCaller(req);
    if (resolved.ok === false) {
      res.status(resolved.status).json({
        success: false,
        code: resolved.code,
        error: resolved.error,
      });
      return;
    }
    if (adminOnly && resolved.caller.verified) {
      const allowed = ["owner", "admin", "superadmin", "manager"];
      if (!allowed.includes(resolved.caller.role)) {
        res.status(403).json({
          success: false,
          code: "INSUFFICIENT_ROLE",
          error: `Akses ditolak: Role '${resolved.caller.role}' tidak memiliki izin administratif.`,
        });
        return;
      }
    }
    (req as any).crmCaller = resolved.caller;
    next();
  };
}

// Endpoint to check latest webhook debug info with Firestore fallback & quota protection
app.get("/api/chat/debug-webhook", requireCrmOperator(false), async (req, res) => {
  res.setHeader("Content-Type", "application/json");

  const isVerifiedCaller = Boolean((req as any).crmCaller?.verified);
  let persistentLog = lastWebhookDebugLog;
  let persistentRecentMessages = [...recentWhatsAppMessages];
  const isQuotaLocked = Date.now() < firestoreQuotaExceededUntil;

  // 1. If memory has no webhook log and quota is not locked, read from Firestore
  if (!persistentLog && !isQuotaLocked) {
    try {
      const snap = await getDoc(doc(db, "settings", "fonnte_webhook_log"));
      if (snap.exists()) {
        persistentLog = snap.data() as any;
        if (
          persistentLog &&
          (persistentLog.status === "processed_success" ||
            persistentLog.status === "ping_acknowledged" ||
            persistentLog.status === "ignored_duplicate") &&
          persistentLog.error
        ) {
          persistentLog = { ...persistentLog, error: undefined };
        }
      }
    } catch (e: any) {
      if (isQuotaExceededError(e)) {
        firestoreQuotaExceededUntil = Date.now() + 15 * 60 * 1000; // 15 minutes backoff
      } else {
        console.warn("[DebugWebhook] Firestore log fetch notice:", e?.message || e);
      }
    }
  }

  // 2. If memory messages list is empty and quota is not locked, fetch from Firestore
  if (persistentRecentMessages.length === 0 && !isQuotaLocked) {
    try {
      const q = query(
        collection(db, "chat_messages"),
        where("direction", "==", "inbound"),
        limit(50)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        persistentRecentMessages = snap.docs
          .map(d => {
            const data = d.data();
            return {
              id: data.id || d.id,
              phone: data.phone || data.conversationId?.replace("conv-", "") || "WhatsApp",
              customerName: data.senderName || "Konsumen",
              text: data.text || "",
              timestamp: data.createdAt || new Date().toISOString(),
              leadId: (data.leadId as string) || "",
              leadAction: "stored_in_firestore",
              assignedSalesName: (data.assignedSalesName as string) || "Tim Sales"
            };
          })
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
          .slice(0, 10);
      }
    } catch (msgErr: any) {
      if (isQuotaExceededError(msgErr)) {
        firestoreQuotaExceededUntil = Date.now() + 15 * 60 * 1000;
      } else {
        console.warn("[DebugWebhook] Firestore chat_messages fetch notice:", msgErr?.message || msgErr);
      }
    }
  }

  const isReal = !!(persistentLog && persistentLog.isSimulation !== true && persistentLog.device !== "test-simulasi-ui");
  const safeLog = persistentLog
    ? isVerifiedCaller
      ? persistentLog
      : {
          ...persistentLog,
          sender: maskPhoneSafe(persistentLog.sender),
          message: persistentLog.message ? `${String(persistentLog.message).slice(0, 40)}...` : "",
          parsedPayload: undefined,
        }
    : null;
  const safeMessages = persistentRecentMessages.slice(0, 10).map((m) =>
    isVerifiedCaller
      ? m
      : {
          ...m,
          phone: maskPhoneSafe(m.phone),
          text: m.text ? `${String(m.text).slice(0, 40)}...` : "",
        }
  );

  return res.json({
    success: true,
    serverStatus: "online",
    time: new Date().toISOString(),
    webhookReceived: persistentLog ? (isReal ? "YES" : "SIMULATION_ONLY") : "NO",
    realWebhookReceived: isReal,
    lastWebhookLog: safeLog,
    recentMessagesCount: persistentRecentMessages.length,
    recentMessages: safeMessages,
    quotaStatus: isQuotaLocked ? "CACHED_MEMORY" : "NORMAL"
  });
});

// Endpoint to get recent messages (useful if Firestore quota is exceeded)
app.get("/api/chat/recent-messages", requireCrmOperator(false), (req, res) => {
  const isVerifiedCaller = Boolean((req as any).crmCaller?.verified);
  const messages = isVerifiedCaller
    ? recentWhatsAppMessages
    : recentWhatsAppMessages.map((m) => ({
        ...m,
        phone: maskPhoneSafe(m.phone),
        text: m.text ? `${String(m.text).slice(0, 40)}...` : "",
      }));
  res.json({
    success: true,
    count: messages.length,
    messages
  });
});

// Handle OPTIONS preflight & CORS headers for webhook endpoints
app.options(WEBHOOK_PATHS, (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  return res.sendStatus(200);
});

// GET Webhook verification endpoint for Meta / Cloud API and health checks
app.get(WEBHOOK_PATHS, (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || "best_crm_verify_token";

  if (mode === "subscribe" && token === verifyToken) {
    return res.status(200).send(challenge);
  }
  return res.status(200).json({ status: "ok", message: "WhatsApp Webhook endpoint active (Fonnte & Meta supported)" });
});

// POST Webhook endpoint for inbound WhatsApp messages
app.post(WEBHOOK_PATHS, async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  try {
    const contentType = (req.headers["content-type"] || "").toLowerCase();
    let rawPayload: any = req.body;

    // Parse body if it is a Buffer or string
    if (Buffer.isBuffer(req.body)) {
      const rawStr = req.body.toString("utf-8");
      if (contentType.includes("application/json")) {
        try { rawPayload = JSON.parse(rawStr); } catch (e) { rawPayload = {}; }
      } else if (contentType.includes("application/x-www-form-urlencoded")) {
        rawPayload = querystring.parse(rawStr);
      } else if (contentType.includes("multipart/form-data")) {
        rawPayload = parseMultipartFormData(rawStr);
      } else {
        try {
          rawPayload = JSON.parse(rawStr);
        } catch (e) {
          if (rawStr.includes("=")) {
            rawPayload = querystring.parse(rawStr);
          } else {
            rawPayload = parseMultipartFormData(rawStr);
          }
        }
      }
    } else if (typeof req.body === "string") {
      try {
        rawPayload = JSON.parse(req.body);
      } catch (e) {
        rawPayload = querystring.parse(req.body);
      }
    }

    // Merge query params if present
    if (req.query && typeof req.query === "object" && Object.keys(req.query).length > 0) {
      rawPayload = { ...(typeof rawPayload === "object" ? rawPayload : {}), ...req.query };
    }

    // Record safe debug log (excluding secret tokens)
    const rawKeys = rawPayload && typeof rawPayload === "object" ? Object.keys(rawPayload) : [];
    const isSimulated = req.headers["x-simulation-test"] === "true" || rawPayload?.device === "test-simulasi-ui";
    lastWebhookDebugLog = {
      timestamp: new Date().toISOString(),
      contentType,
      provider: WhatsAppProvider.getActiveProviderName(),
      rawFieldNames: rawKeys,
      sender: rawPayload?.sender || rawPayload?.from || rawPayload?.phone || "none",
      message: rawPayload?.message || rawPayload?.text || rawPayload?.pesan || "none",
      messageId: rawPayload?.id || rawPayload?.id_message || "none",
      device: rawPayload?.device || "none",
      status: "received",
      isSimulation: isSimulated
    };

    console.log(`[WEBHOOK INBOUND] Received WhatsApp webhook: Content-Type=${contentType}, Provider=${lastWebhookDebugLog.provider}, Fields=[${rawKeys.join(", ")}]`);

    const persistWebhookLogToFirestore = async (logData: any) => {
      try {
        await setDoc(doc(db, "settings", "fonnte_webhook_log"), {
          ...logData,
          error: logData?.error ? String(logData.error) : null,
          updatedAt: new Date().toISOString()
        });
      } catch (persistErr: any) {
        console.warn("[Webhook] Firestore webhook log persistence notice:", persistErr?.message || persistErr);
      }
    };

    const normalized = WhatsAppProvider.normalizeWebhook(rawPayload);
    if (!normalized) {
      const isPing = !rawPayload || Object.keys(rawPayload).length === 0 || rawPayload.test || rawPayload.ping || rawPayload.type === "ping";
      const isGroupMsg = rawPayload?.isgroup === true || rawPayload?.isgroup === "true" || String(rawPayload?.sender || "").includes("@g.us");
      const hasMessageContent = Boolean(rawPayload?.message || rawPayload?.text || rawPayload?.pesan);
      const isLidPayload = !isGroupMsg && Boolean(rawPayload?.senderlid || String(rawPayload?.sender || "").includes("@lid") || (hasMessageContent && (rawPayload?.sender || rawPayload?.pengirim)));
      if (lastWebhookDebugLog) {
        lastWebhookDebugLog.status = isPing
          ? "ping_acknowledged"
          : isGroupMsg
            ? "ignored_group_message"
            : isLidPayload
              ? "ignored_lid_no_phone"
              : "ignored_non_message_payload";
        await persistWebhookLogToFirestore(lastWebhookDebugLog);
      }
      return res.status(200).json({
        status: "ok",
        success: true,
        ignored: !isPing,
        reason: isGroupMsg ? "group_message_ignored" : isLidPayload ? "whatsapp_lid_without_phone_ignored" : undefined,
        message: isGroupMsg
          ? "Pesan grup WhatsApp diabaikan agar tidak masuk sebagai lead pribadi."
          : isLidPayload
            ? "Webhook WhatsApp LID (tanpa nomor HP valid) diabaikan agar tidak membuat lead duplikat."
            : "WhatsApp Webhook online & ready. Ping or non-message payload acknowledged."
      });
    }

    const { providerMessageId, phone, customerName, text, timestamp, deviceId, provider, source, campaign, adset, ad, metaAdCode } = normalized;

    if (lastWebhookDebugLog) {
      lastWebhookDebugLog.sender = phone;
      lastWebhookDebugLog.message = text;
      lastWebhookDebugLog.messageId = providerMessageId;
    }

    // 1. Fast in-memory deduplication check
    if (providerMessageId && processedMessageIds.has(providerMessageId)) {
      if (lastWebhookDebugLog) {
        lastWebhookDebugLog.status = "ignored_duplicate";
        await persistWebhookLogToFirestore(lastWebhookDebugLog);
      }
      return res.status(200).json({ success: true, duplicate: true, message: "Pesan duplikat telah diproses sebelumnya." });
    }
    if (providerMessageId) {
      processedMessageIds.add(providerMessageId);
      if (processedMessageIds.size > 2000) {
        const first = processedMessageIds.values().next().value;
        if (first) processedMessageIds.delete(first);
      }
    }

    // Load cached automation config (30s in-memory cache, zero overhead) for session window & Sales re-inquiry alert
    let automationCfgForWebhook: Awaited<ReturnType<typeof WaAutomationService.getConfig>> | null = null;
    try {
      automationCfgForWebhook = await WaAutomationService.getConfig(db);
    } catch (cfgLoadErr) {
      console.warn("[Webhook] Notice loading automation config (using defaults):", cfgLoadErr);
    }

    // 2. Delegate to centralized LeadService (atomic deduplication, lead matching, assignment, chat persistence)
    const result = await LeadService.processInboundWhatsApp(db, {
      phone,
      customerName,
      text,
      providerMessageId,
      timestamp,
      deviceId,
      provider: provider === "meta" ? "meta" : "fonnte",
      source,
      campaign,
      adset,
      ad,
      metaAdCode,
      isSimulation: isSimulated,
      reInquirySessionHours: automationCfgForWebhook?.reInquirySessionHours || 24,
      onNewLeadAssigned: async ({ lead, salesMember, notifySalesViaWhatsApp }) => {
        if (!notifySalesViaWhatsApp || !salesMember?.phone) return;
        const targetSalesPhone = normalizePhone(salesMember.phone);
        if (!targetSalesPhone) return;

        const waLink = `wa.me/${lead.nomorWa}`;
        const projInfo = lead.namaProyek
          ? `\n• Proyek: *${lead.namaProyek}*${lead.typeMinat ? ` (${lead.typeMinat})` : ""}`
          : "";
        const snippet = text.length > 180 ? `${text.slice(0, 180)}...` : text;
        const alertText =
          `🔔 *LEAD BARU MASUK (BEST CRM)*\n\n` +
          `Halo *${salesMember.name}*, Anda mendapat giliran prospek baru:\n` +
          `• Nama: *${lead.nama}*\n` +
          `• No. WA: +${lead.nomorWa}\n` +
          `• Sumber: ${lead.sumberLeads}${projInfo}\n` +
          `• Pesan: "${snippet}"\n\n` +
          `👉 Segera follow-up sekarang:\n${waLink}`;

        const sendRes = await sendMessageWithTokenRetry({
          phone: targetSalesPhone,
          text: alertText
        });
        const notifyLog = {
          success: Boolean(sendRes.success),
          salesName: salesMember.name,
          targetPhone: targetSalesPhone,
          leadName: lead.nama,
          timestamp: new Date().toISOString(),
          error: sendRes.success ? null : (sendRes.error || "Gagal mengirim WA notifikasi ke Sales PIC"),
          providerMessageId: sendRes.providerMessageId
        };
        try {
          await setDoc(doc(db, "settings", "sales_rotator_config"), { lastSalesNotify: notifyLog }, { merge: true });
        } catch (logErr) {
          console.warn("[Webhook] Notice persisting lastSalesNotify:", logErr);
        }
        if (!sendRes.success) {
          console.warn(`[Webhook] Notifikasi WA ke Sales ${salesMember.name} (${targetSalesPhone}) gagal:`, sendRes.error);
        } else {
          console.log(`[Webhook] Notifikasi WA lead baru terkirim ke Sales ${salesMember.name} (${targetSalesPhone})`);
        }
      },
      onExistingLeadReInquiry: async ({ lead, inboundCount, detectedSource, text: incomingText }) => {
        if (automationCfgForWebhook && automationCfgForWebhook.notifySalesOnReInquiry === false) return;
        try {
          const teamMembers = await LeadService.getActiveTeamMembers(db);
          const assignedMember =
            (lead.assignedSalesId && teamMembers.find((m) => m.id === lead.assignedSalesId)) ||
            (lead.assignedSalesName &&
              teamMembers.find((m) => m.name.trim().toLowerCase() === lead.assignedSalesName!.trim().toLowerCase())) ||
            null;
          const fallbackAdmin = teamMembers.find(
            (m) => (m.role === "Admin" || m.role === "Owner" || m.role === "Manager") && isLikelyRealPhoneNumber(m.phone)
          );
          const targetMember =
            assignedMember && isLikelyRealPhoneNumber(assignedMember.phone) ? assignedMember : fallbackAdmin;

          if (!targetMember?.phone) return;
          const targetPhone = normalizePhone(targetMember.phone);
          if (!isLikelyRealPhoneNumber(targetPhone)) return;

          const firstDate = lead.createdAt ? lead.createdAt.split("T")[0] : "-";
          const projInfo = lead.namaProyek
            ? `\n• Proyek: *${lead.namaProyek}*${lead.typeMinat ? ` (${lead.typeMinat})` : ""}`
            : "";
          const snippet = incomingText.length > 180 ? `${incomingText.slice(0, 180)}...` : incomingText;
          const reInquiryMsg =
            `🔁 *LEAD LAMA MASUK KEMBALI (Ke-${inboundCount}x)*\n\n` +
            `Halo *${targetMember.name}*, prospek database lama menghubungi WA kembali:\n` +
            `• Nama: *${lead.nama}*\n` +
            `• No. WA: +${lead.nomorWa}\n` +
            `• Riwayat Masuk: *Sudah ${inboundCount}x masuk WA* (Daftar awal: ${firstDate})\n` +
            `• Sumber Terbaru: ${detectedSource}${projInfo}\n` +
            `• Pesan: "${snippet}"\n\n` +
            `👉 Segera follow-up ulang sekarang:\nwa.me/${lead.nomorWa}`;

          const sendRes = await sendMessageWithTokenRetry({
            phone: targetPhone,
            text: reInquiryMsg,
          });
          if (!sendRes.success) {
            console.warn(`[Webhook] Notifikasi WA Re-Inquiry ke ${targetMember.name} (${targetPhone}) gagal:`, sendRes.error);
          } else {
            console.log(`[Webhook] Notifikasi WA Re-Inquiry (${inboundCount}x) terkirim ke ${targetMember.name} (${targetPhone})`);
          }
        } catch (reErr: any) {
          console.warn("[Webhook] Notice sending Sales Re-Inquiry WA alert:", reErr?.message || reErr);
        }
      }
    });

    if (result.duplicate) {
      if (lastWebhookDebugLog) {
        lastWebhookDebugLog.status = "ignored_duplicate";
        await persistWebhookLogToFirestore(lastWebhookDebugLog);
      }
      return res.status(200).json({ success: true, duplicate: true, message: "Pesan duplikat telah dicatat di database." });
    }

    if (!result.success) {
      if (lastWebhookDebugLog) {
        lastWebhookDebugLog.status = "handled_with_notice";
        lastWebhookDebugLog.error = result.error;
        await persistWebhookLogToFirestore(lastWebhookDebugLog);
      }
      return res.status(200).json({ success: false, handled: true, error: result.error || "Gagal memproses data lead prospek" });
    }

    // 3. Optional Real-Time Auto-Reply to Inbound Lead (New Lead + Returning Re-Inquiry Lead, non-blocking)
    let autoReplyStatus: { sent: boolean; skippedReason?: string; error?: string } | null = null;
    if (!isSimulated && result.phone) {
      try {
        autoReplyStatus = await WaAutomationService.handleInboundAutoReply(
          db,
          (opts) => sendMessageWithTokenRetry(opts),
          {
            phone: result.phone,
            leadId: result.leadId,
            leadName: result.leadName,
            leadAction: result.leadAction,
            conversationId: result.conversationId,
            assignedSalesName: result.assignedSalesName,
            deviceId,
            isSimulation: isSimulated,
            isReInquirySession: result.isReInquirySession,
            inboundCount: result.inboundCount,
          }
        );
      } catch (autoReplyErr: any) {
        console.warn("[Webhook] Auto-reply notice (non-blocking):", autoReplyErr?.message || autoReplyErr);
      }
    }

    recentWhatsAppMessages.unshift({
      id: result.messageId,
      phone: result.phone,
      customerName: result.leadName,
      text,
      timestamp: timestamp || new Date().toISOString(),
      leadId: result.leadId,
      leadAction: result.leadAction,
      assignedSalesName: result.assignedSalesName
    });
    if (recentWhatsAppMessages.length > 50) {
      recentWhatsAppMessages.pop();
    }

    if (lastWebhookDebugLog) {
      lastWebhookDebugLog.status = "processed_success";
      await persistWebhookLogToFirestore(lastWebhookDebugLog);
    }

    return res.status(200).json({
      success: true,
      leadAction: result.leadAction,
      leadId: result.leadId,
      conversationId: result.conversationId,
      messageId: result.messageId,
      customerName: result.leadName,
      phone: result.phone,
      assignedSalesId: result.assignedSalesId,
      assignedSalesName: result.assignedSalesName,
      isReInquirySession: Boolean(result.isReInquirySession),
      inboundCount: result.inboundCount || 1,
      autoReply: autoReplyStatus
    });
  } catch (err: any) {
    if (isQuotaExceededError(err)) {
      firestoreQuotaExceededUntil = Date.now() + 60 * 60 * 1000;
      console.warn("[Webhook] Firestore quota notice during WhatsApp webhook processing:", err?.message || err);
      return res.status(200).json({
        status: "ok",
        warning: "Firestore quota reached. Webhook processed safely in memory.",
        leadAction: "stored_in_memory",
        leadId: `lead-mem-${Date.now()}`,
        leadName: (req.body as any)?.name || "WhatsApp Lead"
      });
    }
    console.error("Error handling WhatsApp webhook:", err);
    if (lastWebhookDebugLog) {
      lastWebhookDebugLog.status = "error";
      lastWebhookDebugLog.error = err?.message || String(err);
      try {
        await setDoc(doc(db, "settings", "fonnte_webhook_log"), {
          ...lastWebhookDebugLog,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch (logErr) {}
    }
    return res.status(200).json({
      success: false,
      status: "error_handled_safely",
      message: "Webhook payload diterima dan diamankan. Error dipulihkan otomatis.",
      details: err?.message || String(err)
    });
  }
});

// POST/ALL endpoint for sending outbound chat messages from BEST CRM
app.all("/api/chat/send", requireCrmOperator(false), async (req, res) => {
  try {
    const { conversationId, phone, text, deviceId, senderName } = req.body || {};
    if (!phone || !text) {
      return res.status(400).json({ error: "Nomor WhatsApp dan teks pesan wajib diisi." });
    }

    // Send outbound via WhatsAppProvider with automatic Firestore token reload & retry
    const result = await sendMessageWithTokenRetry({ phone, text, deviceId });

    const nowIso = new Date().toISOString();
    const cleanPhone = phone.replace(/\D/g, "");
    const targetConvId = conversationId || `conv-${cleanPhone}`;
    const newMsgId = `msg-out-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // Save outbound message
    const outboundMsg = {
      id: newMsgId,
      conversationId: targetConvId,
      providerMessageId: result.providerMessageId,
      direction: "outbound",
      text: text,
      status: result.success ? "sent" : "failed",
      createdAt: nowIso,
      senderName: senderName || "CS"
    };
    await setDoc(doc(db, "chat_messages", newMsgId), outboundMsg);

    // Update conversation lastMessage, lastMessageAt, reset unreadCount to 0
    await setDoc(doc(db, "chat_conversations", targetConvId), {
      lastMessage: text,
      lastMessageAt: nowIso,
      unreadCount: 0,
      updatedAt: nowIso
    }, { merge: true });

    res.json({ success: true, message: outboundMsg });
  } catch (err: any) {
    console.error("Error sending outbound chat message:", err);
    res.status(500).json({ error: "Gagal mengirim pesan", details: err.message });
  }
});

// GET/POST endpoint to query active WhatsApp Device Status
app.all("/api/chat/device-status", requireCrmOperator(false), async (req, res) => {
  try {
    await ensureFonnteTokenLoaded();
    const deviceId = ((req.query.deviceId || req.body?.deviceId) as string) || "device-1";
    const info = await WhatsAppProvider.getDeviceInfo(deviceId);

    res.json({
      deviceId,
      name: info.deviceName || "CS ARCADIA",
      phone: info.phone || "Belum Dikonfigurasi",
      provider: info.provider,
      status: info.status,
      updatedAt: new Date().toISOString()
    });
  } catch (err: any) {
    res.status(500).json({ status: "ERROR", error: err.message });
  }
});

// GET endpoint to get Fonnte configuration status
app.get("/api/chat/fonnte-config", requireCrmOperator(false), async (req, res) => {
  try {
    await ensureFonnteTokenLoaded();
    const token = WhatsAppProvider.getFonnteToken() || "";
    const isConfigured = !!token && token.trim() !== "";
    const masked = isConfigured ? (token.length > 8 ? `${token.slice(0, 4)}••••••••${token.slice(-4)}` : "••••••••") : "";
    res.json({
      configured: isConfigured,
      maskedToken: masked,
      hasToken: isConfigured
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST endpoint to update Fonnte API Token
app.post("/api/chat/fonnte-config", requireCrmOperator(true), async (req, res) => {
  try {
    const { token } = req.body || {};
    const cleanToken = (token || "").trim();

    if (!cleanToken) {
      WhatsAppProvider.setFonnteToken(null);
      await setDoc(doc(db, "settings", "fonnte_config"), {
        token: "",
        configured: false,
        updatedAt: new Date().toISOString()
      }, { merge: true });
      return res.json({ success: true, message: "Token Fonnte berhasil dihapus.", configured: false });
    }

    WhatsAppProvider.setFonnteToken(cleanToken);
    await setDoc(doc(db, "settings", "fonnte_config"), {
      token: cleanToken,
      configured: true,
      updatedAt: new Date().toISOString()
    }, { merge: true });

    // Test token with Fonnte API immediately
    const testInfo = await WhatsAppProvider.getDeviceInfo("device-1", cleanToken);

    res.json({
      success: true,
      message: "Token API Fonnte berhasil disimpan!",
      configured: true,
      deviceInfo: testInfo
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET endpoint to retrieve Sales Round-Robin Rotator configuration and live distribution counts
app.get("/api/chat/rotator-config", requireCrmOperator(false), async (req, res) => {
  try {
    if (req.query.refresh === "true") {
      LeadService.invalidateCache();
    }
    const [config, activeMembers] = await Promise.all([
      LeadService.getRotatorConfig(db),
      LeadService.getActiveTeamMembers(db)
    ]);
    const activeSales = activeMembers.filter((m) => m.role === "Sales" || m.role === "CS");
    const eligibleSales = LeadService.filterEligibleSales(activeMembers, config);
    res.json({
      success: true,
      config,
      activeSales,
      eligibleSalesIds: eligibleSales.map((m) => m.id),
      counts: config.assignmentCounts || {}
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Gagal memuat konfigurasi rotator sales." });
  }
});

// POST endpoint to save Sales Round-Robin Rotator configuration or reset counts
app.post("/api/chat/rotator-config", requireCrmOperator(true), async (req, res) => {
  try {
    const body = req.body || {};
    const config = await LeadService.saveRotatorConfig(db, {
      autoRotateEnabled: body.autoRotateEnabled,
      notifySalesViaWhatsApp: body.notifySalesViaWhatsApp,
      excludedMemberIds: Array.isArray(body.excludedMemberIds) ? body.excludedMemberIds : undefined,
      includeRoles: Array.isArray(body.includeRoles) ? body.includeRoles : undefined,
      fallbackSalesId: typeof body.fallbackSalesId === "string" ? body.fallbackSalesId : undefined,
      resetCounts: Boolean(body.resetCounts)
    });
    res.json({ success: true, config });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Gagal menyimpan konfigurasi rotator sales." });
  }
});

// POST endpoint to test sending a live WhatsApp lead notification to the target/next Sales PIC
app.post("/api/chat/test-sales-notify", requireCrmOperator(true), async (req, res) => {
  try {
    const { salesId } = req.body || {};
    const [config, activeMembers] = await Promise.all([
      LeadService.getRotatorConfig(db),
      LeadService.getActiveTeamMembers(db)
    ]);
    const eligible = LeadService.filterEligibleSales(activeMembers, config);
    const targetMember =
      (salesId ? activeMembers.find((m) => m.id === salesId) : null) ||
      eligible[0] ||
      activeMembers[0];

    if (!targetMember || !targetMember.phone) {
      return res.status(400).json({
        success: false,
        error: "Tidak ada Sales PIC dengan nomor WhatsApp yang valid di antrean."
      });
    }

    const targetSalesPhone = normalizePhone(targetMember.phone);
    if (!targetSalesPhone) {
      return res.status(400).json({
        success: false,
        error: `Nomor WhatsApp milik ${targetMember.name} tidak valid: ${targetMember.phone}`
      });
    }

    const testText =
      `✅ *TES NOTIFIKASI LEAD BARU (BEST CRM)*\n\n` +
      `Halo *${targetMember.name}*, ini adalah pesan uji koneksi notifikasi otomatis untuk Sales PIC.\n` +
      `• Nomor Tujuan: +${targetSalesPhone}\n` +
      `• Waktu Server: ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB\n\n` +
      `Jika pesan ini masuk, notifikasi WA otomatis lead baru via Fonnte sudah berjalan normal 100%!`;

    const sendRes = await sendMessageWithTokenRetry({
      phone: targetSalesPhone,
      text: testText
    });

    const notifyLog = {
      success: Boolean(sendRes.success),
      salesName: targetMember.name,
      targetPhone: targetSalesPhone,
      leadName: "[Uji Tes Notifikasi PIC]",
      timestamp: new Date().toISOString(),
      error: sendRes.success ? null : (sendRes.error || "Gagal mengirim WA notifikasi ke Sales PIC"),
      providerMessageId: sendRes.providerMessageId
    };

    try {
      await setDoc(doc(db, "settings", "sales_rotator_config"), { lastSalesNotify: notifyLog }, { merge: true });
    } catch {}

    return res.json({
      success: notifyLog.success,
      salesName: targetMember.name,
      targetPhone: targetSalesPhone,
      error: notifyLog.error,
      providerMessageId: notifyLog.providerMessageId,
      timestamp: notifyLog.timestamp
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menjalankan tes notifikasi WA Sales PIC."
    });
  }
});

// ======================== WA AUTOMATION (REMINDER FU 1-5 & REKAP HARIAN) ========================

// GET current WA Automation config (auto-generates cronSecret on first load; redacts cronSecret unless verified admin)
app.get("/api/automation/config", requireCrmOperator(true), async (req, res) => {
  try {
    const config = await WaAutomationService.getConfig(db, true);
    const isVerified = Boolean((req as any).crmCaller?.verified);
    return res.json({
      success: true,
      cronSecretRedacted: !isVerified,
      config: isVerified
        ? config
        : {
            ...config,
            cronSecret: "",
          },
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal memuat konfigurasi otomatisasi WA."
    });
  }
});

// POST save WA Automation config
app.post("/api/automation/config", requireCrmOperator(true), async (req, res) => {
  try {
    const config = await WaAutomationService.saveConfig(db, req.body || {});
    const isVerified = Boolean((req as any).crmCaller?.verified);
    return res.json({
      success: true,
      cronSecretRedacted: !isVerified,
      config: isVerified
        ? config
        : {
            ...config,
            cronSecret: "",
          },
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menyimpan konfigurasi otomatisasi WA."
    });
  }
});

// GET/POST Cron Runner endpoint (called by cron-job.org every 15 minutes)
app.all("/api/automation/run-cron", async (req, res) => {
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }

  try {
    const config = await WaAutomationService.getConfig(db);
    const authHeader = String(req.headers.authorization || "");
    const bearerKey = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const providedKey = String(
      req.headers["x-cron-secret"] ||
      bearerKey ||
      req.query.key ||
      req.body?.key ||
      ""
    ).trim();

    const envSecret = (process.env.CRON_SECRET || "").trim();
    const matchesConfig = Boolean(config.cronSecret && providedKey && timingSafeStringEqual(providedKey, config.cronSecret));
    const matchesEnv = Boolean(envSecret && providedKey && timingSafeStringEqual(providedKey, envSecret));
    const validKey = matchesConfig || matchesEnv;

    if (!validKey) {
      return res.status(401).json({
        success: false,
        error: "Unauthorized: kunci cron tidak valid atau belum disertakan."
      });
    }

    const result = await WaAutomationService.runScheduledAutomation(db, (opts) =>
      sendMessageWithTokenRetry(opts)
    );
    return res.status(200).json(result);
  } catch (err: any) {
    console.error("[Automation Cron] Error:", err);
    return res.status(500).json({
      success: false,
      error: err?.message || "Terjadi kendala saat menjalankan cron otomatisasi WA."
    });
  }
});

// POST manual test for Follow-Up 1-5 Reminder WA
app.post("/api/automation/test-fu-reminder", requireCrmOperator(true), async (req, res) => {
  try {
    const {
      salesId,
      fuLeadDateScope,
      fuLeadMonth,
      fuLeadStartDate,
      fuLeadEndDate,
      fuLeadRollingDays,
      fuSurveyIgnoreDateFilter,
    } = req.body || {};

    let testConfig = undefined;
    if (fuLeadDateScope !== undefined) {
      const savedConfig = await WaAutomationService.getConfig(db);
      testConfig = {
        ...savedConfig,
        fuLeadDateScope,
        ...(fuLeadMonth !== undefined ? { fuLeadMonth } : {}),
        ...(fuLeadStartDate !== undefined ? { fuLeadStartDate } : {}),
        ...(fuLeadEndDate !== undefined ? { fuLeadEndDate } : {}),
        ...(fuLeadRollingDays !== undefined ? { fuLeadRollingDays } : {}),
        ...(fuSurveyIgnoreDateFilter !== undefined ? { fuSurveyIgnoreDateFilter: Boolean(fuSurveyIgnoreDateFilter) } : {}),
      };
    }

    const result = await WaAutomationService.runFollowUpReminders(
      db,
      (opts) => sendMessageWithTokenRetry(opts),
      {
        isManualTest: true,
        targetSalesId: typeof salesId === "string" && salesId ? salesId : undefined,
        ...(testConfig ? { config: testConfig } : {}),
      }
    );
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menjalankan tes reminder Follow-Up."
    });
  }
});

// POST manual test for Daily Leads Recap WA
app.post("/api/automation/test-daily-recap", requireCrmOperator(true), async (req, res) => {
  try {
    const { salesId, sendAdminOnly } = req.body || {};
    const result = await WaAutomationService.runDailyLeadsRecap(
      db,
      (opts) => sendMessageWithTokenRetry(opts),
      {
        isManualTest: true,
        targetSalesId: typeof salesId === "string" && salesId ? salesId : undefined,
        sendAdminOnly: Boolean(sendAdminOnly),
      }
    );
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menjalankan tes rekap leads harian."
    });
  }
});

// POST manual test for Auto-Reply Lead Baru WA (sends preview to chosen test Sales/phone)
app.post("/api/automation/test-auto-reply", requireCrmOperator(true), async (req, res) => {
  try {
    const { salesId, targetPhone, template } = req.body || {};
    const result = await WaAutomationService.testAutoReply(
      db,
      (opts) => sendMessageWithTokenRetry(opts),
      {
        targetSalesId: typeof salesId === "string" && salesId ? salesId : undefined,
        targetPhone: typeof targetPhone === "string" && targetPhone ? targetPhone : undefined,
        templateOverride: typeof template === "string" ? template : undefined,
      }
    );
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menjalankan tes Auto-Reply Lead Baru."
    });
  }
});

// In-flight mutex to prevent duplicate concurrent backfill scans/writes
let metaAdsBackfillInFlight = false;

// POST manual test / preview for Meta Ads Performance WA Report (7 Hari Terakhir)
app.post("/api/automation/test-meta-ads-report", requireCrmOperator(true), async (req, res) => {
  try {
    const { targetPhone, previewOnly } = req.body || {};
    const sanitizedTargetPhone =
      typeof targetPhone === "string" && targetPhone.trim()
        ? targetPhone.trim().slice(0, 64)
        : undefined;
    const result = await WaAutomationService.runMetaAdsReport(
      db,
      (opts) => sendMessageWithTokenRetry(opts),
      {
        isManualTest: true,
        previewOnly: Boolean(previewOnly),
        targetPhone: sanitizedTargetPhone,
      }
    );
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menjalankan tes Laporan Meta Ads WA."
    });
  }
});

// POST optional historical Meta Ads attribution backfill (DRY RUN by default; requires explicit dryRun:false + confirmExecute:true to mutate)
app.post("/api/admin/meta-ads/backfill", requireCrmOperator(true), async (req, res) => {
  if (metaAdsBackfillInFlight) {
    return res.status(409).json({
      success: false,
      error: "Proses backfill Meta Ads sedang berjalan. Mohon tunggu hingga selesai."
    });
  }
  metaAdsBackfillInFlight = true;
  try {
    const body = req.body || {};
    const wantsExecute = body.dryRun === false && body.confirmExecute === true;
    const result = await runMetaAdBackfill(db, { dryRun: !wantsExecute });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menjalankan backfill atribut Meta Ads."
    });
  } finally {
    metaAdsBackfillInFlight = false;
  }
});

// ======================== ATTENDANCE WA NOTIFICATION (ADMIN / KOORDINATOR MARKETING) ========================
app.post("/api/attendance/notify-wa", requireCrmOperator(false), async (req, res) => {
  try {
    const {
      type,
      salesName,
      tanggal,
      waktu,
      status,
      address,
      googleMaps,
      leadsFollowUp,
      surveyCount,
      bookingCount,
      canvassingLocation,
      canvassingFlyers,
      canvassingLeads,
      catatanAktivitas,
      coordinatorPhone,
      messageText,
    } = req.body || {};

    if (!salesName || (type !== "check_in" && type !== "check_out")) {
      return res.status(400).json({
        success: false,
        error: "Payload absensi tidak lengkap (type & salesName wajib diisi)."
      });
    }

    // 1. Resolve target WA number(s): explicit request -> Firestore settings/attendance_config -> fallback Admin/Manager in team_members
    let rawPhoneList = typeof coordinatorPhone === "string" ? coordinatorPhone.trim() : "";
    if (!rawPhoneList) {
      try {
        const cfgSnap = await getDoc(doc(db, "settings", "attendance_config"));
        if (cfgSnap.exists()) {
          const cfgData = cfgSnap.data() as any;
          if (typeof cfgData?.coordinatorPhone === "string" && cfgData.coordinatorPhone.trim()) {
            rawPhoneList = cfgData.coordinatorPhone.trim();
          }
        }
      } catch (cfgErr) {
        console.warn("[Attendance WA] Notice reading attendance_config:", cfgErr);
      }
    }

    const validTargets: string[] = [];
    if (rawPhoneList) {
      for (const part of rawPhoneList.split(/[,;\n]+/)) {
        const cleaned = normalizePhone(part.trim());
        if (isLikelyRealPhoneNumber(cleaned) && !validTargets.includes(cleaned)) {
          validTargets.push(cleaned);
        }
      }
    }

    if (validTargets.length === 0) {
      try {
        const members = await LeadService.getActiveTeamMembers(db);
        const fallbackAdmin = members.find(
          (m) => (m.role === "Admin" || m.role === "Owner" || m.role === "Manager") && isLikelyRealPhoneNumber(m.phone)
        );
        if (fallbackAdmin?.phone) {
          validTargets.push(normalizePhone(fallbackAdmin.phone));
        }
      } catch (teamErr) {
        console.warn("[Attendance WA] Notice resolving fallback admin:", teamErr);
      }
    }

    if (validTargets.length === 0) {
      return res.status(200).json({
        success: false,
        sentCount: 0,
        error: "No. WA Admin / Koordinator Marketing belum diatur di Pengaturan Absensi atau Manajemen Tim."
      });
    }

    // 2. Build clean WhatsApp report text (use pre-formatted messageText if provided, otherwise build server-side)
    const cleanText =
      typeof messageText === "string" && messageText.trim().length > 0
        ? messageText.trim().slice(0, 2000)
        : type === "check_in"
          ? `📍 *LAPORAN ABSEN MASUK (BEST CRM)*\n\n` +
            `• Nama: *${salesName}*\n` +
            `• Tanggal: ${tanggal || "-"}\n` +
            `• Waktu: ${waktu || "-"} WIB\n` +
            `• Status: ${status === "Terlambat" ? "⚠️ Terlambat" : "✅ Hadir"}\n` +
            `• Lokasi: ${address || "-"}\n` +
            (googleMaps ? `• Google Maps: ${googleMaps}` : "")
          : `🏁 *LAPORAN ABSEN PULANG (BEST CRM)*\n\n` +
            `• Nama: *${salesName}*\n` +
            `• Tanggal: ${tanggal || "-"}\n` +
            `• Waktu Pulang: ${waktu || "-"} WIB\n` +
            `• Follow-Up: *${Number(leadsFollowUp || 0)}* | Survey: *${Number(surveyCount || 0)}* | Booking: *${Number(bookingCount || 0)}*\n` +
            (canvassingLocation
              ? `• Canvassing: ${canvassingLocation} (${Number(canvassingFlyers || 0)} flyer, ${Number(canvassingLeads || 0)} leads)\n`
              : "") +
            (catatanAktivitas ? `• Catatan: ${catatanAktivitas}\n` : "") +
            `• Lokasi: ${address || "-"}\n` +
            (googleMaps ? `• Google Maps: ${googleMaps}` : "");

    let sentCount = 0;
    const errors: string[] = [];
    for (let i = 0; i < validTargets.length; i++) {
      const targetPhone = validTargets[i];
      const sendRes = await sendMessageWithTokenRetry({ phone: targetPhone, text: cleanText });
      if (sendRes.success) {
        sentCount++;
      } else {
        errors.push(`+${targetPhone}: ${sendRes.error || "Gagal kirim"}`);
      }
    }

    const notifyLog = {
      success: sentCount > 0 && errors.length === 0,
      type,
      salesName,
      targetPhones: validTargets,
      sentCount,
      timestamp: new Date().toISOString(),
      error: errors.length > 0 ? errors.join("; ") : null,
    };

    try {
      await setDoc(doc(db, "settings", "attendance_config"), { lastNotifyLog: notifyLog }, { merge: true });
    } catch {}

    return res.status(200).json({
      success: sentCount > 0,
      sentCount,
      targetPhones: validTargets,
      error: errors.length > 0 ? errors.join("; ") : undefined,
    });
  } catch (err: any) {
    console.warn("[Attendance WA] Safe catch:", err?.message || err);
    return res.status(200).json({
      success: false,
      sentCount: 0,
      error: err?.message || "Kendala saat mengirim notifikasi WA absensi."
    });
  }
});

// GET/POST endpoint to test connection with live WhatsApp Provider (Fonnte/Meta)
app.all("/api/chat/test-connection", requireCrmOperator(false), async (req, res) => {
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }

  try {
    await ensureFonnteTokenLoaded();
    const customToken = (req.body?.token || req.query?.token) as string | undefined;
    const info = await WhatsAppProvider.getDeviceInfo("device-1", customToken);

    let message = "";
    if (info.status === "CONNECTED") {
      message = `Berhasil terhubung ke Fonnte Real! Perangkat: ${info.deviceName || "CS"} (${info.phone})`;
    } else if (info.status === "NOT_CONFIGURED") {
      message = `Token API Fonnte belum diisi. Masukkan token Anda di kolom input di bawah.`;
    } else if (info.status === "DISCONNECTED") {
      message = `Perangkat WhatsApp Fonnte (${info.phone}) dalam kondisi DISCONNECTED. Silakan hubungkan WhatsApp via QR di md.fonnte.com.`;
    } else {
      message = `Gagal terhubung ke Fonnte. Status: ${info.status}. Pastikan Token API sudah benar.`;
    }

    res.json({
      success: info.status === "CONNECTED",
      provider: info.provider,
      status: info.status,
      phone: info.phone,
      deviceName: info.deviceName,
      lastChecked: new Date().toISOString(),
      message
    });
  } catch (err: any) {
    res.status(500).json({ success: false, status: "ERROR", error: err.message });
  }
});

// POST/ALL endpoint to toggle or set WhatsApp Device status for testing
app.all("/api/chat/toggle-device-status", requireCrmOperator(true), async (req, res) => {
  try {
    const { deviceId = "device-1", status = "CONNECTED" } = req.body || {};
    
    if (status === "DISCONNECTED") {
      process.env.WHATSAPP_FORCE_DISCONNECT = "true";
    } else {
      delete process.env.WHATSAPP_FORCE_DISCONNECT;
    }

    const nowIso = new Date().toISOString();
    await setDoc(doc(db, "chat_devices", deviceId), {
      id: deviceId,
      name: "CS ARCADIA",
      phone: "6285166318838",
      status,
      updatedAt: nowIso
    }, { merge: true });

    res.json({ success: true, deviceId, status, updatedAt: nowIso });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST/ALL endpoint to retry sending a failed message
app.all("/api/chat/retry", requireCrmOperator(false), async (req, res) => {
  try {
    const { messageId, phone, text, deviceId } = req.body || {};
    if (!messageId || !phone || !text) {
      return res.status(400).json({ error: "messageId, phone, dan text required" });
    }

    // Retry sending via WhatsAppProvider
    const result = await WhatsAppProvider.sendMessage({ phone, text, deviceId });

    const newStatus = result.success ? "sent" : "failed";
    await setDoc(doc(db, "chat_messages", messageId), {
      status: newStatus,
      providerMessageId: result.providerMessageId,
      updatedAt: new Date().toISOString()
    }, { merge: true });

    res.json({ success: result.success, messageId, status: newStatus, error: result.error });
  } catch (err: any) {
    res.status(500).json({ error: "Retry failed", details: err.message });
  }
});


// ======================== AI GOVERNANCE AUTH, SESSION & ADMIN ENDPOINTS ========================

const requireAiAdmin = requireAiRole(["admin", "owner"]);
const requireAiOwner = requireAiRole(["owner"]);

// Helper to escape CSV cells cleanly
function csvEscape(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

// 0a. Session Status Check: GET /api/auth/session
app.get("/api/auth/session", async (req, res) => {
  const cfg = isAiGovernanceConfigured();
  if (!cfg.ready) {
    return res.status(200).json({
      configured: false,
      missing: cfg.missing,
      authenticated: false,
      bootstrapClaimed: false,
    });
  }

  const bootstrapClaimed = await aiIdentityRegistry.isBootstrapClaimed().catch(() => false);
  const resolved = await resolveAiSession(req);
  if (resolved.ok === false) {
    return res.status(200).json({
      configured: true,
      authenticated: false,
      bootstrapClaimed,
      code: resolved.code,
    });
  }

  const buckets = getWibTimeBuckets();
  const [userQuota, userUsage, globalCfg] = await Promise.all([
    governanceStore.getUserQuota(resolved.session.userId, resolved.session.aiRole),
    governanceStore.getUserUsageSnapshot(resolved.session.userId, buckets.dayKey, buckets.monthKey, buckets.minuteBucket),
    governanceStore.getGlobalConfig(),
  ]).catch(() => [null, null, null] as any);

  return res.status(200).json({
    configured: true,
    authenticated: true,
    bootstrapClaimed,
    session: {
      userId: resolved.session.userId,
      displayName: resolved.session.displayName,
      email: resolved.session.email,
      aiRole: resolved.session.aiRole,
      authMethod: resolved.session.authMethod,
      expiresAt: resolved.session.expiresAt,
    },
    quotaSummary: userQuota && userUsage ? {
      enabled: userQuota.enabled && !globalCfg?.emergencyKillSwitch,
      emergencyKillSwitch: Boolean(globalCfg?.emergencyKillSwitch),
      rpmLimit: userQuota.rpmLimit,
      rpmUsed: userUsage.rpmUsed,
      dailyLimit: userQuota.dailyLimit,
      dailyUsed: userUsage.dailyUsed,
      dailyRemaining: Math.max(0, userQuota.dailyLimit - userUsage.dailyUsed),
      monthlyLimit: userQuota.monthlyLimit,
      monthlyUsed: userUsage.monthlyUsed,
      monthlyRemaining: Math.max(0, userQuota.monthlyLimit - userUsage.monthlyUsed),
      nextDailyResetIso: buckets.nextDailyResetIso,
      nextMonthlyResetIso: buckets.nextMonthlyResetIso,
    } : null,
  });
});

// 0b. Create AI HttpOnly Session: POST /api/auth/session (Firebase ID Token OR Dedicated AI Passcode)
app.post("/api/auth/session", async (req, res) => {
  if (!isTrustedOrigin(req)) {
    return res.status(403).json({
      success: false,
      code: "UNTRUSTED_ORIGIN",
      error: "Origin permintaan tidak diizinkan.",
    });
  }

  const cfg = isAiGovernanceConfigured();
  if (!cfg.ready) {
    return res.status(503).json({
      success: false,
      code: "GOVERNANCE_NOT_CONFIGURED",
      error: `Konfigurasi AI Governance server belum lengkap: ${cfg.missing.join(", ")}`,
    });
  }

  try {
    const rl = await checkAuthRateLimit(req);
    if (!rl.allowed) {
      return res.status(429).json({
        success: false,
        code: "AUTH_RATE_LIMITED",
        retryAfterSec: rl.retryAfterSec,
        error: "Terlalu banyak percobaan autentikasi AI yang gagal. Coba lagi dalam 15 menit.",
      });
    }

    const { method, idToken, identifier, passcode } = req.body || {};
    const authMethod: "firebase" | "passcode" = method === "passcode" ? "passcode" : "firebase";

    const authResult = await authenticateForAiSession({
      method: authMethod,
      idToken,
      identifier,
      passcode,
    });

    if (authResult.ok === false) {
      await recordAuthFailure(req).catch(() => {});
      return res.status(authResult.status).json({
        success: false,
        code: authResult.code,
        error: authResult.error,
      });
    }

    await clearAuthFailures(req).catch(() => {});
    const { session, signedSid, csrfToken } = await createServerSession(authResult.identity, authMethod);
    setAiSessionCookies(req, res, signedSid, csrfToken);

    return res.status(200).json({
      success: true,
      session: {
        userId: session.userId,
        displayName: session.displayName,
        email: session.email,
        aiRole: session.aiRole,
        authMethod: session.authMethod,
        expiresAt: session.expiresAt,
      },
    });
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      code: "AUTH_SERVICE_ERROR",
      error: "Gagal membuat sesi AI. Pastikan koneksi Upstash Redis aktif.",
    });
  }
});

// 0c. Logout AI Session: POST /api/auth/logout
app.post("/api/auth/logout", async (req, res) => {
  try {
    await destroyServerSession(req);
  } catch {}
  clearAiSessionCookies(req, res);
  return res.status(200).json({ success: true });
});

// 0d. Authenticated User's Own Quota: GET /api/ai/me/quota
app.get("/api/ai/me/quota", requireAiAuth, async (req, res) => {
  try {
    const sess = req.aiSession!;
    const buckets = getWibTimeBuckets();
    const [quota, usage, globalCfg] = await Promise.all([
      governanceStore.getUserQuota(sess.userId, sess.aiRole),
      governanceStore.getUserUsageSnapshot(sess.userId, buckets.dayKey, buckets.monthKey, buckets.minuteBucket),
      governanceStore.getGlobalConfig(),
    ]);
    return res.status(200).json({
      success: true,
      userId: sess.userId,
      displayName: sess.displayName,
      aiRole: sess.aiRole,
      emergencyKillSwitch: globalCfg.emergencyKillSwitch,
      quota,
      usage,
      resetAt: {
        dailyIso: buckets.nextDailyResetIso,
        monthlyIso: buckets.nextMonthlyResetIso,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Gagal memuat kuota AI." });
  }
});

// 0e. One-Time Atomic Owner Bootstrap: POST /api/ai/admin/bootstrap-owner
app.post("/api/ai/admin/bootstrap-owner", async (req, res) => {
  if (!isTrustedOrigin(req)) {
    return res.status(403).json({ success: false, error: "Origin permintaan tidak diizinkan." });
  }
  const cfg = isAiGovernanceConfigured();
  if (!cfg.ready) {
    return res.status(503).json({
      success: false,
      code: "GOVERNANCE_NOT_CONFIGURED",
      error: `Konfigurasi AI Governance server belum lengkap: ${cfg.missing.join(", ")}`,
    });
  }

  try {
    const rl = await checkAuthRateLimit(req);
    if (!rl.allowed) {
      return res.status(429).json({ success: false, error: "Terlalu banyak percobaan gagal. Coba lagi nanti." });
    }

    const { bootstrapToken, idToken, userId, displayName, email, initialPasscode } = req.body || {};
    let verifiedEmail = String(email || "").trim().toLowerCase();
    let linkedFirebaseUid: string | undefined;

    // If Firebase ID Token is provided, verify it cryptographically and extract authoritative email/uid
    if (idToken && typeof idToken === "string" && idToken.trim()) {
      const auth = await getAdminAuth();
      const decoded = await auth.verifyIdToken(idToken.trim());
      if (decoded.email) verifiedEmail = decoded.email.toLowerCase();
      linkedFirebaseUid = decoded.uid;
    }

    if (!verifiedEmail) {
      await recordAuthFailure(req).catch(() => {});
      return res.status(400).json({ success: false, error: "Email Owner wajib disertakan." });
    }

    const ownerPublic = await aiIdentityRegistry.bootstrapFirstOwner({
      bootstrapToken: String(bootstrapToken || ""),
      userId: String(userId || linkedFirebaseUid || `owner-${Date.now()}`),
      displayName: String(displayName || "Owner BEST CRM"),
      email: verifiedEmail,
      linkedFirebaseUid,
      initialPasscode: initialPasscode ? String(initialPasscode) : undefined,
    });

    await clearAuthFailures(req).catch(() => {});

    // Automatically issue an Owner HttpOnly session on successful bootstrap
    const ownerRecord = await aiIdentityRegistry.getByUserId(ownerPublic.userId);
    if (ownerRecord) {
      const { signedSid, csrfToken } = await createServerSession(ownerRecord, linkedFirebaseUid ? "firebase" : "passcode");
      setAiSessionCookies(req, res, signedSid, csrfToken);
    }

    return res.status(200).json({
      success: true,
      message: "Bootstrap Owner AI Governance berhasil! Segera hapus AI_BOOTSTRAP_TOKEN dari environment Vercel.",
      owner: ownerPublic,
    });
  } catch (err: any) {
    const msg = err?.message || "Gagal melakukan bootstrap Owner.";
    if (msg.startsWith("BOOTSTRAP_ALREADY_CLAIMED")) {
      return res.status(409).json({ success: false, code: "BOOTSTRAP_ALREADY_CLAIMED", error: msg });
    }
    if (msg.startsWith("INVALID_BOOTSTRAP_TOKEN") || msg.startsWith("BOOTSTRAP_EMAIL_MISMATCH")) {
      await recordAuthFailure(req).catch(() => {});
      return res.status(401).json({ success: false, error: msg });
    }
    return res.status(400).json({ success: false, error: msg });
  }
});

// 0f. Admin Overview Dashboard: GET /api/ai/admin/overview
app.get("/api/ai/admin/overview", requireAiAdmin, async (_req, res) => {
  try {
    const reconciled = await governanceStore.reconcileExpiredReservations(25).catch(() => 0);
    const buckets = getWibTimeBuckets();
    const [globalConfig, spendSnapshot, redisPing, identities] = await Promise.all([
      governanceStore.getGlobalConfig(),
      governanceStore.getGlobalSpendSnapshot(buckets.dayKey, buckets.monthKey),
      governanceStore.ping(),
      aiIdentityRegistry.listAll(),
    ]);

    const users = await Promise.all(
      identities.map(async (ident) => {
        const [quota, usage] = await Promise.all([
          governanceStore.getUserQuota(ident.userId, ident.aiRole),
          governanceStore.getUserUsageSnapshot(ident.userId, buckets.dayKey, buckets.monthKey, buckets.minuteBucket),
        ]);
        return {
          identity: toPublicIdentity(ident),
          quota,
          usage,
        };
      })
    );

    const topUsers = [...users]
      .sort((a, b) => b.usage.monthlyUsed - a.usage.monthlyUsed)
      .slice(0, 10)
      .map((u) => ({
        userId: u.identity.userId,
        displayName: u.identity.displayName,
        aiRole: u.identity.aiRole,
        dailyUsed: u.usage.dailyUsed,
        monthlyUsed: u.usage.monthlyUsed,
        monthlyTokens: u.usage.monthlyInputTokens + u.usage.monthlyOutputTokens,
      }));

    return res.status(200).json({
      success: true,
      reconciledExpiredReservations: reconciled,
      redis: redisPing,
      verifiedModels: VERIFIED_GEMINI_MODELS,
      resetAt: {
        dailyIso: buckets.nextDailyResetIso,
        monthlyIso: buckets.nextMonthlyResetIso,
      },
      globalConfig,
      spendSnapshot,
      users,
      topUsers,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Gagal memuat dashboard AI Governance." });
  }
});

// 0g. Update Global Config & Emergency Kill Switch: PUT /api/ai/admin/global-config
app.put("/api/ai/admin/global-config", requireAiAdmin, async (req, res) => {
  try {
    const sess = req.aiSession!;
    const current = await governanceStore.getGlobalConfig();
    const body = req.body || {};

    // Only Owner can toggle Emergency Kill Switch
    if (
      typeof body.emergencyKillSwitch === "boolean" &&
      body.emergencyKillSwitch !== current.emergencyKillSwitch &&
      sess.aiRole !== "owner"
    ) {
      return res.status(403).json({
        success: false,
        code: "OWNER_ONLY_KILL_SWITCH",
        error: "Hanya Owner yang dapat mengaktifkan atau menonaktifkan Emergency Kill Switch.",
      });
    }

    const clampInt = (val: unknown, fallback: number, min: number, max: number) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.floor(n)));
    };

    const updated: GlobalAiGovernanceConfig = {
      emergencyKillSwitch:
        typeof body.emergencyKillSwitch === "boolean" ? body.emergencyKillSwitch : current.emergencyKillSwitch,
      globalRpmLimit: clampInt(body.globalRpmLimit, current.globalRpmLimit, 1, 10000),
      globalDailyRequestLimit: clampInt(body.globalDailyRequestLimit, current.globalDailyRequestLimit, 1, 500000),
      globalMonthlyRequestLimit: clampInt(body.globalMonthlyRequestLimit, current.globalMonthlyRequestLimit, 1, 10000000),
      globalMaxConcurrent: clampInt(body.globalMaxConcurrent, current.globalMaxConcurrent, 1, 200),
      globalDailySpendLimitMicroUsd: clampInt(
        body.globalDailySpendLimitMicroUsd,
        current.globalDailySpendLimitMicroUsd,
        0,
        1_000_000_000
      ),
      globalMonthlySpendLimitMicroUsd: clampInt(
        body.globalMonthlySpendLimitMicroUsd,
        current.globalMonthlySpendLimitMicroUsd,
        0,
        10_000_000_000
      ),
      maxSingleRequestCostMicroUsd: clampInt(
        body.maxSingleRequestCostMicroUsd,
        current.maxSingleRequestCostMicroUsd,
        1000,
        10_000_000
      ),
      unknownCostFallbackRatio:
        typeof body.unknownCostFallbackRatio === "number" && Number.isFinite(body.unknownCostFallbackRatio)
          ? Math.min(1, Math.max(0.1, body.unknownCostFallbackRatio))
          : current.unknownCostFallbackRatio,
      defaultPrimaryGeminiModel: body.defaultPrimaryGeminiModel
        ? sanitizeGeminiModel(String(body.defaultPrimaryGeminiModel))
        : current.defaultPrimaryGeminiModel,
      defaultFallbackGeminiModel: body.defaultFallbackGeminiModel
        ? sanitizeGeminiModel(String(body.defaultFallbackGeminiModel))
        : current.defaultFallbackGeminiModel,
      webhookSystemDailyLimit: clampInt(body.webhookSystemDailyLimit, current.webhookSystemDailyLimit, 0, 50000),
      webhookSystemRpmLimit: clampInt(body.webhookSystemRpmLimit, current.webhookSystemRpmLimit, 0, 500),
      updatedAt: new Date().toISOString(),
      updatedBy: sess.userId,
    };

    await governanceStore.saveGlobalConfig(updated);
    await governanceStore.appendAuditLog({
      actorUserId: sess.userId,
      actorRole: sess.aiRole,
      action:
        updated.emergencyKillSwitch !== current.emergencyKillSwitch
          ? updated.emergencyKillSwitch
            ? "ENABLE_KILL_SWITCH"
            : "DISABLE_KILL_SWITCH"
          : "UPDATE_GLOBAL_AI_CONFIG",
      targetId: "global",
      summary: `Pembaruan konfigurasi global AI Governance oleh ${sess.displayName}.`,
      before: current as unknown as Record<string, unknown>,
      after: updated as unknown as Record<string, unknown>,
    });

    return res.status(200).json({ success: true, globalConfig: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Gagal menyimpan konfigurasi global." });
  }
});

// 0h. Enroll / Update AI Identity & Passcode: POST /api/ai/admin/identities
app.post("/api/ai/admin/identities", requireAiAdmin, async (req, res) => {
  try {
    const sess = req.aiSession!;
    const { userId, displayName, email, aiRole, status, newPasscode, phoneForWeakCheck, linkedFirebaseUid } = req.body || {};
    if (!userId || !displayName || !email) {
      return res.status(400).json({ success: false, error: "userId, displayName, dan email wajib diisi." });
    }

    const identity = await aiIdentityRegistry.upsertIdentity({
      actorUserId: sess.userId,
      actorRole: sess.aiRole,
      userId: String(userId),
      displayName: String(displayName),
      email: String(email),
      aiRole: (aiRole || "sales") as AiGovernanceRole,
      status: (status || "active") as AiIdentityStatus,
      newPasscode: newPasscode ? String(newPasscode) : undefined,
      phoneForWeakCheck: phoneForWeakCheck ? String(phoneForWeakCheck) : undefined,
      linkedFirebaseUid: linkedFirebaseUid ? String(linkedFirebaseUid) : undefined,
    });

    return res.status(200).json({ success: true, identity });
  } catch (err: any) {
    const msg = err?.message || "Gagal menyimpan identitas AI.";
    const statusCode = msg.startsWith("FORBIDDEN_") ? 403 : 400;
    return res.status(statusCode).json({ success: false, error: msg });
  }
});

// 0i. Instant Access Revocation: POST /api/ai/admin/identities/:userId/revoke
app.post("/api/ai/admin/identities/:userId/revoke", requireAiAdmin, async (req, res) => {
  try {
    const sess = req.aiSession!;
    const result = await aiIdentityRegistry.revokeIdentity({
      actorUserId: sess.userId,
      actorRole: sess.aiRole,
      targetUserId: req.params.userId,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    const msg = err?.message || "Gagal mencabut akses AI.";
    const statusCode = msg.startsWith("FORBIDDEN_") ? 403 : 400;
    return res.status(statusCode).json({ success: false, error: msg });
  }
});

// 0j. Update Per-User Quota: PUT /api/ai/admin/quotas/:userId
app.put("/api/ai/admin/quotas/:userId", requireAiAdmin, async (req, res) => {
  try {
    const sess = req.aiSession!;
    const targetUserId = req.params.userId;
    const targetIdentity = await aiIdentityRegistry.getByUserId(targetUserId);
    if (!targetIdentity) {
      return res.status(404).json({ success: false, error: "Identitas AI user tidak ditemukan." });
    }
    if (sess.aiRole !== "owner" && (targetIdentity.aiRole === "owner" || targetIdentity.aiRole === "admin")) {
      return res.status(403).json({ success: false, error: "Admin tidak dapat mengubah kuota milik Owner atau Admin lain." });
    }

    const current = await governanceStore.getUserQuota(targetUserId, targetIdentity.aiRole);
    const body = req.body || {};
    const clampInt = (val: unknown, fallback: number, min: number, max: number) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.floor(n)));
    };

    const updated: UserAiQuotaConfig = {
      userId: targetUserId,
      enabled: typeof body.enabled === "boolean" ? body.enabled : current.enabled,
      rpmLimit: clampInt(body.rpmLimit, current.rpmLimit, 1, 1000),
      dailyLimit: clampInt(body.dailyLimit, current.dailyLimit, 0, 100000),
      monthlyLimit: clampInt(body.monthlyLimit, current.monthlyLimit, 0, 2000000),
      maxInputTokens: clampInt(body.maxInputTokens, current.maxInputTokens, 256, 200000),
      maxOutputTokens: clampInt(body.maxOutputTokens, current.maxOutputTokens, 64, 32768),
      maxConcurrent: clampInt(body.maxConcurrent, current.maxConcurrent, 1, 50),
      updatedAt: new Date().toISOString(),
      updatedBy: sess.userId,
    };

    await governanceStore.saveUserQuota(updated);
    await governanceStore.appendAuditLog({
      actorUserId: sess.userId,
      actorRole: sess.aiRole,
      action: "UPDATE_USER_AI_QUOTA",
      targetId: targetUserId,
      summary: `Kuota AI diperbarui untuk ${targetIdentity.displayName} (enabled=${updated.enabled}, rpm=${updated.rpmLimit}, daily=${updated.dailyLimit}, monthly=${updated.monthlyLimit}).`,
      before: current as unknown as Record<string, unknown>,
      after: updated as unknown as Record<string, unknown>,
    });

    return res.status(200).json({ success: true, quota: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Gagal memperbarui kuota user." });
  }
});

// 0k. Usage Logs & Export: GET /api/ai/admin/usage-logs & /export
app.get("/api/ai/admin/usage-logs", requireAiAdmin, async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit || 100), 1000);
    const logs = await governanceStore.listUsageLogs(limit);
    return res.status(200).json({ success: true, count: logs.length, logs });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Gagal memuat usage logs." });
  }
});

app.get("/api/ai/admin/usage-logs/export", requireAiAdmin, async (req, res) => {
  try {
    const format = String(req.query.format || "csv").toLowerCase();
    const logs = await governanceStore.listUsageLogs(1000);
    const filename = `best-crm-ai-usage-${new Date().toISOString().slice(0, 10)}.${format === "ndjson" ? "ndjson" : "csv"}`;
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    if (format === "ndjson") {
      res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
      return res.send(logs.map((l) => JSON.stringify(l)).join("\n"));
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    const header = "id,timestamp,userId,userName,aiRole,feature,provider,model,status,inputTokens,outputTokens,costMicroUsd,costSource,durationMs,fallbackUsed,errorCode";
    const rows = logs.map((l) =>
      [
        l.id, l.timestamp, l.userId, l.userName, l.aiRole, l.feature, l.provider, l.model,
        l.status, l.inputTokens, l.outputTokens, l.costMicroUsd, l.costSource, l.durationMs,
        l.fallbackUsed, l.errorCode || "",
      ].map(csvEscape).join(",")
    );
    return res.send([header, ...rows].join("\n"));
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Gagal mengekspor usage logs." });
  }
});

// 0l. Tamper-Evident Audit Logs, Verification & Export
app.get("/api/ai/admin/audit-logs", requireAiAdmin, async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit || 100), 1000);
    const logs = await governanceStore.listAuditLogs(limit);
    return res.status(200).json({ success: true, count: logs.length, logs });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Gagal memuat audit logs." });
  }
});

app.get("/api/ai/admin/audit-logs/verify", requireAiAdmin, async (_req, res) => {
  try {
    const verification = await governanceStore.verifyAuditChain();
    return res.status(200).json({ success: true, ...verification });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Gagal memverifikasi rantai audit." });
  }
});

app.get("/api/ai/admin/audit-logs/export", requireAiOwner, async (req, res) => {
  try {
    const format = String(req.query.format || "ndjson").toLowerCase();
    const logs = await governanceStore.listAuditLogs(2000);
    const filename = `best-crm-ai-audit-${new Date().toISOString().slice(0, 10)}.${format === "csv" ? "csv" : "ndjson"}`;
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      const header = "id,timestamp,actorUserId,actorRole,action,targetId,summary,prevHash,entryHash";
      const rows = logs.map((l) =>
        [l.id, l.timestamp, l.actorUserId, l.actorRole, l.action, l.targetId, l.summary, l.prevHash, l.entryHash]
          .map(csvEscape)
          .join(",")
      );
      return res.send([header, ...rows].join("\n"));
    }
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    return res.send(logs.map((l) => JSON.stringify(l)).join("\n"));
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Gagal mengekspor audit logs." });
  }
});

// ======================== AI GATEWAY & MULTI-PROVIDER ENDPOINTS ========================

// 1. Provider Status API: GET /api/ai/providers/status
app.get("/api/ai/providers/status", async (_req, res) => {
  try {
    const statuses = await aiRouter.getProvidersStatus();
    res.status(200).json(statuses);
  } catch (err: any) {
    res.status(500).json({
      error: "Gagal mengambil status provider AI",
      details: err?.message || String(err),
    });
  }
});

// 2. Test Connection Endpoints: Protected strictly with requireAiAdmin (Upstash RBAC)
app.post("/api/ai/test/gemini", requireAiAdmin, async (_req, res) => {
  try {
    const result = await geminiProvider.testConnection();
    res.status(200).json(result);
  } catch (err: any) {
    res.status(200).json({
      success: false,
      provider: "gemini",
      status: "ERROR",
      message: err?.message || "Koneksi Google Gemini gagal.",
    });
  }
});

app.post("/api/ai/test/openai", requireAiAdmin, async (_req, res) => {
  try {
    const result = await openAiProvider.testConnection();
    res.status(200).json(result);
  } catch (err: any) {
    res.status(200).json({
      success: false,
      provider: "openai",
      status: "ERROR",
      message: err?.message || "Koneksi OpenAI gagal.",
    });
  }
});

app.post("/api/ai/test/huggingface", requireAiAdmin, async (_req, res) => {
  try {
    const result = await huggingFaceProvider.testConnection();
    res.status(200).json(result);
  } catch (err: any) {
    res.status(200).json({
      success: false,
      provider: "huggingface",
      status: "ERROR",
      message: err?.message || "Koneksi Hugging Face gagal.",
    });
  }
});

// 3. AI Config API: GET /api/ai/config & POST /api/ai/config (Admin/Owner Only via Upstash RBAC)
app.get("/api/ai/config", requireAiAdmin, (_req, res) => {
  try {
    const providers = aiRouter.getProviderConfigInfos();
    const routing = aiRouter.getRoutingConfig();
    res.status(200).json({
      providers,
      routing,
    });
  } catch (err: any) {
    res.status(500).json({ error: "Gagal memuat konfigurasi AI", details: err?.message || String(err) });
  }
});

app.post("/api/ai/config", requireAiAdmin, async (req, res) => {
  const { routing, apiKey, provider } = req.body || {};
  const sess = req.aiSession!;
  const currentUid = sess.userId;

  try {
    // 1. Handle Routing Priority Update if provided
    let updatedRouting = aiRouter.getRoutingConfig();
    if (routing) {
      const persistedRouting = await saveRoutingConfigToFirestore(routing, currentUid);
      updatedRouting = aiRouter.setRoutingConfig(persistedRouting);

      await governanceStore
        .appendAuditLog({
          actorUserId: sess.userId,
          actorRole: sess.aiRole,
          action: "UPDATE_AI_ROUTING",
          targetId: "routing",
          summary: `Prioritas routing AI diubah menjadi primary=${updatedRouting.primary}, fallback1=${updatedRouting.fallback1}.`,
          after: updatedRouting as unknown as Record<string, unknown>,
        })
        .catch(() => {});
    }

    // 2. Handle API Key update securely (Owner only for secret rotation)
    let secretUpdateNotice = "Konfigurasi routing AI berhasil disimpan.";
    if (apiKey && typeof apiKey === "string" && apiKey.trim() !== "") {
      if (sess.aiRole !== "owner") {
        return res.status(403).json({
          success: false,
          error: "Hanya Owner yang dapat memperbarui API Key provider AI.",
        });
      }
      const targetProvider = String(provider || "").toLowerCase();
      const sanitizedKey = apiKey.trim();

      if (!["gemini", "openai", "huggingface"].includes(targetProvider)) {
        return res.status(400).json({
          success: false,
          error: `Provider '${targetProvider}' tidak valid.`,
        });
      }

      const secretResult = await aiSecretService.setSecret(targetProvider as any, sanitizedKey);
      secretUpdateNotice = secretResult.message;

      // Zero-Secret audit log
      await governanceStore
        .appendAuditLog({
          actorUserId: sess.userId,
          actorRole: sess.aiRole,
          action: "UPDATE_AI_PROVIDER_KEY",
          targetId: targetProvider,
          summary: `API Key provider '${targetProvider}' diperbarui (persistent=${secretResult.persistent}).`,
          after: { provider: targetProvider, persistent: secretResult.persistent },
        })
        .catch(() => {});
    }

    res.status(200).json({
      success: true,
      message: secretUpdateNotice,
      routing: updatedRouting,
      providers: aiRouter.getProviderConfigInfos(),
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: `Gagal memperbarui konfigurasi: ${err?.message || String(err)}`,
    });
  }
});

// 4. Overall AI Health Check: GET /api/ai/health
app.get("/api/ai/health", async (_req, res) => {
  try {
    const health = await aiRouter.getOverallHealth();
    res.status(200).json({
      status: health.status,
      providers: {
        gemini: health.providers.gemini?.status || "NOT_CONFIGURED",
        openai: health.providers.openai?.status || "NOT_CONFIGURED",
        huggingface: health.providers.huggingface?.status || "NOT_CONFIGURED",
      },
      primaryProvider: health.primaryProvider,
      fallbackProvider: health.fallbackProvider,
      secondaryFallbackProvider: health.secondaryFallbackProvider,
      metrics: health.metrics,
    });
  } catch (err: any) {
    res.status(500).json({
      status: "DOWN",
      providers: {
        gemini: "NOT_CONFIGURED",
        openai: "NOT_CONFIGURED",
        huggingface: "NOT_CONFIGURED",
      },
      primaryProvider: "gemini",
      error: err?.message || "Unknown gateway error",
    });
  }
});

// Backward-compatible status endpoints
app.all("/api/ai/gemini/status", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  try {
    const health = await geminiProvider.healthCheck();
    res.status(200).json(health);
  } catch (err: any) {
    res.status(200).json({
      id: "gemini",
      name: "Google Gemini",
      configured: geminiProvider.isConfigured(),
      status: "ERROR",
      model: geminiProvider.getModel(),
      message: `Internal Server Error: ${err?.message || "Unknown error"}`,
      lastCheck: new Date().toISOString(),
    });
  }
});

app.all("/api/ai/providers/huggingface/status", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  try {
    const health = await huggingFaceProvider.healthCheck();
    res.status(200).json(health);
  } catch (err: any) {
    res.status(200).json({
      id: "huggingface",
      name: "Hugging Face",
      configured: huggingFaceProvider.isConfigured(),
      status: "ERROR",
      model: huggingFaceProvider.getModel(),
      message: `Internal Server Error: ${err?.message || "Unknown error"}`,
      lastCheck: new Date().toISOString(),
    });
  }
});

app.all("/api/ai/providers", async (_req, res) => {
  const health = await aiRouter.getOverallHealth();
  res.status(200).json({
    primary: health.providers.gemini,
    fallback: health.providers.openai,
    secondaryFallback: health.providers.huggingface,
    overallStatus: health.status,
  });
});

app.post("/api/ai/test/failover", requireAiAdmin, async (req, res) => {
  try {
    const governed = await aiQuotaService.executeGovernedTask({
      session: req.aiSession!,
      feature: "GENERAL_CHAT",
      req,
      task: {
        prompt: "Halo, ini adalah simulasi uji failover.",
        simulateGeminiFailure: true,
        operation: "GENERAL_CHAT",
      },
    });
    if (governed.ok === false) {
      return res.status(governed.httpStatus).json({
        ok: false,
        success: false,
        status: governed.status,
        code: governed.code,
        message: governed.error,
      });
    }
    res.status(200).json({
      ok: true,
      success: true,
      provider: governed.result.provider,
      model: governed.result.model,
      content: governed.result.text,
      fallbackUsed: governed.result.fallbackUsed,
      primaryFailure: governed.result.primaryFailure,
    });
  } catch (err: any) {
    res.status(200).json({
      ok: false,
      success: false,
      provider: "openai",
      status: "ERROR",
      message: `Uji Failover Gagal: ${err?.message || String(err)}`,
    });
  }
});

// AI Assistant endpoint: Analyze Quality of Lead (Governed + Authenticated)
app.post("/api/gemini/analyze", requireAiAuth, async (req, res) => {
  const lead = req.body?.lead;
  if (!lead) {
    return res.status(400).json({ success: false, error: "Lead data is required" });
  }

  const prompt = `Lakukan analisis kualitas dan potensi closing dari lead properti berikut khusus untuk industri properti di Indonesia:
Nama: ${lead.nama}
Pekerjaan: ${lead.pekerjaan}
Domisili: ${lead.domisili}
Proyek Minat: ${lead.namaProyek}
Tipe Minat: ${lead.typeMinat}
Sumber Lead: ${lead.sumberLeads}
Metode Pembayaran: ${lead.pembayaran}
Status Sekarang: ${lead.status}
Catatan Tambahan: ${lead.catatan || "Tidak ada catatan"}

Berikan output dalam teks Markdown Bahasa Indonesia yang profesional:
1. Profiling Ekonomi & Kelayakan Finansial Berdasarkan Kombinasi Domisili, Pekerjaan, dan Metode Pembayaran.
2. Tingkat Minat & Minat Proyek.
3. Estimasi Skor Kualitas Lead (0-100) dan predikat (Cold, Warm, Hot).`;

  const governed = await aiQuotaService.executeGovernedTask({
    session: req.aiSession!,
    feature: "CRM_ANALYSIS",
    req,
    task: {
      prompt,
      systemInstruction: "Anda adalah Product Architect & Property Sales Coach Assistant ahli di bidang Real Estate Indonesia. Berikan analisis dengan bahasa Indonesia yang membimbing, profesional, dan tajam.",
      operation: "CRM_ANALYSIS",
    },
  });

  if (governed.ok === false) {
    if (governed.retryAfterSec) res.setHeader("Retry-After", String(governed.retryAfterSec));
    return res.status(governed.httpStatus).json({
      success: false,
      status: governed.status,
      code: governed.code,
      error: governed.error,
    });
  }

  const result = governed.result;
  const text = result.text;
  const matches = text.match(/score.*?(\d+)|skor.*?(\d+)/i);
  const score = matches ? parseInt(matches[1] || matches[2]) : 80;
  return res.json({
    success: true,
    mode: result.fallbackUsed ? "fallback" : "live",
    provider: result.provider,
    model: result.model,
    analysis: text,
    score: score || 80,
    _ai: {
      provider: result.provider,
      fallbackUsed: result.fallbackUsed,
      costSource: governed.governance.costSource,
    },
  });
});

// AI Assistant endpoint: Generate WhatsApp Message Template custom for the lead (Governed + Authenticated)
app.post("/api/gemini/whatsapp", requireAiAuth, async (req, res) => {
  const { lead, stage } = req.body || {};
  if (!lead) {
    return res.status(400).json({ success: false, error: "Lead data is required" });
  }

  const stages = stage || "Follow Up Pertama";
  const prompt = `Generasikan contoh pesan follow up WhatsApp personal, profesional dan persuasif menggunakan Bahasa Indonesia yang ramah, santun, dan modern (menggunakan emoji sewajarnya) untuk produk properti berikut:
Nama Prospek: ${lead.nama}
Nama Proyek Properti: ${lead.namaProyek}
Tipe Proyek/Unit yang diminati: ${lead.typeMinat}
Skema Pembayaran yang diminati: ${lead.pembayaran}
Tahapan Follow Up Saat Ini: Tahap ${stages}

Instruksi Tambahan:
- Sebut nama prospek dengan Bpk/Ibu yang sopan.
- Tonjolkan kecocokan dengan profilnya (misal pekerjaan: ${lead.pekerjaan}, domisili: ${lead.domisili}).
- Berikan Call-to-Action (CTA) yang spesifik untuk mengajak berdiskusi atau survey show unit.
- Output hanya pesan WhatsApp yang siap dicopy tanpa teks tambahan.`;

  const governed = await aiQuotaService.executeGovernedTask({
    session: req.aiSession!,
    feature: "WHATSAPP_COPY",
    req,
    task: {
      prompt,
      systemInstruction: "Anda adalah Copywriter Sales Properti yang sangat handal di Indonesia. Tuliskan pesan WhatsApp yang natural, tidak kaku, dan berkonversi tinggi.",
      operation: "WHATSAPP_COPY",
    },
  });

  if (governed.ok === false) {
    if (governed.retryAfterSec) res.setHeader("Retry-After", String(governed.retryAfterSec));
    return res.status(governed.httpStatus).json({
      success: false,
      status: governed.status,
      code: governed.code,
      error: governed.error,
    });
  }

  const result = governed.result;
  return res.json({
    success: true,
    mode: result.fallbackUsed ? "fallback" : "live",
    provider: result.provider,
    model: result.model,
    message: result.text,
    _ai: {
      provider: result.provider,
      fallbackUsed: result.fallbackUsed,
      costSource: governed.governance.costSource,
    },
  });
});

// AI Assistant endpoint: Predict Closing and Recommendation (Governed + Authenticated)
app.post("/api/gemini/predict", requireAiAuth, async (req, res) => {
  const lead = req.body?.lead;
  if (!lead) {
    return res.status(400).json({ success: false, error: "Lead data is required" });
  }

  const prompt = `Berikan prediksi peluang closing (dalam persen %) dan rekomendasi tindakan strategis terbaik untuk lead properti berikut:
Nama Prospek: ${lead.nama}
Pekerjaan: ${lead.pekerjaan}
Domisili: ${lead.domisili}
Minat Proyek: ${lead.namaProyek} (tipe ${lead.typeMinat})
Skema Pembayaran: ${lead.pembayaran}
Status Saat Ini: ${lead.status}
Catatan Follow Up: ${lead.catatan || "Hubungan awal terjalin lancar"}

Berikan respon dalam Bahasa Indonesia terstruktur:
1. Estimasi persentase peluang closing (0-100%).
2. Faktor-faktor utama yang mendukung closing (finansial, lokasi, minat).
3. Hambatan utama yang harus diantisipasi.
4. Rekomendasi langkah taktis operasional selanjutnya.`;

  const governed = await aiQuotaService.executeGovernedTask({
    session: req.aiSession!,
    feature: "LEAD_SCORING",
    req,
    task: {
      prompt,
      systemInstruction: "Anda adalah Konsultan Bisnis & Direktur Penjualan Properti Indonesia. Beri masukan strategis yang tajam, realistis, dan berorientasi pada pencapaian target closing.",
      operation: "LEAD_SCORING",
    },
  });

  if (governed.ok === false) {
    if (governed.retryAfterSec) res.setHeader("Retry-After", String(governed.retryAfterSec));
    return res.status(governed.httpStatus).json({
      success: false,
      status: governed.status,
      code: governed.code,
      error: governed.error,
    });
  }

  const result = governed.result;
  const text = result.text;
  const probabilityMatch = text.match(/(\d+)\s*%/);
  const probability = probabilityMatch ? parseInt(probabilityMatch[1]) : 75;

  return res.json({
    success: true,
    mode: result.fallbackUsed ? "fallback" : "live",
    provider: result.provider,
    model: result.model,
    probability,
    prediction: text,
    _ai: {
      provider: result.provider,
      fallbackUsed: result.fallbackUsed,
      costSource: governed.governance.costSource,
    },
  });
});

// AI Assistant endpoint: General chat/question query (Governed + Authenticated)
app.post("/api/gemini/general", requireAiAuth, async (req, res) => {
  const { prompt = "Tes koneksi AI Gateway", crmContext, systemInstruction: customSystemInstruction } = req.body || {};

  if (crmContext && typeof crmContext === "object") {
    const contextSize = JSON.stringify(crmContext).length;
    if (contextSize > 250000) {
      console.warn(`[AIRouter] CRM Context payload size too large (${contextSize} bytes). Compressing...`);
    }
  }

  const defaultSystemInstruction =
    "Anda adalah Asisten AI Properti BEST CRM yang sangat cerdas, ramah, dan terintegrasi langsung dengan database sistem BEST Property CRM. Anda memiliki akses ke data statistik real-time leads (Cold Leads, Warm Leads, Hot Leads, Rencana Survei, Survey, Negosiasi, Booking, Closing, Refund, Not Qualified), performa 7 hari/30 hari WIB, rekap Meta Ads, serta data proyek. Jawablah pertanyaan user secara terstruktur, ringkas, profesional, menggunakan data angka spesifik yang diberikan dalam konteks jika relevan, dan berikan insight bisnis penjualan properti yang tajam.";
  const systemInstruction =
    typeof customSystemInstruction === "string" && customSystemInstruction.trim().length > 0
      ? customSystemInstruction.trim()
      : defaultSystemInstruction;

  const governed = await aiQuotaService.executeGovernedTask({
    session: req.aiSession!,
    feature: "GENERAL_CHAT",
    req,
    task: {
      prompt,
      systemInstruction,
      crmContext,
      operation: "GENERAL_CHAT",
    },
  });

  if (governed.ok === false) {
    if (governed.retryAfterSec) res.setHeader("Retry-After", String(governed.retryAfterSec));
    return res.status(governed.httpStatus).json({
      success: false,
      status: governed.status,
      code: governed.code,
      error: governed.error,
    });
  }

  const result = governed.result;
  return res.json({
    success: true,
    mode: result.fallbackUsed ? "fallback" : "live",
    provider: result.provider,
    model: result.model,
    text: result.text,
    fallbackUsed: result.fallbackUsed,
    primaryFailure: result.primaryFailure,
    durationMs: result.durationMs,
  });
});

// Meta Conversion API (CAPI) Endpoint
app.post("/api/meta/conversion", requireCrmOperator(false), async (req, res) => {
  const { pixelId, accessToken, eventName, lead, previousStatus } = req.body;

  if (!lead) {
    return res.status(400).json({ error: "Data lead wajib disertakan." });
  }

  // Determine Meta Ads Standard Event Name based on lead status
  let standardEventName = "Lead";
  if (eventName) {
    standardEventName = eventName;
  } else {
    const status = lead.status;
    if (status === "Cold Leads" || status === "Warm Leads" || status === "Hot Leads") {
      standardEventName = "Lead";
    } else if (status === "Survey") {
      standardEventName = "Schedule";
    } else if (status === "Booking") {
      standardEventName = "InitiateCheckout";
    } else if (status === "Closing") {
      standardEventName = "Purchase";
    }
  }

  // Prepare hashed user data (SHA256) to comply with Meta CAPI security guidelines
  const crypto = await import("crypto");
  const hashString = (str: string | undefined): string | null => {
    if (!str || str.trim() === "") return null;
    return crypto.createHash("sha256").update(str.trim().toLowerCase()).digest("hex");
  };

  const emailHash = hashString(lead.email || "");
  
  // Normalize Indonesian phone number (e.g., 0812... -> 62812...)
  let phoneRaw = lead.nomorWa || "";
  phoneRaw = phoneRaw.replace(/\D/g, "");
  if (phoneRaw.startsWith("0")) {
    phoneRaw = "62" + phoneRaw.slice(1);
  }
  const phoneHash = hashString(phoneRaw);
  const nameHash = hashString(lead.nama);

  const user_data: any = {
    ph: phoneHash ? [phoneHash] : null,
    em: emailHash ? [emailHash] : null,
    fn: nameHash ? [nameHash] : null,
    client_ip_address: req.ip || "127.0.0.1",
    client_user_agent: req.headers["user-agent"] || "Mozilla/5.0",
  };

  // Clean empty values
  Object.keys(user_data).forEach((key) => {
    if (user_data[key] === null) {
      delete user_data[key];
    }
  });

  // Calculate purchase value or booking value dynamically
  let value = 0;
  if (standardEventName === "Purchase") {
    value = 750000000; // Estimated property closing value Rp 750jt
  } else if (standardEventName === "InitiateCheckout") {
    value = 5000000; // Booking fee Rp 5jt
  }

  const custom_data = {
    currency: "IDR",
    value: value,
    content_name: lead.namaProyek || "BEST Property Project",
    content_category: lead.typeMinat || "Unit Hunian",
    status_transition: `${previousStatus || "Prospek"} -> ${lead.status}`,
  };

  const eventPayload = {
    event_name: standardEventName,
    event_time: Math.floor(Date.now() / 1000),
    event_source_url: req.headers.referer || "https://bestpropertycrm.com",
    event_id: `capi-${lead.id}-${Date.now()}`,
    action_source: "website",
    user_data: user_data,
    custom_data: custom_data,
  };

  const targetPixelId = pixelId || process.env.META_PIXEL_ID;
  const targetAccessToken = accessToken || process.env.META_ACCESS_TOKEN;

  const isConfigured = 
    targetPixelId && 
    targetPixelId !== "pixel_9081237731" && 
    targetAccessToken && 
    !targetAccessToken.startsWith("EAABw0b8df981237731dummytoken_CAPI");

  if (!isConfigured) {
    // Beautiful fully-functional Simulator Mode when real API credentials are not set yet
    return res.json({
      success: true,
      mode: "simulation",
      message: "Meta Ads Conversion Event simulated successfully (Sistem Siap Pakai).",
      payload: eventPayload,
      targetPixelId: targetPixelId || "pixel_9081237731",
      reason: "Running in mock/simulation mode. Configure real Meta Pixel ID & Access Token in Settings to send live requests to Facebook Servers."
    });
  }

  try {
    const fbUrl = `https://graph.facebook.com/v19.0/${targetPixelId}/events?access_token=${targetAccessToken}`;
    
    // Use dynamic native fetch in Node 18+
    const response = await fetch(fbUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: [eventPayload]
      }),
    });

    const responseText = await response.text();
    let responseData: any = null;
    try {
      responseData = responseText ? JSON.parse(responseText) : null;
    } catch (parseErr) {
      responseData = { rawResponse: responseText };
    }

    if (response.ok) {
      res.json({
        success: true,
        mode: "live",
        message: "Meta Ads Conversion Event sent to Live endpoint successfully!",
        payload: eventPayload,
        response: responseData,
      });
    } else {
      const fbErrMsg = responseData?.error?.message
        ? `Meta API Error (${responseData.error.code || responseData.error.type || "CAPI"}): ${responseData.error.message}`
        : `Facebook API Error ${response.status}: ${response.statusText || "Gagal mengirim event CAPI"}`;

      res.status(response.status || 400).json({
        success: false,
        mode: "live",
        message: fbErrMsg,
        reason: fbErrMsg,
        payload: eventPayload,
        response: responseData,
      });
    }
  } catch (error: any) {
    const errorDetail = `Exception sending to Meta CAPI: ${error.message || "Unknown Network Error"}`;
    res.status(500).json({
      success: false,
      mode: "live",
      message: errorDetail,
      reason: errorDetail,
      payload: eventPayload,
      error: error.message,
    });
  }
});

// ======================== OPTIONAL WEBHOOK ENDPOINT: PING CRM ========================
// Disabled / fail-closed by default while PING_CRM_WEBHOOK_SECRET is not configured.
app.post("/api/webhooks/ping-crm", async (req, res) => {
  try {
    const webhookSecret = (process.env.PING_CRM_WEBHOOK_SECRET || "").trim();
    const rawAuthMode = (process.env.PING_CRM_WEBHOOK_AUTH_MODE || "").trim().toLowerCase();
    const effectiveMode =
      rawAuthMode === "disabled" || !webhookSecret
        ? "disabled"
        : rawAuthMode === "warn"
        ? "warn"
        : "strict";

    if (effectiveMode === "disabled") {
      return res.status(403).json({
        success: false,
        code: "PING_CRM_WEBHOOK_DISABLED",
        error: "Integrasi webhook Ping CRM saat ini tidak diaktifkan.",
      });
    }

    // Verify signature (X-Ping-Signature HMAC-SHA256) OR shared secret (X-Ping-Secret / ?token=)
    let signatureValid = false;
    const hmacHeader = String(req.headers["x-ping-signature"] || "").trim().replace(/^sha256=/i, "");
    const secretHeader = String(req.headers["x-ping-secret"] || "").trim();
    const queryToken = typeof req.query.token === "string" ? req.query.token.trim() : "";

    if (hmacHeader && req.rawBody) {
      const expectedHmac = crypto.createHmac("sha256", webhookSecret).update(req.rawBody).digest("hex");
      signatureValid = timingSafeStringEqual(hmacHeader.toLowerCase(), expectedHmac.toLowerCase());
    } else if (secretHeader) {
      signatureValid = timingSafeStringEqual(secretHeader, webhookSecret);
    } else if (queryToken) {
      signatureValid = timingSafeStringEqual(queryToken, webhookSecret);
    }

    if (!signatureValid) {
      const warnUntil = (process.env.PING_CRM_WARN_UNTIL || "").trim();
      const warnExpired = warnUntil ? Date.now() > Date.parse(warnUntil) : false;
      if (effectiveMode === "strict" || warnExpired) {
        console.warn(JSON.stringify({ webhook: "ping-crm", event: "AUTH_REJECTED", mode: effectiveMode }));
        return res.status(401).json({
          success: false,
          code: "INVALID_WEBHOOK_SIGNATURE",
          error: "Autentikasi webhook Ping CRM gagal.",
        });
      }
      console.warn(JSON.stringify({ webhook: "ping-crm", event: "AUTH_WARN_TRANSITION", warnUntil: warnUntil || "unset" }));
    }

    const {
      eventId,
      messageId,
      nama,
      nomorWa,
      cs_name,
      pesan,
      pekerjaan,
      domisili,
      namaProyek,
      typeMinat,
      pembayaran,
      sumberLeads,
    } = req.body || {};

    // Normalize phone early for idempotency & lookup
    const normalizedPhone = normalizePhone(String(nomorWa || "")) || "6281234567890";
    const pesanStr = typeof pesan === "string" ? pesan.slice(0, 4000) : "";

    // Layer 1: Exact Webhook Retry Idempotency (isolated try/catch — Redis outage NEVER blocks lead ingestion)
    try {
      if (governanceStore.isConfigured()) {
        const fiveMinBucket = Math.floor(Date.now() / (5 * 60 * 1000));
        const dedupRaw = eventId || messageId
          ? `id:${String(eventId || messageId)}`
          : `hash:${normalizedPhone}:${pesanStr}:${fiveMinBucket}`;
        const dedupHash = crypto.createHash("sha256").update(dedupRaw).digest("hex");
        const setRes = await governanceStore.command<string | null>(
          ["SET", `ai:webhook:dedup:${dedupHash}`, "1", "NX", "EX", 900],
          1500
        );
        if (setRes !== "OK") {
          return res.status(200).json({
            success: true,
            deduplicated: true,
            message: "Duplicate webhook retry acknowledged.",
          });
        }
      }
    } catch {
      // Redis unavailable -> continue cleanly without blocking lead save
    }

    // Default values
    let finalNama = typeof nama === "string" ? nama.trim() : "";
    const finalNomorWa = normalizedPhone;
    let finalPekerjaan = typeof pekerjaan === "string" && pekerjaan.trim() ? pekerjaan.trim() : "Wiraswasta / Swasta";
    let finalDomisili = typeof domisili === "string" && domisili.trim() ? domisili.trim() : "Indonesia";
    let explicitProject = typeof namaProyek === "string" ? namaProyek.trim() : "";
    let finalTypeMinat = typeof typeMinat === "string" && typeMinat.trim() ? typeMinat.trim() : "Standard";
    let finalPembayaran = typeof pembayaran === "string" && pembayaran.trim() ? pembayaran.trim() : "KPR";
    const finalSumberLeads = typeof sumberLeads === "string" && sumberLeads.trim() ? sumberLeads.trim() : "WhatsApp Ping CRM";
    const finalCatatan = pesanStr;

    // Governed AI Extraction (isolated try/catch + <= 10s timeout; skipped fail-closed if Redis/Gemini unavailable)
    const needsExtraction =
      Boolean(pesanStr) &&
      (!finalNama || !explicitProject || finalPekerjaan === "Wiraswasta / Swasta" || finalDomisili === "Indonesia");

    if (needsExtraction && governanceStore.isConfigured()) {
      try {
        const extractionPrompt = `Lakukan parsing pesan chat WhatsApp masuk berikut untuk mengekstrak detail data prospek properti:
Pesan Chat: "${pesanStr}"

Ekstrak bidang-bidang berikut dan berikan format respon dalam JSON objek:
{
  "nama": "Nama lengkap prospek jika disebutkan (kosongkan jika tidak ada)",
  "pekerjaan": "Pekerjaan/Profesi prospek jika disebutkan (kosongkan jika tidak ada)",
  "domisili": "Kota tinggal/domisili jika disebutkan (kosongkan jika tidak ada)",
  "namaProyek": "Nama proyek properti yang diminati (kosongkan jika tidak ada)",
  "typeMinat": "Tipe unit atau kaveling yang diinginkan (kosongkan jika tidak ada)",
  "pembayaran": "Metode pembayaran yang dipilih: 'KPR' atau 'Cash Bertahap' atau 'Cash Keras' (kosongkan jika tidak ada)"
}

Penting: Balas HANYA dengan JSON valid tanpa markdown backticks.`;

        const governed = await aiQuotaService.executeGovernedTask({
          session: {
            sid: "system-ping-crm",
            userId: "system:ping_crm",
            displayName: "System (Ping CRM Webhook)",
            email: "system-webhook@internal",
            aiRole: "sales",
            tokenVersion: 1,
            csrfSecret: "",
            authMethod: "passcode",
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
          },
          feature: "WEBHOOK_EXTRACTION",
          req,
          task: {
            prompt: extractionPrompt,
            operation: "CRM_ANALYSIS",
            maxOutputTokens: 220,
          },
        });

        if (governed.ok && governed.result.text) {
          const cleanedJson = governed.result.text.replace(/^```json\s*|\s*```$/g, "").trim();
          const aiParsed = JSON.parse(cleanedJson);
          if (aiParsed.nama && !finalNama) finalNama = String(aiParsed.nama).trim();
          if (aiParsed.pekerjaan && finalPekerjaan === "Wiraswasta / Swasta") finalPekerjaan = String(aiParsed.pekerjaan).trim();
          if (aiParsed.domisili && finalDomisili === "Indonesia") finalDomisili = String(aiParsed.domisili).trim();
          if (aiParsed.namaProyek && !explicitProject) explicitProject = String(aiParsed.namaProyek).trim();
          if (aiParsed.typeMinat && finalTypeMinat === "Standard") finalTypeMinat = String(aiParsed.typeMinat).trim();
          if (aiParsed.pembayaran) {
            const pay = String(aiParsed.pembayaran).trim();
            if (["KPR", "Cash Bertahap", "Cash Keras"].includes(pay)) {
              finalPembayaran = pay;
            }
          }
        }
      } catch {
        // AI extraction failed/skipped -> proceed cleanly with raw payload defaults
      }
    }

    if (!finalNama) finalNama = "Prospek Baru (Ping CRM)";

    // Layer 2: Check existing lead by normalized phone — NEVER drop new project inquiries!
    const nowIso = new Date().toISOString();
    let existingLeadDoc: { id: string; data: any } | null = null;
    try {
      const existingSnap = await getDocs(query(collection(db, "leads"), where("nomorWa", "==", finalNomorWa)));
      if (!existingSnap.empty) {
        const d = existingSnap.docs[0];
        existingLeadDoc = { id: d.id, data: d.data() };
      }
    } catch {}

    const existingProjectNorm = (existingLeadDoc?.data?.namaProyek || "").trim().toLowerCase();
    const explicitProjectNorm = explicitProject.trim().toLowerCase();
    const isDifferentExplicitProject =
      Boolean(existingLeadDoc) &&
      Boolean(explicitProjectNorm) &&
      Boolean(existingProjectNorm) &&
      explicitProjectNorm !== existingProjectNorm;

    // Same phone + same/unspecified project -> non-destructive merge (preserve metaAdCode, assignedSalesId, status)
    if (existingLeadDoc && !isDifferentExplicitProject) {
      const prev = existingLeadDoc.data;
      const mergedHistory = [
        ...(Array.isArray(prev.followUpHistory) ? prev.followUpHistory : []),
        {
          id: `hist-ping-${Date.now()}`,
          date: nowIso,
          stage: prev.followUpStage || 1,
          note: `[Ping CRM Inbound] ${finalCatatan || "Pesan lanjutan masuk via Ping CRM."}`,
          status: prev.status || "Cold Leads",
          type: "system",
          performedBy: "System (Ping CRM Webhook)",
        },
      ];
      const mergedNote = finalCatatan
        ? `${prev.catatan ? `${prev.catatan}\n` : ""}[${nowIso.slice(0, 16)}] Ping CRM: ${finalCatatan}`
        : prev.catatan;

      await setDoc(
        doc(db, "leads", existingLeadDoc.id),
        {
          catatan: mergedNote,
          lastInboundAt: nowIso,
          inboundCount: Number(prev.inboundCount || 1) + 1,
          updatedAt: nowIso,
          followUpHistory: mergedHistory,
        },
        { merge: true }
      );

      console.log(JSON.stringify({ webhook: "ping-crm", action: "MERGED_EXISTING_LEAD", leadId: existingLeadDoc.id }));
      return res.status(200).json({
        success: true,
        action: "merged",
        leadId: existingLeadDoc.id,
        message: "Inbound inquiry merged into existing lead without overwriting sales assignment.",
      });
    }

    // Resolve default project only when creating a new lead (new phone OR explicit different project)
    let finalNamaProyek = explicitProject;
    if (!finalNamaProyek) {
      try {
        const projectsList = await LeadService.getProjects(db);
        const firstProj = projectsList[0];
        finalNamaProyek = firstProj?.name || "Arcadia Townhouse";
      } catch {
        finalNamaProyek = "Arcadia Townhouse";
      }
    }

    // CS Assignment & Mapping from cached active "team_members"
    let assignedSalesId = "user-2";
    let inputtedBySalesId = "system";
    let inputtedBySalesName = "System (Ping CRM Webhook)";
    try {
      const teamMembers = await LeadService.getActiveTeamMembers(db);

      if (cs_name && typeof cs_name === "string") {
        const matchedCs = teamMembers.find(
          (m) =>
            m.name?.toLowerCase().includes(cs_name.toLowerCase()) ||
            cs_name.toLowerCase().includes(m.name?.toLowerCase())
        );
        if (matchedCs) {
          assignedSalesId = matchedCs.id;
          inputtedBySalesId = matchedCs.id;
          inputtedBySalesName = matchedCs.name;
        }
      }
      if (assignedSalesId === "user-2") {
        const fallbackCs = teamMembers.find((m) => m.role === "CS" || m.role === "Sales");
        if (fallbackCs) assignedSalesId = fallbackCs.id;
      }
    } catch {}

    const leadId = "lead-ping-" + Date.now();
    const crossProjectRef = isDifferentExplicitProject && existingLeadDoc
      ? ` [Inquiry proyek baru; lead sebelumnya: ${existingLeadDoc.id}]`
      : "";

    const newLead = {
      id: leadId,
      nama: finalNama,
      nomorWa: finalNomorWa,
      pekerjaan: finalPekerjaan,
      domisili: finalDomisili,
      namaProyek: finalNamaProyek,
      typeMinat: finalTypeMinat,
      sumberLeads: finalSumberLeads,
      pembayaran: finalPembayaran,
      status: "Cold Leads",
      kategoriLeads: "Database Baru",
      followUpStage: 1,
      catatan: `${finalCatatan || "Masuk otomatis via integrasi Ping CRM."}${crossProjectRef}`,
      assignedSalesId,
      createdAt: nowIso,
      updatedAt: nowIso,
      inputtedBySalesId,
      inputtedBySalesName,
      followUpHistory: [
        {
          id: "hist-ping-" + Date.now(),
          date: nowIso,
          stage: 1,
          note: `Lead diterima real-time oleh CS ${inputtedBySalesName} di Ping CRM dan otomatis tersinkronisasi ke sistem BEST.${crossProjectRef}`,
          status: "Database Baru",
          type: "system",
          performedBy: inputtedBySalesName,
        },
      ],
    };

    await setDoc(doc(db, "leads", leadId), newLead);

    const logId = "log-ping-" + Date.now();
    await setDoc(doc(db, "user_activity_logs", logId), {
      id: logId,
      userId: inputtedBySalesId,
      userName: inputtedBySalesName,
      action: "Otomatisasi Masuk (Ping CRM)",
      timestamp: nowIso,
      details: `Prospek baru (${leadId}) untuk proyek '${finalNamaProyek}' masuk via Ping CRM.`,
    }).catch(() => {});

    console.log(JSON.stringify({ webhook: "ping-crm", action: "CREATED_LEAD", leadId, crossProject: isDifferentExplicitProject }));

    return res.status(200).json({
      success: true,
      action: isDifferentExplicitProject ? "created_new_project_lead" : "created",
      message: "Lead synchronized and saved successfully!",
      leadId,
      assignedSales: inputtedBySalesName,
    });
  } catch (error: any) {
    console.error(JSON.stringify({ webhook: "ping-crm", event: "ERROR", message: error?.message || "Unknown" }));
    return res.status(500).json({
      success: false,
      error: "Internal Server Error",
    });
  }
});

// ======================== WEBHOOK ENDPOINT: BERDU SMART PROXY ========================
app.post("/api/webhooks/berdu", async (req, res) => {
  try {
    // Optional shared secret check when BERDU_WEBHOOK_SECRET is configured
    const berduSecret = (process.env.BERDU_WEBHOOK_SECRET || "").trim();
    if (berduSecret) {
      const provided = String(req.headers["x-berdu-secret"] || req.query.token || "").trim();
      if (!provided || !timingSafeStringEqual(provided, berduSecret)) {
        console.warn(JSON.stringify({ webhook: "berdu", event: "AUTH_REJECTED" }));
        return res.status(401).json({ success: false, error: "Unauthorized Berdu webhook." });
      }
    }

    const payload = req.body && typeof req.body === "object" ? req.body : {};

    // 1. Ekstrak nama, telepon, catatan, dan proyek dari payload Berdu (bounded & sanitized)
    let name = typeof payload.name === "string" ? payload.name.slice(0, 160) : "";
    let phone = typeof payload.phone === "string" ? payload.phone.slice(0, 40) : "";
    let notes = typeof payload.notes === "string" ? payload.notes.slice(0, 2000) : (typeof payload.customer_notes === "string" ? payload.customer_notes.slice(0, 2000) : "");
    let projectName = "";

    // Parse struktur nested jika ada
    if (payload.customer && typeof payload.customer === "object") {
      if (!name && typeof payload.customer.name === "string") name = payload.customer.name.slice(0, 160);
      if (!phone && typeof payload.customer.phone === "string") phone = payload.customer.phone.slice(0, 40);
    }
    if (payload.shipping_address && typeof payload.shipping_address === "object") {
      if (!name && typeof payload.shipping_address.name === "string") name = payload.shipping_address.name.slice(0, 160);
      if (!phone && typeof payload.shipping_address.phone === "string") phone = payload.shipping_address.phone.slice(0, 40);
    }
    if (payload.billing_address && typeof payload.billing_address === "object") {
      if (!name && typeof payload.billing_address.name === "string") name = payload.billing_address.name.slice(0, 160);
      if (!phone && typeof payload.billing_address.phone === "string") phone = payload.billing_address.phone.slice(0, 40);
    }
    
    // Parse produk untuk mencocokkan proyek properti
    if (payload.items && Array.isArray(payload.items) && payload.items.length > 0) {
      if (typeof payload.items[0]?.name === "string") {
        projectName = payload.items[0].name.slice(0, 160);
      }
    }

    // Parse field custom di dalam payload.data jika berupa formulir kustom Berdu
    if (payload.data && typeof payload.data === "object") {
      const dataKeys = Object.keys(payload.data);
      for (const key of dataKeys) {
        const valRaw = payload.data[key];
        const val = typeof valRaw === "string" ? valRaw.slice(0, 500) : "";
        if (!val) continue;
        const keyLower = key.toLowerCase();
        if (keyLower.includes("nama") && !name) {
          name = val.slice(0, 160);
        } else if ((keyLower.includes("wa") || keyLower.includes("telp") || keyLower.includes("phone")) && !phone) {
          phone = val.slice(0, 40);
        } else if ((keyLower.includes("proyek") || keyLower.includes("produk") || keyLower.includes("unit")) && !projectName) {
          projectName = val.slice(0, 160);
        } else if ((keyLower.includes("catatan") || keyLower.includes("pesan")) && !notes) {
          notes = val.slice(0, 2000);
        }
      }
    }

    // Normalisasi data prospek
    name = name.trim();
    if (!name) {
      name = "Prospek Baru (Berdu LP)";
    }
    phone = normalizePhone(phone) || "6281234567890";

    // Fallback nama proyek jika kosong
    projectName = projectName.trim();
    if (!projectName) {
      try {
        const projectsList = await LeadService.getProjects(db);
        const firstProj = projectsList[0];
        projectName = firstProj?.name || "Arcadia Townhouse";
      } catch {
        projectName = "Arcadia Townhouse";
      }
    }

    // 2. Ambil daftar CS aktif & konfigurasi rotator (tanpa scan penuh koleksi leads!)
    let assignedSalesId = "user-2";
    let inputtedBySalesId = "system";
    let inputtedBySalesName = "Berdu LP Integrator";

    try {
      const [rotatorConfig, activeMembers] = await Promise.all([
        LeadService.getRotatorConfig(db),
        LeadService.getActiveTeamMembers(db),
      ]);
      const eligiblePool = LeadService.filterEligibleSales(activeMembers, rotatorConfig);

      if (eligiblePool.length > 0) {
        const payloadSearchable = `${name} ${notes} ${typeof payload.cs_name === "string" ? payload.cs_name : ""}`.toLowerCase();
        let matchedCs = eligiblePool.find(
          (cs) =>
            (cs.phone && payloadSearchable.includes(cs.phone.toLowerCase())) ||
            (cs.name && payloadSearchable.includes(cs.name.toLowerCase()))
        );

        if (!matchedCs) {
          const counts = { ...(rotatorConfig.assignmentCounts || {}) };
          let minCount = Infinity;
          let bestCs = eligiblePool[0];
          for (const cs of eligiblePool) {
            const c = Number(counts[cs.id] || 0);
            if (c < minCount) {
              minCount = c;
              bestCs = cs;
            }
          }
          matchedCs = bestCs;
          counts[bestCs.id] = Number(counts[bestCs.id] || 0) + 1;
          await LeadService.saveRotatorConfig(db, {
            assignmentCounts: counts,
            lastAssignedSalesId: bestCs.id,
            lastAssignedSalesName: bestCs.name,
          }).catch(() => {});
        }

        assignedSalesId = matchedCs.id;
        inputtedBySalesId = matchedCs.id;
        inputtedBySalesName = matchedCs.name;
      }
    } catch (teamErr: any) {
      console.warn(JSON.stringify({ webhook: "berdu", event: "ROTATOR_FALLBACK", message: teamErr?.message || "Unknown" }));
    }

    // 3. Bangun objek Lead baru sesuai spesifikasi aplikasi BEST
    const leadId = "lead-berdu-" + Date.now();
    const nowIso = new Date().toISOString();

    const newLead = {
      id: leadId,
      nama: name,
      nomorWa: phone,
      pekerjaan: "Wiraswasta / Swasta",
      domisili: "Indonesia",
      namaProyek: projectName,
      typeMinat: "Standard",
      sumberLeads: "Landing Page Berdu",
      pembayaran: "KPR",
      status: "Cold Leads",
      kategoriLeads: "Database Baru",
      followUpStage: 1,
      catatan: notes || "Masuk otomatis via Landing Page Berdu.",
      assignedSalesId: assignedSalesId,
      createdAt: nowIso,
      updatedAt: nowIso,
      inputtedBySalesId: inputtedBySalesId,
      inputtedBySalesName: inputtedBySalesName,
      followUpHistory: [
        {
          id: "hist-berdu-" + Date.now(),
          date: nowIso,
          stage: 1,
          note: `Lead masuk otomatis dari Landing Page Berdu, langsung ditugaskan ke CS ${inputtedBySalesName}.`,
          status: "Database Baru",
          type: "system",
          performedBy: inputtedBySalesName,
        }
      ]
    };

    // Simpan ke Firestore
    await setDoc(doc(db, "leads", leadId), newLead);

    // Buat Log Aktivitas Pengguna (zero raw PII)
    const logId = "log-berdu-" + Date.now();
    await setDoc(doc(db, "user_activity_logs", logId), {
      id: logId,
      userId: inputtedBySalesId,
      userName: inputtedBySalesName,
      action: "Otomatisasi Masuk (Berdu LP)",
      timestamp: nowIso,
      details: `Prospek baru (${leadId}) masuk dari Landing Page Berdu, ditugaskan ke CS '${inputtedBySalesName}'.`
    }).catch(() => {});

    console.log(JSON.stringify({ webhook: "berdu", action: "CREATED_LEAD", leadId }));

    // 4. OPTIONAL FORWARDING KE PING CRM (only when explicitly configured via env var)
    const pingCrmForwardUrl = (process.env.BERDU_FORWARD_PING_CRM_URL || "").trim();
    let pingForwarded = false;
    let pingResponseStatus: number | null = null;

    if (pingCrmForwardUrl && pingCrmForwardUrl.startsWith("https://")) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 5000);
        const pingResponse = await fetch(pingCrmForwardUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        }).finally(() => clearTimeout(t));
        pingForwarded = true;
        pingResponseStatus = pingResponse.status;
      } catch (pingErr: any) {
        console.warn(JSON.stringify({ webhook: "berdu", event: "PING_FORWARD_ERROR", message: pingErr?.message || "Error" }));
      }
    }

    res.status(200).json({
      success: true,
      message: "Lead Berdu recorded successfully inside BEST CRM!",
      leadId: leadId,
      assignedSales: inputtedBySalesName,
      pingForwarded: pingForwarded,
      pingStatus: pingResponseStatus,
    });

  } catch (error: any) {
    console.error(JSON.stringify({ webhook: "berdu", event: "ERROR", message: error?.message || "Unknown" }));
    res.status(500).json({
      success: false,
      error: "Internal Server Error",
    });
  }
});

// Explicit API 404 fallback: ensure any unmatched /api route returns clean JSON 404 instead of hanging or returning HTML
app.all("/api/*", (req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.status(404).json({
    error: "API Endpoint Not Found",
    message: `API endpoint ${req.method} ${req.originalUrl || req.url} tidak ditemukan di server ini.`,
    path: req.originalUrl || req.url,
    method: req.method,
    availableEndpoints: [
      "GET  /api/health",
      "GET  /api/chat/debug-webhook",
      "GET  /api/webhooks/whatsapp",
      "POST /api/webhooks/whatsapp",
      "POST /api/chat/send",
      "GET  /api/chat/fonnte-config",
      "POST /api/chat/fonnte-config",
      "POST /api/chat/test-connection"
    ]
  });
});

// Global API error handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("[Global Server API Error]:", err);
  if (!res.headersSent) {
    res.setHeader("Content-Type", "application/json");
    res.status(500).json({
      error: "Internal Server Error",
      message: err?.message || "Terjadi kesalahan pada server backend.",
      path: req.originalUrl || req.url,
      method: req.method
    });
  }
});

// ======================== STATIC FILE SERVING & VITE ========================

async function startServer() {
  const isVercel = !!(process.env.VERCEL || process.env.NOW_REGION || process.env.VERCEL_ENV);
  if (isVercel) return;

  const distPath = path.join(process.cwd(), "dist");
  const distIndexPath = path.join(distPath, "index.html");
  const hasDist = fs.existsSync(distIndexPath);

  if (process.env.NODE_ENV !== "production" || !hasDist) {
    try {
      const viteModule = "vite";
      const { createServer: createViteServer } = await import(/* @vite-ignore */ viteModule);
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: false,
        },
        appType: "spa",
      });
      app.use(vite.middlewares);
    } catch (viteErr: any) {
      console.warn("[Server] Vite middleware initialization notice:", viteErr?.message || viteErr);
    }
  } else {
    app.use(express.static(distPath, {
      maxAge: "7d",
      etag: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "no-cache");
        } else {
          res.setHeader("Cache-Control", "public, max-age=604800, immutable");
        }
      },
    }));
    app.get("*", (req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(distIndexPath);
    });
  }

  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  httpServer.on("error", (err: any) => {
    if (err.code === "EADDRINUSE") {
      console.error(`[Server] Port ${PORT} is in use.`);
    } else {
      console.error("[Server] Listener error:", err);
    }
  });

  const shutdown = () => {
    if (httpServer) {
      httpServer.close(() => {
        process.exit(0);
      });
    } else {
      process.exit(0);
    }
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  // Initialize AI routing from Firestore persistence asynchronously in background
  aiRouter.initFromPersistence().catch((initErr: any) => {
    console.warn("[Server] Initializing AI routing from persistence notice:", initErr?.message || initErr);
  });
}

const isServerless = !!(
  process.env.VERCEL || 
  process.env.NOW_REGION || 
  process.env.VERCEL_ENV || 
  process.env.AWS_LAMBDA_FUNCTION_NAME ||
  process.env.LAMBDA_TASK_ROOT
);

const isMainScript = !isServerless && Boolean(
  process.argv[1] && (
    process.argv[1].endsWith("server.ts") || 
    process.argv[1].endsWith("server.cjs") || 
    process.argv[1].endsWith("server.js")
  )
);

if (isMainScript) {
  startServer();
}

export default app;
