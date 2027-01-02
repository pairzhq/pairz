/**
 * `member.remove`: someone taken out of a space, by those who manage it (see
 * `member.set`). A space keeps a manager.
 */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import { keepsAManager } from "../lib/managers.ts";
import { memberKey, ORG } from "../lib/reach.ts";
import { endAt, manages, membershipOf, type Who } from "../lib/members.ts";

export default defineAction({
  description: "Removes someone from a space",
  allow: inPerson,
  atomic: true,
  run: async (ctx, input: { space: string; member: Who; on?: string }) => {
    if (input.space === ORG) throw forbidden("People leave the org with org.remove.");
    const place = await manages(ctx, input.space, input.on);
    const key = memberKey(input.member);
    if (!input.on) await keepsAManager(ctx, input.space, key);
    const before = await membershipOf(ctx, place, key);
    await ctx.as().db.collection("member").deleteOne({ _id: `${place}|${key}` });
    await endAt(ctx, place, key, undefined, before);
  },
});
