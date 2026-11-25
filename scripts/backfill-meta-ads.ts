/**
 * Standalone CLI utility for Historical Meta Ads Attribution Backfill (BEST CRM)
 *
 * Usage:
 *   DRY RUN (default, read-only): npx tsx scripts/backfill-meta-ads.ts
 *   EXECUTE (writes to Firestore): npx tsx scripts/backfill-meta-ads.ts --execute
 *
 * Safe & idempotent: never modifies createdAt, status, assignedSales, catatan, or followUpHistory.
 */
import fs from "fs";
import path from "path";
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { runMetaAdBackfill } from "../src/server/metaAdBackfillService";

async function main() {
  const isExecute = process.argv.includes("--execute");
  const dryRun = !isExecute;

  const configPath = path.resolve(process.cwd(), "firebase-applet-config.json");
  const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));

  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

  console.log(`\n=== BEST CRM — HISTORICAL META ADS BACKFILL (${dryRun ? "DRY RUN — READ ONLY" : "EXECUTE MODE"}) ===`);
  const result = await runMetaAdBackfill(db, { dryRun });

  console.log(`Scanned       : ${result.scanned.leads} leads | ${result.scanned.chatConversations} conversations | ${result.scanned.chatMessages} messages`);
  console.log(`Detected      : ${result.detectedLeadsCount} leads memiliki tag [META:KODE]`);
  console.log(`To Update     : ${result.leadsToUpdateCount} leads`);
  console.log(`Already Synced: ${result.alreadyUpToDateCount} leads`);
  console.log(`Updated       : ${result.updatedLeadsCount} leads`);
  console.log(`Skipped       : ${result.skippedUnmatchedCount} dokumen (relasi tidak pasti / ambigu)`);
  console.log(`Code Summary  :`, JSON.stringify(result.codeCounts));

  if (result.preview.length > 0) {
    console.log("\nPreview Leads yang Terdeteksi:");
    result.preview.slice(0, 25).forEach((p, idx) => {
      console.log(
        `  ${idx + 1}. [${p.metaAdCode}${p.latestMetaAdCode !== p.metaAdCode ? ` -> ${p.latestMetaAdCode}` : ""}] ${p.nama} (+${p.nomorWa}) | Sumber: ${p.previousSumberLeads} -> ${p.nextSumberLeads} | Sumber Deteksi: ${p.sourcesMatched.join(", ")}`
      );
    });
    if (result.preview.length > 25) {
      console.log(`  ...dan ${result.preview.length - 25} lead lainnya.`);
    }
  }

  if (result.skippedUnmatched.length > 0) {
    console.log("\nDokumen Dilewati (Tidak Dapat Dipastikan Relasinya):");
    result.skippedUnmatched.slice(0, 15).forEach((s, idx) => {
      console.log(`  ${idx + 1}. [${s.origin}/${s.documentId}] tag=${s.detectedCode} phone=${s.phone} — ${s.reason}`);
    });
  }

  if (result.errors.length > 0) {
    console.error("\nErrors:", result.errors);
    process.exit(1);
  }

  if (dryRun) {
    console.log("\n[INFO] Mode DRY RUN selesai. Tidak ada data Firestore yang diubah.");
    console.log("[INFO] Jalankan dengan --execute setelah konfirmasi admin untuk menerapkan pembaruan.\n");
  } else {
    console.log("\n[OK] Backfill selesai dieksekusi dengan aman.\n");
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
