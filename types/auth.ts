export type UserRole = "public" | "asn" | "admin";

export interface SessionUser {
  username: string;
  role: "asn" | "admin";
  issuedAt: number;
  expiresAt: number;
}

export interface SessionPayloadResponse {
  authenticated: boolean;
  user: {
    username: string;
    role: "asn" | "admin";
  } | null;
  internalKnowledgeEnabled: boolean;
}
