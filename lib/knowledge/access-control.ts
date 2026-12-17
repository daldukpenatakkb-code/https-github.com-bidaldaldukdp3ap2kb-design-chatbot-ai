import crypto from "crypto";
import type { SessionUser, UserRole } from "@/types/auth";
import type { ChatMode } from "@/types/chat";
import type { IndexedDocumentSummary, KnowledgeChunk } from "@/types/knowledge";

export const SESSION_COOKIE_NAME = "sahabat_ppa_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 jam kerja

export class AccessControlError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: 401 | 403 | 503 = 403) {
    super(message);
    this.name = "AccessControlError";
    this.statusCode = statusCode;
  }
}

const globalAuth = globalThis as typeof globalThis & {
  __sahabatPpaEphemeralSecret?: string;
};

function getAuthSecret(): string | null {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }

  // Fail closed in production when AUTH_SECRET is missing or too short
  if (process.env.NODE_ENV === "production") {
    return null;
  }

  if (!globalAuth.__sahabatPpaEphemeralSecret) {
    globalAuth.__sahabatPpaEphemeralSecret = crypto.randomBytes(32).toString("hex");
  }
  return globalAuth.__sahabatPpaEphemeralSecret;
}

export function isInternalKnowledgeEnabled(): boolean {
  return process.env.ENABLE_INTERNAL_KNOWLEDGE !== "false";
}

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function authenticateCredentials(
  username: string,
  password: string,
): { ok: true; user: { username: string; role: "asn" | "admin" } } | { ok: false; reason: string; statusCode: 401 | 503 } {
  const adminUser = process.env.ADMIN_USERNAME?.trim();
  const adminPass = process.env.ADMIN_PASSWORD;
  const asnUser = process.env.ASN_USERNAME?.trim();
  const asnPass = process.env.ASN_PASSWORD;

  const hasAdminConfig = Boolean(adminUser && adminPass);
  const hasAsnConfig = Boolean(asnUser && asnPass);

  if (!hasAdminConfig && !hasAsnConfig) {
    return {
      ok: false,
      reason:
        "Autentikasi belum dikonfigurasi pada server (ADMIN_USERNAME/ADMIN_PASSWORD atau ASN_USERNAME/ASN_PASSWORD belum disetel).",
      statusCode: 503,
    };
  }

  if (
    hasAdminConfig &&
    adminUser &&
    adminPass &&
    constantTimeEquals(username, adminUser) &&
    constantTimeEquals(password, adminPass)
  ) {
    return { ok: true, user: { username: adminUser, role: "admin" } };
  }

  if (
    hasAsnConfig &&
    asnUser &&
    asnPass &&
    constantTimeEquals(username, asnUser) &&
    constantTimeEquals(password, asnPass)
  ) {
    return { ok: true, user: { username: asnUser, role: "asn" } };
  }

  return {
    ok: false,
    reason: "Username atau password tidak valid.",
    statusCode: 401,
  };
}

export function createSessionToken(user: {
  username: string;
  role: "asn" | "admin";
}): string {
  const secret = getAuthSecret();
  if (!secret) {
    throw new AccessControlError(
      "AUTH_SECRET belum dikonfigurasi minimal 32 karakter pada lingkungan produksi.",
      503,
    );
  }

  const now = Math.floor(Date.now() / 1000);
  const payload: SessionUser = {
    username: user.username,
    role: user.role,
    issuedAt: now,
    expiresAt: now + SESSION_TTL_SECONDS,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");

  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const secret = getAuthSecret();
  if (!secret) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");

  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as SessionUser;

    if (
      !parsed ||
      typeof parsed.username !== "string" ||
      (parsed.role !== "asn" && parsed.role !== "admin") ||
      typeof parsed.expiresAt !== "number"
    ) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);
    if (parsed.expiresAt <= now) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function getUserRole(session: SessionUser | null): UserRole {
  return session ? session.role : "public";
}

export function canAccessInternal(session: SessionUser | null): boolean {
  if (!isInternalKnowledgeEnabled()) {
    return false;
  }
  return session?.role === "asn" || session?.role === "admin";
}

export function assertCanUseChatMode(
  mode: ChatMode,
  session: SessionUser | null,
): void {
  if (mode === "public") return;

  if (!isInternalKnowledgeEnabled()) {
    throw new AccessControlError(
      "Mode internal dinonaktifkan pada deployment ini.",
      403,
    );
  }

  if (!session) {
    throw new AccessControlError(
      "Akses ditolak. Silakan masuk sebagai ASN atau Admin untuk menggunakan Mode Internal.",
      401,
    );
  }

  if (session.role !== "asn" && session.role !== "admin") {
    throw new AccessControlError(
      "Peran Anda tidak memiliki izin mengakses Mode Internal.",
      403,
    );
  }
}

export function filterChunksForRag(
  chunks: KnowledgeChunk[],
  mode: ChatMode,
  session: SessionUser | null,
): KnowledgeChunk[] {
  assertCanUseChatMode(mode, session);

  return chunks.filter((chunk) => {
    // Only Published documents may ever participate in RAG answers
    if (chunk.status !== "Published") {
      return false;
    }

    if (mode === "public") {
      // Strictly never expose internal chunks in public mode
      return chunk.modeAkses === "public";
    }

    // Internal authenticated mode can consult internal and public Published documents
    return chunk.modeAkses === "internal" || chunk.modeAkses === "public";
  });
}

export function filterDocumentsForInventory(
  documents: IndexedDocumentSummary[],
  session: SessionUser | null,
): IndexedDocumentSummary[] {
  const allowInternal = canAccessInternal(session);

  return documents
    .filter((doc) => {
      if (!allowInternal) {
        return doc.modeAkses === "public" && doc.status === "Published";
      }
      return true;
    })
    .map((doc) => {
      if (!allowInternal) {
        // Do not leak internal/filesystem details to unauthenticated viewers
        return {
          ...doc,
          filePath: `public/${doc.kategori}/`,
        };
      }
      return doc;
    });
}
