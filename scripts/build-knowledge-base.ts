import fs from "fs/promises";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import {
  DEFAULT_CHUNK_OVERLAP_TOKENS,
  DEFAULT_CHUNK_SIZE_TOKENS,
  chunkDocumentSections,
} from "../lib/knowledge/chunking";
import { validateManifestObject } from "../lib/knowledge/manifest";
import { parseDocumentFile } from "../lib/knowledge/parsers";
import type {
  IndexedDocumentSummary,
  KnowledgeChunk,
  KnowledgeIndex,
  ProcessingDocumentReport,
  ProcessingReport,
} from "../types/knowledge";

const ROOT = process.cwd();
const KB_DIR = path.join(ROOT, "knowledge-base");
const MANIFEST_PATH = path.join(KB_DIR, "manifest.json");
const INDEX_OUTPUT_PATH = path.join(ROOT, "src", "generated", "kb-index.json");
const REPORT_OUTPUT_PATH = path.join(
  ROOT,
  "src",
  "generated",
  "processing-report.json",
);

async function loadLocalEnvFiles(): Promise<void> {
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.join(ROOT, filename);
    try {
      const content = await fs.readFile(filePath, "utf8");
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let value = trimmed.slice(eqIdx + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = value;
        }
      }
    } catch {
      // File optional
    }
  }
}

async function generateChunkEmbeddings(
  ai: GoogleGenAI,
  chunks: KnowledgeChunk[],
  model: string,
  dimensions: number,
): Promise<void> {
  const BATCH_SIZE = 20;

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const response = await ai.models.embedContent({
      model,
      contents: batch.map((c) => c.content),
      config: {
        outputDimensionality: dimensions,
      },
    });

    const embeddings = response.embeddings ?? [];
    if (embeddings.length !== batch.length) {
      throw new Error(
        `Jumlah embedding tidak sesuai batch (${embeddings.length} vs ${batch.length}).`,
      );
    }

    for (let j = 0; j < batch.length; j += 1) {
      const values = embeddings[j]?.values;
      if (!values || values.length !== dimensions) {
        throw new Error(
          `Dimensi embedding chunk ${batch[j].chunkId} tidak sesuai (${values?.length ?? 0} vs ${dimensions}).`,
        );
      }
      batch[j].embedding = values;
    }

    console.log(
      `  [EMBED] Batch ${Math.floor(i / BATCH_SIZE) + 1}: ${Math.min(i + BATCH_SIZE, chunks.length)}/${chunks.length} chunks`,
    );
  }
}

async function main(): Promise<void> {
  await loadLocalEnvFiles();

  const requireApiKey = process.argv.includes("--require-api-key");
  const embeddingModel =
    process.env.GEMINI_EMBEDDING_MODEL?.trim() || "gemini-embedding-001";
  const embeddingDimensions =
    Number(process.env.GEMINI_EMBEDDING_DIMENSIONS) || 768;

  const manifestRaw = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf8"));
  const validation = validateManifestObject(manifestRaw);

  if (!validation.valid || !validation.manifest) {
    console.error("Validasi manifest.json gagal:");
    for (const err of validation.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const allDocumentsSummary: IndexedDocumentSummary[] = [];
  const allPublishedChunks: KnowledgeChunk[] = [];
  const reportDocs: ProcessingDocumentReport[] = [];

  for (const doc of validation.manifest.documents) {
    const startMs = Date.now();
    const absPath = path.join(KB_DIR, doc.filePath);

    if (doc.status !== "Published") {
      allDocumentsSummary.push({
        ...doc,
        chunkCount: 0,
        totalTokens: 0,
        hasEmbeddings: false,
        ocrApplied: false,
        processingStatus: "skipped_status",
        processingNotes: `Status '${doc.status}' dilewati dari indeks RAG aktif.`,
      });
      reportDocs.push({
        documentId: doc.documentId,
        namaDokumen: doc.namaDokumen,
        filePath: doc.filePath,
        modeAkses: doc.modeAkses,
        statusDokumen: doc.status,
        versi: doc.versi,
        result: "skipped_non_published",
        chunkCount: 0,
        totalTokens: 0,
        extractedCharacters: 0,
        ocrApplied: false,
        warnings: [`Status dokumen '${doc.status}' tidak aktif untuk RAG.`],
        durationMs: Date.now() - startMs,
      });
      console.log(`[SKIP] ${doc.documentId} (${doc.status})`);
      continue;
    }

    try {
      const parsed = await parseDocumentFile(absPath, doc.format);

      if (parsed.needsOcr) {
        allDocumentsSummary.push({
          ...doc,
          chunkCount: 0,
          totalTokens: 0,
          hasEmbeddings: false,
          ocrApplied: false,
          processingStatus: "failed",
          processingNotes: "PDF hasil scan memerlukan OCR offline (npm run kb:ocr).",
        });
        reportDocs.push({
          documentId: doc.documentId,
          namaDokumen: doc.namaDokumen,
          filePath: doc.filePath,
          modeAkses: doc.modeAkses,
          statusDokumen: doc.status,
          versi: doc.versi,
          result: "needs_ocr",
          chunkCount: 0,
          totalTokens: 0,
          extractedCharacters: parsed.rawText.length,
          ocrApplied: false,
          warnings: parsed.warnings,
          error: "Teks PDF terlalu sedikit; jalankan OCR offline terlebih dahulu.",
          durationMs: Date.now() - startMs,
        });
        console.warn(`[OCR-NEEDED] ${doc.documentId} -> perlu OCR offline`);
        continue;
      }

      const chunks = chunkDocumentSections(doc, parsed.sections, {
        chunkSizeTokens: DEFAULT_CHUNK_SIZE_TOKENS,
        chunkOverlapTokens: DEFAULT_CHUNK_OVERLAP_TOKENS,
      });

      if (chunks.length === 0) {
        throw new Error("Dokumen tidak menghasilkan chunk teks setelah pembersihan.");
      }

      const totalTokens = chunks.reduce((sum, c) => sum + c.tokenCount, 0);
      allPublishedChunks.push(...chunks);

      allDocumentsSummary.push({
        ...doc,
        chunkCount: chunks.length,
        totalTokens,
        hasEmbeddings: false,
        ocrApplied: parsed.ocrApplied,
        processingStatus: "indexed",
        processingNotes: parsed.warnings.join(" ") || undefined,
      });

      reportDocs.push({
        documentId: doc.documentId,
        namaDokumen: doc.namaDokumen,
        filePath: doc.filePath,
        modeAkses: doc.modeAkses,
        statusDokumen: doc.status,
        versi: doc.versi,
        result: "processed",
        chunkCount: chunks.length,
        totalTokens,
        extractedCharacters: parsed.rawText.length,
        ocrApplied: parsed.ocrApplied,
        warnings: parsed.warnings,
        durationMs: Date.now() - startMs,
      });

      console.log(
        `[CHUNK] ${doc.documentId} -> ${chunks.length} chunks (~${totalTokens} tokens)`,
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      allDocumentsSummary.push({
        ...doc,
        chunkCount: 0,
        totalTokens: 0,
        hasEmbeddings: false,
        ocrApplied: false,
        processingStatus: "failed",
        processingNotes: msg,
      });
      reportDocs.push({
        documentId: doc.documentId,
        namaDokumen: doc.namaDokumen,
        filePath: doc.filePath,
        modeAkses: doc.modeAkses,
        statusDokumen: doc.status,
        versi: doc.versi,
        result: "failed",
        chunkCount: 0,
        totalTokens: 0,
        extractedCharacters: 0,
        ocrApplied: false,
        warnings: [],
        error: msg,
        durationMs: Date.now() - startMs,
      });
      console.error(`[FAIL] ${doc.documentId}: ${msg}`);
    }
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  let embeddingStatus: KnowledgeIndex["embeddingStatus"] = "pending_api_key";

  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    if (requireApiKey) {
      console.error(
        "ERROR: GEMINI_API_KEY wajib dikonfigurasi untuk menghasilkan embedding Gemini.",
      );
      process.exit(1);
    }
    console.warn(
      "\n[WARN] GEMINI_API_KEY belum disetel. Indeks tetap dibangun tanpa vektor embedding (embeddingStatus = 'pending_api_key').",
    );
    console.warn(
      "       Isi GEMINI_API_KEY di .env.local lalu jalankan ulang 'npm run kb:build' untuk menghasilkan vektor gemini-embedding-001 (768 dimensi).\n",
    );
  } else if (allPublishedChunks.length > 0) {
    console.log(
      `\nMembuat embedding dengan model ${embeddingModel} (${embeddingDimensions} dimensi) untuk ${allPublishedChunks.length} chunks...`,
    );
    const ai = new GoogleGenAI({ apiKey });
    await generateChunkEmbeddings(
      ai,
      allPublishedChunks,
      embeddingModel,
      embeddingDimensions,
    );
    embeddingStatus = "ready";

    for (const summary of allDocumentsSummary) {
      if (summary.processingStatus === "indexed") {
        summary.hasEmbeddings = true;
      }
    }
  }

  const generatedAt = new Date().toISOString();
  const indexPayload: KnowledgeIndex = {
    schemaVersion: "1.0.0",
    generatedAt,
    embeddingModel,
    embeddingDimensions,
    embeddingStatus,
    chunkSizeTokens: DEFAULT_CHUNK_SIZE_TOKENS,
    chunkOverlapTokens: DEFAULT_CHUNK_OVERLAP_TOKENS,
    documents: allDocumentsSummary,
    chunks: allPublishedChunks,
  };

  const reportPayload: ProcessingReport = {
    generatedAt,
    embeddingModel,
    embeddingDimensions,
    embeddingStatus,
    totalManifestDocuments: validation.manifest.documents.length,
    processedCount: reportDocs.filter((d) => d.result === "processed").length,
    skippedCount: reportDocs.filter((d) => d.result === "skipped_non_published")
      .length,
    failedCount: reportDocs.filter((d) => d.result === "failed").length,
    needsOcrCount: reportDocs.filter((d) => d.result === "needs_ocr").length,
    totalChunks: allPublishedChunks.length,
    documents: reportDocs,
  };

  await fs.mkdir(path.dirname(INDEX_OUTPUT_PATH), { recursive: true });
  await fs.writeFile(
    INDEX_OUTPUT_PATH,
    JSON.stringify(indexPayload, null, 2),
    "utf8",
  );
  await fs.writeFile(
    REPORT_OUTPUT_PATH,
    JSON.stringify(reportPayload, null, 2),
    "utf8",
  );

  console.log(`\nBuild Knowledge Base selesai:`);
  console.log(`  - Diproses (Published): ${reportPayload.processedCount}`);
  console.log(`  - Dilewati (Non-Published): ${reportPayload.skippedCount}`);
  console.log(`  - Perlu OCR: ${reportPayload.needsOcrCount}`);
  console.log(`  - Gagal: ${reportPayload.failedCount}`);
  console.log(`  - Total Chunks: ${reportPayload.totalChunks}`);
  console.log(`  - Status Embedding: ${embeddingStatus}`);
  console.log(`  - Output Index: ${path.relative(ROOT, INDEX_OUTPUT_PATH)}`);
}

main().catch((err) => {
  console.error("Build Knowledge Base gagal:", err);
  process.exit(1);
});
