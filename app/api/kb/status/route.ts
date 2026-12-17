import { NextResponse } from "next/server";
import { canAccessInternal } from "@/lib/knowledge/access-control";
import { loadKnowledgeIndex, loadProcessingReport } from "@/lib/knowledge/loader";
import { getServerSession } from "@/lib/security/session-request";

export const runtime = "nodejs";

export async function GET() {
  const session = await getServerSession();
  const allowInternal = canAccessInternal(session);
  const report = await loadProcessingReport();
  const index = await loadKnowledgeIndex();

  if (!report) {
    return NextResponse.json({
      available: false,
      canViewInternal: allowInternal,
      indexSummary: {
        generatedAt: index.generatedAt,
        embeddingModel: index.embeddingModel,
        embeddingDimensions: index.embeddingDimensions,
        embeddingStatus: index.embeddingStatus,
        chunkSizeTokens: index.chunkSizeTokens,
        chunkOverlapTokens: index.chunkOverlapTokens,
      },
      report: null,
    });
  }

  // Filter out internal document details when unauthenticated
  const visibleDocuments = allowInternal
    ? report.documents
    : report.documents
        .filter((d) => d.modeAkses === "public" && d.statusDokumen === "Published")
        .map((d) => ({
          ...d,
          filePath: "public/",
        }));

  return NextResponse.json({
    available: true,
    canViewInternal: allowInternal,
    indexSummary: {
      generatedAt: index.generatedAt,
      embeddingModel: index.embeddingModel,
      embeddingDimensions: index.embeddingDimensions,
      embeddingStatus: index.embeddingStatus,
      chunkSizeTokens: index.chunkSizeTokens,
      chunkOverlapTokens: index.chunkOverlapTokens,
    },
    report: allowInternal
      ? report
      : {
          ...report,
          totalManifestDocuments: visibleDocuments.length,
          processedCount: visibleDocuments.filter((d) => d.result === "processed").length,
          skippedCount: 0,
          failedCount: 0,
          needsOcrCount: 0,
          totalChunks: visibleDocuments.reduce((sum, d) => sum + d.chunkCount, 0),
          documents: visibleDocuments,
        },
  });
}
