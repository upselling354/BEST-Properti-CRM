import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  initializeFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager, 
  doc, 
  getDocFromServer, 
  setLogLevel 
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import firebaseConfig from "../firebase-applet-config.json";

try {
  setLogLevel("error");
} catch {}

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Use custom firestoreDatabaseId with high-performance IndexedDB multi-tab offline persistence
// and experimentalForceLongPolling: true to prevent 10s streaming timeouts behind proxies/iframes
const databaseId = firebaseConfig.firestoreDatabaseId || "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647";

function createFirestoreInstance() {
  if (typeof window !== "undefined") {
    try {
      return initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager()
        }),
        experimentalForceLongPolling: true,
      }, databaseId);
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

// Lightweight connectivity validation: runs only once per browser session with non-blocking timeout
async function testConnectionOnce() {
  if (typeof window === "undefined") return;
  try {
    const alreadyTested = sessionStorage.getItem("best_crm_conn_checked");
    if (alreadyTested === "true") return;

    // Set guard flag first to prevent repeated calls
    sessionStorage.setItem("best_crm_conn_checked", "true");

    // Race connection check with 4s timeout so app never hangs or logs 10s warnings
    const checkPromise = getDocFromServer(doc(db, 'test', 'connection'));
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error("Connection check timed out")), 4000)
    );
    await Promise.race([checkPromise, timeoutPromise]);
  } catch (error: any) {
    if (error?.message && error.message.includes('the client is offline')) {
      console.warn("[Firestore] Offline mode active.");
    }
  }
}

testConnectionOnce();

