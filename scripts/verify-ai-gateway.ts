import fetch from "node-fetch";

async function runTests() {
  console.log("==========================================");
  console.log("RUNNING BEST AI GATEWAY END-TO-END TESTS");
  console.log("==========================================");

  const BASE_URL = "http://localhost:3000";

  // TEST A: Gateway Health
  console.log("\n[TEST A] Checking /api/ai/health ...");
  try {
    const res = await fetch(`${BASE_URL}/api/ai/health`);
    const data = await res.json();
    console.log("Status:", res.status);
    console.log("Health Payload:", JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Test A failed:", err);
  }

  // TEST B: Provider Statuses
  console.log("\n[TEST B] Checking /api/ai/providers ...");
  try {
    const res = await fetch(`${BASE_URL}/api/ai/providers`);
    const data = await res.json();
    console.log("Status:", res.status);
    console.log("Providers Payload:", JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Test B failed:", err);
  }

  // TEST C: Hugging Face Status (Missing or Unconfigured Token)
  console.log("\n[TEST C] Checking /api/ai/providers/huggingface/status ...");
  try {
    const res = await fetch(`${BASE_URL}/api/ai/providers/huggingface/status`);
    const data = await res.json();
    console.log("Status:", res.status);
    console.log("Hugging Face Status Payload:", JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Test C failed:", err);
  }

  // TEST D: Failover Diagnostic Endpoint
  console.log("\n[TEST D] Testing Failover Endpoint /api/ai/test/failover ...");
  try {
    const res = await fetch(`${BASE_URL}/api/ai/test/failover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" }
    });
    const data = await res.json();
    console.log("Status:", res.status);
    console.log("Failover Test Payload:", JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Test D failed:", err);
  }

  // TEST E: AI Assistant General Chat Route
  console.log("\n[TEST E] Calling /api/gemini/general ...");
  try {
    const res = await fetch(`${BASE_URL}/api/gemini/general`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Berapa total unit yang ada di BEST Property?" })
    });
    const data = await res.json();
    console.log("Status:", res.status);
    console.log("General Chat Response:", JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Test E failed:", err);
  }

  // TEST F: Lead Analysis Route (Sanitized Deterministic Data)
  console.log("\n[TEST F] Calling /api/gemini/analyze ...");
  try {
    const res = await fetch(`${BASE_URL}/api/gemini/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lead: {
          nama: "Budi Santoso",
          pekerjaan: "Pengusaha kuliner",
          domisili: "Jakarta Barat",
          namaProyek: "Arcadia Townhouse",
          typeMinat: "Suburban Villa Type 70",
          sumberLeads: "Meta Ads",
          pembayaran: "KPR Express",
          status: "Warm Lead",
          catatan: "Ingin booking minggu depan"
        }
      })
    });
    const data = await res.json();
    console.log("Status:", res.status);
    console.log("Analyze Leads Response:", JSON.stringify(data, null, 2));
  } catch (err) {
    console.error("Test F failed:", err);
  }

  console.log("\n==========================================");
  console.log("ALL E2E GATEWAY TESTS COMPLETED!");
  console.log("==========================================");
}

runTests();
