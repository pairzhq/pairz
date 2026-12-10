/**
 * `org.uninvite`: an invitation to the org taken back, by its owners and
 * admins.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { directoryOf, runs } from "../lib/org.ts";

export default defineAction({
  description: "Takes back an invitation to the org",
  allow: inPerson,
  run: async (ctx, input: { email: string }) => {
    await runs(ctx);
    await directoryOf(ctx).cancel(input.email.toLowerCase());
    return {};
  },
});
