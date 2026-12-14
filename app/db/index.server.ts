import { AsyncLocalStorage } from "node:async_hooks";
import dns from "node:dns";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { logServerError } from "~/lib/error.server";
import * as schema from "./schema";

try {
  dns.setDefaultResultOrder?.("ipv4first");
} catch {
  // Ignored on runtimes without mutable DNS ordering (e.g. Cloudflare Workers)
}

type DrizzleDb = ReturnType<typeof drizzle<typeof schema>>;

const isCloudflareWorkers =
  typeof navigator !== "undefined" &&
  navigator.userAgent === "Cloudflare-Workers";

const workerDbStorage = new AsyncLocalStorage<DrizzleDb>();

declare global {
  var __dbClient: postgres.Sql | undefined;
  var __dbDrizzle: DrizzleDb | undefined;
  var __dbWarmed: boolean | undefined;
}

function validateAndGetDbUrl(): string {
  const rawUrl = process.env.DATABASE_URL?.trim();
  if (!rawUrl) {
    throw new Error("DATABASE_URL is not configured in environment variables");
  }

  try {
    const parsed = new URL(rawUrl);
    if (
      isCloudflareWorkers &&
      /^db\.[a-z0-9]+\.supabase\.co$/i.test(parsed.hostname)
    ) {
      console.error(
        `[DBConfig] Direct Supabase host (${parsed.hostname}) is IPv6-only and unsupported on Cloudflare Workers; switch DATABASE_URL to *.pooler.supabase.com:6543.`
      );
    }
  } catch {
    // Let postgres-js report malformed URL errors safely via logServerError
  }

  return rawUrl;
}

function getNodeDb(): DrizzleDb {
  if (global.__dbDrizzle) {
    return global.__dbDrizzle;
  }

  const connectionString = process.env.DATABASE_URL || "";
  if (!connectionString) {
    console.warn("DATABASE_URL is not set. Database operations will fail.");
  }

  const client =
    global.__dbClient ||
    postgres(connectionString, {
      prepare: false, // Required for Supabase transaction pooler (port 6543)
      max: 4,
      idle_timeout: 20, // Recycle idle sockets before Supavisor drops them
      max_lifetime: 60 * 5,
      connect_timeout: 30,
    });

  const instance = drizzle(client, { schema });

  if (process.env.NODE_ENV !== "production") {
    global.__dbClient = client;
    global.__dbDrizzle = instance;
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

  return instance;
}

function getActiveDb(): DrizzleDb {
  const scoped = workerDbStorage.getStore();
  if (scoped) {
    return scoped;
  }
  if (isCloudflareWorkers) {
    const url = validateAndGetDbUrl();
    const sql = postgres(url, {
      prepare: false,
      fetch_types: false,
      max: 1,
      connect_timeout: 15,
    });
    return drizzle(sql, { schema });
  }
  return getNodeDb();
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

async function runWithWorkerDb<T>(fn: () => Promise<T>): Promise<T> {
  const url = validateAndGetDbUrl();
  const sql = postgres(url, {
    prepare: false,
    fetch_types: false,
    max: 1,
    connect_timeout: 15,
  });
  const scopedDb = drizzle(sql, { schema });
  try {
    return await workerDbStorage.run(scopedDb, fn);
  } finally {
    sql.end({ timeout: 1 }).catch(() => {});
  }
}

export async function withDbRetry<T>(
  scope: string,
  fn: () => Promise<T>
): Promise<T> {
  const execute = isCloudflareWorkers ? () => runWithWorkerDb(fn) : fn;
  try {
    return await execute();
  } catch (err) {
    if (!isTransientDbError(err)) {
      throw err;
    }
    logServerError(`${scope}:retry`, err);
    return await execute();
  }
}

export const db: DrizzleDb = new Proxy({} as DrizzleDb, {
  get(_target, prop, receiver) {
    const active = getActiveDb();
    const value = Reflect.get(active, prop, receiver);
    return typeof value === "function" ? value.bind(active) : value;
  },
});
