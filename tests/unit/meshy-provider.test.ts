import { describe, expect, it, vi } from "vitest";
import { MeshyApiError, MeshyClient } from "../../src/creative/providers/meshy.js";

describe("Meshy API v2 adapter", () => {
  it("submits a bounded text-to-3D request using the v2 endpoint", async () => {
    let requestUrl = "";
    let requestInit: RequestInit | undefined;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      requestUrl = String(input);
      requestInit = init;
      return new Response(JSON.stringify({ id: "task_12345678", status: "PENDING" }), {
        status: 202,
        headers: { "content-type": "application/json" }
      });
    }) as unknown as typeof fetch;
    const client = new MeshyClient("server-only-test-key", fetchMock);
    const result = await client.createTextTo3D({ prompt: "A stylized oak tree" });
    expect(result).toEqual({ taskId: "task_12345678", status: "PENDING" });
    expect(requestUrl).toBe("https://api.meshy.ai/openapi/v2/text-to-3d");
    expect(requestInit?.method).toBe("POST");
    expect((requestInit?.headers as Record<string, string>).authorization).toBe("Bearer server-only-test-key");
    const payload = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
    expect(payload.ai_model).toBe("meshy-7.5");
    expect(payload.texture_model).toBe("meshy-7");
    expect(payload.target_formats).toEqual(["glb", "fbx"]);
    expect(payload).not.toHaveProperty("mode");
  });

  it("omits texture-only settings for an untextured mesh", async () => {
    let requestInit: RequestInit | undefined;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      requestInit = init;
      return new Response(JSON.stringify({ id: "task_12345678", status: "PENDING" }), { status: 202 });
    }) as unknown as typeof fetch;
    await new MeshyClient("key", fetchMock).createTextTo3D({
      prompt: "Low-poly stone",
      shouldTexture: false
    });
    const payload = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
    expect(payload.should_texture).toBe(false);
    expect(payload).not.toHaveProperty("texture_model");
  });

  it("validates task IDs and normalizes task status", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      id: "task_12345678",
      status: "SUCCEEDED",
      progress: 100,
      output: { model_urls: { glb: "https://assets.example/model.glb" } }
    }), { status: 200 })) as unknown as typeof fetch;
    const client = new MeshyClient("key", fetchMock);
    await expect(client.getTask("../unsafe")).rejects.toThrow(/task ID/i);
    const result = await client.getTask("task_12345678");
    expect(result.status).toBe("SUCCEEDED");
    expect(result.output?.model_urls?.glb).toContain("model.glb");
  });

  it("does not leak provider response bodies in errors", async () => {
    const fetchMock = vi.fn(async () => new Response("secret provider diagnostics", { status: 429, headers: { "retry-after": "5" } })) as unknown as typeof fetch;
    const client = new MeshyClient("key", fetchMock);
    try {
      await client.createTextTo3D({ prompt: "A tree" });
      throw new Error("Expected provider call to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(MeshyApiError);
      expect((error as MeshyApiError).message).toBe("Meshy rate limit reached");
      expect((error as MeshyApiError).retryAfterSeconds).toBe(5);
      expect((error as Error).message).not.toContain("secret provider diagnostics");
    }
  });

  it("rejects oversized prompts before making a provider request", async () => {
    const fetchMock = vi.fn() as unknown as typeof fetch;
    const client = new MeshyClient("key", fetchMock);
    await expect(client.createTextTo3D({ prompt: "x".repeat(801) })).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
