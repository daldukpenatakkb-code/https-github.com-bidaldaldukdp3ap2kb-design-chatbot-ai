import { GoogleGenAI } from "@google/genai";
import { safeLog } from "@/lib/security/logger";

export const DEFAULT_CHAT_MODEL = "gemini-2.5-flash";
export const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001";
export const DEFAULT_EMBEDDING_DIMENSIONS = 768;

export class GeminiConfigError extends Error {
  readonly statusCode = 503;
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}

export class GeminiApiError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = "GeminiApiError";
    this.statusCode = statusCode;
  }
}

export function getGeminiConfig() {
  return {
    chatModel: process.env.GEMINI_CHAT_MODEL?.trim() || DEFAULT_CHAT_MODEL,
    embeddingModel:
      process.env.GEMINI_EMBEDDING_MODEL?.trim() || DEFAULT_EMBEDDING_MODEL,
    embeddingDimensions:
      Number(process.env.GEMINI_EMBEDDING_DIMENSIONS) ||
      DEFAULT_EMBEDDING_DIMENSIONS,
  };
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new GeminiConfigError(
      "GEMINI_API_KEY belum dikonfigurasi di server. Hubungi administrator sistem.",
    );
  }
  return new GoogleGenAI({ apiKey });
}

export function mapGeminiError(error: unknown, context: string): GeminiApiError {
  if (error instanceof GeminiConfigError) {
    return new GeminiApiError(error.message, 503);
  }
  if (error instanceof GeminiApiError) {
    return error;
  }

  const rawMsg = error instanceof Error ? error.message : String(error);
  safeLog("error", "gemini_api_error", { context, message: rawMsg });

  if (/429|quota|rate|resource_exhausted/i.test(rawMsg)) {
    return new GeminiApiError(
      "Layanan AI sedang sibuk (batas kuota Gemini tercapai). Silakan coba beberapa saat lagi.",
      429,
    );
  }

  if (/401|403|api_key|permission|invalid.*key/i.test(rawMsg)) {
    return new GeminiApiError(
      "Konfigurasi kredensial Gemini API pada server tidak valid atau ditolak.",
      502,
    );
  }

  return new GeminiApiError(
    "Terjadi gangguan komunikasi dengan layanan Gemini AI. Silakan coba kembali.",
    502,
  );
}
