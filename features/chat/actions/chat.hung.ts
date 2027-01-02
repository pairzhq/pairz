/**
 * `chat.hung`: a subthread opens, in the commit that writes its first
 * message: its thread is made, where the conversation it hangs from is, by
 * whoever may write there. It's the conversation's, as its messages are, so
 * the system makes it once that's sure: in a channel all spaces see, making
 * a channel is the org's owners' and admins', and a thread in one is
 * everyone's. With `reply` (`chat.send`'s `under`), the message it hangs from
 * says it has one, and which reply opened it (`firstReply`), as the system
 * too (the message may be anyone's). Agents read that reply where it came, as
 * a subthread started: the message they were sent before stays as it was. A
 * message that has a subthread keeps it. Internal, atomic and unrecorded: the
 * message is on the record.
 */
import { defineAction, grant, type Json } from "../../../runtime/mod.ts";
import { mustSee } from "../../spaces/contract.ts";

// The thread as it starts; `in`, its conversation's place.
type Hung = {
  _id: string;
  in?: string;
  parent: { thread: string; message: string };
  [field: string]: Json | undefined;
};

export default defineAction({
  atomic: true,
  record: false,
  run: async (ctx, input: { thread: Hung; reply?: string }) => {
    const { in: place, ...thread } = input.thread;
    if (place) {
      await mustSee(ctx, "write", place, "You can read this conversation, not write in it.");
    }
    const writer = ctx.as(grant("chat.thread"));
    await writer.db.collection("thread").insertOne({
      ...thread,
      ...(place ? { in: [place] } : {}),
    });
    if (input.reply) {
      await writer.db.collection("message").updateOne(
        { _id: thread.parent.message, subthread: { $exists: false } },
        { $set: { subthread: thread._id, firstReply: input.reply } },
      );
    }
    return {};
  },
});
