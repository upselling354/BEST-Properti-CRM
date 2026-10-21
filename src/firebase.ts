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

try {
  setLogLevel("error");
} catch {}

const firebaseConfig = {
  projectId: "citric-zepplin-8tj8l",
  appId: "1:458777102166:web:ae3603b1bed98252fa38f7",
  apiKey: "AIzaSyB6rDMHdsA3JDyEqGUkNaqE4usSDbUUVHM",
  authDomain: "citric-zepplin-8tj8l.firebaseapp.com",
  storageBucket: "citric-zepplin-8tj8l.firebasestorage.app",
  messagingSenderId: "458777102166"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Use custom firestoreDatabaseId with high-performance IndexedDB multi-tab offline persistence
const databaseId = "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647";

function createFirestoreInstance() {
  if (typeof window !== "undefined") {
    try {
      return initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager()
        })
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

// Lightweight connectivity validation: runs only once per browser session to save read units
async function testConnectionOnce() {
  if (typeof window === "undefined") return;
  try {
    const alreadyTested = sessionStorage.getItem("best_crm_conn_checked");
    if (alreadyTested === "true") return;

    await getDocFromServer(doc(db, 'test', 'connection'));
    sessionStorage.setItem("best_crm_conn_checked", "true");
  } catch (error: any) {
    sessionStorage.setItem("best_crm_conn_checked", "true");
    if (error?.message && error.message.includes('the client is offline')) {
      console.warn("[Firestore] Offline mode active.");
    }
  }
}

testConnectionOnce();
