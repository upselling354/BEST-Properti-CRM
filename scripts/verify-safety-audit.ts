/**
 * MULTI-BROWSER SYNC & SAFETY AUDIT TEST SUITE
 * BEST CRM Firestore Optimization & Outbox Verification
 */

import { 
  enqueuePendingMutation, 
  getPendingMutations, 
  getAllMutations,
  getFailedMutations,
  getSyncMetrics,
  removePendingMutation, 
  saveAllMutations,
  recoverInterruptedMutations,
  clearFailedMutations,
  retryFailedMutations,
  updateMutationStatus,
  isQuotaError, 
  isOfflineError, 
  isPermissionError,
  isFatalValidationError
} from "../src/utils/syncManager";

// Mock localStorage for Node.js environment
const store: Record<string, string> = {};
(global as any).window = {};
(global as any).localStorage = {
  getItem: (key: string) => store[key] || null,
  setItem: (key: string, val: string) => { store[key] = val; },
  removeItem: (key: string) => { delete store[key]; },
  clear: () => { Object.keys(store).forEach(k => delete store[k]); }
};
try {
  Object.defineProperty(globalThis, "navigator", {
    value: { onLine: true },
    writable: true,
    configurable: true
  });
} catch {}

let passCount = 0;
let failCount = 0;

function assert(description: string, condition: boolean) {
  if (condition) {
    console.log(`  ✅ [PASS] ${description}`);
    passCount++;
  } else {
    console.error(`  ❌ [FAIL] ${description}`);
    failCount++;
  }
}

console.log("\n=================================================================");
console.log("🚀 BEST CRM — MULTI-BROWSER SYNC AUDIT & OUTBOX TEST SUITE");
console.log("=================================================================\n");

// TEST 1: DETERMINISTIC ID & IN-PLACE DEDUPLICATION
console.log("📦 1. Deterministic ID & Deduplication");
const m1 = enqueuePendingMutation("leads", "lead-101", "set", { 
  nama: "Budi Santoso", 
  status: "Cold Leads", 
  updatedAt: "2026-10-22T10:00:00Z" 
});

assert("Mutation uses deterministic ID format (mut_<collection>_<id>)", m1.id === "mut_leads_lead-101");
assert("Mutation status is initialized to 'pending'", m1.status === "pending");
assert("Metrics show pendingCount = 1", getSyncMetrics().pendingCount === 1);

// User updates the same document again before sync
const m1_v2 = enqueuePendingMutation("leads", "lead-101", "set", { 
  nama: "Budi Santoso", 
  status: "Hot Leads", 
  updatedAt: "2026-10-22T10:05:00Z" 
});

assert("Deduplication: Only 1 mutation exists in queue for lead-101", getAllMutations().length === 1);
assert("Deduplication: Mutation payload updated to latest state", getPendingMutations()[0].data.status === "Hot Leads");

// TEST 2: RECOVERY OF INTERRUPTED 'PROCESSING' STATE
console.log("\n🔄 2. Recovery from Interrupted Processing State");
// Simulate browser crash or tab closure while syncing
updateMutationStatus("mut_leads_lead-101", "processing");
assert("Simulated tab close while processing: status is 'processing'", getAllMutations()[0].status === "processing");
assert("Metrics count processing item correctly", getSyncMetrics().processingCount === 1);

// Browser restarts / module reloads: recoverInterruptedMutations should restore to 'pending'
recoverInterruptedMutations();
assert("Recovery: Interrupted 'processing' mutation reset back to 'pending'", getAllMutations()[0].status === "pending");
assert("Recovery: Mutation can now be re-flushed safely", getPendingMutations().length === 1);

// TEST 3: ISOLATION OF FAILED / QUARANTINED MUTATIONS
console.log("\n🛡️ 3. Lifecycle Status Isolation (Pending vs Failed)");
// Add a second mutation
enqueuePendingMutation("leads", "lead-102", "set", { nama: "Siti Rahma", status: "Survey" });
assert("2 total mutations in queue", getAllMutations().length === 2);

// Mark lead-101 as failed (e.g. permission or validation error)
updateMutationStatus("mut_leads_lead-101", "failed", "Permission denied");

const metrics = getSyncMetrics();
assert("Metrics: pendingCount = 1 (only genuine pending)", metrics.pendingCount === 1);
assert("Metrics: failedCount = 1 (isolated failed)", metrics.failedCount === 1);
assert("getPendingMutations() excludes failed items", getPendingMutations().length === 1 && getPendingMutations()[0].docId === "lead-102");
assert("getFailedMutations() returns only failed items", getFailedMutations().length === 1 && getFailedMutations()[0].docId === "lead-101");

// Retry failed test
retryFailedMutations();
assert("retryFailedMutations resets failed back to pending", getSyncMetrics().pendingCount === 2 && getSyncMetrics().failedCount === 0);

// Mark failed again and clear
updateMutationStatus("mut_leads_lead-101", "failed", "Invalid field");
clearFailedMutations();
assert("clearFailedMutations removes only failed items, keeping pending intact", 
  getAllMutations().length === 1 && getAllMutations()[0].docId === "lead-102");

// Clean up
removePendingMutation("mut_leads_lead-102");
assert("Queue is empty after confirmed server response", getAllMutations().length === 0);

// TEST 4: ERROR DISCRIMINATION
console.log("\n🔍 4. Accurate Error Discrimination");
assert("isQuotaError identifies resource-exhausted", isQuotaError({ code: "resource-exhausted" }));
assert("isQuotaError identifies daily read units message", isQuotaError({ message: "Free daily read units exceeded" }));
assert("isQuotaError does NOT mistake offline for quota", !isQuotaError({ code: "unavailable" }));

assert("isOfflineError identifies unavailable code", isOfflineError({ code: "unavailable" }));
assert("isOfflineError identifies client offline message", isOfflineError({ message: "the client is offline" }));

assert("isPermissionError identifies permission-denied code", isPermissionError({ code: "permission-denied" }));
assert("isPermissionError identifies unauthenticated code", isPermissionError({ code: "unauthenticated" }));
assert("isFatalValidationError identifies invalid-argument", isFatalValidationError({ code: "invalid-argument" }));

console.log("\n=================================================================");
console.log(`📊 Test Summary: ${passCount} Passed, ${failCount} Failed`);
console.log("=================================================================\n");

process.exit(failCount > 0 ? 1 : 0);
