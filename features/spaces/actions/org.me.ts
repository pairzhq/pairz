/**
 * `org.me`: the caller's standing in the org: their role, whether they're
 * platform staff, and the org (in an app serving many).
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { orgRoleOf } from "../lib/reach.ts";

export default defineAction({
  description:
    "Your standing in the org: your role, whether you're platform staff, and the org (in an app " +
    "serving many)",
  // Only reads: not recorded, so reads (a query, a View) ask it too.
  record: false,
  allow: people,
  run: async (ctx, _: Record<string, never>) => ({
    role: await orgRoleOf(ctx.actor!, ctx.as()) ?? null,
    staff: ctx.actor?.staff === true,
    ...(ctx.resources.org
      ? { org: ctx.resources.org as { id: string; name: string; kind: string } }
      : {}),
  }),
});
