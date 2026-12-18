/**
 * `chat.hung`: the message a reply under it (`chat.send`'s `under`) opened a
 * subthread from says it has one, and which reply opened it (`firstReply`),
 * in the commit that writes that reply, as the system (the message may be
 * anyone's). Agents read that reply where it came, as a subthread started:
 * the message they were sent before stays as it was. A message that has a
 * subthread keeps it. Internal, atomic and unrecorded: the reply is on the
 * record.
 */
import { defineAction } from "../../../runtime/mod.ts";

export default defineAction({
  atomic: true,
  record: false,
  run: async (ctx, input: { message: string; subthread: string; reply: string }) => {
    await ctx.as().db.collection("message").updateOne(
      { _id: input.message, subthread: { $exists: false } },
      { $set: { subthread: input.subthread, firstReply: input.reply } },
    );
    return {};
  },
});
