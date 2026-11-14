// Drizzle Kit config — Postgres migrations for Noor e Islam.
//
// `drizzle-kit generate` reads ./server/src/schema.ts and writes SQL
// migrations into ./drizzle (committed in this tree). `drizzle-kit
// migrate` applies them to DATABASE_URL. Generate needs no database
// connection; migrate needs DATABASE_URL set (Netlify build env).
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./server/src/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://localhost:5432/noor",
  },
});
