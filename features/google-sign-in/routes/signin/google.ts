/**
 * `POST /signin/google`: Google's button posts its ID token here
 * (`{ idToken }`), which signs in (`google.sign-in`) and sets the session's
 * cookie. Off (404) without a client id.
 */
import { jsonOf, type Route } from "../../../../runtime/mod.ts";
import { signedIn } from "../../../identity/contract.ts";
import { json, on } from "../../lib/web.ts";

const googleSignInRoute: Route = async (request, { runtime, cookies }) => {
  if (!on(runtime)) return json({ error: "Not found" }, 404);
  if (request.method !== "POST") return json({ error: "Only POST" }, 405);
  const asked = await jsonOf(request);
  if (!asked) return json({ error: "Send a JSON object, of 16 KiB at most" }, 400);
  const { idToken } = asked;
  if (typeof idToken !== "string" || !idToken) return json({ error: "Send { idToken }" }, 400);
  return signedIn(cookies, await runtime.call("google.sign-in", { idToken }));
};

export default googleSignInRoute;
