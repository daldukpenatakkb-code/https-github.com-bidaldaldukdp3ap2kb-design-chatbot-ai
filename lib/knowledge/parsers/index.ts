import fs from "fs/promises";
import type { DocumentFormat, ParsedDocumentResult } from "@/types/knowledge";
import { parseDocxFile } from "./docx";
import { parseMarkdownOrText } from "./markdown";
import { parsePdfFile } from "./pdf";
import { parseXlsxFile } from "./xlsx";

export async function parseDocumentFile(
  absPath: string,
  format: DocumentFormat,
): Promise<ParsedDocumentResult> {
  switch (format) {
    case "md":
    case "txt": {
      const raw = await fs.readFile(absPath, "utf8");
      return parseMarkdownOrText(raw);
    }
    case "pdf":
      return parsePdfFile(absPath);
    case "docx":
      return parseDocxFile(absPath);
    case "xlsx":
      return parseXlsxFile(absPath);
    default: {
      const exhaustiveCheck: never = format;
      throw new Error(`Format dokumen tidak didukung: ${exhaustiveCheck}`);
    }
  }
}
