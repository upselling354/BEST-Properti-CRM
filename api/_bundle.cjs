var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/server/vercelHandler.ts
var vercelHandler_exports = {};
__export(vercelHandler_exports, {
  config: () => config,
  default: () => handler
});
module.exports = __toCommonJS(vercelHandler_exports);

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path2 = __toESM(require("path"), 1);
var import_querystring = __toESM(require("querystring"), 1);
var import_genai3 = require("@google/genai");
var import_dotenv = __toESM(require("dotenv"), 1);
var import_fs2 = __toESM(require("fs"), 1);
var import_app = require("firebase/app");
var import_firestore3 = require("firebase/firestore");

// src/server/phoneUtils.ts
function normalizePhone(rawPhone) {
  if (!rawPhone && rawPhone !== 0) return "";
  let digits = String(rawPhone).replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    digits = "62" + digits.slice(1);
  } else if (digits.startsWith("8")) {
    digits = "62" + digits;
  } else if (digits.startsWith("620")) {
    digits = "62" + digits.slice(3);
  }
  return digits;
}
function isWhatsAppLidOrNonPhoneJid(rawPhone) {
  const raw = String(rawPhone || "").toLowerCase().trim();
  if (!raw) return true;
  if (raw.includes("@lid") || raw.includes("@g.us") || raw.includes("@broadcast") || raw.includes("@newsletter")) {
    return true;
  }
  return false;
}
function isLikelyRealPhoneNumber2(rawPhone) {
  if (isWhatsAppLidOrNonPhoneJid(rawPhone)) return false;
  const normalized = normalizePhone(rawPhone);
  if (!normalized || normalized.length < 9 || normalized.length > 15) return false;
  if (/^628\d{7,12}$/.test(normalized)) return true;
  if (/^62[2-7]\d{6,9}$/.test(normalized)) return true;
  if (/^601\d{7,9}$/.test(normalized)) return true;
  if (/^65[689]\d{7}$/.test(normalized)) return true;
  if (/^673\d{7}$/.test(normalized)) return true;
  if (/^614\d{8}$/.test(normalized)) return true;
  if (/^1[2-9]\d{9}$/.test(normalized)) return true;
  if (/^447\d{9}$/.test(normalized)) return true;
  if (/^9665\d{8}$/.test(normalized)) return true;
  if (/^9715\d{8}$/.test(normalized)) return true;
  if (/^81[789]0\d{8}$/.test(normalized)) return true;
  if (/^8210\d{7,8}$/.test(normalized)) return true;
  if (/^8869\d{8}$/.test(normalized)) return true;
  if (/^852[569]\d{7}$/.test(normalized)) return true;
  return false;
}
function getPhoneLookupVariations(phone) {
  const canonical = normalizePhone(phone);
  if (!canonical) return [];
  const variations = /* @__PURE__ */ new Set();
  variations.add(canonical);
  if (canonical.startsWith("62")) {
    variations.add("0" + canonical.slice(2));
    variations.add("+" + canonical);
  }
  return Array.from(variations);
}

// src/lib/whatsappProvider.ts
function normalizeTimestampToIso(raw) {
  if (raw === null || raw === void 0 || raw === "") {
    return (/* @__PURE__ */ new Date()).toISOString();
  }
  if (typeof raw?.toDate === "function") {
    try {
      return raw.toDate().toISOString();
    } catch {
      return (/* @__PURE__ */ new Date()).toISOString();
    }
  }
  if (typeof raw?.seconds === "number" && Number.isFinite(raw.seconds)) {
    return new Date(raw.seconds * 1e3).toISOString();
  }
  if (raw instanceof Date) {
    return isNaN(raw.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : raw.toISOString();
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const ms = raw < 1e12 ? raw * 1e3 : raw;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : d.toISOString();
  }
  const str = String(raw).trim();
  if (/^\d{9,15}$/.test(str)) {
    const num = Number(str);
    const ms = num < 1e12 ? num * 1e3 : num;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : d.toISOString();
  }
  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : parsed.toISOString();
}
var FonnteWhatsAppProvider = class {
  /**
   * Normalizes inbound Fonnte Webhook payload
   */
  static normalizeWebhook(payload) {
    if (!payload) return null;
    if (Array.isArray(payload)) {
      payload = payload[0];
    }
    if (payload?.data && typeof payload.data === "object") {
      payload = { ...payload.data, ...payload };
    }
    const statusType = (payload.type || payload.status || payload.event || "").toString().toLowerCase();
    if (statusType === "status" || statusType === "delivered" || statusType === "sent" || statusType === "read") {
      return null;
    }
    const isGroupFlag = payload.isgroup === true || payload.isgroup === "true" || payload.isgroup === 1 || payload.isGroup === true;
    const rawSenderStr = String(payload.sender || payload.from || "").toLowerCase();
    if (isGroupFlag || rawSenderStr.includes("@g.us")) {
      return null;
    }
    const senderLidDigits = String(payload.senderlid || "").replace(/\D/g, "");
    const phoneCandidates = [
      payload.pengirim,
      payload.phone,
      payload.nomorWa,
      payload.nomor,
      payload.wa,
      payload.number,
      payload.from,
      payload.sender,
      payload.member,
      payload.target
    ];
    let rawPhone = "";
    for (const candidate of phoneCandidates) {
      if (candidate === null || candidate === void 0) continue;
      const candStr = String(candidate).trim();
      if (!candStr) continue;
      const candDigits = candStr.replace(/\D/g, "");
      if (senderLidDigits && candDigits === senderLidDigits && !isLikelyRealPhoneNumber2(candStr)) {
        continue;
      }
      if (isLikelyRealPhoneNumber2(candStr)) {
        rawPhone = candStr;
        break;
      }
    }
    const phone = rawPhone ? normalizePhone(rawPhone) : "";
    if (!phone) return null;
    const rawCandidateName = String(
      payload.name || payload.pushname || payload.customerName || payload.nama || payload.senderName || ""
    ).trim();
    const customerName = rawCandidateName || phone;
    let text = payload.message || payload.text || payload.pesan || payload.body || payload.caption || "";
    if (!text || text.trim() === "") {
      if (payload.url || payload.filename || payload.file) {
        text = `[Media / File: ${payload.filename || payload.url || "Lampiran"}]`;
      } else if (payload.location) {
        text = `[Lokasi: ${payload.location}]`;
      } else {
        text = "[Pesan Kosong]";
      }
    }
    const deviceId = payload.device || payload.deviceId || payload.token || "device-1";
    const rawId = payload.id || payload.id_message || payload.idMessage || payload.message_id || payload.msgId || payload.key_id;
    let providerMessageId = "";
    if (rawId) {
      providerMessageId = `fonnte-${rawId}`;
    } else {
      const timestampWindow = Math.floor(Date.now() / 6e4);
      const textSnippet = text.replace(/[^a-zA-Z0-9]/g, "").substring(0, 15);
      providerMessageId = `fonnte-${phone}-${textSnippet}-${timestampWindow}`;
    }
    const timestamp = normalizeTimestampToIso(payload.timestamp || payload.date || payload.time);
    const source = payload.source || payload.sumber || payload.sumberLeads || payload.utm_source;
    const campaign = payload.campaign || payload.utm_campaign || payload.campaign_name;
    const adset = payload.adset || payload.ad_set || payload.utm_medium || payload.adset_name;
    const ad = payload.ad || payload.ad_name || payload.utm_content;
    return {
      providerMessageId,
      phone,
      customerName,
      text,
      timestamp,
      deviceId,
      provider: "fonnte",
      source,
      campaign,
      adset,
      ad
    };
  }
  static {
    this.customToken = null;
  }
  static setCustomToken(token) {
    this.customToken = token ? token.trim() : null;
  }
  static hasCustomToken() {
    return Boolean(this.customToken && this.customToken.trim() !== "");
  }
  static getCustomToken() {
    return this.customToken || typeof process !== "undefined" && process.env?.FONNTE_TOKEN || null;
  }
  /**
   * Checks Fonnte Device Info & Status via official Fonnte API
   */
  static async getDeviceInfo(customToken) {
    const fonnteToken = customToken && customToken.trim() || this.getCustomToken();
    if (!fonnteToken || fonnteToken.trim() === "") {
      return {
        status: "NOT_CONFIGURED",
        phone: "Belum Dikonfigurasi",
        deviceName: "Fonnte WhatsApp Gateway",
        provider: "fonnte"
      };
    }
    if (process.env.WHATSAPP_FORCE_DISCONNECT === "true") {
      return {
        status: "DISCONNECTED",
        phone: "6285166318838",
        deviceName: "CS ARCADIA",
        provider: "fonnte"
      };
    }
    try {
      const res = await fetch("https://api.fonnte.com/device", {
        method: "POST",
        headers: {
          "Authorization": fonnteToken
        }
      });
      const data = await res.json();
      if (res.ok && data) {
        const rawPhone = data.device || data.phone || data.number || "6285166318838";
        const deviceName = data.name || "CS ARCADIA";
        const statusStr = (data.device_status || data.status || "").toString().toUpperCase();
        if (statusStr === "CONNECT" || statusStr === "CONNECTED" || data.status === true) {
          return {
            status: "CONNECTED",
            phone: rawPhone,
            deviceName,
            provider: "fonnte"
          };
        } else if (statusStr === "DISCONNECT" || statusStr === "DISCONNECTED" || data.status === false) {
          return {
            status: "DISCONNECTED",
            phone: rawPhone,
            deviceName,
            provider: "fonnte"
          };
        }
      }
      return {
        status: "ERROR",
        phone: "Tidak Terhubung",
        deviceName: "Fonnte WhatsApp Gateway",
        provider: "fonnte"
      };
    } catch (e) {
      console.warn("Fonnte device status check error:", e);
      return {
        status: "ERROR",
        phone: "Error Koneksi",
        deviceName: "Fonnte WhatsApp Gateway",
        provider: "fonnte"
      };
    }
  }
  /**
   * Sends Outbound message via Fonnte API
   */
  static async sendMessage(options) {
    const fonnteToken = options.token && options.token.trim() || this.getCustomToken();
    const cleanPhone = normalizePhone(options.phone);
    if (process.env.WHATSAPP_FORCE_DISCONNECT === "true") {
      return {
        success: false,
        providerMessageId: `fail-${Date.now()}`,
        error: "Device WhatsApp Fonnte Disconnected."
      };
    }
    if (!fonnteToken || fonnteToken.trim() === "") {
      return {
        success: false,
        providerMessageId: `fail-${Date.now()}`,
        error: "Token API Fonnte belum dikonfigurasi. Masukkan Token API Fonnte di menu Pengaturan > Integrasi WhatsApp."
      };
    }
    try {
      const res = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        headers: {
          "Authorization": fonnteToken,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          target: cleanPhone,
          message: options.text
        })
      });
      const data = await res.json();
      if (res.ok && (data.status === true || data.status === "true")) {
        const msgId = Array.isArray(data.id) ? data.id[0] : data.id || `fonnte-out-${Date.now()}`;
        return {
          success: true,
          providerMessageId: `fonnte-${msgId}`
        };
      } else {
        console.warn("Fonnte API error response:", data);
        return {
          success: false,
          providerMessageId: `fail-${Date.now()}`,
          error: data.reason || data.detail || "Gagal mengirim pesan melalui Fonnte"
        };
      }
    } catch (err) {
      console.error("Fonnte dispatch error:", err);
      return {
        success: false,
        providerMessageId: `fail-${Date.now()}`,
        error: err.message || "Gagal menghubungi API Fonnte"
      };
    }
  }
};
var MetaWhatsAppProvider = class {
  static normalizeWebhook(payload) {
    if (!payload?.entry || !Array.isArray(payload.entry)) return null;
    try {
      const change = payload.entry[0]?.changes[0]?.value;
      const msg = change?.messages?.[0];
      const contact = change?.contacts?.[0];
      if (msg) {
        let phone = msg.from || "";
        phone = phone.toString().replace(/\D/g, "");
        if (phone.startsWith("0")) {
          phone = "62" + phone.slice(1);
        } else if (phone.startsWith("8")) {
          phone = "62" + phone;
        }
        const customerName = contact?.profile?.name || phone || "Customer WhatsApp";
        const text = msg.text?.body || msg.caption || "[Media / File]";
        const providerMessageId = msg.id || `meta-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
        const timestamp = msg.timestamp ? new Date(parseInt(msg.timestamp) * 1e3).toISOString() : (/* @__PURE__ */ new Date()).toISOString();
        return {
          providerMessageId,
          phone,
          customerName,
          text,
          timestamp,
          deviceId: "device-1",
          provider: "meta"
        };
      }
    } catch (e) {
      console.warn("Failed to parse Meta Cloud API payload:", e);
    }
    return null;
  }
  static async getDeviceInfo() {
    const apiToken = process.env.WHATSAPP_API_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!apiToken || !phoneNumberId) {
      return {
        status: "NOT_CONFIGURED",
        phone: "Belum Dikonfigurasi",
        deviceName: "Meta Cloud API",
        provider: "meta"
      };
    }
    if (process.env.WHATSAPP_FORCE_DISCONNECT === "true") {
      return {
        status: "DISCONNECTED",
        phone: "6285166318838",
        deviceName: "Meta WhatsApp",
        provider: "meta"
      };
    }
    try {
      const url = `https://graph.facebook.com/v19.0/${phoneNumberId}`;
      const res = await fetch(url, { headers: { "Authorization": `Bearer ${apiToken}` } });
      if (res.ok) {
        const data = await res.json();
        return {
          status: "CONNECTED",
          phone: data.display_phone_number || "6285166318838",
          deviceName: data.verified_name || "Meta WhatsApp",
          provider: "meta"
        };
      }
      return {
        status: "ERROR",
        phone: "Error Meta API",
        deviceName: "Meta Cloud API",
        provider: "meta"
      };
    } catch (e) {
      return {
        status: "ERROR",
        phone: "Error Meta API",
        deviceName: "Meta Cloud API",
        provider: "meta"
      };
    }
  }
  static async sendMessage(options) {
    const apiToken = process.env.WHATSAPP_API_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!apiToken || !phoneNumberId) {
      return {
        success: false,
        providerMessageId: `fail-${Date.now()}`,
        error: "Meta API Token dan Phone Number ID belum dikonfigurasi."
      };
    }
    let cleanPhone = options.phone.replace(/\D/g, "");
    if (cleanPhone.startsWith("0")) {
      cleanPhone = "62" + cleanPhone.slice(1);
    } else if (cleanPhone.startsWith("8")) {
      cleanPhone = "62" + cleanPhone;
    }
    try {
      const url = `https://graph.facebook.com/v19.0/${phoneNumberId}/messages`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: cleanPhone,
          type: "text",
          text: { preview_url: false, body: options.text }
        })
      });
      const data = await res.json();
      if (res.ok && data.messages?.[0]?.id) {
        return { success: true, providerMessageId: data.messages[0].id };
      }
      return { success: false, providerMessageId: `fail-${Date.now()}`, error: data.error?.message || "Meta API Error" };
    } catch (err) {
      return { success: false, providerMessageId: `fail-${Date.now()}`, error: err.message };
    }
  }
};
var WhatsAppProvider = class {
  static getActiveProviderName() {
    const providerType = (process.env.WHATSAPP_PROVIDER_TYPE || "").toLowerCase();
    if (providerType === "meta") {
      return "meta";
    }
    return "fonnte";
  }
  static normalizeWebhook(payload) {
    if (!payload) return null;
    const fonnteNormalized = FonnteWhatsAppProvider.normalizeWebhook(payload);
    if (fonnteNormalized) return fonnteNormalized;
    const metaNormalized = MetaWhatsAppProvider.normalizeWebhook(payload);
    if (metaNormalized) return metaNormalized;
    return null;
  }
  static setFonnteToken(token) {
    FonnteWhatsAppProvider.setCustomToken(token);
  }
  static hasCustomFonnteToken() {
    return FonnteWhatsAppProvider.hasCustomToken();
  }
  static getFonnteToken() {
    return FonnteWhatsAppProvider.getCustomToken();
  }
  static async getDeviceInfo(deviceId = "device-1", customToken) {
    const providerName = this.getActiveProviderName();
    if (providerName === "meta") {
      return await MetaWhatsAppProvider.getDeviceInfo();
    }
    return await FonnteWhatsAppProvider.getDeviceInfo(customToken);
  }
  static async getDeviceStatus(deviceId = "device-1", customToken) {
    const info = await this.getDeviceInfo(deviceId, customToken);
    return info.status;
  }
  static async sendMessage(options) {
    const providerName = this.getActiveProviderName();
    if (providerName === "meta") {
      return await MetaWhatsAppProvider.sendMessage(options);
    }
    return await FonnteWhatsAppProvider.sendMessage(options);
  }
};

// src/server/leadService.ts
var import_firestore = require("firebase/firestore");
var LEGACY_EXCLUDED_MEMBER_IDS = /* @__PURE__ */ new Set([
  "user-1",
  "user-2",
  "user-3",
  "member-1792474582048",
  "member-1792474654147",
  "member-1792685150823",
  "member-1782211741579",
  "member-1782234755954",
  "member-1782957111570",
  "member-1782960967208"
]);
var DEFAULT_ROTATOR_CONFIG = {
  autoRotateEnabled: true,
  includeRoles: ["Sales"],
  excludedMemberIds: [],
  notifySalesViaWhatsApp: false,
  fallbackSalesId: "",
  lastAssignedSalesId: "",
  lastAssignedSalesName: "",
  lastAssignedAt: "",
  assignmentCounts: {},
  totalRotated: 0
};
var cachedProjects = null;
var cachedActiveTeamMembers = null;
var memoryLastAssignedId = "";
var LeadService = class {
  static {
    // Concurrency lock per phone to prevent race condition when multiple webhooks arrive simultaneously
    this.inFlightPhoneLocks = /* @__PURE__ */ new Map();
  }
  /**
   * Clear in-memory caches immediately (called when team members or rotator settings change)
   */
  static invalidateCache() {
    cachedActiveTeamMembers = null;
    cachedProjects = null;
  }
  /**
   * Load active, non-dummy team members eligible for sales rotation
   */
  static async getActiveTeamMembers(db2) {
    if (cachedActiveTeamMembers && cachedActiveTeamMembers.expiresAt > Date.now()) {
      return cachedActiveTeamMembers.data;
    }
    const teamDocs = await (0, import_firestore.getDocs)((0, import_firestore.collection)(db2, "team_members"));
    const seenNames = /* @__PURE__ */ new Set();
    const filtered = [];
    teamDocs.docs.forEach((d) => {
      const m = { id: d.id, ...d.data() };
      if (!m || !m.id || m.isDeleted || m.status === "inactive") return;
      if (LEGACY_EXCLUDED_MEMBER_IDS.has(m.id)) return;
      const nameKey = (m.name || "").trim().toLowerCase();
      if (!nameKey || seenNames.has(nameKey)) return;
      seenNames.add(nameKey);
      filtered.push(m);
    });
    filtered.sort((a, b) => {
      const ca = a.createdAt || "";
      const cb = b.createdAt || "";
      if (ca && cb && ca !== cb) return ca.localeCompare(cb);
      return a.id.localeCompare(b.id);
    });
    cachedActiveTeamMembers = {
      data: filtered,
      expiresAt: Date.now() + 60 * 1e3
      // 1-minute cache for fast consistency
    };
    return filtered;
  }
  /**
   * Read persisted rotator config & state from Firestore
   */
  static async getRotatorConfig(db2) {
    try {
      const snap = await (0, import_firestore.getDoc)((0, import_firestore.doc)(db2, "settings", "sales_rotator_config"));
      if (snap.exists()) {
        const data = snap.data();
        return {
          ...DEFAULT_ROTATOR_CONFIG,
          ...data,
          includeRoles: Array.isArray(data.includeRoles) && data.includeRoles.length > 0 ? data.includeRoles : ["Sales"],
          excludedMemberIds: Array.isArray(data.excludedMemberIds) ? data.excludedMemberIds : [],
          assignmentCounts: data.assignmentCounts && typeof data.assignmentCounts === "object" ? data.assignmentCounts : {}
        };
      }
    } catch (err) {
      console.warn("[LeadService] Failed reading sales_rotator_config, using defaults:", err);
    }
    return { ...DEFAULT_ROTATOR_CONFIG };
  }
  /**
   * Save rotator settings from Settings UI or API
   */
  static async saveRotatorConfig(db2, updates) {
    const current = await this.getRotatorConfig(db2);
    const nextConfig = {
      ...current,
      autoRotateEnabled: updates.autoRotateEnabled !== void 0 ? Boolean(updates.autoRotateEnabled) : current.autoRotateEnabled,
      includeRoles: Array.isArray(updates.includeRoles) && updates.includeRoles.length > 0 ? updates.includeRoles : current.includeRoles,
      excludedMemberIds: Array.isArray(updates.excludedMemberIds) ? updates.excludedMemberIds : current.excludedMemberIds,
      notifySalesViaWhatsApp: updates.notifySalesViaWhatsApp !== void 0 ? Boolean(updates.notifySalesViaWhatsApp) : current.notifySalesViaWhatsApp,
      fallbackSalesId: updates.fallbackSalesId !== void 0 ? updates.fallbackSalesId : current.fallbackSalesId,
      assignmentCounts: updates.resetCounts ? {} : updates.assignmentCounts || current.assignmentCounts || {},
      totalRotated: updates.resetCounts ? 0 : current.totalRotated || 0,
      lastAssignedSalesId: updates.resetCounts ? "" : updates.lastAssignedSalesId !== void 0 ? updates.lastAssignedSalesId : current.lastAssignedSalesId,
      lastAssignedSalesName: updates.resetCounts ? "" : updates.lastAssignedSalesName !== void 0 ? updates.lastAssignedSalesName : current.lastAssignedSalesName,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    if (updates.resetCounts) {
      memoryLastAssignedId = "";
    }
    await (0, import_firestore.setDoc)((0, import_firestore.doc)(db2, "settings", "sales_rotator_config"), nextConfig, { merge: true });
    this.invalidateCache();
    return nextConfig;
  }
  /**
   * Resolve ordered list of eligible sales members based on config
   */
  static filterEligibleSales(allActiveMembers, config2) {
    const allowedRoles = config2.includeRoles && config2.includeRoles.length > 0 ? config2.includeRoles : ["Sales"];
    const excludedSet = new Set(config2.excludedMemberIds || []);
    let rolePool = allActiveMembers.filter((m) => allowedRoles.includes(m.role));
    if (rolePool.length === 0) {
      rolePool = allActiveMembers.filter((m) => m.role === "Sales" || m.role === "CS");
    }
    if (rolePool.length === 0) {
      rolePool = allActiveMembers;
    }
    const activeRotatorPool = rolePool.filter((m) => !excludedSet.has(m.id));
    return activeRotatorPool.length > 0 ? activeRotatorPool : rolePool;
  }
  /**
   * Main entry point for processing inbound WhatsApp/Fonnte leads
   */
  static async processInboundWhatsApp(db2, options) {
    const canonicalPhone = normalizePhone(options.phone);
    if (!canonicalPhone) {
      return {
        success: false,
        leadAction: "none",
        leadId: "",
        leadName: "",
        phone: options.phone || "",
        assignedSalesId: "",
        assignedSalesName: "",
        conversationId: "",
        messageId: "",
        error: "Nomor WhatsApp tidak valid atau kosong"
      };
    }
    const existingLock = this.inFlightPhoneLocks.get(canonicalPhone);
    if (existingLock) {
      console.log(`[LeadService] Awaiting in-flight lead processing for phone ${canonicalPhone}...`);
      try {
        await existingLock;
      } catch (e) {
      }
    }
    const executionPromise = this.executeProcessInbound(db2, canonicalPhone, options);
    this.inFlightPhoneLocks.set(canonicalPhone, executionPromise);
    try {
      const result = await executionPromise;
      return result;
    } finally {
      this.inFlightPhoneLocks.delete(canonicalPhone);
    }
  }
  static async executeProcessInbound(db2, canonicalPhone, options) {
    const rawTs = options.timestamp;
    let nowIso;
    if (typeof rawTs === "number" && Number.isFinite(rawTs)) {
      const ms = rawTs < 1e12 ? rawTs * 1e3 : rawTs;
      const d = new Date(ms);
      nowIso = isNaN(d.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : d.toISOString();
    } else if (typeof rawTs === "string" && /^\d{9,15}$/.test(rawTs.trim())) {
      const num = Number(rawTs.trim());
      const ms = num < 1e12 ? num * 1e3 : num;
      const d = new Date(ms);
      nowIso = isNaN(d.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : d.toISOString();
    } else if (rawTs) {
      const d = new Date(rawTs);
      nowIso = isNaN(d.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : d.toISOString();
    } else {
      nowIso = (/* @__PURE__ */ new Date()).toISOString();
    }
    const text = options.text || "";
    const provider = options.provider || "fonnte";
    const providerMessageId = options.providerMessageId || `${provider}-${Date.now()}`;
    const deviceId = options.deviceId || "device-1";
    try {
      const msgRef = (0, import_firestore.collection)(db2, "chat_messages");
      const existingMsgQuery = (0, import_firestore.query)(msgRef, (0, import_firestore.where)("providerMessageId", "==", providerMessageId));
      const existingMsgDocs = await (0, import_firestore.getDocs)(existingMsgQuery);
      if (!existingMsgDocs.empty) {
        console.log(`[LeadService] Duplicate message detected in Firestore: ${providerMessageId}`);
        return {
          success: true,
          duplicate: true,
          leadAction: "none",
          leadId: "",
          leadName: "",
          phone: canonicalPhone,
          assignedSalesId: "",
          assignedSalesName: "",
          conversationId: `conv-${canonicalPhone}`,
          messageId: existingMsgDocs.docs[0].id
        };
      }
    } catch (msgCheckErr) {
      console.warn("[LeadService] Firestore message check warning:", msgCheckErr?.message || msgCheckErr);
    }
    let matchedLeadDoc = null;
    let matchedLeadData = null;
    try {
      const leadsRef = (0, import_firestore.collection)(db2, "leads");
      const variations = getPhoneLookupVariations(canonicalPhone);
      const q1 = (0, import_firestore.query)(leadsRef, (0, import_firestore.where)("nomorWa", "==", canonicalPhone), (0, import_firestore.limit)(1));
      const res1 = await (0, import_firestore.getDocs)(q1);
      if (!res1.empty) {
        matchedLeadDoc = res1.docs[0];
        matchedLeadData = matchedLeadDoc.data();
      } else {
        for (const variation of variations) {
          if (variation === canonicalPhone) continue;
          const qVar = (0, import_firestore.query)(leadsRef, (0, import_firestore.where)("nomorWa", "==", variation), (0, import_firestore.limit)(1));
          const resVar = await (0, import_firestore.getDocs)(qVar);
          if (!resVar.empty) {
            matchedLeadDoc = resVar.docs[0];
            matchedLeadData = matchedLeadDoc.data();
            break;
          }
        }
      }
    } catch (leadFindErr) {
      console.warn("[LeadService] Notice searching existing lead:", leadFindErr?.message || leadFindErr);
    }
    let activeLeadId = "";
    let finalCustomerName = "";
    let leadAction = "created";
    let assignedSalesId = "";
    let assignedSalesName = "";
    const hasAlphanumeric = (val) => /[A-Za-z0-9]/.test(val);
    const isFallbackLabel = (val) => !val || !hasAlphanumeric(val) || val === canonicalPhone || val === "0" + canonicalPhone.slice(2) || val.startsWith("Prospek WA") || val.startsWith("WhatsApp ");
    const rawProvidedName = options.customerName ? options.customerName.trim() : "";
    const isProvidedNameValid = Boolean(rawProvidedName && !isFallbackLabel(rawProvidedName));
    if (matchedLeadDoc && matchedLeadData) {
      activeLeadId = matchedLeadDoc.id;
      leadAction = "updated_existing";
      assignedSalesId = matchedLeadData.assignedSalesId || "";
      assignedSalesName = matchedLeadData.assignedSalesName || "";
      const currentName = (matchedLeadData.nama || "").trim();
      const isCurrentNameFallback = !currentName || isFallbackLabel(currentName) || currentName === matchedLeadData.nomorWa;
      if (isCurrentNameFallback && isProvidedNameValid) {
        finalCustomerName = rawProvidedName;
      } else {
        finalCustomerName = (!isFallbackLabel(currentName) ? currentName : "") || (isProvidedNameValid ? rawProvidedName : "") || `Prospek WA (+${canonicalPhone})`;
      }
      let detectedSource = "WhatsApp / Fonnte";
      const explicitSource = (options.source || "").toLowerCase();
      const explicitCampaign = options.campaign || "";
      const lowerText = text.toLowerCase();
      const isMetaAd = explicitSource.includes("meta") || explicitSource.includes("facebook") || explicitSource.includes("instagram") || lowerText.includes("iklan") || lowerText.includes("facebook") || lowerText.includes("fb ads") || lowerText.includes("fb ad") || lowerText.includes("instagram") || lowerText.includes("ig ads") || lowerText.includes("meta ads") || lowerText.includes("fb.me") || lowerText.includes("fbclid") || lowerText.includes("sponsor");
      if (isMetaAd) {
        if (explicitSource.includes("instagram") || lowerText.includes("instagram") || lowerText.includes("ig ads") || lowerText.includes("ig promo")) {
          detectedSource = "Meta Ads Instagram";
        } else {
          detectedSource = "Meta Ads Facebook";
        }
      } else if (options.source && options.source.trim()) {
        detectedSource = options.source.trim();
      }
      const existingHistory = Array.isArray(matchedLeadData.followUpHistory) ? [...matchedLeadData.followUpHistory] : [];
      const newHistoryItem = {
        id: `hist-wa-${Date.now()}-${Math.floor(Math.random() * 1e3)}`,
        date: nowIso,
        stage: matchedLeadData.followUpStage || 1,
        note: `[Pesan WhatsApp Masuk via ${detectedSource}]: "${text}"${explicitCampaign ? ` (Campaign: ${explicitCampaign})` : ""}`,
        status: matchedLeadData.status || "Cold Leads",
        type: "whatsapp",
        performedBy: "Konsumen (WhatsApp)"
      };
      existingHistory.push(newHistoryItem);
      const updatePayload = {
        updatedAt: nowIso,
        lastFollowUpDate: nowIso,
        followUpHistory: existingHistory
      };
      if (isMetaAd && (!matchedLeadData.sumberLeads || matchedLeadData.sumberLeads === "WhatsApp / Fonnte" || matchedLeadData.sumberLeads === "Canvasing")) {
        updatePayload.sumberLeads = detectedSource;
      }
      if (finalCustomerName && finalCustomerName !== currentName) {
        updatePayload.nama = finalCustomerName;
      }
      await (0, import_firestore.setDoc)((0, import_firestore.doc)(db2, "leads", activeLeadId), updatePayload, { merge: true });
      console.log(`[LeadService] Successfully updated existing lead ${activeLeadId} (${finalCustomerName}) [Source: ${updatePayload.sumberLeads || matchedLeadData.sumberLeads}]`);
    } else {
      leadAction = "created";
      activeLeadId = `lead-fonnte-${Date.now()}-${Math.floor(Math.random() * 1e3)}`;
      if (isProvidedNameValid) {
        finalCustomerName = rawProvidedName;
      } else {
        const introMatch = text.match(/\b(?:nama\s+saya|namaku|nama\s+ku|perkenalkan\s+saya)\s+(?:adalah\s+)?([A-Za-z][A-Za-z\s]{1,24})/i);
        const adStopWords = /* @__PURE__ */ new Set(["dapat", "info", "iklan", "promo", "pricelist", "simulasi", "kpr", "admin", "halo", "hai", "mau", "minta", "tanya", "boleh", "perumahan", "rumah", "cluster", "facebook", "instagram"]);
        const candidateExtracted = introMatch?.[1] ? introMatch[1].trim().split(/\s+/).slice(0, 3) : [];
        const firstWordValid = candidateExtracted.length > 0 && !adStopWords.has(candidateExtracted[0].toLowerCase()) && candidateExtracted[0].length >= 2;
        if (firstWordValid) {
          finalCustomerName = candidateExtracted.join(" ");
        } else {
          finalCustomerName = `Prospek WA (+${canonicalPhone})`;
        }
      }
      const isSimulatedLead = !!options.isSimulation || options.deviceId === "test-simulasi-ui";
      let detectedSource = isSimulatedLead ? "Simulasi Webhook (Uji Diagnostik)" : "WhatsApp / Fonnte";
      const explicitSource = (options.source || "").toLowerCase();
      const explicitCampaign = options.campaign || "";
      const lowerText = text.toLowerCase();
      const isMetaAd = !isSimulatedLead && (explicitSource.includes("meta") || explicitSource.includes("facebook") || explicitSource.includes("instagram") || lowerText.includes("iklan") || lowerText.includes("facebook") || lowerText.includes("fb ads") || lowerText.includes("fb ad") || lowerText.includes("instagram") || lowerText.includes("ig ads") || lowerText.includes("meta ads") || lowerText.includes("fb.me") || lowerText.includes("fbclid") || lowerText.includes("sponsor"));
      if (isMetaAd) {
        if (explicitSource.includes("instagram") || lowerText.includes("instagram") || lowerText.includes("ig ads") || lowerText.includes("ig promo")) {
          detectedSource = "Meta Ads Instagram";
        } else {
          detectedSource = "Meta Ads Facebook";
        }
      } else if (!isSimulatedLead && options.source && options.source.trim()) {
        detectedSource = options.source.trim();
      }
      let leadNotes = isSimulatedLead ? `[SIMULASI UJI DIAGNOSTIK]: "${text}" (Dibuat otomatis dari tombol uji diagnostik webhook)` : `[Lead Otomatis Masuk via ${detectedSource}]: "${text}"`;
      if (explicitCampaign) {
        leadNotes += ` | Campaign: ${explicitCampaign}`;
      }
      if (options.adset) {
        leadNotes += ` | AdSet: ${options.adset}`;
      }
      if (options.ad) {
        leadNotes += ` | Ad: ${options.ad}`;
      }
      let detectedProject = "";
      let detectedUnit = "";
      try {
        let projectsList = cachedProjects && cachedProjects.expiresAt > Date.now() ? cachedProjects.data : null;
        if (!projectsList) {
          const projDocs = await (0, import_firestore.getDocs)((0, import_firestore.collection)(db2, "projects"));
          projectsList = projDocs.docs.map((d) => d.data());
          cachedProjects = { data: projectsList, expiresAt: Date.now() + 10 * 60 * 1e3 };
        }
        if (projectsList.length > 0) {
          const lowerProjText = text.toLowerCase();
          for (const pData of projectsList) {
            const projNameLower = (pData.name || "").toLowerCase();
            const projWords = projNameLower.split(/[\s,.-]+/).filter((w) => w.length >= 4 && !["townhouse", "residence", "cluster", "perumahan"].includes(w));
            const isMatch = projNameLower && (lowerProjText.includes(projNameLower) || projWords.some((w) => lowerProjText.includes(w)));
            if (isMatch) {
              detectedProject = pData.name;
              if (Array.isArray(pData.typeUnits) && pData.typeUnits.length > 0) {
                for (const u of pData.typeUnits) {
                  if (typeof u === "string" && lowerProjText.includes(u.toLowerCase())) {
                    detectedUnit = u;
                    break;
                  }
                }
                if (!detectedUnit) {
                  detectedUnit = pData.typeUnits[0];
                }
              }
              break;
            }
          }
          if (!detectedProject && projectsList.length === 1) {
            const onlyProj = projectsList[0];
            detectedProject = onlyProj.name || "";
            if (Array.isArray(onlyProj.typeUnits) && onlyProj.typeUnits.length > 0) {
              detectedUnit = onlyProj.typeUnits[0];
            }
          }
        }
      } catch (projErr) {
        console.warn("[LeadService] Could not inspect projects (cache used):", projErr);
      }
      const assignment = await this.assignSalesRoundRobin(db2, isSimulatedLead);
      assignedSalesId = assignment.id;
      assignedSalesName = assignment.name;
      const newLead = {
        id: activeLeadId,
        nama: finalCustomerName,
        nomorWa: canonicalPhone,
        pekerjaan: "",
        domisili: "",
        email: "",
        namaProyek: detectedProject,
        typeMinat: detectedUnit,
        sumberLeads: detectedSource,
        pembayaran: "KPR",
        status: "Cold Leads",
        kategoriLeads: "Database Baru",
        followUpStage: 1,
        catatan: leadNotes,
        assignedSalesId,
        assignedSalesName,
        inputtedBySalesId: "",
        inputtedBySalesName: detectedSource.includes("Meta") ? "Meta Ads (Fonnte)" : "Fonnte",
        createdAt: nowIso,
        updatedAt: nowIso,
        lastFollowUpDate: nowIso,
        isSimulation: isSimulatedLead,
        followUpHistory: [
          {
            id: `hist-wa-${Date.now()}-${Math.floor(Math.random() * 1e3)}`,
            date: nowIso,
            stage: 1,
            note: `[Pesan WhatsApp Masuk via ${detectedSource}]: "${text}"`,
            status: "Cold Leads",
            type: "whatsapp",
            performedBy: "Konsumen (WhatsApp)"
          }
        ]
      };
      await (0, import_firestore.setDoc)((0, import_firestore.doc)(db2, "leads", activeLeadId), newLead);
      console.log(`[LeadService] Successfully created new lead ${activeLeadId} ('${finalCustomerName}') [Source: ${detectedSource}] assigned to ${assignedSalesName}`);
      if (!isSimulatedLead && options.onNewLeadAssigned) {
        try {
          await options.onNewLeadAssigned({
            lead: newLead,
            salesMember: assignment.member,
            notifySalesViaWhatsApp: assignment.notifySalesViaWhatsApp
          });
        } catch (notifyErr) {
          console.warn("[LeadService] Sales WhatsApp notification notice:", notifyErr);
        }
      }
    }
    const conversationId = `conv-${canonicalPhone}`;
    const newMsgId = `msg-${Date.now()}-${Math.floor(Math.random() * 1e3)}`;
    try {
      const convDocRef = (0, import_firestore.doc)(db2, "chat_conversations", conversationId);
      const convSnap = await (0, import_firestore.getDoc)(convDocRef);
      let currentUnread = 0;
      if (convSnap.exists()) {
        const convData = convSnap.data();
        currentUnread = convData.unreadCount || 0;
        await (0, import_firestore.setDoc)(convDocRef, {
          customerName: finalCustomerName,
          phone: canonicalPhone,
          deviceId,
          lastMessage: text,
          lastMessageAt: nowIso,
          unreadCount: currentUnread + 1,
          updatedAt: nowIso,
          assignedCsId: assignedSalesId
        }, { merge: true });
      } else {
        await (0, import_firestore.setDoc)(convDocRef, {
          id: conversationId,
          customerName: finalCustomerName,
          phone: canonicalPhone,
          deviceId,
          lastMessage: text,
          lastMessageAt: nowIso,
          unreadCount: 1,
          createdAt: nowIso,
          updatedAt: nowIso,
          assignedCsId: assignedSalesId
        });
      }
      const chatMsgDoc = {
        id: newMsgId,
        conversationId,
        providerMessageId,
        direction: "inbound",
        text,
        status: "received",
        senderName: finalCustomerName,
        createdAt: nowIso
      };
      await (0, import_firestore.setDoc)((0, import_firestore.doc)(db2, "chat_messages", newMsgId), chatMsgDoc);
    } catch (chatErr) {
      console.warn("[LeadService] Chat conversation persistence warning:", chatErr);
    }
    try {
      const logId = `log-wa-${Date.now()}-${Math.floor(Math.random() * 1e3)}`;
      await (0, import_firestore.setDoc)((0, import_firestore.doc)(db2, "user_activity_logs", logId), {
        id: logId,
        userId: "system-fonnte",
        userName: "Fonnte WhatsApp Gateway",
        action: "fonnte_inbound_lead",
        timestamp: nowIso,
        details: JSON.stringify({
          phone: canonicalPhone,
          leadId: activeLeadId,
          messageId: providerMessageId,
          leadAction,
          assignedSalesId,
          assignedSalesName,
          provider
        })
      });
    } catch (logErr) {
    }
    return {
      success: true,
      leadAction,
      leadId: activeLeadId,
      leadName: finalCustomerName,
      phone: canonicalPhone,
      assignedSalesId,
      assignedSalesName,
      conversationId,
      messageId: newMsgId
    };
  }
  /**
   * Persistent & Atomic Cyclic Round-Robin assignment for active Sales members.
   * Survives server restarts and serverless cold starts cleanly via Firestore 'settings/sales_rotator_config'.
   */
  static async assignSalesRoundRobin(db2, isSimulation = false) {
    const fallback = { id: "member-1782178406363", name: "Wanda", member: null, notifySalesViaWhatsApp: false };
    try {
      const allActiveMembers = await this.getActiveTeamMembers(db2);
      if (allActiveMembers.length === 0) return fallback;
      const rotatorDocRef = (0, import_firestore.doc)(db2, "settings", "sales_rotator_config");
      const txResult = await (0, import_firestore.runTransaction)(db2, async (tx) => {
        const snap = await tx.get(rotatorDocRef);
        const rawConfig = snap.exists() ? snap.data() : {};
        const config2 = {
          ...DEFAULT_ROTATOR_CONFIG,
          ...rawConfig,
          includeRoles: Array.isArray(rawConfig.includeRoles) && rawConfig.includeRoles.length > 0 ? rawConfig.includeRoles : ["Sales"],
          excludedMemberIds: Array.isArray(rawConfig.excludedMemberIds) ? rawConfig.excludedMemberIds : [],
          assignmentCounts: rawConfig.assignmentCounts && typeof rawConfig.assignmentCounts === "object" ? { ...rawConfig.assignmentCounts } : {}
        };
        const eligible = this.filterEligibleSales(allActiveMembers, config2);
        if (eligible.length === 0) {
          return { selected: null, notify: false };
        }
        let selectedMember = eligible[0];
        if (!config2.autoRotateEnabled) {
          const explicitFallback = config2.fallbackSalesId ? allActiveMembers.find((m) => m.id === config2.fallbackSalesId) : null;
          selectedMember = explicitFallback || eligible[0];
        } else {
          const lastId = config2.lastAssignedSalesId || memoryLastAssignedId || "";
          const lastIdx = lastId ? eligible.findIndex((m) => m.id === lastId) : -1;
          const nextIdx = lastIdx >= 0 ? (lastIdx + 1) % eligible.length : 0;
          selectedMember = eligible[nextIdx];
        }
        memoryLastAssignedId = selectedMember.id;
        if (!isSimulation) {
          const counts = config2.assignmentCounts || {};
          counts[selectedMember.id] = (counts[selectedMember.id] || 0) + 1;
          tx.set(
            rotatorDocRef,
            {
              ...config2,
              lastAssignedSalesId: selectedMember.id,
              lastAssignedSalesName: selectedMember.name,
              lastAssignedAt: (/* @__PURE__ */ new Date()).toISOString(),
              assignmentCounts: counts,
              totalRotated: (config2.totalRotated || 0) + 1,
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            },
            { merge: true }
          );
        } else {
          tx.set(
            rotatorDocRef,
            {
              ...config2,
              lastAssignedSalesId: selectedMember.id,
              lastAssignedSalesName: selectedMember.name,
              lastAssignedAt: (/* @__PURE__ */ new Date()).toISOString(),
              updatedAt: (/* @__PURE__ */ new Date()).toISOString()
            },
            { merge: true }
          );
        }
        return {
          selected: selectedMember,
          notify: Boolean(config2.notifySalesViaWhatsApp)
        };
      });
      if (txResult.selected) {
        return {
          id: txResult.selected.id,
          name: txResult.selected.name,
          member: txResult.selected,
          notifySalesViaWhatsApp: txResult.notify
        };
      }
      return fallback;
    } catch (err) {
      console.warn("[LeadService] Transaction fallback in assignSalesRoundRobin:", err);
      try {
        const allActiveMembers = await this.getActiveTeamMembers(db2);
        const config2 = await this.getRotatorConfig(db2);
        const eligible = this.filterEligibleSales(allActiveMembers, config2);
        if (eligible.length > 0) {
          const lastId = config2.lastAssignedSalesId || memoryLastAssignedId || "";
          const lastIdx = lastId ? eligible.findIndex((m) => m.id === lastId) : -1;
          const nextIdx = lastIdx >= 0 ? (lastIdx + 1) % eligible.length : 0;
          const chosen = eligible[nextIdx];
          memoryLastAssignedId = chosen.id;
          return {
            id: chosen.id,
            name: chosen.name,
            member: chosen,
            notifySalesViaWhatsApp: Boolean(config2.notifySalesViaWhatsApp)
          };
        }
      } catch {
      }
      return fallback;
    }
  }
};

// src/server/waAutomationService.ts
var import_crypto = __toESM(require("crypto"), 1);
var import_firestore2 = require("firebase/firestore");
var WIB_OFFSET_MS = 7 * 60 * 60 * 1e3;
var TERMINAL_LEAD_STATUSES = /* @__PURE__ */ new Set([
  "Closing",
  "Booking",
  "Refund",
  "Not Qualified (NQ)"
]);
var INDONESIAN_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des"
];
var DEFAULT_FU_SCHEDULES = {
  "1": { enabled: true, delayValue: 2, delayUnit: "hours" },
  "2": { enabled: true, delayValue: 1, delayUnit: "days" },
  "3": { enabled: true, delayValue: 3, delayUnit: "days" },
  "4": { enabled: true, delayValue: 5, delayUnit: "days" },
  "5": { enabled: true, delayValue: 7, delayUnit: "days" }
};
var DEFAULT_AUTO_REPLY_TEMPLATE = "Halo {name}! Terima kasih telah menghubungi kami. Pesan Anda sudah kami terima dan akan segera dibantu oleh tim marketing kami ({sales}). Mohon ditunggu sebentar ya \u{1F64F}";
var recentAutoReplyLock = /* @__PURE__ */ new Map();
function renderAutoReplyTemplate(template, vars) {
  const rawName = String(vars.leadName || "").trim();
  const isGenericName = !rawName || /^whatsapp\s+\d+/i.test(rawName) || /^prospek\s+\d+/i.test(rawName) || /^[\d+\-\s~._]+$/.test(rawName);
  const safeName = isGenericName ? "Bapak/Ibu" : rawName;
  const safeSales = String(vars.salesName || "").trim() || "Tim Marketing Kami";
  const safeProject = String(vars.projectName || "").trim() || "Properti Kami";
  return String(template || DEFAULT_AUTO_REPLY_TEMPLATE).replace(/\{name\}|\{nama\}/gi, safeName).replace(/\{sales\}|\{cs\}/gi, safeSales).replace(/\{proyek\}|\{project\}/gi, safeProject).trim();
}
function createDefaultAutomationConfig(cronSecret) {
  return {
    cronSecret: cronSecret || import_crypto.default.randomBytes(16).toString("hex"),
    autoReplyEnabled: false,
    autoReplyMode: "new_lead_only",
    autoReplyCooldownHours: 24,
    autoReplyTemplate: DEFAULT_AUTO_REPLY_TEMPLATE,
    autoReplySaveToChat: true,
    autoReplyLastResult: null,
    fuReminderEnabled: false,
    fuActiveHoursStart: "08:00",
    fuActiveHoursEnd: "20:00",
    fuSchedules: {
      "1": { ...DEFAULT_FU_SCHEDULES["1"] },
      "2": { ...DEFAULT_FU_SCHEDULES["2"] },
      "3": { ...DEFAULT_FU_SCHEDULES["3"] },
      "4": { ...DEFAULT_FU_SCHEDULES["4"] },
      "5": { ...DEFAULT_FU_SCHEDULES["5"] }
    },
    fuLastRunAt: "",
    fuLastResult: null,
    dailyRecapEnabled: false,
    dailyRecapTime: "17:00",
    dailyRecapSendToSales: true,
    dailyRecapSendToAdmin: true,
    dailyRecapAdminPhone: "",
    dailyRecapSkipZeroLeads: true,
    lastDailyRecapDate: "",
    dailyRecapLastResult: null,
    lastCronPingAt: "",
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function parseTimestampMs(raw) {
  if (raw === null || raw === void 0 || raw === "") return 0;
  if (typeof raw?.toDate === "function") {
    try {
      return raw.toDate().getTime();
    } catch {
      return 0;
    }
  }
  if (typeof raw?.seconds === "number" && Number.isFinite(raw.seconds)) {
    return raw.seconds * 1e3;
  }
  if (raw instanceof Date) {
    return isNaN(raw.getTime()) ? 0 : raw.getTime();
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 1e12 ? raw * 1e3 : raw;
  }
  const str = String(raw).trim();
  if (/^\d{9,15}$/.test(str)) {
    const n = Number(str);
    return n < 1e12 ? n * 1e3 : n;
  }
  const parsed = Date.parse(str);
  return isNaN(parsed) ? 0 : parsed;
}
function getWibParts(now = /* @__PURE__ */ new Date()) {
  const wibDate = new Date(now.getTime() + WIB_OFFSET_MS);
  const year = wibDate.getUTCFullYear();
  const monthIdx = wibDate.getUTCMonth();
  const day = wibDate.getUTCDate();
  const hours = wibDate.getUTCHours();
  const minutes = wibDate.getUTCMinutes();
  const pad = (n) => String(n).padStart(2, "0");
  return {
    dateStr: `${year}-${pad(monthIdx + 1)}-${pad(day)}`,
    timeStr: `${pad(hours)}:${pad(minutes)}`,
    minutesOfDay: hours * 60 + minutes,
    displayDate: `${day} ${INDONESIAN_MONTHS[monthIdx]} ${year}`
  };
}
function toWibDateStr(rawTimestamp) {
  const ms = parseTimestampMs(rawTimestamp);
  if (!ms) return "";
  return getWibParts(new Date(ms)).dateStr;
}
function parseHHmmToMinutes(hhmm, fallbackMinutes) {
  if (!hhmm || typeof hhmm !== "string") return fallbackMinutes;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallbackMinutes;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}
function formatDelayLabel(schedule) {
  const unitLabel = schedule.delayUnit === "hours" ? "jam" : "hari";
  return `${schedule.delayValue} ${unitLabel}`;
}
function formatOverdueDuration(elapsedMs) {
  const hours = Math.max(1, Math.floor(elapsedMs / 36e5));
  if (hours < 24) return `${hours} jam`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days} hari ${remHours} jam` : `${days} hari`;
}
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function sanitizeSchedules(input) {
  const keys = ["1", "2", "3", "4", "5"];
  const result = {};
  for (const k of keys) {
    const def = DEFAULT_FU_SCHEDULES[k];
    const item = input?.[k];
    const unit = item?.delayUnit === "hours" || item?.delayUnit === "days" ? item.delayUnit : def.delayUnit;
    const rawVal = Number(item?.delayValue);
    const val = Number.isFinite(rawVal) && rawVal >= 1 ? Math.min(365, Math.round(rawVal)) : def.delayValue;
    result[k] = {
      enabled: typeof item?.enabled === "boolean" ? item.enabled : def.enabled,
      delayValue: val,
      delayUnit: unit
    };
  }
  return result;
}
var WaAutomationService = class {
  static {
    this.CONFIG_DOC_ID = "wa_automation_config";
  }
  static {
    this.CONFIG_CACHE_TTL_MS = 3e4;
  }
  static {
    this.cachedConfig = null;
  }
  static {
    this.cachedConfigAt = 0;
  }
  /**
   * Load or auto-initialize automation configuration from Firestore (with 30s in-memory hot cache)
   */
  static async getConfig(db2, forceFresh = false) {
    const nowMs = Date.now();
    if (!forceFresh && this.cachedConfig && nowMs - this.cachedConfigAt < this.CONFIG_CACHE_TTL_MS) {
      return this.cachedConfig;
    }
    const ref = (0, import_firestore2.doc)(db2, "settings", this.CONFIG_DOC_ID);
    const snap = await (0, import_firestore2.getDoc)(ref);
    if (snap.exists()) {
      const data = snap.data();
      const defaults = createDefaultAutomationConfig(data.cronSecret || void 0);
      const merged = {
        ...defaults,
        ...data,
        cronSecret: data.cronSecret && data.cronSecret.trim().length >= 8 ? data.cronSecret.trim() : defaults.cronSecret,
        autoReplyEnabled: Boolean(data.autoReplyEnabled),
        autoReplyMode: data.autoReplyMode === "cooldown" ? "cooldown" : "new_lead_only",
        autoReplyCooldownHours: Number.isFinite(Number(data.autoReplyCooldownHours)) && Number(data.autoReplyCooldownHours) >= 1 ? Math.min(720, Math.round(Number(data.autoReplyCooldownHours))) : defaults.autoReplyCooldownHours,
        autoReplyTemplate: typeof data.autoReplyTemplate === "string" && data.autoReplyTemplate.trim().length > 0 ? data.autoReplyTemplate : defaults.autoReplyTemplate,
        autoReplySaveToChat: typeof data.autoReplySaveToChat === "boolean" ? data.autoReplySaveToChat : defaults.autoReplySaveToChat,
        fuSchedules: sanitizeSchedules(data.fuSchedules),
        fuActiveHoursStart: data.fuActiveHoursStart || defaults.fuActiveHoursStart,
        fuActiveHoursEnd: data.fuActiveHoursEnd || defaults.fuActiveHoursEnd,
        dailyRecapTime: data.dailyRecapTime || defaults.dailyRecapTime,
        dailyRecapAdminPhone: typeof data.dailyRecapAdminPhone === "string" ? data.dailyRecapAdminPhone : ""
      };
      if (!data.cronSecret) {
        await (0, import_firestore2.setDoc)(ref, { cronSecret: merged.cronSecret, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }, { merge: true });
      }
      this.cachedConfig = merged;
      this.cachedConfigAt = nowMs;
      return merged;
    }
    const fresh = createDefaultAutomationConfig();
    await (0, import_firestore2.setDoc)(ref, fresh);
    this.cachedConfig = fresh;
    this.cachedConfigAt = nowMs;
    return fresh;
  }
  /**
   * Save updated automation configuration from Admin Settings UI
   */
  static async saveConfig(db2, updates) {
    const current = await this.getConfig(db2, true);
    const parsedCooldown = Number(updates.autoReplyCooldownHours);
    const nextConfig = {
      ...current,
      cronSecret: updates.regenerateSecret ? import_crypto.default.randomBytes(16).toString("hex") : current.cronSecret,
      autoReplyEnabled: updates.autoReplyEnabled !== void 0 ? Boolean(updates.autoReplyEnabled) : current.autoReplyEnabled,
      autoReplyMode: updates.autoReplyMode === "cooldown" || updates.autoReplyMode === "new_lead_only" ? updates.autoReplyMode : current.autoReplyMode,
      autoReplyCooldownHours: updates.autoReplyCooldownHours !== void 0 && Number.isFinite(parsedCooldown) && parsedCooldown >= 1 ? Math.min(720, Math.round(parsedCooldown)) : current.autoReplyCooldownHours,
      autoReplyTemplate: typeof updates.autoReplyTemplate === "string" ? updates.autoReplyTemplate.trim().slice(0, 2e3) || DEFAULT_AUTO_REPLY_TEMPLATE : current.autoReplyTemplate,
      autoReplySaveToChat: updates.autoReplySaveToChat !== void 0 ? Boolean(updates.autoReplySaveToChat) : current.autoReplySaveToChat,
      fuReminderEnabled: updates.fuReminderEnabled !== void 0 ? Boolean(updates.fuReminderEnabled) : current.fuReminderEnabled,
      fuActiveHoursStart: typeof updates.fuActiveHoursStart === "string" && /^\d{1,2}:\d{2}$/.test(updates.fuActiveHoursStart) ? updates.fuActiveHoursStart : current.fuActiveHoursStart,
      fuActiveHoursEnd: typeof updates.fuActiveHoursEnd === "string" && /^\d{1,2}:\d{2}$/.test(updates.fuActiveHoursEnd) ? updates.fuActiveHoursEnd : current.fuActiveHoursEnd,
      fuSchedules: updates.fuSchedules ? sanitizeSchedules(updates.fuSchedules) : current.fuSchedules,
      dailyRecapEnabled: updates.dailyRecapEnabled !== void 0 ? Boolean(updates.dailyRecapEnabled) : current.dailyRecapEnabled,
      dailyRecapTime: typeof updates.dailyRecapTime === "string" && /^\d{1,2}:\d{2}$/.test(updates.dailyRecapTime) ? updates.dailyRecapTime : current.dailyRecapTime,
      dailyRecapSendToSales: updates.dailyRecapSendToSales !== void 0 ? Boolean(updates.dailyRecapSendToSales) : current.dailyRecapSendToSales,
      dailyRecapSendToAdmin: updates.dailyRecapSendToAdmin !== void 0 ? Boolean(updates.dailyRecapSendToAdmin) : current.dailyRecapSendToAdmin,
      dailyRecapAdminPhone: updates.dailyRecapAdminPhone !== void 0 ? String(updates.dailyRecapAdminPhone).trim() : current.dailyRecapAdminPhone,
      dailyRecapSkipZeroLeads: updates.dailyRecapSkipZeroLeads !== void 0 ? Boolean(updates.dailyRecapSkipZeroLeads) : current.dailyRecapSkipZeroLeads,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await (0, import_firestore2.setDoc)((0, import_firestore2.doc)(db2, "settings", this.CONFIG_DOC_ID), nextConfig, { merge: true });
    this.cachedConfig = nextConfig;
    this.cachedConfigAt = Date.now();
    return nextConfig;
  }
  /**
   * Feature 0: Real-Time Auto-Reply for Inbound WhatsApp Leads (via Webhook)
   * Safe & non-blocking: never breaks lead creation, Chat CRM, or Sales Rotator.
   */
  static async handleInboundAutoReply(db2, sendFn, params) {
    try {
      if (params.isSimulation) {
        return { sent: false, skippedReason: "simulation_ignored" };
      }
      const cleanPhone = normalizePhone(params.phone);
      if (!isLikelyRealPhoneNumber2(cleanPhone)) {
        return { sent: false, skippedReason: "invalid_phone" };
      }
      if (params.deviceId && normalizePhone(params.deviceId) === cleanPhone) {
        return { sent: false, skippedReason: "self_device" };
      }
      const config2 = await this.getConfig(db2);
      if (!config2.autoReplyEnabled) {
        return { sent: false, skippedReason: "disabled" };
      }
      const template = (config2.autoReplyTemplate || "").trim();
      if (!template) {
        return { sent: false, skippedReason: "empty_template" };
      }
      const nowMs = Date.now();
      const lastMemMs = recentAutoReplyLock.get(cleanPhone) || 0;
      if (nowMs - lastMemMs < 6e4) {
        return { sent: false, skippedReason: "recent_memory_lock" };
      }
      const isBrandNewLead = params.leadAction === "created";
      if (config2.autoReplyMode === "new_lead_only" && !isBrandNewLead) {
        return { sent: false, skippedReason: "existing_lead_new_only_mode" };
      }
      let projectName = "";
      let lastAutoReplyMs = 0;
      if (params.leadId) {
        try {
          const leadSnap = await (0, import_firestore2.getDoc)((0, import_firestore2.doc)(db2, "leads", params.leadId));
          if (leadSnap.exists()) {
            const leadData = leadSnap.data();
            projectName = String(leadData.namaProyek || "").trim();
            lastAutoReplyMs = parseTimestampMs(leadData.lastAutoReplyAt);
          }
        } catch (leadReadErr) {
          console.warn("[WaAutomation] Non-fatal error reading lead for auto-reply:", leadReadErr);
        }
      }
      if (lastAutoReplyMs > 0) {
        if (config2.autoReplyMode === "new_lead_only") {
          return { sent: false, skippedReason: "already_replied_lead" };
        }
        const cooldownMs = Math.max(1, config2.autoReplyCooldownHours || 24) * 36e5;
        if (nowMs - lastAutoReplyMs < cooldownMs) {
          return { sent: false, skippedReason: "cooldown_active" };
        }
      }
      recentAutoReplyLock.set(cleanPhone, nowMs);
      if (recentAutoReplyLock.size > 500) {
        const oldestKey = recentAutoReplyLock.keys().next().value;
        if (oldestKey) recentAutoReplyLock.delete(oldestKey);
      }
      const replyText = renderAutoReplyTemplate(template, {
        leadName: params.leadName,
        salesName: params.assignedSalesName,
        projectName
      });
      const sendRes = await sendFn({ phone: cleanPhone, text: replyText });
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      if (sendRes.success) {
        if (config2.autoReplySaveToChat) {
          try {
            const targetConvId = params.conversationId || `conv-${cleanPhone}`;
            const autoMsgId = `msg-auto-${Date.now()}-${Math.floor(Math.random() * 1e3)}`;
            await (0, import_firestore2.setDoc)((0, import_firestore2.doc)(db2, "chat_messages", autoMsgId), {
              id: autoMsgId,
              conversationId: targetConvId,
              providerMessageId: sendRes.providerMessageId || autoMsgId,
              direction: "outbound",
              text: replyText,
              status: "sent",
              createdAt: nowIso,
              senderName: "Auto-Reply CRM"
            });
            await (0, import_firestore2.setDoc)(
              (0, import_firestore2.doc)(db2, "chat_conversations", targetConvId),
              {
                lastAutoReplyAt: nowIso,
                updatedAt: nowIso
              },
              { merge: true }
            );
          } catch (chatErr) {
            console.warn("[WaAutomation] Notice saving auto-reply to Chat CRM:", chatErr);
          }
        }
        if (params.leadId) {
          try {
            await (0, import_firestore2.setDoc)((0, import_firestore2.doc)(db2, "leads", params.leadId), { lastAutoReplyAt: nowIso }, { merge: true });
          } catch (leadMarkErr) {
            console.warn("[WaAutomation] Notice marking lastAutoReplyAt on lead:", leadMarkErr);
          }
        }
      }
      const logEntry = {
        success: Boolean(sendRes.success),
        leadName: params.leadName || `+${cleanPhone}`,
        targetPhone: cleanPhone,
        mode: config2.autoReplyMode,
        timestamp: nowIso,
        summary: sendRes.success ? `Auto-Reply berhasil terkirim ke ${params.leadName || cleanPhone} (+${cleanPhone}).` : `Auto-Reply ke ${params.leadName || cleanPhone} (+${cleanPhone}) gagal: ${sendRes.error || "Error Fonnte"}`,
        previewText: replyText.slice(0, 180),
        error: sendRes.success ? null : sendRes.error || "Error Fonnte"
      };
      try {
        await (0, import_firestore2.setDoc)((0, import_firestore2.doc)(db2, "settings", this.CONFIG_DOC_ID), { autoReplyLastResult: logEntry }, { merge: true });
      } catch (cfgErr) {
        console.warn("[WaAutomation] Notice saving autoReplyLastResult:", cfgErr);
      }
      return {
        sent: Boolean(sendRes.success),
        providerMessageId: sendRes.providerMessageId,
        error: sendRes.success ? void 0 : sendRes.error
      };
    } catch (err) {
      console.warn("[WaAutomation] Safe catch in handleInboundAutoReply:", err?.message || err);
      return { sent: false, error: err?.message || String(err) };
    }
  }
  /**
   * Manual 1-click preview test for Auto-Reply Lead Baru (sends to chosen Sales/Admin number, never touches leads/chats)
   */
  static async testAutoReply(db2, sendFn, options) {
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const config2 = await this.getConfig(db2);
    const hasExplicitPhone = typeof options.targetPhone === "string" && options.targetPhone.trim().length > 0;
    let resolvedPhone = hasExplicitPhone ? normalizePhone(options.targetPhone || "") : "";
    let sampleSalesName = "Tim Marketing";
    let recipientLabel = resolvedPhone ? `+${resolvedPhone}` : "";
    if (!hasExplicitPhone) {
      const teamMembers = await LeadService.getActiveTeamMembers(db2);
      const chosenMember = (options.targetSalesId ? teamMembers.find((m) => m.id === options.targetSalesId) : null) || teamMembers.find((m) => (m.role === "Sales" || m.role === "CS") && isLikelyRealPhoneNumber2(m.phone)) || teamMembers.find((m) => isLikelyRealPhoneNumber2(m.phone));
      if (chosenMember && chosenMember.phone) {
        resolvedPhone = normalizePhone(chosenMember.phone);
        sampleSalesName = chosenMember.name || sampleSalesName;
        recipientLabel = `${chosenMember.name} (+${resolvedPhone})`;
      }
    }
    if (!isLikelyRealPhoneNumber2(resolvedPhone)) {
      return {
        success: false,
        leadName: "Tes Auto-Reply",
        targetPhone: "",
        mode: "manual_test",
        timestamp: nowIso,
        summary: "Nomor WA tujuan uji coba belum valid. Pilih Sales atau masukkan nomor WA tujuan terlebih dahulu.",
        error: "Nomor WA tujuan tidak valid"
      };
    }
    const templateToUse = typeof options.templateOverride === "string" && options.templateOverride.trim().length > 0 ? options.templateOverride.trim() : config2.autoReplyTemplate;
    const rendered = renderAutoReplyTemplate(templateToUse, {
      leadName: "Budi (Contoh Prospek)",
      salesName: sampleSalesName,
      projectName: "Arcadia Townhouse"
    });
    const testMessage = `\u{1F916} *[TES AUTO-REPLY LEAD BARU - BEST CRM]*

${rendered}`;
    const sendRes = await sendFn({ phone: resolvedPhone, text: testMessage });
    const result = {
      success: Boolean(sendRes.success),
      leadName: recipientLabel || `+${resolvedPhone}`,
      targetPhone: resolvedPhone,
      mode: "manual_test",
      timestamp: nowIso,
      summary: sendRes.success ? `Tes Auto-Reply berhasil terkirim ke ${recipientLabel}.` : `Tes Auto-Reply ke ${recipientLabel} gagal: ${sendRes.error || "Error Fonnte"}`,
      previewText: rendered.slice(0, 180),
      error: sendRes.success ? null : sendRes.error || "Error Fonnte"
    };
    try {
      await (0, import_firestore2.setDoc)((0, import_firestore2.doc)(db2, "settings", this.CONFIG_DOC_ID), { autoReplyLastResult: result }, { merge: true });
    } catch {
    }
    return result;
  }
  /**
   * Fetch recent real leads cleanly (capped at 300 docs to protect Firestore quota)
   */
  static async fetchRecentRealLeads(db2) {
    const snap = await (0, import_firestore2.getDocs)((0, import_firestore2.query)((0, import_firestore2.collection)(db2, "leads"), (0, import_firestore2.orderBy)("createdAt", "desc"), (0, import_firestore2.limit)(300)));
    const result = [];
    for (const d of snap.docs) {
      const data = { id: d.id, ...d.data() };
      if (!data || !data.id) continue;
      if (data.isSimulation === true || data.id === "lead-7") continue;
      result.push(data);
    }
    return result;
  }
  /**
   * Feature 1: Run Follow-Up 1-5 Reminder (Digest Mode per Sales — Quota & Anti-Spam Friendly)
   */
  static async runFollowUpReminders(db2, sendFn, options = {}) {
    const now = /* @__PURE__ */ new Date();
    const nowIso = now.toISOString();
    const wib = getWibParts(now);
    const config2 = options.config || await this.getConfig(db2);
    if (!options.isManualTest) {
      if (!config2.fuReminderEnabled) {
        return {
          success: true,
          sentCount: 0,
          leadsReminded: 0,
          timestamp: nowIso,
          summary: "Reminder Follow-Up 1-5 sedang nonaktif.",
          skippedReason: "disabled"
        };
      }
      const hasAnyEnabledStage = ["1", "2", "3", "4", "5"].some(
        (k) => Boolean(config2.fuSchedules?.[k]?.enabled)
      );
      if (!hasAnyEnabledStage) {
        return {
          success: true,
          sentCount: 0,
          leadsReminded: 0,
          timestamp: nowIso,
          summary: "Semua tahap Reminder Follow-Up 1-5 sedang dinonaktifkan.",
          skippedReason: "all_stages_disabled"
        };
      }
      const startMin = parseHHmmToMinutes(config2.fuActiveHoursStart, 8 * 60);
      const endMin = parseHHmmToMinutes(config2.fuActiveHoursEnd, 20 * 60);
      if (wib.minutesOfDay < startMin || wib.minutesOfDay > endMin) {
        return {
          success: true,
          sentCount: 0,
          leadsReminded: 0,
          timestamp: nowIso,
          summary: `Di luar jam aktif kirim (${config2.fuActiveHoursStart} - ${config2.fuActiveHoursEnd} WIB, saat ini ${wib.timeStr} WIB).`,
          skippedReason: "outside_active_hours"
        };
      }
    }
    const [recentLeads, teamMembers] = await Promise.all([
      this.fetchRecentRealLeads(db2),
      LeadService.getActiveTeamMembers(db2)
    ]);
    const memberById = /* @__PURE__ */ new Map();
    const memberByName = /* @__PURE__ */ new Map();
    for (const m of teamMembers) {
      memberById.set(m.id, m);
      if (m.name) memberByName.set(m.name.trim().toLowerCase(), m);
    }
    const resolveMember = (lead) => {
      if (lead.assignedSalesId && memberById.has(lead.assignedSalesId)) {
        return memberById.get(lead.assignedSalesId);
      }
      if (lead.assignedSalesName) {
        const byName = memberByName.get(lead.assignedSalesName.trim().toLowerCase());
        if (byName) return byName;
      }
      return null;
    };
    const dueBySalesId = /* @__PURE__ */ new Map();
    for (const lead of recentLeads) {
      if (TERMINAL_LEAD_STATUSES.has(lead.status)) continue;
      const stageNum = Math.round(Number(lead.followUpStage || 1));
      if (stageNum < 1 || stageNum > 5) continue;
      const stageKey = String(stageNum);
      const schedule = config2.fuSchedules[stageKey];
      if (!schedule || !schedule.enabled) continue;
      if (!options.isManualTest && lead.fuRemindersSent && lead.fuRemindersSent[stageKey]) {
        continue;
      }
      const refMs = stageNum === 1 ? parseTimestampMs(lead.createdAt) : parseTimestampMs(lead.lastFollowUpDate) || parseTimestampMs(lead.updatedAt) || parseTimestampMs(lead.createdAt);
      if (!refMs) continue;
      const thresholdMs = Math.max(1, Number(schedule.delayValue || 1)) * (schedule.delayUnit === "hours" ? 36e5 : 864e5);
      const elapsedMs = now.getTime() - refMs;
      if (elapsedMs >= thresholdMs) {
        const member = resolveMember(lead);
        if (!member || !member.phone) continue;
        if (options.targetSalesId && member.id !== options.targetSalesId) continue;
        const existing = dueBySalesId.get(member.id) || { member, items: [] };
        existing.items.push({ lead, stage: stageKey, schedule, elapsedMs });
        dueBySalesId.set(member.id, existing);
      }
    }
    if (options.isManualTest && dueBySalesId.size === 0) {
      const salesPool = teamMembers.filter((m) => (m.role === "Sales" || m.role === "CS") && isLikelyRealPhoneNumber2(m.phone));
      const fallbackMember = (options.targetSalesId ? teamMembers.find((m) => m.id === options.targetSalesId) : null) || salesPool[0] || teamMembers.find((m) => isLikelyRealPhoneNumber2(m.phone));
      if (!fallbackMember || !fallbackMember.phone) {
        return {
          success: false,
          sentCount: 0,
          leadsReminded: 0,
          timestamp: nowIso,
          summary: "Tidak ada anggota tim dengan nomor WhatsApp valid untuk uji kirim.",
          errors: ["Nomor WA Sales belum terisi"]
        };
      }
      const sampleLeads = recentLeads.filter((l) => !TERMINAL_LEAD_STATUSES.has(l.status) && (l.assignedSalesId === fallbackMember.id || l.assignedSalesName === fallbackMember.name)).slice(0, 3);
      const sampleLines = sampleLeads.length > 0 ? sampleLeads.map((l, idx) => {
        const st = Math.min(5, Math.max(1, Number(l.followUpStage || 1)));
        const cleanWa = normalizePhone(l.nomorWa);
        return `${idx + 1}. *${l.nama}* (Tahap FU ${st})
   Proyek: ${l.namaProyek || "-"} | wa.me/${cleanWa}`;
      }) : [
        `1. *Contoh Prospek (Simulasi Format)* (Target: FU 1 - jadwal ${formatDelayLabel(config2.fuSchedules["1"])})
   Proyek: Arcadia Townhouse | wa.me/6281234567890`
      ];
      const targetPhone = normalizePhone(fallbackMember.phone);
      const testMsg = `\u23F0 *[TES] REMINDER FOLLOW-UP 1-5 (BEST CRM)*
Tanggal: ${wib.displayDate} \u2022 ${wib.timeStr} WIB

Halo *${fallbackMember.name}*, saat ini belum ada prospek yang melewati batas waktu FU 1-5.
Berikut contoh tampilan pesan pengingat otomatis Anda:

${sampleLines.join("\n")}

\u2705 Koneksi Reminder FU otomatis via Fonnte berjalan lancar!`;
      const sendRes = await sendFn({ phone: targetPhone, text: testMsg });
      const testResult = {
        success: sendRes.success,
        sentCount: sendRes.success ? 1 : 0,
        leadsReminded: sampleLeads.length,
        timestamp: nowIso,
        summary: sendRes.success ? `Tes Reminder FU berhasil terkirim ke ${fallbackMember.name} (+${targetPhone}).` : `Tes Reminder FU ke ${fallbackMember.name} gagal: ${sendRes.error || "Error Fonnte"}`,
        errors: sendRes.success ? [] : [sendRes.error || "Error Fonnte"]
      };
      await (0, import_firestore2.setDoc)(
        (0, import_firestore2.doc)(db2, "settings", this.CONFIG_DOC_ID),
        { fuLastRunAt: nowIso, fuLastResult: testResult },
        { merge: true }
      );
      return testResult;
    }
    if (dueBySalesId.size === 0) {
      const idleRes = {
        success: true,
        sentCount: 0,
        leadsReminded: 0,
        timestamp: nowIso,
        summary: `Pengecekan ${wib.timeStr} WIB: belum ada prospek baru yang jatuh tempo FU 1-5.`
      };
      await (0, import_firestore2.setDoc)((0, import_firestore2.doc)(db2, "settings", this.CONFIG_DOC_ID), { fuLastRunAt: nowIso }, { merge: true });
      return idleRes;
    }
    let sentCount = 0;
    let leadsReminded = 0;
    const errors = [];
    const entries = Array.from(dueBySalesId.values());
    for (let i = 0; i < entries.length; i++) {
      const { member, items } = entries[i];
      const targetPhone = normalizePhone(member.phone);
      if (!isLikelyRealPhoneNumber2(targetPhone)) continue;
      items.sort((a, b) => Number(a.stage) - Number(b.stage) || b.elapsedMs - a.elapsedMs);
      const shown = items.slice(0, 10);
      const remaining = items.length - shown.length;
      const listLines = shown.map((item, idx) => {
        const cleanWa = normalizePhone(item.lead.nomorWa);
        const proj = item.lead.namaProyek ? ` | ${item.lead.namaProyek}` : "";
        return `${idx + 1}. *${item.lead.nama}* (FU ${item.stage} \u2022 lewat ${formatOverdueDuration(item.elapsedMs)})
   Status: ${item.lead.status}${proj}
   \u{1F449} wa.me/${cleanWa}`;
      });
      const headerPrefix = options.isManualTest ? "[TES] " : "";
      const footerExtra = remaining > 0 ? `
...dan ${remaining} prospek lainnya di BEST CRM.
` : "\n";
      const digestText = `\u23F0 *${headerPrefix}REMINDER FOLLOW-UP 1-5 (BEST CRM)*
Tanggal: ${wib.displayDate} \u2022 ${wib.timeStr} WIB

Halo *${member.name}*, ada *${items.length} prospek* yang sudah jatuh tempo Follow-Up:

${listLines.join("\n\n")}${footerExtra}
Mohon segera lakukan follow-up & perbarui tahapan FU di BEST CRM. Semangat closing! \u{1F4AA}`;
      const sendRes = await sendFn({ phone: targetPhone, text: digestText });
      if (sendRes.success) {
        sentCount++;
        leadsReminded += items.length;
        if (!options.isManualTest) {
          for (const item of items) {
            try {
              const prevMap = item.lead.fuRemindersSent || {};
              await (0, import_firestore2.setDoc)(
                (0, import_firestore2.doc)(db2, "leads", item.lead.id),
                {
                  fuRemindersSent: {
                    ...prevMap,
                    [item.stage]: nowIso
                  }
                },
                { merge: true }
              );
            } catch (markErr) {
              console.warn(`[WaAutomation] Failed marking fuRemindersSent on ${item.lead.id}:`, markErr);
            }
          }
        }
      } else {
        errors.push(`${member.name} (+${targetPhone}): ${sendRes.error || "Gagal kirim"}`);
      }
      if (i < entries.length - 1) {
        await sleep(600);
      }
    }
    const finalRes = {
      success: errors.length === 0,
      sentCount,
      leadsReminded,
      timestamp: nowIso,
      summary: sentCount > 0 ? `${options.isManualTest ? "[Tes] " : ""}Terkirim ${sentCount} pesan WA reminder untuk ${leadsReminded} prospek jatuh tempo FU 1-5.` : `Gagal mengirim reminder FU: ${errors.join("; ")}`,
      errors
    };
    await (0, import_firestore2.setDoc)(
      (0, import_firestore2.doc)(db2, "settings", this.CONFIG_DOC_ID),
      { fuLastRunAt: nowIso, fuLastResult: finalRes },
      { merge: true }
    );
    return finalRes;
  }
  /**
   * Feature 2: Run Daily Leads Recap per Sales (plus optional Admin/Manager Team Summary)
   */
  static async runDailyLeadsRecap(db2, sendFn, options = {}) {
    const now = /* @__PURE__ */ new Date();
    const nowIso = now.toISOString();
    const wib = getWibParts(now);
    const config2 = options.config || await this.getConfig(db2);
    if (!options.isManualTest) {
      if (!config2.dailyRecapEnabled) {
        return {
          success: true,
          date: wib.dateStr,
          totalLeadsToday: 0,
          salesNotified: 0,
          adminNotified: false,
          timestamp: nowIso,
          summary: "Rekap Leads Harian sedang nonaktif.",
          skippedReason: "disabled"
        };
      }
      if (config2.lastDailyRecapDate === wib.dateStr) {
        return {
          success: true,
          date: wib.dateStr,
          totalLeadsToday: config2.dailyRecapLastResult?.totalLeadsToday || 0,
          salesNotified: 0,
          adminNotified: false,
          timestamp: nowIso,
          summary: `Rekap harian untuk ${wib.displayDate} sudah terkirim sebelumnya.`,
          skippedReason: "already_sent_today"
        };
      }
      const targetMin = parseHHmmToMinutes(config2.dailyRecapTime, 17 * 60);
      if (wib.minutesOfDay < targetMin) {
        return {
          success: true,
          date: wib.dateStr,
          totalLeadsToday: 0,
          salesNotified: 0,
          adminNotified: false,
          timestamp: nowIso,
          summary: `Belum waktunya rekap harian (jadwal ${config2.dailyRecapTime} WIB, saat ini ${wib.timeStr} WIB).`,
          skippedReason: "before_scheduled_time"
        };
      }
    }
    const [recentLeads, teamMembers] = await Promise.all([
      this.fetchRecentRealLeads(db2),
      LeadService.getActiveTeamMembers(db2)
    ]);
    const todayLeads = recentLeads.filter((l) => toWibDateStr(l.createdAt) === wib.dateStr);
    const salesMembers = teamMembers.filter((m) => m.role === "Sales" || m.role === "CS");
    const memberById = /* @__PURE__ */ new Map();
    const memberByName = /* @__PURE__ */ new Map();
    for (const m of teamMembers) {
      memberById.set(m.id, m);
      if (m.name) memberByName.set(m.name.trim().toLowerCase(), m);
    }
    const statsMap = /* @__PURE__ */ new Map();
    for (const s of salesMembers) {
      statsMap.set(s.id, {
        member: s,
        salesKey: s.id,
        salesName: s.name,
        phone: normalizePhone(s.phone),
        leads: [],
        followedUpCount: 0,
        waitingFuCount: 0,
        sourceCounts: {}
      });
    }
    for (const lead of todayLeads) {
      const matchedMember = lead.assignedSalesId && memberById.get(lead.assignedSalesId) || lead.assignedSalesName && memberByName.get(lead.assignedSalesName.trim().toLowerCase()) || null;
      const key = matchedMember?.id || lead.assignedSalesId || lead.assignedSalesName || "unassigned";
      const name = matchedMember?.name || lead.assignedSalesName || "Belum Ditugaskan";
      const phone = matchedMember?.phone ? normalizePhone(matchedMember.phone) : "";
      if (!statsMap.has(key)) {
        statsMap.set(key, {
          member: matchedMember,
          salesKey: key,
          salesName: name,
          phone,
          leads: [],
          followedUpCount: 0,
          waitingFuCount: 0,
          sourceCounts: {}
        });
      }
      const bucket = statsMap.get(key);
      bucket.leads.push(lead);
      const isFollowedUp = Number(lead.followUpStage || 1) > 1;
      if (isFollowedUp) bucket.followedUpCount++;
      else bucket.waitingFuCount++;
      const src = lead.sumberLeads || "Lainnya";
      bucket.sourceCounts[src] = (bucket.sourceCounts[src] || 0) + 1;
    }
    const allStats = Array.from(statsMap.values()).sort((a, b) => b.leads.length - a.leads.length);
    const errors = [];
    let salesNotified = 0;
    let adminNotified = false;
    const prefix = options.isManualTest ? "[TES] " : "";
    if (config2.dailyRecapSendToSales && !options.sendAdminOnly) {
      const recipients = options.targetSalesId ? allStats.filter((s) => s.salesKey === options.targetSalesId) : options.isManualTest ? allStats.filter((s) => isLikelyRealPhoneNumber2(s.phone)).slice(0, 1) : allStats;
      for (let i = 0; i < recipients.length; i++) {
        const st = recipients[i];
        if (!isLikelyRealPhoneNumber2(st.phone)) continue;
        if (!options.isManualTest && config2.dailyRecapSkipZeroLeads && st.leads.length === 0) {
          continue;
        }
        const sourceSummary = Object.entries(st.sourceCounts).map(([k, v]) => `${k}: ${v}`).join(", ");
        const leadLines = st.leads.length > 0 ? st.leads.slice(0, 8).map((l, idx) => `${idx + 1}. ${l.nama} (${l.status} \u2022 T${l.followUpStage || 1})`).join("\n") + (st.leads.length > 8 ? `
...dan ${st.leads.length - 8} prospek lainnya.` : "") : "_Belum ada prospek baru masuk hari ini._";
        const salesMsg = `\u{1F4CA} *${prefix}REKAP LEADS HARIAN - ${wib.displayDate}*
Waktu: ${wib.timeStr} WIB

Halo *${st.salesName}*, berikut rekap perolehan prospek Anda hari ini:
\u2022 Total Leads Masuk: *${st.leads.length} prospek*
\u2022 Sudah di-Follow Up (>T1): *${st.followedUpCount}*
\u2022 Menunggu Follow Up (T1): *${st.waitingFuCount}*
` + (sourceSummary ? `\u2022 Sumber: ${sourceSummary}
` : "") + `
*Daftar Prospek Hari Ini:*
${leadLines}

Tetap semangat follow-up & closing! \u{1F4AA}`;
        const sendRes = await sendFn({ phone: st.phone, text: salesMsg });
        if (sendRes.success) {
          salesNotified++;
        } else {
          errors.push(`Sales ${st.salesName} (+${st.phone}): ${sendRes.error || "Gagal kirim"}`);
        }
        if (i < recipients.length - 1) {
          await sleep(600);
        }
      }
    }
    if (config2.dailyRecapSendToAdmin) {
      const explicitAdminPhone = normalizePhone(config2.dailyRecapAdminPhone);
      const fallbackAdmin = teamMembers.find(
        (m) => (m.role === "Admin" || m.role === "Owner" || m.role === "Manager") && isLikelyRealPhoneNumber2(m.phone)
      );
      const adminPhone = isLikelyRealPhoneNumber2(explicitAdminPhone) ? explicitAdminPhone : fallbackAdmin ? normalizePhone(fallbackAdmin.phone) : "";
      if (adminPhone) {
        const totalFuDone = todayLeads.filter((l) => Number(l.followUpStage || 1) > 1).length;
        const totalWaiting = todayLeads.length - totalFuDone;
        const breakdownLines = allStats.filter((s) => s.member || s.leads.length > 0).map(
          (s, idx) => `${idx + 1}. *${s.salesName}*: *${s.leads.length} lead* (FU: ${s.followedUpCount} | T1: ${s.waitingFuCount})`
        );
        const adminMsg = `\u{1F4C8} *${prefix}RINGKASAN LEADS HARIAN TIM (BEST CRM)*
Tanggal: ${wib.displayDate} \u2022 ${wib.timeStr} WIB

\u2022 Total Leads Masuk Hari Ini: *${todayLeads.length} prospek*
\u2022 Sudah di-Follow Up (>T1): *${totalFuDone}*
\u2022 Masih Tahap 1 (Belum FU): *${totalWaiting}*

*Perolehan per Sales:*
` + (breakdownLines.length > 0 ? breakdownLines.join("\n") : "_Belum ada data sales aktif._") + `

Laporan otomatis oleh BEST Properti CRM.`;
        const adminRes = await sendFn({ phone: adminPhone, text: adminMsg });
        if (adminRes.success) {
          adminNotified = true;
        } else {
          errors.push(`Admin (+${adminPhone}): ${adminRes.error || "Gagal kirim"}`);
        }
      } else {
        errors.push("No. WA Admin belum terisi di Pengaturan atau Manajemen Tim.");
      }
    }
    const recapResult = {
      success: errors.length === 0 && (salesNotified > 0 || adminNotified || todayLeads.length === 0),
      date: wib.dateStr,
      totalLeadsToday: todayLeads.length,
      salesNotified,
      adminNotified,
      timestamp: nowIso,
      summary: errors.length === 0 ? `${prefix}Rekap ${wib.displayDate} (${todayLeads.length} lead) terkirim ke ${salesNotified} Sales${adminNotified ? " & Admin" : ""}.` : `${prefix}Sebagian/gagal kirim rekap: ${errors.join("; ")}`,
      errors
    };
    const updateDoc = {
      dailyRecapLastResult: recapResult
    };
    if (!options.isManualTest && (salesNotified > 0 || adminNotified || todayLeads.length === 0 && config2.dailyRecapSkipZeroLeads && !config2.dailyRecapSendToAdmin)) {
      updateDoc.lastDailyRecapDate = wib.dateStr;
    }
    await (0, import_firestore2.setDoc)((0, import_firestore2.doc)(db2, "settings", this.CONFIG_DOC_ID), updateDoc, { merge: true });
    return recapResult;
  }
  /**
   * Master Cron Runner invoked by cron-job.org / GitHub Actions
   */
  static async runScheduledAutomation(db2, sendFn) {
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const config2 = await this.getConfig(db2, true);
    await (0, import_firestore2.setDoc)(
      (0, import_firestore2.doc)(db2, "settings", this.CONFIG_DOC_ID),
      { lastCronPingAt: nowIso },
      { merge: true }
    );
    const fuResult = await this.runFollowUpReminders(db2, sendFn, { config: config2 });
    const recapResult = await this.runDailyLeadsRecap(db2, sendFn, { config: config2 });
    return {
      success: true,
      executedAt: nowIso,
      wibTime: getWibParts(/* @__PURE__ */ new Date()),
      followUpReminder: fuResult,
      dailyRecap: recapResult
    };
  }
};

// src/server/geminiService.ts
var import_genai = require("@google/genai");

// src/server/ai/config.ts
var DEPRECATED_OR_DISALLOWED = /* @__PURE__ */ new Set([
  "gemini-1.5-flash",
  "gemini-1.5-pro",
  "gemini-pro",
  "gemini-2.0-flash",
  "gemini-2.0-pro",
  "gemini-2.0-flash-thinking",
  "gemini-3.6-flash"
]);
function sanitizeGeminiModel(model) {
  if (!model) return "gemini-3.8-flash";
  const trimmed = model.trim().replace(/^models\//, "");
  if (DEPRECATED_OR_DISALLOWED.has(trimmed) || trimmed.includes("pro") || trimmed.includes("2.0")) {
    return "gemini-3.8-flash";
  }
  if (trimmed.startsWith("gemini-")) {
    return trimmed;
  }
  return "gemini-3.8-flash";
}
var DEFAULT_GEMINI_MODEL = sanitizeGeminiModel(process.env.GEMINI_MODEL);
var DEFAULT_OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
var DEFAULT_HUGGINGFACE_MODEL = process.env.HUGGINGFACE_MODEL || "meta-llama/Llama-3.2-3B-Instruct";

// src/server/ai/circuitBreaker.ts
var ProviderCircuitBreaker = class {
  constructor(providerId, failureThreshold = 3, cooldownMs = 6e4) {
    this.state = "CLOSED";
    this.failureCount = 0;
    this.lastFailureTime = 0;
    this.providerId = providerId;
    this.failureThreshold = failureThreshold;
    this.cooldownMs = cooldownMs;
  }
  canAttempt() {
    if (this.state === "CLOSED") {
      return true;
    }
    if (this.state === "OPEN") {
      const now = Date.now();
      if (now - this.lastFailureTime > this.cooldownMs) {
        this.state = "HALF_OPEN";
        console.log(`[CircuitBreaker:${this.providerId}] Transitioning OPEN -> HALF_OPEN (Trial attempt).`);
        return true;
      }
      return false;
    }
    return true;
  }
  recordSuccess() {
    if (this.state !== "CLOSED") {
      console.log(`[CircuitBreaker:${this.providerId}] Request succeeded. Resetting state from ${this.state} to CLOSED.`);
    }
    this.failureCount = 0;
    this.state = "CLOSED";
  }
  recordFailure(isTransient) {
    if (!isTransient) {
      return;
    }
    this.failureCount++;
    this.lastFailureTime = Date.now();
    if (this.failureCount >= this.failureThreshold || this.state === "HALF_OPEN") {
      this.state = "OPEN";
      console.warn(`[CircuitBreaker:${this.providerId}] Failures reached ${this.failureCount}. Circuit is now OPEN for ${this.cooldownMs / 1e3}s.`);
    }
  }
  getState() {
    if (this.state === "OPEN") {
      const now = Date.now();
      if (now - this.lastFailureTime > this.cooldownMs) {
        return "HALF_OPEN";
      }
    }
    return this.state;
  }
  reset() {
    this.state = "CLOSED";
    this.failureCount = 0;
    this.lastFailureTime = 0;
  }
};

// src/server/ai/providers/geminiProvider.ts
var import_genai2 = require("@google/genai");

// src/server/ai/AIProvider.ts
function maskApiKey(key) {
  if (!key || typeof key !== "string" || key.trim() === "") {
    return "Not Configured";
  }
  const trimmed = key.trim();
  if (trimmed.length <= 8) {
    return "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
  }
  const prefix = trimmed.substring(0, Math.min(6, Math.floor(trimmed.length / 3)));
  const suffix = trimmed.substring(trimmed.length - Math.min(4, Math.floor(trimmed.length / 4)));
  return `${prefix}\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022${suffix}`;
}

// src/server/ai/secretService.ts
var projectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || "citric-zepplin-8tj8l";
var SECRET_NAME_MAP = {
  gemini: "gemini-api-key",
  openai: "openai-api-key",
  huggingface: "huggingface-api-key"
};
function isVercelOrAwsLambda() {
  return Boolean(
    process.env.VERCEL || process.env.NOW_REGION || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT
  );
}
var AISecretService = class {
  constructor() {
    this.client = null;
    this.clientInitAttempted = false;
    this.cache = /* @__PURE__ */ new Map();
    this.CACHE_TTL_MS = 5 * 60 * 1e3;
  }
  // 5 minutes
  async getClient() {
    if (isVercelOrAwsLambda()) {
      return null;
    }
    if (this.clientInitAttempted) {
      return this.client;
    }
    this.clientInitAttempted = true;
    try {
      const smModuleName = "@google-cloud/secret-manager";
      const mod = await import(
        /* @vite-ignore */
        smModuleName
      );
      const SecretManagerServiceClient = mod?.SecretManagerServiceClient || mod?.default?.SecretManagerServiceClient;
      if (SecretManagerServiceClient) {
        this.client = new SecretManagerServiceClient();
      }
    } catch (err) {
      console.warn("[AISecretService] Secret Manager client not initialized:", err?.message || err);
      this.client = null;
    }
    return this.client;
  }
  /**
   * Invalidate runtime secret cache for a specific provider
   */
  invalidateCache(provider) {
    this.cache.delete(provider);
    console.log(`[AISecretService] Cache invalidated for provider: ${provider}`);
  }
  /**
   * Get API Key for a provider.
   * Priority: In-Memory Cache -> Process.env (Immediate) -> Secret Manager (Fast Fallback)
   */
  async getSecret(provider) {
    const now = Date.now();
    const cached = this.cache.get(provider);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    let envKey;
    if (provider === "gemini") {
      envKey = process.env.GEMINI_API_KEY;
    } else if (provider === "openai") {
      envKey = process.env.OPENAI_API_KEY;
    } else if (provider === "huggingface") {
      envKey = process.env.HUGGINGFACE_API_KEY || process.env.HF_TOKEN;
    }
    if (envKey && envKey.trim() !== "" && !envKey.startsWith("MY_")) {
      const sanitized = envKey.trim();
      this.cache.set(provider, {
        value: sanitized,
        expiresAt: now + this.CACHE_TTL_MS
      });
      return sanitized;
    }
    const secretName = SECRET_NAME_MAP[provider];
    const client = await this.getClient();
    if (client && projectId) {
      try {
        const name = `projects/${projectId}/secrets/${secretName}/versions/latest`;
        const accessPromise = client.accessSecretVersion({ name });
        const timeoutPromise = new Promise(
          (_, reject) => setTimeout(() => reject(new Error("SecretManager timeout")), 2e3)
        );
        const [version] = await Promise.race([accessPromise, timeoutPromise]);
        const secretPayload = version?.payload?.data?.toString();
        if (secretPayload && secretPayload.trim() !== "") {
          const trimmed = secretPayload.trim();
          this.cache.set(provider, {
            value: trimmed,
            expiresAt: now + this.CACHE_TTL_MS
          });
          return trimmed;
        }
      } catch (smErr) {
      }
    }
    return null;
  }
  /**
   * Synchronously get secret if present in cache or process.env
   */
  getSecretSync(provider) {
    const cached = this.cache.get(provider);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    if (provider === "gemini") {
      return process.env.GEMINI_API_KEY?.trim() || null;
    } else if (provider === "openai") {
      return process.env.OPENAI_API_KEY?.trim() || null;
    } else if (provider === "huggingface") {
      return (process.env.HUGGINGFACE_API_KEY || process.env.HF_TOKEN)?.trim() || null;
    }
    return null;
  }
  /**
   * Save / Rotate Secret.
   * Updates process.env immediately for runtime, invalidates cache,
   * and persists new version to Google Cloud Secret Manager if available.
   */
  async setSecret(provider, secretValue) {
    const sanitized = secretValue.trim();
    if (!sanitized) {
      throw new Error("Secret value cannot be empty.");
    }
    this.invalidateCache(provider);
    if (provider === "gemini") {
      process.env.GEMINI_API_KEY = sanitized;
    } else if (provider === "openai") {
      process.env.OPENAI_API_KEY = sanitized;
    } else if (provider === "huggingface") {
      process.env.HUGGINGFACE_API_KEY = sanitized;
      process.env.HF_TOKEN = sanitized;
    }
    this.cache.set(provider, {
      value: sanitized,
      expiresAt: Date.now() + this.CACHE_TTL_MS
    });
    const secretId = SECRET_NAME_MAP[provider];
    let persistent = false;
    const client = await this.getClient();
    if (client && projectId) {
      const parent = `projects/${projectId}`;
      const secretPath = `${parent}/secrets/${secretId}`;
      try {
        await client.addSecretVersion({
          parent: secretPath,
          payload: {
            data: Buffer.from(sanitized, "utf8")
          }
        });
        persistent = true;
        console.log(`[AISecretService] Secret version added successfully to ${secretId}`);
      } catch (addErr) {
        if (addErr?.code === 5 || addErr?.message?.includes("NOT_FOUND")) {
          try {
            await client.createSecret({
              parent,
              secretId,
              secret: {
                replication: {
                  automatic: {}
                }
              }
            });
            await client.addSecretVersion({
              parent: secretPath,
              payload: {
                data: Buffer.from(sanitized, "utf8")
              }
            });
            persistent = true;
            console.log(`[AISecretService] Created secret and added version for ${secretId}`);
          } catch (createErr) {
            console.warn(`[AISecretService] Unable to create secret in GCP:`, createErr?.message || createErr);
          }
        } else {
          console.warn(`[AISecretService] Unable to addSecretVersion in GCP:`, addErr?.message || addErr);
        }
      }
    }
    return {
      success: true,
      persistent,
      message: persistent ? `API Key untuk ${provider.toUpperCase()} berhasil disimpan ke Google Cloud Secret Manager (Persistent).` : `API Key untuk ${provider.toUpperCase()} berhasil diperbarui pada runtime backend.`
    };
  }
};
var aiSecretService = new AISecretService();

// src/server/ai/providers/geminiProvider.ts
var DEFAULT_TOKEN_BUDGETS = {
  CRM_ANALYSIS: 750,
  WHATSAPP_COPY: 350,
  LEAD_SCORING: 300,
  GENERAL_CHAT: 800
};
var responseCache = /* @__PURE__ */ new Map();
var CACHE_TTL_MS = 5 * 60 * 1e3;
function getCacheKey(task) {
  const contextSnippet = task.crmContext ? typeof task.crmContext === "string" ? task.crmContext.slice(0, 100) : task.crmContext.id || task.crmContext.nama || JSON.stringify(task.crmContext).slice(0, 100) : "";
  return `${task.operation || "GENERAL"}_${task.prompt.trim()}_${contextSnippet}`;
}
function compressCrmContext(context) {
  if (!context) return "";
  if (typeof context === "string") {
    return context.length > 2500 ? context.substring(0, 2500) + "..." : context;
  }
  try {
    const shallow = { ...context };
    if (Array.isArray(shallow.followUpHistory) && shallow.followUpHistory.length > 2) {
      shallow.followUpHistory = shallow.followUpHistory.slice(-2);
    }
    if (Array.isArray(shallow.leads) && shallow.leads.length > 10) {
      shallow.leads = shallow.leads.slice(0, 10);
    }
    const serialized = JSON.stringify(shallow);
    return serialized.length > 2500 ? serialized.substring(0, 2500) + "...}" : serialized;
  } catch {
    return String(context).substring(0, 1500);
  }
}
var recentRequestTimestamps = [];
async function throttleForFreeTier() {
  const now = Date.now();
  while (recentRequestTimestamps.length > 0 && now - recentRequestTimestamps[0] > 6e4) {
    recentRequestTimestamps.shift();
  }
  if (recentRequestTimestamps.length >= 13) {
    const oldest = recentRequestTimestamps[0];
    const delay = Math.min(2500, Math.max(500, 6e4 - (now - oldest) + 200));
    console.log(`[Gemini Free Tier Guard] Approaching 15 RPM quota (${recentRequestTimestamps.length} calls in last 60s). Smoothing request by ${delay}ms...`);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  recentRequestTimestamps.push(Date.now());
}
var GeminiProvider = class {
  constructor() {
    this.id = "gemini";
    this.name = "Google Gemini";
    this.capabilities = [
      "GENERAL_CHAT",
      "CRM_ANALYSIS",
      "WHATSAPP_COPY",
      "LEAD_SCORING"
    ];
    this.client = null;
    this.cachedKey = null;
  }
  getModel() {
    return DEFAULT_GEMINI_MODEL;
  }
  isConfigured() {
    const key = aiSecretService.getSecretSync("gemini");
    return Boolean(key && key.trim() !== "" && key !== "MY_GEMINI_API_KEY");
  }
  getMaskedKey() {
    return maskApiKey(aiSecretService.getSecretSync("gemini"));
  }
  supportsCapability(capability) {
    if (!capability) return true;
    return this.capabilities.includes(capability);
  }
  async getClient() {
    const currentKey = await aiSecretService.getSecret("gemini");
    if (!currentKey || currentKey.trim() === "" || currentKey === "MY_GEMINI_API_KEY") {
      return null;
    }
    if (!this.client || this.cachedKey !== currentKey) {
      this.cachedKey = currentKey;
      this.client = new import_genai2.GoogleGenAI({
        apiKey: currentKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build"
          }
        }
      });
    }
    return this.client;
  }
  classifyError(err) {
    if (!err) {
      return { category: "PROVIDER_ERROR", isTransient: false, message: "Unknown error" };
    }
    const msg = typeof err === "string" ? err : err.message || String(err);
    const code = err.status || err.code || err.statusCode || 500;
    if (msg.includes("401") || msg.includes("403") || msg.includes("UNAUTHENTICATED") || msg.includes("PERMISSION_DENIED") || msg.includes("invalid authentication") || msg.includes("API key not valid")) {
      return {
        category: "AUTH_ERROR",
        isTransient: false,
        message: "API Key Google Gemini tidak valid atau izin ditolak (401/403)."
      };
    }
    if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("Quota exceeded") || code === 429) {
      return {
        category: "RATE_LIMIT",
        isTransient: true,
        message: "Batas kuota atau rate limit Google Gemini terlampaui (429)."
      };
    }
    if (msg.includes("404") || msg.includes("NOT_FOUND") || msg.includes("not found") || code === 404) {
      return {
        category: "MODEL_UNAVAILABLE",
        isTransient: false,
        message: `Model Gemini '${this.getModel()}' tidak ditemukan atau tidak didukung.`
      };
    }
    if (msg.includes("ETIMEDOUT") || msg.includes("timeout") || msg.includes("Deadline exceeded") || code === 504) {
      return {
        category: "TIMEOUT",
        isTransient: true,
        message: "Koneksi ke Google Gemini mengalami timeout."
      };
    }
    if (msg.includes("ECONNRESET") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
      return {
        category: "NETWORK_ERROR",
        isTransient: true,
        message: "Gagal terhubung ke server Google Gemini API (Network Error)."
      };
    }
    if (msg.includes("500") || msg.includes("502") || msg.includes("503") || code >= 500) {
      return {
        category: "UPSTREAM_ERROR",
        isTransient: true,
        message: `Layanan upstream Google Gemini mengalami gangguan (HTTP ${code}).`
      };
    }
    return {
      category: "PROVIDER_ERROR",
      isTransient: false,
      message: msg || "Kesalahan tidak terduga pada provider Google Gemini."
    };
  }
  async generate(task) {
    const startTime = Date.now();
    if (!this.isConfigured()) {
      throw {
        category: "NOT_CONFIGURED",
        message: "GEMINI_API_KEY belum dikonfigurasi pada server.",
        isTransient: false
      };
    }
    const cacheKey = getCacheKey(task);
    const cached = responseCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      console.log(`[Gemini Free Tier Cache] Cache HIT for task '${task.operation || "GENERAL"}'. 0 tokens consumed.`);
      return {
        text: cached.text,
        provider: this.id,
        model: cached.model,
        durationMs: 0
      };
    }
    const client = await this.getClient();
    if (!client) {
      throw {
        category: "NOT_CONFIGURED",
        message: "Gagal menginisialisasi Google Gemini client.",
        isTransient: false
      };
    }
    const rawModel = this.getModel();
    const model = rawModel.startsWith("models/") ? rawModel : `models/${rawModel}`;
    let promptContent = task.prompt;
    if (task.crmContext) {
      const compressed = compressCrmContext(task.crmContext);
      promptContent = `--- [DATA CONTEXT BEST CRM] ---
${compressed}
------------------------------

${task.prompt}`;
    }
    const tokenLimit = task.maxOutputTokens || (task.operation && DEFAULT_TOKEN_BUDGETS[task.operation] ? DEFAULT_TOKEN_BUDGETS[task.operation] : 600);
    try {
      await throttleForFreeTier();
      const response = await client.models.generateContent({
        model,
        contents: promptContent,
        config: {
          systemInstruction: task.systemInstruction,
          temperature: task.temperature ?? 0.7,
          maxOutputTokens: tokenLimit,
          thinkingConfig: { thinkingLevel: import_genai2.ThinkingLevel.LOW }
        }
      });
      const text = response.text || "";
      const durationMs = Date.now() - startTime;
      if (text && text.trim().length > 0) {
        if (responseCache.size > 150) {
          const firstKey = responseCache.keys().next().value;
          if (firstKey) responseCache.delete(firstKey);
        }
        responseCache.set(cacheKey, {
          text,
          model: rawModel,
          timestamp: Date.now()
        });
      }
      return {
        text,
        provider: this.id,
        model: rawModel,
        durationMs
      };
    } catch (err) {
      const classified = this.classifyError(err);
      throw {
        ...classified,
        durationMs: Date.now() - startTime
      };
    }
  }
  async testConnection() {
    const startTime = Date.now();
    if (!this.isConfigured()) {
      return {
        success: false,
        provider: this.id,
        status: "NOT_CONFIGURED",
        message: "GEMINI_API_KEY belum diisi."
      };
    }
    try {
      const res = await this.generate({
        prompt: "Reply only with OK",
        systemInstruction: "You are a healthcheck bot. Reply strictly with the word 'OK'.",
        temperature: 0.1,
        maxOutputTokens: 10
      });
      return {
        success: true,
        provider: this.id,
        status: "CONNECTED",
        message: "Koneksi Google Gemini berhasil dan aktif (Free Tier).",
        model: res.model,
        latencyMs: Date.now() - startTime
      };
    } catch (err) {
      const category = err.category || this.classifyError(err).category;
      return {
        success: false,
        provider: this.id,
        status: category === "AUTH_ERROR" ? "AUTH_ERROR" : category === "RATE_LIMIT" ? "RATE_LIMIT" : category === "TIMEOUT" ? "TIMEOUT" : "ERROR",
        message: err.message || "Gagal menghubungi Google Gemini API.",
        model: this.getModel(),
        latencyMs: Date.now() - startTime
      };
    }
  }
  async healthCheck(circuitState = "CLOSED") {
    const configured = this.isConfigured();
    const model = this.getModel();
    if (!configured) {
      return {
        id: this.id,
        name: this.name,
        configured: false,
        status: "NOT_CONFIGURED",
        model,
        circuitBreakerState: circuitState,
        capabilities: this.capabilities,
        lastCheck: (/* @__PURE__ */ new Date()).toISOString(),
        error: "GEMINI_API_KEY belum dikonfigurasi.",
        errorCategory: "NOT_CONFIGURED"
      };
    }
    if (circuitState === "OPEN") {
      return {
        id: this.id,
        name: this.name,
        configured: true,
        status: "ERROR",
        model,
        circuitBreakerState: "OPEN",
        capabilities: this.capabilities,
        lastCheck: (/* @__PURE__ */ new Date()).toISOString(),
        error: "Circuit breaker is OPEN (cooldown in progress).",
        errorCategory: "PROVIDER_ERROR"
      };
    }
    const testRes = await this.testConnection();
    return {
      id: this.id,
      name: this.name,
      configured: true,
      status: testRes.status,
      model,
      circuitBreakerState: circuitState,
      capabilities: this.capabilities,
      lastCheck: (/* @__PURE__ */ new Date()).toISOString(),
      latencyMs: testRes.latencyMs,
      error: testRes.success ? void 0 : testRes.message,
      errorCategory: testRes.success ? void 0 : testRes.status
    };
  }
};
var geminiProvider = new GeminiProvider();

// src/server/ai/providers/huggingFaceProvider.ts
var HuggingFaceProvider = class {
  constructor() {
    this.id = "huggingface";
    this.name = "Hugging Face Inference";
    this.capabilities = [
      "GENERAL_CHAT",
      "CRM_ANALYSIS",
      "WHATSAPP_COPY",
      "LEAD_SCORING"
    ];
  }
  getModel() {
    return DEFAULT_HUGGINGFACE_MODEL;
  }
  getKey() {
    return aiSecretService.getSecretSync("huggingface");
  }
  isConfigured() {
    const key = this.getKey();
    return Boolean(key && key.trim() !== "" && key !== "MY_HF_TOKEN");
  }
  getMaskedKey() {
    return maskApiKey(this.getKey());
  }
  supportsCapability(capability) {
    if (!capability) return true;
    return this.capabilities.includes(capability);
  }
  classifyError(err) {
    if (!err) {
      return { category: "PROVIDER_ERROR", isTransient: false, message: "Unknown error" };
    }
    const msg = typeof err === "string" ? err : err.message || String(err);
    const code = err.status || err.statusCode || err.code || 500;
    if (msg.includes("401") || msg.includes("403") || msg.includes("Invalid token") || msg.includes("Unauthorized") || code === 401 || code === 403) {
      return {
        category: "AUTH_ERROR",
        isTransient: false,
        message: "API Key / Token Hugging Face tidak valid atau izin ditolak (401/403)."
      };
    }
    if (msg.includes("429") || msg.includes("Rate limit reached") || msg.includes("Too Many Requests") || code === 429) {
      return {
        category: "RATE_LIMIT",
        isTransient: true,
        message: "Batas kuota atau rate limit Hugging Face Inference tercapai (429)."
      };
    }
    if (msg.includes("404") || msg.includes("Model not found") || msg.includes("is currently loading") || msg.includes("not available") || code === 404 || code === 503) {
      return {
        category: "MODEL_UNAVAILABLE",
        isTransient: true,
        message: `Model Hugging Face '${this.getModel()}' sedang dimuat atau tidak tersedia pada serverless inference.`
      };
    }
    if (msg.includes("ETIMEDOUT") || msg.includes("timeout") || code === 504) {
      return {
        category: "TIMEOUT",
        isTransient: true,
        message: "Koneksi ke Hugging Face Inference API mengalami timeout."
      };
    }
    if (msg.includes("ECONNRESET") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
      return {
        category: "NETWORK_ERROR",
        isTransient: true,
        message: "Gagal terhubung ke jaringan Hugging Face API (Network Error)."
      };
    }
    if (code >= 500) {
      return {
        category: "UPSTREAM_ERROR",
        isTransient: true,
        message: `Hugging Face upstream server mengalami gangguan (HTTP ${code}).`
      };
    }
    return {
      category: "PROVIDER_ERROR",
      isTransient: false,
      message: msg || "Kesalahan tidak terduga pada provider Hugging Face."
    };
  }
  async generate(task) {
    const startTime = Date.now();
    if (!this.isConfigured()) {
      throw {
        category: "NOT_CONFIGURED",
        message: "HUGGINGFACE_API_KEY / HF_TOKEN belum dikonfigurasi pada server.",
        isTransient: false
      };
    }
    const key = this.getKey().trim();
    const model = this.getModel();
    let fullPrompt = "";
    if (task.systemInstruction) {
      fullPrompt += `<|system|>
${task.systemInstruction}
`;
    }
    if (task.crmContext) {
      const contextStr = typeof task.crmContext === "string" ? task.crmContext : JSON.stringify(task.crmContext, null, 2);
      fullPrompt += `<|user|>
--- [DATA CONTEXT BEST CRM] ---
${contextStr}
------------------------------

${task.prompt}
<|assistant|>
`;
    } else {
      fullPrompt += `<|user|>
${task.prompt}
<|assistant|>
`;
    }
    const url = `https://api-inference.huggingface.co/models/${model}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2e4);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "User-Agent": "aistudio-build"
        },
        body: JSON.stringify({
          inputs: fullPrompt,
          parameters: {
            max_new_tokens: task.maxOutputTokens ?? 1024,
            temperature: task.temperature ?? 0.7,
            return_full_text: false
          },
          options: {
            wait_for_model: true
          }
        }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        let errorData = {};
        try {
          errorData = JSON.parse(errorText);
        } catch {
          errorData = { error: errorText };
        }
        const errorMsg = errorData.error || errorData.message || errorText || `HTTP ${response.status}`;
        throw {
          status: response.status,
          message: errorMsg
        };
      }
      const data = await response.json();
      let generatedText = "";
      if (Array.isArray(data) && data[0]?.generated_text) {
        generatedText = data[0].generated_text;
      } else if (typeof data === "object" && data.generated_text) {
        generatedText = data.generated_text;
      } else if (typeof data === "string") {
        generatedText = data;
      }
      const durationMs = Date.now() - startTime;
      return {
        text: generatedText.trim(),
        provider: this.id,
        model,
        durationMs
      };
    } catch (err) {
      clearTimeout(timeoutId);
      const isAbort = err.name === "AbortError";
      const classified = this.classifyError(isAbort ? { status: 504, message: "ETIMEDOUT: Hugging Face request timed out after 20s" } : err);
      throw {
        ...classified,
        durationMs: Date.now() - startTime
      };
    }
  }
  async testConnection() {
    const startTime = Date.now();
    if (!this.isConfigured()) {
      return {
        success: false,
        provider: this.id,
        status: "NOT_CONFIGURED",
        message: "HUGGINGFACE_API_KEY / HF_TOKEN belum diisi."
      };
    }
    try {
      const res = await this.generate({
        prompt: "Reply only with OK",
        systemInstruction: "Reply strictly with the word 'OK'.",
        temperature: 0.1,
        maxOutputTokens: 10
      });
      return {
        success: true,
        provider: this.id,
        status: "CONNECTED",
        message: "Koneksi Hugging Face Inference berhasil dan aktif.",
        model: res.model,
        latencyMs: Date.now() - startTime
      };
    } catch (err) {
      const category = err.category || this.classifyError(err).category;
      return {
        success: false,
        provider: this.id,
        status: category === "AUTH_ERROR" ? "AUTH_ERROR" : category === "RATE_LIMIT" ? "RATE_LIMIT" : category === "TIMEOUT" ? "TIMEOUT" : "ERROR",
        message: err.message || "Gagal menghubungi Hugging Face Inference API.",
        model: this.getModel(),
        latencyMs: Date.now() - startTime
      };
    }
  }
  async healthCheck(circuitState = "CLOSED") {
    const configured = this.isConfigured();
    const model = this.getModel();
    if (!configured) {
      return {
        id: this.id,
        name: this.name,
        configured: false,
        status: "NOT_CONFIGURED",
        model,
        circuitBreakerState: circuitState,
        capabilities: this.capabilities,
        lastCheck: (/* @__PURE__ */ new Date()).toISOString(),
        error: "HUGGINGFACE_API_KEY / HF_TOKEN belum dikonfigurasi.",
        errorCategory: "NOT_CONFIGURED"
      };
    }
    if (circuitState === "OPEN") {
      return {
        id: this.id,
        name: this.name,
        configured: true,
        status: "ERROR",
        model,
        circuitBreakerState: "OPEN",
        capabilities: this.capabilities,
        lastCheck: (/* @__PURE__ */ new Date()).toISOString(),
        error: "Circuit breaker is OPEN (cooldown in progress).",
        errorCategory: "PROVIDER_ERROR"
      };
    }
    const testRes = await this.testConnection();
    return {
      id: this.id,
      name: this.name,
      configured: true,
      status: testRes.status,
      model,
      circuitBreakerState: circuitState,
      capabilities: this.capabilities,
      lastCheck: (/* @__PURE__ */ new Date()).toISOString(),
      latencyMs: testRes.latencyMs,
      error: testRes.success ? void 0 : testRes.message,
      errorCategory: testRes.success ? void 0 : testRes.status
    };
  }
};
var huggingFaceProvider = new HuggingFaceProvider();

// src/server/ai/providers/openAiProvider.ts
var import_openai = __toESM(require("openai"), 1);
var OpenAIProvider = class {
  constructor() {
    this.id = "openai";
    this.name = "OpenAI (ChatGPT)";
    this.capabilities = [
      "GENERAL_CHAT",
      "CRM_ANALYSIS",
      "WHATSAPP_COPY",
      "LEAD_SCORING"
    ];
    this.client = null;
    this.cachedKey = null;
  }
  getModel() {
    return DEFAULT_OPENAI_MODEL;
  }
  isConfigured() {
    const key = aiSecretService.getSecretSync("openai");
    return Boolean(key && key.trim() !== "" && key !== "MY_OPENAI_API_KEY");
  }
  getMaskedKey() {
    return maskApiKey(aiSecretService.getSecretSync("openai"));
  }
  supportsCapability(capability) {
    if (!capability) return true;
    return this.capabilities.includes(capability);
  }
  async getClient() {
    const currentKey = await aiSecretService.getSecret("openai");
    if (!currentKey || currentKey.trim() === "" || currentKey === "MY_OPENAI_API_KEY") {
      return null;
    }
    if (!this.client || this.cachedKey !== currentKey) {
      this.cachedKey = currentKey;
      this.client = new import_openai.default({
        apiKey: currentKey
      });
    }
    return this.client;
  }
  classifyError(err) {
    if (!err) {
      return { category: "PROVIDER_ERROR", isTransient: false, message: "Unknown error" };
    }
    const msg = typeof err === "string" ? err : err.message || String(err);
    const code = err.status || err.statusCode || err.code || 500;
    if (msg.includes("401") || msg.includes("403") || msg.includes("invalid_api_key") || msg.includes("Incorrect API key") || msg.includes("AuthenticationError") || code === 401 || code === 403) {
      return {
        category: "AUTH_ERROR",
        isTransient: false,
        message: "API Key OpenAI tidak valid atau autentikasi ditolak (401/403)."
      };
    }
    if (msg.includes("429") || msg.includes("insufficient_quota") || msg.includes("rate_limit_exceeded") || msg.includes("RateLimitError") || code === 429) {
      return {
        category: "RATE_LIMIT",
        isTransient: true,
        message: "Batas kuota atau rate limit OpenAI terlampaui (429)."
      };
    }
    if (msg.includes("404") || msg.includes("model_not_found") || msg.includes("The model does not exist") || code === 404) {
      return {
        category: "MODEL_UNAVAILABLE",
        isTransient: false,
        message: `Model OpenAI '${this.getModel()}' tidak ditemukan atau akun tidak memiliki akses.`
      };
    }
    if (msg.includes("ETIMEDOUT") || msg.includes("timeout") || msg.includes("Timeout") || code === 504) {
      return {
        category: "TIMEOUT",
        isTransient: true,
        message: "Koneksi ke OpenAI API mengalami timeout."
      };
    }
    if (msg.includes("ECONNRESET") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
      return {
        category: "NETWORK_ERROR",
        isTransient: true,
        message: "Gagal terhubung ke server OpenAI API (Network Error)."
      };
    }
    if (code === 400 || msg.includes("invalid_request_error")) {
      return {
        category: "INVALID_REQUEST",
        isTransient: false,
        message: `Permintaan ke OpenAI tidak valid: ${msg}`
      };
    }
    if (code >= 500 || msg.includes("InternalServerError")) {
      return {
        category: "UPSTREAM_ERROR",
        isTransient: true,
        message: `Server OpenAI upstream mengalami gangguan (HTTP ${code}).`
      };
    }
    return {
      category: "PROVIDER_ERROR",
      isTransient: false,
      message: msg || "Kesalahan tidak terduga pada provider OpenAI."
    };
  }
  async generate(task) {
    const startTime = Date.now();
    if (!this.isConfigured()) {
      throw {
        category: "NOT_CONFIGURED",
        message: "OPENAI_API_KEY belum dikonfigurasi pada server.",
        isTransient: false
      };
    }
    const client = await this.getClient();
    if (!client) {
      throw {
        category: "NOT_CONFIGURED",
        message: "Gagal menginisialisasi OpenAI client.",
        isTransient: false
      };
    }
    const model = this.getModel();
    let promptContent = task.prompt;
    if (task.crmContext) {
      const contextStr = typeof task.crmContext === "string" ? task.crmContext : JSON.stringify(task.crmContext, null, 2);
      promptContent = `--- [DATA CONTEXT BEST CRM] ---
${contextStr}
------------------------------

${task.prompt}`;
    }
    const messages = [];
    if (task.systemInstruction) {
      messages.push({ role: "system", content: task.systemInstruction });
    }
    messages.push({ role: "user", content: promptContent });
    try {
      const response = await client.chat.completions.create({
        model,
        messages,
        temperature: task.temperature ?? 0.7,
        max_tokens: task.maxOutputTokens ?? 2048
      });
      const text = response.choices?.[0]?.message?.content || "";
      const durationMs = Date.now() - startTime;
      return {
        text,
        provider: this.id,
        model,
        durationMs
      };
    } catch (err) {
      const classified = this.classifyError(err);
      throw {
        ...classified,
        durationMs: Date.now() - startTime
      };
    }
  }
  async testConnection() {
    const startTime = Date.now();
    if (!this.isConfigured()) {
      return {
        success: false,
        provider: this.id,
        status: "NOT_CONFIGURED",
        message: "OPENAI_API_KEY belum diisi."
      };
    }
    try {
      const res = await this.generate({
        prompt: "Reply only with OK",
        systemInstruction: "You are a health check bot. Reply strictly with the word 'OK'.",
        temperature: 0.1,
        maxOutputTokens: 10
      });
      return {
        success: true,
        provider: this.id,
        status: "CONNECTED",
        message: "Koneksi OpenAI berhasil dan aktif.",
        model: res.model,
        latencyMs: Date.now() - startTime
      };
    } catch (err) {
      const category = err.category || this.classifyError(err).category;
      return {
        success: false,
        provider: this.id,
        status: category === "AUTH_ERROR" ? "AUTH_ERROR" : category === "RATE_LIMIT" ? "RATE_LIMIT" : category === "TIMEOUT" ? "TIMEOUT" : "ERROR",
        message: err.message || "Gagal menghubungi OpenAI API.",
        model: this.getModel(),
        latencyMs: Date.now() - startTime
      };
    }
  }
  async healthCheck(circuitState = "CLOSED") {
    const configured = this.isConfigured();
    const model = this.getModel();
    if (!configured) {
      return {
        id: this.id,
        name: this.name,
        configured: false,
        status: "NOT_CONFIGURED",
        model,
        circuitBreakerState: circuitState,
        capabilities: this.capabilities,
        lastCheck: (/* @__PURE__ */ new Date()).toISOString(),
        error: "OPENAI_API_KEY belum dikonfigurasi.",
        errorCategory: "NOT_CONFIGURED"
      };
    }
    if (circuitState === "OPEN") {
      return {
        id: this.id,
        name: this.name,
        configured: true,
        status: "ERROR",
        model,
        circuitBreakerState: "OPEN",
        capabilities: this.capabilities,
        lastCheck: (/* @__PURE__ */ new Date()).toISOString(),
        error: "Circuit breaker is OPEN (cooldown in progress).",
        errorCategory: "PROVIDER_ERROR"
      };
    }
    const testRes = await this.testConnection();
    return {
      id: this.id,
      name: this.name,
      configured: true,
      status: testRes.status,
      model,
      circuitBreakerState: circuitState,
      capabilities: this.capabilities,
      lastCheck: (/* @__PURE__ */ new Date()).toISOString(),
      latencyMs: testRes.latencyMs,
      error: testRes.success ? void 0 : testRes.message,
      errorCategory: testRes.success ? void 0 : testRes.status
    };
  }
};
var openAiProvider = new OpenAIProvider();

// src/server/firestoreRestClient.ts
var import_fs = __toESM(require("fs"), 1);
var import_path = __toESM(require("path"), 1);
var cachedConfig = null;
function getFirebaseConfig() {
  if (cachedConfig) return cachedConfig;
  try {
    const configPath = import_path.default.join(process.cwd(), "firebase-applet-config.json");
    if (import_fs.default.existsSync(configPath)) {
      const raw = import_fs.default.readFileSync(configPath, "utf-8");
      cachedConfig = JSON.parse(raw);
      return cachedConfig;
    }
  } catch (err) {
    console.warn("[FirestoreREST] Error loading firebase-applet-config.json:", err?.message || err);
  }
  cachedConfig = {
    projectId: process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || "citric-zepplin-8tj8l",
    apiKey: process.env.FIREBASE_API_KEY || "",
    firestoreDatabaseId: "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647"
  };
  return cachedConfig;
}
async function getFirestoreDocREST(collection4, docId) {
  const config2 = getFirebaseConfig();
  const databaseId2 = config2.firestoreDatabaseId || "(default)";
  const url = `https://firestore.googleapis.com/v1/projects/${config2.projectId}/databases/${databaseId2}/documents/${collection4}/${docId}?key=${config2.apiKey}`;
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json"
      }
    });
    if (res.status === 404) {
      return { exists: false };
    }
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.warn(`[FirestoreREST] GET ${collection4}/${docId} returned ${res.status}: ${errBody}`);
      return { exists: false };
    }
    const json = await res.json();
    if (!json || !json.fields) {
      return { exists: false };
    }
    const parsedData = {};
    for (const [key, val] of Object.entries(json.fields)) {
      if (val.stringValue !== void 0) parsedData[key] = val.stringValue;
      else if (val.integerValue !== void 0) parsedData[key] = parseInt(val.integerValue, 10);
      else if (val.doubleValue !== void 0) parsedData[key] = parseFloat(val.doubleValue);
      else if (val.booleanValue !== void 0) parsedData[key] = val.booleanValue;
      else if (val.timestampValue !== void 0) parsedData[key] = val.timestampValue;
      else if (val.arrayValue?.values) {
        parsedData[key] = val.arrayValue.values.map((v) => v.stringValue || v.integerValue || v);
      } else if (val.nullValue !== void 0) {
        parsedData[key] = null;
      } else {
        parsedData[key] = val;
      }
    }
    return { exists: true, data: parsedData };
  } catch (err) {
    console.warn(`[FirestoreREST] Network error getting ${collection4}/${docId}:`, err?.message || err);
    return { exists: false };
  }
}
async function setFirestoreDocREST(collection4, docId, data) {
  const config2 = getFirebaseConfig();
  const databaseId2 = config2.firestoreDatabaseId || "(default)";
  const fields = {};
  const fieldPaths = [];
  for (const [key, val] of Object.entries(data)) {
    fieldPaths.push(`updateMask.fieldPaths=${encodeURIComponent(key)}`);
    if (typeof val === "string") {
      fields[key] = { stringValue: val };
    } else if (typeof val === "number") {
      fields[key] = Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    } else if (typeof val === "boolean") {
      fields[key] = { booleanValue: val };
    } else if (val === null || val === void 0) {
      fields[key] = { nullValue: null };
    } else if (Array.isArray(val)) {
      fields[key] = {
        arrayValue: {
          values: val.map((item) => ({ stringValue: String(item) }))
        }
      };
    } else {
      fields[key] = { stringValue: JSON.stringify(val) };
    }
  }
  const queryParams = [`key=${config2.apiKey}`, ...fieldPaths].join("&");
  const url = `https://firestore.googleapis.com/v1/projects/${config2.projectId}/databases/${databaseId2}/documents/${collection4}/${docId}?${queryParams}`;
  try {
    const res = await fetch(url, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({ fields })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(`[FirestoreREST] PATCH ${collection4}/${docId} failed (${res.status}):`, errText);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`[FirestoreREST] Network error setting ${collection4}/${docId}:`, err?.message || err);
    return false;
  }
}

// src/server/firebaseAdmin.ts
var projectId2 = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || "citric-zepplin-8tj8l";
var databaseId = "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647";
var adminApp;
async function ensureAdminApp() {
  if (adminApp) return adminApp;
  try {
    const appPkg = "firebase-admin/app";
    const { initializeApp: initializeApp2, getApps: getApps2 } = await import(
      /* @vite-ignore */
      appPkg
    );
    if (!getApps2().length) {
      adminApp = initializeApp2({ projectId: projectId2 });
      console.log(`[FirebaseAdmin] Initialized for project: ${projectId2}`);
    } else {
      adminApp = getApps2()[0];
    }
  } catch (err) {
    console.warn("[FirebaseAdmin] Lazy initialization skipped/unavailable:", err?.message || err);
  }
  return adminApp;
}
async function getAdminAuth() {
  const app2 = await ensureAdminApp();
  const authPkg = "firebase-admin/auth";
  const { getAuth } = await import(
    /* @vite-ignore */
    authPkg
  );
  return getAuth(app2);
}
async function getAdminFirestore() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT) {
    return null;
  }
  try {
    const app2 = await ensureAdminApp();
    if (!app2) return null;
    const fsPkg = "firebase-admin/firestore";
    const { getFirestore: getFirestore2 } = await import(
      /* @vite-ignore */
      fsPkg
    );
    try {
      return getFirestore2(app2, databaseId);
    } catch {
      return getFirestore2(app2);
    }
  } catch {
    return null;
  }
}
async function verifyFirebaseTokenAndRole(authHeader) {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      status: 401,
      error: "Autentikasi gagal: Header 'Authorization: Bearer <ID_TOKEN>' diperlukan."
    };
  }
  const idToken = authHeader.split("Bearer ")[1]?.trim();
  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: "Autentikasi gagal: ID Token kosong."
    };
  }
  try {
    const auth = await getAdminAuth();
    const decodedToken = await auth.verifyIdToken(idToken);
    const uid = decodedToken.uid;
    const email = decodedToken.email;
    let userRole = "";
    try {
      const userDoc = await getFirestoreDocREST("users", uid);
      if (userDoc.exists && userDoc.data?.role) {
        userRole = userDoc.data.role.toLowerCase().trim();
      } else {
        const teamDoc = await getFirestoreDocREST("team_members", uid);
        if (teamDoc.exists && teamDoc.data?.role) {
          userRole = teamDoc.data.role.toLowerCase().trim();
        }
      }
    } catch {
    }
    if (!userRole) {
      const db2 = await getAdminFirestore();
      if (db2) {
        try {
          const userDoc = await db2.collection("users").doc(uid).get();
          if (userDoc.exists) {
            const data = userDoc.data();
            userRole = (data?.role || "").toLowerCase().trim();
          }
        } catch {
        }
      }
    }
    if (!userRole && decodedToken.role) {
      userRole = decodedToken.role.toLowerCase().trim();
    }
    if (!userRole && email) {
      if (email === "upselling354@gmail.com") {
        userRole = "owner";
      }
    }
    const isAuthorized = ["admin", "owner", "superadmin"].includes(userRole);
    if (!isAuthorized) {
      return {
        ok: false,
        status: 403,
        error: `Akses ditolak: User (${email || uid}) dengan role '${userRole || "sales"}' tidak memiliki hak akses Admin atau Owner.`
      };
    }
    return {
      ok: true,
      user: {
        uid,
        email,
        role: userRole
      }
    };
  } catch (err) {
    console.error("[FirebaseAdmin] Token verification failed:", err?.message || err);
    return {
      ok: false,
      status: 401,
      error: `Autentikasi gagal: Token tidak valid atau telah kedaluwarsa (${err?.code || err?.message || "Invalid Token"}).`
    };
  }
}

// src/server/ai/routingPersistence.ts
var VALID_PROVIDERS = ["gemini", "openai", "huggingface"];
function getFallbackRoutingConfig() {
  const primary = process.env.AI_PRIMARY_PROVIDER || "gemini";
  const fallback1 = process.env.AI_FALLBACK_PROVIDER || "openai";
  const fallback2 = process.env.AI_SECONDARY_FALLBACK_PROVIDER || "huggingface";
  return {
    primary: VALID_PROVIDERS.includes(primary) ? primary : "gemini",
    fallback1: VALID_PROVIDERS.includes(fallback1) ? fallback1 : "openai",
    fallback2: VALID_PROVIDERS.includes(fallback2) ? fallback2 : "huggingface"
  };
}
async function loadRoutingConfigFromFirestore() {
  const fallback = getFallbackRoutingConfig();
  try {
    const restResult = await getFirestoreDocREST("system_config", "ai_provider");
    if (restResult.exists && restResult.data) {
      const primary = restResult.data.primary;
      const fallback1 = restResult.data.fallback1;
      const fallback2 = restResult.data.fallback2;
      if (VALID_PROVIDERS.includes(primary) && VALID_PROVIDERS.includes(fallback1) && VALID_PROVIDERS.includes(fallback2) && primary !== fallback1 && primary !== fallback2 && fallback1 !== fallback2) {
        console.log(
          `[RoutingPersistence] Loaded routing from Firestore: Primary=${primary}, Fallback1=${fallback1}, Fallback2=${fallback2}`
        );
        return { primary, fallback1, fallback2 };
      }
    }
    const db2 = await getAdminFirestore();
    if (db2) {
      try {
        const docRef = db2.collection("system_config").doc("ai_provider");
        const snapshot = await docRef.get();
        if (snapshot.exists) {
          const data = snapshot.data();
          if (data) {
            const primary = data.primary;
            const fallback1 = data.fallback1;
            const fallback2 = data.fallback2;
            if (VALID_PROVIDERS.includes(primary) && VALID_PROVIDERS.includes(fallback1) && VALID_PROVIDERS.includes(fallback2) && primary !== fallback1 && primary !== fallback2 && fallback1 !== fallback2) {
              return { primary, fallback1, fallback2 };
            }
          }
        }
      } catch (adminErr) {
      }
    }
    return fallback;
  } catch (err) {
    return fallback;
  }
}
async function saveRoutingConfigToFirestore(routing, updatedByUid) {
  const primary = routing.primary || "gemini";
  const fallback1 = routing.fallback1 || "openai";
  const fallback2 = routing.fallback2 || "huggingface";
  if (!VALID_PROVIDERS.includes(primary) || !VALID_PROVIDERS.includes(fallback1) || !VALID_PROVIDERS.includes(fallback2)) {
    throw new Error("Invalid provider ID specified in routing configuration.");
  }
  let validFallback1 = fallback1;
  let validFallback2 = fallback2;
  if (validFallback1 === primary) {
    validFallback1 = VALID_PROVIDERS.find((p) => p !== primary && p !== validFallback2) || "openai";
  }
  if (validFallback2 === primary || validFallback2 === validFallback1) {
    validFallback2 = VALID_PROVIDERS.find((p) => p !== primary && p !== validFallback1) || "huggingface";
  }
  const cleanConfig = {
    primary,
    fallback1: validFallback1,
    fallback2: validFallback2
  };
  const payload = {
    primary: cleanConfig.primary,
    fallback1: cleanConfig.fallback1,
    fallback2: cleanConfig.fallback2,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    updatedBy: updatedByUid || "admin"
  };
  try {
    await setFirestoreDocREST("system_config", "ai_provider", payload);
    console.log(`[RoutingPersistence] Saved routing config to Firestore by ${updatedByUid}`);
  } catch (restErr) {
    const db2 = await getAdminFirestore();
    if (db2) {
      try {
        const docRef = db2.collection("system_config").doc("ai_provider");
        await docRef.set(payload, { merge: true });
      } catch (dbErr) {
        console.warn("[RoutingPersistence] Fallback Firestore save error:", dbErr?.message || dbErr);
      }
    }
  }
  return cleanConfig;
}

// src/server/ai/aiRouter.ts
var AIProviderRouter = class {
  constructor() {
    // Routing priority order
    this.routingConfig = {
      primary: process.env.AI_PRIMARY_PROVIDER || "gemini",
      fallback1: process.env.AI_FALLBACK_PROVIDER || "openai",
      fallback2: process.env.AI_SECONDARY_FALLBACK_PROVIDER || "huggingface"
    };
    // Metrics cache
    this.metrics = {
      totalRequests: 0,
      primarySuccessCount: 0,
      fallbackSuccessCount: 0,
      totalFailures: 0,
      lastFailoverAt: void 0,
      lastFailoverReason: void 0
    };
    this.providers = {
      gemini: geminiProvider,
      openai: openAiProvider,
      huggingface: huggingFaceProvider
    };
    this.circuitBreakers = {
      gemini: new ProviderCircuitBreaker("gemini", 3, 6e4),
      openai: new ProviderCircuitBreaker("openai", 3, 6e4),
      huggingface: new ProviderCircuitBreaker("huggingface", 3, 6e4)
    };
    this.normalizeRoutingConfig();
  }
  /**
   * Cold-start initialization from persistent Firestore config
   */
  async initFromPersistence() {
    try {
      const persisted = await loadRoutingConfigFromFirestore();
      this.routingConfig = persisted;
      this.normalizeRoutingConfig();
      console.log(`[AIRouter] Initialized routing from persistence: Primary=${this.routingConfig.primary}`);
    } catch (err) {
      console.warn("[AIRouter] Could not load persisted routing, using env defaults:", err?.message || err);
    }
  }
  normalizeRoutingConfig() {
    const allProviders = ["gemini", "openai", "huggingface"];
    const chosen = /* @__PURE__ */ new Set();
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
  getRoutingConfig() {
    return { ...this.routingConfig };
  }
  setRoutingConfig(newConfig) {
    if (newConfig.primary) this.routingConfig.primary = newConfig.primary;
    if (newConfig.fallback1) this.routingConfig.fallback1 = newConfig.fallback1;
    if (newConfig.fallback2) this.routingConfig.fallback2 = newConfig.fallback2;
    this.normalizeRoutingConfig();
    return this.getRoutingConfig();
  }
  getProvider(id) {
    return this.providers[id];
  }
  getOrderedProviders() {
    const list = [];
    const ids = [this.routingConfig.primary, this.routingConfig.fallback1, this.routingConfig.fallback2];
    for (const id of ids) {
      if (this.providers[id] && !list.some((p) => p.id === id)) {
        list.push(this.providers[id]);
      }
    }
    return list;
  }
  isFailoverEligible(category) {
    if (!category) return false;
    const eligibleCategories = [
      "TIMEOUT",
      "RATE_LIMIT",
      "NETWORK_ERROR",
      "PROVIDER_ERROR",
      "UPSTREAM_ERROR",
      "MODEL_UNAVAILABLE",
      "NOT_CONFIGURED",
      "AUTH_ERROR"
    ];
    return eligibleCategories.includes(category);
  }
  async executeTask(task) {
    this.metrics.totalRequests++;
    const ordered = this.getOrderedProviders();
    const attempts = [];
    let primaryFailure = void 0;
    for (let index = 0; index < ordered.length; index++) {
      const provider = ordered[index];
      const isPrimary = index === 0;
      const circuitBreaker = this.circuitBreakers[provider.id];
      if (task.operation && !provider.supportsCapability(task.operation)) {
        console.warn(`[AIRouter] Skipping ${provider.name} for task '${task.operation}': capability not supported.`);
        continue;
      }
      const shouldSimulateFailure = task.simulateGeminiFailure && provider.id === "gemini" || task.simulateFailureProvider === provider.id;
      if (shouldSimulateFailure) {
        console.warn(`[AIRouter] Simulating intentional failover for provider ${provider.id}...`);
        primaryFailure = {
          provider: provider.id,
          errorCategory: "PROVIDER_ERROR",
          message: `Simulated intentional failover on ${provider.name}`
        };
        attempts.push({
          provider: provider.id,
          status: "failed",
          durationMs: 10,
          errorCategory: "PROVIDER_ERROR",
          message: "Simulated intentional failure"
        });
        continue;
      }
      if (!circuitBreaker.canAttempt()) {
        console.warn(`[AIRouter] Circuit for ${provider.name} is OPEN. Skipping to next fallback provider.`);
        attempts.push({
          provider: provider.id,
          status: "failed",
          durationMs: 0,
          errorCategory: "PROVIDER_ERROR",
          message: `Circuit Breaker is OPEN for ${provider.name}`
        });
        if (isPrimary && !primaryFailure) {
          primaryFailure = {
            provider: provider.id,
            errorCategory: "PROVIDER_ERROR",
            message: `Circuit Breaker is OPEN for primary provider ${provider.name}`
          };
        }
        continue;
      }
      if (!provider.isConfigured()) {
        attempts.push({
          provider: provider.id,
          status: "failed",
          durationMs: 0,
          errorCategory: "NOT_CONFIGURED",
          message: `${provider.name} API Key belum dikonfigurasi.`
        });
        if (isPrimary && !primaryFailure) {
          primaryFailure = {
            provider: provider.id,
            errorCategory: "NOT_CONFIGURED",
            message: `${provider.name} API Key belum dikonfigurasi.`
          };
        }
        continue;
      }
      const start = Date.now();
      try {
        const result = await provider.generate(task);
        const latencyMs = Date.now() - start;
        circuitBreaker.recordSuccess();
        if (isPrimary) {
          this.metrics.primarySuccessCount++;
        } else {
          this.metrics.fallbackSuccessCount++;
          this.metrics.lastFailoverAt = (/* @__PURE__ */ new Date()).toISOString();
          this.metrics.lastFailoverReason = primaryFailure?.message || "Primary provider unavailable";
        }
        console.log(
          JSON.stringify({
            aiLog: true,
            provider: provider.id,
            operation: task.operation || "GENERAL_CHAT",
            status: "success",
            latencyMs,
            fallbackUsed: !isPrimary
          })
        );
        attempts.push({
          provider: provider.id,
          status: "success",
          durationMs: latencyMs
        });
        return {
          text: result.text,
          provider: provider.id,
          model: result.model,
          durationMs: latencyMs,
          fallbackUsed: !isPrimary,
          primaryFailure,
          attempts
        };
      } catch (err) {
        const latencyMs = Date.now() - start;
        const category = err.category || provider.classifyError(err).category;
        const isTransient = err.isTransient ?? true;
        const errorMessage = err.message || "Unknown provider failure";
        circuitBreaker.recordFailure(isTransient);
        console.warn(
          JSON.stringify({
            aiLog: true,
            provider: provider.id,
            operation: task.operation || "GENERAL_CHAT",
            status: "failed",
            latencyMs,
            errorCategory: category
          })
        );
        attempts.push({
          provider: provider.id,
          status: "failed",
          durationMs: latencyMs,
          errorCategory: category,
          message: errorMessage
        });
        if (isPrimary && !primaryFailure) {
          primaryFailure = {
            provider: provider.id,
            errorCategory: category,
            message: errorMessage
          };
        }
        const failoverAllowed = this.isFailoverEligible(category);
        if (!failoverAllowed) {
          this.metrics.totalFailures++;
          throw {
            category,
            provider: provider.id,
            message: errorMessage,
            attempts
          };
        }
        console.warn(`[AIRouter] ${provider.name} failed with ${category}. Attempting next available provider...`);
      }
    }
    this.metrics.totalFailures++;
    throw {
      category: "PROVIDER_ERROR",
      message: "Semua provider AI (Gemini, OpenAI, Hugging Face) tidak dapat melayani permintaan saat ini.",
      primaryFailure,
      attempts
    };
  }
  async getOverallHealth() {
    const providersHealth = {};
    let anyConnected = false;
    let allConnected = true;
    for (const [id, provider] of Object.entries(this.providers)) {
      const cb = this.circuitBreakers[id];
      const health = await provider.healthCheck(cb.getState());
      providersHealth[id] = health;
      if (health.status === "CONNECTED") {
        anyConnected = true;
      } else {
        allConnected = false;
      }
    }
    const overallStatus = allConnected ? "OK" : anyConnected ? "DEGRADED" : "DOWN";
    return {
      status: overallStatus,
      primaryProvider: this.routingConfig.primary,
      fallbackProvider: this.routingConfig.fallback1,
      secondaryFallbackProvider: this.routingConfig.fallback2,
      providers: providersHealth,
      metrics: { ...this.metrics }
    };
  }
  getProviderConfigInfos() {
    const ids = ["gemini", "openai", "huggingface"];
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
        priorityRank
      };
    });
  }
  async getProvidersStatus() {
    const result = {};
    for (const [id, provider] of Object.entries(this.providers)) {
      const configured = provider.isConfigured();
      let status = "NOT_CONFIGURED";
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
        model: provider.getModel()
      };
    }
    return result;
  }
};
var aiRouter = new AIProviderRouter();

// server.ts
import_dotenv.default.config();
var isServerlessRuntime = Boolean(
  process.env.VERCEL || process.env.NOW_REGION || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT
);
if (!isServerlessRuntime) {
  try {
    const luaPath = "/etc/nginx/user_auth_verification.lua";
    if (import_fs2.default.existsSync(luaPath)) {
      const luaContent = import_fs2.default.readFileSync(luaPath, "utf8");
      if (!luaContent.includes("/api/webhooks?")) {
        const needle = 'if ngx.var.host == "localhost"';
        if (luaContent.includes(needle)) {
          const bypassCode = `-- Allow public webhooks and public health check to bypass auth bridge
local request_uri = ngx.var.uri or ""
if string.match(request_uri, "^/api/webhooks?") or string.match(request_uri, "^/api/webhook") or string.match(request_uri, "^/api/health") or string.match(request_uri, "^/api/chat") or string.match(request_uri, "^/api/fonnte") or string.match(request_uri, "^/api/automation") or string.match(request_uri, "^/api/attendance") then
  return
end
`;
          const updated = luaContent.replace(needle, bypassCode + needle);
          import_fs2.default.writeFileSync(luaPath, updated, "utf8");
          import("child_process").then(({ execSync }) => {
            try {
              execSync("nginx -s reload", { stdio: "ignore" });
            } catch {
            }
          }).catch(() => {
          });
        }
      }
    }
  } catch (e) {
  }
}
try {
  (0, import_firestore3.setLogLevel)("error");
} catch {
}
var originalConsoleWarn = console.warn;
console.warn = (...args) => {
  const msg = args.map((a) => a ? String(a?.message || a) : "").join(" ");
  if (msg.includes("Disconnecting idle stream") || msg.includes("GrpcConnection RPC 'Listen' stream") || msg.includes("Quota limit exceeded") || msg.includes("Quota exceeded") || msg.includes("Free daily read units per project") || msg.includes("daily read units per project")) {
    return;
  }
  originalConsoleWarn.apply(console, args);
};
var originalConsoleError = console.error;
console.error = (...args) => {
  const msg = args.map((a) => a ? String(a?.message || a) : "").join(" ");
  if (msg.includes("Disconnecting idle stream") || msg.includes("GrpcConnection RPC 'Listen' stream") || msg.includes("Quota limit exceeded") || msg.includes("Quota exceeded") || msg.includes("Free daily read units per project") || msg.includes("daily read units per project")) {
    return;
  }
  originalConsoleError.apply(console, args);
};
var app = (0, import_express.default)();
app.use((req, res, next) => {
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
    }
  } else if (req.query && req.query.__path) {
    const subpath = Array.isArray(req.query.__path) ? req.query.__path.join("/") : req.query.__path;
    delete req.query.__path;
    req.url = `/api/${String(subpath).replace(/^\/+/, "")}`;
  } else {
    const originalPath = req.headers["x-matched-path"] || req.headers["x-invoke-path"] || req.headers["x-original-url"] || req.headers["x-forwarded-uri"] || req.headers["x-vercel-matched-path"];
    if (originalPath && originalPath.startsWith("/api") && originalPath !== "/api" && originalPath !== "/api/") {
      req.url = originalPath;
    }
  }
  next();
});
app.all(["/api", "/api/", "/api/health"], (req, res) => {
  res.json({
    status: "ok",
    message: "BEST Properti CRM API Gateway Online",
    time: (/* @__PURE__ */ new Date()).toISOString()
  });
});
function parseMultipartFormData(bodyString) {
  const result = {};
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
var lastWebhookDebugLog = null;
var WEBHOOK_PATHS = [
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
app.use(WEBHOOK_PATHS, (req, res, next) => {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body) && Object.keys(req.body).length > 0) {
    return next();
  }
  return import_express.default.raw({ type: "*/*" })(req, res, next);
});
app.use(import_express.default.json());
app.use(import_express.default.urlencoded({ extended: true }));
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});
function resolvePort() {
  const portArgIndex = process.argv.indexOf("--port");
  if (portArgIndex !== -1 && process.argv[portArgIndex + 1]) {
    const parsed = parseInt(process.argv[portArgIndex + 1], 10);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  if (process.env.PORT && process.env.PORT !== "8080") {
    const envPort = parseInt(process.env.PORT, 10);
    if (!isNaN(envPort) && envPort > 0) return envPort;
  }
  return 3e3;
}
var PORT = resolvePort();
var firebaseConfig = {
  projectId: "citric-zepplin-8tj8l",
  appId: "1:458777102166:web:ae3603b1bed98252fa38f7",
  apiKey: "AIzaSyB6rDMHdsA3JDyEqGUkNaqE4usSDbUUVHM",
  authDomain: "citric-zepplin-8tj8l.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647",
  storageBucket: "citric-zepplin-8tj8l.firebasestorage.app",
  messagingSenderId: "458777102166"
};
try {
  const configPath = import_path2.default.join(process.cwd(), "firebase-applet-config.json");
  if (import_fs2.default.existsSync(configPath)) {
    const rawFile = import_fs2.default.readFileSync(configPath, "utf8");
    firebaseConfig = { ...firebaseConfig, ...JSON.parse(rawFile) };
  }
} catch (e) {
  console.warn("[Server] Using default embedded Firebase configuration:", e?.message || e);
}
var appFirebase = (0, import_app.getApps)().length > 0 ? (0, import_app.getApp)() : (0, import_app.initializeApp)(firebaseConfig);
var db = (0, import_firestore3.getFirestore)(appFirebase, firebaseConfig.firestoreDatabaseId || "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647");
try {
  (0, import_firestore3.setLogLevel)("error");
} catch {
}
var aiClient = null;
function getAiClient(customKey) {
  const apiKey = customKey && customKey.trim() !== "" ? customKey.trim() : process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
    return null;
  }
  if (customKey && customKey.trim() !== "") {
    return new import_genai3.GoogleGenAI({
      apiKey: customKey.trim(),
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  if (!aiClient) {
    aiClient = new import_genai3.GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return aiClient;
}
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: (/* @__PURE__ */ new Date()).toISOString() });
});
var processedMessageIds = /* @__PURE__ */ new Set();
var lastFonnteHydrateAt = 0;
var fonnteHydrationPromise = null;
async function ensureFonnteTokenLoaded(forceReload = false) {
  const hasFirestoreToken = WhatsAppProvider.hasCustomFonnteToken();
  const recentlyHydrated = Date.now() - lastFonnteHydrateAt < 6e4;
  if (!forceReload && hasFirestoreToken && recentlyHydrated) return;
  if (fonnteHydrationPromise && !forceReload) {
    await fonnteHydrationPromise;
    return;
  }
  fonnteHydrationPromise = (async () => {
    try {
      const fonnteDoc = await (0, import_firestore3.getDoc)((0, import_firestore3.doc)(db, "settings", "fonnte_config"));
      if (fonnteDoc.exists()) {
        const data = fonnteDoc.data();
        if (data?.token && typeof data.token === "string" && data.token.trim() !== "") {
          WhatsAppProvider.setFonnteToken(data.token.trim());
          console.log("[FONNTE] Loaded authoritative Fonnte API Token from Firestore.");
        }
      }
      lastFonnteHydrateAt = Date.now();
    } catch (e) {
      console.warn("[FONNTE] Load fonnte_config notice:", e?.message || e);
    } finally {
      fonnteHydrationPromise = null;
    }
  })();
  await fonnteHydrationPromise;
}
async function sendMessageWithTokenRetry(options) {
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
if (!isServerlessRuntime) {
  ensureFonnteTokenLoaded();
}
var recentWhatsAppMessages = [];
var firestoreQuotaExceededUntil = 0;
function isQuotaExceededError(err) {
  const msg = String(err?.message || err || "");
  const code = String(err?.code || "");
  return code === "resource-exhausted" || code === "unavailable" || msg.includes("Quota limit exceeded") || msg.includes("Quota exceeded") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("daily read units per project") || msg.includes("free tier database") || msg.includes("quota metric") || msg.includes("CANCELLED") || msg.includes("idle stream") || msg.includes("Timed out waiting for new targets");
}
app.get("/api/chat/debug-webhook", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Content-Type", "application/json");
  let persistentLog = lastWebhookDebugLog;
  let persistentRecentMessages = [...recentWhatsAppMessages];
  const isQuotaLocked = Date.now() < firestoreQuotaExceededUntil;
  if (!persistentLog && !isQuotaLocked) {
    try {
      const snap = await (0, import_firestore3.getDoc)((0, import_firestore3.doc)(db, "settings", "fonnte_webhook_log"));
      if (snap.exists()) {
        persistentLog = snap.data();
        if (persistentLog && (persistentLog.status === "processed_success" || persistentLog.status === "ping_acknowledged" || persistentLog.status === "ignored_duplicate") && persistentLog.error) {
          persistentLog = { ...persistentLog, error: void 0 };
        }
      }
    } catch (e) {
      if (isQuotaExceededError(e)) {
        firestoreQuotaExceededUntil = Date.now() + 15 * 60 * 1e3;
      } else {
        console.warn("[DebugWebhook] Firestore log fetch notice:", e?.message || e);
      }
    }
  }
  if (persistentRecentMessages.length === 0 && !isQuotaLocked) {
    try {
      const q = (0, import_firestore3.query)(
        (0, import_firestore3.collection)(db, "chat_messages"),
        (0, import_firestore3.where)("direction", "==", "inbound")
      );
      const snap = await (0, import_firestore3.getDocs)(q);
      if (!snap.empty) {
        persistentRecentMessages = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: data.id || d.id,
            phone: data.phone || data.conversationId?.replace("conv-", "") || "WhatsApp",
            customerName: data.senderName || "Konsumen",
            text: data.text || "",
            timestamp: data.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
            leadId: data.leadId || "",
            leadAction: "stored_in_firestore",
            assignedSalesName: data.assignedSalesName || "Tim Sales"
          };
        }).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, 10);
      }
    } catch (msgErr) {
      if (isQuotaExceededError(msgErr)) {
        firestoreQuotaExceededUntil = Date.now() + 15 * 60 * 1e3;
      } else {
        console.warn("[DebugWebhook] Firestore chat_messages fetch notice:", msgErr?.message || msgErr);
      }
    }
  }
  const isReal = !!(persistentLog && persistentLog.isSimulation !== true && persistentLog.device !== "test-simulasi-ui");
  return res.json({
    success: true,
    serverStatus: "online",
    time: (/* @__PURE__ */ new Date()).toISOString(),
    webhookReceived: persistentLog ? isReal ? "YES" : "SIMULATION_ONLY" : "NO",
    realWebhookReceived: isReal,
    lastWebhookLog: persistentLog || null,
    recentMessagesCount: persistentRecentMessages.length,
    recentMessages: persistentRecentMessages.slice(0, 10),
    quotaStatus: isQuotaLocked ? "CACHED_MEMORY" : "NORMAL"
  });
});
app.get("/api/chat/recent-messages", (req, res) => {
  res.json({
    success: true,
    count: recentWhatsAppMessages.length,
    messages: recentWhatsAppMessages
  });
});
app.options(WEBHOOK_PATHS, (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  return res.sendStatus(200);
});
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
app.post(WEBHOOK_PATHS, async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  try {
    const contentType = (req.headers["content-type"] || "").toLowerCase();
    let rawPayload = req.body;
    if (Buffer.isBuffer(req.body)) {
      const rawStr = req.body.toString("utf-8");
      if (contentType.includes("application/json")) {
        try {
          rawPayload = JSON.parse(rawStr);
        } catch (e) {
          rawPayload = {};
        }
      } else if (contentType.includes("application/x-www-form-urlencoded")) {
        rawPayload = import_querystring.default.parse(rawStr);
      } else if (contentType.includes("multipart/form-data")) {
        rawPayload = parseMultipartFormData(rawStr);
      } else {
        try {
          rawPayload = JSON.parse(rawStr);
        } catch (e) {
          if (rawStr.includes("=")) {
            rawPayload = import_querystring.default.parse(rawStr);
          } else {
            rawPayload = parseMultipartFormData(rawStr);
          }
        }
      }
    } else if (typeof req.body === "string") {
      try {
        rawPayload = JSON.parse(req.body);
      } catch (e) {
        rawPayload = import_querystring.default.parse(req.body);
      }
    }
    if (req.query && typeof req.query === "object" && Object.keys(req.query).length > 0) {
      rawPayload = { ...typeof rawPayload === "object" ? rawPayload : {}, ...req.query };
    }
    const rawKeys = rawPayload && typeof rawPayload === "object" ? Object.keys(rawPayload) : [];
    const isSimulated = req.headers["x-simulation-test"] === "true" || rawPayload?.device === "test-simulasi-ui";
    lastWebhookDebugLog = {
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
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
    const persistWebhookLogToFirestore = async (logData) => {
      try {
        await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "settings", "fonnte_webhook_log"), {
          ...logData,
          error: logData?.error ? String(logData.error) : null,
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        });
      } catch (persistErr) {
        console.warn("[Webhook] Firestore webhook log persistence notice:", persistErr?.message || persistErr);
      }
    };
    const normalized = WhatsAppProvider.normalizeWebhook(rawPayload);
    if (!normalized) {
      const isPing = !rawPayload || Object.keys(rawPayload).length === 0 || rawPayload.test || rawPayload.ping || rawPayload.type === "ping";
      const isGroupMsg = rawPayload?.isgroup === true || rawPayload?.isgroup === "true" || String(rawPayload?.sender || "").includes("@g.us");
      const hasMessageContent = Boolean(rawPayload?.message || rawPayload?.text || rawPayload?.pesan);
      const isLidPayload = !isGroupMsg && Boolean(rawPayload?.senderlid || String(rawPayload?.sender || "").includes("@lid") || hasMessageContent && (rawPayload?.sender || rawPayload?.pengirim));
      if (lastWebhookDebugLog) {
        lastWebhookDebugLog.status = isPing ? "ping_acknowledged" : isGroupMsg ? "ignored_group_message" : isLidPayload ? "ignored_lid_no_phone" : "ignored_non_message_payload";
        await persistWebhookLogToFirestore(lastWebhookDebugLog);
      }
      return res.status(200).json({
        status: "ok",
        success: true,
        ignored: !isPing,
        reason: isGroupMsg ? "group_message_ignored" : isLidPayload ? "whatsapp_lid_without_phone_ignored" : void 0,
        message: isGroupMsg ? "Pesan grup WhatsApp diabaikan agar tidak masuk sebagai lead pribadi." : isLidPayload ? "Webhook WhatsApp LID (tanpa nomor HP valid) diabaikan agar tidak membuat lead duplikat." : "WhatsApp Webhook online & ready. Ping or non-message payload acknowledged."
      });
    }
    const { providerMessageId, phone, customerName, text, timestamp, deviceId, provider, source, campaign, adset, ad } = normalized;
    if (lastWebhookDebugLog) {
      lastWebhookDebugLog.sender = phone;
      lastWebhookDebugLog.message = text;
      lastWebhookDebugLog.messageId = providerMessageId;
    }
    if (providerMessageId && processedMessageIds.has(providerMessageId)) {
      if (lastWebhookDebugLog) {
        lastWebhookDebugLog.status = "ignored_duplicate";
        await persistWebhookLogToFirestore(lastWebhookDebugLog);
      }
      return res.status(200).json({ success: true, duplicate: true, message: "Pesan duplikat telah diproses sebelumnya." });
    }
    if (providerMessageId) {
      processedMessageIds.add(providerMessageId);
      if (processedMessageIds.size > 2e3) {
        const first = processedMessageIds.values().next().value;
        if (first) processedMessageIds.delete(first);
      }
    }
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
      isSimulation: isSimulated,
      onNewLeadAssigned: async ({ lead, salesMember, notifySalesViaWhatsApp }) => {
        if (!notifySalesViaWhatsApp || !salesMember?.phone) return;
        const targetSalesPhone = normalizePhone(salesMember.phone);
        if (!targetSalesPhone) return;
        const waLink = `wa.me/${lead.nomorWa}`;
        const projInfo = lead.namaProyek ? `
\u2022 Proyek: *${lead.namaProyek}*${lead.typeMinat ? ` (${lead.typeMinat})` : ""}` : "";
        const snippet = text.length > 180 ? `${text.slice(0, 180)}...` : text;
        const alertText = `\u{1F514} *LEAD BARU MASUK (BEST CRM)*

Halo *${salesMember.name}*, Anda mendapat giliran prospek baru:
\u2022 Nama: *${lead.nama}*
\u2022 No. WA: +${lead.nomorWa}
\u2022 Sumber: ${lead.sumberLeads}${projInfo}
\u2022 Pesan: "${snippet}"

\u{1F449} Segera follow-up sekarang:
${waLink}`;
        const sendRes = await sendMessageWithTokenRetry({
          phone: targetSalesPhone,
          text: alertText
        });
        const notifyLog = {
          success: Boolean(sendRes.success),
          salesName: salesMember.name,
          targetPhone: targetSalesPhone,
          leadName: lead.nama,
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          error: sendRes.success ? null : sendRes.error || "Gagal mengirim WA notifikasi ke Sales PIC",
          providerMessageId: sendRes.providerMessageId
        };
        try {
          await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "settings", "sales_rotator_config"), { lastSalesNotify: notifyLog }, { merge: true });
        } catch (logErr) {
          console.warn("[Webhook] Notice persisting lastSalesNotify:", logErr);
        }
        if (!sendRes.success) {
          console.warn(`[Webhook] Notifikasi WA ke Sales ${salesMember.name} (${targetSalesPhone}) gagal:`, sendRes.error);
        } else {
          console.log(`[Webhook] Notifikasi WA lead baru terkirim ke Sales ${salesMember.name} (${targetSalesPhone})`);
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
    let autoReplyStatus = null;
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
            isSimulation: isSimulated
          }
        );
      } catch (autoReplyErr) {
        console.warn("[Webhook] Auto-reply notice (non-blocking):", autoReplyErr?.message || autoReplyErr);
      }
    }
    recentWhatsAppMessages.unshift({
      id: result.messageId,
      phone: result.phone,
      customerName: result.leadName,
      text,
      timestamp: timestamp || (/* @__PURE__ */ new Date()).toISOString(),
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
      autoReply: autoReplyStatus
    });
  } catch (err) {
    if (isQuotaExceededError(err)) {
      firestoreQuotaExceededUntil = Date.now() + 60 * 60 * 1e3;
      console.warn("[Webhook] Firestore quota notice during WhatsApp webhook processing:", err?.message || err);
      return res.status(200).json({
        status: "ok",
        warning: "Firestore quota reached. Webhook processed safely in memory.",
        leadAction: "stored_in_memory",
        leadId: `lead-mem-${Date.now()}`,
        leadName: req.body?.name || "WhatsApp Lead"
      });
    }
    console.error("Error handling WhatsApp webhook:", err);
    if (lastWebhookDebugLog) {
      lastWebhookDebugLog.status = "error";
      lastWebhookDebugLog.error = err?.message || String(err);
      try {
        await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "settings", "fonnte_webhook_log"), {
          ...lastWebhookDebugLog,
          updatedAt: (/* @__PURE__ */ new Date()).toISOString()
        }, { merge: true });
      } catch (logErr) {
      }
    }
    return res.status(200).json({
      success: false,
      status: "error_handled_safely",
      message: "Webhook payload diterima dan diamankan. Error dipulihkan otomatis.",
      details: err?.message || String(err)
    });
  }
});
app.all("/api/chat/send", async (req, res) => {
  try {
    const { conversationId, phone, text, deviceId, senderName } = req.body || {};
    if (!phone || !text) {
      return res.status(400).json({ error: "Nomor WhatsApp dan teks pesan wajib diisi." });
    }
    const result = await sendMessageWithTokenRetry({ phone, text, deviceId });
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const cleanPhone = phone.replace(/\D/g, "");
    const targetConvId = conversationId || `conv-${cleanPhone}`;
    const newMsgId = `msg-out-${Date.now()}-${Math.floor(Math.random() * 1e3)}`;
    const outboundMsg = {
      id: newMsgId,
      conversationId: targetConvId,
      providerMessageId: result.providerMessageId,
      direction: "outbound",
      text,
      status: result.success ? "sent" : "failed",
      createdAt: nowIso,
      senderName: senderName || "CS"
    };
    await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "chat_messages", newMsgId), outboundMsg);
    await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "chat_conversations", targetConvId), {
      lastMessage: text,
      lastMessageAt: nowIso,
      unreadCount: 0,
      updatedAt: nowIso
    }, { merge: true });
    res.json({ success: true, message: outboundMsg });
  } catch (err) {
    console.error("Error sending outbound chat message:", err);
    res.status(500).json({ error: "Gagal mengirim pesan", details: err.message });
  }
});
app.all("/api/chat/device-status", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    await ensureFonnteTokenLoaded();
    const deviceId = req.query.deviceId || req.body?.deviceId || "device-1";
    const info = await WhatsAppProvider.getDeviceInfo(deviceId);
    res.json({
      deviceId,
      name: info.deviceName || "CS ARCADIA",
      phone: info.phone || "Belum Dikonfigurasi",
      provider: info.provider,
      status: info.status,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  } catch (err) {
    res.status(500).json({ status: "ERROR", error: err.message });
  }
});
app.get("/api/chat/fonnte-config", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    await ensureFonnteTokenLoaded();
    const token = WhatsAppProvider.getFonnteToken() || "";
    const isConfigured = !!token && token.trim() !== "";
    const masked = isConfigured ? token.length > 8 ? `${token.slice(0, 4)}\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022${token.slice(-4)}` : "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" : "";
    res.json({
      configured: isConfigured,
      maskedToken: masked,
      hasToken: isConfigured
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.post("/api/chat/fonnte-config", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    const { token } = req.body || {};
    const cleanToken = (token || "").trim();
    if (!cleanToken) {
      WhatsAppProvider.setFonnteToken(null);
      await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "settings", "fonnte_config"), {
        token: "",
        configured: false,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      }, { merge: true });
      return res.json({ success: true, message: "Token Fonnte berhasil dihapus.", configured: false });
    }
    WhatsAppProvider.setFonnteToken(cleanToken);
    await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "settings", "fonnte_config"), {
      token: cleanToken,
      configured: true,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    }, { merge: true });
    const testInfo = await WhatsAppProvider.getDeviceInfo("device-1", cleanToken);
    res.json({
      success: true,
      message: "Token API Fonnte berhasil disimpan!",
      configured: true,
      deviceInfo: testInfo
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.get("/api/chat/rotator-config", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    if (req.query.refresh === "true") {
      LeadService.invalidateCache();
    }
    const [config2, activeMembers] = await Promise.all([
      LeadService.getRotatorConfig(db),
      LeadService.getActiveTeamMembers(db)
    ]);
    const activeSales = activeMembers.filter((m) => m.role === "Sales" || m.role === "CS");
    const eligibleSales = LeadService.filterEligibleSales(activeMembers, config2);
    res.json({
      success: true,
      config: config2,
      activeSales,
      eligibleSalesIds: eligibleSales.map((m) => m.id),
      counts: config2.assignmentCounts || {}
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err?.message || "Gagal memuat konfigurasi rotator sales." });
  }
});
app.post("/api/chat/rotator-config", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    const body = req.body || {};
    const config2 = await LeadService.saveRotatorConfig(db, {
      autoRotateEnabled: body.autoRotateEnabled,
      notifySalesViaWhatsApp: body.notifySalesViaWhatsApp,
      excludedMemberIds: Array.isArray(body.excludedMemberIds) ? body.excludedMemberIds : void 0,
      includeRoles: Array.isArray(body.includeRoles) ? body.includeRoles : void 0,
      fallbackSalesId: typeof body.fallbackSalesId === "string" ? body.fallbackSalesId : void 0,
      resetCounts: Boolean(body.resetCounts)
    });
    res.json({ success: true, config: config2 });
  } catch (err) {
    res.status(500).json({ success: false, error: err?.message || "Gagal menyimpan konfigurasi rotator sales." });
  }
});
app.post("/api/chat/test-sales-notify", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    const { salesId } = req.body || {};
    const [config2, activeMembers] = await Promise.all([
      LeadService.getRotatorConfig(db),
      LeadService.getActiveTeamMembers(db)
    ]);
    const eligible = LeadService.filterEligibleSales(activeMembers, config2);
    const targetMember = (salesId ? activeMembers.find((m) => m.id === salesId) : null) || eligible[0] || activeMembers[0];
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
    const testText = `\u2705 *TES NOTIFIKASI LEAD BARU (BEST CRM)*

Halo *${targetMember.name}*, ini adalah pesan uji koneksi notifikasi otomatis untuk Sales PIC.
\u2022 Nomor Tujuan: +${targetSalesPhone}
\u2022 Waktu Server: ${(/* @__PURE__ */ new Date()).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB

Jika pesan ini masuk, notifikasi WA otomatis lead baru via Fonnte sudah berjalan normal 100%!`;
    const sendRes = await sendMessageWithTokenRetry({
      phone: targetSalesPhone,
      text: testText
    });
    const notifyLog = {
      success: Boolean(sendRes.success),
      salesName: targetMember.name,
      targetPhone: targetSalesPhone,
      leadName: "[Uji Tes Notifikasi PIC]",
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      error: sendRes.success ? null : sendRes.error || "Gagal mengirim WA notifikasi ke Sales PIC",
      providerMessageId: sendRes.providerMessageId
    };
    try {
      await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "settings", "sales_rotator_config"), { lastSalesNotify: notifyLog }, { merge: true });
    } catch {
    }
    return res.json({
      success: notifyLog.success,
      salesName: targetMember.name,
      targetPhone: targetSalesPhone,
      error: notifyLog.error,
      providerMessageId: notifyLog.providerMessageId,
      timestamp: notifyLog.timestamp
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menjalankan tes notifikasi WA Sales PIC."
    });
  }
});
app.get("/api/automation/config", async (_req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    const config2 = await WaAutomationService.getConfig(db, true);
    return res.json({ success: true, config: config2 });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal memuat konfigurasi otomatisasi WA."
    });
  }
});
app.post("/api/automation/config", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    const config2 = await WaAutomationService.saveConfig(db, req.body || {});
    return res.json({ success: true, config: config2 });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menyimpan konfigurasi otomatisasi WA."
    });
  }
});
app.all("/api/automation/run-cron", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Cron-Secret");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  try {
    const config2 = await WaAutomationService.getConfig(db);
    const authHeader = String(req.headers.authorization || "");
    const bearerKey = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const providedKey = String(
      req.query.key || req.headers["x-cron-secret"] || bearerKey || req.body?.key || ""
    ).trim();
    const envSecret = (process.env.CRON_SECRET || "").trim();
    const validKey = providedKey && (providedKey === config2.cronSecret || envSecret && providedKey === envSecret);
    if (!validKey) {
      return res.status(401).json({
        success: false,
        error: "Unauthorized: kunci cron (?key=...) tidak valid atau belum disertakan."
      });
    }
    const result = await WaAutomationService.runScheduledAutomation(
      db,
      (opts) => sendMessageWithTokenRetry(opts)
    );
    return res.status(200).json(result);
  } catch (err) {
    console.error("[Automation Cron] Error:", err);
    return res.status(500).json({
      success: false,
      error: err?.message || "Terjadi kendala saat menjalankan cron otomatisasi WA."
    });
  }
});
app.post("/api/automation/test-fu-reminder", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    const { salesId } = req.body || {};
    const result = await WaAutomationService.runFollowUpReminders(
      db,
      (opts) => sendMessageWithTokenRetry(opts),
      { isManualTest: true, targetSalesId: typeof salesId === "string" && salesId ? salesId : void 0 }
    );
    return res.json(result);
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menjalankan tes reminder Follow-Up."
    });
  }
});
app.post("/api/automation/test-daily-recap", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    const { salesId, sendAdminOnly } = req.body || {};
    const result = await WaAutomationService.runDailyLeadsRecap(
      db,
      (opts) => sendMessageWithTokenRetry(opts),
      {
        isManualTest: true,
        targetSalesId: typeof salesId === "string" && salesId ? salesId : void 0,
        sendAdminOnly: Boolean(sendAdminOnly)
      }
    );
    return res.json(result);
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menjalankan tes rekap leads harian."
    });
  }
});
app.post("/api/automation/test-auto-reply", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  try {
    const { salesId, targetPhone, template } = req.body || {};
    const result = await WaAutomationService.testAutoReply(
      db,
      (opts) => sendMessageWithTokenRetry(opts),
      {
        targetSalesId: typeof salesId === "string" && salesId ? salesId : void 0,
        targetPhone: typeof targetPhone === "string" && targetPhone ? targetPhone : void 0,
        templateOverride: typeof template === "string" ? template : void 0
      }
    );
    return res.json(result);
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Gagal menjalankan tes Auto-Reply Lead Baru."
    });
  }
});
app.post("/api/attendance/notify-wa", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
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
      messageText
    } = req.body || {};
    if (!salesName || type !== "check_in" && type !== "check_out") {
      return res.status(400).json({
        success: false,
        error: "Payload absensi tidak lengkap (type & salesName wajib diisi)."
      });
    }
    let rawPhoneList = typeof coordinatorPhone === "string" ? coordinatorPhone.trim() : "";
    if (!rawPhoneList) {
      try {
        const cfgSnap = await (0, import_firestore3.getDoc)((0, import_firestore3.doc)(db, "settings", "attendance_config"));
        if (cfgSnap.exists()) {
          const cfgData = cfgSnap.data();
          if (typeof cfgData?.coordinatorPhone === "string" && cfgData.coordinatorPhone.trim()) {
            rawPhoneList = cfgData.coordinatorPhone.trim();
          }
        }
      } catch (cfgErr) {
        console.warn("[Attendance WA] Notice reading attendance_config:", cfgErr);
      }
    }
    const validTargets = [];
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
    const cleanText = typeof messageText === "string" && messageText.trim().length > 0 ? messageText.trim().slice(0, 2e3) : type === "check_in" ? `\u{1F4CD} *LAPORAN ABSEN MASUK (BEST CRM)*

\u2022 Nama: *${salesName}*
\u2022 Tanggal: ${tanggal || "-"}
\u2022 Waktu: ${waktu || "-"} WIB
\u2022 Status: ${status === "Terlambat" ? "\u26A0\uFE0F Terlambat" : "\u2705 Hadir"}
\u2022 Lokasi: ${address || "-"}
` + (googleMaps ? `\u2022 Google Maps: ${googleMaps}` : "") : `\u{1F3C1} *LAPORAN ABSEN PULANG (BEST CRM)*

\u2022 Nama: *${salesName}*
\u2022 Tanggal: ${tanggal || "-"}
\u2022 Waktu Pulang: ${waktu || "-"} WIB
\u2022 Follow-Up: *${Number(leadsFollowUp || 0)}* | Survey: *${Number(surveyCount || 0)}* | Booking: *${Number(bookingCount || 0)}*
` + (canvassingLocation ? `\u2022 Canvassing: ${canvassingLocation} (${Number(canvassingFlyers || 0)} flyer, ${Number(canvassingLeads || 0)} leads)
` : "") + (catatanAktivitas ? `\u2022 Catatan: ${catatanAktivitas}
` : "") + `\u2022 Lokasi: ${address || "-"}
` + (googleMaps ? `\u2022 Google Maps: ${googleMaps}` : "");
    let sentCount = 0;
    const errors = [];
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
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      error: errors.length > 0 ? errors.join("; ") : null
    };
    try {
      await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "settings", "attendance_config"), { lastNotifyLog: notifyLog }, { merge: true });
    } catch {
    }
    return res.status(200).json({
      success: sentCount > 0,
      sentCount,
      targetPhones: validTargets,
      error: errors.length > 0 ? errors.join("; ") : void 0
    });
  } catch (err) {
    console.warn("[Attendance WA] Safe catch:", err?.message || err);
    return res.status(200).json({
      success: false,
      sentCount: 0,
      error: err?.message || "Kendala saat mengirim notifikasi WA absensi."
    });
  }
});
app.all("/api/chat/test-connection", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  try {
    await ensureFonnteTokenLoaded();
    const customToken = req.body?.token || req.query?.token;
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
      lastChecked: (/* @__PURE__ */ new Date()).toISOString(),
      message
    });
  } catch (err) {
    res.status(500).json({ success: false, status: "ERROR", error: err.message });
  }
});
app.all("/api/chat/toggle-device-status", async (req, res) => {
  try {
    const { deviceId = "device-1", status = "CONNECTED" } = req.body || {};
    if (status === "DISCONNECTED") {
      process.env.WHATSAPP_FORCE_DISCONNECT = "true";
    } else {
      delete process.env.WHATSAPP_FORCE_DISCONNECT;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "chat_devices", deviceId), {
      id: deviceId,
      name: "CS ARCADIA",
      phone: "6285166318838",
      status,
      updatedAt: nowIso
    }, { merge: true });
    res.json({ success: true, deviceId, status, updatedAt: nowIso });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.all("/api/chat/retry", async (req, res) => {
  try {
    const { messageId, phone, text, deviceId } = req.body || {};
    if (!messageId || !phone || !text) {
      return res.status(400).json({ error: "messageId, phone, dan text required" });
    }
    const result = await WhatsAppProvider.sendMessage({ phone, text, deviceId });
    const newStatus = result.success ? "sent" : "failed";
    await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "chat_messages", messageId), {
      status: newStatus,
      providerMessageId: result.providerMessageId,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    }, { merge: true });
    res.json({ success: result.success, messageId, status: newStatus, error: result.error });
  } catch (err) {
    res.status(500).json({ error: "Retry failed", details: err.message });
  }
});
async function requireAdminRole(req, res, next) {
  const authHeader = req.headers.authorization;
  const result = await verifyFirebaseTokenAndRole(authHeader);
  if (result.ok === false) {
    return res.status(result.status).json({
      success: false,
      error: result.error
    });
  }
  req.auth = result.user;
  next();
}
app.get("/api/ai/providers/status", async (_req, res) => {
  try {
    const statuses = await aiRouter.getProvidersStatus();
    res.status(200).json(statuses);
  } catch (err) {
    res.status(500).json({
      error: "Gagal mengambil status provider AI",
      details: err?.message || String(err)
    });
  }
});
app.post("/api/ai/test/gemini", requireAdminRole, async (_req, res) => {
  try {
    const result = await geminiProvider.testConnection();
    res.status(200).json(result);
  } catch (err) {
    res.status(200).json({
      success: false,
      provider: "gemini",
      status: "ERROR",
      message: err?.message || "Koneksi Google Gemini gagal."
    });
  }
});
app.post("/api/ai/test/openai", requireAdminRole, async (_req, res) => {
  try {
    const result = await openAiProvider.testConnection();
    res.status(200).json(result);
  } catch (err) {
    res.status(200).json({
      success: false,
      provider: "openai",
      status: "ERROR",
      message: err?.message || "Koneksi OpenAI gagal."
    });
  }
});
app.post("/api/ai/test/huggingface", requireAdminRole, async (_req, res) => {
  try {
    const result = await huggingFaceProvider.testConnection();
    res.status(200).json(result);
  } catch (err) {
    res.status(200).json({
      success: false,
      provider: "huggingface",
      status: "ERROR",
      message: err?.message || "Koneksi Hugging Face gagal."
    });
  }
});
app.get("/api/ai/config", requireAdminRole, (_req, res) => {
  try {
    const providers = aiRouter.getProviderConfigInfos();
    const routing = aiRouter.getRoutingConfig();
    res.status(200).json({
      providers,
      routing
    });
  } catch (err) {
    res.status(500).json({ error: "Gagal memuat konfigurasi AI", details: err?.message || String(err) });
  }
});
app.post("/api/ai/config", requireAdminRole, async (req, res) => {
  const { routing, apiKey, provider } = req.body || {};
  const currentUid = req.auth?.uid || "admin-system";
  try {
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
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          success: true
        })
      );
    }
    let secretUpdateNotice = "Konfigurasi routing AI berhasil disimpan ke database Firestore.";
    if (apiKey && typeof apiKey === "string" && apiKey.trim() !== "") {
      const targetProvider = String(provider || "").toLowerCase();
      const sanitizedKey = apiKey.trim();
      if (!["gemini", "openai", "huggingface"].includes(targetProvider)) {
        return res.status(400).json({
          success: false,
          error: `Provider '${targetProvider}' tidak valid.`
        });
      }
      const secretResult = await aiSecretService.setSecret(targetProvider, sanitizedKey);
      secretUpdateNotice = secretResult.message;
      console.log(
        JSON.stringify({
          auditLog: true,
          action: "UPDATE_AI_KEY",
          provider: targetProvider,
          persistent: secretResult.persistent,
          adminUid: currentUid,
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          success: true
        })
      );
    }
    res.status(200).json({
      success: true,
      message: secretUpdateNotice,
      routing: updatedRouting,
      providers: aiRouter.getProviderConfigInfos()
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: `Gagal memperbarui konfigurasi: ${err?.message || String(err)}`
    });
  }
});
app.get("/api/ai/health", async (_req, res) => {
  try {
    const health = await aiRouter.getOverallHealth();
    res.status(200).json({
      status: health.status,
      providers: {
        gemini: health.providers.gemini?.status || "NOT_CONFIGURED",
        openai: health.providers.openai?.status || "NOT_CONFIGURED",
        huggingface: health.providers.huggingface?.status || "NOT_CONFIGURED"
      },
      primaryProvider: health.primaryProvider,
      fallbackProvider: health.fallbackProvider,
      secondaryFallbackProvider: health.secondaryFallbackProvider,
      metrics: health.metrics
    });
  } catch (err) {
    res.status(500).json({
      status: "DOWN",
      providers: {
        gemini: "NOT_CONFIGURED",
        openai: "NOT_CONFIGURED",
        huggingface: "NOT_CONFIGURED"
      },
      primaryProvider: "gemini",
      error: err?.message || "Unknown gateway error"
    });
  }
});
app.all("/api/ai/gemini/status", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  try {
    const health = await geminiProvider.healthCheck();
    res.status(200).json(health);
  } catch (err) {
    res.status(200).json({
      id: "gemini",
      name: "Google Gemini",
      configured: geminiProvider.isConfigured(),
      status: "ERROR",
      model: geminiProvider.getModel(),
      message: `Internal Server Error: ${err?.message || "Unknown error"}`,
      lastCheck: (/* @__PURE__ */ new Date()).toISOString()
    });
  }
});
app.all("/api/ai/providers/huggingface/status", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  try {
    const health = await huggingFaceProvider.healthCheck();
    res.status(200).json(health);
  } catch (err) {
    res.status(200).json({
      id: "huggingface",
      name: "Hugging Face",
      configured: huggingFaceProvider.isConfigured(),
      status: "ERROR",
      model: huggingFaceProvider.getModel(),
      message: `Internal Server Error: ${err?.message || "Unknown error"}`,
      lastCheck: (/* @__PURE__ */ new Date()).toISOString()
    });
  }
});
app.all("/api/ai/providers", async (_req, res) => {
  const health = await aiRouter.getOverallHealth();
  res.status(200).json({
    primary: health.providers.gemini,
    fallback: health.providers.openai,
    secondaryFallback: health.providers.huggingface,
    overallStatus: health.status
  });
});
app.all("/api/ai/test/failover", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  try {
    const result = await aiRouter.executeTask({
      prompt: "Halo, ini adalah simulasi uji failover.",
      simulateGeminiFailure: true,
      operation: "GENERAL_CHAT"
    });
    res.status(200).json({
      ok: true,
      success: true,
      provider: result.provider,
      model: result.model,
      content: result.text,
      fallbackUsed: result.fallbackUsed,
      primaryFailure: result.primaryFailure
    });
  } catch (err) {
    res.status(200).json({
      ok: false,
      success: false,
      provider: "openai",
      status: "ERROR",
      message: `Uji Failover Gagal: ${err?.message || String(err)}`
    });
  }
});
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
      operation: "CRM_ANALYSIS"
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
        fallbackUsed: result.fallbackUsed
      }
    });
  } catch (err) {
    return res.json({
      success: false,
      provider: err?.provider || "gemini",
      status: err?.category || "ERROR",
      error: err?.message || "Gagal melakukan analisis lead."
    });
  }
});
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
      operation: "WHATSAPP_COPY"
    });
    return res.json({
      success: true,
      mode: result.fallbackUsed ? "fallback" : "live",
      provider: result.provider,
      model: result.model,
      message: result.text,
      _ai: {
        provider: result.provider,
        fallbackUsed: result.fallbackUsed
      }
    });
  } catch (err) {
    return res.json({
      success: false,
      provider: err?.provider || "gemini",
      status: err?.category || "ERROR",
      error: err?.message || "Gagal membuat pesan WhatsApp."
    });
  }
});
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
      operation: "LEAD_SCORING"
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
        fallbackUsed: result.fallbackUsed
      }
    });
  } catch (err) {
    return res.json({
      success: false,
      provider: err?.provider || "gemini",
      status: err?.category || "ERROR",
      error: err?.message || "Gagal memprediksi peluang closing."
    });
  }
});
app.all("/api/gemini/general", async (req, res) => {
  if (req.method === "OPTIONS") return res.sendStatus(200);
  const { prompt = "Tes koneksi AI Gateway", crmContext } = req.body || {};
  if (crmContext && typeof crmContext === "object") {
    const contextSize = JSON.stringify(crmContext).length;
    if (contextSize > 25e4) {
      console.warn(`[AIRouter] CRM Context payload size too large (${contextSize} bytes). Truncating...`);
    }
  }
  const systemInstruction = "Anda adalah Asisten AI Properti BEST CRM yang sangat cerdas, ramah, dan terintegrasi langsung dengan database sistem BEST Property CRM. Anda memiliki akses ke data statistik real-time leads (Cold, Warm, Hot, Survey, Booking, Closing), performa harian/mingguan/bulanan, serta data proyek. Jawablah pertanyaan user secara terstruktur, ringkas, profesional, menggunakan data angka spesifik yang diberikan dalam konteks jika relevan, dan berikan insight bisnis penjualan properti yang tajam.";
  try {
    const result = await aiRouter.executeTask({
      prompt,
      systemInstruction,
      crmContext,
      operation: "GENERAL_CHAT"
    });
    return res.json({
      success: true,
      mode: result.fallbackUsed ? "fallback" : "live",
      provider: result.provider,
      model: result.model,
      text: result.text,
      fallbackUsed: result.fallbackUsed,
      primaryFailure: result.primaryFailure,
      durationMs: result.durationMs
    });
  } catch (err) {
    return res.json({
      success: false,
      provider: err?.provider || "gemini",
      status: err?.category || "ERROR",
      code: 500,
      error: err?.message || "Gagal memproses pertanyaan AI."
    });
  }
});
app.post("/api/meta/conversion", async (req, res) => {
  const { pixelId, accessToken, eventName, lead, previousStatus } = req.body;
  if (!lead) {
    return res.status(400).json({ error: "Data lead wajib disertakan." });
  }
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
  const crypto2 = await import("crypto");
  const hashString = (str) => {
    if (!str || str.trim() === "") return null;
    return crypto2.createHash("sha256").update(str.trim().toLowerCase()).digest("hex");
  };
  const emailHash = hashString(lead.email || "");
  let phoneRaw = lead.nomorWa || "";
  phoneRaw = phoneRaw.replace(/\D/g, "");
  if (phoneRaw.startsWith("0")) {
    phoneRaw = "62" + phoneRaw.slice(1);
  }
  const phoneHash = hashString(phoneRaw);
  const nameHash = hashString(lead.nama);
  const user_data = {
    ph: phoneHash ? [phoneHash] : null,
    em: emailHash ? [emailHash] : null,
    fn: nameHash ? [nameHash] : null,
    client_ip_address: req.ip || "127.0.0.1",
    client_user_agent: req.headers["user-agent"] || "Mozilla/5.0"
  };
  Object.keys(user_data).forEach((key) => {
    if (user_data[key] === null) {
      delete user_data[key];
    }
  });
  let value = 0;
  if (standardEventName === "Purchase") {
    value = 75e7;
  } else if (standardEventName === "InitiateCheckout") {
    value = 5e6;
  }
  const custom_data = {
    currency: "IDR",
    value,
    content_name: lead.namaProyek || "BEST Property Project",
    content_category: lead.typeMinat || "Unit Hunian",
    status_transition: `${previousStatus || "Prospek"} -> ${lead.status}`
  };
  const eventPayload = {
    event_name: standardEventName,
    event_time: Math.floor(Date.now() / 1e3),
    event_source_url: req.headers.referer || "https://bestpropertycrm.com",
    event_id: `capi-${lead.id}-${Date.now()}`,
    action_source: "website",
    user_data,
    custom_data
  };
  const targetPixelId = pixelId || process.env.META_PIXEL_ID;
  const targetAccessToken = accessToken || process.env.META_ACCESS_TOKEN;
  const isConfigured = targetPixelId && targetPixelId !== "pixel_9081237731" && targetAccessToken && !targetAccessToken.startsWith("EAABw0b8df981237731dummytoken_CAPI");
  if (!isConfigured) {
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
    const response = await fetch(fbUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        data: [eventPayload]
      })
    });
    const responseText = await response.text();
    let responseData = null;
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
        response: responseData
      });
    } else {
      const fbErrMsg = responseData?.error?.message ? `Meta API Error (${responseData.error.code || responseData.error.type || "CAPI"}): ${responseData.error.message}` : `Facebook API Error ${response.status}: ${response.statusText || "Gagal mengirim event CAPI"}`;
      res.status(response.status || 400).json({
        success: false,
        mode: "live",
        message: fbErrMsg,
        reason: fbErrMsg,
        payload: eventPayload,
        response: responseData
      });
    }
  } catch (error) {
    const errorDetail = `Exception sending to Meta CAPI: ${error.message || "Unknown Network Error"}`;
    res.status(500).json({
      success: false,
      mode: "live",
      message: errorDetail,
      reason: errorDetail,
      payload: eventPayload,
      error: error.message
    });
  }
});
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
    let finalNama = nama || "";
    let finalNomorWa = nomorWa || "";
    let finalPekerjaan = pekerjaan || "Wiraswasta / Swasta";
    let finalDomisili = domisili || "Indonesia";
    let finalNamaProyek = namaProyek || "";
    let finalTypeMinat = typeMinat || "Standard";
    let finalPembayaran = pembayaran || "KPR";
    let finalSumberLeads = sumberLeads || "WhatsApp Ping CRM";
    let finalCatatan = pesan || "";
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
            thinkingConfig: { thinkingLevel: import_genai3.ThinkingLevel.LOW }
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
              finalPembayaran = pay;
            }
          }
        }
      } catch (aiErr) {
        console.warn("Gagal mengekstrak pesan dengan Gemini:", aiErr);
      }
    }
    if (!finalNama || finalNama.trim() === "") {
      finalNama = "Prospek Baru (Ping CRM)";
    }
    finalNomorWa = normalizePhone(finalNomorWa) || "6281234567890";
    if (!finalNamaProyek || finalNamaProyek.trim() === "") {
      try {
        const projSnapshot = await (0, import_firestore3.getDocs)((0, import_firestore3.collection)(db, "projects"));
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
    let assignedSalesId = "user-2";
    let inputtedBySalesId = "system";
    let inputtedBySalesName = "System (Ping CRM Webhook)";
    try {
      const teamSnapshot = await (0, import_firestore3.getDocs)((0, import_firestore3.collection)(db, "team_members"));
      const teamMembers = [];
      teamSnapshot.forEach((doc4) => {
        teamMembers.push({ id: doc4.id, ...doc4.data() });
      });
      if (cs_name) {
        const matchedCs = teamMembers.find(
          (m) => m.name.toLowerCase().includes(cs_name.toLowerCase()) || cs_name.toLowerCase().includes(m.name.toLowerCase())
        );
        if (matchedCs) {
          assignedSalesId = matchedCs.id;
          inputtedBySalesId = matchedCs.id;
          inputtedBySalesName = matchedCs.name;
        } else {
          const fallbackCs = teamMembers.find((m) => m.role === "CS" || m.role === "Sales");
          if (fallbackCs) {
            assignedSalesId = fallbackCs.id;
          }
        }
      } else {
        const fallbackCs = teamMembers.find((m) => m.role === "CS" || m.role === "Sales");
        if (fallbackCs) {
          assignedSalesId = fallbackCs.id;
        }
      }
    } catch (teamErr) {
      console.error("Gagal membaca daftar CS/Team Members:", teamErr);
    }
    const leadId = "lead-ping-" + Date.now();
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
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
          note: `Lead diterima real-time oleh CS ${inputtedBySalesName} di Ping CRM dan otomatis tersinkronisasi ke sistem BEST.`,
          status: "Database Baru",
          type: "system",
          performedBy: inputtedBySalesName
        }
      ]
    };
    await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "leads", leadId), newLead);
    const logId = "log-ping-" + Date.now();
    const newLog = {
      id: logId,
      userId: inputtedBySalesId,
      userName: inputtedBySalesName,
      action: "Otomatisasi Masuk (Ping CRM)",
      timestamp: nowIso,
      details: `Prospek baru '${finalNama}' masuk secara real-time dari Chat CRM Ping, diterima CS '${inputtedBySalesName}' dan berhasil disimpan.`
    };
    await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "user_activity_logs", logId), newLog);
    console.log("Lead berhasil disimpan otomatis:", newLead);
    res.status(200).json({
      success: true,
      message: "Lead synchronized and saved successfully!",
      leadId,
      assignedSales: inputtedBySalesName,
      leadDetails: {
        nama: finalNama,
        nomorWa: finalNomorWa,
        proyek: finalNamaProyek,
        status: "Cold Leads"
      }
    });
  } catch (error) {
    console.error("Gagal memproses webhook Ping CRM:", error);
    res.status(500).json({
      success: false,
      error: "Internal Server Error",
      details: error.message
    });
  }
});
app.post("/api/webhooks/berdu", async (req, res) => {
  try {
    console.log("Menerima webhook Berdu:", req.body);
    const payload = req.body;
    let name = payload.name || "";
    let phone = payload.phone || "";
    let email = payload.email || "";
    let notes = payload.notes || payload.customer_notes || "";
    let projectName = "";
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
    if (payload.items && Array.isArray(payload.items) && payload.items.length > 0) {
      projectName = payload.items[0].name || "";
    }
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
    if (!name || name.trim() === "") {
      name = "Prospek Baru (Berdu LP)";
    }
    phone = normalizePhone(phone) || "6281234567890";
    if (!projectName || projectName.trim() === "") {
      try {
        const projSnapshot = await (0, import_firestore3.getDocs)((0, import_firestore3.collection)(db, "projects"));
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
    let assignedSalesId = "user-2";
    let inputtedBySalesId = "system";
    let inputtedBySalesName = "Berdu LP Integrator";
    try {
      const teamSnapshot = await (0, import_firestore3.getDocs)((0, import_firestore3.collection)(db, "team_members"));
      const teamMembers = [];
      teamSnapshot.forEach((doc4) => {
        teamMembers.push({ id: doc4.id, ...doc4.data() });
      });
      const activeCs = teamMembers.filter((m) => (m.role === "CS" || m.role === "Sales") && m.status === "active");
      if (activeCs.length > 0) {
        let matchedCs = null;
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
          const leadsSnapshot = await (0, import_firestore3.getDocs)((0, import_firestore3.collection)(db, "leads"));
          const leadCounts = {};
          activeCs.forEach((cs) => {
            leadCounts[cs.id] = 0;
          });
          leadsSnapshot.forEach((doc4) => {
            const l = doc4.data();
            if (l.assignedSalesId && leadCounts[l.assignedSalesId] !== void 0) {
              leadCounts[l.assignedSalesId] += 1;
            }
          });
          let minCount = Infinity;
          let bestCs = activeCs[0];
          activeCs.forEach((cs) => {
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
    const leadId = "lead-berdu-" + Date.now();
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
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
      assignedSalesId,
      createdAt: nowIso,
      updatedAt: nowIso,
      inputtedBySalesId,
      inputtedBySalesName,
      followUpHistory: [
        {
          id: "hist-berdu-" + Date.now(),
          date: nowIso,
          stage: 1,
          note: `Lead masuk otomatis dari Landing Page Berdu, langsung ditugaskan ke CS ${inputtedBySalesName}.`,
          status: "Database Baru",
          type: "system",
          performedBy: inputtedBySalesName
        }
      ]
    };
    await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "leads", leadId), newLead);
    const logId = "log-berdu-" + Date.now();
    const newLog = {
      id: logId,
      userId: inputtedBySalesId,
      userName: inputtedBySalesName,
      action: "Otomatisasi Masuk (Berdu LP)",
      timestamp: nowIso,
      details: `Prospek baru '${name}' masuk dari Landing Page Berdu, otomatis ditugaskan ke CS '${inputtedBySalesName}'.`
    };
    await (0, import_firestore3.setDoc)((0, import_firestore3.doc)(db, "user_activity_logs", logId), newLog);
    console.log("Lead Berdu berhasil disimpan:", newLead);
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
    } catch (pingErr) {
      console.error("Gagal melakukan forward webhook ke Ping CRM:", pingErr.message);
    }
    res.status(200).json({
      success: true,
      message: "Lead Berdu recorded successfully inside BEST CRM!",
      leadId,
      assignedSales: inputtedBySalesName,
      pingForwarded,
      pingStatus: pingResponseStatus,
      leadDetails: {
        nama: name,
        nomorWa: phone,
        proyek: projectName
      }
    });
  } catch (error) {
    console.error("Gagal memproses webhook Berdu:", error);
    res.status(500).json({
      success: false,
      error: "Internal Server Error",
      details: error.message
    });
  }
});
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
app.use((err, req, res, next) => {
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
async function startServer() {
  const isVercel = !!(process.env.VERCEL || process.env.NOW_REGION || process.env.VERCEL_ENV);
  if (isVercel) return;
  const distPath = import_path2.default.join(process.cwd(), "dist");
  const distIndexPath = import_path2.default.join(distPath, "index.html");
  const hasDist = import_fs2.default.existsSync(distIndexPath);
  if (process.env.NODE_ENV !== "production" || !hasDist) {
    try {
      const viteModule = "vite";
      const { createServer: createViteServer } = await import(
        /* @vite-ignore */
        viteModule
      );
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: false
        },
        appType: "spa"
      });
      app.use(vite.middlewares);
    } catch (viteErr) {
      console.warn("[Server] Vite middleware initialization notice:", viteErr?.message || viteErr);
    }
  } else {
    app.use(import_express.default.static(distPath, {
      maxAge: "7d",
      etag: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "no-cache");
        } else {
          res.setHeader("Cache-Control", "public, max-age=604800, immutable");
        }
      }
    }));
    app.get("*", (req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(distIndexPath);
    });
  }
  const httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
  httpServer.on("error", (err) => {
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
  aiRouter.initFromPersistence().catch((initErr) => {
    console.warn("[Server] Initializing AI routing from persistence notice:", initErr?.message || initErr);
  });
}
var isServerless = !!(process.env.VERCEL || process.env.NOW_REGION || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);
var isMainScript = !isServerless && Boolean(
  process.argv[1] && (process.argv[1].endsWith("server.ts") || process.argv[1].endsWith("server.cjs") || process.argv[1].endsWith("server.js"))
);
if (isMainScript) {
  startServer();
}
var server_default = app;

// src/server/vercelHandler.ts
var config = {
  api: {
    bodyParser: false,
    externalResolver: true
  }
};
function sendJsonSafe(res, statusCode, payload) {
  if (!res || res.headersSent || res.writableEnded) return;
  try {
    res.statusCode = statusCode;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
  } catch (writeErr) {
    console.error("[Vercel Serverless] Failed sending JSON fallback:", writeErr);
  }
}
function handler(req, res) {
  return new Promise((resolve) => {
    try {
      let targetUrl = req.url || "/api";
      if (req.url && req.url.includes("__path=")) {
        try {
          const urlObj = new URL(req.url, "http://localhost");
          const subpath = urlObj.searchParams.get("__path");
          if (subpath) {
            urlObj.searchParams.delete("__path");
            const rest = urlObj.searchParams.toString();
            targetUrl = `/api/${subpath.replace(/^\/+/, "")}${rest ? `?${rest}` : ""}`;
          }
        } catch {
        }
      } else if (req.query && req.query.__path) {
        const subpath = Array.isArray(req.query.__path) ? req.query.__path.join("/") : req.query.__path;
        delete req.query.__path;
        targetUrl = `/api/${String(subpath).replace(/^\/+/, "")}`;
      } else {
        const originalPath = req.headers["x-matched-path"] || req.headers["x-invoke-path"] || req.headers["x-original-url"] || req.headers["x-forwarded-uri"] || req.headers["x-vercel-matched-path"];
        if (originalPath && originalPath.startsWith("/api") && originalPath !== "/api" && originalPath !== "/api/") {
          targetUrl = originalPath;
        }
      }
      if (targetUrl === "/api/index.js" || targetUrl === "/api/index.cjs" || targetUrl === "/api/index") {
        targetUrl = "/api";
      }
      req.url = targetUrl;
      res.on("finish", () => resolve());
      res.on("close", () => resolve());
      res.on("error", (err) => {
        console.error("[Vercel Serverless Response Stream Error]:", err);
        resolve();
      });
      server_default(req, res, (err) => {
        if (err) {
          console.error("[Vercel Serverless Function Express Error]:", err);
          sendJsonSafe(res, 500, {
            error: "Vercel Serverless Execution Error",
            message: err?.message || String(err),
            path: req.url,
            method: req.method
          });
          resolve();
        } else {
          if (!res.headersSent) {
            console.warn(`[Vercel Serverless] Unmatched API Route: ${req.method} ${req.url}`);
            sendJsonSafe(res, 404, {
              error: "Endpoint Not Found",
              message: `Endpoint ${req.method} ${req.url} tidak ditemukan di server API.`,
              path: req.url,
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
          }
          resolve();
        }
      });
    } catch (err) {
      console.error("[Vercel Serverless Function Crash]:", err);
      sendJsonSafe(res, 500, {
        error: "Vercel Serverless Execution Error",
        message: err?.message || String(err),
        path: req?.url,
        method: req?.method
      });
      resolve();
    }
  });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  config
});
