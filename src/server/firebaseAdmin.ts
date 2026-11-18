import { getFirestoreDocREST } from "./firestoreRestClient";

const projectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || "citric-zepplin-8tj8l";
const databaseId = "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647";

let adminApp: any;

async function ensureAdminApp(): Promise<any | undefined> {
  if (adminApp) return adminApp;
  try {
    const appPkg = "firebase-admin/app";
    const { initializeApp, getApps } = await import(/* @vite-ignore */ appPkg);
    if (!getApps().length) {
      adminApp = initializeApp({ projectId });
      console.log(`[FirebaseAdmin] Initialized for project: ${projectId}`);
    } else {
      adminApp = getApps()[0];
    }
  } catch (err: any) {
    console.warn("[FirebaseAdmin] Lazy initialization skipped/unavailable:", err?.message || err);
  }
  return adminApp;
}

export async function getAdminAuth() {
  const app = await ensureAdminApp();
  const authPkg = "firebase-admin/auth";
  const { getAuth } = await import(/* @vite-ignore */ authPkg);
  return getAuth(app);
}

export async function getAdminFirestore(): Promise<any | null> {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT) {
    return null;
  }
  try {
    const app = await ensureAdminApp();
    if (!app) return null;
    const fsPkg = "firebase-admin/firestore";
    const { getFirestore } = await import(/* @vite-ignore */ fsPkg);
    try {
      return getFirestore(app, databaseId);
    } catch {
      return getFirestore(app);
    }
  } catch {
    return null;
  }
}

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  role: string;
}

export type AuthVerificationResult =
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; status: number; error: string };

/**
 * Verifies the Firebase ID Token from Authorization header and performs
 * an authoritative role lookup. Rejects forged client-side headers.
 */
export async function verifyFirebaseTokenAndRole(
  authHeader?: string
): Promise<AuthVerificationResult> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      status: 401,
      error: "Autentikasi gagal: Header 'Authorization: Bearer <ID_TOKEN>' diperlukan.",
    };
  }

  const idToken = authHeader.split("Bearer ")[1]?.trim();
  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: "Autentikasi gagal: ID Token kosong.",
    };
  }

  try {
    // 1. Cryptographically verify the Firebase ID Token
    const auth = await getAdminAuth();
    const decodedToken = await auth.verifyIdToken(idToken);
    const uid = decodedToken.uid;
    const email = decodedToken.email;

    // 2. Authoritative Single Source of Truth: Firestore /users/{uid} or /team_members/{uid} document
    let userRole = "";

    // 2a. Try REST lookup
    try {
      const userDoc = await getFirestoreDocREST<{ role?: string }>("users", uid);
      if (userDoc.exists && userDoc.data?.role) {
        userRole = userDoc.data.role.toLowerCase().trim();
      } else {
        const teamDoc = await getFirestoreDocREST<{ role?: string }>("team_members", uid);
        if (teamDoc.exists && teamDoc.data?.role) {
          userRole = teamDoc.data.role.toLowerCase().trim();
        }
      }
    } catch {
      // Fall through to other sources
    }

    // 2b. Fallback to Admin SDK if role not found yet
    if (!userRole) {
      const db = await getAdminFirestore();
      if (db) {
        try {
          const userDoc = await db.collection("users").doc(uid).get();
          if (userDoc.exists) {
            const data = userDoc.data();
            userRole = (data?.role || "").toLowerCase().trim();
          }
        } catch {
          // Silently ignore gRPC IAM permission error
        }
      }
    }

    // 3. Fallback: Custom Claims if Firestore document not yet populated
    if (!userRole && decodedToken.role) {
      userRole = (decodedToken.role as string).toLowerCase().trim();
    }

    // 4. Fallback: Whitelist check for primary owner email
    if (!userRole && email) {
      if (email === "upselling354@gmail.com") {
        userRole = "owner";
      }
    }

    // 5. Authoritative decision (Fail closed)
    const isAuthorized = ["admin", "owner", "superadmin"].includes(userRole);
    if (!isAuthorized) {
      return {
        ok: false,
        status: 403,
        error: `Akses ditolak: User (${email || uid}) dengan role '${userRole || "sales"}' tidak memiliki hak akses Admin atau Owner.`,
      };
    }

    return {
      ok: true,
      user: {
        uid,
        email,
        role: userRole,
      },
    };
  } catch (err: any) {
    console.error("[FirebaseAdmin] Token verification failed:", err?.message || err);
    return {
      ok: false,
      status: 401,
      error: `Autentikasi gagal: Token tidak valid atau telah kedaluwarsa (${err?.code || err?.message || "Invalid Token"}).`,
    };
  }
}
