import { normalizePhone, isLikelyRealPhoneNumber } from "../server/phoneUtils";
import { extractMetaAdCode } from "../utils/metaAdAttribution";

export interface WhatsAppSendMessageOptions {
  phone: string;
  text: string;
  deviceId?: string;
}

export interface NormalizedWebhookMessage {
  providerMessageId: string;
  phone: string;
  customerName: string;
  text: string;
  timestamp: string;
  deviceId: string;
  provider: "fonnte" | "meta" | "simulation";
  source?: string;
  campaign?: string;
  adset?: string;
  ad?: string;
  metaAdCode?: string | null;
}

export interface DeviceInfoResult {
  status: "CONNECTED" | "DISCONNECTED" | "ERROR" | "NOT_CONFIGURED";
  phone: string;
  deviceName: string;
  provider: "fonnte" | "meta" | "simulation";
}

export function normalizeTimestampToIso(raw: any): string {
  if (raw === null || raw === undefined || raw === "") {
    return new Date().toISOString();
  }
  if (typeof raw?.toDate === "function") {
    try {
      return raw.toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof raw?.seconds === "number" && Number.isFinite(raw.seconds)) {
    return new Date(raw.seconds * 1000).toISOString();
  }
  if (raw instanceof Date) {
    return isNaN(raw.getTime()) ? new Date().toISOString() : raw.toISOString();
  }
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const ms = raw < 1_000_000_000_000 ? raw * 1000 : raw;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  const str = String(raw).trim();
  if (/^\d{9,15}$/.test(str)) {
    const num = Number(str);
    const ms = num < 1_000_000_000_000 ? num * 1000 : num;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

/**
 * Fonnte WhatsApp Provider Adapter
 */
export class FonnteWhatsAppProvider {
  /**
   * Normalizes inbound Fonnte Webhook payload
   */
  static normalizeWebhook(payload: any): NormalizedWebhookMessage | null {
    if (!payload) return null;

    if (Array.isArray(payload)) {
      payload = payload[0];
    }
    if (payload?.data && typeof payload.data === "object") {
      payload = { ...payload.data, ...payload };
    }

    // Ignore status updates / delivery callbacks if payload indicates status event
    const statusType = (payload.type || payload.status || payload.event || "").toString().toLowerCase();
    if (statusType === "status" || statusType === "delivered" || statusType === "sent" || statusType === "read") {
      return null;
    }

    // Ignore group messages so group chats are not converted into personal leads
    const isGroupFlag = payload.isgroup === true || payload.isgroup === "true" || payload.isgroup === 1 || payload.isGroup === true;
    const rawSenderStr = String(payload.sender || payload.from || "").toLowerCase();
    if (isGroupFlag || rawSenderStr.includes("@g.us")) {
      return null;
    }

    // Fonnte can send sender as a WhatsApp @lid privacy ID while pengirim/phone/etc. holds the real number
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
      if (candidate === null || candidate === undefined) continue;
      const candStr = String(candidate).trim();
      if (!candStr) continue;
      const candDigits = candStr.replace(/\D/g, "");
      if (senderLidDigits && candDigits === senderLidDigits && !isLikelyRealPhoneNumber(candStr)) {
        continue;
      }
      if (isLikelyRealPhoneNumber(candStr)) {
        rawPhone = candStr;
        break;
      }
    }

    // Clean phone number using canonical Indonesian normalizer (628...)
    const phone = rawPhone ? normalizePhone(rawPhone) : "";
    if (!phone) return null;

    const rawCandidateName = String(
      payload.name || payload.pushname || payload.customerName || payload.nama || payload.senderName || ""
    ).trim();
    const customerName = rawCandidateName || phone;

    let text = payload.message || payload.text || payload.pesan || payload.body || payload.caption || "";
    if (!text || text.trim() === "") {
      if (payload.url || payload.filename || payload.file) {
        text = `[Media / File: ${payload.filename || payload.url || 'Lampiran'}]`;
      } else if (payload.location) {
        text = `[Lokasi: ${payload.location}]`;
      } else {
        text = "[Pesan Kosong]";
      }
    }

    const deviceId = payload.device || payload.deviceId || payload.token || "device-1";

    // Generate deterministic provider message ID for duplicate protection
    const rawId = payload.id || payload.id_message || payload.idMessage || payload.message_id || payload.msgId || payload.key_id;
    let providerMessageId = "";
    if (rawId) {
      providerMessageId = `fonnte-${rawId}`;
    } else {
      const timestampWindow = Math.floor(Date.now() / 60000); // 1-minute deduplication window
      const textSnippet = text.replace(/[^a-zA-Z0-9]/g, "").substring(0, 15);
      providerMessageId = `fonnte-${phone}-${textSnippet}-${timestampWindow}`;
    }

    const timestamp = normalizeTimestampToIso(payload.timestamp || payload.date || payload.time);

    const source = payload.source || payload.sumber || payload.sumberLeads || payload.utm_source;
    const campaign = payload.campaign || payload.utm_campaign || payload.campaign_name;
    const adset = payload.adset || payload.ad_set || payload.utm_medium || payload.adset_name;
    const ad = payload.ad || payload.ad_name || payload.utm_content;
    const metaAdCode = extractMetaAdCode(text);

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
      ad,
      metaAdCode
    };
  }

  private static customToken: string | null = null;

  static setCustomToken(token: string | null) {
    this.customToken = token ? token.trim() : null;
  }

  static hasCustomToken(): boolean {
    return Boolean(this.customToken && this.customToken.trim() !== "");
  }

  static getCustomToken(): string | null {
    return this.customToken || (typeof process !== "undefined" && process.env?.FONNTE_TOKEN) || null;
  }

  /**
   * Checks Fonnte Device Info & Status via official Fonnte API
   */
  static async getDeviceInfo(customToken?: string): Promise<DeviceInfoResult> {
    const fonnteToken = (customToken && customToken.trim()) || this.getCustomToken();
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
          "Authorization": fonnteToken,
        },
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
  static async sendMessage(options: WhatsAppSendMessageOptions & { token?: string }): Promise<{ success: boolean; providerMessageId: string; error?: string }> {
    const fonnteToken = (options.token && options.token.trim()) || this.getCustomToken();
    const cleanPhone = normalizePhone(options.phone);

    if (process.env.WHATSAPP_FORCE_DISCONNECT === "true") {
      return {
        success: false,
        providerMessageId: `fail-${Date.now()}`,
        error: "Device WhatsApp Fonnte Disconnected.",
      };
    }

    if (!fonnteToken || fonnteToken.trim() === "") {
      return {
        success: false,
        providerMessageId: `fail-${Date.now()}`,
        error: "Token API Fonnte belum dikonfigurasi. Masukkan Token API Fonnte di menu Pengaturan > Integrasi WhatsApp.",
      };
    }

    try {
      const res = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        headers: {
          "Authorization": fonnteToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          target: cleanPhone,
          message: options.text,
        }),
      });

      const data = await res.json();
      if (res.ok && (data.status === true || data.status === "true")) {
        const msgId = Array.isArray(data.id) ? data.id[0] : (data.id || `fonnte-out-${Date.now()}`);
        return {
          success: true,
          providerMessageId: `fonnte-${msgId}`,
        };
      } else {
        console.warn("Fonnte API error response:", data);
        return {
          success: false,
          providerMessageId: `fail-${Date.now()}`,
          error: data.reason || data.detail || "Gagal mengirim pesan melalui Fonnte",
        };
      }
    } catch (err: any) {
      console.error("Fonnte dispatch error:", err);
      return {
        success: false,
        providerMessageId: `fail-${Date.now()}`,
        error: err.message || "Gagal menghubungi API Fonnte",
      };
    }
  }
}

/**
 * Meta WhatsApp Cloud API Provider Adapter
 */
export class MetaWhatsAppProvider {
  static normalizeWebhook(payload: any): NormalizedWebhookMessage | null {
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
        const timestamp = msg.timestamp ? new Date(parseInt(msg.timestamp) * 1000).toISOString() : new Date().toISOString();

        const metaAdCode = extractMetaAdCode(text);

        return {
          providerMessageId,
          phone,
          customerName,
          text,
          timestamp,
          deviceId: "device-1",
          provider: "meta",
          metaAdCode
        };
      }
    } catch (e) {
      console.warn("Failed to parse Meta Cloud API payload:", e);
    }
    return null;
  }

  static async getDeviceInfo(): Promise<DeviceInfoResult> {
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

  static async sendMessage(options: WhatsAppSendMessageOptions): Promise<{ success: boolean; providerMessageId: string; error?: string }> {
    const apiToken = process.env.WHATSAPP_API_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

    if (!apiToken || !phoneNumberId) {
      return {
        success: false,
        providerMessageId: `fail-${Date.now()}`,
        error: "Meta API Token dan Phone Number ID belum dikonfigurasi.",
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
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: cleanPhone,
          type: "text",
          text: { preview_url: false, body: options.text },
        }),
      });

      const data = await res.json();
      if (res.ok && data.messages?.[0]?.id) {
        return { success: true, providerMessageId: data.messages[0].id };
      }
      return { success: false, providerMessageId: `fail-${Date.now()}`, error: data.error?.message || "Meta API Error" };
    } catch (err: any) {
      return { success: false, providerMessageId: `fail-${Date.now()}`, error: err.message };
    }
  }
}

/**
 * Unified WhatsApp Provider Facade
 */
export class WhatsAppProvider {
  static getActiveProviderName(): "fonnte" | "meta" | "simulation" {
    const providerType = (process.env.WHATSAPP_PROVIDER_TYPE || "").toLowerCase();
    if (providerType === "meta") {
      return "meta";
    }
    return "fonnte"; // Default to Fonnte adapter
  }

  static normalizeWebhook(payload: any): NormalizedWebhookMessage | null {
    if (!payload) return null;

    // Check Fonnte format first
    const fonnteNormalized = FonnteWhatsAppProvider.normalizeWebhook(payload);
    if (fonnteNormalized) return fonnteNormalized;

    // Check Meta format
    const metaNormalized = MetaWhatsAppProvider.normalizeWebhook(payload);
    if (metaNormalized) return metaNormalized;

    return null;
  }

  static setFonnteToken(token: string | null) {
    FonnteWhatsAppProvider.setCustomToken(token);
  }

  static hasCustomFonnteToken(): boolean {
    return FonnteWhatsAppProvider.hasCustomToken();
  }

  static getFonnteToken(): string | null {
    return FonnteWhatsAppProvider.getCustomToken();
  }

  static async getDeviceInfo(deviceId: string = "device-1", customToken?: string): Promise<DeviceInfoResult> {
    const providerName = this.getActiveProviderName();
    if (providerName === "meta") {
      return await MetaWhatsAppProvider.getDeviceInfo();
    }
    return await FonnteWhatsAppProvider.getDeviceInfo(customToken);
  }

  static async getDeviceStatus(deviceId: string = "device-1", customToken?: string): Promise<"CONNECTED" | "DISCONNECTED" | "ERROR" | "NOT_CONFIGURED"> {
    const info = await this.getDeviceInfo(deviceId, customToken);
    return info.status;
  }

  static async sendMessage(options: WhatsAppSendMessageOptions & { token?: string }): Promise<{ success: boolean; providerMessageId: string; error?: string }> {
    const providerName = this.getActiveProviderName();
    if (providerName === "meta") {
      return await MetaWhatsAppProvider.sendMessage(options);
    }
    return await FonnteWhatsAppProvider.sendMessage(options);
  }
}
