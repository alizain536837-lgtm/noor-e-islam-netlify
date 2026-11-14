// NOOR E ISLAM — shared Express app.
//
// This module creates and exports the Express app WITHOUT starting a
// listener, so it can run in two places unchanged:
//   - locally / on a plain Node server via src/local.ts (or src/index.ts)
//   - on Netlify Functions via netlify/functions/api.ts (serverless-http)
//
// API contract (do not change): the client POSTs `{action, args}` to
// `/api/actions` and receives `{data: <response>}` on success or
// `{error: <message>}` with a non-2xx status on failure — the same
// envelope the space SDK's action client used, so the browser client
// needs no changes beyond the endpoint URL. GET /health answers
// without touching the database.

import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
// Forwards async route errors to the Express error handler below. Without
// this, Express 4 drops async rejections as unhandled rejections, which in
// a serverless function means a raw runtime error instead of the app's
// JSON 500 response whenever the database is unreachable.
import "express-async-errors";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { Actions } from "./actions";
import { db } from "./db";
import type { Ctx } from "./sdk-shim";

export function createApp(): express.Express {
  const app = express();

  // Behind Netlify's proxy (and any reverse proxy): trust exactly one
  // proxy hop so req.ip is the real client IP — express-rate-limit needs
  // this to identify users, and without it it logs a validation error on
  // every request in the serverless runtime. (A single hop, not `true`,
  // so the limiter does not warn about a permissive trust-proxy setting.)
  app.set("trust proxy", 1);

  // CORS allow-list: the deployed site origin, plus any extra origins
  // from CORS_ORIGINS (comma-separated, local dev fallback). No trailing
  // slash on origins. Requests with no Origin header (curl, server-to-
  // server, Netlify health checks, the scheduled refresh function) are
  // allowed through. The app and its API live on the SAME site, so
  // same-origin calls work without any of this — the list only matters
  // for previews or custom domains.
  const allowedOrigins = new Set<string>();
  for (const raw of [
    process.env.STORE_URL,
    process.env.ADMIN_URL,
    ...(process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(",")
      : ["http://localhost:3000", "http://localhost:3001", "http://localhost:5173"]),
  ]) {
    const origin = (raw || "").trim().replace(/\/$/, "");
    if (origin) allowedOrigins.add(origin);
  }

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.has(origin)) cb(null, true);
        else cb(new Error("Origin not allowed by CORS."));
      },
    }),
  );
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  // Rate limits: generous global cap, strict cap on the action endpoint
  // (the daily refresh and the heavy Quran/Hadith fetches all flow
  // through it).
  app.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "noor-e-islam-backend" });
  });

  // Per-request action context, mirroring the space runtime's ctx.
  const makeCtx = (): Ctx => ({
    db: () => db as never,
    invalidateQueries: () => {
      // No-op on this host: the browser's React Query client
      // invalidates its own queries after each mutation.
    },
  });

  // The scheduled daily refresh (netlify/functions/refresh-daily.ts)
  // authenticates with a shared secret when one is configured. The
  // refresh only recomputes the cached daily content, but an open
  // endpoint would let anyone trigger upstream fetches at will.
  const refreshSecret = process.env.REFRESH_SECRET || "";
  const isRefreshAuthorized = (req: Request): boolean => {
    if (!refreshSecret) return true; // no secret configured: allow (dev / unset)
    return req.header("x-refresh-secret") === refreshSecret;
  };

  app.post("/api/actions", async (req, res) => {
    const actionName = typeof req.body?.action === "string" ? req.body.action : "";
    const args = req.body?.args ?? {};
    const def = (Actions as Record<string, { request: any; response: any; handler: any }>)[actionName];
    if (!def) {
      res.status(404).json({ ok: false, error: `Unknown action: ${actionName || "(missing)"}` });
      return;
    }
    if (actionName === "refreshDaily" && !isRefreshAuthorized(req)) {
      res.status(401).json({ ok: false, error: "Not authorized." });
      return;
    }
    const parsed = def.request.safeParse(args);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      res.status(400).json({ ok: false, error: first?.message ?? "Invalid request." });
      return;
    }
    const result = await def.handler(makeCtx(), parsed.data);
    const checked = def.response.safeParse(result);
    if (!checked.success) {
      console.error(`action ${actionName} returned an invalid response:`, checked.error.issues);
      res.status(500).json({ ok: false, error: "Something went wrong. Please try again." });
      return;
    }
    res.json({ data: checked.data });
  });

  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: "Not found." });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ ok: false, error: "Something went wrong. Please try again." });
  });

  return app;
}

export const app = createApp();
export default app;
