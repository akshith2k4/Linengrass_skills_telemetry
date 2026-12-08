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

/** Stable, filesystem-safe key for one turn's full assistant answer. */
export function newAnswerKey(conversationId: string): string {
  const safe = conversationId.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80) || "unknown";
  return `answers/${safe}/${Date.now()}-${randomUUID()}.txt`;
}

export async function uploadAnswer(key: string, text: string): Promise<boolean> {
  if (!hasObjectStorage()) return false;
  try {
    await files().upload(key, text, { contentType: "text/plain; charset=utf-8" });
    return true;
  } catch (err) {
    console.error("[storage] failed to upload answer", err);
    return false;
  }
}

export async function readAnswer(key: string): Promise<string | null> {
  if (!hasObjectStorage()) return null;
  try {
    const file = await files().download(key);
    return await file.text();
  } catch (err) {
    console.error("[storage] failed to read answer", err);
    return null;
  }
}
