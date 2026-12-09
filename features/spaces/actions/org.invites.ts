/**
 * `org.invites`: the org's invitations waiting to be accepted, for its owners
 * and admins.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { directoryOf, runs } from "../lib/org.ts";

export default defineAction({
  description: "The org's invitations waiting to be accepted",
  allow: people,
  run: async (ctx, _: Record<string, never>) => {
    await runs(ctx);
    return { invites: await directoryOf(ctx).invites() };
  },
});
