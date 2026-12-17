import { NextResponse } from "next/server";
import { isInternalKnowledgeEnabled } from "@/lib/knowledge/access-control";
import { getServerSession } from "@/lib/security/session-request";
import type { SessionPayloadResponse } from "@/types/auth";

export const runtime = "nodejs";

export async function GET() {
  const session = await getServerSession();
  const payload: SessionPayloadResponse = {
    authenticated: Boolean(session),
    user: session
      ? { username: session.username, role: session.role }
      : null,
    internalKnowledgeEnabled: isInternalKnowledgeEnabled(),
  };
  return NextResponse.json(payload);
}
