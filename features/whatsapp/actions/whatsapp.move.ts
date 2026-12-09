/**
 * `whatsapp.move`: where a person's messages from WhatsApp go (a space they
 * may write in); a new conversation starts there with the next one.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import { may } from "../../access/spaces/contract.ts";

export default defineAction({
  description: "Where your messages from WhatsApp go: a space you may write in",
  allow: inPerson,
  run: async (ctx, input: { number: string; space: string }) => {
    if (!await may(ctx, "write", input.space)) {
      throw failure("forbidden", "You can't write in that space.");
    }
    const moved = await ctx.db.collection("whatsapp_phone").updateMany(
      { number: input.number, person: ctx.actor!.id },
      { $set: { space: input.space }, $unset: { thread: "" } },
    );
    if (!moved.acknowledged || !moved.matchedCount) {
      throw failure("not_found", "Your phone isn't linked to that number.");
    }
    return { space: input.space };
  },
});
