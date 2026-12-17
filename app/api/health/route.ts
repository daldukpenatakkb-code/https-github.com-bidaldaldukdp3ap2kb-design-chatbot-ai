import { NextResponse } from "next/server";
import { loadKnowledgeIndex } from "@/lib/knowledge/loader";

export const runtime = "nodejs";

export async function GET() {
  const index = await loadKnowledgeIndex();
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY?.trim() &&
      process.env.GEMINI_API_KEY.trim() !== "your_gemini_api_key_here",
  );

  return NextResponse.json({
    status: "ok",
    service: "Sahabat PPA",
    runtime: "nodejs",
    geminiConfigured,
    embeddingModel: index.embeddingModel,
    embeddingDimensions: index.embeddingDimensions,
    embeddingStatus: index.embeddingStatus,
    publishedDocuments: index.documents.filter((d) => d.status === "Published")
      .length,
    totalChunks: index.chunks.length,
    generatedAt: index.generatedAt,
  });
}
