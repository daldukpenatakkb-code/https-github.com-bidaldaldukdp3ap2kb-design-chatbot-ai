import { NextRequest, NextResponse } from "next/server";
import { generateGroundedAnswer } from "@/lib/gemini/chat";
import { GeminiApiError, getGeminiConfig } from "@/lib/gemini/client";
import { generateQueryEmbedding } from "@/lib/gemini/embedding";
import {
  AccessControlError,
  assertCanUseChatMode,
} from "@/lib/knowledge/access-control";
import { loadKnowledgeIndex } from "@/lib/knowledge/loader";
import {
  MAX_RETRIEVED_CHUNKS,
  retrieveRelevantChunks,
} from "@/lib/knowledge/retrieval";
import { safeLog } from "@/lib/security/logger";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { getServerSession } from "@/lib/security/session-request";
import { validateChatRequest } from "@/lib/security/validation";
import type { ChatResponseBody } from "@/types/chat";

export const runtime = "nodejs";
export const maxDuration = 30;

const GROUNDING_DISCLAIMER =
  "Jawaban disusun berdasarkan dokumen resmi pada Basis Pengetahuan Sahabat PPA. Pastikan verifikasi pada dokumen sumber asli untuk keputusan administratif atau hukum.";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rate = checkRateLimit(`chat:${ip}`);

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          "Batas permintaan percakapan tercapai. Silakan tunggu beberapa saat sebelum mengirim pertanyaan kembali.",
      },
      {
        status: 429,
        headers: {
          "X-RateLimit-Limit": String(rate.limit),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(Math.ceil(rate.resetAt / 1000)),
        },
      },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format body JSON tidak valid." },
      { status: 400 },
    );
  }

  const validation = validateChatRequest(rawBody);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { message, mode, history } = validation.data;
  const session = await getServerSession();

  // Enforce access control strictly on the server
  try {
    assertCanUseChatMode(mode, session);
  } catch (error) {
    if (error instanceof AccessControlError) {
      safeLog("warn", "chat_access_denied", {
        mode,
        statusCode: error.statusCode,
      });
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    throw error;
  }

  const index = await loadKnowledgeIndex();

  if (index.chunks.length === 0) {
    return NextResponse.json(
      {
        error:
          "Basis pengetahuan belum memiliki chunk terindeks. Jalankan 'npm run kb:build' sebelum menggunakan chatbot.",
      },
      { status: 503 },
    );
  }

  if (index.embeddingStatus !== "ready") {
    return NextResponse.json(
      {
        error:
          "Indeks Knowledge Base belum memiliki vektor embedding Gemini (embeddingStatus: pending_api_key). Konfigurasikan GEMINI_API_KEY dan jalankan 'npm run kb:build'.",
      },
      { status: 503 },
    );
  }

  try {
    const queryEmbedding = await generateQueryEmbedding(message);

    const retrieval = retrieveRelevantChunks(index, queryEmbedding, {
      mode,
      session,
      maxResults: MAX_RETRIEVED_CHUNKS,
    });

    if (retrieval.matches.length === 0) {
      const notFoundBody: ChatResponseBody = {
        answer:
          mode === "internal"
            ? "Informasi tersebut **belum ditemukan** pada basis pengetahuan resmi Sahabat PPA (Mode Internal ASN). Silakan periksa kata kunci atau pastikan dokumen terkait berstatus Published di Knowledge Base."
            : "Informasi tersebut **belum ditemukan** pada basis pengetahuan layanan publik Sahabat PPA. Untuk bantuan lebih lanjut atau pengaduan darurat, silakan hubungi Call Center SAPA 129 atau layanan pengaduan resmi UPTD PPA.",
        mode,
        found: false,
        references: [],
        conflictDetected: false,
        disclaimer: GROUNDING_DISCLAIMER,
        model: getGeminiConfig().chatModel,
      };
      return NextResponse.json(notFoundBody);
    }

    const generated = await generateGroundedAnswer({
      question: message,
      mode,
      history: history ?? [],
      matches: retrieval.matches,
      conflictDetected: retrieval.conflictDetected,
    });

    safeLog("info", "chat_answered", {
      mode,
      referencesCount: retrieval.references.length,
      conflictDetected: retrieval.conflictDetected,
    });

    const responseBody: ChatResponseBody = {
      answer: generated.answer,
      mode,
      found: true,
      references: retrieval.references,
      conflictDetected: retrieval.conflictDetected,
      disclaimer: GROUNDING_DISCLAIMER,
      model: generated.model,
    };

    return NextResponse.json(responseBody);
  } catch (error) {
    if (error instanceof GeminiApiError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    safeLog("error", "chat_unexpected_error", {
      message: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "Terjadi kesalahan internal saat memproses pertanyaan." },
      { status: 500 },
    );
  }
}
