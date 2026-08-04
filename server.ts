import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import fs from "fs";
import { initializeApp } from "firebase/app";
import { getFirestore, collection, doc, setDoc, getDocs, getDoc } from "firebase/firestore";

dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

// Initialize Firebase SDK on the server using local config
const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "firebase-applet-config.json"), "utf8")
);
const appFirebase = initializeApp(firebaseConfig);
const db = getFirestore(appFirebase, firebaseConfig.firestoreDatabaseId);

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
          model: "gemini-3.5-flash",
          contents: extractionPrompt,
          config: {
            responseMimeType: "application/json",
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
