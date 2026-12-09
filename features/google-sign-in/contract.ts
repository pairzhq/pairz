/**
 * The google-sign-in feature's contract: what apps and other features may
 * import: its settings (the `google` resource), the `googleKeys` port's
 * shape (for an offline host's own keys), and how an ID token is checked
 * (`verify`). They reach the rest by name: `google.sign-in`.
 */
export type { GoogleKeys } from "./lib/keys.ts";
export { type Claims, type Jwk, verify } from "./lib/jwt.ts";
export type { GoogleSettings } from "./lib/settings.ts";
