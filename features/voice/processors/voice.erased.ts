/**
 * What's kept of a caller goes with them (see processors/voice.forget.ts):
 * a chat erased (`thread.deleted`, `chat.erase`; `contact.forget` with its
 * chats): its calls' records no longer name it, nor keep what the caller
 * heard there, and no caller's next call goes on in it.
 */
import type { ProcessorDef } from "../../../runtime/mod.ts";

const erasedProcessor: ProcessorDef = {
  on: "thread.deleted",
  key: (event) => String(event.data._id),
  run: async (ctx, event) => {
    const thread = String(event.data._id);
    await ctx.as().transaction(async (tx) => {
      await tx.db.collection("voice_call").updateMany({ thread }, {
        $unset: { thread: "", cut: "" },
      });
      await tx.db.collection("voice_phone").updateMany({ thread }, { $unset: { thread: "" } });
    });
  },
};

export default erasedProcessor;
