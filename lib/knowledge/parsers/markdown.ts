import type { ParsedDocumentResult, ParsedSection } from "@/types/knowledge";

export function cleanExtractedText(input: string): string {
  return input
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const HEADING_RE = /^(#{1,6})\s+(.+)$/;
const PASAL_RE = /^((?:BAB\s+[IVXLCDM0-9]+|Pasal\s+\d+[A-Za-z]?|Bagian\s+[A-Za-z0-9]+).*)$/i;

export function parseMarkdownOrText(raw: string): ParsedDocumentResult {
  const cleaned = cleanExtractedText(raw);
  const lines = cleaned.split("\n");
  const sections: ParsedSection[] = [];

  let currentHeading: string | undefined;
  let currentLines: string[] = [];

  const flush = () => {
    const text = currentLines.join("\n").trim();
    if (text) {
      sections.push({
        bagianAtauPasal: currentHeading,
        text,
      });
    }
    currentLines = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(HEADING_RE);
    if (headingMatch) {
      flush();
      currentHeading = headingMatch[2].trim();
      currentLines.push(line);
      continue;
    }

    const pasalMatch = line.trim().match(PASAL_RE);
    if (pasalMatch && line.trim().length <= 120) {
      flush();
      currentHeading = pasalMatch[1].trim();
      currentLines.push(line);
      continue;
    }

    currentLines.push(line);
  }

  flush();

  if (sections.length === 0 && cleaned) {
    sections.push({ text: cleaned });
  }

  return {
    sections,
    rawText: cleaned,
    ocrApplied: false,
    needsOcr: false,
    warnings: [],
  };
}
