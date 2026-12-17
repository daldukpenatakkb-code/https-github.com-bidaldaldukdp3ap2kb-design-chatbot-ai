import { NextRequest, NextResponse } from "next/server";
import {
  canAccessInternal,
  filterDocumentsForInventory,
} from "@/lib/knowledge/access-control";
import { loadKnowledgeIndex } from "@/lib/knowledge/loader";
import { getServerSession } from "@/lib/security/session-request";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = await getServerSession();
  const index = await loadKnowledgeIndex();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
  const kategori = searchParams.get("kategori")?.trim() ?? "";
  const modeAkses = searchParams.get("modeAkses")?.trim() ?? "";
  const status = searchParams.get("status")?.trim() ?? "";

  const visibleDocs = filterDocumentsForInventory(index.documents, session);

  const filtered = visibleDocs.filter((doc) => {
    if (kategori && doc.kategori !== kategori) return false;
    if (modeAkses && doc.modeAkses !== modeAkses) return false;
    if (status && doc.status !== status) return false;
    if (q) {
      const hay = `${doc.documentId} ${doc.namaDokumen} ${doc.nomorDokumen} ${doc.unitKerja}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return NextResponse.json({
    canViewInternal: canAccessInternal(session),
    metadata: {
      schemaVersion: index.schemaVersion,
      generatedAt: index.generatedAt,
      embeddingModel: index.embeddingModel,
      embeddingDimensions: index.embeddingDimensions,
      embeddingStatus: index.embeddingStatus,
      chunkSizeTokens: index.chunkSizeTokens,
      chunkOverlapTokens: index.chunkOverlapTokens,
    },
    totalVisibleDocuments: visibleDocs.length,
    documents: filtered,
  });
}
