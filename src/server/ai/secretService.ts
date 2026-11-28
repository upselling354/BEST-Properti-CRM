import { AIProviderId } from "./types";

const projectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || "citric-zepplin-8tj8l";

// Secret Manager mapping
const SECRET_NAME_MAP: Record<AIProviderId, string> = {
  gemini: "gemini-api-key",
  openai: "openai-api-key",
  huggingface: "huggingface-api-key",
};

interface CacheEntry {
  value: string;
  expiresAt: number;
}

function isVercelOrAwsLambda(): boolean {
  return Boolean(
    process.env.VERCEL ||
    process.env.NOW_REGION ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT
  );
}

class AISecretService {
  private client: any = null;
  private clientInitAttempted = false;
  private cache = new Map<AIProviderId, CacheEntry>();
  private readonly CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

  private async getClient(): Promise<any | null> {
    if (isVercelOrAwsLambda()) {
      return null;
    }
    if (this.clientInitAttempted) {
      return this.client;
    }
    this.clientInitAttempted = true;
    try {
      const smModuleName = "@google-cloud/secret-manager";
      const mod: any = await import(/* @vite-ignore */ smModuleName);
      const SecretManagerServiceClient = mod?.SecretManagerServiceClient || mod?.default?.SecretManagerServiceClient;
      if (SecretManagerServiceClient) {
        this.client = new SecretManagerServiceClient();
      }
    } catch (err: any) {
      console.warn("[AISecretService] Secret Manager client not initialized:", err?.message || err);
      this.client = null;
    }
    return this.client;
  }

  /**
   * Invalidate runtime secret cache for a specific provider
   */
  public invalidateCache(provider: AIProviderId): void {
    this.cache.delete(provider);
    console.log(`[AISecretService] Cache invalidated for provider: ${provider}`);
  }

  /**
   * Get API Key for a provider.
   * Priority: Live process.env (Immediate, never stale) -> In-Memory Secret Manager Cache -> Secret Manager (Fallback)
   */
  public async getSecret(provider: AIProviderId): Promise<string | null> {
    const now = Date.now();

    // 1. Always read live process.env first so runtime key rotations take effect immediately
    let envKey: string | undefined;
    if (provider === "gemini") {
      envKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY;
    } else if (provider === "openai") {
      envKey = process.env.OPENAI_API_KEY;
    } else if (provider === "huggingface") {
      envKey = process.env.HUGGINGFACE_API_KEY || process.env.HF_TOKEN;
    }

    if (envKey && envKey.trim() !== "" && !envKey.startsWith("MY_")) {
      return envKey.trim();
    }

    // 2. Check in-memory cache for Secret Manager lookups
    const cached = this.cache.get(provider);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }

    // 3. Fallback to Google Cloud Secret Manager if client is available (non-Vercel GCP only)
    const secretName = SECRET_NAME_MAP[provider];
    const client = await this.getClient();
    if (client && projectId) {
      try {
        const name = `projects/${projectId}/secrets/${secretName}/versions/latest`;
        const accessPromise = client.accessSecretVersion({ name });
        // Enforce a 2-second timeout to prevent hanging on unreachable metadata/gRPC servers
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("SecretManager timeout")), 2000)
        );

        const [version] = (await Promise.race([accessPromise, timeoutPromise])) as any;
        const secretPayload = version?.payload?.data?.toString();

        if (secretPayload && secretPayload.trim() !== "") {
          const trimmed = secretPayload.trim();
          this.cache.set(provider, {
            value: trimmed,
            expiresAt: now + this.CACHE_TTL_MS,
          });
          return trimmed;
        }
      } catch (smErr: any) {
        // Secret may not exist in GCP yet or running in local container without credentials
      }
    }

    return null;
  }

  /**
   * Synchronously get secret if present in live process.env or Secret Manager cache
   */
  public getSecretSync(provider: AIProviderId): string | null {
    if (provider === "gemini") {
      const live = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY)?.trim();
      if (live && !live.startsWith("MY_")) return live;
    } else if (provider === "openai") {
      const live = process.env.OPENAI_API_KEY?.trim();
      if (live && !live.startsWith("MY_")) return live;
    } else if (provider === "huggingface") {
      const live = (process.env.HUGGINGFACE_API_KEY || process.env.HF_TOKEN)?.trim();
      if (live && !live.startsWith("MY_")) return live;
    }

    const cached = this.cache.get(provider);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    return null;
  }

  /**
   * Save / Rotate Secret.
   * Updates process.env immediately for runtime, invalidates cache,
   * and persists new version to Google Cloud Secret Manager if available.
   */
  public async setSecret(
    provider: AIProviderId,
    secretValue: string
  ): Promise<{ success: boolean; persistent: boolean; message: string }> {
    const sanitized = secretValue.trim();
    if (!sanitized) {
      throw new Error("Secret value cannot be empty.");
    }

    // 1. Invalidate cache
    this.invalidateCache(provider);

    // 2. Update process.env for immediate local runtime synchronization
    if (provider === "gemini") {
      process.env.GEMINI_API_KEY = sanitized;
    } else if (provider === "openai") {
      process.env.OPENAI_API_KEY = sanitized;
    } else if (provider === "huggingface") {
      process.env.HUGGINGFACE_API_KEY = sanitized;
      process.env.HF_TOKEN = sanitized;
    }

    // Update cache with new value
    this.cache.set(provider, {
      value: sanitized,
      expiresAt: Date.now() + this.CACHE_TTL_MS,
    });

    // 3. Attempt persisting to Secret Manager (GCP only)
    const secretId = SECRET_NAME_MAP[provider];
    let persistent = false;
    const client = await this.getClient();

    if (client && projectId) {
      const parent = `projects/${projectId}`;
      const secretPath = `${parent}/secrets/${secretId}`;

      try {
        // Add new secret version to existing secret
        await client.addSecretVersion({
          parent: secretPath,
          payload: {
            data: Buffer.from(sanitized, "utf8"),
          },
        });
        persistent = true;
        console.log(`[AISecretService] Secret version added successfully to ${secretId}`);
      } catch (addErr: any) {
        // If secret does not exist (404 / NOT_FOUND), try creating it first
        if (addErr?.code === 5 || addErr?.message?.includes("NOT_FOUND")) {
          try {
            await client.createSecret({
              parent,
              secretId,
              secret: {
                replication: {
                  automatic: {},
                },
              },
            });
            await client.addSecretVersion({
              parent: secretPath,
              payload: {
                data: Buffer.from(sanitized, "utf8"),
              },
            });
            persistent = true;
            console.log(`[AISecretService] Created secret and added version for ${secretId}`);
          } catch (createErr: any) {
            console.warn(`[AISecretService] Unable to create secret in GCP:`, createErr?.message || createErr);
          }
        } else {
          console.warn(`[AISecretService] Unable to addSecretVersion in GCP:`, addErr?.message || addErr);
        }
      }
    }

    return {
      success: true,
      persistent,
      message: persistent
        ? `API Key untuk ${provider.toUpperCase()} berhasil disimpan ke Google Cloud Secret Manager (Persistent).`
        : `API Key untuk ${provider.toUpperCase()} berhasil diperbarui pada runtime backend.`,
    };
  }
}

export const aiSecretService = new AISecretService();
