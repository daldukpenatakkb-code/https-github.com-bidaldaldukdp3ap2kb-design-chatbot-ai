export type AccessMode = "public" | "internal";

export type DocumentStatus = "Published" | "Draft" | "Archived" | "Inactive";

export type DocumentFormat = "md" | "txt" | "pdf" | "docx" | "xlsx";

export type DocumentCategory =
  | "pelayanan"
  | "regulasi"
  | "faq"
  | "sop"
  | "administrasi"
  | "template";

export interface DocumentMetadata {
  documentId: string;
  namaDokumen: string;
  kategori: DocumentCategory;
  modeAkses: AccessMode;
  nomorDokumen: string;
  versi: string;
  tanggalBerlaku: string;
  status: DocumentStatus;
  unitKerja: string;
  filePath: string;
  format: DocumentFormat;
  ringkasan?: string;
  updatedAt: string;
}

export interface KnowledgeManifest {
  schemaVersion: string;
  updatedAt: string;
  documents: DocumentMetadata[];
}

export interface ParsedSection {
  halaman?: number;
  bagianAtauPasal?: string;
  text: string;
}

export interface ParsedDocumentResult {
  sections: ParsedSection[];
  rawText: string;
  ocrApplied: boolean;
  needsOcr: boolean;
  warnings: string[];
}

export interface KnowledgeChunk {
  chunkId: string;
  documentId: string;
  namaDokumen: string;
  kategori: DocumentCategory;
  modeAkses: AccessMode;
  nomorDokumen: string;
  versi: string;
  tanggalBerlaku: string;
  status: DocumentStatus;
  unitKerja: string;
  halaman?: number;
  bagianAtauPasal?: string;
  chunkIndex: number;
  tokenCount: number;
  content: string;
  embedding: number[];
}

export interface IndexedDocumentSummary extends DocumentMetadata {
  chunkCount: number;
  totalTokens: number;
  hasEmbeddings: boolean;
  ocrApplied: boolean;
  processingStatus: "indexed" | "skipped_status" | "failed";
  processingNotes?: string;
}

export interface KnowledgeIndex {
  schemaVersion: string;
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  embeddingStatus: "ready" | "pending_api_key";
  chunkSizeTokens: number;
  chunkOverlapTokens: number;
  documents: IndexedDocumentSummary[];
  chunks: KnowledgeChunk[];
}

export interface ProcessingDocumentReport {
  documentId: string;
  namaDokumen: string;
  filePath: string;
  modeAkses: AccessMode;
  statusDokumen: DocumentStatus;
  versi: string;
  result: "processed" | "skipped_non_published" | "failed" | "needs_ocr";
  chunkCount: number;
  totalTokens: number;
  extractedCharacters: number;
  ocrApplied: boolean;
  warnings: string[];
  error?: string;
  durationMs: number;
}

export interface ProcessingReport {
  generatedAt: string;
  embeddingModel: string;
  embeddingDimensions: number;
  embeddingStatus: "ready" | "pending_api_key";
  totalManifestDocuments: number;
  processedCount: number;
  skippedCount: number;
  failedCount: number;
  needsOcrCount: number;
  totalChunks: number;
  documents: ProcessingDocumentReport[];
}
