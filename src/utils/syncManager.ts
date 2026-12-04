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
const MAX_TRANSIENT_RETRIES = 8;
const MAX_DOC_BYTES_SAFE = 900_000;

let activeFlushPromise: Promise<{ success: number; failed: number; quotaExceeded: boolean }> | null = null;

/**
 * Recursively sanitizes data before writing to Firestore:
 * - Strips undefined properties from nested objects & arrays
 * - Converts non-finite numbers (NaN, Infinity) to 0 so Firestore & UI never crash
 * - Preserves primitives, arrays, Dates (converted to ISO string), and plain objects
 */
export function deepSanitizeFirestoreData<T = any>(value: T): T {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "number") {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }

  if (typeof value === "string" || typeof value === "boolean") {
    return value;
  }

  if (value instanceof Date) {
    return (Number.isNaN(value.getTime()) ? "" : value.toISOString()) as unknown as T;
  }

  if (Array.isArray(value)) {
    const cleanedArr = value
      .filter((item) => item !== undefined)
      .map((item) => deepSanitizeFirestoreData(item));
    return cleanedArr as unknown as T;
  }

  if (typeof value === "object") {
    const obj = value as Record<string, any>;
    const result: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      const prop = obj[key];
      if (prop === undefined || typeof prop === "function" || typeof prop === "symbol") {
        continue;
      }
      result[key] = deepSanitizeFirestoreData(prop);
    }
    return result as T;
  }

  return value;
}

/**
 * Guards document payload against Firestore's 1 MiB document size limit
 */
function guardPayloadSize(collectionName: string, data: any): any {
  if (!data || typeof data !== "object") return data;
  try {
    const serialized = JSON.stringify(data);
    if (serialized.length <= MAX_DOC_BYTES_SAFE) {
      return data;
    }

    // If an attendance record has an oversized selfie base64, keep the attendance record valid without crashing sync
    if (collectionName === "attendances" && typeof data.checkInSelfie === "string" && data.checkInSelfie.length > 250_000) {
      const { checkInSelfie: _oversized, ...rest } = data;
      return {
        ...rest,
        checkInSelfie: "",
      };
    }

    // If a lead has a massive history array, trim oldest system logs if needed to stay under 1MB
    if (collectionName === "leads" && Array.isArray(data.followUpHistory) && data.followUpHistory.length > 200) {
      return {
        ...data,
        followUpHistory: data.followUpHistory.slice(-200),
      };
    }
  } catch {
    // Ignore serialization checks if circular
  }
  return data;
}

export function isValidFirestorePathSegment(segment: string): boolean {
  return typeof segment === "string" && segment.trim().length > 0 && !segment.includes("/");
}

/**
 * Translates raw Firebase/network errors into clear, user-friendly Indonesian messages
 */
export function humanizeSyncError(error: any): string {
  if (!error) return "Gangguan koneksi ke server Cloud.";
  const code = String(error?.code || "").toLowerCase();
  const rawMsg = String(error?.message || error || "");
  const msgLower = rawMsg.toLowerCase();

  if (isQuotaError(error)) {
    return "Kuota harian database Cloud tercapai. Data tetap aman tersimpan di browser ini.";
  }
  if (isOfflineError(error)) {
    return "Koneksi internet terputus atau jaringan sedang lambat.";
  }
  if (isPermissionError(error)) {
    return "Izin akses database ditolak (Permission Denied).";
  }
  if (code === "invalid-argument" || msgLower.includes("unsupported field value") || msgLower.includes("invalid data")) {
    return "Format data tidak sesuai aturan server (mis. field kosong tidak valid atau ukuran > 1 MB).";
  }
  if (code === "out-of-range") {
    return "Nilai atau panjang data melebihi batas maksimal server.";
  }
  if (code === "deadline-exceeded" || msgLower.includes("timeout") || msgLower.includes("timed out")) {
    return "Server Cloud lambat merespons (Timeout jaringan).";
  }
  if (code === "aborted" || code === "internal") {
    return "Gangguan sementara pada server Cloud. Silakan coba kirim ulang.";
  }

  return rawMsg.length > 140 ? `${rawMsg.slice(0, 140)}...` : rawMsg || "Gagal mengirim perubahan ke server Cloud.";
}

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
 * and safely cleans obsolete non-critical log failures so users don't get stuck with false alarms.
 */
export function recoverInterruptedMutations(): void {
  const all = getAllMutations();
  let changed = false;
  const recovered: PendingMutation[] = [];

  for (const m of all) {
    if (!m || !isValidFirestorePathSegment(m.collectionName) || !isValidFirestorePathSegment(m.docId)) {
      changed = true;
      continue;
    }

    // Old activity logs that exhausted transient retries should not trap users with "1 error"
    if (
      m.status === "failed" &&
      m.collectionName === "user_activity_logs" &&
      (m.lastError || "").includes("Batas maksimal percobaan")
    ) {
      changed = true;
      continue;
    }

    if (m.status === "processing") {
      changed = true;
      recovered.push({ ...m, status: "pending" as MutationStatus });
      continue;
    }

    recovered.push(m);
  }

  if (changed) {
    saveAllMutations(recovered);
    console.log("[SyncManager] Memulihkan antrean sinkronisasi lokal.");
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
    totalLocalCount: all.length,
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
  const remaining = all.filter(
    (m) => m.id !== stableId && !(m.collectionName === collectionName && m.docId === docId)
  );

  const sanitizedData =
    action === "set" && data !== undefined
      ? guardPayloadSize(collectionName, deepSanitizeFirestoreData(data))
      : undefined;

  const newMutation: PendingMutation = {
    id: stableId,
    collectionName,
    docId,
    action,
    data: sanitizedData ? JSON.parse(JSON.stringify(sanitizedData)) : undefined,
    timestamp: new Date().toISOString(),
    retryCount: 0,
    status: "pending",
    strategy: "immediate",
  };

  remaining.push(newMutation);
  saveAllMutations(remaining);
  return newMutation;
}

/**
 * Removes a mutation after server confirms successful write or user dismisses it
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
        retryCount: status === "failed" || status === "processing" ? m.retryCount : m.retryCount + 1,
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
 * Allows user to retry a single quarantined failed mutation
 */
export function retrySingleMutation(id: string): void {
  const all = getAllMutations();
  const reset = all.map((m) => {
    if (m.id === id) {
      return {
        ...m,
        status: "pending" as MutationStatus,
        retryCount: 0,
        lastError: undefined,
        data: m.action === "set" && m.data !== undefined ? deepSanitizeFirestoreData(m.data) : m.data,
      };
    }
    return m;
  });
  saveAllMutations(reset);
}

/**
 * Allows user to retry all quarantined failed mutations
 */
export function retryFailedMutations(): void {
  const all = getAllMutations();
  const reset = all.map((m) => {
    if (m.status === "failed") {
      return {
        ...m,
        status: "pending" as MutationStatus,
        retryCount: 0,
        lastError: undefined,
        data: m.action === "set" && m.data !== undefined ? deepSanitizeFirestoreData(m.data) : m.data,
      };
    }
    return m;
  });
  saveAllMutations(reset);
}

/**
 * Formats a mutation into human-readable Indonesian display labels for UI popovers
 */
export function getMutationDisplayInfo(mutation: PendingMutation): {
  collectionLabel: string;
  itemLabel: string;
  actionLabel: string;
  errorLabel: string;
  formattedTime: string;
} {
  const collectionMap: Record<string, string> = {
    leads: "Data Prospek (Leads)",
    attendances: "Data Absensi",
    activities: "Aktivitas Harian",
    projects: "Data Proyek",
    team_members: "Data Tim / Akun",
    user_activity_logs: "Log Aktivitas",
    ad_metrics: "Metrik Iklan",
    content_productions: "Produksi Konten",
    kpr_monitorings: "Monitoring KPR",
    settings: "Pengaturan Sistem",
  };

  const collectionLabel = collectionMap[mutation.collectionName] || mutation.collectionName;
  const actionLabel = mutation.action === "delete" ? "Hapus" : "Simpan";

  const d = mutation.data || {};
  const itemLabel =
    d.nama ||
    d.salesName ||
    d.name ||
    d.leadName ||
    d.title ||
    d.action ||
    mutation.docId;

  let formattedTime = "-";
  try {
    if (mutation.timestamp) {
      formattedTime = new Date(mutation.timestamp).toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    }
  } catch {}

  const errorLabel =
    mutation.lastError || "Gagal mengirim perubahan ke server Cloud.";

  return {
    collectionLabel,
    itemLabel: String(itemLabel || mutation.docId),
    actionLabel,
    errorLabel,
    formattedTime,
  };
}

export function isQuotaError(error: any): boolean {
  if (!error) return false;
  const msg = String(error?.message || error || "").toLowerCase();
  const code = String(error?.code || "").toLowerCase();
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
  const code = String(error?.code || "").toLowerCase();
  return (
    code === "unavailable" ||
    code === "deadline-exceeded" ||
    msg.includes("the client is offline") ||
    msg.includes("network error") ||
    msg.includes("failed to fetch") ||
    msg.includes("load failed") ||
    msg.includes("timed out")
  );
}

export function isPermissionError(error: any): boolean {
  if (!error) return false;
  const msg = String(error?.message || error || "").toLowerCase();
  const code = String(error?.code || "").toLowerCase();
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
  const code = String(error?.code || "").toLowerCase();
  const msg = String(error?.message || error || "").toLowerCase();
  return (
    code === "invalid-argument" ||
    code === "out-of-range" ||
    msg.includes("unsupported field value") ||
    msg.includes("invalid data")
  );
}

/**
 * Flush all pending mutations with:
 * - Single-flight mutex lock to prevent concurrent flush race conditions
 * - Deep sanitization & payload size safety before every Firestore write
 * - Non-destructive field merge to prevent multi-browser overwrites
 * - Pause on quota exceeded or offline
 * - Graceful auto-cleanup for non-critical exhausted log mutations
 */
export async function flushPendingMutations(
  db: Firestore,
  onQuotaExceeded?: () => void
): Promise<{ success: number; failed: number; quotaExceeded: boolean }> {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  activeFlushPromise = (async () => {
    recoverInterruptedMutations();

    const pending = getPendingMutations();
    if (pending.length === 0) {
      return { success: 0, failed: 0, quotaExceeded: false };
    }

    let successCount = 0;
    let failedCount = 0;
    let quotaHit = false;

    for (const mutation of pending) {
      if (!isValidFirestorePathSegment(mutation.collectionName) || !isValidFirestorePathSegment(mutation.docId)) {
        removePendingMutation(mutation.id);
        continue;
      }

      updateMutationStatus(mutation.id, "processing");

      try {
        const docRef = doc(db, mutation.collectionName, mutation.docId);
        if (mutation.action === "delete") {
          await deleteDoc(docRef);
        } else {
          const cleanPayload = guardPayloadSize(
            mutation.collectionName,
            deepSanitizeFirestoreData(mutation.data || {})
          );
          await setDoc(docRef, cleanPayload, { merge: true });
        }

        removePendingMutation(mutation.id);
        successCount++;
      } catch (err: any) {
        const readableReason = humanizeSyncError(err);

        if (isQuotaError(err)) {
          quotaHit = true;
          updateMutationStatus(mutation.id, "pending", readableReason);
          if (onQuotaExceeded) onQuotaExceeded();
          console.warn("[SyncManager] Kuota harian Firestore tercapai saat flush. Menjeda antrean.");
          break;
        } else if (isOfflineError(err)) {
          failedCount++;
          updateMutationStatus(mutation.id, "pending", readableReason);
          console.warn("[SyncManager] Jaringan terputus/lambat saat flush. Perubahan tetap aman di antrean lokal.");
          break;
        } else if (isPermissionError(err) || isFatalValidationError(err)) {
          failedCount++;
          console.error(
            `[SyncManager] Non-retryable error pada ${mutation.collectionName}/${mutation.docId}:`,
            err?.message || err
          );
          updateMutationStatus(mutation.id, "failed", readableReason);
        } else {
          failedCount++;
          if (mutation.retryCount + 1 >= MAX_TRANSIENT_RETRIES) {
            if (mutation.collectionName === "user_activity_logs") {
              // Non-critical activity log: drop gracefully instead of alarming users
              removePendingMutation(mutation.id);
            } else {
              console.warn(
                `[SyncManager] Mutasi ${mutation.id} mencapai batas maksimal percobaan (${MAX_TRANSIENT_RETRIES}). Dikarantina.`
              );
              updateMutationStatus(
                mutation.id,
                "failed",
                `Gagal sinkron setelah ${MAX_TRANSIENT_RETRIES}x percobaan (${readableReason})`
              );
            }
          } else {
            updateMutationStatus(mutation.id, "pending", readableReason);
          }
        }
      }
    }

    return { success: successCount, failed: failedCount, quotaExceeded: quotaHit };
  })();

  try {
    return await activeFlushPromise;
  } finally {
    activeFlushPromise = null;
  }
}
