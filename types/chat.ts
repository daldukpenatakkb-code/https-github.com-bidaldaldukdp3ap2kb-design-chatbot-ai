import type { AccessMode, DocumentCategory } from "./knowledge";

export type ChatMode = "public" | "internal";

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequestBody {
  message: string;
  mode: ChatMode;
  history?: ChatHistoryItem[];
}

export interface ChatReference {
  chunkId: string;
  documentId: string;
  namaDokumen: string;
  nomorDokumen: string;
  versi: string;
  tanggalBerlaku: string;
  unitKerja: string;
  kategori: DocumentCategory;
  modeAkses: AccessMode;
  halaman?: number;
  bagianAtauPasal?: string;
  similarity: number;
  excerpt: string;
}

export interface ChatResponseBody {
  answer: string;
  mode: ChatMode;
  found: boolean;
  references: ChatReference[];
  conflictDetected: boolean;
  disclaimer: string;
  model: string;
}
