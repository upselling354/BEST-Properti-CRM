import { GoogleGenAI } from "@google/genai";

export async function callGeminiApi(
  endpoint: "/api/gemini/general" | "/api/gemini/analyze" | "/api/gemini/whatsapp" | "/api/gemini/predict",
  bodyPayload: any,
  systemInstruction?: string,
  modelName: string = "gemini-2.0-flash"
): Promise<any> {
  const customKey = localStorage.getItem("custom_gemini_api_key") || "";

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
      // If server returned explicit valid JSON error message that is not 405, return it
      if (data.error && !data.error.includes("405") && !data.error.includes("HTML")) {
        return data;
      }
    }
  } catch (err) {
    console.warn("Backend API call failed, attempting direct client-side fallback if key is present:", err);
  }

  // 2. Direct client-side fallback using @google/genai if customKey exists
  if (customKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: customKey });
      
      let promptText = bodyPayload.prompt || "";
      if (bodyPayload.crmContext) {
        promptText = `[KONTEKS CRM DATA]\n${JSON.stringify(bodyPayload.crmContext, null, 2)}\n\n[PERMINTAAN USER]\n${promptText}`;
      } else if (bodyPayload.lead) {
        promptText = `[DATA LEAD]\n${JSON.stringify(bodyPayload.lead, null, 2)}\n\n${bodyPayload.stage ? `[TAHAP] ${bodyPayload.stage}\n` : ""}${promptText || "Lakukan analisis/tugas sesuai instruksi."}`;
      }

      const res = await ai.models.generateContent({
        model: modelName,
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
      console.error("Client-side direct Gemini call error:", clientErr);
      let errMsg = clientErr.message || String(clientErr);
      if (errMsg.includes("UNAUTHENTICATED") || errMsg.includes("401") || errMsg.includes("invalid authentication")) {
        return {
          success: false,
          error: "API Key Google Gemini yang Anda masukkan di Pengaturan tidak valid atau tidak diizinkan. Mohon periksa kembali API Key Anda dari Google AI Studio."
        };
      }
      return {
        success: false,
        error: `Gagal memproses AI: ${errMsg}`
      };
    }
  }

  return {
    success: false,
    error: "Koneksi server mengembalikan HTTP status 405 (Static Host) dan belum ada API Key Google Gemini yang tersimpan di browser. Silakan masukkan API Key Gemini Anda di menu Pengaturan."
  };
}
