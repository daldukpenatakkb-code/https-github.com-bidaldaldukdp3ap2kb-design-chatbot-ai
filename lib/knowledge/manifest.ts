import { z } from "zod";
import type { KnowledgeManifest } from "@/types/knowledge";

export const documentMetadataSchema = z.object({
  documentId: z
    .string()
    .min(3)
    .max(80)
    .regex(/^[A-Z0-9_-]+$/i, "documentId hanya boleh huruf, angka, '-' atau '_'."),
  namaDokumen: z.string().min(3).max(240),
  kategori: z.enum([
    "pelayanan",
    "regulasi",
    "faq",
    "sop",
    "administrasi",
    "template",
  ]),
  modeAkses: z.enum(["public", "internal"]),
  nomorDokumen: z.string().min(1).max(120),
  versi: z.string().min(1).max(40),
  tanggalBerlaku: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "tanggalBerlaku harus berformat YYYY-MM-DD."),
  status: z.enum(["Published", "Draft", "Archived", "Inactive"]),
  unitKerja: z.string().min(2).max(160),
  filePath: z
    .string()
    .min(3)
    .refine(
      (p) => !p.includes("..") && !p.startsWith("/"),
      "filePath tidak boleh bersifat absolut atau menggunakan '..'.",
    ),
  format: z.enum(["md", "txt", "pdf", "docx", "xlsx"]),
  ringkasan: z.string().max(600).optional(),
  updatedAt: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), "updatedAt harus ISO date valid."),
});

export const knowledgeManifestSchema = z.object({
  schemaVersion: z.string().min(1),
  updatedAt: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), "updatedAt manifest harus ISO date valid."),
  documents: z.array(documentMetadataSchema).min(1),
});

export interface ManifestValidationResult {
  valid: boolean;
  manifest?: KnowledgeManifest;
  errors: string[];
  warnings: string[];
}

export function validateManifestObject(raw: unknown): ManifestValidationResult {
  const parsed = knowledgeManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map(
        (issue) => `${issue.path.join(".") || "root"}: ${issue.message}`,
      ),
      warnings: [],
    };
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  const seenIds = new Set<string>();
  const seenPaths = new Set<string>();

  for (const doc of parsed.data.documents) {
    if (seenIds.has(doc.documentId)) {
      errors.push(`Duplikasi documentId ditemukan: ${doc.documentId}`);
    }
    seenIds.add(doc.documentId);

    const normalizedPath = doc.filePath.replace(/\\/g, "/");
    if (seenPaths.has(normalizedPath)) {
      errors.push(`Duplikasi filePath ditemukan: ${normalizedPath}`);
    }
    seenPaths.add(normalizedPath);

    if (doc.modeAkses === "internal" && !normalizedPath.startsWith("internal/")) {
      errors.push(
        `Dokumen internal ${doc.documentId} harus berada di direktori internal/ (saat ini: ${normalizedPath}).`,
      );
    }

    if (doc.modeAkses === "public" && !normalizedPath.startsWith("public/")) {
      errors.push(
        `Dokumen public ${doc.documentId} harus berada di direktori public/ (saat ini: ${normalizedPath}).`,
      );
    }

    const expectedExt = `.${doc.format}`;
    if (!normalizedPath.toLowerCase().endsWith(expectedExt)) {
      errors.push(
        `Format dokumen ${doc.documentId} (${doc.format}) tidak sesuai ekstensi filePath (${normalizedPath}).`,
      );
    }

    if (doc.status !== "Published") {
      warnings.push(
        `Dokumen ${doc.documentId} berstatus '${doc.status}' dan akan dilewati dari RAG index aktif.`,
      );
    }
  }

  return {
    valid: errors.length === 0,
    manifest: parsed.data,
    errors,
    warnings,
  };
}
