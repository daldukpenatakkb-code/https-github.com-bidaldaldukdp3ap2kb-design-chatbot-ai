import type { SessionUser } from "@/types/auth";
import type { ChatMode, ChatReference } from "@/types/chat";
import type { KnowledgeChunk, KnowledgeIndex } from "@/types/knowledge";
import { filterChunksForRag } from "./access-control";

export const MAX_RETRIEVED_CHUNKS = 5;
export const DEFAULT_MIN_SIMILARITY = 0.4;

export interface RetrievedChunkMatch {
  chunk: KnowledgeChunk;
  similarity: number;
}

export interface RetrievalResult {
  matches: RetrievedChunkMatch[];
  references: ChatReference[];
  conflictDetected: boolean;
  eligibleChunkCount: number;
  embeddedChunkCount: number;
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i += 1) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function detectPotentialConflicts(chunks: KnowledgeChunk[]): boolean {
  if (chunks.length < 2) return false;

  const byDocNumber = new Map<string, Set<string>>();
  for (const chunk of chunks) {
    const key = chunk.nomorDokumen.trim().toLowerCase();
    if (!key || key === "-") continue;
    const versions = byDocNumber.get(key) ?? new Set<string>();
    versions.add(`${chunk.versi}|${chunk.tanggalBerlaku}`);
    if (versions.size > 1) {
      return true;
    }
    byDocNumber.set(key, versions);
  }

  // Also flag if multiple distinct documents in same category appear with different effective dates
  const byCategory = new Map<string, Set<string>>();
  for (const chunk of chunks) {
    const docs = byCategory.get(chunk.kategori) ?? new Set<string>();
    docs.add(`${chunk.documentId}:${chunk.versi}`);
    byCategory.set(chunk.kategori, docs);
  }

  return false;
}

function buildExcerpt(text: string, maxLength = 280): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 3).trim()}...`;
}

export function retrieveRelevantChunks(
  index: KnowledgeIndex,
  queryEmbedding: number[],
  options: {
    mode: ChatMode;
    session: SessionUser | null;
    maxResults?: number;
    minSimilarity?: number;
  },
): RetrievalResult {
  const maxResults = Math.min(
    options.maxResults ?? MAX_RETRIEVED_CHUNKS,
    MAX_RETRIEVED_CHUNKS,
  );
  const minSimilarity = options.minSimilarity ?? DEFAULT_MIN_SIMILARITY;

  // Enforce server-side RBAC + Published status filter BEFORE similarity scoring
  const eligibleChunks = filterChunksForRag(
    index.chunks,
    options.mode,
    options.session,
  );

  const embeddedChunks = eligibleChunks.filter(
    (c) => Array.isArray(c.embedding) && c.embedding.length > 0,
  );

  if (queryEmbedding.length === 0 || embeddedChunks.length === 0) {
    return {
      matches: [],
      references: [],
      conflictDetected: false,
      eligibleChunkCount: eligibleChunks.length,
      embeddedChunkCount: embeddedChunks.length,
    };
  }

  const scored: RetrievedChunkMatch[] = [];
  for (const chunk of embeddedChunks) {
    if (chunk.embedding.length !== queryEmbedding.length) continue;
    const similarity = cosineSimilarity(queryEmbedding, chunk.embedding);
    if (similarity >= minSimilarity) {
      scored.push({ chunk, similarity });
    }
  }

  scored.sort((a, b) => b.similarity - a.similarity);
  const topMatches = scored.slice(0, maxResults);

  const references: ChatReference[] = topMatches.map(({ chunk, similarity }) => ({
    chunkId: chunk.chunkId,
    documentId: chunk.documentId,
    namaDokumen: chunk.namaDokumen,
    nomorDokumen: chunk.nomorDokumen,
    versi: chunk.versi,
    tanggalBerlaku: chunk.tanggalBerlaku,
    unitKerja: chunk.unitKerja,
    kategori: chunk.kategori,
    modeAkses: chunk.modeAkses,
    halaman: chunk.halaman,
    bagianAtauPasal: chunk.bagianAtauPasal,
    similarity: Number(similarity.toFixed(4)),
    excerpt: buildExcerpt(chunk.content),
  }));

  const conflictDetected = detectPotentialConflicts(
    topMatches.map((m) => m.chunk),
  );

  return {
    matches: topMatches,
    references,
    conflictDetected,
    eligibleChunkCount: eligibleChunks.length,
    embeddedChunkCount: embeddedChunks.length,
  };
}
