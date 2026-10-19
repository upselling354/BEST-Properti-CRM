import { 
  Firestore, 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  query, 
  where,
  limit
} from "firebase/firestore";
import { normalizePhone, getPhoneLookupVariations } from "./phoneUtils";
import { Lead, TeamMember, FollowUpHistory } from "../types";

// In-memory caches to save Firestore read quota and provide ultra-fast webhook responses
let cachedProjects: { data: any[]; expiresAt: number } | null = null;
let cachedActiveTeamMembers: { data: TeamMember[]; expiresAt: number } | null = null;
const assignedSalesCounter = new Map<string, number>();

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
  isSimulation?: boolean;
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
  error?: string;
}

export class LeadService {
  // Concurrency lock per phone to prevent race condition when multiple webhooks arrive simultaneously
  private static inFlightPhoneLocks = new Map<string, Promise<ProcessInboundLeadResult>>();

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
    const nowIso = options.timestamp || new Date().toISOString();
    const text = options.text || "";
    const provider = options.provider || "fonnte";
    const providerMessageId = options.providerMessageId || `${provider}-${Date.now()}`;
    const deviceId = options.deviceId || "device-1";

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

    // 3. Resolve customer name
    const rawProvidedName = options.customerName ? options.customerName.trim() : "";
    const isProvidedNameValid = rawProvidedName && 
      rawProvidedName !== canonicalPhone && 
      rawProvidedName !== ("0" + canonicalPhone.slice(2)) &&
      !rawProvidedName.startsWith("Prospek WA") &&
      !rawProvidedName.startsWith("WhatsApp ");

    if (matchedLeadDoc && matchedLeadData) {
      // --- EXISTING LEAD ---
      activeLeadId = matchedLeadDoc.id;
      leadAction = "updated_existing";
      assignedSalesId = matchedLeadData.assignedSalesId || "";
      assignedSalesName = matchedLeadData.assignedSalesName || "";

      // Preserve existing valid name or update if previous was fallback
      const currentName = matchedLeadData.nama || "";
      const isCurrentNameFallback = !currentName || 
        currentName === matchedLeadData.nomorWa || 
        currentName.startsWith("WhatsApp ") || 
        currentName.startsWith("Prospek WA");

      if (isCurrentNameFallback && isProvidedNameValid) {
        finalCustomerName = rawProvidedName;
      } else {
        finalCustomerName = currentName || rawProvidedName || `WhatsApp ${canonicalPhone}`;
      }

      // Determine Lead Source & Meta Ads Attribution
      let detectedSource = "WhatsApp / Fonnte";
      const explicitSource = (options.source || "").toLowerCase();
      const explicitCampaign = options.campaign || "";
      const lowerText = text.toLowerCase();

      // Check if source was explicitly provided or text contains Meta Ads / Facebook / Instagram markers
      const isMetaAd = 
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
        lowerText.includes("sponsor");

      if (isMetaAd) {
        if (explicitSource.includes("instagram") || lowerText.includes("instagram") || lowerText.includes("ig ads") || lowerText.includes("ig promo")) {
          detectedSource = "Meta Ads Instagram";
        } else {
          detectedSource = "Meta Ads Facebook";
        }
      } else if (options.source && options.source.trim()) {
        detectedSource = options.source.trim();
      }

      // Append followUpHistory
      const existingHistory: FollowUpHistory[] = Array.isArray(matchedLeadData.followUpHistory) 
        ? [...matchedLeadData.followUpHistory] 
        : [];

      const newHistoryItem: FollowUpHistory = {
        id: `hist-wa-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        date: nowIso,
        stage: matchedLeadData.followUpStage || 1,
        note: `[Pesan WhatsApp Masuk via ${detectedSource}]: "${text}"${explicitCampaign ? ` (Campaign: ${explicitCampaign})` : ""}`,
        status: matchedLeadData.status || "Cold Leads",
        type: "whatsapp",
        performedBy: "Konsumen (WhatsApp)"
      };
      existingHistory.push(newHistoryItem);

      const updatePayload: Partial<Lead> = {
        updatedAt: nowIso,
        lastFollowUpDate: nowIso,
        followUpHistory: existingHistory
      };

      // If existing lead had generic/fallback source and new message came from Meta Ads, upgrade source
      if (isMetaAd && (!matchedLeadData.sumberLeads || matchedLeadData.sumberLeads === "WhatsApp / Fonnte" || matchedLeadData.sumberLeads === "Canvasing")) {
        updatePayload.sumberLeads = detectedSource;
      }

      if (finalCustomerName && finalCustomerName !== currentName) {
        updatePayload.nama = finalCustomerName;
      }

      await setDoc(doc(db, "leads", activeLeadId), updatePayload, { merge: true });
      console.log(`[LeadService] Successfully updated existing lead ${activeLeadId} (${finalCustomerName}) [Source: ${updatePayload.sumberLeads || matchedLeadData.sumberLeads}]`);
    } else {
      // --- NEW LEAD CREATION ---
      leadAction = "created";
      activeLeadId = `lead-fonnte-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

      if (isProvidedNameValid) {
        finalCustomerName = rawProvidedName;
      } else {
        // Check if message body contains intro phrase "nama saya [Name]"
        const introMatch = text.match(/(?:nama saya|saya|nama ku|namaku|dengan)\s+([A-Za-z\s]{3,25})/i);
        if (introMatch && introMatch[1]) {
          finalCustomerName = introMatch[1].trim().split(/\s+/).slice(0, 3).join(" ");
        } else {
          finalCustomerName = `WhatsApp ${canonicalPhone}`;
        }
      }

      // Determine Lead Source & Meta Ads Attribution for New Lead
      const isSimulatedLead = !!options.isSimulation || options.deviceId === "test-simulasi-ui";
      let detectedSource = isSimulatedLead ? "Simulasi Webhook (Uji Diagnostik)" : "WhatsApp / Fonnte";
      const explicitSource = (options.source || "").toLowerCase();
      const explicitCampaign = options.campaign || "";
      const lowerText = text.toLowerCase();

      const isMetaAd = !isSimulatedLead && (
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

      // Build descriptive notes with campaign details if present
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

      // Detect project from incoming text (uses 10-minute cache to preserve Firestore quota)
      let detectedProject = "";
      let detectedUnit = "";
      try {
        let projectsList = cachedProjects && cachedProjects.expiresAt > Date.now() ? cachedProjects.data : null;
        if (!projectsList) {
          const projDocs = await getDocs(collection(db, "projects"));
          projectsList = projDocs.docs.map(d => d.data());
          cachedProjects = { data: projectsList, expiresAt: Date.now() + 10 * 60 * 1000 };
        }
        if (projectsList.length > 0) {
          const lowerText = text.toLowerCase();
          for (const pData of projectsList) {
            const projNameLower = (pData.name || "").toLowerCase();
            const projWords = projNameLower.split(/[\s,.-]+/).filter((w: string) => w.length >= 4 && !["townhouse", "residence", "cluster", "perumahan"].includes(w));
            
            const isMatch = projNameLower && (lowerText.includes(projNameLower) || projWords.some((w: string) => lowerText.includes(w)));
            if (isMatch) {
              detectedProject = pData.name;
              if (Array.isArray(pData.typeUnits) && pData.typeUnits.length > 0) {
                // Check if specific unit is mentioned
                for (const u of pData.typeUnits) {
                  if (typeof u === "string" && lowerText.includes(u.toLowerCase())) {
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
          // If still not detected and there is only 1 primary project in CRM, set to that primary project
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

      // Least-Leads Sales Assignment
      const assignment = await this.assignSalesByLeastLeads(db);
      assignedSalesId = assignment.id;
      assignedSalesName = assignment.name;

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
        isSimulation: isSimulatedLead,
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
      console.log(`[LeadService] Successfully created new lead ${activeLeadId} ('${finalCustomerName}') [Source: ${detectedSource}] assigned to ${assignedSalesName}`);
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
      messageId: newMsgId
    };
  }

  /**
   * Deterministic Least-Leads assignment for active Sales/CS team members
   */
  private static async assignSalesByLeastLeads(
    db: Firestore
  ): Promise<{ id: string; name: string }> {
    const fallback = { id: "user-2", name: "Adit Nugroho" };

    try {
      let activeMembers = cachedActiveTeamMembers && cachedActiveTeamMembers.expiresAt > Date.now()
        ? cachedActiveTeamMembers.data
        : null;

      if (!activeMembers) {
        const teamDocs = await getDocs(collection(db, "team_members"));
        if (!teamDocs.empty) {
          activeMembers = teamDocs.docs
            .map(d => ({ id: d.id, ...d.data() } as TeamMember))
            .filter(m => (m.role === "Sales" || m.role === "CS") && m.status !== "inactive" && !m.isDeleted);
          cachedActiveTeamMembers = { data: activeMembers, expiresAt: Date.now() + 5 * 60 * 1000 };
        }
      }

      if (!activeMembers || activeMembers.length === 0) return fallback;

      // Deterministic sort by ID first to ensure tie-breaks are strictly consistent
      activeMembers.sort((a, b) => a.id.localeCompare(b.id));

      let minCount = Infinity;
      let selectedMember = activeMembers[0];

      for (const member of activeMembers) {
        const count = assignedSalesCounter.get(member.id) || 0;
        if (count < minCount) {
          minCount = count;
          selectedMember = member;
        }
      }

      assignedSalesCounter.set(selectedMember.id, (assignedSalesCounter.get(selectedMember.id) || 0) + 1);

      return {
        id: selectedMember.id,
        name: selectedMember.name
      };
    } catch (err) {
      console.warn("[LeadService] Error in assignSalesByLeastLeads, using fallback:", err);
      return fallback;
    }
  }
}
