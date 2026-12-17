import type {
  DocumentMetadata,
  KnowledgeChunk,
  ParsedSection,
} from "@/types/knowledge";

export const DEFAULT_CHUNK_SIZE_TOKENS = 700;
export const DEFAULT_CHUNK_OVERLAP_TOKENS = 100;

/**
 * Estimates token count deterministically for Indonesian & English text.
 * Uses max(chars / 4, words * 1.33) as a conservative BPE approximation.
 */
export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const words = trimmed.split(/\s+/).length;
  return Math.max(Math.ceil(trimmed.length / 4), Math.ceil(words * 1.33));
}

function splitParagraphsWithLimit(text: string, maxChars: number): string[] {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const pieces: string[] = [];
  for (const block of blocks) {
    if (block.length <= maxChars) {
      pieces.push(block);
      continue;
    }
    // Split long block by sentences, falling back to word boundary
    const sentences = block.split(/(?<=[.!?])\s+/);
    let current = "";
    for (const sentence of sentences) {
      if (sentence.length > maxChars) {
        if (current) {
          pieces.push(current.trim());
          current = "";
        }
        const words = sentence.split(/\s+/);
        let wordBuf = "";
        for (const word of words) {
          if ((wordBuf + " " + word).trim().length > maxChars) {
            if (wordBuf) pieces.push(wordBuf.trim());
            wordBuf = word;
          } else {
            wordBuf = (wordBuf + " " + word).trim();
          }
        }
        if (wordBuf) pieces.push(wordBuf.trim());
        continue;
      }

      if ((current + " " + sentence).trim().length > maxChars) {
        if (current) pieces.push(current.trim());
        current = sentence;
      } else {
        current = (current + " " + sentence).trim();
      }
    }
    if (current) {
      pieces.push(current.trim());
    }
  }
  return pieces;
}

function buildOverlapTail(text: string, overlapTokens: number): string {
  if (overlapTokens <= 0) return "";
  const targetChars = overlapTokens * 4;
  if (text.length <= targetChars) return text;
  const tail = text.slice(-targetChars);
  // Snap forward to the first whitespace so we don't cut mid-word
  const firstSpace = tail.indexOf(" ");
  if (firstSpace > 0 && firstSpace < tail.length - 10) {
    return tail.slice(firstSpace + 1).trim();
  }
  return tail.trim();
}

export function chunkDocumentSections(
  doc: DocumentMetadata,
  sections: ParsedSection[],
  options?: { chunkSizeTokens?: number; chunkOverlapTokens?: number },
): KnowledgeChunk[] {
  const chunkSizeTokens = options?.chunkSizeTokens ?? DEFAULT_CHUNK_SIZE_TOKENS;
  const chunkOverlapTokens = Math.min(
    options?.chunkOverlapTokens ?? DEFAULT_CHUNK_OVERLAP_TOKENS,
    Math.floor(chunkSizeTokens / 2),
  );
  const maxCharsPerUnit = chunkSizeTokens * 4;

  const chunks: KnowledgeChunk[] = [];
  let chunkIndex = 0;

  for (const section of sections) {
    const cleanText = section.text.trim();
    if (!cleanText) continue;

    const units = splitParagraphsWithLimit(cleanText, maxCharsPerUnit);
    let buffer = "";

    const flushBuffer = (contentToFlush: string) => {
      const normalized = contentToFlush.trim();
      if (!normalized) return;
      chunks.push({
        chunkId: `${doc.documentId}#c${String(chunkIndex).padStart(4, "0")}`,
        documentId: doc.documentId,
        namaDokumen: doc.namaDokumen,
        kategori: doc.kategori,
        modeAkses: doc.modeAkses,
        nomorDokumen: doc.nomorDokumen,
        versi: doc.versi,
        tanggalBerlaku: doc.tanggalBerlaku,
        status: doc.status,
        unitKerja: doc.unitKerja,
        halaman: section.halaman,
        bagianAtauPasal: section.bagianAtauPasal,
        chunkIndex,
        tokenCount: estimateTokens(normalized),
        content: normalized,
        embedding: [],
      });
      chunkIndex += 1;
    };

    for (const unit of units) {
      const candidate = buffer ? `${buffer}\n\n${unit}` : unit;
      if (estimateTokens(candidate) <= chunkSizeTokens) {
        buffer = candidate;
      } else {
        if (buffer) {
          flushBuffer(buffer);
          const overlap = buildOverlapTail(buffer, chunkOverlapTokens);
          const withOverlap = overlap ? `${overlap}\n\n${unit}` : unit;
          buffer =
            estimateTokens(withOverlap) <= chunkSizeTokens ? withOverlap : unit;
        } else {
          flushBuffer(unit);
          buffer = "";
        }
      }
    }

    if (buffer) {
      flushBuffer(buffer);
    }
  }

  return chunks;
}
