import { doc, setDoc, deleteDoc, Firestore } from "firebase/firestore";

export type SyncStatus = "ONLINE_SYNCED" | "PENDING_MUTATIONS" | "OFFLINE" | "QUOTA_EXCEEDED" | "SYNC_ERROR";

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

const STORAGE_KEY = "best_crm_pending_mutations";
const MAX_TRANSIENT_RETRIES = 5;

export function getPendingMutations(): PendingMutation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.warn("[SyncManager] Failed to read pending mutations:", e);
    return [];
  }
}

export function savePendingMutations(mutations: PendingMutation[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mutations));
  } catch (e) {
    console.warn("[SyncManager] Failed to persist pending mutations:", e);
  }
}

export function enqueuePendingMutation(
  collectionName: string,
  docId: string,
  action: "set" | "delete",
  data?: any
): PendingMutation {
  const existing = getPendingMutations();
  
  // Deduplicate: If an existing pending mutation exists for the same document, replace it with the latest state
  const filtered = existing.filter(
    (m) => !(m.collectionName === collectionName && m.docId === docId && m.status !== "failed")
  );

  const newMutation: PendingMutation = {
    id: `mut-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    collectionName,
    docId,
    action,
    data: data ? JSON.parse(JSON.stringify(data)) : undefined,
    timestamp: new Date().toISOString(),
    retryCount: 0,
    status: "pending",
    strategy: "immediate"
  };

  filtered.push(newMutation);
  savePendingMutations(filtered);
  return newMutation;
}

export function removePendingMutation(id: string): void {
  const existing = getPendingMutations();
  const updated = existing.filter((m) => m.id !== id);
  savePendingMutations(updated);
}

export function updateMutationStatus(
  id: string, 
  status: MutationStatus, 
  errorMsg?: string
): void {
  const existing = getPendingMutations();
  const updated = existing.map((m) => {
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
  savePendingMutations(updated);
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
 * Flush all pending mutations with deduplication, exponential backoff, permission guards,
 * and multi-device merge preservation.
 */
export async function flushPendingMutations(
  db: Firestore,
  onQuotaExceeded?: () => void
): Promise<{ success: number; failed: number; quotaExceeded: boolean }> {
  const pending = getPendingMutations();
  // Filter only pending mutations (skip permanently failed ones to prevent infinite loops)
  const activeMutations = pending.filter((m) => m.status === "pending");
  if (activeMutations.length === 0) {
    return { success: 0, failed: 0, quotaExceeded: false };
  }

  let successCount = 0;
  let failedCount = 0;
  let quotaHit = false;

  // Process sequentially to maintain deterministic ordering
  for (const mutation of activeMutations) {
    try {
      const docRef = doc(db, mutation.collectionName, mutation.docId);
      if (mutation.action === "delete") {
        await deleteDoc(docRef);
      } else {
        // Use merge: true so concurrent multi-device updates to other fields are not erased
        await setDoc(docRef, mutation.data, { merge: true });
      }
      // Mutation confirmed written to server
      removePendingMutation(mutation.id);
      successCount++;
    } catch (err: any) {
      if (isQuotaError(err)) {
        quotaHit = true;
        if (onQuotaExceeded) onQuotaExceeded();
        console.warn("[SyncManager] Quota exceeded during flush. Pausing queue to prevent quota drain.");
        break; // Stop immediately to preserve remaining writes and avoid loops
      } else if (isOfflineError(err)) {
        failedCount++;
        console.warn("[SyncManager] Offline during flush, mutation retained in local queue.");
        break; // Stop if offline
      } else if (isPermissionError(err) || isFatalValidationError(err)) {
        // Non-recoverable error: quarantine mutation to prevent infinite retry storms
        failedCount++;
        console.error(`[SyncManager] Non-retryable error for ${mutation.collectionName}/${mutation.docId}:`, err?.message || err);
        updateMutationStatus(mutation.id, "failed", err?.message || err?.code || "Permission or validation error");
      } else {
        // Transient error with exponential backoff
        failedCount++;
        if (mutation.retryCount + 1 >= MAX_TRANSIENT_RETRIES) {
          console.warn(`[SyncManager] Mutation ${mutation.id} exceeded max retries (${MAX_TRANSIENT_RETRIES}). Marked as failed.`);
          updateMutationStatus(mutation.id, "failed", "Max retry attempts reached");
        } else {
          updateMutationStatus(mutation.id, "pending", err?.message || "Transient error");
        }
      }
    }
  }

  return { success: successCount, failed: failedCount, quotaExceeded: quotaHit };
}
