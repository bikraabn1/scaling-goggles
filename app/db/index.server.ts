import dns from "node:dns";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { logServerError } from "~/lib/error.server";
import * as schema from "./schema";

dns.setDefaultResultOrder("ipv4first");

declare global {
  var __dbClient: postgres.Sql | undefined;
  var __dbWarmed: boolean | undefined;
}

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.warn("DATABASE_URL is not set. Database operations will fail.");
}

const client =
  global.__dbClient ||
  postgres(connectionString || "", {
    prepare: false, // Required for Supabase transaction pooler (port 6543)
    max: 4,
    idle_timeout: 20, // Recycle idle sockets before Supavisor drops them
    max_lifetime: 60 * 5,
    connect_timeout: 30,
  });

if (process.env.NODE_ENV !== "production") {
  global.__dbClient = client;
}

if (
  connectionString &&
  !connectionString.includes(":54399") &&
  !process.env.VITEST &&
  !global.__dbWarmed
) {
  global.__dbWarmed = true;
  Promise.all([client`select 1`, client`select 1`]).catch(() => {});
}

const TRANSIENT_DB_CODES = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE",
  "CONNECT_TIMEOUT",
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "57P01",
  "08006",
  "08003",
]);

function isTransientDbError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as Record<string, unknown>;
  const code = typeof record.code === "string" ? record.code : undefined;
  if (code && TRANSIENT_DB_CODES.has(code)) return true;

  if (record.cause && typeof record.cause === "object") {
    const cause = record.cause as Record<string, unknown>;
    const causeCode = typeof cause.code === "string" ? cause.code : undefined;
    if (causeCode && TRANSIENT_DB_CODES.has(causeCode)) return true;
  }

  return false;
}

export async function withDbRetry<T>(
  scope: string,
  fn: () => Promise<T>
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (!isTransientDbError(err)) {
      throw err;
    }
    logServerError(`${scope}:retry`, err);
    return await fn();
  }
}

export const db = drizzle(client, { schema });
