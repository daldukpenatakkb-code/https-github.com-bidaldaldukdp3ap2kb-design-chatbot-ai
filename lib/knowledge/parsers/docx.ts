import fs from "fs/promises";
import mammoth from "mammoth";
import type { ParsedDocumentResult, ParsedSection } from "@/types/knowledge";
import { cleanExtractedText, parseMarkdownOrText } from "./markdown";

function htmlToStructuredText(html: string): string {
  return html
    .replace(/<h([1-6])[^>]*>(.*?)<\/h\1>/gi, (_m, level, title) => {
      const hashes = "#".repeat(Number(level));
      return `\n\n${hashes} ${title.replace(/<[^>]+>/g, "").trim()}\n\n`;
    })
    .replace(/<tr[^>]*>(.*?)<\/tr>/gi, (_m, row) => {
      const cells = [...row.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gi)].map((c) =>
        c[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      );
      return `\n${cells.join(" | ")}\n`;
    })
    .replace(/<li[^>]*>(.*?)<\/li>/gi, (_m, item) => {
      return `\n- ${item.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}`;
    })
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export async function parseDocxFile(absPath: string): Promise<ParsedDocumentResult> {
  const buffer = await fs.readFile(absPath);
  const htmlResult = await mammoth.convertToHtml({ buffer });
  const structuredText = cleanExtractedText(htmlToStructuredText(htmlResult.value));

  const parsed = parseMarkdownOrText(structuredText);
  const warnings = htmlResult.messages
    .filter((m) => m.type === "warning")
    .map((m) => m.message)
    .slice(0, 5);

  const sections: ParsedSection[] = parsed.sections.length
    ? parsed.sections
    : structuredText
      ? [{ text: structuredText }]
      : [];

  return {
    sections,
    rawText: structuredText,
    ocrApplied: false,
    needsOcr: false,
    warnings,
  };
}
