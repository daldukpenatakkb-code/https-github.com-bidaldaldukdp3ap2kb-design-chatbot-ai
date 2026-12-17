import fs from "fs/promises";
import type { ParsedDocumentResult, ParsedSection } from "@/types/knowledge";
import { cleanExtractedText, parseMarkdownOrText } from "./markdown";

interface PdfPageItem {
  str: string;
}

interface PdfPageData {
  pageIndex: number;
  getTextContent: () => Promise<{ items: PdfPageItem[] }>;
}

const MIN_CHARS_FOR_NON_SCANNED = 50;

export async function parsePdfFile(absPath: string): Promise<ParsedDocumentResult> {
  const sidecarOcrPath = `${absPath}.ocr.txt`;
  try {
    const ocrContent = await fs.readFile(sidecarOcrPath, "utf8");
    const parsedOcr = parseMarkdownOrText(ocrContent);
    return {
      ...parsedOcr,
      ocrApplied: true,
      needsOcr: false,
      warnings: [
        `Menggunakan hasil OCR offline dari sidecar (${sidecarOcrPath.split(/[\\/]/).pop()}).`,
      ],
    };
  } catch {
    // No sidecar OCR file; proceed with direct PDF text extraction
  }

  const buffer = await fs.readFile(absPath);
  const pdfParseModule = await import("pdf-parse/lib/pdf-parse.js");
  const pdfParse = pdfParseModule.default ?? pdfParseModule;

  const pageSections: ParsedSection[] = [];
  let pageCounter = 0;

  const result = await pdfParse(buffer, {
    pagerender: async (pageData: PdfPageData) => {
      pageCounter += 1;
      const pageNum = pageCounter;
      const textContent = await pageData.getTextContent();
      let lastY: number | undefined;
      let text = "";

      for (const item of textContent.items as Array<PdfPageItem & { transform?: number[] }>) {
        const y = item.transform?.[5];
        if (lastY !== undefined && y !== undefined && Math.abs(y - lastY) > 4) {
          text += "\n";
        } else if (text && !text.endsWith(" ") && !text.endsWith("\n")) {
          text += " ";
        }
        text += item.str;
        lastY = y;
      }

      const cleanedPage = cleanExtractedText(text);
      if (cleanedPage) {
        const firstPasal = cleanedPage
          .split("\n")
          .find((l) => /^(BAB\s+[IVXLCDM0-9]+|Pasal\s+\d+|Bagian\s+)/i.test(l.trim()));
        pageSections.push({
          halaman: pageNum,
          bagianAtauPasal: firstPasal?.trim().slice(0, 100),
          text: cleanedPage,
        });
      }
      return cleanedPage;
    },
  });

  const rawText = cleanExtractedText(result.text ?? "");
  const alphanumericCount = rawText.replace(/[^A-Za-z0-9]/g, "").length;
  const needsOcr = alphanumericCount < MIN_CHARS_FOR_NON_SCANNED;

  const warnings: string[] = [];
  if (needsOcr) {
    warnings.push(
      "PDF terindikasi hasil pindaian (scan) dengan teks sangat sedikit. Jalankan proses OCR offline (npm run kb:ocr) sebelum build index.",
    );
  }

  return {
    sections: pageSections,
    rawText,
    ocrApplied: false,
    needsOcr,
    warnings,
  };
}
