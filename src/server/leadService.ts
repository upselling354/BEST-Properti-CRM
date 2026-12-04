import { 
  Firestore, 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  runTransaction,
  query, 
  where,
  limit
} from "firebase/firestore";
import { normalizePhone, getPhoneLookupVariations } from "./phoneUtils";
import { Lead, TeamMember, FollowUpHistory } from "../types";
import {
  extractMetaAdCode,
  mergeMetaAdAttribution,
  isGenericUpgradeableLeadSource,
  isMetaCtwaDefaultGreeting
} from "../utils/metaAdAttribution";

// Legacy dummy/deleted IDs excluded globally to stay 100% synced with frontend CRMContext
export const LEGACY_EXCLUDED_MEMBER_IDS = new Set([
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

export interface SalesNotifyLog {
  success: boolean;
  salesName: string;
  targetPhone: string;
  leadName: string;
  timestamp: string;
  error?: string | null;
  providerMessageId?: string;
}

export interface SalesRotatorConfig {
  autoRotateEnabled: boolean;
  includeRoles: string[];
  excludedMemberIds: string[];
  notifySalesViaWhatsApp: boolean;
  fallbackSalesId?: string;
  lastAssignedSalesId?: string;
  lastAssignedSalesName?: string;
  lastAssignedAt?: string;
  assignmentCounts?: Record<string, number>;
  totalRotated?: number;
  updatedAt?: string;
  lastSalesNotify?: SalesNotifyLog | null;
}

export const DEFAULT_ROTATOR_CONFIG: SalesRotatorConfig = {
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

// In-memory caches to save Firestore read quota and provide ultra-fast webhook responses
let cachedProjects: { data: any[]; expiresAt: number } | null = null;
let cachedActiveTeamMembers: { data: TeamMember[]; expiresAt: number } | null = null;
let memoryLastAssignedId = "";

export interface ProcessInboundLeadOptions {
  phone: string;
  customerName?: string;
  text: string;
  providerMessageId?: string;
  timestamp?: string;
  deviceId?: string;
  provider?: "fonnte" | "meta";
  source?: string;
  campaign?: string;
  adset?: string;
  ad?: string;
  metaAdCode?: string | null;
  isSimulation?: boolean;
  reInquirySessionHours?: number;
  onNewLeadAssigned?: (payload: {
    lead: Lead;
    salesMember: TeamMember | null;
    notifySalesViaWhatsApp: boolean;
  }) => Promise<void>;
  onExistingLeadReInquiry?: (payload: {
    lead: Lead;
    inboundCount: number;
    detectedSource: string;
    text: string;
  }) => Promise<void>;
}

export interface ProcessInboundLeadResult {
  success: boolean;
  duplicate?: boolean;
  leadAction: "created" | "updated_existing" | "none";
  leadId: string;
  leadName: string;
  phone: string;
  assignedSalesId: string;
  assignedSalesName: string;
  conversationId: string;
  messageId: string;
  isReInquirySession?: boolean;
  inboundCount?: number;
  lastInboundAt?: string;
  detectedSource?: string;
  metaAdCode?: string | null;
  error?: string;
}

export class LeadService {
  // Concurrency lock per phone to prevent race condition when multiple webhooks arrive simultaneously
  private static inFlightPhoneLocks = new Map<string, Promise<ProcessInboundLeadResult>>();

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
  static async getActiveTeamMembers(db: Firestore): Promise<TeamMember[]> {
    if (cachedActiveTeamMembers && cachedActiveTeamMembers.expiresAt > Date.now()) {
      return cachedActiveTeamMembers.data;
    }

    const teamDocs = await getDocs(collection(db, "team_members"));
    const seenNames = new Set<string>();
    const filtered: TeamMember[] = [];

    teamDocs.docs.forEach((d) => {
      const m = { id: d.id, ...d.data() } as TeamMember;
      if (!m || !m.id || m.isDeleted || m.status === "inactive") return;
      if (LEGACY_EXCLUDED_MEMBER_IDS.has(m.id)) return;
      const nameKey = (m.name || "").trim().toLowerCase();
      if (!nameKey || seenNames.has(nameKey)) return;
      seenNames.add(nameKey);
      filtered.push(m);
    });

    // Deterministic order: earliest createdAt first, tie-break by id
    filtered.sort((a, b) => {
      const ca = a.createdAt || "";
      const cb = b.createdAt || "";
      if (ca && cb && ca !== cb) return ca.localeCompare(cb);
      return a.id.localeCompare(b.id);
    });

    cachedActiveTeamMembers = {
      data: filtered,
      expiresAt: Date.now() + 60 * 1000 // 1-minute cache for fast consistency
    };

    return filtered;
  }

  /**
   * Load projects list with 10-minute in-memory TTL cache to minimize Firestore reads on webhooks
   */
  static async getProjects(db: Firestore): Promise<any[]> {
    if (cachedProjects && cachedProjects.expiresAt > Date.now()) {
      return cachedProjects.data;
    }

    const projDocs = await getDocs(collection(db, "projects"));
    const projectsList = projDocs.docs.map((d) => ({ id: d.id, ...d.data() }));
    cachedProjects = {
      data: projectsList,
      expiresAt: Date.now() + 10 * 60 * 1000,
    };

    return projectsList;
  }

  /**
   * Read persisted rotator config & state from Firestore
   */
  static async getRotatorConfig(db: Firestore): Promise<SalesRotatorConfig> {
    try {
      const snap = await getDoc(doc(db, "settings", "sales_rotator_config"));
      if (snap.exists()) {
        const data = snap.data() as Partial<SalesRotatorConfig>;
        return {
          ...DEFAULT_ROTATOR_CONFIG,
          ...data,
          includeRoles: Array.isArray(data.includeRoles) && data.includeRoles.length > 0
            ? data.includeRoles
            : ["Sales"],
          excludedMemberIds: Array.isArray(data.excludedMemberIds) ? data.excludedMemberIds : [],
          assignmentCounts: data.assignmentCounts && typeof data.assignmentCounts === "object"
            ? data.assignmentCounts
            : {}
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
  static async saveRotatorConfig(
    db: Firestore,
    updates: Partial<SalesRotatorConfig> & { resetCounts?: boolean }
  ): Promise<SalesRotatorConfig> {
    const current = await this.getRotatorConfig(db);
    const nextConfig: SalesRotatorConfig = {
      ...current,
      autoRotateEnabled: updates.autoRotateEnabled !== undefined ? Boolean(updates.autoRotateEnabled) : current.autoRotateEnabled,
      includeRoles: Array.isArray(updates.includeRoles) && updates.includeRoles.length > 0 ? updates.includeRoles : current.includeRoles,
      excludedMemberIds: Array.isArray(updates.excludedMemberIds) ? updates.excludedMemberIds : current.excludedMemberIds,
      notifySalesViaWhatsApp: updates.notifySalesViaWhatsApp !== undefined ? Boolean(updates.notifySalesViaWhatsApp) : current.notifySalesViaWhatsApp,
      fallbackSalesId: updates.fallbackSalesId !== undefined ? updates.fallbackSalesId : current.fallbackSalesId,
      assignmentCounts: updates.resetCounts ? {} : (updates.assignmentCounts || current.assignmentCounts || {}),
      totalRotated: updates.resetCounts ? 0 : (current.totalRotated || 0),
      lastAssignedSalesId: updates.resetCounts ? "" : (updates.lastAssignedSalesId !== undefined ? updates.lastAssignedSalesId : current.lastAssignedSalesId),
      lastAssignedSalesName: updates.resetCounts ? "" : (updates.lastAssignedSalesName !== undefined ? updates.lastAssignedSalesName : current.lastAssignedSalesName),
      updatedAt: new Date().toISOString()
    };

    if (updates.resetCounts) {
      memoryLastAssignedId = "";
    }

    await setDoc(doc(db, "settings", "sales_rotator_config"), nextConfig, { merge: true });
    this.invalidateCache();
    return nextConfig;
  }

  /**
   * Resolve ordered list of eligible sales members based on config
   */
  static filterEligibleSales(allActiveMembers: TeamMember[], config: SalesRotatorConfig): TeamMember[] {
    const allowedRoles = config.includeRoles && config.includeRoles.length > 0 ? config.includeRoles : ["Sales"];
    const excludedSet = new Set(config.excludedMemberIds || []);

    // Primary pool: active members matching allowed roles (default: Sales)
    let rolePool = allActiveMembers.filter((m) => allowedRoles.includes(m.role));

    // Fallback to CS if no Sales exist in DB
    if (rolePool.length === 0) {
      rolePool = allActiveMembers.filter((m) => m.role === "Sales" || m.role === "CS");
    }
    // Ultimate fallback: any active member (e.g. Admin)
    if (rolePool.length === 0) {
      rolePool = allActiveMembers;
    }

    // Apply user-configured exclusions (paused/leave) unless everyone is excluded
    const activeRotatorPool = rolePool.filter((m) => !excludedSet.has(m.id));
    return activeRotatorPool.length > 0 ? activeRotatorPool : rolePool;
  }

  /**
   * Main entry point for processing inbound WhatsApp/Fonnte leads
   */
  static async processInboundWhatsApp(
    db: Firestore,
    options: ProcessInboundLeadOptions
  ): Promise<ProcessInboundLeadResult> {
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

    // Check if there is an in-flight operation for the exact same phone number
    const existingLock = this.inFlightPhoneLocks.get(canonicalPhone);
    if (existingLock) {
      console.log(`[LeadService] Awaiting in-flight lead processing for phone ${canonicalPhone}...`);
      try {
        await existingLock;
      } catch (e) {
        // Continue processing even if previous lock failed
      }
    }

    const executionPromise = this.executeProcessInbound(db, canonicalPhone, options);
    this.inFlightPhoneLocks.set(canonicalPhone, executionPromise);

    try {
      const result = await executionPromise;
      return result;
    } finally {
      this.inFlightPhoneLocks.delete(canonicalPhone);
    }
  }

  private static async executeProcessInbound(
    db: Firestore,
    canonicalPhone: string,
    options: ProcessInboundLeadOptions
  ): Promise<ProcessInboundLeadResult> {
    const rawTs = options.timestamp as any;
    let nowIso: string;
    if (typeof rawTs === "number" && Number.isFinite(rawTs)) {
      const ms = rawTs < 1_000_000_000_000 ? rawTs * 1000 : rawTs;
      const d = new Date(ms);
      nowIso = isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
    } else if (typeof rawTs === "string" && /^\d{9,15}$/.test(rawTs.trim())) {
      const num = Number(rawTs.trim());
      const ms = num < 1_000_000_000_000 ? num * 1000 : num;
      const d = new Date(ms);
      nowIso = isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
    } else if (rawTs) {
      const d = new Date(rawTs);
      nowIso = isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
    } else {
      nowIso = new Date().toISOString();
    }
    const text = options.text || "";
    const provider = options.provider || "fonnte";
    const providerMessageId = options.providerMessageId || `${provider}-${Date.now()}`;
    const deviceId = options.deviceId || "device-1";
    const detectedMetaAdCode =
      extractMetaAdCode(text) ||
      (options.metaAdCode && typeof options.metaAdCode === "string" && options.metaAdCode.trim()
        ? options.metaAdCode.trim().toUpperCase()
        : null);

    // 1. Check duplicate message in chat_messages collection (Idempotency)
    try {
      const msgRef = collection(db, "chat_messages");
      const existingMsgQuery = query(msgRef, where("providerMessageId", "==", providerMessageId));
      const existingMsgDocs = await getDocs(existingMsgQuery);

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
    } catch (msgCheckErr: any) {
      console.warn("[LeadService] Firestore message check warning:", msgCheckErr?.message || msgCheckErr);
    }

    // 2. Search for existing lead in 'leads' collection
    let matchedLeadDoc: any = null;
    let matchedLeadData: Lead | null = null;

    try {
      const leadsRef = collection(db, "leads");
      const variations = getPhoneLookupVariations(canonicalPhone);

      // Primary check: canonical phone (628...) with limit(1)
      const q1 = query(leadsRef, where("nomorWa", "==", canonicalPhone), limit(1));
      const res1 = await getDocs(q1);
      if (!res1.empty) {
        matchedLeadDoc = res1.docs[0];
        matchedLeadData = matchedLeadDoc.data() as Lead;
      } else {
        // Check variations (08..., +628...) with limit(1)
        for (const variation of variations) {
          if (variation === canonicalPhone) continue;
          const qVar = query(leadsRef, where("nomorWa", "==", variation), limit(1));
          const resVar = await getDocs(qVar);
          if (!resVar.empty) {
            matchedLeadDoc = resVar.docs[0];
            matchedLeadData = matchedLeadDoc.data() as Lead;
            break;
          }
        }
      }
    } catch (leadFindErr: any) {
      console.warn("[LeadService] Notice searching existing lead:", leadFindErr?.message || leadFindErr);
    }

    let activeLeadId = "";
    let finalCustomerName = "";
    let leadAction: "created" | "updated_existing" = "created";
    let assignedSalesId = "";
    let assignedSalesName = "";
    let isReInquirySession = false;
    let resolvedInboundCount = 1;
    let resolvedDetectedSource = "WhatsApp / Fonnte";

    // 3. Resolve customer name (reject blank, phone duplicates, fallback prefixes, and symbol-only names like "~")
    const hasAlphanumeric = (val: string) => /[A-Za-z0-9]/.test(val);
    const isFallbackLabel = (val: string) =>
      !val ||
      !hasAlphanumeric(val) ||
      val === canonicalPhone ||
      val === ("0" + canonicalPhone.slice(2)) ||
      val.startsWith("Prospek WA") ||
      val.startsWith("WhatsApp ");

    const rawProvidedName = options.customerName ? options.customerName.trim() : "";
    const isProvidedNameValid = Boolean(rawProvidedName && !isFallbackLabel(rawProvidedName));

    if (matchedLeadDoc && matchedLeadData) {
      // --- EXISTING LEAD ---
      activeLeadId = matchedLeadDoc.id;
      leadAction = "updated_existing";
      assignedSalesId = matchedLeadData.assignedSalesId || "";
      assignedSalesName = matchedLeadData.assignedSalesName || "";

      // Preserve existing valid name or update if previous was fallback
      const currentName = (matchedLeadData.nama || "").trim();
      const isCurrentNameFallback = !currentName || isFallbackLabel(currentName) || currentName === matchedLeadData.nomorWa;

      if (isCurrentNameFallback && isProvidedNameValid) {
        finalCustomerName = rawProvidedName;
      } else {
        finalCustomerName = (!isFallbackLabel(currentName) ? currentName : "") || (isProvidedNameValid ? rawProvidedName : "") || `Prospek WA (+${canonicalPhone})`;
      }

      const isSimulatedLead = !!options.isSimulation || options.deviceId === "test-simulasi-ui";
      const activeMetaCode = !isSimulatedLead ? detectedMetaAdCode : null;

      // Determine Lead Source & Meta Ads Attribution
      let detectedSource = "WhatsApp / Fonnte";
      const explicitSource = (options.source || "").toLowerCase();
      const explicitCampaign = options.campaign || "";
      const lowerText = text.toLowerCase();

      const isMetaAd = !isSimulatedLead && (
        Boolean(activeMetaCode) ||
        isMetaCtwaDefaultGreeting(text) ||
        explicitSource.includes("meta") ||
        explicitSource.includes("facebook") ||
        explicitSource.includes("instagram") ||
        lowerText.includes("iklan") ||
        lowerText.includes("facebook") ||
        lowerText.includes("fb ads") ||
        lowerText.includes("fb ad") ||
        lowerText.includes("instagram") ||
        lowerText.includes("ig ads") ||
        lowerText.includes("meta ads") ||
        lowerText.includes("fb.me") ||
        lowerText.includes("fbclid") ||
        lowerText.includes("sponsor")
      );

      if (isMetaAd) {
        if (explicitSource.includes("instagram") || lowerText.includes("instagram") || lowerText.includes("ig ads") || lowerText.includes("ig promo")) {
          detectedSource = "Meta Ads Instagram";
        } else {
          detectedSource = "Meta Ads Facebook";
        }
      } else if (options.source && options.source.trim()) {
        detectedSource = options.source.trim();
      }
      const sessionWindowHours = Math.max(1, Math.min(720, Number(options.reInquirySessionHours) || 24));
      const sessionWindowMs = sessionWindowHours * 3_600_000;
      const nowMs = Date.parse(nowIso) || Date.now();
      const prevInboundIso = matchedLeadData.lastInboundAt || matchedLeadData.createdAt || "";
      const prevInboundMs = prevInboundIso ? Date.parse(prevInboundIso) : 0;
      isReInquirySession = !Number.isFinite(prevInboundMs) || prevInboundMs <= 0 || (nowMs - prevInboundMs) >= sessionWindowMs;

      const prevCount = Number.isFinite(Number(matchedLeadData.inboundCount)) && Number(matchedLeadData.inboundCount) >= 1
        ? Math.floor(Number(matchedLeadData.inboundCount))
        : 1;
      resolvedInboundCount = isReInquirySession ? prevCount + 1 : prevCount;
      resolvedDetectedSource = detectedSource;

      const existingHistory: FollowUpHistory[] = Array.isArray(matchedLeadData.followUpHistory) 
        ? [...matchedLeadData.followUpHistory] 
        : [];

      const historyPrefix = isReInquirySession
        ? `[🔁 Masuk Kembali ke-${resolvedInboundCount}x via ${detectedSource}]`
        : `[Pesan WhatsApp Masuk via ${detectedSource}]`;

      const newHistoryItem: FollowUpHistory = {
        id: `hist-wa-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        date: nowIso,
        stage: matchedLeadData.followUpStage || 1,
        note: `${historyPrefix}: "${text}"${explicitCampaign ? ` (Campaign: ${explicitCampaign})` : ""}`,
        status: matchedLeadData.status || "Cold Leads",
        type: "whatsapp",
        performedBy: "Konsumen (WhatsApp)"
      };
      existingHistory.push(newHistoryItem);

      const updatePayload: Partial<Lead> = {
        updatedAt: nowIso,
        lastFollowUpDate: nowIso,
        lastInboundAt: nowIso,
        inboundCount: resolvedInboundCount,
        lastInboundSource: detectedSource,
        followUpHistory: existingHistory
      };

      // Only upgrade generic/placeholder source; preserve already-specific valid sources
      if (isMetaAd && isGenericUpgradeableLeadSource(matchedLeadData.sumberLeads)) {
        updatePayload.sumberLeads = detectedSource;
      }

      // Dynamic Meta Ads attribution update: preserve first-touch metaAdCode, update last-touch & deduplicated history
      if (activeMetaCode) {
        const mergedMeta = mergeMetaAdAttribution(matchedLeadData, [
          {
            code: activeMetaCode,
            detectedAt: nowIso,
            providerMessageId,
            messageText: text
          }
        ]);
        if (mergedMeta.fields) {
          updatePayload.metaAdCode = mergedMeta.fields.metaAdCode;
          updatePayload.latestMetaAdCode = mergedMeta.fields.latestMetaAdCode;
          updatePayload.metaAdHistory = mergedMeta.fields.metaAdHistory;
          updatePayload.metaAdFirstSeenAt = mergedMeta.fields.metaAdFirstSeenAt;
          updatePayload.metaAdLastSeenAt = mergedMeta.fields.metaAdLastSeenAt;
        }
      }

      if (finalCustomerName && finalCustomerName !== currentName) {
        updatePayload.nama = finalCustomerName;
      }

      await setDoc(doc(db, "leads", activeLeadId), updatePayload, { merge: true });
      console.log(
        `[LeadService] Successfully updated existing lead ${activeLeadId} (${finalCustomerName}) [Source: ${updatePayload.sumberLeads || matchedLeadData.sumberLeads}] [InboundCount: ${resolvedInboundCount}x, NewSession: ${isReInquirySession}]`
      );

      // Notify Sales PIC when an existing lead returns in a new session (non-blocking / safe)
      if (!isSimulatedLead && isReInquirySession && options.onExistingLeadReInquiry) {
        try {
          const mergedLead: Lead = {
            ...matchedLeadData,
            id: activeLeadId,
            ...updatePayload,
            nama: finalCustomerName || matchedLeadData.nama,
            nomorWa: canonicalPhone,
          };
          await options.onExistingLeadReInquiry({
            lead: mergedLead,
            inboundCount: resolvedInboundCount,
            detectedSource,
            text,
          });
        } catch (reInquiryErr) {
          console.warn("[LeadService] Existing lead re-inquiry callback notice:", reInquiryErr);
        }
      }
    } else {
      // --- NEW LEAD CREATION ---
      leadAction = "created";
      activeLeadId = `lead-fonnte-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

      if (isProvidedNameValid) {
        finalCustomerName = rawProvidedName;
      } else {
        // Only match explicit introduction phrases ("nama saya Budi", "namaku Andi"), never loose "saya ..." sentences
        const introMatch = text.match(/\b(?:nama\s+saya|namaku|nama\s+ku|perkenalkan\s+saya)\s+(?:adalah\s+)?([A-Za-z][A-Za-z\s]{1,24})/i);
        const adStopWords = new Set(["dapat", "info", "iklan", "promo", "pricelist", "simulasi", "kpr", "admin", "halo", "hai", "mau", "minta", "tanya", "boleh", "perumahan", "rumah", "cluster", "facebook", "instagram"]);
        const candidateExtracted = introMatch?.[1]
          ? introMatch[1].trim().split(/\s+/).slice(0, 3)
          : [];
        const firstWordValid = candidateExtracted.length > 0 && !adStopWords.has(candidateExtracted[0].toLowerCase()) && candidateExtracted[0].length >= 2;
        if (firstWordValid) {
          finalCustomerName = candidateExtracted.join(" ");
        } else {
          finalCustomerName = `Prospek WA (+${canonicalPhone})`;
        }
      }

      const isSimulatedLead = !!options.isSimulation || options.deviceId === "test-simulasi-ui";
      const activeMetaCode = !isSimulatedLead ? detectedMetaAdCode : null;
      let detectedSource = isSimulatedLead ? "Simulasi Webhook (Uji Diagnostik)" : "WhatsApp / Fonnte";
      const explicitSource = (options.source || "").toLowerCase();
      const explicitCampaign = options.campaign || "";
      const lowerText = text.toLowerCase();

      const isMetaAd = !isSimulatedLead && (
        Boolean(activeMetaCode) ||
        isMetaCtwaDefaultGreeting(text) ||
        explicitSource.includes("meta") ||
        explicitSource.includes("facebook") ||
        explicitSource.includes("instagram") ||
        lowerText.includes("iklan") ||
        lowerText.includes("facebook") ||
        lowerText.includes("fb ads") ||
        lowerText.includes("fb ad") ||
        lowerText.includes("instagram") ||
        lowerText.includes("ig ads") ||
        lowerText.includes("meta ads") ||
        lowerText.includes("fb.me") ||
        lowerText.includes("fbclid") ||
        lowerText.includes("sponsor")
      );

      if (isMetaAd) {
        if (explicitSource.includes("instagram") || lowerText.includes("instagram") || lowerText.includes("ig ads") || lowerText.includes("ig promo")) {
          detectedSource = "Meta Ads Instagram";
        } else {
          detectedSource = "Meta Ads Facebook";
        }
      } else if (!isSimulatedLead && options.source && options.source.trim()) {
        detectedSource = options.source.trim();
      }

      let leadNotes = isSimulatedLead
        ? `[SIMULASI UJI DIAGNOSTIK]: "${text}" (Dibuat otomatis dari tombol uji diagnostik webhook)`
        : `[Lead Otomatis Masuk via ${detectedSource}]: "${text}"`;
      if (explicitCampaign) {
        leadNotes += ` | Campaign: ${explicitCampaign}`;
      }
      if (options.adset) {
        leadNotes += ` | AdSet: ${options.adset}`;
      }
      if (options.ad) {
        leadNotes += ` | Ad: ${options.ad}`;
      }

      // Detect project from incoming text
      let detectedProject = "";
      let detectedUnit = "";
      try {
        const projectsList = await this.getProjects(db);
        if (projectsList.length > 0) {
          const lowerProjText = text.toLowerCase();
          for (const pData of projectsList) {
            const projNameLower = (pData.name || "").toLowerCase();
            const projWords = projNameLower.split(/[\s,.-]+/).filter((w: string) => w.length >= 4 && !["townhouse", "residence", "cluster", "perumahan"].includes(w));
            
            const isMatch = projNameLower && (lowerProjText.includes(projNameLower) || projWords.some((w: string) => lowerProjText.includes(w)));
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

      // Persistent Atomic Round-Robin Sales Assignment
      const assignment = await this.assignSalesRoundRobin(db, isSimulatedLead);
      assignedSalesId = assignment.id;
      assignedSalesName = assignment.name;

      resolvedInboundCount = 1;
      resolvedDetectedSource = detectedSource;

      const initialMetaAttr = activeMetaCode
        ? mergeMetaAdAttribution(null, [
            {
              code: activeMetaCode,
              detectedAt: nowIso,
              providerMessageId,
              messageText: text
            }
          ])
        : null;

      const newLead: Lead = {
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
        lastInboundAt: nowIso,
        inboundCount: 1,
        lastInboundSource: detectedSource,
        isSimulation: isSimulatedLead,
        ...(initialMetaAttr?.fields ? initialMetaAttr.fields : {}),
        followUpHistory: [
          {
            id: `hist-wa-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            date: nowIso,
            stage: 1,
            note: `[Pesan WhatsApp Masuk via ${detectedSource}]: "${text}"`,
            status: "Cold Leads",
            type: "whatsapp",
            performedBy: "Konsumen (WhatsApp)"
          }
        ]
      };

      await setDoc(doc(db, "leads", activeLeadId), newLead);
      console.log(`[LeadService] Successfully created new lead ${activeLeadId} ('${finalCustomerName}') [Source: ${detectedSource}${activeMetaCode ? `, MetaCode: ${activeMetaCode}` : ""}] assigned to ${assignedSalesName}`);

      // Optional Sales Notification Callback (non-blocking / safe)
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

    // 4. Update or create Chat Conversation (chat_conversations)
    const conversationId = `conv-${canonicalPhone}`;
    const newMsgId = `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    try {
      const convDocRef = doc(db, "chat_conversations", conversationId);
      const convSnap = await getDoc(convDocRef);

      let currentUnread = 0;
      if (convSnap.exists()) {
        const convData = convSnap.data();
        currentUnread = convData.unreadCount || 0;
        await setDoc(convDocRef, {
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
        await setDoc(convDocRef, {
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

      // 5. Store inbound chat message (chat_messages)
      const chatMsgDoc = {
        id: newMsgId,
        conversationId,
        providerMessageId,
        direction: "inbound" as const,
        text,
        status: "received" as const,
        senderName: finalCustomerName,
        createdAt: nowIso
      };
      await setDoc(doc(db, "chat_messages", newMsgId), chatMsgDoc);
    } catch (chatErr) {
      console.warn("[LeadService] Chat conversation persistence warning:", chatErr);
    }

    // 6. Record User Activity Log
    try {
      const logId = `log-wa-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      await setDoc(doc(db, "user_activity_logs", logId), {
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
      // Non-fatal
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
      messageId: newMsgId,
      isReInquirySession,
      inboundCount: resolvedInboundCount,
      lastInboundAt: nowIso,
      detectedSource: resolvedDetectedSource,
      metaAdCode: detectedMetaAdCode
    };
  }

  /**
   * Persistent & Atomic Cyclic Round-Robin assignment for active Sales members.
   * Survives server restarts and serverless cold starts cleanly via Firestore 'settings/sales_rotator_config'.
   */
  static async assignSalesRoundRobin(
    db: Firestore,
    isSimulation: boolean = false
  ): Promise<{ id: string; name: string; member: TeamMember | null; notifySalesViaWhatsApp: boolean }> {
    const fallback = { id: "member-1782178406363", name: "Wanda", member: null as TeamMember | null, notifySalesViaWhatsApp: false };

    try {
      const allActiveMembers = await this.getActiveTeamMembers(db);
      if (allActiveMembers.length === 0) return fallback;

      const rotatorDocRef = doc(db, "settings", "sales_rotator_config");

      // Atomic Firestore transaction ensures two concurrent webhooks never receive the exact same sales turn
      const txResult = await runTransaction(db, async (tx) => {
        const snap = await tx.get(rotatorDocRef);
        const rawConfig = snap.exists() ? (snap.data() as Partial<SalesRotatorConfig>) : {};
        const config: SalesRotatorConfig = {
          ...DEFAULT_ROTATOR_CONFIG,
          ...rawConfig,
          includeRoles: Array.isArray(rawConfig.includeRoles) && rawConfig.includeRoles.length > 0
            ? rawConfig.includeRoles
            : ["Sales"],
          excludedMemberIds: Array.isArray(rawConfig.excludedMemberIds) ? rawConfig.excludedMemberIds : [],
          assignmentCounts: rawConfig.assignmentCounts && typeof rawConfig.assignmentCounts === "object"
            ? { ...rawConfig.assignmentCounts }
            : {}
        };

        const eligible = this.filterEligibleSales(allActiveMembers, config);
        if (eligible.length === 0) {
          return { selected: null as TeamMember | null, notify: false };
        }

        let selectedMember: TeamMember = eligible[0];

        if (!config.autoRotateEnabled) {
          // Rotator disabled -> assign to configured fallback PIC or first active sales
          const explicitFallback = config.fallbackSalesId
            ? allActiveMembers.find((m) => m.id === config.fallbackSalesId)
            : null;
          selectedMember = explicitFallback || eligible[0];
        } else {
          // Strict Cyclic Round-Robin based on lastAssignedSalesId
          const lastId = config.lastAssignedSalesId || memoryLastAssignedId || "";
          const lastIdx = lastId ? eligible.findIndex((m) => m.id === lastId) : -1;
          const nextIdx = lastIdx >= 0 ? (lastIdx + 1) % eligible.length : 0;
          selectedMember = eligible[nextIdx];
        }

        memoryLastAssignedId = selectedMember.id;

        if (!isSimulation) {
          const counts = config.assignmentCounts || {};
          counts[selectedMember.id] = (counts[selectedMember.id] || 0) + 1;

          tx.set(
            rotatorDocRef,
            {
              ...config,
              lastAssignedSalesId: selectedMember.id,
              lastAssignedSalesName: selectedMember.name,
              lastAssignedAt: new Date().toISOString(),
              assignmentCounts: counts,
              totalRotated: (config.totalRotated || 0) + 1,
              updatedAt: new Date().toISOString()
            },
            { merge: true }
          );
        } else {
          // Even during simulation, advance cursor in Firestore so admins can verify fair sequential rotation
          tx.set(
            rotatorDocRef,
            {
              ...config,
              lastAssignedSalesId: selectedMember.id,
              lastAssignedSalesName: selectedMember.name,
              lastAssignedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            },
            { merge: true }
          );
        }

        return {
          selected: selectedMember,
          notify: Boolean(config.notifySalesViaWhatsApp)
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
      // Graceful non-transactional fallback so webhooks are never dropped
      try {
        const allActiveMembers = await this.getActiveTeamMembers(db);
        const config = await this.getRotatorConfig(db);
        const eligible = this.filterEligibleSales(allActiveMembers, config);
        if (eligible.length > 0) {
          const lastId = config.lastAssignedSalesId || memoryLastAssignedId || "";
          const lastIdx = lastId ? eligible.findIndex((m) => m.id === lastId) : -1;
          const nextIdx = lastIdx >= 0 ? (lastIdx + 1) % eligible.length : 0;
          const chosen = eligible[nextIdx];
          memoryLastAssignedId = chosen.id;
          return {
            id: chosen.id,
            name: chosen.name,
            member: chosen,
            notifySalesViaWhatsApp: Boolean(config.notifySalesViaWhatsApp)
          };
        }
      } catch {}
      return fallback;
    }
  }
}
