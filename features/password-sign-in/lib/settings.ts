/** Password sign-in's settings: the `passwordSignIn` resource, which the app sets. */
import type { Resources } from "../../../runtime/mod.ts";
import type { PasswordSignInSettings } from "../contract.ts";

/** How people sign in by an identifier: the `passwordSignIn` resource. */
export const passwordOf = (ctx: { resources: Resources }): PasswordSignInSettings =>
  (ctx.resources.passwordSignIn ?? {}) as PasswordSignInSettings;
