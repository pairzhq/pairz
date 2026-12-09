/** How the app sends email: the `email` resource, which the app sets. */
import type { Resources } from "../../../runtime/mod.ts";
import type { EmailSettings } from "../contract.ts";

/** How the app sends email: the `email` resource. */
export const emailOf = (ctx: { resources: Resources }): EmailSettings =>
  (ctx.resources.email ?? {}) as EmailSettings;
