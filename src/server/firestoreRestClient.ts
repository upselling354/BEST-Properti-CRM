import fs from "fs";
import path from "path";

interface FirebaseConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

let cachedConfig: FirebaseConfig | null = null;

export function getFirebaseConfig(): FirebaseConfig {
  if (cachedConfig) return cachedConfig;

  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, "utf-8");
      cachedConfig = JSON.parse(raw);
      return cachedConfig!;
    }
  } catch (err: any) {
    console.warn("[FirestoreREST] Error loading firebase-applet-config.json:", err?.message || err);
  }

  cachedConfig = {
    projectId: process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || "citric-zepplin-8tj8l",
    apiKey: process.env.FIREBASE_API_KEY || "",
    firestoreDatabaseId: "ai-studio-096089bc-93ee-444d-bfa3-989a1ebee647",
  };
  return cachedConfig;
}

/**
 * Fetch a single document from Firestore via REST API
 */
export async function getFirestoreDocREST<T = any>(
  collection: string,
  docId: string
): Promise<{ exists: boolean; data?: T }> {
  const config = getFirebaseConfig();
  const databaseId = config.firestoreDatabaseId || "(default)";
  const url = `https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/${databaseId}/documents/${collection}/${docId}?key=${config.apiKey}`;

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    });

    if (res.status === 404) {
      return { exists: false };
    }

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      console.warn(`[FirestoreREST] GET ${collection}/${docId} returned ${res.status}: ${errBody}`);
      return { exists: false };
    }

    const json = await res.json();
    if (!json || !json.fields) {
      return { exists: false };
    }

    const parsedData: Record<string, any> = {};
    for (const [key, val] of Object.entries(json.fields as Record<string, any>)) {
      if (val.stringValue !== undefined) parsedData[key] = val.stringValue;
      else if (val.integerValue !== undefined) parsedData[key] = parseInt(val.integerValue, 10);
      else if (val.doubleValue !== undefined) parsedData[key] = parseFloat(val.doubleValue);
      else if (val.booleanValue !== undefined) parsedData[key] = val.booleanValue;
      else if (val.timestampValue !== undefined) parsedData[key] = val.timestampValue;
      else if (val.arrayValue?.values) {
        parsedData[key] = val.arrayValue.values.map((v: any) => v.stringValue || v.integerValue || v);
      } else if (val.nullValue !== undefined) {
        parsedData[key] = null;
      } else {
        parsedData[key] = val;
      }
    }

    return { exists: true, data: parsedData as T };
  } catch (err: any) {
    console.warn(`[FirestoreREST] Network error getting ${collection}/${docId}:`, err?.message || err);
    return { exists: false };
  }
}

/**
 * Set/Patch a single document in Firestore via REST API
 */
export async function setFirestoreDocREST(
  collection: string,
  docId: string,
  data: Record<string, any>
): Promise<boolean> {
  const config = getFirebaseConfig();
  const databaseId = config.firestoreDatabaseId || "(default)";
  const fields: Record<string, any> = {};
  const fieldPaths: string[] = [];

  for (const [key, val] of Object.entries(data)) {
    fieldPaths.push(`updateMask.fieldPaths=${encodeURIComponent(key)}`);
    if (typeof val === "string") {
      fields[key] = { stringValue: val };
    } else if (typeof val === "number") {
      fields[key] = Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    } else if (typeof val === "boolean") {
      fields[key] = { booleanValue: val };
    } else if (val === null || val === undefined) {
      fields[key] = { nullValue: null };
    } else if (Array.isArray(val)) {
      fields[key] = {
        arrayValue: {
          values: val.map((item) => ({ stringValue: String(item) })),
        },
      };
    } else {
      fields[key] = { stringValue: JSON.stringify(val) };
    }
  }

  const queryParams = [`key=${config.apiKey}`, ...fieldPaths].join("&");
  const url = `https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/${databaseId}/documents/${collection}/${docId}?${queryParams}`;

  try {
    const res = await fetch(url, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ fields }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(`[FirestoreREST] PATCH ${collection}/${docId} failed (${res.status}):`, errText);
      return false;
    }

    return true;
  } catch (err: any) {
    console.warn(`[FirestoreREST] Network error setting ${collection}/${docId}:`, err?.message || err);
    return false;
  }
}
