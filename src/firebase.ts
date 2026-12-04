import { initializeApp } from "firebase/app";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  disableNetwork,
  enableNetwork,
  setLogLevel,
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import firebaseConfig from "../firebase-applet-config.json";

const QUOTA_COOLDOWN_KEY = "best_crm_quota_cooldown_until";
const QUOTA_SESSION_KEY = "best_crm_quota_exceeded";
const QUOTA_COOLDOWN_MS = 15 * 60 * 1000;

try {
  // Suppress Firestore SDK internal transport chatter (such as 10s long-poll/offline logs);
  // application-level error callbacks handle quota, permission, and offline states explicitly.
  setLogLevel("silent");
} catch {}

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Use custom firestoreDatabaseId with IndexedDB multi-tab offline persistence
// and experimentalAutoDetectLongPolling so WebChannel works fast and only falls back when required.
const databaseId = firebaseConfig.firestoreDatabaseId || "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647";

function createFirestoreInstance() {
  if (typeof window !== "undefined") {
    try {
      return initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
          experimentalAutoDetectLongPolling: true,
        },
        databaseId
      );
    } catch {
      // Fallback if already initialized in HMR or environment
      return getFirestore(app, databaseId);
    }
  }
  return getFirestore(app, databaseId);
}

export const db = createFirestoreInstance();

// Initialize Firebase Authentication
export const auth = getAuth(app);

function isQuotaExceededErr(error: any): boolean {
  if (!error) return false;
  const code = String(error?.code || "").toLowerCase();
  const msg = String(error?.message || error || "").toLowerCase();
  return (
    code === "resource-exhausted" ||
    msg.includes("quota exceeded") ||
    msg.includes("quota limit exceeded") ||
    msg.includes("free daily read units")
  );
}

export function isFirestoreQuotaCooldownActive(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (sessionStorage.getItem(QUOTA_SESSION_KEY) === "true") {
      return true;
    }
    const untilRaw = localStorage.getItem(QUOTA_COOLDOWN_KEY);
    if (untilRaw) {
      const until = Number(untilRaw);
      if (Number.isFinite(until) && Date.now() < until) {
        return true;
      }
      localStorage.removeItem(QUOTA_COOLDOWN_KEY);
    }
  } catch {}
  return false;
}

export async function pauseFirestoreNetwork(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await disableNetwork(db);
  } catch {}
}

export async function resumeFirestoreNetwork(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    await enableNetwork(db);
  } catch {}
}

export function markFirestoreQuotaExceeded(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(QUOTA_SESSION_KEY, "true");
    localStorage.setItem(QUOTA_COOLDOWN_KEY, String(Date.now() + QUOTA_COOLDOWN_MS));
  } catch {}
  void pauseFirestoreNetwork();
}

export function clearFirestoreQuotaExceeded(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(QUOTA_SESSION_KEY);
    localStorage.removeItem(QUOTA_COOLDOWN_KEY);
  } catch {}
}

let connectionCheckPromise: Promise<{ online: boolean; quotaExceeded: boolean }> | null = null;

// Lightweight connectivity validation: runs once per page load with quota-cooldown awareness
export function waitForFirestoreConnectionCheck(): Promise<{ online: boolean; quotaExceeded: boolean }> {
  if (typeof window === "undefined") {
    return Promise.resolve({ online: true, quotaExceeded: false });
  }

  if (connectionCheckPromise) {
    return connectionCheckPromise;
  }

  connectionCheckPromise = (async () => {
    if (isFirestoreQuotaCooldownActive()) {
      await pauseFirestoreNetwork();
      return { online: false, quotaExceeded: true };
    }

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return { online: false, quotaExceeded: false };
    }

    try {
      const alreadyTested = sessionStorage.getItem("best_crm_conn_checked");
      if (alreadyTested === "true") {
        return { online: true, quotaExceeded: false };
      }

      sessionStorage.setItem("best_crm_conn_checked", "true");

      // Race connection check with 3.5s timeout so app never hangs
      const checkPromise = getDocFromServer(doc(db, "test", "connection"));
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Connection check timed out")), 3500)
      );
      await Promise.race([checkPromise, timeoutPromise]);
      return { online: true, quotaExceeded: false };
    } catch (error: any) {
      if (isQuotaExceededErr(error)) {
        markFirestoreQuotaExceeded();
        console.warn("[Firestore] Kuota harian database tercapai. Beralih ke mode cache lokal aman.");
        return { online: false, quotaExceeded: true };
      }
      if (error?.message && error.message.includes("the client is offline")) {
        console.warn("[Firestore] Offline mode active.");
      }
      return { online: false, quotaExceeded: false };
    }
  })();

  return connectionCheckPromise;
}

void waitForFirestoreConnectionCheck();
