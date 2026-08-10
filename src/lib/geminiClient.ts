import { GoogleGenAI } from "@google/genai";

export function parseGeminiError(error: any): string {
  if (!error) return "Gagal terhubung ke Google Gemini API.";
  let msg = typeof error === "string" ? error : error.message || String(error);

  try {
    const jsonStart = msg.indexOf("{");
    if (jsonStart !== -1) {
      const parsed = JSON.parse(msg.substring(jsonStart));
      if (parsed && parsed.error) {
        const code = parsed.error.code;
        const status = parsed.error.status;
        const detailMsg = parsed.error.message || "";

        if (code === 401 || status === "UNAUTHENTICATED" || detailMsg.includes("invalid authentication")) {
          return "API Key Google Gemini tidak valid (HTTP 401 Unauthenticated). Pastikan Anda menyalin API Key yang tepat (biasanya berawalan 'AIzaSy...') dari Google AI Studio (https://aistudio.google.com/app/apikey).";
        }
        if (code === 429 || status === "RESOURCE_EXHAUSTED" || detailMsg.includes("Quota exceeded")) {
          return "Batas Kuota / Rate Limit API Key Google Gemini Terlampaui (HTTP 429). Kuota gratis (Free Tier) untuk API Key ini sedang penuh/mencapai batas. Silakan tunggu 1-2 menit sebelum mencoba kembali, atau gunakan API Key dari Google AI Studio dengan proyek/billing aktif.";
        }
        if (code === 404 || status === "NOT_FOUND") {
          return `Model Google Gemini tidak ditemukan (${code}): ${detailMsg}`;
        }
        return `Error dari Google Gemini (${code || status}): ${detailMsg}`;
      }
    }
  } catch (e) {
    // ignore parse error
  }

  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("Quota exceeded")) {
    return "Batas Kuota / Rate Limit API Key Google Gemini Terlampaui (HTTP 429). Kuota gratis untuk model ini sedang digunakan penuh. Silakan tunggu 1-2 menit lalu coba lagi.";
  }
  if (msg.includes("UNAUTHENTICATED") || msg.includes("401") || msg.includes("invalid authentication")) {
    return "API Key Google Gemini tidak valid atau tidak diizinkan (HTTP 401). Mohon periksa kembali API Key Anda dari Google AI Studio (berawalan 'AIzaSy...').";
  }

  return msg;
}

export async function callGeminiApi(
  endpoint: "/api/gemini/general" | "/api/gemini/analyze" | "/api/gemini/whatsapp" | "/api/gemini/predict",
  bodyPayload: any,
  systemInstruction?: string,
  modelName: string = "gemini-2.0-flash"
): Promise<any> {
  const customKey = localStorage.getItem("custom_gemini_api_key") || "";

  // Check if key format is invalid (e.g. AQ... session token)
  if (customKey && customKey.startsWith("AQ.")) {
    return {
      success: false,
      error: "API Key yang Anda masukkan berawalan 'AQ...', yang merupakan token sesi browser dan BUKAN API Key resmi Google Gemini. API Key resmi Google AI Studio selalu berawalan 'AIzaSy...'. Silakan dapatkan API Key yang benar di https://aistudio.google.com/app/apikey"
    };
  }

  // 1. Try server backend API first
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(customKey ? { "x-gemini-api-key": customKey } : {})
      },
      body: JSON.stringify({ ...bodyPayload, customApiKey: customKey }),
    });

    const contentType = response.headers.get("content-type");
    if (response.ok && contentType && contentType.includes("application/json")) {
      const data = await response.json();
      if (data.success !== false) {
        return data;
      }
      if (data.error && !data.error.includes("405") && !data.error.includes("HTML")) {
        return data;
      }
    }
  } catch (err) {
    console.warn("Backend API call failed, attempting direct client-side fallback if key is present:", err);
  }

  // 2. Direct client-side fallback using @google/genai if customKey exists
  if (customKey) {
    const modelsToTry = [modelName, "gemini-2.0-flash-lite"];
    let lastError: any = null;

    for (const currentModel of modelsToTry) {
      try {
        const ai = new GoogleGenAI({ apiKey: customKey });
        
        let promptText = bodyPayload.prompt || "";
        if (bodyPayload.crmContext) {
          promptText = `[KONTEKS CRM DATA]\n${JSON.stringify(bodyPayload.crmContext, null, 2)}\n\n[PERMINTAAN USER]\n${promptText}`;
        } else if (bodyPayload.lead) {
          promptText = `[DATA LEAD]\n${JSON.stringify(bodyPayload.lead, null, 2)}\n\n${bodyPayload.stage ? `[TAHAP] ${bodyPayload.stage}\n` : ""}${promptText || "Lakukan analisis/tugas sesuai instruksi."}`;
        }

        const res = await ai.models.generateContent({
          model: currentModel,
          contents: promptText,
          config: systemInstruction ? { systemInstruction } : undefined,
        });

        const generatedText = res.text || "";
        
        if (endpoint === "/api/gemini/general") {
          return { success: true, text: generatedText, mode: "client-direct" };
        } else if (endpoint === "/api/gemini/whatsapp") {
          return { success: true, message: generatedText.trim(), mode: "client-direct" };
        } else if (endpoint === "/api/gemini/analyze") {
          let score = 80;
          const scoreMatch = generatedText.match(/(?:Skor|Score|Skor Kualitas):\s*(\d{1,3})/i);
          if (scoreMatch) score = parseInt(scoreMatch[1], 10);
          return { success: true, analysis: generatedText, score, mode: "client-direct" };
        } else if (endpoint === "/api/gemini/predict") {
          let probability = "Medium (50-70%)";
          if (generatedText.toLowerCase().includes("sangat tinggi") || generatedText.toLowerCase().includes("80") || generatedText.toLowerCase().includes("90")) {
            probability = "Sangat Tinggi (80-95%)";
          } else if (generatedText.toLowerCase().includes("rendah") || generatedText.toLowerCase().includes("30")) {
            probability = "Rendah (10-40%)";
          }
          return { success: true, probability, prediction: generatedText, mode: "client-direct" };
        }
        return { success: true, text: generatedText };
      } catch (clientErr: any) {
        console.error(`Client-side direct Gemini call error with model ${currentModel}:`, clientErr);
        lastError = clientErr;
        // If error is 401 unauthenticated, retry won't help
        const parsed = parseGeminiError(clientErr);
        if (parsed.includes("401") || parsed.includes("tidak valid")) {
          return { success: false, error: parsed };
        }
      }
    }

    return {
      success: false,
      error: parseGeminiError(lastError)
    };
  }

  return {
    success: false,
    error: "Koneksi server mengembalikan HTTP status 405 (Host Statis) dan belum ada API Key Google Gemini yang tersimpan di browser. Silakan masukkan API Key Gemini Anda di menu Pengaturan."
  };
}
