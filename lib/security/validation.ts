import { z } from "zod";
import type { ChatHistoryItem, ChatRequestBody } from "@/types/chat";

export const MAX_MESSAGE_LENGTH = 2000;
export const MIN_MESSAGE_LENGTH = 2;
export const MAX_HISTORY_ITEMS = 6;
export const MAX_HISTORY_ITEM_LENGTH = 1500;

export function sanitizeUserText(input: string): string {
  // Remove NUL and non-printable ASCII control chars except newline/tab
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

const historyItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z
    .string()
    .transform(sanitizeUserText)
    .pipe(
      z
        .string()
        .min(1, "Riwayat pesan tidak boleh kosong.")
        .max(
          MAX_HISTORY_ITEM_LENGTH,
          `Panjang item riwayat maksimal ${MAX_HISTORY_ITEM_LENGTH} karakter.`,
        ),
    ),
});

export const chatRequestSchema = z.object({
  message: z
    .string({ required_error: "Pertanyaan wajib diisi." })
    .transform(sanitizeUserText)
    .pipe(
      z
        .string()
        .min(
          MIN_MESSAGE_LENGTH,
          `Pertanyaan minimal ${MIN_MESSAGE_LENGTH} karakter.`,
        )
        .max(
          MAX_MESSAGE_LENGTH,
          `Pertanyaan maksimal ${MAX_MESSAGE_LENGTH} karakter.`,
        ),
    ),
  mode: z.enum(["public", "internal"], {
    errorMap: () => ({ message: "Mode chatbot harus 'public' atau 'internal'." }),
  }),
  history: z
    .array(historyItemSchema)
    .optional()
    .default([])
    .transform((items): ChatHistoryItem[] =>
      items.slice(-MAX_HISTORY_ITEMS),
    ),
});

export const loginRequestSchema = z.object({
  username: z
    .string({ required_error: "Username wajib diisi." })
    .transform(sanitizeUserText)
    .pipe(z.string().min(2).max(64)),
  password: z
    .string({ required_error: "Password wajib diisi." })
    .min(1, "Password wajib diisi.")
    .max(256),
});

export function validateChatRequest(payload: unknown):
  | { success: true; data: ChatRequestBody }
  | { success: false; error: string } {
  const parsed = chatRequestSchema.safeParse(payload);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      success: false,
      error: firstIssue?.message ?? "Input permintaan tidak valid.",
    };
  }
  return { success: true, data: parsed.data };
}
