// Scheduled daily refresh for NOOR E ISLAM.
//
// Runs once a day at 23:30 UTC (04:30 PKT) and calls the backend's
// `refreshDaily` action, which recomputes and caches today's daily ayah,
// hadith, dua, Hijri date and prayer times — so the home screen stays
// fresh without any client having to be open.
//
// Declared with the `config.schedule` export (no extra dependency):
// Netlify runs this as a scheduled (background) function. If the
// REFRESH_SECRET env var is set, it is sent as the `x-refresh-secret`
// header and the backend validates it; without the secret the call is
// still accepted (the action only recomputes cached daily content).
//
// If this function is ever removed, the app falls back gracefully: the
// daily content is recomputed live on first open (getDailyContent) and
// the admin can refresh it on demand from Admin → Refresh daily now.

export const config = {
  schedule: "30 23 * * *",
};

export default async (req: Request): Promise<Response> => {
  const siteUrl =
    process.env.URL || process.env.DEPLOY_PRIME_URL || process.env.SITE_URL || "";
  if (!siteUrl) {
    console.error("refresh-daily: no site URL available (URL env var is unset)");
    return new Response(JSON.stringify({ ok: false, error: "site URL not configured" }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }
  const secret = process.env.REFRESH_SECRET || "";
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (secret) headers["x-refresh-secret"] = secret;
  try {
    const res = await fetch(`${siteUrl.replace(/\/$/, "")}/api/actions`, {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "refreshDaily", args: {} }),
      signal: AbortSignal.timeout(25_000),
    });
    const text = await res.text();
    console.log(`refresh-daily: ${res.status} ${text.slice(0, 200)}`);
    return new Response(text, {
      status: res.status,
      headers: { "content-type": "application/json" },
    });
  } catch (err) {
    console.error("refresh-daily failed:", err);
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : "refresh failed" }),
      { status: 500, headers: { "content-type": "application/json" } },
    );
  }
};
