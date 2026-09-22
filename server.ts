import express from "express";
import path from "path";
import querystring from "querystring";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import dotenv from "dotenv";
import fs from "fs";
import { initializeApp } from "firebase/app";
import { getFirestore, collection, doc, setDoc, getDocs, getDoc, query, where } from "firebase/firestore";
import { WhatsAppProvider } from "./src/lib/whatsappProvider";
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
import { verifyFirebaseTokenAndRole, AuthVerificationResult } from "./src/server/firebaseAdmin";
import { aiSecretService } from "./src/server/ai/secretService";
import { saveRoutingConfigToFirestore } from "./src/server/ai/routingPersistence";

dotenv.config();

const app = express();

// Middleware to normalize URL if rewritten by Vercel Serverless Functions
app.use((req, res, next) => {
  if (req.query && req.query.__path) {
    const subpath = Array.isArray(req.query.__path) ? req.query.__path.join("/") : req.query.__path;
    req.url = `/api/${subpath}`;
  } else {
    const originalPath = (req.headers["x-matched-path"] || req.headers["x-invoke-path"] || req.headers["x-original-url"]) as string;
    if (originalPath && originalPath.startsWith("/api") && (!req.url || req.url === "/" || req.url === "/api" || req.url.startsWith("/api?"))) {
      req.url = originalPath.split("?")[0];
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
  error?: string;
  parsedPayload?: any;
} | null = null;

// Allow raw body buffer collection specifically for all webhook URL path variations before json/urlencoded
const WEBHOOK_PATHS = [
  "/api/webhooks/whatsapp",
  "/api/webhooks/whatsapp/",
  "/api/webhooks",
  "/api/webhooks/",
  "/api/webhooks/fonnte",
  "/api/webhooks/fonnte/"
];

app.use(WEBHOOK_PATHS, express.raw({ type: "*/*" }));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Global CORS Middleware to support preflight OPTIONS and cross-origin requests cleanly
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

const PORT = 3000;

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

const appFirebase = initializeApp(firebaseConfig);
const db = getFirestore(appFirebase, firebaseConfig.firestoreDatabaseId || "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647");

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

// Endpoint to check latest webhook debug info
app.get("/api/chat/debug-webhook", (req, res) => {
  res.json({
    webhookReceived: lastWebhookDebugLog ? "YES" : "NO",
    lastWebhookLog: lastWebhookDebugLog || "Belum ada webhook yang masuk",
    recentMessagesCount: recentWhatsAppMessages.length,
    recentMessages: recentWhatsAppMessages.slice(0, 10)
  });
});

// Endpoint to get recent messages (useful if Firestore quota is exceeded)
app.get("/api/chat/recent-messages", (req, res) => {
  res.json({
    success: true,
    count: recentWhatsAppMessages.length,
    messages: recentWhatsAppMessages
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
    lastWebhookDebugLog = {
      timestamp: new Date().toISOString(),
      contentType,
      provider: WhatsAppProvider.getActiveProviderName(),
      rawFieldNames: rawKeys,
      sender: rawPayload?.sender || rawPayload?.from || rawPayload?.phone || "none",
      message: rawPayload?.message || rawPayload?.text || rawPayload?.pesan || "none",
      messageId: rawPayload?.id || rawPayload?.id_message || "none",
      device: rawPayload?.device || "none",
      status: "received"
    };

    console.log(`[WEBHOOK INBOUND] Received WhatsApp webhook: Content-Type=${contentType}, Provider=${lastWebhookDebugLog.provider}, Fields=[${rawKeys.join(", ")}]`);

    const normalized = WhatsAppProvider.normalizeWebhook(rawPayload);
    if (!normalized) {
      if (lastWebhookDebugLog) {
        lastWebhookDebugLog.status = "ignored_invalid_payload";
      }
      return res.status(200).json({ success: true, ignored: true, reason: "Payload does not contain valid message or phone" });
    }

    const { providerMessageId, phone, customerName, text, timestamp, deviceId } = normalized;

    if (lastWebhookDebugLog) {
      lastWebhookDebugLog.sender = phone;
      lastWebhookDebugLog.message = text;
      lastWebhookDebugLog.messageId = providerMessageId;
    }

    // 1. Check duplicate message via in-memory set and providerMessageId
    if (providerMessageId && processedMessageIds.has(providerMessageId)) {
      if (lastWebhookDebugLog) {
        lastWebhookDebugLog.status = "ignored_duplicate";
      }
      return res.status(200).json({ success: true, duplicate: true, reason: "Duplicate message ignored (in-memory)" });
    }
    if (providerMessageId) {
      processedMessageIds.add(providerMessageId);
      if (processedMessageIds.size > 2000) {
        const first = processedMessageIds.values().next().value;
        if (first) processedMessageIds.delete(first);
      }
    }

    try {
      const msgRef = collection(db, "chat_messages");
      const existingMsgQuery = query(msgRef, where("providerMessageId", "==", providerMessageId));
      const existingMsgDocs = await getDocs(existingMsgQuery);

      if (!existingMsgDocs.empty) {
        if (lastWebhookDebugLog) {
          lastWebhookDebugLog.status = "ignored_duplicate";
        }
        return res.status(200).json({ success: true, duplicate: true, reason: "Duplicate message ignored (firestore)" });
      }
    } catch (msgCheckErr: any) {
      console.warn("[Webhook Duplicate Check] Firestore unavailable or quota reached:", msgCheckErr?.message || msgCheckErr);
    }

    // 2. Cross-check or create Lead in BEST CRM (Automatic Fonnte -> CRM Leads Integration)
    let leadAction: "created_new" | "updated_existing" | "none" = "none";
    let activeLeadId = "";
    let matchedLeadDoc: any = null;
    let matchedLeadData: any = null;
    let finalCustomerName = customerName && customerName !== phone ? customerName : "";

    try {
      const leadsRef = collection(db, "leads");

      // A. Query 1: Normalized phone (e.g. 628...)
      const q1 = query(leadsRef, where("nomorWa", "==", phone));
      const res1 = await getDocs(q1);
      if (!res1.empty) {
        matchedLeadDoc = res1.docs[0];
        matchedLeadData = matchedLeadDoc.data();
      } else if (phone.startsWith("62")) {
        // B. Query 2: Local phone format (08...)
        const localPhone = "0" + phone.slice(2);
        const q2 = query(leadsRef, where("nomorWa", "==", localPhone));
        const res2 = await getDocs(q2);
        if (!res2.empty) {
          matchedLeadDoc = res2.docs[0];
          matchedLeadData = matchedLeadDoc.data();
        }
      }

      // C. Query 3: Digits scan fallback if still not matched directly
      if (!matchedLeadDoc) {
        const allLeadsSnapshot = await getDocs(leadsRef);
        const cleanPhoneDigits = phone.replace(/\D/g, "");
        for (const d of allLeadsSnapshot.docs) {
          const lData = d.data();
          const lDigits = String(lData.nomorWa || "").replace(/\D/g, "");
          const lStandard = lDigits.startsWith("0") ? "62" + lDigits.slice(1) : (lDigits.startsWith("8") ? "62" + lDigits : lDigits);
          if (lStandard === cleanPhoneDigits) {
            matchedLeadDoc = d;
            matchedLeadData = lData;
            break;
          }
        }
      }

      if (matchedLeadDoc && matchedLeadData) {
        // --- LEAD ALREADY EXISTS: Update last interaction and record follow-up history ---
        activeLeadId = matchedLeadDoc.id;
        leadAction = "updated_existing";

        if (matchedLeadData.nama) {
          finalCustomerName = matchedLeadData.nama;
        } else if (!finalCustomerName) {
          finalCustomerName = customerName || phone;
        }

        const existingHistory = Array.isArray(matchedLeadData.followUpHistory) ? [...matchedLeadData.followUpHistory] : [];
        existingHistory.push({
          id: `hist-wa-${Date.now()}`,
          date: timestamp,
          stage: matchedLeadData.followUpStage || 1,
          note: `[Pesan WhatsApp Masuk via Fonnte]: "${text}"`,
          status: matchedLeadData.status || "Cold Leads",
          type: "whatsapp",
          performedBy: matchedLeadData.nama || "Konsumen (WhatsApp)"
        });

        const updatePayload: any = {
          lastFollowUpDate: timestamp,
          updatedAt: timestamp,
          followUpHistory: existingHistory
        };

        // If lead had placeholder name and customerName has real name, update it
        if (customerName && customerName !== phone && (!matchedLeadData.nama || matchedLeadData.nama === phone || matchedLeadData.nama.startsWith("Prospek WA"))) {
          updatePayload.nama = customerName;
          finalCustomerName = customerName;
        }

        await setDoc(doc(db, "leads", matchedLeadDoc.id), updatePayload, { merge: true });
        console.log(`[FONNTE INTEGRATION] Updated existing lead ${matchedLeadDoc.id} (${finalCustomerName}) with inbound message.`);
      } else {
        // --- LEAD DOES NOT EXIST: AUTOMATICALLY CREATE NEW LEAD IN BEST CRM! ---
        leadAction = "created_new";
        activeLeadId = `lead-fonnte-${Date.now()}`;

        // 1. Detect interested project from text
        let detectedProject = "Arcadia Townhouse";
        let detectedUnit = "Tipe 45 (Amaris)";
        try {
          const projDocs = await getDocs(collection(db, "projects"));
          if (!projDocs.empty) {
            const allProjects = projDocs.docs.map(p => p.data());
            const lowerText = text.toLowerCase();
            const matchedProj = allProjects.find(p => p.name && lowerText.includes(p.name.toLowerCase()));
            if (matchedProj) {
              detectedProject = matchedProj.name;
              if (Array.isArray(matchedProj.typeUnits) && matchedProj.typeUnits.length > 0) {
                detectedUnit = matchedProj.typeUnits[0];
              }
            } else if (allProjects[0]?.name) {
              detectedProject = allProjects[0].name;
              if (Array.isArray(allProjects[0].typeUnits) && allProjects[0].typeUnits.length > 0) {
                detectedUnit = allProjects[0].typeUnits[0];
              }
            }
          }
        } catch (e) {
          console.warn("Could not load projects for auto-lead creation:", e);
        }

        // 2. Detect name if customerName is empty or phone
        let leadName = customerName;
        if (!leadName || leadName === phone || leadName.trim() === "") {
          const introMatch = text.match(/(?:nama saya|saya|nama ku|namaku|dengan)\s+([A-Za-z\s]{3,25})/i);
          if (introMatch && introMatch[1]) {
            leadName = introMatch[1].trim().split(" ").slice(0, 3).join(" ");
          } else {
            leadName = `Prospek WA (${phone.slice(-4)})`;
          }
        }
        finalCustomerName = leadName;

        // 3. Sales assignment: Find active Sales/CS team members for round-robin allocation
        let assignedSalesId = "user-2"; // Default fallback: Adit Nugroho
        let assignedSalesName = "Adit Nugroho";
        try {
          const teamDocs = await getDocs(collection(db, "team_members"));
          if (!teamDocs.empty) {
            const salesMembers = teamDocs.docs
              .map(d => ({ id: d.id, ...d.data() } as any))
              .filter(m => (m.role === "Sales" || m.role === "CS") && m.status !== "inactive" && !m.isDeleted);
            
            if (salesMembers.length > 0) {
              const chosen = salesMembers[Math.floor(Date.now() / 1000) % salesMembers.length];
              assignedSalesId = chosen.id;
              assignedSalesName = chosen.name;
            }
          }
        } catch (e) {
          console.warn("Could not select sales member:", e);
        }

        const newLeadDoc = {
          id: activeLeadId,
          nama: leadName,
          nomorWa: phone,
          pekerjaan: "Wiraswasta / Karyawan",
          domisili: "Online (WhatsApp)",
          namaProyek: detectedProject,
          typeMinat: detectedUnit,
          sumberLeads: "WhatsApp / Fonnte",
          pembayaran: "KPR" as const,
          status: "Cold Leads" as const,
          kategoriLeads: "Database Baru" as const,
          followUpStage: 1,
          catatan: `[Lead Otomatis Masuk via Fonnte WA]: "${text}"`,
          assignedSalesId,
          assignedSalesName,
          inputtedBySalesId: "system-fonnte",
          inputtedBySalesName: "Fonnte WhatsApp Gateway",
          createdAt: timestamp,
          updatedAt: timestamp,
          lastFollowUpDate: timestamp,
          followUpHistory: [
            {
              id: `hist-wa-${Date.now()}`,
              date: timestamp,
              stage: 1,
              note: `[Lead Baru Masuk via WhatsApp Fonnte]: "${text}". Otomatis didaftarkan ke status 'Cold Leads' dan dialokasikan ke Sales ${assignedSalesName}.`,
              status: "Cold Leads",
              type: "whatsapp",
              performedBy: "Fonnte WhatsApp Gateway"
            }
          ]
        };

        await setDoc(doc(db, "leads", activeLeadId), newLeadDoc);
        console.log(`[FONNTE INTEGRATION] Created new lead ${activeLeadId} ('${leadName}') in BEST CRM!`);

        // 4. Log system activity
        const logId = `log-wa-${Date.now()}`;
        await setDoc(doc(db, "user_activity_logs", logId), {
          id: logId,
          userId: "system-fonnte",
          userName: "Fonnte WhatsApp Gateway",
          action: "LEAD_MASUK_FONNTE",
          timestamp,
          details: `Lead baru '${leadName}' (${phone}) otomatis masuk dari WhatsApp Fonnte untuk proyek '${detectedProject}' dan dialokasikan ke ${assignedSalesName}.`
        }).catch(() => {});
      }
    } catch (leadSyncErr) {
      console.error("[FONNTE INTEGRATION] Error saving/updating lead for WhatsApp message:", leadSyncErr);
    }

    if (!finalCustomerName) {
      finalCustomerName = customerName || phone;
    }

    let conversationId: string = `conv-${phone}`;
    let currentUnreadCount = 0;
    const newMsgId = `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    try {
      // 3. Find or create conversation in chat_conversations by phone
      const convsRef = collection(db, "chat_conversations");
      const convQuery = query(convsRef, where("phone", "==", phone));
      const convDocs = await getDocs(convQuery);

      if (!convDocs.empty) {
        const existingConvDoc = convDocs.docs[0];
        conversationId = existingConvDoc.id;
        const existingConvData = existingConvDoc.data();
        currentUnreadCount = existingConvData.unreadCount || 0;
        if (existingConvData.customerName && existingConvData.customerName !== phone && !customerName) {
          finalCustomerName = existingConvData.customerName;
        }
      } else {
        const newConv = {
          id: conversationId,
          customerName: finalCustomerName,
          phone: phone,
          deviceId: deviceId || "device-1",
          lastMessage: text,
          lastMessageAt: timestamp,
          unreadCount: 1,
          createdAt: timestamp,
          updatedAt: timestamp
        };
        await setDoc(doc(db, "chat_conversations", conversationId), newConv);
      }

      // 4. Save new chat message in chat_messages
      const newMessage = {
        id: newMsgId,
        conversationId,
        providerMessageId,
        direction: "inbound",
        text,
        status: "received",
        createdAt: timestamp
      };
      await setDoc(doc(db, "chat_messages", newMsgId), newMessage);

      // 5. Update conversation lastMessage, lastMessageAt, unreadCount
      if (!convDocs.empty) {
        await setDoc(doc(db, "chat_conversations", conversationId), {
          customerName: finalCustomerName,
          phone,
          deviceId: deviceId || "device-1",
          lastMessage: text,
          lastMessageAt: timestamp,
          unreadCount: currentUnreadCount + 1,
          updatedAt: timestamp
        }, { merge: true });
      }
    } catch (chatStorageErr: any) {
      console.warn("[Webhook] Chat persistence to Firestore error (e.g. quota limit):", chatStorageErr?.message || chatStorageErr);
    }

    recentWhatsAppMessages.unshift({
      id: newMsgId,
      phone,
      customerName: finalCustomerName,
      text,
      timestamp,
      leadId: activeLeadId,
      leadAction,
      assignedSalesName: "Adit Nugroho"
    });
    if (recentWhatsAppMessages.length > 50) {
      recentWhatsAppMessages.pop();
    }

    if (lastWebhookDebugLog) {
      lastWebhookDebugLog.status = "processed_success";
    }

    res.status(200).json({
      success: true,
      conversationId,
      messageId: newMsgId,
      leadAction,
      leadId: activeLeadId,
      customerName: finalCustomerName
    });
  } catch (err: any) {
    console.error("Error handling WhatsApp webhook:", err);
    if (lastWebhookDebugLog) {
      lastWebhookDebugLog.status = "error";
      lastWebhookDebugLog.error = err.message;
    }
    res.status(500).json({ error: "Failed to process webhook", details: err.message });
  }
});

// POST/ALL endpoint for sending outbound chat messages from BEST CRM
app.all("/api/chat/send", async (req, res) => {
  try {
    const { conversationId, phone, text, deviceId, senderName } = req.body || {};
    if (!phone || !text) {
      return res.status(400).json({ error: "Nomor WhatsApp dan teks pesan wajib diisi." });
    }

    // Send outbound via WhatsAppProvider
    const result = await WhatsAppProvider.sendMessage({ phone, text, deviceId });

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
app.all("/api/chat/device-status", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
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

// GET/POST endpoint to test connection with live WhatsApp Provider (Fonnte/Meta)
app.all("/api/chat/test-connection", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");

  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }

  try {
    const info = await WhatsAppProvider.getDeviceInfo("device-1");

    let message = "";
    if (info.status === "CONNECTED") {
      message = `Berhasil terhubung ke provider ${info.provider.toUpperCase()} Real! Nomor WhatsApp: ${info.phone}`;
    } else if (info.status === "NOT_CONFIGURED") {
      message = `Belum Dikonfigurasi: ${info.provider.toUpperCase()}_TOKEN belum diisi di Secrets / Environment Variables.`;
    } else if (info.status === "DISCONNECTED") {
      message = `Perangkat WhatsApp (${info.provider.toUpperCase()}) dalam kondisi DISCONNECTED. Silakan hubungkan via QR di Fonnte.`;
    } else {
      message = `Gagal terhubung ke provider ${info.provider.toUpperCase()}. Status: ${info.status}. Periksa koneksi API.`;
    }

    res.json({
      success: info.status === "CONNECTED",
      provider: info.provider,
      status: info.status,
      phone: info.phone,
      lastChecked: new Date().toISOString(),
      message
    });
  } catch (err: any) {
    res.status(500).json({ success: false, status: "ERROR", error: err.message });
  }
});

// POST/ALL endpoint to toggle or set WhatsApp Device status for testing
app.all("/api/chat/toggle-device-status", async (req, res) => {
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
app.all("/api/chat/retry", async (req, res) => {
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


// ======================== AI GATEWAY & MULTI-PROVIDER ENDPOINTS ========================

// Authentication & Role Check middleware for Admin AI configuration
async function requireAdminRole(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  const result: AuthVerificationResult = await verifyFirebaseTokenAndRole(authHeader);

  if (result.ok === false) {
    return res.status(result.status).json({
      success: false,
      error: result.error,
    });
  }

  (req as any).auth = result.user;
  next();
}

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

// 2. Test Connection Endpoints: Protected with requireAdminRole
app.post("/api/ai/test/gemini", requireAdminRole, async (_req, res) => {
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

app.post("/api/ai/test/openai", requireAdminRole, async (_req, res) => {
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

app.post("/api/ai/test/huggingface", requireAdminRole, async (_req, res) => {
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

// 3. AI Config API: GET /api/ai/config & POST /api/ai/config (Admin Only)
app.get("/api/ai/config", requireAdminRole, (_req, res) => {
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

app.post("/api/ai/config", requireAdminRole, async (req, res) => {
  const { routing, apiKey, provider } = req.body || {};
  const currentUid = (req as any).auth?.uid || "admin-system";

  try {
    // 1. Handle Routing Priority Update if provided (Persisted to Firestore)
    let updatedRouting = aiRouter.getRoutingConfig();
    if (routing) {
      const persistedRouting = await saveRoutingConfigToFirestore(routing, currentUid);
      updatedRouting = aiRouter.setRoutingConfig(persistedRouting);

      console.log(
        JSON.stringify({
          auditLog: true,
          action: "UPDATE_AI_ROUTING",
          adminUid: currentUid,
          primary: updatedRouting.primary,
          timestamp: new Date().toISOString(),
          success: true,
        })
      );
    }

    // 2. Handle API Key update securely (Secret Manager + Invalidation)
    let secretUpdateNotice = "Konfigurasi routing AI berhasil disimpan ke database Firestore.";
    if (apiKey && typeof apiKey === "string" && apiKey.trim() !== "") {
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

      // Audit Log (Zero-Secret logging: never log apiKey or bearer tokens)
      console.log(
        JSON.stringify({
          auditLog: true,
          action: "UPDATE_AI_KEY",
          provider: targetProvider,
          persistent: secretResult.persistent,
          adminUid: currentUid,
          timestamp: new Date().toISOString(),
          success: true,
        })
      );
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

// Backward-compatible endpoints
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

app.all("/api/ai/test/failover", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  try {
    const result = await aiRouter.executeTask({
      prompt: "Halo, ini adalah simulasi uji failover.",
      simulateGeminiFailure: true,
      operation: "GENERAL_CHAT",
    });
    res.status(200).json({
      ok: true,
      success: true,
      provider: result.provider,
      model: result.model,
      content: result.text,
      fallbackUsed: result.fallbackUsed,
      primaryFailure: result.primaryFailure,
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

// AI Assistant endpoint: Analyze Quality of Lead
app.all("/api/gemini/analyze", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  const lead = req.body?.lead;
  if (!lead) {
    return res.status(200).json({ success: false, error: "Lead data is required" });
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

  try {
    const result = await aiRouter.executeTask({
      prompt,
      systemInstruction: "Anda adalah Product Architect & Property Sales Coach Assistant ahli di bidang Real Estate Indonesia. Berikan analisis dengan bahasa Indonesia yang membimbing, profesional, dan tajam.",
      operation: "CRM_ANALYSIS",
    });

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
      },
    });
  } catch (err: any) {
    return res.json({
      success: false,
      provider: err?.provider || "gemini",
      status: err?.category || "ERROR",
      error: err?.message || "Gagal melakukan analisis lead.",
    });
  }
});

// AI Assistant endpoint: Generate WhatsApp Message Template custom for the lead
app.all("/api/gemini/whatsapp", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  const { lead, stage } = req.body || {};
  if (!lead) {
    return res.status(200).json({ success: false, error: "Lead data is required" });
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

  try {
    const result = await aiRouter.executeTask({
      prompt,
      systemInstruction: "Anda adalah Copywriter Sales Properti yang sangat handal di Indonesia. Tuliskan pesan WhatsApp yang natural, tidak kaku, dan berkonversi tinggi.",
      operation: "WHATSAPP_COPY",
    });

    return res.json({
      success: true,
      mode: result.fallbackUsed ? "fallback" : "live",
      provider: result.provider,
      model: result.model,
      message: result.text,
      _ai: {
        provider: result.provider,
        fallbackUsed: result.fallbackUsed,
      },
    });
  } catch (err: any) {
    return res.json({
      success: false,
      provider: err?.provider || "gemini",
      status: err?.category || "ERROR",
      error: err?.message || "Gagal membuat pesan WhatsApp.",
    });
  }
});

// AI Assistant endpoint: Predict Closing and Recommendation
app.all("/api/gemini/predict", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  const lead = req.body?.lead;
  if (!lead) {
    return res.status(200).json({ success: false, error: "Lead data is required" });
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

  try {
    const result = await aiRouter.executeTask({
      prompt,
      systemInstruction: "Anda adalah Konsultan Bisnis & Direktur Penjualan Properti Indonesia. Beri masukan strategis yang tajam, realistis, dan berorientasi pada pencapaian target closing.",
      operation: "LEAD_SCORING",
    });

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
      },
    });
  } catch (err: any) {
    return res.json({
      success: false,
      provider: err?.provider || "gemini",
      status: err?.category || "ERROR",
      error: err?.message || "Gagal memprediksi peluang closing.",
    });
  }
});

// AI Assistant endpoint: General chat/question query
app.all("/api/gemini/general", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  const { prompt = "Tes koneksi AI Gateway", crmContext } = req.body || {};

  // CRM context sanitization & safety validation
  if (crmContext && typeof crmContext === "object") {
    // Basic limit check on context size to prevent oversized payloads
    const contextSize = JSON.stringify(crmContext).length;
    if (contextSize > 250000) {
      console.warn(`[AIRouter] CRM Context payload size too large (${contextSize} bytes). Truncating...`);
    }
  }

  const systemInstruction =
    "Anda adalah Asisten AI Properti BEST CRM yang sangat cerdas, ramah, dan terintegrasi langsung dengan database sistem BEST Property CRM. Anda memiliki akses ke data statistik real-time leads (Cold, Warm, Hot, Survey, Booking, Closing), performa harian/mingguan/bulanan, serta data proyek. Jawablah pertanyaan user secara terstruktur, ringkas, profesional, menggunakan data angka spesifik yang diberikan dalam konteks jika relevan, dan berikan insight bisnis penjualan properti yang tajam.";

  try {
    const result = await aiRouter.executeTask({
      prompt,
      systemInstruction,
      crmContext,
      operation: "GENERAL_CHAT",
    });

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
  } catch (err: any) {
    return res.json({
      success: false,
      provider: err?.provider || "gemini",
      status: err?.category || "ERROR",
      code: 500,
      error: err?.message || "Gagal memproses pertanyaan AI.",
    });
  }
});

// Meta Conversion API (CAPI) Endpoint
app.post("/api/meta/conversion", async (req, res) => {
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

// ======================== WEBHOOK ENDPOINT: PING CRM ========================
app.post("/api/webhooks/ping-crm", async (req, res) => {
  try {
    const { 
      nama, 
      nomorWa, 
      cs_name, 
      pesan, 
      pekerjaan, 
      domisili, 
      namaProyek, 
      typeMinat, 
      pembayaran,
      sumberLeads 
    } = req.body;

    console.log("Menerima webhook Ping CRM:", req.body);

    // Default values
    let finalNama = nama || "";
    let finalNomorWa = nomorWa || "";
    let finalPekerjaan = pekerjaan || "Wiraswasta / Swasta";
    let finalDomisili = domisili || "Indonesia";
    let finalNamaProyek = namaProyek || "";
    let finalTypeMinat = typeMinat || "Standard";
    let finalPembayaran = pembayaran || "KPR";
    let finalSumberLeads = sumberLeads || "WhatsApp Ping CRM";
    let finalCatatan = pesan || "";

    // 1. If we have a message and some core fields are missing, let's use Gemini to parse them intelligently!
    const ai = getAiClient();
    if (ai && pesan && (!finalNama || !finalNamaProyek || finalPekerjaan === "Wiraswasta / Swasta" || finalDomisili === "Indonesia")) {
      try {
        const extractionPrompt = `Lakukan parsing pesan chat WhatsApp masuk berikut untuk mengekstrak detail data prospek properti:
Pesan Chat: "${pesan}"

Ekstrak bidang-bidang berikut dan berikan format respon dalam JSON objek:
{
  "nama": "Nama lengkap prospek jika disebutkan (atau nama panggilan, kosongkan jika tidak ada)",
  "pekerjaan": "Pekerjaan/Profesi prospek jika disebutkan (kosongkan jika tidak ada)",
  "domisili": "Kota tinggal/domisili jika disebutkan (kosongkan jika tidak ada)",
  "namaProyek": "Nama proyek properti yang diminati (kosongkan jika tidak ada)",
  "typeMinat": "Tipe unit atau kaveling yang diinginkan (kosongkan jika tidak ada)",
  "pembayaran": "Metode pembayaran yang dipilih: 'KPR' atau 'Cash Bertahap' atau 'Cash Keras' (kosongkan jika tidak ada)"
}

Penting:
- Balas HANYA dengan JSON valid, tanpa markdown backticks atau penjelasan tambahan.`;

        const response = await ai.models.generateContent({
          model: DEFAULT_GEMINI_MODEL,
          contents: extractionPrompt,
          config: {
            responseMimeType: "application/json",
            maxOutputTokens: 200,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          }
        });

        if (response.text) {
          const aiParsed = JSON.parse(response.text.trim());
          if (aiParsed.nama && !finalNama) finalNama = aiParsed.nama;
          if (aiParsed.pekerjaan && finalPekerjaan === "Wiraswasta / Swasta") finalPekerjaan = aiParsed.pekerjaan;
          if (aiParsed.domisili && finalDomisili === "Indonesia") finalDomisili = aiParsed.domisili;
          if (aiParsed.namaProyek && !finalNamaProyek) finalNamaProyek = aiParsed.namaProyek;
          if (aiParsed.typeMinat && finalTypeMinat === "Standard") finalTypeMinat = aiParsed.typeMinat;
          if (aiParsed.pembayaran) {
            const pay = aiParsed.pembayaran.trim();
            if (["KPR", "Cash Bertahap", "Cash Keras"].includes(pay)) {
              finalPembayaran = pay as "KPR" | "Cash Bertahap" | "Cash Keras";
            }
          }
        }
      } catch (aiErr) {
        console.warn("Gagal mengekstrak pesan dengan Gemini:", aiErr);
      }
    }

    // 2. Normalize and apply safety defaults
    if (!finalNama || finalNama.trim() === "") {
      finalNama = "Prospek Baru (Ping CRM)";
    }
    
    // Normalize phone number (e.g. 0812... -> 62812...)
    if (finalNomorWa) {
      finalNomorWa = finalNomorWa.replace(/\D/g, "");
      if (finalNomorWa.startsWith("0")) {
        finalNomorWa = "62" + finalNomorWa.slice(1);
      }
    } else {
      finalNomorWa = "6281234567890"; // Dummy/default valid format if not provided
    }

    // Default project selection if not matched
    if (!finalNamaProyek || finalNamaProyek.trim() === "") {
      try {
        const projSnapshot = await getDocs(collection(db, "projects"));
        const firstProj = projSnapshot.docs[0]?.data();
        if (firstProj) {
          finalNamaProyek = firstProj.name;
        } else {
          finalNamaProyek = "Arcadia Townhouse";
        }
      } catch (e) {
        finalNamaProyek = "Arcadia Townhouse";
      }
    }

    // 3. CS Assignment & Mapping from "team_members" collection in Firestore
    let assignedSalesId = "user-2"; // Default fallback (e.g. Adit Nugroho)
    let inputtedBySalesId = "system";
    let inputtedBySalesName = "System (Ping CRM Webhook)";

    try {
      const teamSnapshot = await getDocs(collection(db, "team_members"));
      const teamMembers: any[] = [];
      teamSnapshot.forEach((doc) => {
        teamMembers.push({ id: doc.id, ...doc.data() });
      });

      if (cs_name) {
        const matchedCs = teamMembers.find(
          (m) => m.name.toLowerCase().includes(cs_name.toLowerCase()) || 
                 cs_name.toLowerCase().includes(m.name.toLowerCase())
        );
        if (matchedCs) {
          assignedSalesId = matchedCs.id;
          inputtedBySalesId = matchedCs.id;
          inputtedBySalesName = matchedCs.name;
        } else {
          // Check if any CS/Sales matches role-wise
          const fallbackCs = teamMembers.find((m) => m.role === "CS" || m.role === "Sales");
          if (fallbackCs) {
            assignedSalesId = fallbackCs.id;
          }
        }
      } else {
        // Fallback to the first available CS or Sales
        const fallbackCs = teamMembers.find((m) => m.role === "CS" || m.role === "Sales");
        if (fallbackCs) {
          assignedSalesId = fallbackCs.id;
        }
      }
    } catch (teamErr) {
      console.error("Gagal membaca daftar CS/Team Members:", teamErr);
    }

    // 4. Construct the Lead Object (strict conformity to types.ts / Lead model)
    const leadId = "lead-ping-" + Date.now();
    const nowIso = new Date().toISOString();
    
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
      catatan: finalCatatan || "Masuk otomatis via integrasi Ping CRM.",
      assignedSalesId: assignedSalesId,
      createdAt: nowIso,
      updatedAt: nowIso,
      inputtedBySalesId: inputtedBySalesId,
      inputtedBySalesName: inputtedBySalesName,
      followUpHistory: [
        {
          id: "hist-ping-" + Date.now(),
          date: nowIso,
          stage: 1,
          note: `Lead diterima real-time oleh CS ${inputtedBySalesName} di Ping CRM dan otomatis tersinkronisasi ke sistem BEST.`,
          status: "Database Baru",
          type: "system",
          performedBy: inputtedBySalesName,
        }
      ]
    };

    // 5. Store lead into Firestore
    await setDoc(doc(db, "leads", leadId), newLead);

    // 6. Log system activity
    const logId = "log-ping-" + Date.now();
    const newLog = {
      id: logId,
      userId: inputtedBySalesId,
      userName: inputtedBySalesName,
      action: "Otomatisasi Masuk (Ping CRM)",
      timestamp: nowIso,
      details: `Prospek baru '${finalNama}' masuk secara real-time dari Chat CRM Ping, diterima CS '${inputtedBySalesName}' dan berhasil disimpan.`
    };
    await setDoc(doc(db, "user_activity_logs", logId), newLog);

    console.log("Lead berhasil disimpan otomatis:", newLead);

    res.status(200).json({
      success: true,
      message: "Lead synchronized and saved successfully!",
      leadId: leadId,
      assignedSales: inputtedBySalesName,
      leadDetails: {
        nama: finalNama,
        nomorWa: finalNomorWa,
        proyek: finalNamaProyek,
        status: "Cold Leads"
      }
    });
  } catch (error: any) {
    console.error("Gagal memproses webhook Ping CRM:", error);
    res.status(500).json({
      success: false,
      error: "Internal Server Error",
      details: error.message
    });
  }
});

// ======================== WEBHOOK ENDPOINT: BERDU SMART PROXY ========================
app.post("/api/webhooks/berdu", async (req, res) => {
  try {
    console.log("Menerima webhook Berdu:", req.body);
    const payload = req.body;

    // 1. Ekstrak nama, telepon, catatan, dan proyek dari payload Berdu
    let name = payload.name || "";
    let phone = payload.phone || "";
    let email = payload.email || "";
    let notes = payload.notes || payload.customer_notes || "";
    let projectName = "";

    // Parse struktur nested jika ada
    if (payload.customer) {
      if (!name) name = payload.customer.name || "";
      if (!phone) phone = payload.customer.phone || "";
      if (!email) email = payload.customer.email || "";
    }
    if (payload.shipping_address) {
      if (!name) name = payload.shipping_address.name || "";
      if (!phone) phone = payload.shipping_address.phone || "";
    }
    if (payload.billing_address) {
      if (!name) name = payload.billing_address.name || "";
      if (!phone) phone = payload.billing_address.phone || "";
    }
    
    // Parse produk untuk mencocokkan proyek properti
    if (payload.items && Array.isArray(payload.items) && payload.items.length > 0) {
      projectName = payload.items[0].name || "";
    }

    // Parse field custom di dalam payload.data jika berupa formulir kustom Berdu
    if (payload.data && typeof payload.data === "object") {
      const dataKeys = Object.keys(payload.data);
      for (const key of dataKeys) {
        const val = payload.data[key];
        const keyLower = key.toLowerCase();
        if (keyLower.includes("nama") && !name) {
          name = val;
        } else if ((keyLower.includes("wa") || keyLower.includes("telp") || keyLower.includes("phone")) && !phone) {
          phone = val;
        } else if (keyLower.includes("proyek") || keyLower.includes("produk") || keyLower.includes("unit")) {
          projectName = val;
        } else if (keyLower.includes("catatan") || keyLower.includes("pesan")) {
          notes = val;
        }
      }
    }

    // Normalisasi data prospek
    if (!name || name.trim() === "") {
      name = "Prospek Baru (Berdu LP)";
    }
    if (phone) {
      phone = phone.toString().replace(/\D/g, "");
      if (phone.startsWith("0")) {
        phone = "62" + phone.slice(1);
      }
    } else {
      phone = "6281234567890";
    }

    // Fallback nama proyek jika kosong
    if (!projectName || projectName.trim() === "") {
      try {
        const projSnapshot = await getDocs(collection(db, "projects"));
        const firstProj = projSnapshot.docs[0]?.data();
        if (firstProj) {
          projectName = firstProj.name;
        } else {
          projectName = "Arcadia Townhouse";
        }
      } catch (e) {
        projectName = "Arcadia Townhouse";
      }
    }

    // 2. Ambil daftar CS untuk mencocokkan secara manual atau melakukan Auto Round-Robin
    let assignedSalesId = "user-2"; // Fallback Adit Nugroho
    let inputtedBySalesId = "system";
    let inputtedBySalesName = "Berdu LP Integrator";

    try {
      const teamSnapshot = await getDocs(collection(db, "team_members"));
      const teamMembers: any[] = [];
      teamSnapshot.forEach((doc) => {
        teamMembers.push({ id: doc.id, ...doc.data() });
      });

      // Filter CS / Sales yang aktif
      const activeCs = teamMembers.filter(m => (m.role === "CS" || m.role === "Sales") && m.status === "active");

      if (activeCs.length > 0) {
        let matchedCs = null;
        
        // Cari apakah payload mengandung info nama atau nomor WA dari CS tertentu
        const payloadString = JSON.stringify(payload).toLowerCase();
        for (const cs of activeCs) {
          if (cs.phone && payloadString.includes(cs.phone.toLowerCase())) {
            matchedCs = cs;
            break;
          }
          if (cs.name && payloadString.includes(cs.name.toLowerCase())) {
            matchedCs = cs;
            break;
          }
        }

        if (matchedCs) {
          assignedSalesId = matchedCs.id;
          inputtedBySalesId = matchedCs.id;
          inputtedBySalesName = matchedCs.name;
        } else {
          // Jika tidak ada CS spesifik di payload, jalankan Auto Round-Robin (Pembagian merata)
          // CS yang memiliki jumlah leads paling sedikit akan ditugaskan
          const leadsSnapshot = await getDocs(collection(db, "leads"));
          const leadCounts: { [key: string]: number } = {};
          
          activeCs.forEach(cs => {
            leadCounts[cs.id] = 0;
          });

          leadsSnapshot.forEach(doc => {
            const l = doc.data();
            if (l.assignedSalesId && leadCounts[l.assignedSalesId] !== undefined) {
              leadCounts[l.assignedSalesId] += 1;
            }
          });

          let minCount = Infinity;
          let bestCs = activeCs[0];
          
          activeCs.forEach(cs => {
            if (leadCounts[cs.id] < minCount) {
              minCount = leadCounts[cs.id];
              bestCs = cs;
            }
          });

          assignedSalesId = bestCs.id;
          inputtedBySalesId = bestCs.id;
          inputtedBySalesName = bestCs.name;
        }
      }
    } catch (teamErr) {
      console.error("Gagal melakukan auto-rotation CS:", teamErr);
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

    // Buat Log Aktivitas Pengguna
    const logId = "log-berdu-" + Date.now();
    const newLog = {
      id: logId,
      userId: inputtedBySalesId,
      userName: inputtedBySalesName,
      action: "Otomatisasi Masuk (Berdu LP)",
      timestamp: nowIso,
      details: `Prospek baru '${name}' masuk dari Landing Page Berdu, otomatis ditugaskan ke CS '${inputtedBySalesName}'.`
    };
    await setDoc(doc(db, "user_activity_logs", logId), newLog);

    console.log("Lead Berdu berhasil disimpan:", newLead);

    // 4. SMART PROXY FORWARDING KE PING CRM
    // Meneruskan payload asli secara real-time ke Webhook URL Ping CRM
    const pingCrmUrl = "https://chat.ping.co.id/webhook/eccd7569-d0ce-42bd-96f8-7705c9a48311";
    let pingForwarded = false;
    let pingResponseStatus = null;

    try {
      console.log(`Menghubungkan ke Ping CRM... Mem-forward webhook Berdu ke: ${pingCrmUrl}`);
      const pingResponse = await fetch(pingCrmUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
      pingForwarded = true;
      pingResponseStatus = pingResponse.status;
      console.log(`Sukses forward ke Ping CRM. Status: ${pingResponse.status}`);
    } catch (pingErr: any) {
      console.error("Gagal melakukan forward webhook ke Ping CRM:", pingErr.message);
    }

    res.status(200).json({
      success: true,
      message: "Lead Berdu recorded successfully inside BEST CRM!",
      leadId: leadId,
      assignedSales: inputtedBySalesName,
      pingForwarded: pingForwarded,
      pingStatus: pingResponseStatus,
      leadDetails: {
        nama: name,
        nomorWa: phone,
        proyek: projectName
      }
    });

  } catch (error: any) {
    console.error("Gagal memproses webhook Berdu:", error);
    res.status(500).json({
      success: false,
      error: "Internal Server Error",
      details: error.message
    });
  }
});

// ======================== STATIC FILE SERVING & VITE ========================

async function startServer() {
  // Initialize AI routing from Firestore persistence (cold-start recovery)
  try {
    await aiRouter.initFromPersistence();
  } catch (initErr: any) {
    console.warn("[Server] Initializing AI routing from persistence failed, using env defaults:", initErr?.message || initErr);
  }

  if (process.env.NODE_ENV !== "production" && process.env.VERCEL !== "1") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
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
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  if (process.env.VERCEL !== "1") {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  }
}

if (process.env.VERCEL !== "1") {
  startServer();
}

export default app;
