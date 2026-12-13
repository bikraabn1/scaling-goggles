import dns from "node:dns";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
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
    idle_timeout: 60,
    connect_timeout: 10,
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

export const db = drizzle(client, { schema });
