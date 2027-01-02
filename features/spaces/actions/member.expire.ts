/**
 * `member.expire` `{ space, member, until }`: a membership's end come (its
 * timer's call): it goes, if it still ends then (set again since, it stays
 * as set). The system's alone.
 */
import { defineAction } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Ends a membership whose time is up",
  run: async (ctx, input: {
    // Where it is: a space, or a document shared on its own (`note:n1`).
    space: string;
    // Who, as a member: `person:ana`, `public`.
    member: string;
    until: string;
  }) => {
    const ended = await ctx.as().db.collection("member").deleteOne({
      _id: `${input.space}|${input.member}`,
      until: input.until,
    });
    return { ended: ended.deletedCount > 0 };
  },
});
