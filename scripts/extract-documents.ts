import fs from "fs/promises";
import path from "path";
import { validateManifestObject } from "../lib/knowledge/manifest";
import { parseDocumentFile } from "../lib/knowledge/parsers";

const ROOT = process.cwd();
const KB_DIR = path.join(ROOT, "knowledge-base");
const MANIFEST_PATH = path.join(KB_DIR, "manifest.json");
const OUTPUT_PATH = path.join(ROOT, "src", "generated", "extracted-preview.json");

async function main() {
  const manifestRaw = JSON.parse(await fs.readFile(MANIFEST_PATH, "utf8"));
  const validation = validateManifestObject(manifestRaw);

  if (!validation.valid || !validation.manifest) {
    console.error("Validasi manifest gagal:");
    for (const err of validation.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  for (const warn of validation.warnings) {
    console.warn(`[WARN] ${warn}`);
  }

  const results = [];
  let hasError = false;

  for (const doc of validation.manifest.documents) {
    const absPath = path.join(KB_DIR, doc.filePath);
    try {
      const parsed = await parseDocumentFile(absPath, doc.format);
      results.push({
        documentId: doc.documentId,
        namaDokumen: doc.namaDokumen,
        status: doc.status,
        modeAkses: doc.modeAkses,
        format: doc.format,
        sectionCount: parsed.sections.length,
        characterCount: parsed.rawText.length,
        ocrApplied: parsed.ocrApplied,
        needsOcr: parsed.needsOcr,
        warnings: parsed.warnings,
        sections: parsed.sections,
      });

      console.log(
        `[OK] ${doc.documentId} (${doc.format}) -> ${parsed.sections.length} bagian, ${parsed.rawText.length} karakter${parsed.needsOcr ? " [PERLU OCR]" : ""}`,
      );
      for (const w of parsed.warnings) {
        console.warn(`     [WARN] ${w}`);
      }
    } catch (error) {
      hasError = true;
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`[FAIL] ${doc.documentId} (${doc.filePath}): ${msg}`);
    }
  }

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(
    OUTPUT_PATH,
    JSON.stringify(
      {
        extractedAt: new Date().toISOString(),
        documentCount: results.length,
        documents: results,
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log(`\nHasil ekstraksi disimpan ke ${path.relative(ROOT, OUTPUT_PATH)}`);
  if (hasError) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan extract-documents:", err);
  process.exit(1);
});
