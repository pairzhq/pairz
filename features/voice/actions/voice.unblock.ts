/**
 * `voice.unblock`: lifts a block on a caller, by its id, whatever is left of
 * the call that made it. Only those who manage the line's space.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { VoiceBlock } from "../collections/voice_blocked.ts";
import { manage } from "../lib/blocks.ts";

export default defineAction({
  description: "Lifts a block on a caller, by its id",
  allow: inPerson,
  run: async (ctx, input: { block: string }) => {
    const blocks = ctx.as().db.collection<VoiceBlock>("voice_blocked");
    const found = await blocks.findOne({ _id: input.block });
    if (!found) throw failure("not_found", "No such block.");
    await manage(ctx, found.in);
    await blocks.deleteOne({ _id: found._id });
    return { lifted: found._id };
  },
});
