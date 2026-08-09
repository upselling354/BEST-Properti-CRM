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
  EyeOff
} from "lucide-react";
import { collection, onSnapshot, query, orderBy, doc, setDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { useCRM } from "../context/CRMContext";
import { ChatConversation, ChatMessage } from "../types";

export const ChatCrmView: React.FC = () => {
  const { currentUser, leads } = useCRM();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<ChatConversation | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [showSimulateModal, setShowSimulateModal] = useState(false);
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
    const response = await fetch(url, options);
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

  const handleTestConnection = async () => {
    setTestingConn(true);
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
    } catch (err: any) {
      setConnTestResult({
        success: false,
        provider: activeProvider,
        status: "ERROR",
        phone: devicePhone,
        lastChecked: new Date().toISOString(),
        message: "Gagal terhubung ke backend: " + err.message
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

  // Realtime listener for device connection status
  useEffect(() => {
    const devDocRef = doc(db, "chat_devices", "device-1");
    const unsubscribe = onSnapshot(devDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setDeviceStatus(data.status || "CONNECTED");
      } else {
        fetchDeviceStatus();
      }
    }, () => {
      fetchDeviceStatus();
    });

    return () => unsubscribe();
  }, []);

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
      await fetch("/api/chat/toggle-device-status", {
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
    const convRef = collection(db, "chat_conversations");
    const q = query(convRef, orderBy("updatedAt", "desc"));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const convList: ChatConversation[] = [];
      snapshot.forEach((docSnap) => {
        convList.push({ id: docSnap.id, ...docSnap.data() } as ChatConversation);
      });

      setConversations(convList);

      // Auto seed default initial conversations if collection is empty
      if (convList.length === 0) {
        seedInitialConversations();
      }
    }, (err) => {
      console.warn("Firestore conversations snapshot warning:", err);
    });

    return () => unsubscribe();
  }, []);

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

    const msgRef = collection(db, "chat_messages");
    const q = query(msgRef, where("conversationId", "==", selectedConversation.id), orderBy("createdAt", "asc"));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgList: ChatMessage[] = [];
      snapshot.forEach((docSnap) => {
        msgList.push({ id: docSnap.id, ...docSnap.data() } as ChatMessage);
      });
      setMessages(msgList);
    }, (err) => {
      console.warn("Firestore messages snapshot warning:", err);
    });

    // Reset unread count when CS selects conversation
    if (selectedConversation.unreadCount > 0) {
      setDoc(doc(db, "chat_conversations", selectedConversation.id), { unreadCount: 0 }, { merge: true }).catch(console.warn);
    }

    return () => unsubscribe();
  }, [selectedConversation?.id]);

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

      if (!resData.success) {
        console.error("Failed to send message:", resData);
      }
    } catch (err) {
      console.error("Error sending message:", err);
    } finally {
      setIsSending(false);
    }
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
        setShowSimulateModal(false);
        setSimMessage("");
      }
    } catch (err) {
      console.error("Simulate inbound error:", err);
    } finally {
      setSimulating(false);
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
  const formatTime = (isoString?: string) => {
    if (!isoString) return "";
    const date = new Date(isoString);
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
                        <h3 className={`text-xs font-semibold truncate ${isSelected ? "text-emerald-700 dark:text-emerald-400" : "text-slate-900 dark:text-slate-100"}`}>
                          {conv.customerName || conv.phone}
                        </h3>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatTime(conv.lastMessageAt)}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {conv.lastMessage || "Pesan baru..."}
                      </p>

                      <div className="flex items-center justify-between mt-1.5">
                        <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                          <Phone className="w-2.5 h-2.5 text-emerald-500" />
                          {conv.phone}
                        </span>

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
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {selectedConversation.customerName || selectedConversation.phone}
                      </h2>
                      {matchedLead && (
                        <span className="bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 text-[10px] font-semibold px-2 py-0.5 rounded">
                          {matchedLead.status}
                        </span>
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
                        CS ARCADIA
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
                [DEV TEST] Simulasi Webhook Pesan Masuk
              </h3>
              <button
                type="button"
                onClick={() => setShowSimulateModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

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
                  className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowSimulateModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSimulateInbound}
                disabled={simulating}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer shadow-xs"
              >
                {simulating ? "Mengirim..." : "Kirim Simulasi Webhook"}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
