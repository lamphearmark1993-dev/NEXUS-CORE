import { GoogleGenAI } from "@google/genai";
import { config } from "../config.js";
import type { AIProvider, TextGenerationRequest, TextGenerationResult } from "./provider.js";

const MAX_INPUT_CHARACTERS = 50_000;

export class GeminiProvider implements AIProvider {
  readonly providerId = "google-gemini";
  private readonly client: GoogleGenAI;

  constructor(apiKey: string, private readonly model: string = config.geminiModel) {
    if (!apiKey.trim()) throw new Error("Gemini API key is required");
    this.client = new GoogleGenAI({ apiKey });
  }

  async generateText(request: TextGenerationRequest): Promise<TextGenerationResult> {
    if (!request.input.trim()) throw new Error("Input must not be empty");
    if (request.input.length > MAX_INPUT_CHARACTERS) {
      throw new Error(`Input exceeds the ${MAX_INPUT_CHARACTERS} character limit`);
    }

    const response = await this.client.models.generateContent({
      model: this.model,
      contents: request.input,
      ...((request.systemInstruction || request.maxOutputTokens) ? {
        config: {
          ...(request.systemInstruction ? { systemInstruction: request.systemInstruction } : {}),
          ...(request.maxOutputTokens ? { maxOutputTokens: request.maxOutputTokens } : {})
        }
      } : {})
    });

    return {
      provider: this.providerId,
      model: this.model,
      text: response.text ?? ""
    };
  }
}

export function createGeminiProvider(): GeminiProvider | null {
  if (!config.geminiApiKey) return null;
  return new GeminiProvider(config.geminiApiKey, config.geminiModel);
}
