import {
  createGeminiClient,
  getGeminiConfig,
  mapGeminiError,
} from "./client";

export async function generateQueryEmbedding(text: string): Promise<number[]> {
  const ai = createGeminiClient();
  const { embeddingModel, embeddingDimensions } = getGeminiConfig();

  try {
    const response = await ai.models.embedContent({
      model: embeddingModel,
      contents: text,
      config: {
        outputDimensionality: embeddingDimensions,
      },
    });

    const values = response.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      throw new Error("Respons embedding Gemini kosong.");
    }
    return values;
  } catch (error) {
    throw mapGeminiError(error, "generateQueryEmbedding");
  }
}
