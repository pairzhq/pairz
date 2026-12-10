/**
 * `whatsapp.unlink`: a person's phone is theirs no more; it's a stranger to
 * the number again.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";

export default defineAction({
  description: "Unlinks your phone from a WhatsApp number",
  allow: inPerson,
  run: async (ctx, input: { number: string }) => {
    // Their own only: the rules keep a person to their phones.
    const gone = await ctx.db.collection("whatsapp_phone").deleteMany({ number: input.number });
    return { unlinked: gone.acknowledged ? gone.deletedCount : 0 };
  },
});
