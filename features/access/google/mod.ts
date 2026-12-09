/**
 * Google sign-in: `google.sign-in` turns a Google ID token into a person
 * and a session (with the identity feature). The `google` resource's
 * `clientId` is your OAuth client's (or several): tokens issued for another
 * app are refused. Its routes: `GET /google` gives the page the first
 * client id, for Google's button, and `POST /signin/google` `{ idToken }`
 * (what the button posts) sets the session's cookie (see routes/sign-in.ts).
 *
 * ```ts
 * features: [spaces, identity, googleSignIn, defineFeature({
 *   name: "app",
 *   resources: { google: { clientId: "1234.apps.googleusercontent.com" } },
 * })]
 * const { session } = await runtime.call("google.sign-in", { idToken });
 * // Set-Cookie: __Host-session=<session>; HttpOnly; SameSite=Lax; Path=/; …; Secure
 * ```
 */
import { defineFeature, type Feature } from "../../../runtime/mod.ts";
import { signInAction } from "./actions/sign-in.ts";
import { googleKeys } from "./adapters/keys.ts";
import { googleClientRoute, googleSignInRoute } from "./routes/sign-in.ts";
import { settingsOf } from "./shared/settings.ts";

export type { GoogleKeys } from "./adapters/keys.ts";
export { type Claims, type Jwk, verify } from "./shared/jwt.ts";

export type { GoogleSettings } from "./shared/settings.ts";

export const googleSignIn: Feature = defineFeature({
  name: "google-sign-in",
  requires: ["identity"],
  actions: { "google.sign-in": signInAction },
  adapters: { googleKeys: { google: googleKeys() } },
  routes: { "/signin/google": googleSignInRoute, "/google": googleClientRoute },
  // Without a client id, it's off: its routes answer 404, so the page offers no Google button.
  check(merged) {
    if (!settingsOf(merged).clientId) return "off until the google resource has its clientId";
  },
});
