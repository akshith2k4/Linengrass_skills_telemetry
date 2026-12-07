#!/usr/bin/env node
// Applies db/schema.sql to DATABASE_URL.
// Usage: npm run migrate            (reads .env.local / .env)
//        DATABASE_URL=... npm run migrate

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "node:process";
import pg from "pg";

if (!process.env.DATABASE_URL) {
  for (const file of [".env.local", ".env"]) {
    try {
      loadEnvFile(file);
      break;
    } catch {
      // file not present; try the next one
    }
  }
}

const connectionString = process.env.DATABASE_URL || process.argv[2];
if (!connectionString) {
  console.error("Missing DATABASE_URL. Usage: DATABASE_URL=postgres://... npm run migrate");
  process.exit(1);
}

const sslMode = (process.env.DATABASE_SSL || "").toLowerCase();
const ssl =
  sslMode === "disable" ? false : sslMode === "no-verify" ? { rejectUnauthorized: false } : undefined;

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = await readFile(path.join(here, "..", "db", "schema.sql"), "utf8");

const client = new pg.Client({ connectionString, ssl });
await client.connect();
try {
  await client.query(sql);
  console.log("✓ schema applied to", new URL(connectionString).host);
} finally {
  await client.end();
}
