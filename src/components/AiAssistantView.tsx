import React, { useState } from "react";
import { 
  Sparkles, 
  Send, 
  Bot, 
  User, 
  BookOpen, 
  Coins, 
  FileText, 
  ArrowRightLeft, 
  UserCheck, 
  Building2,
  Trash2,
  MessageSquare
} from "lucide-react";
import { useCRM } from "../context/CRMContext";

interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  time: string;
}

export const AiAssistantView: React.FC = () => {
  const { leads, projects } = useCRM();

  // Selected Lead to automatically include in prompt context
  const [contextLeadId, setContextLeadId] = useState("");
  const [activePreset, setActivePreset] = useState("SOP Pembagian & Follow Up");

  // Chat message history
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "m-1",
      sender: "ai",
      text: "Halo! Saya adalah Asisten AI Properti BEST CRM. Saya siap membantu Anda menganalisa data leads, menyusun copywriting follow-up, menghitung simulasi KPR, atau menjelaskan SOP operasional tim.",
      time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    }
  ]);

  const [promptText, setPromptText] = useState("");
  const [replyLoading, setReplyLoading] = useState(false);

  // Quick Action triggers
  const executePresetPrompt = (preset: string) => {
    let text = "";
    const activeLead = leads.find(l => l.id === contextLeadId);
    const leadContextStr = activeLead 
      ? `Data Klien Terpilih: Nama=${activeLead.nama}, WA=${activeLead.nomorWa}, Pekerjaan=${activeLead.pekerjaan}, Domisili=${activeLead.domisili}, Proyek Minat=${activeLead.namaProyek}, Skema Bayar=${activeLead.pembayaran}, Status Pipeline=${activeLead.status}, Catatan=${activeLead.catatan || 'tidak ada'}.\n\n`
      : "Klien aktif: Belum dipilih.\n\n";

    if (preset === "sop") {
      text = "Tolong jelaskan secara ringkas SOP pembagian Leads CRM di BEST Property, khusus untuk alur tindak lanjut tahap 1 s/d 14.";
    } else if (preset === "kpr") {
      text = leadContextStr + "Bantu hitungkan simulasi cicilan KPR kasar untuk data klien di atas. Jika asumsi harga rumah 800 Juta, suku bunga KPR BCA 5.5% fixed 3 tahun, tenor 15 tahun dan DP 10%. Jelaskan secara santun untuk dikirimkan melalui WhatsApp.";
    } else if (preset === "copywriting") {
      text = leadContextStr + "Buat draft pesan WhatsApp follow-up yang sangat ramah dan persuasif untuk mengingatkan klien di atas agar segera melaksanakan Survey Show Unit properti pada akhir pekan ini.";
    } else if (preset === "laporan") {
      text = "Analisis Laporan Performa Leads di BEST CRM: Berapa persentase Cold, Warm, Hot Lead, serta jumlah Survey, Booking, dan Closing dalam 1 minggu hingga 1 bulan terakhir? Berikan penjelasan mendalam dan saran untuk meningkatkan persentase konversi.";
    } else if (preset === "counts") {
      text = "Berapa jumlah total Cold Leads, Warm Leads, Hot Leads, Survey, Booking, hingga Closing saat ini, serta rincian perubahan dalam 1 minggu dan 1 bulan terakhir?";
    }

    setPromptText(text);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptText.trim() || replyLoading) return;

    const userMsg: ChatMessage = {
      id: "u-" + Date.now(),
      sender: "user",
      text: promptText,
      time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages(prev => [...prev, userMsg]);
    const inputPrompt = promptText;
    setPromptText("");
    setReplyLoading(true);

    // Build real-time CRM Context Payload
    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const getStatusCount = (list: typeof leads) => ({
      coldLeads: list.filter(l => l.status === "Cold Leads").length,
      warmLeads: list.filter(l => l.status === "Warm Leads").length,
      hotLeads: list.filter(l => l.status === "Hot Leads").length,
      survey: list.filter(l => l.status === "Survey").length,
      booking: list.filter(l => l.status === "Booking").length,
      closing: list.filter(l => l.status === "Closing").length,
      batal: list.filter(l => l.status === "Batal").length,
      totalLeads: list.length,
    });

    const parseLeadDate = (dateStr: string) => {
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? now : d;
    };

    const leadsLast7Days = leads.filter(l => parseLeadDate(l.createdAt) >= oneWeekAgo);
    const leadsLast30Days = leads.filter(l => parseLeadDate(l.createdAt) >= oneMonthAgo);

    const totalStats = getStatusCount(leads);
    const stats7Days = getStatusCount(leadsLast7Days);
    const stats30Days = getStatusCount(leadsLast30Days);

    const activeLead = leads.find(l => l.id === contextLeadId);

    const crmContextPayload = {
      overallDatabaseStats: totalStats,
      statsLast1Week_7Days: stats7Days,
      statsLast1Month_30Days: stats30Days,
      selectedActiveLead: activeLead ? {
        nama: activeLead.nama,
        nomorWa: activeLead.nomorWa,
        status: activeLead.status,
        sumber: activeLead.sumber,
        proyek: activeLead.namaProyek,
        salesAssigned: activeLead.salesAssigned,
        pembayaran: activeLead.pembayaran,
      } : null,
      totalProjectsCount: projects.length,
      availableProjects: projects.map(p => p.nama),
    };

    try {
      const customKey = localStorage.getItem("custom_gemini_api_key") || "";
      const response = await fetch("/api/gemini/general", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(customKey ? { "x-gemini-api-key": customKey } : {})
        },
        body: JSON.stringify({ 
          prompt: inputPrompt,
          crmContext: crmContextPayload
        }),
      });

      let data: any = {};
      const contentType = response.headers.get("content-type");
      if (contentType && contentType.includes("application/json")) {
        data = await response.json();
      } else {
        const textErr = await response.text().catch(() => "");
        data = { error: textErr || `HTTP status ${response.status}` };
      }
      
      let responseText = "";
      if (!response.ok || data.success === false) {
        responseText = `⚠️ **Gagal terhubung dengan Layanan AI**\n\nDetail Error: *${data.error || "Unknown server error"}*\n\n**Solusi Penanganan:**\n1. Pastikan **GEMINI_API_KEY** yang Anda masukkan di panel Pengaturan (Secrets panel) adalah kunci API yang valid dari Google AI Studio.\n2. Jika Anda baru saja memperbarui kunci API, muat ulang (refresh) halaman aplikasi ini untuk memastikan konfigurasi baru dimuat sepenuhnya.`;
      } else {
        responseText = data.text || "Asisten AI tidak memberikan tanggapan. Coba periksa kembali API Key Anda.";
      }
      
      setMessages(prev => [...prev, {
        id: "ai-" + Date.now(),
        sender: "ai",
        text: responseText,
        time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      }]);

    } catch (err: any) {
      setMessages(prev => [...prev, {
        id: "ai-err-" + Date.now(),
        sender: "ai",
        text: `Koneksi asisten AI terputus (${err.message || "Network error"}). Silakan pastikan server Anda berjalan normal dan GEMINI_API_KEY terkonfigurasi di pengaturan secrets panel.`,
        time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      }]);
    } finally {
      setReplyLoading(false);
    }
  };

  const clearChatHistory = () => {
    if (confirm("Kosongkan riwayat percakapan Anda dengan Asisten AI?")) {
      setMessages([
        {
          id: "m-1",
          sender: "ai",
          text: "Halo! Saya adalah Asisten AI Properti BEST CRM. Saya siap membantu Anda menganalisa data leads, menyusun copywriting follow-up, menghitung simulasi KPR, atau menjelaskan SOP operasional tim.",
          time: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        }
      ]);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 font-sans tracking-tight">
            <Sparkles className="w-5 h-5 text-orange-500 animate-pulse shrink-0" />
            <span>AI Copywriter & Analyst</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Automasi draf penawaran, analisis kelemahan negosiasi, dan skema KPR secara instan di satu tempat.</p>
        </div>

        <button
          onClick={clearChatHistory}
          className="bg-white dark:bg-slate-900 hover:bg-slate-50 border border-slate-205 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold text-[10.5px] p-2 px-3 rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>Hapus Riwayat Chat</span>
        </button>
      </div>

      {/* Grid: Context & AI Controls vs Conversational Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* Column Left: Select Context & Prompt Templates */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-4">
          
          {/* Section 1: Lead context injector */}
          <div className="space-y-2">
            <label className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Injeksi Konteks Data Klien</label>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Pilih prospek klien dari database CRM Anda saat ini untuk otomatis menyematkan data profil mereka ke dalam perintah prompt AI.
            </p>
            <select
              value={contextLeadId}
              onChange={(e) => setContextLeadId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs rounded-lg text-slate-800 dark:text-slate-100 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">-- Tanpa Konteks Klien (Chat Bebas) --</option>
              {leads.map(l => (
                <option key={l.id} value={l.id}>{l.nama} ({l.namaProyek} - {l.status})</option>
              ))}
            </select>
          </div>

          {/* Section 2: Recommended templates triggers */}
          <div className="space-y-2.5 pt-3.5 border-t border-slate-100 dark:border-slate-800">
            <label className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">Gunakan Template Perintah Cepat</label>
            
            <button
              onClick={() => executePresetPrompt("laporan")}
              className="w-full p-3 text-left bg-purple-50/50 dark:bg-purple-950/30 hover:bg-purple-100/60 rounded-xl border border-purple-200 dark:border-purple-800/60 flex items-start gap-2.5 transition-all text-xs"
            >
              <Sparkles className="w-4.5 h-4.5 text-purple-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold text-purple-900 dark:text-purple-200 block">Analisis Laporan Leads (1 W/1 M)</strong>
                <span className="text-[10px] text-purple-700/80 dark:text-purple-300/80 block mt-0.5">Menganalisis rasio Cold/Warm/Hot, Survey, Booking, dan tren konversi.</span>
              </div>
            </button>

            <button
              onClick={() => executePresetPrompt("counts")}
              className="w-full p-3 text-left bg-slate-50 dark:bg-slate-950 hover:bg-slate-100/80 rounded-xl border border-slate-150 dark:border-slate-800 flex items-start gap-2.5 transition-all text-xs"
            >
              <MessageSquare className="w-4.5 h-4.5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold text-slate-850 dark:text-slate-200 block">Rekap Jumlah Cold/Warm/Hot & Survey</strong>
                <span className="text-[10px] text-slate-450 block mt-0.5">Menampilkan angka real-time Cold, Warm, Hot, Survey & Booking saat ini.</span>
              </div>
            </button>

            <button
              onClick={() => executePresetPrompt("sop")}
              className="w-full p-3 text-left bg-slate-50 dark:bg-slate-950 hover:bg-slate-100/80 rounded-xl border border-slate-150 dark:border-slate-800 flex items-start gap-2.5 transition-all text-xs"
            >
              <BookOpen className="w-4.5 h-4.5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold text-slate-850 dark:text-slate-200 block">SOP CRM Properti Indonesia</strong>
                <span className="text-[10px] text-slate-450 block mt-0.5">Penjelasan alur kerja tindak lanjut skala follow up komprehensif.</span>
              </div>
            </button>

            <button
              onClick={() => executePresetPrompt("kpr")}
              className="w-full p-3 text-left bg-slate-50 dark:bg-slate-950 hover:bg-slate-100/80 rounded-xl border border-slate-150 dark:border-slate-800 flex items-start gap-2.5 transition-all text-xs"
            >
              <Coins className="w-4.5 h-4.5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold text-slate-850 dark:text-slate-200 block">Kalkulator Simulasi Cicilan KPR</strong>
                <span className="text-[10px] text-slate-450 block mt-0.5">Draf rincian nominal cicilan, bunga, dan DP untuk calon pembeli.</span>
              </div>
            </button>

            <button
              onClick={() => executePresetPrompt("copywriting")}
              className="w-full p-3 text-left bg-slate-50 dark:bg-slate-950 hover:bg-slate-100/80 rounded-xl border border-slate-150 dark:border-slate-800 flex items-start gap-2.5 transition-all text-xs"
            >
              <FileText className="w-4.5 h-4.5 text-orange-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold text-slate-850 dark:text-slate-200 block">Draft WhatsApp Follow-Up Ramah</strong>
                <span className="text-[10px] text-slate-450 block mt-0.5">Copywriting persuasif mengajak calon klien melakukan survey lokasi.</span>
              </div>
            </button>

          </div>

        </div>

        {/* Column Right: Interactive Chat Sandbox Frame */}
        <div className="bg-white dark:bg-slate-900 border border-slate-205 dark:border-slate-800 rounded-2xl shadow-sm xl:col-span-2 flex flex-col h-[75vh] justify-between overflow-hidden">
          
          {/* Chat Header info */}
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <Bot className="w-5 h-5 text-orange-500 animate-pulse shrink-0" />
              <div>
                <h3 className="text-xs font-bold text-slate-100 uppercase tracking-widest leading-none">Gemini LLM Sandbox</h3>
                <span className="text-[10px] text-slate-400 font-semibold leading-none">Terhubung dengan aman lewat Server API</span>
              </div>
            </div>
            
            {contextLeadId && (
              <span className="text-[9px] bg-blue-950 text-blue-400 font-bold px-2.5 py-1 rounded-full border border-blue-900/40">
                Context Active: {leads.find(l=>l.id===contextLeadId)?.nama}
              </span>
            )}
          </div>

          {/* Chat Messages Scrolling box */}
          <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-slate-50/50 dark:bg-slate-950/20">
            {messages.map((m) => {
              const iconBox = m.sender === 'ai' 
                ? <Bot className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                : <User className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />;

              return (
                <div 
                  key={m.id} 
                  className={`flex items-start gap-2.5 max-w-[85%] ${
                    m.sender === 'user' ? "ml-auto flex-row-reverse" : ""
                  }`}
                >
                  <div className={`p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-805 shrink-0 shadow-xs`}>
                    {iconBox}
                  </div>
                  
                  <div className={`space-y-1`}>
                    <div className={`p-3.5 rounded-2xl text-xs sm:text-xs leading-relaxed font-sans shadow-xs whitespace-pre-wrap ${
                      m.sender === 'user' 
                        ? "bg-slate-900 text-white rounded-tr-none dark:bg-blue-600 dark:text-white" 
                        : "bg-white text-slate-850 border border-slate-150 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-200 rounded-tl-none font-medium"
                    }`}>
                      {m.text}
                    </div>
                    <span className={`text-[9px] text-slate-405 block font-semibold ${m.sender === 'user' ? "text-right" : ""}`}>{m.time}</span>
                  </div>
                </div>
              );
            })}

            {replyLoading && (
              <div className="flex items-start gap-2.5">
                <div className="p-1 rounded bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                  <Bot className="w-4 h-4 text-orange-500 animate-spin" />
                </div>
                <div className="bg-white border dark:bg-slate-900 dark:border-slate-800 rounded-xl rounded-tl-none p-3.5 text-xs text-slate-400 animate-pulse flex items-center gap-1.5 font-medium">
                  <span>Asisten Gemini sedang menyusun dokumen tanggapan...</span>
                </div>
              </div>
            )}
          </div>

          {/* Form input bottom row */}
          <form onSubmit={handleSendMessage} className="p-3 bg-white dark:bg-slate-900 border-t border-slate-150 dark:border-slate-800/80 flex gap-2 shrink-0">
            <input
              type="text"
              required
              disabled={replyLoading}
              placeholder={contextLeadId ? "Ketik pertanyaan Anda tentang Klien terpilih..." : "Tanyakan simulasi KPR, copywriting WhatsApp harian..."}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              className="flex-1 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 rounded-xl focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={replyLoading || !promptText.trim()}
              className="px-4 py-2 bg-blue-800 hover:bg-blue-900 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1 shadow-sm transition-all"
            >
              <span>Kirim</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

        </div>

      </div>

    </div>
  );
};
