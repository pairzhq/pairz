/**
 * `GET /google`: the client id the page's Google button is for (the first,
 * when there are several), asked while Google's script loads. Anyone may
 * ask it, and browsers keep it five minutes. Off (404) without a client id.
 */
import type { Route } from "../../../runtime/mod.ts";
import { json, on } from "../lib/web.ts";
import { settingsOf } from "../lib/settings.ts";

const googleClientRoute: Route = (request, { runtime }) => {
  if (!on(runtime)) return json({ error: "Not found" }, 404);
  if (request.method !== "GET" && request.method !== "HEAD") {
    return json({ error: "Only GET" }, 405);
  }
  const clientId = [settingsOf({ resources: runtime.describe().resources }).clientId].flat()[0];
  return new Response(JSON.stringify({ clientId }), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=300" },
  });
};

export default googleClientRoute;
