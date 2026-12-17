import { NextRequest, NextResponse } from "next/server";
import { canAccessInternal } from "@/lib/knowledge/access-control";
import { loadKnowledgeIndex } from "@/lib/knowledge/loader";
import { getServerSession } from "@/lib/security/session-request";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const session = await getServerSession();
  const allowInternal = canAccessInternal(session);
  const index = await loadKnowledgeIndex();

  const doc = index.documents.find((d) => d.documentId === id);
  if (!doc) {
    return NextResponse.json(
      { error: "Dokumen tidak ditemukan." },
      { status: 404 },
    );
  }

  // Strictly block unauthenticated access to internal or non-Published documents
  if (!allowInternal && (doc.modeAkses !== "public" || doc.status !== "Published")) {
    return NextResponse.json(
      { error: "Akses ditolak untuk dokumen internal atau non-aktif." },
      { status: 403 },
    );
  }

  const chunks = index.chunks
    .filter((c) => c.documentId === doc.documentId)
    .map((c) => ({
      chunkId: c.chunkId,
      chunkIndex: c.chunkIndex,
      halaman: c.halaman,
      bagianAtauPasal: c.bagianAtauPasal,
      tokenCount: c.tokenCount,
      hasEmbedding: c.embedding.length > 0,
      content: c.content,
    }));

  return NextResponse.json({
    document: allowInternal
      ? doc
      : { ...doc, filePath: `public/${doc.kategori}/` },
    chunks,
  });
}
