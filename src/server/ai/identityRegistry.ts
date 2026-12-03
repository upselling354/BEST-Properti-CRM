import crypto from "crypto";
import { governanceStore } from "./governanceStore";

export type AiGovernanceRole = "owner" | "admin" | "sales" | "viewer";
export type AiIdentityStatus = "active" | "suspended" | "revoked";

export interface AiIdentityRecord {
  userId: string;
  displayName: string;
  email: string;
  aiRole: AiGovernanceRole;
  status: AiIdentityStatus;
  aiPasscodeHash?: string; // scrypt$16384$saltHex$hashHex (NEVER plaintext)
  linkedFirebaseUid?: string;
  linkedFirebaseEmail?: string;
  tokenVersion: number;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export type PublicAiIdentity = Omit<AiIdentityRecord, "aiPasscodeHash"> & {
  hasPasscode: boolean;
};

const WEAK_PASSCODES = new Set([
  "1234",
  "12345",
  "123456",
  "12345678",
  "000000",
  "111111",
  "654321",
  "password",
  "password123",
  "bestpro123",
  "bestpro123!",
  "admin123",
  "qwerty",
]);

export function hashEmailLookupKey(email: string): string {
  return crypto.createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

export function validateAiPasscodeStrength(passcode: string, phoneNumber?: string): { valid: boolean; reason?: string } {
  const clean = (passcode || "").trim();
  if (clean.length < 6) {
    return { valid: false, reason: "AI Passcode wajib minimal 6 karakter/digit." };
  }
  if (clean.length > 64) {
    return { valid: false, reason: "AI Passcode maksimal 64 karakter." };
  }
  if (WEAK_PASSCODES.has(clean.toLowerCase())) {
    return { valid: false, reason: "AI Passcode terlalu lemah/umum. Gunakan kombinasi unik yang aman." };
  }
  if (/^(\d)\1+$/.test(clean)) {
    return { valid: false, reason: "AI Passcode tidak boleh berupa angka berulang yang sama." };
  }
  if (phoneNumber) {
    const digits = phoneNumber.replace(/\D/g, "");
    if (digits.length >= 4 && (clean === digits.slice(-4) || clean === digits.slice(-6))) {
      return { valid: false, reason: "AI Passcode tidak boleh menggunakan digit terakhir nomor telepon." };
    }
  }
  return { valid: true };
}

export async function hashAiPasscode(passcode: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(passcode, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$16384$${salt}$${derived.toString("hex")}`;
}

export async function verifyAiPasscode(passcode: string, storedHash?: string): Promise<boolean> {
  if (!passcode || !storedHash) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "scrypt") return false;
  const cost = Number(parts[1]) || 16384;
  const salt = parts[2];
  const expectedHex = parts[3];
  if (!salt || !expectedHex) return false;

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(passcode, salt, 64, { N: cost, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });

  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (expectedBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(expectedBuf, derived);
}

export function toPublicIdentity(record: AiIdentityRecord): PublicAiIdentity {
  const { aiPasscodeHash, ...rest } = record;
  return {
    ...rest,
    hasPasscode: Boolean(aiPasscodeHash),
  };
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export class AiIdentityRegistry {
  public async getByUserId(userId: string): Promise<AiIdentityRecord | null> {
    if (!userId) return null;
    const raw = await governanceStore.command<string | null>(["GET", `ai:identity:${userId}`]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AiIdentityRecord;
    } catch {
      return null;
    }
  }

  public async getByEmail(email: string): Promise<AiIdentityRecord | null> {
    const clean = (email || "").trim().toLowerCase();
    if (!clean) return null;
    const userId = await governanceStore.command<string | null>([
      "GET",
      `ai:identity_by_email:${hashEmailLookupKey(clean)}`,
    ]);
    if (!userId) return null;
    return this.getByUserId(userId);
  }

  public async getByFirebaseIdentity(uid: string, email?: string): Promise<AiIdentityRecord | null> {
    if (uid) {
      const mappedId = await governanceStore.command<string | null>(["GET", `ai:identity_by_fbuid:${uid}`]);
      if (mappedId) {
        const rec = await this.getByUserId(mappedId);
        if (rec) return rec;
      }
      const direct = await this.getByUserId(uid);
      if (direct) return direct;
    }
    if (email) {
      return this.getByEmail(email);
    }
    return null;
  }

  public async listAll(): Promise<AiIdentityRecord[]> {
    const ids = await governanceStore.command<string[]>(["SMEMBERS", "ai:identity_index"]);
    if (!Array.isArray(ids) || ids.length === 0) return [];
    const results = await governanceStore.pipeline(ids.map((id) => ["GET", `ai:identity:${id}`]));
    const list: AiIdentityRecord[] = [];
    for (const r of results) {
      if (typeof r?.result === "string") {
        try {
          list.push(JSON.parse(r.result) as AiIdentityRecord);
        } catch {}
      }
    }
    return list.sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  public async countActiveOwners(): Promise<number> {
    const all = await this.listAll();
    return all.filter((u) => u.aiRole === "owner" && u.status === "active").length;
  }

  public async isBootstrapClaimed(): Promise<boolean> {
    const val = await governanceStore.command<string | null>(["GET", "ai:bootstrap:claimed"]);
    return val === "1";
  }

  /**
   * Revoke all active AI sessions for a given userId immediately across all Vercel instances.
   */
  public async invalidateUserSessions(userId: string): Promise<number> {
    const sids = await governanceStore.command<string[]>(["SMEMBERS", `ai:user_sess:${userId}`]);
    if (!Array.isArray(sids) || sids.length === 0) return 0;
    const cmds: Array<Array<string | number>> = sids.map((sid) => ["DEL", `ai:sess:${sid}`]);
    cmds.push(["DEL", `ai:user_sess:${userId}`]);
    await governanceStore.pipeline(cmds);
    return sids.length;
  }

  /**
   * Save identity record & lookup indices atomically in Redis pipeline.
   */
  private async persistIdentity(record: AiIdentityRecord, previous?: AiIdentityRecord | null): Promise<void> {
    const cmds: Array<Array<string | number>> = [
      ["SET", `ai:identity:${record.userId}`, JSON.stringify(record)],
      ["SADD", "ai:identity_index", record.userId],
    ];

    if (previous?.email && previous.email.toLowerCase() !== record.email.toLowerCase()) {
      cmds.push(["DEL", `ai:identity_by_email:${hashEmailLookupKey(previous.email)}`]);
    }
    if (record.email) {
      cmds.push(["SET", `ai:identity_by_email:${hashEmailLookupKey(record.email)}`, record.userId]);
    }
    if (record.linkedFirebaseEmail && record.linkedFirebaseEmail.toLowerCase() !== record.email.toLowerCase()) {
      cmds.push(["SET", `ai:identity_by_email:${hashEmailLookupKey(record.linkedFirebaseEmail)}`, record.userId]);
    }
    if (record.linkedFirebaseUid) {
      cmds.push(["SET", `ai:identity_by_fbuid:${record.linkedFirebaseUid}`, record.userId]);
    }

    await governanceStore.pipeline(cmds);
  }

  /**
   * One-time atomic Owner Bootstrap using server env AI_BOOTSTRAP_OWNER_EMAIL + AI_BOOTSTRAP_TOKEN.
   */
  public async bootstrapFirstOwner(params: {
    bootstrapToken: string;
    userId: string;
    displayName: string;
    email: string;
    linkedFirebaseUid?: string;
    initialPasscode?: string;
  }): Promise<PublicAiIdentity> {
    const expectedEmail = (process.env.AI_BOOTSTRAP_OWNER_EMAIL || "").trim().toLowerCase();
    const expectedToken = (process.env.AI_BOOTSTRAP_TOKEN || "").trim();

    if (!expectedEmail || expectedToken.length < 32) {
      throw new Error(
        "BOOTSTRAP_NOT_CONFIGURED: AI_BOOTSTRAP_OWNER_EMAIL dan AI_BOOTSTRAP_TOKEN (>= 32 karakter) wajib diatur di environment server."
      );
    }

    if (!timingSafeStringEqual((params.bootstrapToken || "").trim(), expectedToken)) {
      throw new Error("INVALID_BOOTSTRAP_TOKEN: Token bootstrap tidak valid.");
    }

    if (params.email.trim().toLowerCase() !== expectedEmail) {
      throw new Error("BOOTSTRAP_EMAIL_MISMATCH: Email tidak cocok dengan AI_BOOTSTRAP_OWNER_EMAIL.");
    }

    let passcodeHash: string | undefined;
    if (params.initialPasscode) {
      const check = validateAiPasscodeStrength(params.initialPasscode);
      if (!check.valid) throw new Error(check.reason || "AI Passcode tidak memenuhi syarat keamanan.");
      passcodeHash = await hashAiPasscode(params.initialPasscode);
    }

    // Atomic one-time lock (SET NX) prevents race condition or second bootstrap claim
    const claimed = await governanceStore.command<string | null>(["SET", "ai:bootstrap:claimed", "1", "NX"]);
    if (claimed !== "OK") {
      throw new Error("BOOTSTRAP_ALREADY_CLAIMED: Owner pertama sudah pernah di-bootstrap.");
    }

    const nowIso = new Date().toISOString();
    const ownerRecord: AiIdentityRecord = {
      userId: params.userId.trim(),
      displayName: params.displayName.trim() || "Owner BEST CRM",
      email: expectedEmail,
      aiRole: "owner",
      status: "active",
      aiPasscodeHash: passcodeHash,
      linkedFirebaseUid: params.linkedFirebaseUid,
      linkedFirebaseEmail: expectedEmail,
      tokenVersion: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedBy: "bootstrap-owner",
    };

    try {
      await this.persistIdentity(ownerRecord, null);
      await governanceStore.appendAuditLog({
        actorUserId: ownerRecord.userId,
        actorRole: "owner",
        action: "BOOTSTRAP_OWNER",
        targetId: ownerRecord.userId,
        summary: `Bootstrap Owner AI Governance berhasil untuk ${ownerRecord.email}. Hapus AI_BOOTSTRAP_TOKEN dari environment segera.`,
        before: null,
        after: { aiRole: "owner", status: "active", email: ownerRecord.email, hasPasscode: Boolean(passcodeHash) },
      });
    } catch (err) {
      // Roll back bootstrap lock if persistence failed unexpectedly
      await governanceStore.command(["DEL", "ai:bootstrap:claimed"]).catch(() => {});
      throw err;
    }

    return toPublicIdentity(ownerRecord);
  }

  /**
   * Create or update a user identity in Upstash Redis with strict RBAC & anti-lockout checks.
   */
  public async upsertIdentity(params: {
    actorUserId: string;
    actorRole: AiGovernanceRole;
    userId: string;
    displayName: string;
    email: string;
    aiRole: AiGovernanceRole;
    status: AiIdentityStatus;
    newPasscode?: string;
    phoneForWeakCheck?: string;
    linkedFirebaseUid?: string;
  }): Promise<PublicAiIdentity> {
    const validRoles: AiGovernanceRole[] = ["owner", "admin", "sales", "viewer"];
    const validStatuses: AiIdentityStatus[] = ["active", "suspended", "revoked"];
    if (!validRoles.includes(params.aiRole)) throw new Error("Role AI tidak valid.");
    if (!validStatuses.includes(params.status)) throw new Error("Status AI tidak valid.");

    const existing = await this.getByUserId(params.userId);

    // Strict RBAC rules:
    // - Only `owner` can assign/modify `owner` or `admin` roles or touch an existing `owner`.
    if (params.actorRole !== "owner") {
      if (params.aiRole === "owner" || params.aiRole === "admin") {
        throw new Error("FORBIDDEN_ROLE_ESCALATION: Hanya Owner yang dapat menetapkan role Owner atau Admin.");
      }
      if (existing && (existing.aiRole === "owner" || existing.aiRole === "admin")) {
        throw new Error("FORBIDDEN_TARGET: Admin tidak dapat mengubah identitas milik Owner atau Admin lain.");
      }
    }

    // Anti-lockout: never allow demoting or deactivating the last active owner
    if (
      existing &&
      existing.aiRole === "owner" &&
      existing.status === "active" &&
      (params.aiRole !== "owner" || params.status !== "active")
    ) {
      const activeOwners = await this.countActiveOwners();
      if (activeOwners <= 1) {
        throw new Error("LAST_OWNER_LOCKOUT_BLOCKED: Tidak dapat menurunkan atau menonaktifkan Owner aktif terakhir.");
      }
    }

    let passcodeHash = existing?.aiPasscodeHash;
    if (params.newPasscode && params.newPasscode.trim() !== "") {
      const check = validateAiPasscodeStrength(params.newPasscode, params.phoneForWeakCheck);
      if (!check.valid) throw new Error(check.reason || "AI Passcode tidak valid.");
      passcodeHash = await hashAiPasscode(params.newPasscode.trim());
    }

    const roleOrStatusChanged =
      !existing ||
      existing.aiRole !== params.aiRole ||
      existing.status !== params.status ||
      Boolean(params.newPasscode && params.newPasscode.trim() !== "");

    const nowIso = new Date().toISOString();
    const updated: AiIdentityRecord = {
      userId: params.userId.trim(),
      displayName: params.displayName.trim(),
      email: params.email.trim().toLowerCase(),
      aiRole: params.aiRole,
      status: params.status,
      aiPasscodeHash: passcodeHash,
      linkedFirebaseUid: params.linkedFirebaseUid || existing?.linkedFirebaseUid,
      linkedFirebaseEmail: params.email.trim().toLowerCase(),
      tokenVersion: (existing?.tokenVersion || 0) + (roleOrStatusChanged ? 1 : 0),
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      updatedBy: params.actorUserId,
    };

    await this.persistIdentity(updated, existing);

    // Immediately revoke existing sessions if role changed, passcode changed, or user suspended/revoked
    if (existing && (existing.aiRole !== updated.aiRole || updated.status !== "active" || params.newPasscode)) {
      await this.invalidateUserSessions(updated.userId);
    }

    await governanceStore.appendAuditLog({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: existing ? "UPDATE_AI_IDENTITY" : "ENROLL_AI_IDENTITY",
      targetId: updated.userId,
      summary: `${existing ? "Pembaruan" : "Pendaftaran"} identitas AI '${updated.displayName}' (role=${updated.aiRole}, status=${updated.status}${params.newPasscode ? ", passcode dirotasi" : ""}).`,
      before: existing
        ? { aiRole: existing.aiRole, status: existing.status, email: existing.email, hasPasscode: Boolean(existing.aiPasscodeHash) }
        : null,
      after: { aiRole: updated.aiRole, status: updated.status, email: updated.email, hasPasscode: Boolean(updated.aiPasscodeHash) },
    });

    return toPublicIdentity(updated);
  }

  public async revokeIdentity(params: {
    actorUserId: string;
    actorRole: AiGovernanceRole;
    targetUserId: string;
  }): Promise<{ revokedSessions: number; identity: PublicAiIdentity }> {
    const existing = await this.getByUserId(params.targetUserId);
    if (!existing) throw new Error("Identitas AI tidak ditemukan.");

    const updated = await this.upsertIdentity({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      userId: existing.userId,
      displayName: existing.displayName,
      email: existing.email,
      aiRole: existing.aiRole,
      status: "revoked",
      linkedFirebaseUid: existing.linkedFirebaseUid,
    });
    const revokedSessions = await this.invalidateUserSessions(existing.userId);
    return { revokedSessions, identity: updated };
  }
}

export const aiIdentityRegistry = new AiIdentityRegistry();
