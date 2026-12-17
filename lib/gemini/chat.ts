import {
  buildGroundedUserPrompt,
  buildSystemPrompt,
} from "@/lib/knowledge/prompts";
import type { RetrievedChunkMatch } from "@/lib/knowledge/retrieval";
import type { ChatHistoryItem, ChatMode } from "@/types/chat";
import {
  createGeminiClient,
  getGeminiConfig,
  mapGeminiError,
} from "./client";

export interface GenerateGroundedAnswerResult {
  answer: string;
  model: string;
}

export async function generateGroundedAnswer(params: {
  question: string;
  mode: ChatMode;
  history: ChatHistoryItem[];
  matches: RetrievedChunkMatch[];
  conflictDetected: boolean;
}): Promise<GenerateGroundedAnswerResult> {
  const ai = createGeminiClient();
  const { chatModel } = getGeminiConfig();

  const systemInstruction = buildSystemPrompt(params.mode);
  const groundedPrompt = buildGroundedUserPrompt(
    params.question,
    params.matches,
    params.conflictDetected,
  );

  const contents = [
    ...params.history.map((item) => ({
      role: item.role === "assistant" ? ("model" as const) : ("user" as const),
      parts: [{ text: item.content }],
    })),
    {
      role: "user" as const,
      parts: [{ text: groundedPrompt }],
    },
  ];

  try {
    const response = await ai.models.generateContent({
      model: chatModel,
      contents,
      config: {
        systemInstruction,
        temperature: 0.2,
      },
    });

    const answer = response.text?.trim();
    if (!answer) {
      throw new Error("Respons teks dari Gemini kosong.");
    }

    return {
      answer,
      model: chatModel,
    };
  } catch (error) {
    throw mapGeminiError(error, "generateGroundedAnswer");
  }
}
