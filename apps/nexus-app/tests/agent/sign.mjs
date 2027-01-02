import { createHash, createHmac, randomBytes } from "node:crypto";
import { AGENT_SECRET } from "./helpers.mjs";
export const signHeader = (method, target, body = "", secret = AGENT_SECRET, ts = Math.floor(Date.now() / 1000), nonce = randomBytes(12).toString("hex")) => {
  const msg = ["v1", String(ts), nonce, method, target, createHash("sha256").update(body).digest("hex")].join("\n");
  return `Bearer v1.${ts}.${nonce}.${createHmac("sha256", secret).update(msg).digest("hex")}`;
};
