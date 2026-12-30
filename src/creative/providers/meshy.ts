import { z } from "zod";

const taskCreateResponseSchema = z.object({
  id: z.string().min(1),
  status: z.string(),
  result: z.string().optional()
}).passthrough();

const taskResultSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["PENDING", "IN_PROGRESS", "SUCCEEDED", "FAILED", "CANCELED"]),
  progress: z.number().min(0).max(100).optional(),
  output: z.object({
    model_urls: z.record(z.string()).optional(),
    thumbnail_url: z.string().url().optional(),
    texture_urls: z.record(z.string()).optional()
  }).passthrough().nullable().optional(),
  task_error: z.object({
    message: z.string().optional(),
    code: z.string().optional()
  }).nullable().optional(),
  expires_at: z.string().optional()
}).passthrough();

const textTo3DInputSchema = z.object({
  prompt: z.string().trim().min(1).max(800),
  aiModel: z.enum(["meshy-7.5", "meshy-7.1", "meshy-t2.5", "meshy-t3-preview"]).default("meshy-7.5"),
  shouldTexture: z.boolean().default(true),
  textureModel: z.enum(["meshy-7", "meshy-n1", "meshy-6-lite"]).default("meshy-7"),
  enablePbr: z.boolean().default(true),
  textureResolution: z.enum(["2k", "4k", "8k"]).default("2k"),
  targetFormats: z.array(z.enum(["glb", "obj", "fbx", "stl", "usdz", "3mf"])).min(1).max(6).default(["glb", "fbx"])
}).strict();

export type MeshyTextTo3DInput = z.input<typeof textTo3DInputSchema>;

export interface MeshyTask {
  id: string;
  status: "PENDING" | "IN_PROGRESS" | "SUCCEEDED" | "FAILED" | "CANCELED";
  progress?: number;
  output?: {
    model_urls?: Record<string, string>;
    thumbnail_url?: string;
    texture_urls?: Record<string, string>;
  } | null;
  task_error?: { message?: string; code?: string } | null;
  expires_at?: string;
}

export class MeshyApiError extends Error {
  constructor(message: string, readonly statusCode: number, readonly retryAfterSeconds?: number) {
    super(message);
    this.name = "MeshyApiError";
  }
}

/** Server-side Meshy API v2 client. Calls occur only when explicitly invoked by a worker. */
export class MeshyClient {
  private readonly baseUrl = "https://api.meshy.ai/openapi/v2";

  constructor(private readonly apiKey: string, private readonly fetchImpl: typeof fetch = fetch) {
    if (!apiKey.trim()) throw new Error("Meshy API key is required");
  }

  async createTextTo3D(input: MeshyTextTo3DInput): Promise<{ taskId: string; status: string }> {
    const parsed = textTo3DInputSchema.parse(input);
    const payload: Record<string, unknown> = {
      prompt: parsed.prompt,
      ai_model: parsed.aiModel,
      should_texture: parsed.shouldTexture,
      target_formats: parsed.targetFormats
    };
    if (parsed.shouldTexture) {
      payload.texture_model = parsed.textureModel;
      payload.enable_pbr = parsed.enablePbr;
      payload.texture_resolution = parsed.textureResolution;
    }

    const response = await this.fetchImpl(this.baseUrl + "/text-to-3d", {
      method: "POST",
      headers: { authorization: "Bearer " + this.apiKey, "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000)
    });
    if (!response.ok) throw await this.toApiError(response);
    const task = taskCreateResponseSchema.parse(await response.json());
    return { taskId: task.id, status: task.status };
  }

  async getTask(taskId: string): Promise<MeshyTask> {
    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(taskId)) throw new Error("Invalid Meshy task ID");
    const response = await this.fetchImpl(this.baseUrl + "/tasks/" + encodeURIComponent(taskId), {
      method: "GET",
      headers: { authorization: "Bearer " + this.apiKey },
      signal: AbortSignal.timeout(15_000)
    });
    if (!response.ok) throw await this.toApiError(response);
    return taskResultSchema.parse(await response.json()) as MeshyTask;
  }

  private async toApiError(response: Response): Promise<MeshyApiError> {
    const retryHeader = response.headers.get("retry-after");
    const retryAfterSeconds = retryHeader && /^\d+$/.test(retryHeader) ? Number(retryHeader) : undefined;
    const message = response.status === 429
      ? "Meshy rate limit reached"
      : response.status === 402
        ? "Meshy account requires credits or an eligible API plan"
        : response.status === 401
          ? "Meshy authentication failed"
          : "Meshy request failed with HTTP " + response.status;
    return new MeshyApiError(message, response.status, retryAfterSeconds);
  }
}

export const MESHY_TEXT_TO_3D_CAPABILITIES = Object.freeze([
  "text_to_3d", "image_to_3d", "multi_image_to_3d", "texturing",
  "remesh", "uv_unwrap", "rigging", "animation", "task_polling"
] as const);
