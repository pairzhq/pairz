/**
 * `account.connect`: starts connecting one of the person's accounts. It
 * answers the address to sign in at and, for a provider that sends people
 * to an address the app can't serve, where they'll land (`paste`), to paste
 * back with `account.complete`; any other sends them back to the app's
 * callback (`origin`: the page's, unless the app sets `accounts.url`).
 * Unrecorded: its answer carries the sign-in's state, which stays out of
 * the log.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { start } from "../lib/flow.ts";

export default defineAction({
  description: "Starts connecting one of your accounts: where to sign in",
  record: false,
  allow: inPerson,
  run: (ctx, input: { provider: string; origin?: string }) =>
    start(ctx, input.provider, input.origin),
});
