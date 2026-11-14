// Typed RPC client — Netlify port of the space SDK's action client.
//
// The live app used `createActionClient` from `@hatch/space-sdk/client`,
// which POSTs `{action, args}` to `./actions` and unwraps `{data}`.
// This adapter does exactly the same against the Netlify backend, with
// the same typed surface, so no view needs to change:
//
//   - `api.<action>(args)` returns a Promise of the typed response
//   - the endpoint is the RELATIVE path `/api/actions` — the app and its
//     API live on the same Netlify site, so no VITE_API_URL is needed
//   - success bodies are `{data: ...}`; failures are `{error: ...}`
//     with a non-2xx status and throw an `ActionError` carrying the
//     HTTP status and a `retrySafe` flag (5xx / 429 = retryable, 4xx =
//     permanent), which the QueryClient's retry policy uses
//   - `ApiRequest` / `ApiResponse` keep their exact SDK signatures, so
//     `ApiResponse<typeof api, "getPreferences">` etc. still type-check
//
// `import type { Actions }` is type-only by design: the client bundle
// never pulls in any server runtime.

import type { Actions } from "../../server/src/actions";
import type { input as ZodInput, ZodType } from "zod";
import { z } from "zod";

/** Error thrown by an `api.*` call when the backend answers non-OK. */
export class ActionError extends Error {
  readonly status: number;
  /** True when the call is safe to retry (server error / rate limit). */
  readonly retrySafe: boolean;
  /** Server `Retry-After` in ms, when the backend sent one. */
  readonly retryAfterMs?: number | undefined;

  constructor(
    message: string,
    status: number,
    retrySafe = false,
    retryAfterMs?: number,
  ) {
    super(message);
    this.name = "ActionError";
    this.status = status;
    this.retrySafe = retrySafe;
    this.retryAfterMs = retryAfterMs;
  }
}

/** Relative action endpoint — same site, no env var needed. */
const ENDPOINT = "/api/actions";

async function callAction(name: string, args: unknown): Promise<unknown> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: name, args: args ?? {} }),
  });
  const retryAfter = response.headers.get("retry-after");
  const retryAfterMs = retryAfter
    ? Number(retryAfter) * 1000
    : undefined;
  let body: any = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const msg =
      body && typeof body === "object" && body.error
        ? String(body.error)
        : `action ${name} failed (${response.status})`;
    throw new ActionError(
      msg,
      response.status,
      response.status >= 500 || response.status === 429,
      retryAfterMs,
    );
  }
  if (body && typeof body === "object" && "error" in body && body.error) {
    throw new ActionError(`action ${name} error: ${String(body.error)}`, response.status);
  }
  return body?.data;
}

type ClientActionShape = {
  request: ZodType;
  response: ZodType;
};

export type ActionClient<A extends Record<string, ClientActionShape>> = {
  [K in keyof A]: (args: ZodInput<A[K]["request"]>) => Promise<z.infer<A[K]["response"]>>;
};

/**
 * Request shape for an action on a typed action client, by name.
 *
 *     import { api } from "./api";
 *     type Filter = ApiRequest<typeof api, "listArticles">;
 */
export type ApiRequest<
  C extends Record<string, (args: never) => Promise<unknown>>,
  K extends keyof C,
> = Parameters<C[K]>[0];

/**
 * Response shape for an action on a typed action client, by name.
 *
 *     import { api } from "./api";
 *     type Article = ApiResponse<typeof api, "listArticles">["articles"][number];
 */
export type ApiResponse<
  C extends Record<string, (args: never) => Promise<unknown>>,
  K extends keyof C,
> = Awaited<ReturnType<C[K]>>;

export const api = new Proxy(
  {},
  {
    get(_target, name) {
      // Symbol keys and promise-protocol property names must NOT resolve
      // to a phantom action: if `then` returned a function, any accidental
      // `await client` would fire a POST to a non-existent action "then".
      if (typeof name !== "string") return undefined;
      if (name === "then" || name === "catch" || name === "finally") return undefined;
      return (args: unknown) => callAction(name, args);
    },
  },
) as unknown as ActionClient<typeof Actions>;
