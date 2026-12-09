/** `request.grant`: a space's managers let in whoever a request to join it is for. */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { joinable } from "../lib/personal.ts";
import { seat } from "../lib/seat.ts";
import { decide } from "../lib/requests.ts";

export default defineAction({
  description: "Lets in whoever a request is for, with a role (viewer by default)",
  allow: inPerson,
  run: async (ctx, input: { id: string; role?: string }) => {
    const found = await decide(ctx, input.id);
    joinable(await ctx.as().db.collection("space").findOne({ _id: found.space }), found.member);
    await seat(ctx, found.space, found.member, input.role ?? "viewer");
    await ctx.as().db.collection("request").deleteOne({ _id: found._id });
    return { granted: found.member, space: found.space };
  },
});
