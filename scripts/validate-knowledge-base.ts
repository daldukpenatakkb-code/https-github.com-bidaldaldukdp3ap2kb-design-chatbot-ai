import fs from "fs/promises";
import path from "path";
import { validateManifestObject } from "../lib/knowledge/manifest";
import type { KnowledgeIndex } from "../types/knowledge";

const ROOT = process.cwd();
const KB_DIR = path.join(ROOT, "knowledge-base");
const MANIFEST_PATH = path.join(KB_DIR, "manifest.json");
const INDEX_PATH = path.join(ROOT, "src", "generated", "kb-index.json");

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Ensure knowledge-base is never exposed inside Next.js static public/ folder
  if (await fileExists(path.join(ROOT, "public", "knowledge-base"))) {
    errors.push(
      "BAHAYA KEAMANAN: folder knowledge-base ditemukan di dalam public/ static assets!",
    );
  }

  // 2. Validate manifest.json
  const manifestRaw = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf8"));
  const validation = validateManifestObject(manifestRaw);

  if (!validation.valid || !validation.manifest) {
    errors.push(...validation.errors);
  } else {
    warnings.push(...validation.warnings);

    // 3. Check every source file referenced in manifest exists on disk
    for (const doc of validation.manifest.documents) {
      const absFile = path.join(KB_DIR, doc.filePath);
      if (!(await fileExists(absFile))) {
        errors.push(`File sumber tidak ditemukan untuk ${doc.documentId}: ${doc.filePath}`);
      }
    }
  }

  // 4. Validate generated kb-index.json if it already exists
  if (await fileExists(INDEX_PATH)) {
    const indexRaw = JSON.parse(
      await fs.readFile(INDEX_PATH, "utf8"),
    ) as KnowledgeIndex;

    const publishedIds = new Set(
      (validation.manifest?.documents ?? [])
        .filter((d) => d.status === "Published")
        .map((d) => d.documentId),
    );

    for (const chunk of indexRaw.chunks ?? []) {
      if (chunk.status !== "Published" || !publishedIds.has(chunk.documentId)) {
        errors.push(
          `KEBOCORAN STATUS: Chunk ${chunk.chunkId} berasal dari dokumen non-Published (${chunk.documentId}).`,
        );
      }

      const manifestDoc = validation.manifest?.documents.find(
        (d) => d.documentId === chunk.documentId,
      );
      if (manifestDoc && manifestDoc.modeAkses !== chunk.modeAkses) {
        errors.push(
          `KEBOCORAN AKSES: modeAkses chunk ${chunk.chunkId} tidak cocok dengan manifest.`,
        );
      }

      if (indexRaw.embeddingStatus === "ready") {
        if (
          !Array.isArray(chunk.embedding) ||
          chunk.embedding.length !== indexRaw.embeddingDimensions
        ) {
          errors.push(
            `Dimensi embedding chunk ${chunk.chunkId} invalid (${chunk.embedding?.length ?? 0} vs ${indexRaw.embeddingDimensions}).`,
          );
        }
      }
    }

    if (indexRaw.embeddingStatus !== "ready") {
      warnings.push(
        "kb-index.json belum memiliki vektor embedding (embeddingStatus = 'pending_api_key'). Jalankan 'npm run kb:build' dengan GEMINI_API_KEY.",
      );
    }
  } else {
    warnings.push(
      "src/generated/kb-index.json belum ada. Jalankan 'npm run kb:build' untuk menghasilkan indeks.",
    );
  }

  for (const w of warnings) {
    console.warn(`[WARN] ${w}`);
  }

  if (errors.length > 0) {
    console.error("\nValidasi Knowledge Base GAGAL:");
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `\n[OK] Validasi Knowledge Base lulus (${validation.manifest?.documents.length ?? 0} dokumen di manifest).`,
  );
}

main().catch((err) => {
  console.error("Error saat validasi KB:", err);
  process.exit(1);
});
