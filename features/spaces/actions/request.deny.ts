/** `request.deny`: a space's managers turn down a request to join it. */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { decide } from "../lib/requests.ts";

export default defineAction({
  description: "Turns a request down",
  allow: inPerson,
  run: async (ctx, input: { id: string }) => {
    const found = await decide(ctx, input.id);
    await ctx.as().db.collection("request").deleteOne({ _id: found._id });
    return { denied: found.member, space: found.space };
  },
});
