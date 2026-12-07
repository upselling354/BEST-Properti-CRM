import React, { useState, useEffect, useRef } from "react";
import { 
  Search, 
  Send, 
  Smartphone, 
  CheckCheck, 
  MessageSquare, 
  RefreshCw, 
  Phone, 
  User, 
  Sparkles,
  Info,
  Check,
  Copy,
  Plus,
  AlertTriangle,
  RotateCw,
  Clock,
  Wifi,
  WifiOff,
  Eye,
  EyeOff,
  BookOpen,
  ExternalLink,
  MapPin,
  Briefcase,
  UserCheck,
  Zap
} from "lucide-react";
import { collection, onSnapshot, query, orderBy, doc, setDoc, getDoc, where, limit } from "firebase/firestore";
import { db } from "../firebase";
import { useCRM } from "../context/CRMContext";
import { ChatConversation, ChatMessage, LeadQualityCategory, LeadStatus } from "../types";
import { crmApiFetch } from "../lib/authFetch";
import { NQ_REASON_PRESETS, SPAM_REASON_PRESETS, resolveLeadQuality } from "../utils/leadQuality";

export const ChatCrmView: React.FC = () => {
  const { currentUser, leads, addLead, projects, teamMembers, activeTeamMembers, addFollowUp, isQuotaExceeded } = useCRM();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [qualityToast, setQualityToast] = useState<string | null>(null);

  // Quick 1-Tap Stepper for Chat CRM
  const handleQuickStepUp = (lead: any) => {
    if ((lead.followUpStage || 1) >= 14) return;
    const nextStage = (lead.followUpStage || 1) + 1;
    addFollowUp(
      lead.id,
      {
        stage: nextStage,
        note: `Follow up dinaikkan ke Tahap ${nextStage} via Quick-Step dari Chat WhatsApp ⚡`,
        status: lead.status,
        type: "whatsapp",
      },
      lead.status,
      nextStage
    );
  };

  const handleClassifyLeadQuality = (
    lead: any,
    quality: LeadQualityCategory,
    reason?: string
  ) => {
    if (!lead?.id) return;
    const targetStatus: LeadStatus = quality === "Suspect" ? "Cold Leads" : "Not Qualified (NQ)";
    const resolvedReason =
      quality === "Suspect"
        ? ""
        : reason || (quality === "Spam" ? "Spam Promosi / Tidak Jelas" : "Tidak Memenuhi Kualifikasi");
    const noteText =
      quality === "Suspect"
        ? "Klasifikasi 1-klik dari Chat CRM: Suspect (hanya klik / belum respon)"
        : quality === "Spam"
          ? `Klasifikasi 1-klik dari Chat CRM: Spam (${resolvedReason}) — pengingat FU dihentikan`
          : `Klasifikasi 1-klik dari Chat CRM: Not Qualified / NQ (${resolvedReason})`;

    addFollowUp(
      lead.id,
      {
        stage: lead.followUpStage || 1,
        note: noteText,
        status: targetStatus,
        type: "system",
      },
      targetStatus,
      lead.followUpStage || 1,
      {
        leadQuality: quality,
        nqReason: resolvedReason,
      }
    );

    if (selectedLeadDetail && selectedLeadDetail.id === lead.id) {
      setSelectedLeadDetail({
        ...selectedLeadDetail,
        status: targetStatus,
        leadQuality: quality,
        nqReason: resolvedReason,
      });
    }

    setQualityToast(`✓ "${lead.nama || lead.nomorWa}" ditandai ${quality}${resolvedReason ? ` (${resolvedReason})` : ""}`);
    setTimeout(() => {
      setQualityToast((prev) => (prev && prev.includes(lead.nama || lead.nomorWa) ? null : prev));
    }, 3000);
  };
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<ChatConversation | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [showSimulateModal, setShowSimulateModal] = useState(false);
  const [showFonnteGuideModal, setShowFonnteGuideModal] = useState(false);
  const [selectedLeadDetail, setSelectedLeadDetail] = useState<any | null>(null);
  const [simResult, setSimResult] = useState<{ success: boolean; message: string; leadAction?: string; leadId?: string } | null>(null);
  const [showDevTools, setShowDevTools] = useState(true);

  const [deviceStatus, setDeviceStatus] = useState<"CONNECTED" | "DISCONNECTED" | "ERROR" | "NOT_CONFIGURED">("NOT_CONFIGURED");
  const [devicePhone, setDevicePhone] = useState<string>("Belum Dikonfigurasi");
  const [deviceName, setDeviceName] = useState<string>("Fonnte Device");
  const [retryingMsgId, setRetryingMsgId] = useState<string | null>(null);
  const [testingConn, setTestingConn] = useState(false);
  const [activeProvider, setActiveProvider] = useState("fonnte");
  const [connTestResult, setConnTestResult] = useState<{
    success: boolean;
    provider: string;
    status: string;
    phone: string;
    lastChecked: string;
    message: string;
  } | null>(null);

  const safeFetchJson = async (url: string, options?: RequestInit) => {
    const response = await crmApiFetch(url, options);
    const contentType = response.headers.get("content-type");

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(text || `HTTP status ${response.status}`);
    }

    if (!contentType || !contentType.includes("application/json")) {
      const text = await response.text().catch(() => "");
      throw new Error(`Backend returned non-JSON response (${contentType || "empty"}): ${text.slice(0, 100) || "(empty)"}`);
    }

    return await response.json();
  };

  const getSavedFonnteToken = async (): Promise<string | null> => {
    const local = localStorage.getItem("best_crm_fonnte_token");
    if (local && !local.includes("••")) return local;
    try {
      const snap = await getDoc(doc(db, "settings", "fonnte_config"));
      if (snap.exists() && snap.data()?.token) {
        return snap.data().token;
      }
    } catch (e) {
      console.warn("Could not read fonnte_config:", e);
    }
    return null;
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    // 1. Try server endpoint first
    try {
      const data = await safeFetchJson("/api/chat/test-connection", { method: "POST" });
      setConnTestResult(data);
      if (data.status) {
        setDeviceStatus(data.status);
      }
      if (data.phone) {
        setDevicePhone(data.phone);
      }
      if (data.provider) {
        setActiveProvider(data.provider);
      }
      setTestingConn(false);
      return;
    } catch (err: any) {
      console.warn("Backend test connection failed, trying direct Fonnte check:", err);
    }

    // 2. Direct fallback to Fonnte API
    try {
      const token = await getSavedFonnteToken();
      if (!token) {
        setConnTestResult({
          success: false,
          provider: "fonnte",
          status: "NOT_CONFIGURED",
          phone: "Belum Dikonfigurasi",
          lastChecked: new Date().toISOString(),
          message: "Token API Fonnte belum dikonfigurasi. Masukkan Token di menu Pengaturan > Integrasi & Webhook."
        });
        setDeviceStatus("NOT_CONFIGURED");
        setTestingConn(false);
        return;
      }

      const res = await fetch("https://api.fonnte.com/device", {
        method: "POST",
        headers: { "Authorization": token }
      });
      const data = await res.json();
      if (res.ok && data) {
        const isConnect = data.device_status === "connect" || data.status === true;
        const phone = data.device || data.phone || data.number || "085199313354";
        const name = data.name || "Perangkat Fonnte";
        const status = isConnect ? "CONNECTED" : (data.reason === "token invalid" ? "ERROR" : "DISCONNECTED");

        setDeviceStatus(status as any);
        setDevicePhone(phone);
        setDeviceName(name);
        setConnTestResult({
          success: isConnect,
          provider: "fonnte",
          status: status as any,
          phone,
          lastChecked: new Date().toISOString(),
          message: isConnect 
            ? `Berhasil terhubung ke Fonnte Real! Perangkat: ${name} (${phone})`
            : (data.reason === "token invalid" ? "Token Fonnte Tidak Valid" : "Perangkat WhatsApp Disconnected (Perlu scan QR)")
        });
      } else {
        setConnTestResult({
          success: false,
          provider: "fonnte",
          status: "ERROR",
          phone: devicePhone,
          lastChecked: new Date().toISOString(),
          message: "Token Fonnte tidak valid atau server Fonnte tidak merespon."
        });
      }
    } catch (directErr: any) {
      setConnTestResult({
        success: false,
        provider: "fonnte",
        status: "ERROR",
        phone: devicePhone,
        lastChecked: new Date().toISOString(),
        message: "Gagal memeriksa koneksi Fonnte: " + (directErr?.message || "Koneksi terputus")
      });
    } finally {
      setTestingConn(false);
    }
  };

  // Simulation modal input states
  const [simName, setSimName] = useState("Pak Ahmad Budi");
  const [simPhone, setSimPhone] = useState("6281288889999");
  const [simMessage, setSimMessage] = useState("Halo CS, saya berminat ambil unit di Arcadia Townhouse, promo KPR nya apa saja ya?");
  const [simulating, setSimulating] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const webhookUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/api/webhooks/whatsapp`;

  // Auto-scroll to bottom of chat area when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const normalizeChatIso = (raw: any): string => {
    if (raw === null || raw === undefined || raw === "") return "";
    if (typeof raw?.toDate === "function") {
      try {
        return raw.toDate().toISOString();
      } catch {
        return "";
      }
    }
    if (typeof raw?.seconds === "number" && Number.isFinite(raw.seconds)) {
      return new Date(raw.seconds * 1000).toISOString();
    }
    if (raw instanceof Date) {
      return isNaN(raw.getTime()) ? "" : raw.toISOString();
    }
    if (typeof raw === "number" && Number.isFinite(raw)) {
      const ms = raw < 1_000_000_000_000 ? raw * 1000 : raw;
      const d = new Date(ms);
      return isNaN(d.getTime()) ? "" : d.toISOString();
    }
    const str = String(raw).trim();
    if (/^\d{9,15}$/.test(str)) {
      const num = Number(str);
      const ms = num < 1_000_000_000_000 ? num * 1000 : num;
      const d = new Date(ms);
      return isNaN(d.getTime()) ? "" : d.toISOString();
    }
    return str;
  };

  // Realtime listener for device connection status
  useEffect(() => {
    fetchDeviceStatus();
    if (isQuotaExceeded) return;

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const timer = setTimeout(() => {
      if (cancelled) return;
      const devDocRef = doc(db, "chat_devices", "device-1");
      unsubscribe = onSnapshot(devDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setDeviceStatus(data.status || "CONNECTED");
          if (data.phone) setDevicePhone(data.phone);
          if (data.name) setDeviceName(data.name);
        } else {
          fetchDeviceStatus();
        }
      }, () => {
        fetchDeviceStatus();
      });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (unsubscribe) unsubscribe();
    };
  }, [isQuotaExceeded]);

  const fetchDeviceStatus = async () => {
    try {
      const data = await safeFetchJson("/api/chat/device-status?deviceId=device-1");
      if (data.status) {
        setDeviceStatus(data.status);
      }
      if (data.phone) {
        setDevicePhone(data.phone);
      }
      if (data.name) {
        setDeviceName(data.name);
      }
      if (data.provider) {
        setActiveProvider(data.provider);
      }
    } catch (e) {
      console.warn("Failed to fetch device status:", e);
    }
  };

  const handleToggleDeviceStatus = async (newStatus: "CONNECTED" | "DISCONNECTED" | "ERROR") => {
    setDeviceStatus(newStatus);
    try {
      await crmApiFetch("/api/chat/toggle-device-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: "device-1", status: newStatus })
      });
    } catch (err) {
      console.error("Failed to toggle device status:", err);
    }
  };

  // 1. Realtime listener for Chat Conversations
  useEffect(() => {
    if (isQuotaExceeded) return;

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const timer = setTimeout(() => {
      if (cancelled) return;
      const convRef = collection(db, "chat_conversations");
      const q = query(convRef, orderBy("updatedAt", "desc"), limit(150));

      unsubscribe = onSnapshot(q, (snapshot) => {
        const convList: ChatConversation[] = [];
        snapshot.forEach((docSnap) => {
          const raw = docSnap.data() as any;
          const normalizedUpdatedAt = normalizeChatIso(raw.updatedAt) || normalizeChatIso(raw.lastMessageAt) || normalizeChatIso(raw.createdAt);
          const normalizedLastAt = normalizeChatIso(raw.lastMessageAt) || normalizedUpdatedAt;
          const normalizedCreatedAt = normalizeChatIso(raw.createdAt) || normalizedUpdatedAt;
          convList.push({
            id: docSnap.id,
            ...raw,
            createdAt: normalizedCreatedAt,
            updatedAt: normalizedUpdatedAt,
            lastMessageAt: normalizedLastAt,
          } as ChatConversation);
        });

        convList.sort(
          (a, b) =>
            new Date(b.updatedAt || b.lastMessageAt || 0).getTime() -
            new Date(a.updatedAt || a.lastMessageAt || 0).getTime()
        );

        setConversations(convList);

        // Auto seed default initial conversations if collection is empty once
        if (convList.length === 0 && localStorage.getItem("best_crm_chat_seeded") !== "true") {
          localStorage.setItem("best_crm_chat_seeded", "true");
          seedInitialConversations();
        }
      }, (err) => {
        console.warn("Firestore conversations snapshot warning:", err);
      });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (unsubscribe) unsubscribe();
    };
  }, [isQuotaExceeded]);

  // Seed default sample conversations into Firestore if empty
  const seedInitialConversations = async () => {
    const now = new Date();
    const isoNow = now.toISOString();
    const isoYesterday = new Date(now.getTime() - 86400000).toISOString();

    const defaultConvs: ChatConversation[] = [
      {
        id: "conv-6282119898869",
        customerName: "AaBad",
        phone: "6282119898869",
        deviceId: "device-1",
        lastMessage: "Besok kayaknya",
        lastMessageAt: isoNow,
        unreadCount: 1,
        createdAt: isoYesterday,
        updatedAt: isoNow,
      },
      {
        id: "conv-6285166318838",
        customerName: "Iam musa",
        phone: "6285166318838",
        deviceId: "device-1",
        lastMessage: "Saa bingung cara melunasinya ga...",
        lastMessageAt: new Date(now.getTime() - 1800000).toISOString(),
        unreadCount: 1,
        createdAt: isoYesterday,
        updatedAt: isoNow,
      },
      {
        id: "conv-6281234567890",
        customerName: "Ratna Manik",
        phone: "6281234567890",
        deviceId: "device-1",
        lastMessage: "Hunian modern ready stock masih ada kak?",
        lastMessageAt: new Date(now.getTime() - 7200000).toISOString(),
        unreadCount: 0,
        createdAt: isoYesterday,
        updatedAt: isoNow,
      }
    ];

    for (const c of defaultConvs) {
      await setDoc(doc(db, "chat_conversations", c.id), c);
      
      // Seed messages for each
      const msg1Id = `msg-seed-1-${c.id}`;
      const msg2Id = `msg-seed-2-${c.id}`;
      await setDoc(doc(db, "chat_messages", msg1Id), {
        id: msg1Id,
        conversationId: c.id,
        providerMessageId: `prov-${msg1Id}`,
        direction: "inbound",
        text: `Halo CS, perkenalkan saya ${c.customerName}`,
        status: "received",
        createdAt: c.createdAt
      });
      await setDoc(doc(db, "chat_messages", msg2Id), {
        id: msg2Id,
        conversationId: c.id,
        providerMessageId: `prov-${msg2Id}`,
        direction: "inbound",
        text: c.lastMessage,
        status: "received",
        createdAt: c.lastMessageAt
      });
    }
  };

  // 2. Realtime listener for Messages in Selected Conversation
  useEffect(() => {
    if (!selectedConversation) {
      setMessages([]);
      return;
    }
    if (isQuotaExceeded) return;

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const timer = setTimeout(() => {
      if (cancelled) return;
      const msgRef = collection(db, "chat_messages");
      const q = query(msgRef, where("conversationId", "==", selectedConversation.id), orderBy("createdAt", "asc"), limit(100));

      unsubscribe = onSnapshot(q, (snapshot) => {
        const msgList: ChatMessage[] = [];
        snapshot.forEach((docSnap) => {
          const raw = docSnap.data() as any;
          msgList.push({
            id: docSnap.id,
            ...raw,
            createdAt: normalizeChatIso(raw.createdAt) || new Date().toISOString(),
          } as ChatMessage);
        });
        msgList.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
        setMessages(msgList);
      }, (err) => {
        console.warn("Firestore messages snapshot warning:", err);
      });

      // Reset unread count when CS selects conversation
      if (selectedConversation.unreadCount > 0) {
        setDoc(doc(db, "chat_conversations", selectedConversation.id), { unreadCount: 0 }, { merge: true }).catch(console.warn);
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (unsubscribe) unsubscribe();
    };
  }, [selectedConversation?.id, isQuotaExceeded]);

  // Handle selecting a conversation
  const handleSelectConversation = (conv: ChatConversation) => {
    setSelectedConversation(conv);
    if (conv.unreadCount > 0) {
      setDoc(doc(db, "chat_conversations", conv.id), { unreadCount: 0 }, { merge: true }).catch(console.warn);
    }
  };

  // Handle sending outbound CS message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || !selectedConversation || isSending) return;

    const textToSend = inputText.trim();
    setInputText("");
    setIsSending(true);

    let sentSuccessfully = false;

    // 1. Try server endpoint first
    try {
      const resData = await safeFetchJson("/api/chat/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: selectedConversation.id,
          phone: selectedConversation.phone,
          text: textToSend,
          deviceId: selectedConversation.deviceId || "device-1",
          senderName: currentUser?.name || "CS"
        }),
      });

      if (resData.success) {
        sentSuccessfully = true;
      }
    } catch (err) {
      console.warn("Backend send message endpoint failed, trying direct Fonnte dispatch:", err);
    }

    // 2. Direct fallback via Fonnte API + Firestore if server was unavailable
    if (!sentSuccessfully) {
      try {
        const token = await getSavedFonnteToken();
        const nowIso = new Date().toISOString();
        const newMsgId = `msg-out-${Date.now()}`;
        const cleanPhone = selectedConversation.phone.replace(/\D/g, "");

        let isDispatched = false;
        if (token) {
          try {
            const fonnteRes = await fetch("https://api.fonnte.com/send", {
              method: "POST",
              headers: {
                "Authorization": token,
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                target: cleanPhone,
                message: textToSend
              })
            });
            const fonnteData = await fonnteRes.json().catch(() => ({}));
            isDispatched = fonnteRes.ok && (fonnteData.status === true || fonnteData.status === "true");
          } catch (fErr) {
            console.warn("Direct Fonnte send error:", fErr);
          }
        }

        // Persist message directly into Firestore
        await setDoc(doc(db, "chat_messages", newMsgId), {
          id: newMsgId,
          conversationId: selectedConversation.id,
          direction: "outbound",
          text: textToSend,
          status: isDispatched ? "sent" : "pending",
          createdAt: nowIso,
          senderName: currentUser?.name || "CS"
        });

        await setDoc(doc(db, "chat_conversations", selectedConversation.id), {
          lastMessage: textToSend,
          lastMessageAt: nowIso,
          updatedAt: nowIso
        }, { merge: true });

      } catch (clientErr) {
        console.error("Direct save message error:", clientErr);
      }
    }

    setIsSending(false);
  };

  // Handle Retry sending a failed message
  const handleRetryMessage = async (msg: ChatMessage) => {
    if (!selectedConversation || retryingMsgId) return;

    setRetryingMsgId(msg.id);
    try {
      await safeFetchJson("/api/chat/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: msg.id,
          phone: selectedConversation.phone,
          text: msg.text,
          deviceId: selectedConversation.deviceId || "device-1"
        })
      });
    } catch (err) {
      console.error("Retry failed:", err);
    } finally {
      setRetryingMsgId(null);
    }
  };

  // Handle simulated inbound message for testing flow
  const handleSimulateInbound = async () => {
    if (!simPhone.trim() || !simMessage.trim() || simulating) return;
    setSimulating(true);
    setSimResult(null);

    // 1. Try server webhook endpoint first
    try {
      const data = await safeFetchJson("/api/webhooks/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerMessageId: `sim-wa-${Date.now()}`,
          phone: simPhone,
          customerName: simName,
          text: simMessage,
          deviceId: "device-1",
          timestamp: new Date().toISOString()
        }),
      });

      if (data.success) {
        const assignedInfo = data.assignedSalesName ? ` -> Sales PIC: ${data.assignedSalesName}` : "";
        setSimResult({
          success: true,
          message: data.leadAction === "created_new" || data.leadAction === "created"
            ? `Lead Baru otomatis tersimpan di database BEST CRM (${data.customerName || simName}${assignedInfo}) dan siap di-follow up!`
            : `Pesan WhatsApp berhasil dicatat ke riwayat interaksi Lead yang sudah terdaftar.`,
          leadAction: data.leadAction,
          leadId: data.leadId
        });
        setTimeout(() => {
          setSimMessage("");
        }, 3000);
        setSimulating(false);
        return;
      }
    } catch (serverErr) {
      console.warn("Backend webhook call failed, running direct simulation to Firestore:", serverErr);
    }

    // 2. Direct client-side simulation to Firestore (100% resilient on Vercel / any hosting)
    try {
      const cleanPhone = simPhone.replace(/\D/g, "");
      const existingLead = leads.find(l => l.nomorWa.replace(/\D/g, "") === cleanPhone);
      let targetLeadId = existingLead?.id;
      let leadAction: "created_new" | "updated_existing" = "updated_existing";

      if (!existingLead) {
        leadAction = "created_new";
        targetLeadId = `lead-${Date.now()}`;
        const defaultProj = projects[0]?.name || "Arcadia Townhouse";
        const defaultUnit = (projects[0]?.typeUnits && projects[0].typeUnits[0]) || "Tipe 45 (Amaris)";

        // Deterministic Cyclic Round-Robin using activeTeamMembers & settings/sales_rotator_config
        const salesOnly = activeTeamMembers.filter(m => m.role === "Sales");
        const basePool = salesOnly.length > 0 ? salesOnly : activeTeamMembers.filter(m => m.role === "CS");
        const sortedPool = [...basePool].sort((a, b) => {
          const ca = a.createdAt || "";
          const cb = b.createdAt || "";
          if (ca && cb && ca !== cb) return ca.localeCompare(cb);
          return a.id.localeCompare(b.id);
        });

        let chosenSales = sortedPool[0] || null;
        try {
          const rotatorSnap = await getDoc(doc(db, "settings", "sales_rotator_config"));
          const rotData = rotatorSnap.exists() ? rotatorSnap.data() : {};
          const excluded = new Set(Array.isArray(rotData?.excludedMemberIds) ? rotData.excludedMemberIds : []);
          const filtered = sortedPool.filter(m => !excluded.has(m.id));
          const pool = filtered.length > 0 ? filtered : sortedPool;
          if (pool.length > 0) {
            if (rotData?.autoRotateEnabled === false) {
              chosenSales = pool[0];
            } else {
              const lastId = rotData?.lastAssignedSalesId || "";
              const lastIdx = lastId ? pool.findIndex(m => m.id === lastId) : -1;
              const nextIdx = lastIdx >= 0 ? (lastIdx + 1) % pool.length : 0;
              chosenSales = pool[nextIdx];
            }
            await setDoc(doc(db, "settings", "sales_rotator_config"), {
              lastAssignedSalesId: chosenSales.id,
              lastAssignedSalesName: chosenSales.name,
              lastAssignedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }, { merge: true });
          }
        } catch {
          // Safe fallback to first active sales
        }

        await addLead({
          nama: simName.trim() || `Prospek WA (${cleanPhone.slice(-4)})`,
          nomorWa: cleanPhone,
          pekerjaan: "Wiraswasta / Karyawan",
          domisili: "Online (WhatsApp)",
          namaProyek: defaultProj,
          typeMinat: defaultUnit,
          sumberLeads: "WhatsApp / Fonnte",
          pembayaran: "KPR",
          status: "Cold Leads",
          kategoriLeads: "Database Baru",
          followUpStage: 1,
          catatan: `[Inbound WhatsApp Fonnte]: "${simMessage}"`,
          assignedSalesId: chosenSales?.id,
          assignedSalesName: chosenSales?.name
        });
      } else {
        // Update existing lead follow up note
        addFollowUp(
          existingLead.id,
          {
            stage: existingLead.followUpStage || 1,
            note: `[Inbound WA Fonnte Baru]: "${simMessage}"`,
            status: existingLead.status,
            type: "whatsapp"
          },
          existingLead.status,
          existingLead.followUpStage || 1
        );
      }

      // Record chat conversation and message into Firestore
      const convId = `conv-${cleanPhone}`;
      const msgId = `msg-in-${Date.now()}`;
      const nowIso = new Date().toISOString();

      await setDoc(doc(db, "chat_conversations", convId), {
        id: convId,
        customerName: simName.trim(),
        phone: cleanPhone,
        deviceId: "device-1",
        lastMessage: simMessage,
        lastMessageAt: nowIso,
        unreadCount: 1,
        updatedAt: nowIso
      }, { merge: true });

      await setDoc(doc(db, "chat_messages", msgId), {
        id: msgId,
        conversationId: convId,
        direction: "inbound",
        text: simMessage,
        status: "delivered",
        createdAt: nowIso,
        senderName: simName.trim()
      });

      setSimResult({
        success: true,
        message: leadAction === "created_new"
          ? `Lead Baru otomatis tersimpan di database BEST CRM (${simName}) dan siap di-follow up!`
          : `Pesan WhatsApp berhasil dicatat ke riwayat interaksi Lead yang sudah terdaftar.`,
        leadAction,
        leadId: targetLeadId
      });
      setTimeout(() => {
        setSimMessage("");
      }, 3000);
    } catch (fallbackErr: any) {
      console.error("Direct simulation fallback error:", fallbackErr);
      setSimResult({
        success: false,
        message: "Gagal memproses simulasi: " + fallbackErr.message
      });
    } finally {
      setSimulating(false);
    }
  };

  // Helper to directly register conversation as a Lead in BEST CRM
  const handleCreateLeadFromChat = async (conv: ChatConversation) => {
    try {
      const defaultProj = projects[0]?.name || "Arcadia Townhouse";
      const defaultUnit = (projects[0]?.typeUnits && projects[0].typeUnits[0]) || "Tipe 45 (Amaris)";
      const activeSales = teamMembers.filter(m => (m.role === "Sales" || m.role === "CS") && !m.isDeleted && (m.status || "active") === "active" && !["user-1", "user-2", "user-3"].includes(m.id));
      const chosenSales = activeSales.length > 0 ? activeSales[0] : null;

      await addLead({
        nama: conv.customerName && conv.customerName !== conv.phone ? conv.customerName : `Prospek WA (${conv.phone.slice(-4)})`,
        nomorWa: conv.phone,
        pekerjaan: "Wiraswasta / Karyawan",
        domisili: "Online (WhatsApp)",
        namaProyek: defaultProj,
        typeMinat: defaultUnit,
        sumberLeads: "WhatsApp / Fonnte",
        pembayaran: "KPR",
        status: "Cold Leads",
        kategoriLeads: "Database Baru",
        followUpStage: 1,
        catatan: `[Didaftarkan dari Chat WA CRM]: "${conv.lastMessage || 'Inisiasi kontak WhatsApp'}"`,
        assignedSalesId: chosenSales?.id || "user-2",
        assignedSalesName: chosenSales?.name || "Adit Nugroho",
        inputtedBySalesId: currentUser?.id || "system",
        inputtedBySalesName: currentUser?.name || "Customer Service",
        lastFollowUpDate: new Date().toISOString(),
        followUpHistory: [
          {
            id: `hist-manual-${Date.now()}`,
            date: new Date().toISOString(),
            stage: 1,
            note: `Lead didaftarkan secara manual dari jendela Chat WhatsApp CRM.`,
            status: "Cold Leads",
            type: "whatsapp",
            performedBy: currentUser?.name || "Customer Service"
          }
        ]
      });
    } catch (e) {
      console.error("Gagal membuat lead dari chat:", e);
    }
  };

  // Copy webhook URL helper
  const handleCopyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  // Filter conversations by search term
  const filteredConversations = conversations.filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      (c.customerName && c.customerName.toLowerCase().includes(q)) ||
      (c.phone && c.phone.includes(q)) ||
      (c.lastMessage && c.lastMessage.toLowerCase().includes(q))
    );
  });

  // Cross reference if customer exists in leads
  const matchedLead = selectedConversation
    ? leads.find((l) => l.nomorWa.replace(/\D/g, "") === selectedConversation.phone.replace(/\D/g, ""))
    : null;

  // Format time display
  const formatTime = (isoString?: any) => {
    const normalized = normalizeChatIso(isoString);
    if (!normalized) return "";
    const date = new Date(normalized);
    if (isNaN(date.getTime())) return "";
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    
    if (isToday) {
      return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    }
    return date.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
  };

  return (
    <div className="space-y-4">
      
      {/* Top Banner & Dynamic Device Connector */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-100">Chat CRM MVP</h1>
              
              {/* Dynamic Status Badge */}
              {deviceStatus === "CONNECTED" && (
                <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  CONNECTED
                </span>
              )}
              {deviceStatus === "DISCONNECTED" && (
                <span className="bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  DISCONNECTED
                </span>
              )}
              {deviceStatus === "ERROR" && (
                <span className="bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  ERROR
                </span>
              )}
              {deviceStatus === "NOT_CONFIGURED" && (
                <span className="bg-slate-700/60 text-slate-300 border border-slate-600 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  NOT CONFIGURED
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-0.5">
              <p className="text-xs text-slate-400">
                Provider: <strong className="text-emerald-400 font-mono uppercase">{activeProvider}</strong>
                {deviceStatus === "NOT_CONFIGURED" ? (
                  <span> | Status: <strong className="text-slate-300">Belum Dikonfigurasi</strong></span>
                ) : (
                  <span> | Perangkat: <strong className="text-slate-200 font-mono">{deviceName} ({devicePhone})</strong></span>
                )}
              </p>

              {/* Dev state toggle control */}
              {showDevTools && (
                <select
                  value={deviceStatus}
                  onChange={(e) => handleToggleDeviceStatus(e.target.value as any)}
                  className="bg-slate-800 border border-slate-700 text-[10px] text-slate-300 rounded px-1.5 py-0.5 outline-none cursor-pointer"
                  title="Simulasi Perubahan Status Koneksi Device"
                >
                  <option value="NOT_CONFIGURED">[DEV] Mode: NOT CONFIGURED</option>
                  <option value="CONNECTED">[DEV] Mode: CONNECTED</option>
                  <option value="DISCONNECTED">[DEV] Mode: DISCONNECTED</option>
                  <option value="ERROR">[DEV] Mode: ERROR</option>
                </select>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testingConn}
            className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-xs font-semibold text-white transition cursor-pointer border border-emerald-600 shadow-xs"
            title="Uji koneksi ke WhatsApp Provider"
          >
            <RotateCw className={`w-3.5 h-3.5 ${testingConn ? "animate-spin" : ""}`} />
            <span>{testingConn ? "Mengecek..." : "Cek Koneksi"}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyWebhook}
            className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 transition cursor-pointer"
            title="Salin Webhook URL untuk dimasukkan ke Webhook Device Fonnte"
          >
            {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
            <span>{copiedWebhook ? "Webhook Disalin!" : "Salin Webhook URL"}</span>
          </button>

          {/* Fonnte Integration Guide Button */}
          <button
            type="button"
            onClick={() => setShowFonnteGuideModal(true)}
            className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/90 hover:bg-blue-600 text-xs font-semibold text-white border border-blue-500 transition cursor-pointer shadow-xs"
            title="Panduan Lengkap Integrasi Fonnte WhatsApp -> Leads BEST CRM"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Panduan Fonnte</span>
          </button>

          {/* Development tool toggle button */}
          <button
            type="button"
            onClick={() => setShowDevTools(!showDevTools)}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700 cursor-pointer"
            title={showDevTools ? "Sembunyikan Dev Tools" : "Tampilkan Dev Tools"}
          >
            {showDevTools ? <Eye className="w-4 h-4 text-emerald-400" /> : <EyeOff className="w-4 h-4" />}
          </button>

          {/* Dev tool button: Simulasi Pesan Masuk */}
          {showDevTools && (
            <button
              type="button"
              onClick={() => setShowSimulateModal(true)}
              className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition shadow-sm cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>[DEV] Simulasi Webhook</span>
            </button>
          )}
        </div>
      </div>

      {/* Connection Test Result Banner */}
      {connTestResult && (
        <div className={`border rounded-xl p-3.5 flex items-start justify-between gap-3 text-xs transition ${
          connTestResult.success 
            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200" 
            : "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200"
        }`}>
          <div className="flex items-start gap-2.5">
            {connTestResult.success ? (
              <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-bold">
                {connTestResult.message}
              </p>
              <p className="text-[11px] opacity-80 mt-0.5">
                Provider: <span className="font-mono uppercase">{connTestResult.provider}</span> | Nomor: <span className="font-mono">{connTestResult.phone}</span> | Dicek: {formatTime(connTestResult.lastChecked)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setConnTestResult(null)}
            className="text-slate-400 hover:text-slate-200 text-[11px] font-bold px-1.5 py-0.5 rounded"
          >
            ✕
          </button>
        </div>
      )}

      {/* Disconnected / Not Configured Device Alert Banner */}
      {deviceStatus === "NOT_CONFIGURED" && (
        <div className="bg-slate-800/90 border border-slate-700 rounded-xl p-3.5 flex items-start gap-3 text-slate-300 text-xs shadow-sm">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold text-slate-100">
              FONNTE_TOKEN Belum Dikonfigurasi
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Masukkan secret <code className="bg-slate-900 px-1 py-0.5 rounded text-emerald-400 font-mono">FONNTE_TOKEN</code> pada panel Secrets / Environment Variables di AI Studio agar BEST Chat CRM terhubung secara <strong>REAL</strong> dengan WhatsApp Fonnte Anda.
            </p>
          </div>
        </div>
      )}

      {deviceStatus !== "CONNECTED" && deviceStatus !== "NOT_CONFIGURED" && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-center gap-3 text-amber-800 dark:text-amber-200 text-xs">
          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
          <div className="flex-1">
            <strong>Koneksi Device WhatsApp Terputus ({deviceStatus})</strong>
            <p className="text-[11px] opacity-90">
              Pesan outbound dari CRM akan gagal dikirim sampai perangkat terhubung kembali.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleToggleDeviceStatus("CONNECTED")}
            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded text-[10px] cursor-pointer"
          >
            Hubungkan Kembali
          </button>
        </div>
      )}

      {/* Main 2-Panel Layout Container */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col lg:flex-row h-[720px]">
        
        {/* LEFT PANEL: Conversation List */}
        <div className={`w-full lg:w-80 xl:w-96 border-r border-slate-200 dark:border-slate-800 flex flex-col bg-slate-50/50 dark:bg-slate-950/50 ${selectedConversation ? "hidden lg:flex" : "flex"}`}>
          
          {/* List Header & Search */}
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                INBOX PERCAKAPAN
              </h2>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                {conversations.length}
              </span>
            </div>

            {/* Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau nomor..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg border border-transparent focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 outline-none transition"
              />
            </div>
          </div>

          {/* Conversations Item List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
            {filteredConversations.length === 0 ? (
              <div className="p-8 text-center text-slate-400 dark:text-slate-500 space-y-2">
                <MessageSquare className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
                <p className="text-xs">Belum ada percakapan WhatsApp yang cocok.</p>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = selectedConversation?.id === conv.id;
                const itemLead = leads.find((l) => l.nomorWa.replace(/\D/g, "") === conv.phone.replace(/\D/g, ""));

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleSelectConversation(conv)}
                    className={`w-full p-3.5 text-left flex items-start gap-3 transition cursor-pointer relative ${
                      isSelected
                        ? "bg-emerald-50 dark:bg-emerald-950/30 border-l-4 border-emerald-500"
                        : "hover:bg-slate-100/80 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    {/* Avatar */}
                    <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-bold text-sm text-slate-700 dark:text-slate-200 shrink-0">
                      {conv.customerName ? conv.customerName.charAt(0).toUpperCase() : "C"}
                    </div>

                    {/* Meta info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h3 className={`text-xs font-semibold truncate ${isSelected ? "text-emerald-700 dark:text-emerald-400" : "text-slate-900 dark:text-slate-100"}`}>
                            {conv.customerName || conv.phone}
                          </h3>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatTime(conv.lastMessageAt)}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {conv.lastMessage || "Pesan baru..."}
                      </p>

                      <div className="flex items-center justify-between mt-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                            <Phone className="w-2.5 h-2.5 text-emerald-500" />
                            {conv.phone}
                          </span>
                          {itemLead && (
                            <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[9px] font-semibold px-1.5 py-0.2 rounded">
                              {itemLead.status}
                            </span>
                          )}
                        </div>

                        {conv.unreadCount > 0 && (
                          <span className="bg-orange-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full min-w-[18px] text-center shadow-xs">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Chat Room */}
        <div className={`flex-1 flex flex-col bg-slate-100/50 dark:bg-slate-950/80 ${selectedConversation ? "flex" : "hidden lg:flex"}`}>
          
          {selectedConversation ? (
            <>
              {/* Room Header */}
              <div className="p-3.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shadow-xs">
                <div className="flex items-center gap-3">
                  {/* Back button on mobile */}
                  <button
                    type="button"
                    onClick={() => setSelectedConversation(null)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
                  >
                    ←
                  </button>

                  <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/50 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 font-bold text-sm shrink-0">
                    {selectedConversation.customerName ? selectedConversation.customerName.charAt(0).toUpperCase() : "C"}
                  </div>

                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {selectedConversation.customerName || selectedConversation.phone}
                      </h2>
                      {matchedLead ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-semibold px-2 py-0.5 rounded">
                            {matchedLead.status}
                          </span>
                          <span className="bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 text-[10px] font-medium px-2 py-0.5 rounded">
                            {matchedLead.namaProyek}
                          </span>

                          {/* Quick 1-Tap Stepper Button */}
                          <div className="flex items-center gap-1 bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-850 px-1.5 py-0.5 rounded-md">
                            <span className="font-extrabold text-[10px] text-orange-600 dark:text-orange-400 font-mono">
                              FU-{matchedLead.followUpStage || 1}/14
                            </span>
                            {(matchedLead.followUpStage || 1) < 14 && (
                              <button
                                type="button"
                                onClick={() => handleQuickStepUp(matchedLead)}
                                title={`Naikkan ke Tahap ${(matchedLead.followUpStage || 1) + 1} (Quick-Step)`}
                                className="text-[9.5px] bg-orange-600 hover:bg-orange-700 text-white font-extrabold px-1.5 py-0.2 rounded flex items-center gap-0.5 cursor-pointer shadow-2xs active:scale-95 transition"
                              >
                                <Zap className="w-2.5 h-2.5 fill-white" />
                                <span>+1 FU</span>
                              </button>
                            )}
                          </div>

                          <span className="bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 text-[10px] font-medium px-2 py-0.5 rounded">
                            Sales: {matchedLead.assignedSalesName || "Adit Nugroho"}
                          </span>

                          {/* 1-Click Quality Classification Pills (Suspect / Spam / NQ) */}
                          {matchedLead.status !== "Booking" && matchedLead.status !== "Closing" && (() => {
                            const resolvedQ = resolveLeadQuality(matchedLead);
                            return (
                              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded-md">
                                <button
                                  type="button"
                                  onClick={() => handleClassifyLeadQuality(matchedLead, "Suspect")}
                                  className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded cursor-pointer transition ${
                                    resolvedQ === "Suspect"
                                      ? "bg-sky-600 text-white"
                                      : "text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50"
                                  }`}
                                  title="Tandai Suspect (hanya klik / belum respon)"
                                >
                                  Suspect
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleClassifyLeadQuality(matchedLead, "Spam", "Spam Promosi / Tidak Jelas")}
                                  className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded cursor-pointer transition ${
                                    resolvedQ === "Spam"
                                      ? "bg-rose-600 text-white"
                                      : "text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50"
                                  }`}
                                  title="Tandai Spam (bot / tidak jelas — stop pengingat FU)"
                                >
                                  Spam
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleClassifyLeadQuality(matchedLead, "NQ", "Tidak Memenuhi Kualifikasi")}
                                  className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded cursor-pointer transition ${
                                    resolvedQ === "NQ"
                                      ? "bg-slate-700 text-white"
                                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                                  }`}
                                  title="Tandai Not Qualified (SLIK, Budget, Lokasi)"
                                >
                                  NQ
                                </button>
                              </div>
                            );
                          })()}

                          <button
                            type="button"
                            onClick={() => setSelectedLeadDetail(matchedLead)}
                            className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer ml-1"
                          >
                            Detail Lead →
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleCreateLeadFromChat(selectedConversation)}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer transition shadow-xs"
                        >
                          <Plus className="w-3 h-3" />
                          Simpan ke Leads CRM
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      <span className="font-mono flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-500" />
                        {selectedConversation.phone}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1 text-slate-400">
                        <Smartphone className="w-3 h-3 text-slate-400" />
                        Gateway: Fonnte WhatsApp
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`text-[10px] px-2.5 py-1 rounded-full font-medium border flex items-center gap-1 ${
                    deviceStatus === "CONNECTED"
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                      : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${deviceStatus === "CONNECTED" ? "bg-emerald-500" : "bg-amber-500"}`} />
                    {deviceStatus === "CONNECTED" ? "Sesi Aktif" : "Perangkat Disconnected"}
                  </span>
                </div>
              </div>

              {/* Chat Messages Scrolling Canvas */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3">
                {messages.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    Belum ada riwayat pesan dalam percakapan ini.
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isInbound = msg.direction === "inbound";
                    const isFailed = msg.status === "failed";
                    const isSendingMsg = msg.status === "sending";

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isInbound ? "items-start" : "items-end"}`}
                      >
                        <div
                          className={`max-w-md lg:max-w-lg p-3 rounded-2xl shadow-xs text-xs leading-relaxed space-y-1 ${
                            isInbound
                              ? "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-xs border border-slate-200 dark:border-slate-700"
                              : isFailed
                              ? "bg-rose-900/90 text-rose-100 rounded-tr-xs border border-rose-700"
                              : "bg-emerald-600 text-white rounded-tr-xs"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                          <div
                            className={`flex items-center justify-end gap-1.5 text-[10px] mt-1 ${
                              isInbound ? "text-slate-400 dark:text-slate-400" : isFailed ? "text-rose-200" : "text-emerald-100"
                            }`}
                          >
                            <span>{formatTime(msg.createdAt)}</span>

                            {!isInbound && (
                              <div className="flex items-center gap-1">
                                {isSendingMsg && (
                                  <span className="flex items-center gap-1 text-slate-200">
                                    <RotateCw className="w-3 h-3 animate-spin" />
                                    <span>Sending...</span>
                                  </span>
                                )}

                                {!isSendingMsg && !isFailed && (
                                  <span className="flex items-center gap-1">
                                    <CheckCheck className="w-3 h-3 text-emerald-200" />
                                    <span>Sent</span>
                                  </span>
                                )}

                                {isFailed && (
                                  <span className="flex items-center gap-1 font-semibold text-rose-200">
                                    <AlertTriangle className="w-3 h-3 text-rose-300" />
                                    <span>Failed</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Failed message retry button */}
                        {!isInbound && isFailed && (
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] text-rose-500 font-medium">Gagal Terkirim</span>
                            <button
                              type="button"
                              onClick={() => handleRetryMessage(msg)}
                              disabled={retryingMsgId === msg.id}
                              className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition shadow-xs"
                            >
                              <RotateCw className={`w-2.5 h-2.5 ${retryingMsgId === msg.id ? "animate-spin" : ""}`} />
                              <span>{retryingMsgId === msg.id ? "Mencoba..." : "Ulangi Kirim"}</span>
                            </button>
                          </div>
                        )}

                        <span className="text-[9.5px] text-slate-400 px-1 mt-0.5">
                          {isInbound ? selectedConversation.customerName || "Customer" : msg.senderName || "CS"}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer Input Area */}
              <form onSubmit={handleSendMessage} className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Ketik pesan..."
                  className="flex-1 px-4 py-2.5 text-xs bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-xl border border-transparent focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 outline-none transition"
                />

                <button
                  type="submit"
                  disabled={!inputText.trim() || isSending}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition cursor-pointer shrink-0 shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSending ? "Mengirim..." : "Kirim"}</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 dark:text-slate-500 space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-slate-200/60 dark:bg-slate-800/60 flex items-center justify-center text-slate-400 dark:text-slate-500">
                <MessageSquare className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  Pilih Percakapan
                </h3>
                <p className="text-xs text-slate-400 max-w-sm mt-1">
                  Pilih salah satu kontak di panel sebelah kiri untuk membaca dan membalas pesan WhatsApp konsumen.
                </p>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Simulation Modal for Inbound Message Testing */}
      {showSimulateModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-500" />
                Simulasi Webhook Pesan Masuk (Fonnte → CRM Leads)
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowSimulateModal(false);
                  setSimResult(null);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Kirim simulasi payload webhook Fonnte. Sistem akan memproses chat, memeriksa apakah nomor WA sudah ada di database, lalu <strong>otomatis membuat Lead Baru</strong> jika nomor belum terdaftar.
            </p>

            {simResult && (
              <div className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                simResult.success 
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/30 text-emerald-800 dark:text-emerald-200" 
                  : "bg-rose-50 dark:bg-rose-950/40 border-rose-500/30 text-rose-800 dark:text-rose-200"
              }`}>
                {simResult.success ? (
                  <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">{simResult.message}</p>
                  {simResult.leadId && (
                    <p className="text-[10px] font-mono mt-1 opacity-85">
                      Lead ID: {simResult.leadId} ({simResult.leadAction === "created_new" ? "Lead Baru Dibuat" : "Lead Lama Diupdate"})
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Konsumen:
                </label>
                <input
                  type="text"
                  value={simName}
                  onChange={(e) => setSimName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nomor WhatsApp:
                </label>
                <input
                  type="text"
                  value={simPhone}
                  onChange={(e) => setSimPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Pesan Konsumen:
                </label>
                <textarea
                  rows={3}
                  value={simMessage}
                  onChange={(e) => setSimMessage(e.target.value)}
                  placeholder="Contoh: Halo, saya tertarik dengan unit Arcadia Townhouse tipe 45..."
                  className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setShowSimulateModal(false);
                  setSimResult(null);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleSimulateInbound}
                disabled={simulating}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer shadow-xs flex items-center gap-1.5"
              >
                <Send className="w-3 h-3" />
                <span>{simulating ? "Mengirim Webhook..." : "Kirim Webhook Uji"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fonnte Integration Guide Modal */}
      {showFonnteGuideModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 font-bold">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Panduan Integrasi Fonnte WhatsApp Gateway ke BEST CRM
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Setiap pesan WhatsApp masuk otomatis tercatat sebagai Lead baru di sistem CRM.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFonnteGuideModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Webhook Endpoint Box */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                Target Webhook URL BEST CRM:
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={webhookUrl}
                  className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono px-3 py-2 rounded-lg text-slate-800 dark:text-slate-200 select-all outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyWebhook}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedWebhook ? "Tersalin!" : "Salin URL"}</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-400">
                Gunakan URL ini di pengaturan Webhook perangkat WhatsApp Anda di dashboard Fonnte.
              </p>
            </div>

            {/* Step by Step Instructions */}
            <div className="space-y-3 text-xs">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-blue-500 text-white text-[10px] flex items-center justify-center font-bold">1</span>
                Langkah Setting di Dashboard Fonnte:
              </h4>
              <div className="pl-6 space-y-2 text-slate-600 dark:text-slate-400 leading-relaxed">
                <p>1. Buka dashboard Fonnte di <a href="https://md.fonnte.com" target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline font-semibold inline-flex items-center gap-0.5">md.fonnte.com <ExternalLink className="w-2.5 h-2.5" /></a> dan login ke akun Anda.</p>
                <p>2. Masuk ke menu <strong>Device</strong>, lalu pilih perangkat WhatsApp Anda yang aktif.</p>
                <p>3. Klik tombol <strong>Edit</strong> pada baris device WhatsApp Anda.</p>
                <p>4. Tempel (Paste) URL Webhook di atas ke kolom <strong>Webhook URL</strong>.</p>
                <p>5. <strong>Penting:</strong> Pastikan opsi <strong>Auto Read</strong> disetel ke <strong>"On"</strong> (aktif). Di Fonnte <em>tidak ada centang "Incoming Message"</em> karena Fonnte otomatis mem-forward semua pesan masuk ke Webhook.</p>
                <p>6. Klik <strong>Simpan / Save</strong>.</p>
              </div>

              <h4 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 pt-2">
                <span className="w-5 h-5 rounded-full bg-emerald-500 text-white text-[10px] flex items-center justify-center font-bold">2</span>
                Cara Kerja Otomatisasi Lead di BEST CRM:
              </h4>
              <div className="pl-6 space-y-2 text-slate-600 dark:text-slate-400 leading-relaxed">
                <div className="p-2.5 rounded-lg bg-emerald-500/5 border border-emerald-500/20 text-[11px] space-y-1.5">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                    ✓ Otomatis Menjadi Lead Baru:
                  </p>
                  <p>
                    Setiap nomor baru yang mengirim pesan ke WhatsApp otomatis didaftarkan sebagai <strong>Lead Baru</strong> di status <strong>Cold Leads</strong> dengan sumber <strong>WhatsApp / Fonnte</strong> dan tahap Follow Up 1.
                  </p>
                </div>

                <div className="p-2.5 rounded-lg bg-blue-500/5 border border-blue-500/20 text-[11px] space-y-1.5">
                  <p className="font-semibold text-blue-700 dark:text-blue-300">
                    ✓ Pembagian Tim Sales Otomatis:
                  </p>
                  <p>
                    Lead yang masuk otomatis dialokasikan ke anggota Sales aktif secara adil bergilir (Round-Robin).
                  </p>
                </div>

                <div className="p-2.5 rounded-lg bg-purple-500/5 border border-purple-500/20 text-[11px] space-y-1.5">
                  <p className="font-semibold text-purple-700 dark:text-purple-300">
                    ✓ Pencatatan Riwayat Percakapan:
                  </p>
                  <p>
                    Isi pesan konsumen otomatis dicatat di catatan riwayat follow-up lead dan log aktivitas sistem.
                  </p>
                </div>

                <div className="p-2.5 rounded-lg bg-amber-500/5 border border-amber-500/20 text-[11px] space-y-1.5">
                  <p className="font-semibold text-amber-700 dark:text-amber-300">
                    ✓ Deteksi Lead Lama:
                  </p>
                  <p>
                    Jika nomor WhatsApp sudah ada di database, sistem tidak menduplikasi data, melainkan langsung memperbarui riwayat follow up lead tersebut.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setShowFonnteGuideModal(false);
                  setShowSimulateModal(true);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer shadow-xs flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Uji Simulasi Sekarang</span>
              </button>

              <button
                type="button"
                onClick={() => setShowFonnteGuideModal(false)}
                className="px-4 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lead Detail Slide-over / Modal */}
      {selectedLeadDetail && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 font-bold">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {selectedLeadDetail.nama}
                  </h3>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {selectedLeadDetail.nomorWa}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLeadDetail(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Status Leads</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm mt-0.5 inline-block">
                  {selectedLeadDetail.status}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Proyek Diminati</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs mt-0.5 inline-block">
                  {selectedLeadDetail.namaProyek || "Semua Proyek"}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Sumber Leads</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs mt-0.5 inline-block">
                  {selectedLeadDetail.sumberLeads}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Sales PIC</span>
                <span className="font-semibold text-purple-600 dark:text-purple-400 text-xs mt-0.5 inline-block">
                  {selectedLeadDetail.assignedSalesName || "Adit Nugroho"}
                </span>
              </div>
            </div>

            {/* 1-Click Quality Classification in Lead Detail Modal */}
            {selectedLeadDetail.status !== "Booking" && selectedLeadDetail.status !== "Closing" && (() => {
              const resolvedQ = resolveLeadQuality(selectedLeadDetail);
              return (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Kualitas Lead:</span>
                      <span
                        className={`px-2 py-0.5 rounded font-extrabold text-[10px] ${
                          resolvedQ === "Spam"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            : resolvedQ === "NQ"
                              ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                              : resolvedQ === "Suspect"
                                ? "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                                : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        }`}
                      >
                        {resolvedQ === "Progressed" ? "Valid (Terkualifikasi)" : resolvedQ}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleClassifyLeadQuality(selectedLeadDetail, "Suspect")}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer border ${
                          resolvedQ === "Suspect"
                            ? "bg-sky-600 text-white border-sky-600"
                            : "bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800"
                        }`}
                      >
                        👀 Suspect
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClassifyLeadQuality(selectedLeadDetail, "Spam", "Spam Promosi / Tidak Jelas")}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer border ${
                          resolvedQ === "Spam"
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                        }`}
                      >
                        🚫 Spam
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClassifyLeadQuality(selectedLeadDetail, "NQ", "Tidak Memenuhi Kualifikasi")}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer border ${
                          resolvedQ === "NQ"
                            ? "bg-slate-700 text-white border-slate-700"
                            : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        ❄️ NQ
                      </button>
                    </div>
                  </div>
                  {(resolvedQ === "Spam" || resolvedQ === "NQ") && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[9px] font-semibold text-slate-400">Alasan:</span>
                      {(resolvedQ === "Spam" ? SPAM_REASON_PRESETS : NQ_REASON_PRESETS).map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => handleClassifyLeadQuality(selectedLeadDetail, resolvedQ, reason)}
                          className={`px-1.5 py-0.5 rounded text-[9px] font-semibold cursor-pointer border ${
                            selectedLeadDetail.nqReason === reason
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          {reason}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Quick Stepper Bar in Modal */}
            <div className="p-3 rounded-xl bg-gradient-to-r from-orange-500/10 via-amber-500/10 to-orange-500/10 border border-orange-200/60 dark:border-orange-900/40 flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] text-orange-600 dark:text-orange-400 block font-bold uppercase">Tangga Follow Up</span>
                <span className="font-extrabold text-slate-800 dark:text-slate-100 text-xs">
                  Tahap {selectedLeadDetail.followUpStage || 1} dari 14
                </span>
              </div>
              {(selectedLeadDetail.followUpStage || 1) < 14 && (
                <button
                  type="button"
                  onClick={() => {
                    handleQuickStepUp(selectedLeadDetail);
                    setSelectedLeadDetail({
                      ...selectedLeadDetail,
                      followUpStage: (selectedLeadDetail.followUpStage || 1) + 1
                    });
                  }}
                  className="bg-orange-600 hover:bg-orange-700 text-white font-extrabold text-[11px] py-1.5 px-3 rounded-lg flex items-center gap-1 shadow-sm active:scale-95 transition cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 fill-white" />
                  <span>⚡ Naik ke FU-{(selectedLeadDetail.followUpStage || 1) + 1}</span>
                </button>
              )}
            </div>

            {/* Riwayat Follow-Up */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Riwayat Follow-Up ({selectedLeadDetail.followUpHistory?.length || 0})
              </h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {selectedLeadDetail.followUpHistory && selectedLeadDetail.followUpHistory.length > 0 ? (
                  selectedLeadDetail.followUpHistory.slice().reverse().map((hist: any, idx: number) => (
                    <div key={hist.id || idx} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 text-[11px] space-y-1">
                      <div className="flex items-center justify-between text-slate-400 text-[10px]">
                        <span>{formatTime(hist.date)}</span>
                        <span className="font-semibold text-slate-600 dark:text-slate-300">{hist.performedBy || "Gateway"}</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{hist.note}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-slate-400 italic">Belum ada catatan follow up.</p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedLeadDetail(null)}
                className="px-4 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {qualityToast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl border border-emerald-500/40 text-xs font-bold animate-in fade-in slide-in-from-bottom-2 duration-150">
          {qualityToast}
        </div>
      )}

    </div>
  );
};
