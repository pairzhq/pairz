/**
 * `GET /join/<partner>`: a partner's link. It remembers whose link it was (a
 * cookie: see ../partners.ts) and goes to the app's own front page, `/`: the
 * sign-in page, for someone signed in nowhere. It never goes anywhere else,
 * whatever the address asks. A name that's nobody's, or whose link ended,
 * goes there too, with nothing said and nothing remembered (one remembered
 * from another link stays).
 *
 * Only a browser going there is remembered: a picture or a frame on another
 * site that points at the link brings nobody. (`SameSite=Lax` has browsers
 * refuse the cookie there too.) A name that can't be a partner's never
 * reaches the store.
 */
import type { Route } from "pairz";
import { json, navigating } from "../http.ts";
import { partnerName, remember } from "../partners.ts";

export const joinRoute: Route = async (request, { runtime, params, cookies }) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return json({ error: "Only GET" }, 405);
  }
  const partner = navigating(request) ? partnerName(params["0"].replace(/\/$/, "")) : undefined;
  if (partner && await runtime.query<boolean>("partner.joinable", { partner })) {
    remember(cookies, partner);
  }
  return new Response(null, {
    status: 302,
    headers: { location: "/", "cache-control": "no-store" },
  });
};
