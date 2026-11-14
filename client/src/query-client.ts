// Shared TanStack Query client — Netlify port of the space SDK's
// `spaceQueryClient` (same conservative defaults).
//
// Deliberately NOT stock TanStack defaults (retry: 3, staleTime: 0,
// refetchOnWindowFocus: true): a saturated backend turns one overloaded
// client into a retry storm. Instead:
//   - queries retry only retryable action failures (5xx / 429, via
//     ActionError.retrySafe), at most 3 times, with exponential backoff
//     + full jitter, honoring the server's Retry-After as a floor
//   - staleTime 30s, no refetch on window focus
//   - a mutation with no onError/onSettled of its own shows its failure
//     as a short notice at the bottom of the page, so a save with no
//     handler is never silent

import { MutationCache, QueryClient } from "@tanstack/react-query";
import { ActionError } from "./api";

export const MAX_ACTION_RETRIES = 3;

function shouldRetryAction(failureCount: number, error: unknown): boolean {
  return error instanceof ActionError && error.retrySafe && failureCount < MAX_ACTION_RETRIES;
}

function actionRetryDelay(failureCount: number, error: unknown): number {
  const retryAfterMs =
    error instanceof ActionError && error.retryAfterMs ? error.retryAfterMs : 0;
  // Exponential backoff with full jitter.
  const backoff = Math.min(30_000, 1000 * 2 ** failureCount);
  return Math.max(retryAfterMs, Math.random() * backoff);
}

function showFailureNotice(error: unknown): void {
  try {
    if (typeof document === "undefined") return;
    const existing = document.querySelector("[data-noor-failure-notice]");
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.setAttribute("data-noor-failure-notice", "");
    el.setAttribute("role", "alert");
    el.style.cssText =
      "position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom, 0px));" +
      "transform:translateX(-50%);z-index:100;max-width:calc(100vw - 32px);" +
      "background:#3a1d12;color:#f3ecd9;border:1px solid #e07856;border-radius:999px;" +
      "padding:10px 16px;font-size:14px;box-shadow:0 4px 24px rgba(0,0,0,.4);";
    el.textContent = error instanceof Error ? error.message : "Something went wrong. Please try again.";
    document.body.appendChild(el);
    window.setTimeout(() => el.remove(), 6000);
  } catch {
    // Notice is best-effort; never break the app.
  }
}

export const spaceQueryClient = new QueryClient({
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (mutation.options.onError === undefined && mutation.options.onSettled === undefined) {
        showFailureNotice(error);
      }
    },
  }),
  defaultOptions: {
    queries: {
      retry: shouldRetryAction,
      retryDelay: actionRetryDelay,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});
