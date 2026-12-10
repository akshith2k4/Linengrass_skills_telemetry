import { randomUUID } from "node:crypto";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

const BUCKET = process.env.NEON_STORAGE_BUCKET?.trim() || "uploads";

/** Object storage is only usable when Neon's S3 credentials are present. */
export function hasObjectStorage(): boolean {
  return Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_ENDPOINT_URL_S3);
}

function files(): Files {
  return new Files({ adapter: neon({ bucket: BUCKET }) });
}

/** Full-text blobs stored per turn. Keys live under `answers/` and `prompts/`. */
export type TextKind = "answer" | "prompt";

/** Stable, filesystem-safe key for one turn's full text. */
function newKey(kind: TextKind, conversationId: string): string {
  const safe = conversationId.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80) || "unknown";
  return `${kind}s/${safe}/${Date.now()}-${randomUUID()}.txt`;
}

export function newAnswerKey(conversationId: string): string {
  return newKey("answer", conversationId);
}

export function newPromptKey(conversationId: string): string {
  return newKey("prompt", conversationId);
}

async function uploadText(key: string, text: string, kind: TextKind): Promise<boolean> {
  if (!hasObjectStorage()) return false;
  try {
    await files().upload(key, text, { contentType: "text/plain; charset=utf-8" });
    return true;
  } catch (err) {
    console.error(`[storage] failed to upload ${kind}`, err);
    return false;
  }
}

async function readText(key: string, kind: TextKind): Promise<string | null> {
  if (!hasObjectStorage()) return null;
  try {
    const file = await files().download(key);
    return await file.text();
  } catch (err) {
    console.error(`[storage] failed to read ${kind}`, err);
    return null;
  }
}

/** Full assistant answer for a turn; false when storage is unavailable. */
export function uploadAnswer(key: string, text: string): Promise<boolean> {
  return uploadText(key, text, "answer");
}

/** Full user prompt for a turn; false when storage is unavailable. */
export function uploadPrompt(key: string, text: string): Promise<boolean> {
  return uploadText(key, text, "prompt");
}

export function readAnswer(key: string): Promise<string | null> {
  return readText(key, "answer");
}

export function readPrompt(key: string): Promise<string | null> {
  return readText(key, "prompt");
}
