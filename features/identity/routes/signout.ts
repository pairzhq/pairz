/**
 * A person's session, on the web: its cookie (`session`), which identity's
 * `who` reads, and the routes around it.
 *
 * - `signedIn` (in the contract): what a sign-in route answers once a
 *   sign-in Action made a session (Google's, dev's).
 * - `POST /signout`: the session ends (`session.end`), the browsers and
 *   tickets of whoever it was go (`runtime.disconnect`), and its cookie is
 *   cleared.
 * - `GET /me` (routes/me.ts): what the person signed in is shown as (their
 *   name and email, as a sign-in verified them), for the page: 401 for
 *   anyone else.
 */
import type { Actor, Route } from "../../../runtime/mod.ts";
import { SESSION } from "../contract.ts";
import { json } from "../lib/json.ts";

/** `POST /signout`: the session ends, whoever it was is disconnected, and its cookie goes. */
const signOut: Route = async (request, { runtime, cookies }) => {
  if (request.method !== "POST") return json({ error: "Only POST" }, 405);
  const secret = cookies.get(SESSION);
  if (secret) {
    const actor = await runtime.query<Actor | null>("credential.actor", { secret })
      .catch(() => null);
    if (actor) {
      await runtime.call("session.end", { secret }, { actor }).catch(() => {});
      runtime.disconnect(actor);
    }
  }
  cookies.clear(SESSION);
  return json({});
};

export default signOut;
