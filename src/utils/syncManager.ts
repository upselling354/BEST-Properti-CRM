import { doc, setDoc, deleteDoc, Firestore } from "firebase/firestore";

export type SyncStatus = 
  | "ONLINE_SYNCED" 
  | "PENDING_MUTATIONS" 
  | "OFFLINE" 
  | "QUOTA_EXCEEDED" 
  | "SYNC_ERROR";

export type MutationStatus = "pending" | "processing" | "failed" | "completed";

export interface PendingMutation {
  id: string;
  collectionName: string;
  docId: string;
  action: "set" | "delete";
  data?: any;
  timestamp: string;
  retryCount: number;
  status: MutationStatus;
  lastError?: string;
  strategy: "immediate" | "exponential_backoff" | "manual";
}

export interface SyncMetrics {
  pendingCount: number;
  failedCount: number;
  processingCount: number;
  totalLocalCount: number;
}

const STORAGE_KEY = "best_crm_pending_mutations";
const MAX_TRANSIENT_RETRIES = 5;

/**
 * Retrieve all raw mutations from this browser's localStorage
 */
export function getAllMutations(): PendingMutation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.warn("[SyncManager] Gagal membaca antrean lokal:", e);
    return [];
  }
}

/**
 * Save raw mutations array to this browser's localStorage
 */
export function saveAllMutations(mutations: PendingMutation[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mutations));
  } catch (e) {
    console.warn("[SyncManager] Gagal menyimpan antrean lokal:", e);
  }
}

/**
 * Recovers any mutation left in 'processing' state (e.g. after browser crash/tab close)
 * and resets it back to 'pending' so it can be safely flushed.
 */
export function recoverInterruptedMutations(): void {
  const all = getAllMutations();
  let changed = false;
  const recovered = all.map((m) => {
    if (m.status === "processing") {
      changed = true;
      return { ...m, status: "pending" as MutationStatus };
    }
    return m;
  });
  if (changed) {
    saveAllMutations(recovered);
    console.log("[SyncManager] Memulihkan mutasi yang tertinggal dalam status processing.");
  }
}

// Automatically run recovery upon module load
if (typeof window !== "undefined") {
  recoverInterruptedMutations();
}

/**
 * Returns only mutations that are genuinely waiting to be sent to Firestore
 */
export function getPendingMutations(): PendingMutation[] {
  return getAllMutations().filter((m) => m.status === "pending" || m.status === "processing");
}

/**
 * Returns mutations that encountered a non-recoverable error
 */
export function getFailedMutations(): PendingMutation[] {
  return getAllMutations().filter((m) => m.status === "failed");
}

/**
 * Returns metrics broken down by lifecycle status for this browser
 */
export function getSyncMetrics(): SyncMetrics {
  const all = getAllMutations();
  let pendingCount = 0;
  let failedCount = 0;
  let processingCount = 0;

  for (const m of all) {
    if (m.status === "pending") pendingCount++;
    else if (m.status === "failed") failedCount++;
    else if (m.status === "processing") processingCount++;
  }

  return {
    pendingCount,
    failedCount,
    processingCount,
    totalLocalCount: all.length
  };
}

/**
 * Enqueue a mutation with deterministic ID and in-place deduplication.
 * Prevents multiple pending entries for the same document in this browser.
 */
export function enqueuePendingMutation(
  collectionName: string,
  docId: string,
  action: "set" | "delete",
  data?: any
): PendingMutation {
  const all = getAllMutations();
  const stableId = `mut_${collectionName}_${docId}`;

  // Filter out any existing mutation for this exact document (whether pending, processing, or failed)
  const remaining = all.filter((m) => m.id !== stableId && !(m.collectionName === collectionName && m.docId === docId));

  const newMutation: PendingMutation = {
    id: stableId,
    collectionName,
    docId,
    action,
    data: data ? JSON.parse(JSON.stringify(data)) : undefined,
    timestamp: new Date().toISOString(),
    retryCount: 0,
    status: "pending",
    strategy: "immediate"
  };

  remaining.push(newMutation);
  saveAllMutations(remaining);
  return newMutation;
}

/**
 * Removes a mutation after server confirms successful write
 */
export function removePendingMutation(id: string): void {
  const all = getAllMutations();
  const updated = all.filter((m) => m.id !== id);
  saveAllMutations(updated);
}

/**
 * Updates a mutation's status and records error if present
 */
export function updateMutationStatus(
  id: string,
  status: MutationStatus,
  errorMsg?: string
): void {
  const all = getAllMutations();
  const updated = all.map((m) => {
    if (m.id === id) {
      return {
        ...m,
        status,
        lastError: errorMsg || m.lastError,
        retryCount: status === "failed" ? m.retryCount : m.retryCount + 1
      };
    }
    return m;
  });
  saveAllMutations(updated);
}

/**
 * Allows user to clear quarantined failed mutations from this browser
 */
export function clearFailedMutations(): void {
  const all = getAllMutations();
  const nonFailed = all.filter((m) => m.status !== "failed");
  saveAllMutations(nonFailed);
}

/**
 * Allows user to retry all quarantined failed mutations
 */
export function retryFailedMutations(): void {
  const all = getAllMutations();
  const reset = all.map((m) => {
    if (m.status === "failed") {
      return { ...m, status: "pending" as MutationStatus, retryCount: 0, lastError: undefined };
    }
    return m;
  });
  saveAllMutations(reset);
}

export function isQuotaError(error: any): boolean {
  if (!error) return false;
  const msg = String(error?.message || error || "").toLowerCase();
  const code = String(error?.code || "");
  return (
    code === "resource-exhausted" ||
    msg.includes("quota exceeded") ||
    msg.includes("quota limit exceeded") ||
    msg.includes("daily read units") ||
    msg.includes("free daily read units")
  );
}

export function isOfflineError(error: any): boolean {
  if (!error) return false;
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const msg = String(error?.message || error || "").toLowerCase();
  const code = String(error?.code || "");
  return (
    code === "unavailable" ||
    msg.includes("the client is offline") ||
    msg.includes("network error") ||
    msg.includes("failed to fetch")
  );
}

export function isPermissionError(error: any): boolean {
  if (!error) return false;
  const msg = String(error?.message || error || "").toLowerCase();
  const code = String(error?.code || "");
  return (
    code === "permission-denied" ||
    code === "unauthenticated" ||
    msg.includes("permission denied") ||
    msg.includes("permission-denied") ||
    msg.includes("missing or insufficient permissions")
  );
}

export function isFatalValidationError(error: any): boolean {
  if (!error) return false;
  const code = String(error?.code || "");
  return code === "invalid-argument" || code === "out-of-range";
}

/**
 * Flush all pending mutations with:
 * - Status transition: pending -> processing -> completed/removed
 * - Non-destructive field merge to prevent multi-browser overwrites
 * - Pause on quota exceeded
 * - Pause on network offline
 * - Quarantine on non-retryable permission error
 */
export async function flushPendingMutations(
  db: Firestore,
  onQuotaExceeded?: () => void
): Promise<{ success: number; failed: number; quotaExceeded: boolean }> {
  // First recover any stale processing items
  recoverInterruptedMutations();

  const pending = getPendingMutations();
  if (pending.length === 0) {
    return { success: 0, failed: 0, quotaExceeded: false };
  }

  let successCount = 0;
  let failedCount = 0;
  let quotaHit = false;

  for (const mutation of pending) {
    // Mark as processing during transmission
    updateMutationStatus(mutation.id, "processing");

    try {
      const docRef = doc(db, mutation.collectionName, mutation.docId);
      if (mutation.action === "delete") {
        await deleteDoc(docRef);
      } else {
        // Multi-device conflict safety: merge preserves fields written by another browser
        await setDoc(docRef, mutation.data, { merge: true });
      }
      
      // Server confirmed write: remove from local outbox
      removePendingMutation(mutation.id);
      successCount++;
    } catch (err: any) {
      if (isQuotaError(err)) {
        quotaHit = true;
        updateMutationStatus(mutation.id, "pending");
        if (onQuotaExceeded) onQuotaExceeded();
        console.warn("[SyncManager] Kuota harian Firestore tercapai saat flush. Menjeda antrean.");
        break; // Stop immediately to preserve quota
      } else if (isOfflineError(err)) {
        failedCount++;
        updateMutationStatus(mutation.id, "pending");
        console.warn("[SyncManager] Jaringan terputus saat flush. Perubahan tetap aman di antrean lokal.");
        break; // Stop if offline
      } else if (isPermissionError(err) || isFatalValidationError(err)) {
        // Non-recoverable error: quarantine mutation so it doesn't block other mutations or loop forever
        failedCount++;
        console.error(`[SyncManager] Non-retryable error pada ${mutation.collectionName}/${mutation.docId}:`, err?.message || err);
        updateMutationStatus(mutation.id, "failed", err?.message || err?.code || "Permission or validation error");
      } else {
        // Transient error with exponential backoff / retry limit
        failedCount++;
        if (mutation.retryCount + 1 >= MAX_TRANSIENT_RETRIES) {
          console.warn(`[SyncManager] Mutasi ${mutation.id} mencapai batas maksimal percobaan (${MAX_TRANSIENT_RETRIES}). Dikarantina.`);
          updateMutationStatus(mutation.id, "failed", "Batas maksimal percobaan tercapai");
        } else {
          updateMutationStatus(mutation.id, "pending", err?.message || "Transient error");
        }
      }
    }
  }

  return { success: successCount, failed: failedCount, quotaExceeded: quotaHit };
}
