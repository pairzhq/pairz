/**
 * `whatsapp.link`: a six-digit code to send the number from WhatsApp, which
 * links the phone it comes from to them (see processors/whatsapp.receive.ts).
 * Only someone in the number's space gets one; it works once, for minutes,
 * and a new one replaces it.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { WhatsAppNumber } from "../collections/whatsapp_number.ts";
import { CODE_MINUTES } from "../lib/settings.ts";

/** Six random digits. */
const digits = () =>
  String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");

export default defineAction({
  description: "A code to send a WhatsApp number from your phone, to link it to you",
  // Its answer links a phone to them: kept out of the log.
  record: false,
  allow: inPerson,
  run: async (ctx, input: { number: string }) => {
    // Only someone who reaches its space: read as them, under the rules.
    const number = await ctx.db.collection<WhatsAppNumber>("whatsapp_number")
      .findOne({ _id: input.number });
    if (!number) throw failure("not_found", "No such number here.");
    const person = ctx.actor!.id;
    const codes = ctx.db.collection("whatsapp_code");
    await codes.deleteMany({ number: number._id, person });
    const expires = new Date(Date.now() + CODE_MINUTES * 60_000).toISOString();
    for (let tries = 0;; tries++) {
      const code = digits();
      try {
        await codes.insertOne({
          _id: `${number._id}:${code}`,
          number: number._id,
          code,
          person,
          expires,
          at: new Date().toISOString(),
        });
        return { code, expires, phone: number.phone };
      } catch (error) {
        // Someone else's code, just now: another.
        if ((error as { code?: string }).code !== "duplicate_key" || tries > 5) throw error;
      }
    }
  },
});
