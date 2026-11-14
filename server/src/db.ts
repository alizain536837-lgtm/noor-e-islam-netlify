// Postgres connection for Noor e Islam (Neon free tier in production).
//
// A single shared `pg` pool with max 1 connection: Netlify Functions are
// short-lived and concurrent invocations each get their own container, so
// a small pool keeps the Neon free-tier connection budget safe. The pool
// is created lazily at module load but only connects on first query —
// without DATABASE_URL the app still boots and /health still answers;
// database-backed actions fail with a clean JSON 500 instead.
//
// `db` is the Drizzle client the action handlers receive via ctx.db().

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Serverless-safe: one connection per function container.
  max: 1,
});

export const db = drizzle(pool, { schema });
