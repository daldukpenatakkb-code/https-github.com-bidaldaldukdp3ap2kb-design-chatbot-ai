import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import ExcelJS from "exceljs";
import { mapGeminiError, GeminiConfigError } from "../lib/gemini/client";
import {
  AccessControlError,
  assertCanUseChatMode,
  createSessionToken,
  filterChunksForRag,
  filterDocumentsForInventory,
  verifySessionToken,
} from "../lib/knowledge/access-control";
import { chunkDocumentSections, estimateTokens } from "../lib/knowledge/chunking";
import { validateManifestObject } from "../lib/knowledge/manifest";
import { parseDocumentFile } from "../lib/knowledge/parsers";
import { buildGroundedUserPrompt, buildSystemPrompt } from "../lib/knowledge/prompts";
import {
  cosineSimilarity,
  retrieveRelevantChunks,
} from "../lib/knowledge/retrieval";
import { checkRateLimit } from "../lib/security/rate-limit";
import { validateChatRequest } from "../lib/security/validation";
import type { SessionUser } from "../types/auth";
import type { DocumentMetadata, KnowledgeChunk, KnowledgeIndex } from "../types/knowledge";

function makeChunk(overrides: Partial<KnowledgeChunk>): KnowledgeChunk {
  return {
    chunkId: "DOC-1#c0000",
    documentId: "DOC-1",
    namaDokumen: "Dokumen Uji",
    kategori: "pelayanan",
    modeAkses: "public",
    nomorDokumen: "400/TEST/01/2026",
    versi: "1.0",
    tanggalBerlaku: "2026-01-01",
    status: "Published",
    unitKerja: "UPTD PPA",
    chunkIndex: 0,
    tokenCount: 50,
    content: "Konten uji layanan Sahabat PPA gratis.",
    embedding: [1, 0, 0],
    ...overrides,
  };
}

function makeIndex(chunks: KnowledgeChunk[]): KnowledgeIndex {
  return {
    schemaVersion: "1.0.0",
    generatedAt: "2026-12-16T00:00:00.000Z",
    embeddingModel: "gemini-embedding-001",
    embeddingDimensions: 3,
    embeddingStatus: "ready",
    chunkSizeTokens: 700,
    chunkOverlapTokens: 100,
    documents: [],
    chunks,
  };
}

test("Cosine similarity calculates exact and orthogonal vectors", () => {
  assert.equal(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1);
  assert.equal(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0);
  assert.equal(cosineSimilarity([], [1, 0]), 0);
});

test("Access control blocks internal mode for unauthenticated users", () => {
  assert.throws(
    () => assertCanUseChatMode("internal", null),
    (err: unknown) =>
      err instanceof AccessControlError && err.statusCode === 401,
  );
});

test("RAG retrieval never leaks internal or non-Published chunks to public mode", () => {
  const index = makeIndex([
    makeChunk({
      chunkId: "PUB-1#c0",
      documentId: "PUB-1",
      modeAkses: "public",
      status: "Published",
      embedding: [0.9, 0.1, 0],
    }),
    makeChunk({
      chunkId: "INT-1#c0",
      documentId: "INT-1",
      modeAkses: "internal",
      status: "Published",
      embedding: [1, 0, 0],
    }),
    makeChunk({
      chunkId: "PUB-DRAFT#c0",
      documentId: "PUB-DRAFT",
      modeAkses: "public",
      status: "Draft",
      embedding: [1, 0, 0],
    }),
    makeChunk({
      chunkId: "PUB-ARCH#c0",
      documentId: "PUB-ARCH",
      modeAkses: "public",
      status: "Archived",
      embedding: [1, 0, 0],
    }),
  ]);

  const publicResult = retrieveRelevantChunks(index, [1, 0, 0], {
    mode: "public",
    session: null,
  });

  assert.equal(publicResult.references.length, 1);
  assert.equal(publicResult.references[0]?.documentId, "PUB-1");
});

test("RAG retrieval limits results to max 5 chunks and handles not-found threshold", () => {
  const manyChunks = Array.from({ length: 8 }, (_, idx) =>
    makeChunk({
      chunkId: `PUB-${idx}#c0`,
      documentId: `PUB-${idx}`,
      embedding: [0.9 - idx * 0.05, 0.1, 0],
    }),
  );

  const index = makeIndex(manyChunks);
  const top5 = retrieveRelevantChunks(index, [1, 0, 0], {
    mode: "public",
    session: null,
  });
  assert.equal(top5.references.length, 5);

  const notFound = retrieveRelevantChunks(index, [0, 0, 1], {
    mode: "public",
    session: null,
    minSimilarity: 0.4,
  });
  assert.equal(notFound.references.length, 0);
});

test("Conflict detection flags differing document versions for same nomorDokumen", () => {
  const asnSession: SessionUser = {
    username: "asn.ppa",
    role: "asn",
    issuedAt: Math.floor(Date.now() / 1000),
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
  };

  const index = makeIndex([
    makeChunk({
      chunkId: "DOC-V1#c0",
      documentId: "DOC-V1",
      nomorDokumen: "800/SOP/01/2026",
      versi: "1.0",
      tanggalBerlaku: "2026-01-01",
      modeAkses: "internal",
      embedding: [0.95, 0.05, 0],
    }),
    makeChunk({
      chunkId: "DOC-V2#c0",
      documentId: "DOC-V2",
      nomorDokumen: "800/SOP/01/2026",
      versi: "2.0",
      tanggalBerlaku: "2026-06-01",
      modeAkses: "internal",
      embedding: [0.98, 0.02, 0],
    }),
  ]);

  const res = retrieveRelevantChunks(index, [1, 0, 0], {
    mode: "internal",
    session: asnSession,
  });
  assert.equal(res.conflictDetected, true);
  assert.equal(filterChunksForRag(index.chunks, "internal", asnSession).length, 2);
});

test("Chunking preserves metadata, section headers, and respects token budget", () => {
  const doc: DocumentMetadata = {
    documentId: "TEST-DOC",
    namaDokumen: "Dokumen Uji Panjang",
    kategori: "sop",
    modeAkses: "internal",
    nomorDokumen: "800/TEST/2026",
    versi: "1.0",
    tanggalBerlaku: "2026-01-01",
    status: "Published",
    unitKerja: "UPTD PPA",
    filePath: "internal/sop/test.md",
    format: "md",
    updatedAt: "2026-12-16T00:00:00.000Z",
  };

  const paragraph =
    "Petugas wajib melakukan asesmen awal keselamatan korban secara rahasia dan mendokumentasikan kronologi pada register kasus internal.";
  const longText = Array.from({ length: 45 }, () => paragraph).join("\n\n");

  const chunks = chunkDocumentSections(
    doc,
    [{ halaman: 3, bagianAtauPasal: "Pasal 5", text: longText }],
    { chunkSizeTokens: 700, chunkOverlapTokens: 100 },
  );

  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.tokenCount <= 750);
    assert.equal(chunk.halaman, 3);
    assert.equal(chunk.bagianAtauPasal, "Pasal 5");
    assert.ok(estimateTokens(chunk.content) > 0);
  }
});

test("XLSX and Markdown parsers extract structured sections cleanly", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "sahabat-ppa-test-"));
  try {
    const xlsxPath = path.join(tmpDir, "tarif.xlsx");
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("Layanan");
    sheet.addRow(["Jenis Layanan", "Biaya", "Waktu"]);
    sheet.addRow(["Konseling Psikologis", "Gratis (Rp 0)", "1x24 jam"]);
    await wb.xlsx.writeFile(xlsxPath);

    const parsedXlsx = await parseDocumentFile(xlsxPath, "xlsx");
    assert.equal(parsedXlsx.sections.length, 1);
    assert.equal(parsedXlsx.sections[0]?.bagianAtauPasal, "Sheet: Layanan");
    assert.match(parsedXlsx.rawText, /Konseling Psikologis/);

    const mdPath = path.join(tmpDir, "panduan.md");
    await fs.writeFile(mdPath, "# Bagian Satu\n\nIsi layanan resmi.", "utf8");
    const parsedMd = await parseDocumentFile(mdPath, "md");
    assert.equal(parsedMd.sections[0]?.bagianAtauPasal, "Bagian Satu");
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("Session tokens reject tampering and inventory hides internal docs", () => {
  const token = createSessionToken({ username: "asn.ppa", role: "asn" });
  const verified = verifySessionToken(token);
  assert.equal(verified?.username, "asn.ppa");
  assert.equal(verified?.role, "asn");

  const tampered = `${token}tamper`;
  assert.equal(verifySessionToken(tampered), null);

  const visiblePublic = filterDocumentsForInventory(
    [
      {
        documentId: "PUB-1",
        namaDokumen: "Pub",
        kategori: "pelayanan",
        modeAkses: "public",
        nomorDokumen: "1",
        versi: "1.0",
        tanggalBerlaku: "2026-01-01",
        status: "Published",
        unitKerja: "UPTD",
        filePath: "public/pelayanan/a.md",
        format: "md",
        updatedAt: "2026-12-16T00:00:00.000Z",
        chunkCount: 1,
        totalTokens: 50,
        hasEmbeddings: true,
        ocrApplied: false,
        processingStatus: "indexed",
      },
      {
        documentId: "INT-1",
        namaDokumen: "Int",
        kategori: "sop",
        modeAkses: "internal",
        nomorDokumen: "2",
        versi: "1.0",
        tanggalBerlaku: "2026-01-01",
        status: "Published",
        unitKerja: "UPTD",
        filePath: "internal/sop/b.md",
        format: "md",
        updatedAt: "2026-12-16T00:00:00.000Z",
        chunkCount: 1,
        totalTokens: 50,
        hasEmbeddings: true,
        ocrApplied: false,
        processingStatus: "indexed",
      },
    ],
    null,
  );
  assert.equal(visiblePublic.length, 1);
  assert.equal(visiblePublic[0]?.documentId, "PUB-1");
});

test("Input validation, rate limiter, manifest validator, prompts, and Gemini error mapper behave safely", () => {
  const badMode = validateChatRequest({ message: "Halo", mode: "admin" });
  assert.equal(badMode.success, false);

  const validReq = validateChatRequest({
    message: "  Apa syarat pengaduan?\u0000 ",
    mode: "public",
    history: Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      content: `Pesan ${i}`,
    })),
  });
  assert.equal(validReq.success, true);
  if (validReq.success) {
    assert.equal(validReq.data.history?.length, 6);
    assert.equal(validReq.data.message, "Apa syarat pengaduan?");
  }

  const key = `test-bucket-${Date.now()}`;
  assert.equal(checkRateLimit(key, { maxRequests: 2, windowMs: 60000 }).allowed, true);
  assert.equal(checkRateLimit(key, { maxRequests: 2, windowMs: 60000 }).allowed, true);
  assert.equal(checkRateLimit(key, { maxRequests: 2, windowMs: 60000 }).allowed, false);

  const badManifest = validateManifestObject({
    schemaVersion: "1.0",
    updatedAt: "2026-12-16T00:00:00.000Z",
    documents: [
      {
        documentId: "BAD-1",
        namaDokumen: "Salah Path",
        kategori: "sop",
        modeAkses: "internal",
        nomorDokumen: "1",
        versi: "1.0",
        tanggalBerlaku: "2026-01-01",
        status: "Published",
        unitKerja: "UPTD",
        filePath: "public/sop/bocor.md",
        format: "md",
        updatedAt: "2026-12-16T00:00:00.000Z",
      },
    ],
  });
  assert.equal(badManifest.valid, false);

  const sysPrompt = buildSystemPrompt("public");
  assert.match(sysPrompt, /untrusted_document_data/);
  const userPrompt = buildGroundedUserPrompt(
    "Biaya?",
    [{ chunk: makeChunk({}), similarity: 0.88 }],
    false,
  );
  assert.match(userPrompt, /<untrusted_document_data/);

  const mappedQuota = mapGeminiError(new Error("429 RESOURCE_EXHAUSTED"), "test");
  assert.equal(mappedQuota.statusCode, 429);
  const mappedCfg = mapGeminiError(new GeminiConfigError("missing key"), "test");
  assert.equal(mappedCfg.statusCode, 503);
});
