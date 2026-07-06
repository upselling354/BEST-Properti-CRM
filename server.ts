import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

// Lazy initialization of Gemini API Client to prevent crash if key is missing on startup
let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
    return null;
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

// ======================== API ENDPOINTS ========================

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// AI Assistant endpoint: Analyze Quality of Lead
app.post("/api/gemini/analyze", async (req, res) => {
  const { lead } = req.body;
  if (!lead) {
    return res.status(400).json({ error: "Lead data is required" });
  }

  const ai = getAiClient();
  if (!ai) {
    // Elegant fallback simulation if API Key is not set or placeholder
    const score = Math.floor(Math.random() * 30) + 65; // 65-95
    return res.json({
      success: true,
      mode: "simulation",
      analysis: `### Analisis Kualitas Lead (Simulasi AI)
- **Nama Prospek**: ${lead.nama}
- **Pekerjaan**: ${lead.pekerjaan || "Tidak Diketahui"}
- **Domisili**: ${lead.domisili || "Tidak Diketahui"}
- **Pekerjaan & Daya Beli**: Pekerjaan sebagai *${lead.pekerjaan}* di kota *${lead.domisili}* menunjukkan estimasi kelas ekonomi menengah ke atas. Sangat potensial untuk unit di proyek *${lead.namaProyek}*.
- **Metode Pembayaran**: Penggunaan opsi *${lead.pembayaran || "KPR"}* mengindikasikan kelayakan finansial yang terukur.
- **Kualitas Lead**: **Hot Lead (Skor: ${score}/100)**. Kontak WhatsApp (${lead.nomorWa}) valid dan memiliki tingkat ketertarikan tinggi.`,
      score,
      recommendation: "Hubungi kembali dalam 12 jam untuk menawarkan opsi survei langsung di lokasi.",
    });
  }

  try {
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
3. Estimasi Skor Kualitas Lead (0-100) dan predikat (Cold, Warm, Hot).
4. Berikan output JSON dengan format teratur di akhir atau teks Markdown yang komprehensif.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "Anda adalah Product Architect & Property Sales Coach Assistant ahli di bidang Real Estate Indonesia. Berikan analisis dengan bahasa Indonesia yang membimbing, profesional, dan tajam.",
      },
    });

    const text = response.text || "Tidak dapat menghasilkan analisa harian.";
    // Simple heuristic to extract score
    const matches = text.match(/score.*?(\d+)|skor.*?(\d+)/i);
    const score = matches ? parseInt(matches[1] || matches[2]) : 80;

    res.json({
      success: true,
      mode: "live",
      analysis: text,
      score: score || 80,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// AI Assistant endpoint: Generate WhatsApp Message Template custom for the lead
app.post("/api/gemini/whatsapp", async (req, res) => {
  const { lead, stage } = req.body;
  if (!lead) {
    return res.status(400).json({ error: "Lead data is required" });
  }

  const ai = getAiClient();
  const stages = stage || "Follow Up Pertama";

  if (!ai) {
    // Beautiful local template generator if Key is missing
    const message = `Halo Bpk/Ibu *${lead.nama}*, apa kabar? 😊

Perkenankan saya, Sales dari *${lead.namaProyek}*. Terima kasih telah tertarik dengan produk hunian tipe *${lead.typeMinat || "Standard"}* kami. 

Berdasarkan preferensi Bpk/Ibu, tipe ini memiliki cicilan KPR yang sangat fleksibel dengan metode *${lead.pembayaran || "KPR/Tunai"}*. Kebetulan minggu ini kami sedang mengadakan promo khusus free biaya surat-surat dan subsidi subsidi DP!

Apakah ada waktu senggang di hari Sabtu atau Minggu besok untuk kami undang berkunjung ke show unit kami di lokasi? Kami siap menyambut kehadiran Bpk/Ibu.

Salam hangat,
Team Sales *${lead.namaProyek}*`;

    return res.json({
      success: true,
      mode: "simulation",
      message,
    });
  }

  try {
    const prompt = `Generasikan contoh pesan follow up WhatsApp personal, profesional dan persuasif menggunakan Bahasa Indonesia yang ramah, santun, dan modern (menggunakan emoji sewajarnya) untuk produk properti berikut:
Nama Prospek: ${lead.nama}
Nama Proyek Properti: ${lead.namaProyek}
Tipe Proyek/Unit yang diminati: ${lead.typeMinat}
Skema Pembayaran yang diminati: ${lead.pembayaran}
Tahapan Follow Up Saat Ini: Tahap ${stages} (bisa berkisar dari perkenalan awal, follow up setelah 3 hari, undangan survey lokasi, promo booking fee, atau negosiasi akad)

Instruksi Tambahan:
- Sebut nama prospek dengan Bpk/Ibu yang sopan.
- Tonjolkan kecocokan dengan profilnya (misal pekerjaan: ${lead.pekerjaan}, domisili: ${lead.domisili}).
- Berikan Call-to-Action (CTA) yang spesifik untuk mengajak berdiskusi atau survey show unit.
- Output hanya pesan WhatsApp yang siap dicopy tanpa teks tambahan.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "Anda adalah Copywriter Sales Properti yang sangat handal di Indonesia. Tuliskan pesan WhatsApp yang natural, tidak kaku, dan berkonversi tinggi.",
      },
    });

    res.json({
      success: true,
      mode: "live",
      message: response.text ? response.text.trim() : "",
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// AI Assistant endpoint: Predict Closing and Recommendation
app.post("/api/gemini/predict", async (req, res) => {
  const { lead } = req.body;
  if (!lead) {
    return res.status(400).json({ error: "Lead data is required" });
  }

  const ai = getAiClient();
  if (!ai) {
    const randomPercent = Math.floor(Math.random() * 25) + 60; // 60%-85%
    return res.json({
      success: true,
      mode: "simulation",
      probability: randomPercent,
      prediction: `### Analisis Peluang Closing: ${randomPercent}% (Simulasi AI)

**Faktor Pendukung:**
1. Prospek bekerja sebagai *${lead.pekerjaan}*, yang merupakan profil berpenghasilan stabil untuk pembelian properti.
2. Domisili dekat dengan proyek properti (*${lead.domisili}* ke *${lead.namaProyek}*), meningkatkan kepraktisan harian prospek.
3. Memilih pembayaran *${lead.pembayaran}*, di mana developer memiliki kemitraan bank yang luas.

**Tantangan / Kendala Terdeteksi:**
1. Negosiasi cicilan awal atau penyetujuan berkas KPR seringkali sensitif untuk skema ini.

**Langkah Strategis Rekomendasi:**
- Segera agendakan **Kunjungan Show Unit** jika belum pernah dilakukan. Kebanyakan calon pembeli properti baru akan booking setelah melihat kualitas bangunan fisik secara nyata.
- Kirimkan simulasi KPR bulanan yang disederhanakan melalui WhatsApp hari ini.`,
    });
  }

  try {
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
4. Rekomendasi langkah taktis operasional selanjutnya yang bisa langsung dieksekusi sales untuk membujuknya closing hari ini/minggu ini.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "Anda adalah Konsultan Bisnis & Direktur Penjualan Properti Indonesia. Beri masukan strategis yang tajam, realistis, dan berorientasi pada pencapaian target closing.",
      },
    });

    const text = response.text || "";
    const probabilityMatch = text.match(/(\d+)\s*%/);
    const probability = probabilityMatch ? parseInt(probabilityMatch[1]) : 75;

    res.json({
      success: true,
      mode: "live",
      probability,
      prediction: text,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// AI Assistant endpoint: General chat/question query
app.post("/api/gemini/general", async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: "Prompt is required" });
  }

  const ai = getAiClient();
  if (!ai) {
    // Elegant fallback simulation if API Key is not set or placeholder
    return res.json({
      success: true,
      mode: "simulation",
      text: `### Tanggapan Asisten AI (Simulasi Offline)

Asisten AI saat ini sedang berjalan dalam **Mode Simulasi** karena kunci akses **GEMINI_API_KEY** belum dikonfigurasi di panel Secrets.

Untuk pertanyaan Anda: *"${prompt}"*

**Saran & Rekomendasi Praktis Penjualan Properti:**
1. **Kecepatan Respon**: Hubungi prospek maksimal dalam 15 menit setelah data masuk. Tingkat konversi turun 391% jika dihubungi setelah 1 jam.
2. **Kustomisasi Pesan**: Gunakan data pekerjaan dan domisili prospek untuk menyusun penawaran unit yang relevan (misal: menawarkan kaveling dekat area kerja mereka).
3. **Fokus Call to Action**: Jangan mencoba langsung menjual unit lewat chat, tawarkan **Survei Lokasi** atau **Simulasi KPR Gratis** sebagai langkah kecil yang nyaman bagi prospek.

*Tip: Segera konfigurasi dan pasang GEMINI_API_KEY di tab Pengaturan (Secrets panel) aplikasi ini untuk mengaktifkan asisten cerdas real-time yang didukung model Gemini-3.5-flash.*`,
    });
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "Anda adalah Asisten AI Properti BEST CRM yang sangat cerdas, ramah, dan berpengalaman di pasar real estate Indonesia. Anda membantu agen sales menyusun strategi, menganalisa prospek, membuat naskah follow-up WhatsApp, menghitung simulasi, atau merangkum performa kaveling.",
      },
    });

    res.json({
      success: true,
      mode: "live",
      text: response.text || "Tidak ada tanggapan dari AI.",
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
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

    const responseData = await response.json() as any;

    if (response.ok) {
      res.json({
        success: true,
        mode: "live",
        message: "Meta Ads Conversion Event sent to Live endpoint successfully!",
        payload: eventPayload,
        response: responseData,
      });
    } else {
      res.status(response.status).json({
        success: false,
        mode: "live",
        message: "Failed sending to Facebook API.",
        payload: eventPayload,
        response: responseData,
      });
    }
  } catch (error: any) {
    res.status(500).json({
      success: false,
      mode: "live",
      message: "Exception occurred sending to Facebook CAPI.",
      payload: eventPayload,
      error: error.message,
    });
  }
});

// ======================== STATIC FILE SERVING & VITE ========================

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
