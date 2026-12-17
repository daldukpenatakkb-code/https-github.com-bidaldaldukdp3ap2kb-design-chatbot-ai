import fs from "fs/promises";
import path from "path";
import type { KnowledgeIndex, ProcessingReport } from "@/types/knowledge";

const KB_INDEX_PATH = path.join(process.cwd(), "src", "generated", "kb-index.json");
const PROCESSING_REPORT_PATH = path.join(
  process.cwd(),
  "src",
  "generated",
  "processing-report.json",
);

const globalCache = globalThis as typeof globalThis & {
  __sahabatPpaKbIndex?: { mtimeMs: number; data: KnowledgeIndex };
  __sahabatPpaReport?: { mtimeMs: number; data: ProcessingReport };
};

const EMPTY_INDEX: KnowledgeIndex = {
  schemaVersion: "1.0.0",
  generatedAt: new Date(0).toISOString(),
  embeddingModel: "gemini-embedding-001",
  embeddingDimensions: 768,
  embeddingStatus: "pending_api_key",
  chunkSizeTokens: 700,
  chunkOverlapTokens: 100,
  documents: [],
  chunks: [],
};

export async function loadKnowledgeIndex(): Promise<KnowledgeIndex> {
  try {
    const stat = await fs.stat(KB_INDEX_PATH);
    if (
      globalCache.__sahabatPpaKbIndex &&
      globalCache.__sahabatPpaKbIndex.mtimeMs === stat.mtimeMs
    ) {
      return globalCache.__sahabatPpaKbIndex.data;
    }

    const raw = await fs.readFile(KB_INDEX_PATH, "utf8");
    const parsed = JSON.parse(raw) as KnowledgeIndex;
    globalCache.__sahabatPpaKbIndex = { mtimeMs: stat.mtimeMs, data: parsed };
    return parsed;
  } catch {
    return EMPTY_INDEX;
  }
}

export async function loadProcessingReport(): Promise<ProcessingReport | null> {
  try {
    const stat = await fs.stat(PROCESSING_REPORT_PATH);
    if (
      globalCache.__sahabatPpaReport &&
      globalCache.__sahabatPpaReport.mtimeMs === stat.mtimeMs
    ) {
      return globalCache.__sahabatPpaReport.data;
    }

    const raw = await fs.readFile(PROCESSING_REPORT_PATH, "utf8");
    const parsed = JSON.parse(raw) as ProcessingReport;
    globalCache.__sahabatPpaReport = { mtimeMs: stat.mtimeMs, data: parsed };
    return parsed;
  } catch {
    return null;
  }
}

export function clearKnowledgeCache(): void {
  globalCache.__sahabatPpaKbIndex = undefined;
  globalCache.__sahabatPpaReport = undefined;
}
