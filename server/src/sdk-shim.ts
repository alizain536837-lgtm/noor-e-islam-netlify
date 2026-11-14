// Minimal local replacement for the `@hatch/space-sdk` server surface
// that NOOR E ISLAM's actions.ts was written against.
//
// The live app runs inside the Muse space runtime, where `defineAction`
// registers an action with the worker and `ctx.db()` hands out the
// space's Drizzle SQLite database. This deploy tree runs the same action
// code on plain Node + Express + Postgres, so the shim below provides
// exactly the pieces actions.ts uses — nothing more:
//
//   - `z` — zod, re-exported (the action schemas are zod v4)
//   - `defineAction(spec)` — returns the spec unchanged; the Express
//     dispatcher in app.ts reads `.request` / `.response` / `.handler`
//     off it at runtime
//   - `Ctx` — per-request context: `db()` returns the shared Drizzle
//     Postgres client, `invalidateQueries()` is a no-op here (the
//     React Query client on the browser invalidates its own queries
//     after each mutation, as the views already do)
//   - `ActionsModule` — the record type the Actions object satisfies
//
// No behavior of actions.ts changes: every action name, request shape,
// response shape and handler body is preserved 1:1.

import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { z } from "zod";

export { z };

export interface Ctx {
  /** Drizzle Postgres client. The generic parameter mirrors the SDK's
   *  `ctx.db<typeof schema>()` call shape (the type argument is accepted
   *  for compatibility but the client is intentionally untyped); the
   *  returned client is typed loosely so every existing query in
   *  actions.ts compiles. */
  db<_S = unknown>(): NodePgDatabase<any>;
  /** No-op on this host: client-side React Query invalidation (already
   *  wired in the views) covers refetching after mutations. */
  invalidateQueries(): void;
}

export interface ActionDefinition<
  Req extends z.ZodType = z.ZodType,
  Res extends z.ZodType = z.ZodType,
> {
  description: string;
  request: Req;
  response: Res;
  handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>>;
}

export function defineAction<
  Req extends z.ZodType,
  Res extends z.ZodType,
>(spec: ActionDefinition<Req, Res>): ActionDefinition<Req, Res> {
  return spec;
}

/** The shape every actions module must satisfy (same variance dodge as
 *  the SDK: collapse the generics, then re-attach a loose handler). */
export type ActionsModule = Record<
  string,
  Omit<ActionDefinition<any, any>, "handler"> & {
    handler: (ctx: Ctx, args: any) => Promise<any>;
  }
>;
