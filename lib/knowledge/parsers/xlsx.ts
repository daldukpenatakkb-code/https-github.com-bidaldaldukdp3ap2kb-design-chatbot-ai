import ExcelJS from "exceljs";
import type { ParsedDocumentResult, ParsedSection } from "@/types/knowledge";
import { cleanExtractedText } from "./markdown";

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") return value.text;
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((r) => r.text).join("");
    }
    if ("result" in value && value.result !== undefined) {
      return String(value.result);
    }
    if (value instanceof Date) {
      return value.toISOString().slice(0, 10);
    }
    return JSON.stringify(value);
  }
  return String(value);
}

export async function parseXlsxFile(absPath: string): Promise<ParsedDocumentResult> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(absPath);

  const sections: ParsedSection[] = [];
  const allParts: string[] = [];

  workbook.eachSheet((worksheet) => {
    const rowsText: string[] = [];
    let headers: string[] = [];

    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const values = (row.values as ExcelJS.CellValue[])
        .slice(1)
        .map((cell) => cellToString(cell).replace(/\s+/g, " ").trim());

      if (values.every((v) => !v)) return;

      if (rowNumber === 1) {
        headers = values;
        rowsText.push(`Kolom: ${values.join(" | ")}`);
        return;
      }

      if (headers.length > 0) {
        const formattedCells = values
          .map((val, idx) => {
            if (!val) return null;
            const colName = headers[idx] || `Kolom ${idx + 1}`;
            return `${colName}: ${val}`;
          })
          .filter(Boolean);
        if (formattedCells.length > 0) {
          rowsText.push(`Baris ${rowNumber - 1}: ${formattedCells.join("; ")}`);
        }
      } else {
        rowsText.push(values.join(" | "));
      }
    });

    const sheetText = cleanExtractedText(rowsText.join("\n"));
    if (sheetText) {
      sections.push({
        bagianAtauPasal: `Sheet: ${worksheet.name}`,
        text: sheetText,
      });
      allParts.push(`## Sheet: ${worksheet.name}\n${sheetText}`);
    }
  });

  return {
    sections,
    rawText: cleanExtractedText(allParts.join("\n\n")),
    ocrApplied: false,
    needsOcr: false,
    warnings: [],
  };
}
