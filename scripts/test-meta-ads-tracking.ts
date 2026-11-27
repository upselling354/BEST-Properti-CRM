import assert from "node:assert/strict";
import {
  extractMetaAdCode,
  extractAllMetaAdCodes,
  mergeMetaAdAttribution,
  isGenericUpgradeableLeadSource,
  getWibDateString,
  toWibDateString,
  getWibRollingDateRange,
  isWibDateInRange,
  computeMetaAdCodePerformance,
  formatMetaAdsWaReport,
  sanitizeCsvCell,
  isMetaCtwaDefaultGreeting,
  getLeadMetaRepeatDatesWib,
  MAX_META_AD_CODE_LENGTH,
  MAX_META_AD_HISTORY_ENTRIES,
} from "../src/utils/metaAdAttribution";
import { FonnteWhatsAppProvider, MetaWhatsAppProvider } from "../src/lib/whatsappProvider";
import { planMetaAdBackfill } from "../src/server/metaAdBackfillService";
import { Lead } from "../src/types";

interface TestResult {
  id: number;
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

function runTest(id: number, name: string, fn: () => string | void) {
  try {
    const detail = fn() || "OK";
    results.push({ id, name, passed: true, detail });
    console.log(`✅ [${String(id).padStart(2, "0")}] PASS — ${name} (${detail})`);
  } catch (err: any) {
    results.push({ id, name, passed: false, detail: err?.message || String(err) });
    console.error(`❌ [${String(id).padStart(2, "0")}] FAIL — ${name}: ${err?.message || err}`);
  }
}

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: overrides.id || "lead-test-1",
    nama: overrides.nama || "Test Prospek",
    nomorWa: overrides.nomorWa || "6281234567890",
    pekerjaan: overrides.pekerjaan || "Karyawan Swasta",
    domisili: overrides.domisili || "Bandung",
    namaProyek: overrides.namaProyek || "Arcadia",
    typeMinat: overrides.typeMinat || "Type 45",
    sumberLeads: overrides.sumberLeads || "Meta Ads Facebook",
    pembayaran: overrides.pembayaran || "KPR",
    status: overrides.status || "Cold Leads",
    kategoriLeads: overrides.kategoriLeads || "Database Baru",
    followUpStage: overrides.followUpStage ?? 1,
    createdAt: overrides.createdAt || "2026-11-24T05:00:00.000Z",
    updatedAt: overrides.updatedAt || "2026-11-24T05:00:00.000Z",
    assignedSalesId: overrides.assignedSalesId || "sales-1",
    assignedSalesName: overrides.assignedSalesName || "Budi",
    catatan: overrides.catatan || "",
    followUpHistory: overrides.followUpHistory || [],
    ...overrides,
  };
}

// ============================================================
// 1. Parser [META:UNJE] -> UNJE (tidak terpotong jadi UNJ)
// ============================================================
runTest(1, "Parser [META:UNJE] → UNJE (tanpa pemotongan 3 huruf)", () => {
  const code = extractMetaAdCode("Halo! Bisa minta info lebih lanjut Arcadia? [META:UNJE]");
  assert.equal(code, "UNJE");
  return `extracted="${code}"`;
});

// ============================================================
// 2. Parser [META:BRSE] -> BRSE
// ============================================================
runTest(2, "Parser [META:BRSE] → BRSE", () => {
  const code = extractMetaAdCode("Halo! Bisa minta info lebih lanjut Arcadia? [META:BRSE]");
  assert.equal(code, "BRSE");
  return `extracted="${code}"`;
});

// ============================================================
// 3. Parser [META:DSTK] -> DSTK
// ============================================================
runTest(3, "Parser [META:DSTK] → DSTK", () => {
  const code = extractMetaAdCode("Hai! Bisa minta info lebih lanjut Arcadia? [META:DSTK]");
  assert.equal(code, "DSTK");
  return `extracted="${code}"`;
});

// ============================================================
// 4. Parser [META:LLK] -> LLK
// ============================================================
runTest(4, "Parser [META:LLK] → LLK", () => {
  const code = extractMetaAdCode("Hai! Bisa minta info lebih lanjut Arcadia? [META:LLK]");
  assert.equal(code, "LLK");
  return `extracted="${code}"`;
});

// ============================================================
// 5. Parser kode dinamis BARU [META:RRJ] & kode panjang (>4 char) tanpa whitelist
// ============================================================
runTest(5, "Parser dinamis kode baru [META:RRJ], [META:XYZ123], [META:PROMO_2026-Q4]", () => {
  const rrj = extractMetaAdCode("Halo! Bisa minta info lebih lanjut Arcadia? [META:RRJ]");
  const xyz = extractMetaAdCode("Info brosur [META:XYZ123]");
  const longCode = extractMetaAdCode("Promo rumah [META:PROMO_2026-Q4]");
  const all = extractAllMetaAdCodes("Minat [META:RRJ] dan juga [META:XYZ123]");
  assert.equal(rrj, "RRJ");
  assert.equal(xyz, "XYZ123");
  assert.equal(longCode, "PROMO_2026-Q4");
  assert.deepEqual(all, ["RRJ", "XYZ123"]);
  return `RRJ="${rrj}", XYZ123="${xyz}", long="${longCode}"`;
});

// ============================================================
// 6. Parser case-insensitive & spasi opsional di dalam bracket
// ============================================================
runTest(6, "Parser case-insensitive ([meta:unje], [Meta: brse ]) → UPPERCASE", () => {
  assert.equal(extractMetaAdCode("Halo [meta:unje]"), "UNJE");
  assert.equal(extractMetaAdCode("Halo [Meta: brse ]"), "BRSE");
  assert.equal(extractMetaAdCode("Halo [MeTa:rrj]"), "RRJ");
  return "UNJE, BRSE, RRJ";
});

// ============================================================
// 7. Pesan biasa / hanya menyebut kata "Meta" TIDAK dianggap tag [META:KODE]
// ============================================================
runTest(7, "Pesan biasa tanpa tag & pesan menyebut 'Meta' → null (anti false-positive)", () => {
  assert.equal(extractMetaAdCode("Halo, saya lihat iklan di Meta tentang Arcadia"), null);
  assert.equal(extractMetaAdCode("Info rumah Arcadia dong kak"), null);
  assert.equal(extractMetaAdCode("Meta: UNJE tanpa kurung siku"), null);
  assert.equal(extractMetaAdCode("[META:]"), null);
  assert.equal(extractMetaAdCode("[META:   ]"), null);
  return "all non-tags returned null";
});

// ============================================================
// 8. Webhook normalizer (Fonnte & Meta) mengekstrak metaAdCode secara otomatis
// ============================================================
runTest(8, "FonnteWhatsAppProvider & MetaWhatsAppProvider normalizeWebhook → metaAdCode", () => {
  const normalizedFonnte = FonnteWhatsAppProvider.normalizeWebhook({
    sender: "0812-3456-7890",
    name: "Andi",
    message: "Halo! Bisa minta info lebih lanjut Arcadia? [META:RRJ]",
    id: "fnt-msg-001",
    timestamp: 1795496400,
  });
  assert.equal(normalizedFonnte?.metaAdCode, "RRJ");
  assert.equal(normalizedFonnte?.phone, "6281234567890");

  const normalizedMeta = MetaWhatsAppProvider.normalizeWebhook({
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ profile: { name: "Siti" } }],
              messages: [
                {
                  id: "wamid.123",
                  from: "628111222333",
                  timestamp: "1795496400",
                  type: "text",
                  text: { body: "Halo [META:UNJE]" },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  assert.equal(normalizedMeta?.metaAdCode, "UNJE");
  return `fonnte="${normalizedFonnte?.metaAdCode}", meta="${normalizedMeta?.metaAdCode}"`;
});

// ============================================================
// 9. Duplicate webhook (providerMessageId sama) TIDAK menduplikasi metaAdHistory
// ============================================================
runTest(9, "Duplicate webhook (providerMessageId sama) tidak menambah metaAdHistory duplikat", () => {
  const first = mergeMetaAdAttribution(null, [
    {
      code: "UNJE",
      detectedAt: "2026-11-24T04:00:00.000Z",
      providerMessageId: "fnt-dup-001",
      messageText: "Halo Arcadia [META:UNJE]",
    },
  ]);
  assert.equal(first.fields?.metaAdCode, "UNJE");
  assert.equal(first.fields?.metaAdHistory.length, 1);

  const second = mergeMetaAdAttribution(first.fields, [
    {
      code: "UNJE",
      detectedAt: "2026-11-24T04:00:05.000Z",
      providerMessageId: "fnt-dup-001",
      messageText: "Halo Arcadia [META:UNJE]",
    },
  ]);
  assert.equal(second.changed, false);
  assert.equal(second.addedHistoryCount, 0);
  assert.equal(second.fields?.metaAdHistory.length, 1);
  return "history remained length=1, changed=false";
});

// ============================================================
// 10. Lead lama menerima tag baru: first-touch terjaga, last-touch terupdate, sumber spesifik aman
// ============================================================
runTest(10, "Lead existing menerima tag baru: preserve first-touch, update last-touch & jaga sumberLeads spesifik", () => {
  const existingLead = {
    metaAdCode: "UNJE",
    latestMetaAdCode: "UNJE",
    metaAdFirstSeenAt: "2026-11-20T03:00:00.000Z",
    metaAdLastSeenAt: "2026-11-20T03:00:00.000Z",
    metaAdHistory: [
      {
        code: "UNJE",
        detectedAt: "2026-11-20T03:00:00.000Z",
        providerMessageId: "msg-1",
        messageText: "Info [META:UNJE]",
      },
    ],
  };

  const merged = mergeMetaAdAttribution(existingLead, [
    {
      code: "RRJ",
      detectedAt: "2026-11-24T06:00:00.000Z",
      providerMessageId: "msg-2",
      messageText: "Info lagi [META:RRJ]",
    },
  ]);

  assert.equal(merged.changed, true);
  assert.equal(merged.fields?.metaAdCode, "UNJE");
  assert.equal(merged.fields?.metaAdFirstSeenAt, "2026-11-20T03:00:00.000Z");
  assert.equal(merged.fields?.latestMetaAdCode, "RRJ");
  assert.equal(merged.fields?.metaAdLastSeenAt, "2026-11-24T06:00:00.000Z");
  assert.equal(merged.fields?.metaAdHistory.length, 2);

  // Guard sumberLeads spesifik vs generic
  assert.equal(isGenericUpgradeableLeadSource("WhatsApp / Fonnte"), true);
  assert.equal(isGenericUpgradeableLeadSource(""), true);
  assert.equal(isGenericUpgradeableLeadSource("Referral Client"), false);
  assert.equal(isGenericUpgradeableLeadSource("Walk-In"), false);
  assert.equal(isGenericUpgradeableLeadSource("Meta Ads Instagram"), false);
  return "first=UNJE, latest=RRJ, specific sources protected";
});

// ============================================================
// 11. Deduplikasi 1 nomor WA = 1 lead unik (termasuk multi-pesan / multi-format nomor)
// ============================================================
runTest(11, "Deduplikasi: 1 nomor WA (0812... & 62812...) hanya dihitung sebagai 1 lead unik", () => {
  const now = new Date("2026-11-25T05:00:00.000Z"); // 2026-11-25 12:00 WIB
  const leads: Lead[] = [
    makeLead({
      id: "l-1",
      nomorWa: "0812-1111-2222",
      metaAdCode: "UNJE",
      latestMetaAdCode: "RRJ",
      status: "Survey",
      createdAt: "2026-11-24T04:00:00.000Z",
    }),
    // Duplicate phone in 62 format should NOT double-count
    makeLead({
      id: "l-1-dup",
      nomorWa: "6281211112222",
      metaAdCode: "BRSE",
      latestMetaAdCode: "BRSE",
      status: "Cold Leads",
      createdAt: "2026-11-24T08:00:00.000Z",
    }),
    // Lead without structured metaAdCode but mentions [META:UNJE] in catatan must NOT be counted via free-text
    makeLead({
      id: "l-unstructured",
      nomorWa: "6281999998888",
      catatan: "Pesan lama [META:UNJE]",
      createdAt: "2026-11-24T09:00:00.000Z",
    }),
  ];

  const reportFirst = computeMetaAdCodePerformance(leads, {
    startDate: "2026-11-19",
    endDate: "2026-11-25",
    attributionMode: "first_touch",
    now,
  });
  assert.equal(reportFirst.totals.totalLeads, 1);
  assert.equal(reportFirst.rows.length, 1);
  assert.equal(reportFirst.rows[0].code, "UNJE");
  assert.equal(reportFirst.multiTouchLeadCount, 1);

  const reportLast = computeMetaAdCodePerformance(leads, {
    startDate: "2026-11-19",
    endDate: "2026-11-25",
    attributionMode: "last_touch",
    now,
  });
  assert.equal(reportLast.totals.totalLeads, 1);
  assert.equal(reportLast.rows[0].code, "RRJ");
  return "unique=1, first_touch=UNJE, last_touch=RRJ, unstructured ignored";
});

// ============================================================
// 12. Filter tanggal 7 Hari Terakhir dinamis WIB (inklusif batas hari pertama & terakhir)
// ============================================================
runTest(12, "Filter 7 Hari Terakhir dinamis WIB inklusif (00:01 WIB hari pertama s/d 23:59 WIB hari terakhir)", () => {
  // Reference: 2026-11-25 12:00 WIB -> 7 inclusive days: 2026-11-19 s/d 2026-11-25
  const now = new Date("2026-11-25T05:00:00.000Z");
  const range7 = getWibRollingDateRange(7, now);
  assert.equal(range7.startDate, "2026-11-19");
  assert.equal(range7.endDate, "2026-11-25");
  assert.equal(getWibDateString(now), "2026-11-25");

  // 2026-11-18T17:01:00.000Z === 2026-11-19 00:01 WIB (HARUS MASUK!)
  const startBoundaryWib = toWibDateString("2026-11-18T17:01:00.000Z");
  assert.equal(startBoundaryWib, "2026-11-19");
  assert.equal(isWibDateInRange(startBoundaryWib, range7.startDate, range7.endDate), true);

  // 2026-11-25T16:59:00.000Z === 2026-11-25 23:59 WIB (HARUS MASUK!)
  const endBoundaryWib = toWibDateString("2026-11-25T16:59:00.000Z");
  assert.equal(endBoundaryWib, "2026-11-25");
  assert.equal(isWibDateInRange(endBoundaryWib, range7.startDate, range7.endDate), true);

  // 2026-11-18T16:59:00.000Z === 2026-11-18 23:59 WIB (HARUS DI LUAR 7 HARI)
  const beforeRangeWib = toWibDateString("2026-11-18T16:59:00.000Z");
  assert.equal(beforeRangeWib, "2026-11-18");
  assert.equal(isWibDateInRange(beforeRangeWib, range7.startDate, range7.endDate), false);

  return `${range7.startDate}..${range7.endDate} (inclusive WIB UTC+7 verified)`;
});

// ============================================================
// 13. Konsistensi 100% angka Reporting & Laporan WA (termasuk kode baru RRJ, Survei/Booking/Closing)
// ============================================================
runTest(13, "Konsistensi 100% Reporting & WA Report (UNJE, BRSE, DSTK, LLK, RRJ + Survei/Booking/Closing)", () => {
  const now = new Date("2026-11-25T05:00:00.000Z"); // 2026-11-25 WIB
  const range7 = getWibRollingDateRange(7, now);

  const sampleLeads: Lead[] = [
    makeLead({ id: "u1", nomorWa: "628110000001", metaAdCode: "UNJE", status: "Closing", createdAt: "2026-11-25T02:00:00.000Z" }), // today + survey + booking + closing
    makeLead({ id: "u2", nomorWa: "628110000002", metaAdCode: "UNJE", status: "Booking", createdAt: "2026-11-22T02:00:00.000Z" }), // survey + booking
    makeLead({ id: "u3", nomorWa: "628110000003", metaAdCode: "UNJE", status: "Survey", createdAt: "2026-11-18T17:05:00.000Z" }),  // 19 Nov 00:05 WIB -> survey
    makeLead({ id: "b1", nomorWa: "628110000004", metaAdCode: "BRSE", status: "Hot Leads", createdAt: "2026-11-23T02:00:00.000Z" }),
    makeLead({ id: "d1", nomorWa: "628110000005", metaAdCode: "DSTK", status: "Rencana Survei", createdAt: "2026-11-24T02:00:00.000Z" }), // Rencana Survei != Survei
    makeLead({ id: "l1", nomorWa: "628110000006", metaAdCode: "LLK", status: "Cold Leads", createdAt: "2026-11-21T02:00:00.000Z" }),
    makeLead({ id: "r1", nomorWa: "628110000007", metaAdCode: "RRJ", status: "Closing", createdAt: "2026-11-25T04:00:00.000Z" }),  // Dynamic new code RRJ!
    makeLead({ id: "old", nomorWa: "628110000008", metaAdCode: "RRJ", status: "Closing", createdAt: "2026-11-10T04:00:00.000Z" }), // Outside 7d
  ];

  const report = computeMetaAdCodePerformance(sampleLeads, {
    startDate: range7.startDate,
    endDate: range7.endDate,
    attributionMode: "first_touch",
    now,
  });

  assert.equal(report.totals.totalLeads, 7);
  assert.equal(report.totals.todayLeads, 2);
  assert.equal(report.totals.survey, 4);   // u1, u2, u3, r1
  assert.equal(report.totals.booking, 3);  // u1, u2, r1
  assert.equal(report.totals.closing, 2);  // u1, r1

  const rrjRow = report.rows.find((r) => r.code === "RRJ");
  assert.ok(rrjRow, "RRJ must appear dynamically in report rows");
  assert.equal(rrjRow.totalLeads, 1);
  assert.equal(rrjRow.closing, 1);

  const waText = formatMetaAdsWaReport(report, { isManualTest: false });
  assert.ok(waText.includes("*UNJE*"));
  assert.ok(waText.includes("*RRJ*"));
  assert.ok(waText.includes("*BRSE*"));
  assert.ok(waText.includes("*DSTK*"));
  assert.ok(waText.includes("*LLK*"));
  assert.ok(waText.includes("- Leads: 7"));
  assert.ok(waText.includes("- Survei: 4"));
  assert.ok(waText.includes("- Booking: 3"));
  assert.ok(waText.includes("- Closing: 2"));
  return `codes=[${report.rows.map((r) => r.code).join(",")}], totals=7L/4S/3B/2C`;
});

// ============================================================
// 14. Backfill planner DRY RUN: idempoten, aman, tidak mengubah field non-atribusi, skip ambigu
// ============================================================
runTest(14, "Backfill planner: idempoten, tidak ubah createdAt/status/sales/catatan, skip ambigu", () => {
  const leads: Lead[] = [
    makeLead({
      id: "hist-1",
      nomorWa: "6281300001111",
      sumberLeads: "WhatsApp / Fonnte",
      status: "Survey",
      assignedSalesId: "sales-99",
      assignedSalesName: "Rina",
      createdAt: "2026-10-12T03:00:00.000Z",
      catatan: "Catatan original sales",
    }),
    // Ambiguous duplicate phone (2 leads with same phone) -> must be SKIPPED safely
    makeLead({ id: "ambig-1", nomorWa: "6281399990000", createdAt: "2026-10-01T01:00:00.000Z" }),
    makeLead({ id: "ambig-2", nomorWa: "6281399990000", createdAt: "2026-10-02T01:00:00.000Z" }),
  ];

  const conversations = [
    { id: "conv-6281300001111", phone: "6281300001111", lastMessage: "Halo info [META:RRJ]", lastMessageAt: "2026-10-13T05:00:00.000Z" },
    { id: "conv-6281399990000", phone: "6281399990000", lastMessage: "Halo info [META:UNJE]", lastMessageAt: "2026-10-13T05:00:00.000Z" },
  ];

  const messages = [
    { id: "m-1", conversationId: "conv-6281300001111", providerMessageId: "fnt-hist-1", direction: "inbound", text: "Halo Arcadia [META:UNJE]", createdAt: "2026-10-12T03:00:05.000Z" },
    { id: "m-2", conversationId: "conv-6281300001111", providerMessageId: "fnt-hist-out", direction: "outbound", text: "Balasan CS [META:IGNORE_OUTBOUND]", createdAt: "2026-10-12T03:05:00.000Z" },
  ];

  const plan1 = planMetaAdBackfill({ leads, conversations, messages });
  assert.equal(plan1.updates.length, 1);
  assert.equal(plan1.skippedUnmatched.length, 1);

  const patch = plan1.updates[0].patch;
  assert.equal(patch.metaAdCode, "UNJE");
  assert.equal(patch.latestMetaAdCode, "RRJ");
  assert.equal(patch.sumberLeads, "Meta Ads Facebook");
  // Ensure protected fields are NEVER in patch
  assert.equal("createdAt" in patch, false);
  assert.equal("status" in patch, false);
  assert.equal("assignedSalesId" in patch, false);
  assert.equal("assignedSalesName" in patch, false);
  assert.equal("catatan" in patch, false);
  assert.equal("followUpHistory" in patch, false);

  // Idempotency check: re-run planner after patch is applied -> 0 updates!
  const leadsAfterApply = leads.map((l) => (l.id === "hist-1" ? { ...l, ...patch } : l));
  const plan2 = planMetaAdBackfill({ leads: leadsAfterApply, conversations, messages });
  assert.equal(plan2.updates.length, 0);
  assert.equal(plan2.alreadyUpToDateCount, 1);

  return "first=UNJE, latest=RRJ, protected fields untouched, re-run updates=0 (idempotent)";
});

// ============================================================
// 15. Proteksi volumetrik Firestore & sanitasi CSV (anti-bloat & anti-formula injection)
// ============================================================
runTest(15, "Proteksi volumetrik (max code 64 char, history cap 50 tetap jaga first-touch) & sanitasi CSV", () => {
  const hugeCode = "A".repeat(MAX_META_AD_CODE_LENGTH + 10);
  assert.equal(extractMetaAdCode(`Halo [META:${hugeCode}]`), null);

  const manyEvents = Array.from({ length: MAX_META_AD_HISTORY_ENTRIES + 20 }, (_, i) => ({
    code: i === 0 ? "FIRST_CODE" : `CODE_${i}`,
    detectedAt: new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString(),
    providerMessageId: `msg-cap-${i}`,
    messageText: `Test ${i}`,
  }));
  const merged = mergeMetaAdAttribution(null, manyEvents);
  assert.equal(merged.fields?.metaAdHistory.length, MAX_META_AD_HISTORY_ENTRIES);
  assert.equal(merged.fields?.metaAdCode, "FIRST_CODE");
  assert.equal(merged.fields?.metaAdHistory[0].code, "FIRST_CODE");
  assert.equal(merged.fields?.latestMetaAdCode, `CODE_${MAX_META_AD_HISTORY_ENTRIES + 19}`);

  assert.equal(sanitizeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell("+628123"), "'+628123");
  assert.equal(sanitizeCsvCell("UNJE"), "UNJE");
  return `history capped=${merged.fields?.metaAdHistory.length}, first-touch preserved, CSV sanitized`;
});

// ============================================================
// 16. Deteksi template CTWA Meta Ads & repeat Meta dates (WIB)
// ============================================================
runTest(16, "Deteksi template CTWA Meta default & repeat Meta dates (WIB)", () => {
  assert.equal(isMetaCtwaDefaultGreeting("Halo! Bisakah saya mendapatkan info selengkapnya tentang ini?"), true);
  assert.equal(isMetaCtwaDefaultGreeting("Hi! Can I get more info on this?"), true);
  assert.equal(isMetaCtwaDefaultGreeting("Halo kak, boleh minta info pricelistnya?"), false);
  assert.equal(isMetaCtwaDefaultGreeting("Perkenalkan saya Wildan dari PT.ISTRI jasa CCTV"), false);

  const repeatLead = makeLead({
    id: "rep-1",
    createdAt: "2026-10-22T14:04:48.000Z", // 22 Okt WIB
    metaAdCode: "BRSE",
    latestMetaAdCode: "BRSE",
    metaAdLastSeenAt: "2026-11-26T11:55:01.000Z", // 26 Nov 18:55 WIB
    lastInboundAt: "2026-11-26T11:55:01.000Z",
    lastInboundSource: "Meta Ads Facebook",
  });
  const repeatDates = getLeadMetaRepeatDatesWib(repeatLead);
  assert.deepEqual(repeatDates, ["2026-11-26"]);

  // Same-day lead must NOT count as repeat
  const sameDayLead = makeLead({
    id: "same-1",
    createdAt: "2026-11-26T05:09:20.000Z",
    metaAdCode: "UNJE",
    metaAdLastSeenAt: "2026-11-26T06:00:00.000Z",
    lastInboundAt: "2026-11-26T06:00:00.000Z",
    lastInboundSource: "Meta Ads Facebook",
  });
  assert.deepEqual(getLeadMetaRepeatDatesWib(sameDayLead), []);
  return "CTWA template detected accurately, repeat WIB dates=[2026-11-26]";
});

const failed = results.filter((r) => !r.passed);
console.log(`\n========================================`);
console.log(`TOTAL: ${results.length - failed.length}/${results.length} PASSED`);
console.log(`========================================`);

if (failed.length > 0) {
  process.exit(1);
}
