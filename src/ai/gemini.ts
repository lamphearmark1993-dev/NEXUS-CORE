import { GoogleGenAI } from "@google/genai";
import { config } from "../config.js";
import type { AIProvider, TextGenerationRequest, TextGenerationResult } from "./provider.js";

const MAX_INPUT_CHARACTERS = 50_000;

export class GeminiProvider implements AIProvider {
  readonly providerId = "google-gemini";
  private readonly client: GoogleGenAI;

  constructor(apiKey: string, private readonly model: string) {
    if (!apiKey.trim()) throw new Error("Gemini API key is required");
    if (!model.trim()) throw new Error("A verified Gemini model identifier is required");
    this.client = new GoogleGenAI({ apiKey });
  }

  async generateText(request: TextGenerationRequest): Promise<TextGenerationResult> {
    if (!request.input.trim()) throw new Error("Input must not be empty");
    if (request.input.length > MAX_INPUT_CHARACTERS) {
      throw new Error(`Input exceeds the ${MAX_INPUT_CHARACTERS} character limit`);
    }

    const interaction = await this.client.interactions.create({
      model: this.model,
      input: request.input,
      ...(request.systemInstruction ? { system_instruction: request.systemInstruction } : {}),
      ...(request.maxOutputTokens ? {
        generation_config: { max_output_tokens: request.maxOutputTokens }
      } : {}),
      store: false
    });

    return {
      provider: this.providerId,
      model: this.model,
      text: interaction.output_text ?? ""
    };
  }
}

export function createGeminiProvider(): GeminiProvider | null {
  if (!config.geminiApiKey || !config.geminiModel) return null;
  return new GeminiProvider(config.geminiApiKey, config.geminiModel);
}
