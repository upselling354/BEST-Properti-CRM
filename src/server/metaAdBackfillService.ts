import { Firestore, collection, doc, getDocs, setDoc, writeBatch } from "firebase/firestore";
import { Lead } from "../types";
import { normalizePhone } from "./phoneUtils";
import {
  extractMetaAdCode,
  isGenericUpgradeableLeadSource,
  mergeMetaAdAttribution,
  MergeMetaAdInput,
  parseAnyTimestampMs,
} from "../utils/metaAdAttribution";

export interface BackfillLeadPreview {
  leadId: string;
  nama: string;
  nomorWa: string;
  previousSumberLeads: string;
  nextSumberLeads: string;
  metaAdCode: string;
  latestMetaAdCode: string;
  historyCount: number;
  sourcesMatched: string[];
  willUpdateSource: boolean;
}

export interface BackfillSkippedItem {
  origin: "chat_messages" | "chat_conversations";
  documentId: string;
  conversationId: string;
  phone: string;
  detectedCode: string;
  reason: string;
}

export interface MetaAdBackfillResult {
  mode: "dry_run" | "executed";
  executedAt: string;
  scanned: {
    leads: number;
    chatConversations: number;
    chatMessages: number;
  };
  detectedLeadsCount: number;
  leadsToUpdateCount: number;
  updatedLeadsCount: number;
  alreadyUpToDateCount: number;
  skippedUnmatchedCount: number;
  codeCounts: Record<string, number>;
  preview: BackfillLeadPreview[];
  previewTruncated?: boolean;
  skippedUnmatched: BackfillSkippedItem[];
  skippedTruncated?: boolean;
  errors: string[];
}

export interface RawChatConversationDoc {
  id: string;
  phone?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  updatedAt?: string;
  createdAt?: string;
}

export interface RawChatMessageDoc {
  id: string;
  conversationId?: string;
  providerMessageId?: string;
  direction?: string;
  text?: string;
  createdAt?: string;
}

/**
 * Pure, testable historical attribution scanner & planner.
 * Never mutates createdAt, status, assignedSales, catatan, or followUpHistory.
 */
export function planMetaAdBackfill(params: {
  leads: Lead[];
  conversations: RawChatConversationDoc[];
  messages: RawChatMessageDoc[];
}): {
  updates: Array<{
    leadId: string;
    patch: Partial<Lead>;
    preview: BackfillLeadPreview;
  }>;
  detectedLeadsCount: number;
  alreadyUpToDateCount: number;
  skippedUnmatched: BackfillSkippedItem[];
  codeCounts: Record<string, number>;
} {
  const { leads, conversations, messages } = params;

  // Map canonical phone -> matching lead(s)
  const phoneToLeads = new Map<string, Lead[]>();
  const leadById = new Map<string, Lead>();

  for (const lead of leads) {
    if (!lead || !lead.id) continue;
    if (lead.isSimulation === true || lead.id === "lead-7") continue;
    if ((lead.sumberLeads || "").toLowerCase().includes("simulasi")) continue;

    leadById.set(lead.id, lead);
    const canonical = normalizePhone(lead.nomorWa || lead.noWhatsapp || "");
    if (!canonical) continue;
    const list = phoneToLeads.get(canonical) || [];
    list.push(lead);
    phoneToLeads.set(canonical, list);
  }

  // Sort leads per phone by earliest createdAt so primary lead is deterministic
  for (const list of phoneToLeads.values()) {
    list.sort((a, b) => parseAnyTimestampMs(a.createdAt) - parseAnyTimestampMs(b.createdAt));
  }

  // Map conversationId -> canonical phone
  const convIdToPhone = new Map<string, string>();
  for (const conv of conversations) {
    if (!conv || !conv.id) continue;
    let phone = normalizePhone(conv.phone || "");
    if (!phone && conv.id.startsWith("conv-")) {
      phone = normalizePhone(conv.id.slice(5));
    }
    if (phone) {
      convIdToPhone.set(conv.id, phone);
    }
  }

  // Accumulate candidate attribution events per leadId
  const eventsByLeadId = new Map<string, { events: MergeMetaAdInput[]; sources: Set<string> }>();
  const skippedUnmatched: BackfillSkippedItem[] = [];

  const pushLeadEvent = (leadId: string, ev: MergeMetaAdInput, sourceLabel: string) => {
    let bucket = eventsByLeadId.get(leadId);
    if (!bucket) {
      bucket = { events: [], sources: new Set<string>() };
      eventsByLeadId.set(leadId, bucket);
    }
    bucket.events.push(ev);
    bucket.sources.add(sourceLabel);
  };

  // Source 1: leads.catatan & leads.followUpHistory
  for (const lead of leadById.values()) {
    const catatanCode = extractMetaAdCode(lead.catatan);
    if (catatanCode) {
      pushLeadEvent(
        lead.id,
        {
          code: catatanCode,
          detectedAt: lead.createdAt || new Date().toISOString(),
          providerMessageId: `backfill-catatan-${lead.id}-${catatanCode}`,
          messageText: lead.catatan,
        },
        "leads.catatan"
      );
    }

    if (Array.isArray(lead.followUpHistory)) {
      lead.followUpHistory.forEach((hist, idx) => {
        if (!hist || typeof hist.note !== "string") return;
        const histCode = extractMetaAdCode(hist.note);
        if (!histCode) return;
        pushLeadEvent(
          lead.id,
          {
            code: histCode,
            detectedAt: hist.date || lead.createdAt || new Date().toISOString(),
            providerMessageId: `backfill-history-${lead.id}-${hist.id || idx}`,
            messageText: hist.note,
          },
          "leads.followUpHistory"
        );
      });
    }
  }

  // Source 2: chat_conversations.lastMessage
  for (const conv of conversations) {
    if (!conv || !conv.id || !conv.lastMessage) continue;
    const code = extractMetaAdCode(conv.lastMessage);
    if (!code) continue;

    const phone = convIdToPhone.get(conv.id) || "";
    const matchedLeads = phone ? phoneToLeads.get(phone) || [] : [];

    if (matchedLeads.length !== 1) {
      skippedUnmatched.push({
        origin: "chat_conversations",
        documentId: conv.id,
        conversationId: conv.id,
        phone: phone || "unknown",
        detectedCode: code,
        reason:
          matchedLeads.length === 0
            ? "Tidak ada lead yang cocok dengan nomor WA percakapan."
            : `Ditemukan ${matchedLeads.length} lead dengan nomor WA sama (relasi ambigu, dilewati demi keamanan).`,
      });
      continue;
    }

    pushLeadEvent(
      matchedLeads[0].id,
      {
        code,
        detectedAt: conv.lastMessageAt || conv.updatedAt || conv.createdAt || new Date().toISOString(),
        providerMessageId: `backfill-conv-${conv.id}-${code}`,
        messageText: conv.lastMessage,
      },
      "chat_conversations.lastMessage"
    );
  }

  // Source 3: chat_messages.text (inbound messages only to avoid outbound agent templates)
  for (const msg of messages) {
    if (!msg || !msg.id || !msg.text) continue;
    if (msg.direction && msg.direction !== "inbound") continue;
    const code = extractMetaAdCode(msg.text);
    if (!code) continue;

    const convId = msg.conversationId || "";
    let phone = convIdToPhone.get(convId) || "";
    if (!phone && convId.startsWith("conv-")) {
      phone = normalizePhone(convId.slice(5));
    }

    const matchedLeads = phone ? phoneToLeads.get(phone) || [] : [];
    if (matchedLeads.length !== 1) {
      skippedUnmatched.push({
        origin: "chat_messages",
        documentId: msg.id,
        conversationId: convId || "unknown",
        phone: phone || "unknown",
        detectedCode: code,
        reason:
          matchedLeads.length === 0
            ? "Tidak ditemukan lead untuk nomor WA / conversationId pesan ini."
            : `Ditemukan ${matchedLeads.length} lead untuk nomor WA yang sama (relasi ambigu, dilewati demi keamanan).`,
      });
      continue;
    }

    pushLeadEvent(
      matchedLeads[0].id,
      {
        code,
        detectedAt: msg.createdAt || new Date().toISOString(),
        providerMessageId: msg.providerMessageId || `backfill-msg-${msg.id}`,
        messageText: msg.text,
      },
      "chat_messages.text"
    );
  }

  // Build idempotent patches (ONLY Meta Ads attribution fields + safe generic source upgrade)
  const updates: Array<{
    leadId: string;
    patch: Partial<Lead>;
    preview: BackfillLeadPreview;
  }> = [];
  const codeCounts: Record<string, number> = {};
  let alreadyUpToDateCount = 0;

  for (const [leadId, bundle] of eventsByLeadId.entries()) {
    const lead = leadById.get(leadId);
    if (!lead) continue;

    const merged = mergeMetaAdAttribution(lead, bundle.events);
    if (!merged.fields) continue;

    codeCounts[merged.fields.metaAdCode] = (codeCounts[merged.fields.metaAdCode] || 0) + 1;

    const canUpgradeSource = isGenericUpgradeableLeadSource(lead.sumberLeads);
    const nextSumberLeads = canUpgradeSource ? "Meta Ads Facebook" : lead.sumberLeads;
    const willUpdateSource = canUpgradeSource && nextSumberLeads !== (lead.sumberLeads || "");

    if (!merged.changed && !willUpdateSource) {
      alreadyUpToDateCount++;
      continue;
    }

    // STRICTLY never touch createdAt, status, assignedSalesId, assignedSalesName, catatan, or followUpHistory!
    const patch: Partial<Lead> = {
      metaAdCode: merged.fields.metaAdCode,
      latestMetaAdCode: merged.fields.latestMetaAdCode,
      metaAdHistory: merged.fields.metaAdHistory,
      metaAdFirstSeenAt: merged.fields.metaAdFirstSeenAt,
      metaAdLastSeenAt: merged.fields.metaAdLastSeenAt,
      ...(willUpdateSource ? { sumberLeads: nextSumberLeads } : {}),
    };

    updates.push({
      leadId,
      patch,
      preview: {
        leadId,
        nama: lead.nama || "-",
        nomorWa: lead.nomorWa || "-",
        previousSumberLeads: lead.sumberLeads || "(kosong)",
        nextSumberLeads,
        metaAdCode: merged.fields.metaAdCode,
        latestMetaAdCode: merged.fields.latestMetaAdCode,
        historyCount: merged.fields.metaAdHistory.length,
        sourcesMatched: Array.from(bundle.sources),
        willUpdateSource,
      },
    });
  }

  return {
    updates,
    detectedLeadsCount: eventsByLeadId.size,
    alreadyUpToDateCount,
    skippedUnmatched,
    codeCounts,
  };
}

/**
 * Execute or Dry-Run historical Meta Ads backfill against Firestore.
 * Defaults strictly to dryRun = true so no bulk mutation occurs without explicit admin confirmation.
 */
export async function runMetaAdBackfill(
  db: Firestore,
  options: { dryRun?: boolean } = {}
): Promise<MetaAdBackfillResult> {
  const dryRun = options.dryRun !== false;
  const executedAt = new Date().toISOString();
  const errors: string[] = [];

  const [leadsSnap, convSnap, msgSnap] = await Promise.all([
    getDocs(collection(db, "leads")),
    getDocs(collection(db, "chat_conversations")),
    getDocs(collection(db, "chat_messages")),
  ]);

  const leads: Lead[] = leadsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as Lead));
  const conversations: RawChatConversationDoc[] = convSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
  const messages: RawChatMessageDoc[] = msgSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));

  const plan = planMetaAdBackfill({ leads, conversations, messages });

  let updatedLeadsCount = 0;

  if (!dryRun && plan.updates.length > 0) {
    // Batch writes in chunks of 400 (well under Firestore's 500 ops/batch limit) for fast, resilient execution
    const BATCH_CHUNK_SIZE = 400;
    for (let i = 0; i < plan.updates.length; i += BATCH_CHUNK_SIZE) {
      const chunk = plan.updates.slice(i, i + BATCH_CHUNK_SIZE);
      try {
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.set(doc(db, "leads", item.leadId), item.patch, { merge: true });
        }
        await batch.commit();
        updatedLeadsCount += chunk.length;
      } catch {
        // Graceful fallback per-document if a batch fails partially so valid docs still succeed
        for (const item of chunk) {
          try {
            await setDoc(doc(db, "leads", item.leadId), item.patch, { merge: true });
            updatedLeadsCount++;
          } catch (err: any) {
            errors.push(`Lead ${item.leadId}: ${err?.message || String(err)}`);
          }
        }
      }
    }
  }

  const MAX_RESPONSE_ITEMS = 100;
  const allPreviews = plan.updates.map((u) => u.preview);

  return {
    mode: dryRun ? "dry_run" : "executed",
    executedAt,
    scanned: {
      leads: leads.length,
      chatConversations: conversations.length,
      chatMessages: messages.length,
    },
    detectedLeadsCount: plan.detectedLeadsCount,
    leadsToUpdateCount: plan.updates.length,
    updatedLeadsCount,
    alreadyUpToDateCount: plan.alreadyUpToDateCount,
    skippedUnmatchedCount: plan.skippedUnmatched.length,
    codeCounts: plan.codeCounts,
    preview: allPreviews.slice(0, MAX_RESPONSE_ITEMS),
    previewTruncated: allPreviews.length > MAX_RESPONSE_ITEMS,
    skippedUnmatched: plan.skippedUnmatched.slice(0, MAX_RESPONSE_ITEMS),
    skippedTruncated: plan.skippedUnmatched.length > MAX_RESPONSE_ITEMS,
    errors,
  };
}
