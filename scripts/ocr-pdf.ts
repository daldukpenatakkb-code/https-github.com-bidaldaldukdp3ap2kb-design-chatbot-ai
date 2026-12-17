import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";
import { createWorker } from "tesseract.js";

const execFileAsync = promisify(execFile);
const ROOT = process.cwd();
const KB_DIR = path.join(ROOT, "knowledge-base");

/**
 * Offline OCR tool for scanned PDFs.
 * Requires either:
 *   1. Poppler `pdftoppm` on PATH to rasterize PDF pages to PNG, OR
 *   2. Pre-rendered page images in `<pdfPath>.pages/*.png`.
 * Outputs `<pdfPath>.ocr.txt` which `parsePdfFile` reads automatically.
 */
async function runOcrForPdf(relativePdfPath: string): Promise<void> {
  const absPdf = path.resolve(KB_DIR, relativePdfPath);
  if (!absPdf.startsWith(KB_DIR)) {
    throw new Error("Path PDF harus berada di dalam folder knowledge-base/.");
  }

  await fs.access(absPdf);
  const pagesDir = `${absPdf}.pages`;
  await fs.mkdir(pagesDir, { recursive: true });

  // Attempt rasterization via pdftoppm if installed
  try {
    await execFileAsync("pdftoppm", [
      "-png",
      "-r",
      "200",
      absPdf,
      path.join(pagesDir, "page"),
    ]);
  } catch {
    const existingImages = (await fs.readdir(pagesDir)).filter((f) =>
      /\.(png|jpg|jpeg)$/i.test(f),
    );
    if (existingImages.length === 0) {
      throw new Error(
        `Utilitas 'pdftoppm' (Poppler) tidak ditemukan dan folder '${path.relative(ROOT, pagesDir)}' tidak memiliki gambar halaman PNG. Pasang Poppler atau letakkan gambar halaman PDF di folder tersebut lalu jalankan ulang 'npm run kb:ocr'.`,
      );
    }
  }

  const imageFiles = (await fs.readdir(pagesDir))
    .filter((f) => /\.(png|jpg|jpeg)$/i.test(f))
    .sort();

  if (imageFiles.length === 0) {
    throw new Error("Tidak ada gambar halaman yang dapat diproses OCR.");
  }

  console.log(`Memulai OCR offline untuk ${relativePdfPath} (${imageFiles.length} halaman)...`);
  const worker = await createWorker("ind+eng");
  const outputs: string[] = [];

  try {
    for (let i = 0; i < imageFiles.length; i += 1) {
      const imgPath = path.join(pagesDir, imageFiles[i]);
      const {
        data: { text },
      } = await worker.recognize(imgPath);
      outputs.push(`## Halaman ${i + 1}\n${text.trim()}`);
      console.log(`  [OCR] Halaman ${i + 1}/${imageFiles.length} selesai.`);
    }
  } finally {
    await worker.terminate();
  }

  const sidecarPath = `${absPdf}.ocr.txt`;
  await fs.writeFile(sidecarPath, outputs.join("\n\n"), "utf8");
  console.log(`Hasil OCR disimpan ke ${path.relative(ROOT, sidecarPath)}`);
}

async function main(): Promise<void> {
  const target = process.argv[2];
  if (!target) {
    console.log("Penggunaan: npm run kb:ocr -- <path-relatif-di-knowledge-base>");
    console.log("Contoh   : npm run kb:ocr -- public/regulasi/dokumen-scan.pdf");
    process.exit(0);
  }
  await runOcrForPdf(target);
}

main().catch((err) => {
  console.error("OCR offline gagal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
