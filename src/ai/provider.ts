export interface TextGenerationRequest {
  input: string;
  systemInstruction?: string;
  maxOutputTokens?: number;
}

export interface TextGenerationResult {
  provider: string;
  model: string;
  text: string;
}

export interface AIProvider {
  readonly providerId: string;
  generateText(request: TextGenerationRequest): Promise<TextGenerationResult>;
}
