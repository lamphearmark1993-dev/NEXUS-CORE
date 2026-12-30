import { createHash } from "node:crypto";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

const forbiddenKey = /(authorization|access.?token|refresh.?token|secret|password|api.?key|credential|cookie|private.?key)/i;
const unsafeObjectKey = /^(?:__proto__|prototype|constructor)$/i;

function normalize(value: unknown, depth = 0): JsonValue {
  if (depth > 10) throw new Error("Approval summary nesting exceeds the allowed depth");
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map((entry) => normalize(entry, depth + 1));
  if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const result: Record<string, JsonValue> = Object.create(null) as Record<string, JsonValue>;
    for (const [key, entry] of Object.entries(value)) {
      if (forbiddenKey.test(key) || unsafeObjectKey.test(key)) throw new Error("Approval summary contains a prohibited sensitive or unsafe field");
      result[key] = normalize(entry, depth + 1);
    }
    return result;
  }
  throw new Error("Approval summary must contain only plain JSON values");
}

function stable(value: JsonValue): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function normalizeApprovalSummary(value: unknown): Record<string, JsonValue> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Approval summary must be a JSON object");
  }
  const normalized = normalize(value);
  const encoded = stable(normalized);
  if (Buffer.byteLength(encoded, "utf8") > 8_192) {
    throw new Error("Approval summary exceeds 8 KB");
  }
  return normalized as Record<string, JsonValue>;
}

export function digestApprovalAction(projectId: string, actionType: string, summary: Record<string, JsonValue>): string {
  return createHash("sha256")
    .update(stable({ projectId, actionType, actionSummary: summary }))
    .digest("hex");
}

export function digestApprovalRequest(projectId: string, actionType: string, summary: Record<string, JsonValue>, expiresAt: string): string {
  return createHash("sha256")
    .update(stable({ projectId, actionType, actionSummary: summary, expiresAt }))
    .digest("hex");
}
