import { getFirestoreDocREST, setFirestoreDocREST } from "../firestoreRestClient";
import { getAdminFirestore } from "../firebaseAdmin";
import { AIProviderId, AIProviderRoutingConfig } from "./types";

const VALID_PROVIDERS: AIProviderId[] = ["gemini", "openai", "huggingface"];

export function getFallbackRoutingConfig(): AIProviderRoutingConfig {
  const primary = (process.env.AI_PRIMARY_PROVIDER || "gemini") as AIProviderId;
  const fallback1 = (process.env.AI_FALLBACK_PROVIDER || "openai") as AIProviderId;
  const fallback2 = (process.env.AI_SECONDARY_FALLBACK_PROVIDER || "huggingface") as AIProviderId;

  return {
    primary: VALID_PROVIDERS.includes(primary) ? primary : "gemini",
    fallback1: VALID_PROVIDERS.includes(fallback1) ? fallback1 : "openai",
    fallback2: VALID_PROVIDERS.includes(fallback2) ? fallback2 : "huggingface",
  };
}

/**
 * Load persistent routing config from Firestore system_config/ai_provider
 */
export async function loadRoutingConfigFromFirestore(): Promise<AIProviderRoutingConfig> {
  const fallback = getFallbackRoutingConfig();

  try {
    // 1. Try REST API first (works reliably across container environments with API Key)
    const restResult = await getFirestoreDocREST<{
      primary?: string;
      fallback1?: string;
      fallback2?: string;
    }>("system_config", "ai_provider");

    if (restResult.exists && restResult.data) {
      const primary = restResult.data.primary as AIProviderId;
      const fallback1 = restResult.data.fallback1 as AIProviderId;
      const fallback2 = restResult.data.fallback2 as AIProviderId;

      if (
        VALID_PROVIDERS.includes(primary) &&
        VALID_PROVIDERS.includes(fallback1) &&
        VALID_PROVIDERS.includes(fallback2) &&
        primary !== fallback1 &&
        primary !== fallback2 &&
        fallback1 !== fallback2
      ) {
        console.log(
          `[RoutingPersistence] Loaded routing from Firestore: Primary=${primary}, Fallback1=${fallback1}, Fallback2=${fallback2}`
        );
        return { primary, fallback1, fallback2 };
      }
    }

    // 2. Fallback to Admin Firestore SDK if available and not denied
    const db = await getAdminFirestore();
    if (db) {
      try {
        const docRef = db.collection("system_config").doc("ai_provider");
        const snapshot = await docRef.get();
        if (snapshot.exists) {
          const data = snapshot.data();
          if (data) {
            const primary = data.primary as AIProviderId;
            const fallback1 = data.fallback1 as AIProviderId;
            const fallback2 = data.fallback2 as AIProviderId;

            if (
              VALID_PROVIDERS.includes(primary) &&
              VALID_PROVIDERS.includes(fallback1) &&
              VALID_PROVIDERS.includes(fallback2) &&
              primary !== fallback1 &&
              primary !== fallback2 &&
              fallback1 !== fallback2
            ) {
              return { primary, fallback1, fallback2 };
            }
          }
        }
      } catch (adminErr: any) {
        // Silently ignore gRPC IAM permission error since REST API / env is available
      }
    }

    return fallback;
  } catch (err: any) {
    return fallback;
  }
}

/**
 * Save persistent routing config to Firestore system_config/ai_provider
 * Strictly non-secret document.
 */
export async function saveRoutingConfigToFirestore(
  routing: Partial<AIProviderRoutingConfig>,
  updatedByUid: string
): Promise<AIProviderRoutingConfig> {
  const primary = (routing.primary || "gemini") as AIProviderId;
  const fallback1 = (routing.fallback1 || "openai") as AIProviderId;
  const fallback2 = (routing.fallback2 || "huggingface") as AIProviderId;

  // Validate provider values
  if (!VALID_PROVIDERS.includes(primary) || !VALID_PROVIDERS.includes(fallback1) || !VALID_PROVIDERS.includes(fallback2)) {
    throw new Error("Invalid provider ID specified in routing configuration.");
  }

  // Deduplicate slots if duplicate specified
  let validFallback1 = fallback1;
  let validFallback2 = fallback2;

  if (validFallback1 === primary) {
    validFallback1 = VALID_PROVIDERS.find((p) => p !== primary && p !== validFallback2) || "openai";
  }
  if (validFallback2 === primary || validFallback2 === validFallback1) {
    validFallback2 = VALID_PROVIDERS.find((p) => p !== primary && p !== validFallback1) || "huggingface";
  }

  const cleanConfig: AIProviderRoutingConfig = {
    primary,
    fallback1: validFallback1,
    fallback2: validFallback2,
  };

  const payload = {
    primary: cleanConfig.primary,
    fallback1: cleanConfig.fallback1,
    fallback2: cleanConfig.fallback2,
    updatedAt: new Date().toISOString(),
    updatedBy: updatedByUid || "admin",
  };

  // 1. Save via Firestore REST API
  try {
    await setFirestoreDocREST("system_config", "ai_provider", payload);
    console.log(`[RoutingPersistence] Saved routing config to Firestore by ${updatedByUid}`);
  } catch (restErr: any) {
    // 2. Fallback to Admin Firestore SDK if available
    const db = await getAdminFirestore();
    if (db) {
      try {
        const docRef = db.collection("system_config").doc("ai_provider");
        await docRef.set(payload, { merge: true });
      } catch (dbErr: any) {
        console.warn("[RoutingPersistence] Fallback Firestore save error:", dbErr?.message || dbErr);
      }
    }
  }

  return cleanConfig;
}
