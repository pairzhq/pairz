/**
 * `whatsapp.disconnect`: those who manage its space disconnect a number.
 * Its credentials go, and so do the phones linked to it and their codes;
 * the conversations people had there stay, theirs.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { WhatsAppNumber } from "../collections/whatsapp_number.ts";
import { mustManage, notHere } from "../lib/connect.ts";

export default defineAction({
  description: "Disconnects a WhatsApp number from its space",
  allow: inPerson,
  run: async (ctx, input: { number: string }) => {
    const found = await ctx.db.collection<WhatsAppNumber>("whatsapp_number")
      .findOne({ _id: input.number });
    if (!found) throw notHere();
    await mustManage(ctx, found.in, "disconnect its number");
    if (found.declared) {
      throw failure("invalid", "This number is the app's own: its settings say how it works.");
    }
    const system = ctx.as();
    await system.transaction(async (tx) => {
      await tx.db.collection("whatsapp_number").deleteOne({ _id: found._id });
      await tx.db.collection("whatsapp_secret").deleteOne({ _id: found._id });
      await tx.db.collection("whatsapp_phone").deleteMany({ number: found._id });
      await tx.db.collection("whatsapp_code").deleteMany({ number: found._id });
    });
    return { disconnected: found._id };
  },
});
