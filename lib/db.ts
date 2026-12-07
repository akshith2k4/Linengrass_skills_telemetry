import { Pool } from "pg";

// Reuse one pool across hot reloads and serverless invocations.
const globalForPg = globalThis as unknown as { __lgTelemetryPool?: Pool };

function sslConfig(): false | { rejectUnauthorized: boolean } | undefined {
  const mode = process.env.DATABASE_SSL?.trim().toLowerCase();
  if (mode === "disable") return false;
  if (mode === "no-verify") return { rejectUnauthorized: false };
  // undefined lets pg honor sslmode=... from the connection string.
  return undefined;
}

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  if (!globalForPg.__lgTelemetryPool) {
    globalForPg.__lgTelemetryPool = new Pool({
      connectionString,
      ssl: sslConfig(),
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  }
  return globalForPg.__lgTelemetryPool;
}
