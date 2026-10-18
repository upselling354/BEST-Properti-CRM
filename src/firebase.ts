import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDocFromServer, setLogLevel } from "firebase/firestore";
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

// Use custom firestoreDatabaseId if provided, otherwise default
const databaseId = "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647";
export const db = databaseId 
  ? getFirestore(app, databaseId) 
  : getFirestore(app);

// Initialize Firebase Authentication
export const auth = getAuth(app);

// Connectivity validation
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log("Firebase Firestore connected successfully!");
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration or network status.");
    } else {
      console.log("Firestore connection test completed:", (error as Error).message);
    }
  }
}

testConnection();
