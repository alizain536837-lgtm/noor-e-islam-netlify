// Netlify Function wrapper for the NOOR E ISLAM Express app.
//
// Netlify serves this function at /.netlify/functions/api, and netlify.toml
// redirects /api/* -> /.netlify/functions/api/:splat, so the same request
// can arrive with either path prefix. Express is mounted expecting
// /health and /api/..., so the /.netlify/functions/api prefix is stripped
// defensively before the request reaches Express. Both of these work:
//   GET /.netlify/functions/api/health
//   GET /api/health            (redirected by netlify.toml)
//
// serverless-http converts the Netlify (API Gateway-style) event into a
// Node req/res pair for Express.

import serverless from "serverless-http";
import { app } from "../../server/src/app";

const serverlessHandler = serverless(app);

const FUNCTION_PREFIX = "/.netlify/functions/api";

export const handler = async (event: any, context: any) => {
  // Strip the function path prefix if Netlify delivered it, so Express
  // sees the original path (/health, /api/...).
  let requestPath: string = typeof event?.path === "string" ? event.path : "/";
  if (requestPath === FUNCTION_PREFIX) {
    requestPath = "/";
  } else if (requestPath.startsWith(`${FUNCTION_PREFIX}/`)) {
    requestPath = requestPath.slice(FUNCTION_PREFIX.length);
  }
  const normalizedEvent = { ...event, path: requestPath };
  return serverlessHandler(normalizedEvent, context);
};

export default handler;
