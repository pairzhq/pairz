/**
 * `whatsapp.connect`: connects a WhatsApp Business number to a space, by
 * those who manage it (see lib/connect.ts). Not recorded: its input is
 * credentials.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { WhatsAppNumber } from "../collections/whatsapp_number.ts";
import { HOOKS } from "../lib/hook.ts";
import { checked, mustManage, verifyToken } from "../lib/connect.ts";

export default defineAction({
  description: "Connects a WhatsApp Business number to a space you manage",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    in: string;
    /** @pattern ^[0-9]{5,30}$ */
    phoneId: string;
    /**
     * @minLength 20
     * @maxLength 1000
     */
    token: string;
    /**
     * @minLength 16
     * @maxLength 200
     */
    secret: string;
    // Where the app is: what people open to link their phone.
    /** @maxLength 300 */
    url?: string;
  }) => {
    await mustManage(ctx, input.in, "connect a number to it");
    const numbers = ctx.as().db.collection<WhatsAppNumber>("whatsapp_number");
    if (await numbers.findOne({ phoneId: input.phoneId })) {
      throw failure("invalid", "That number is connected already: disconnect it there first.");
    }
    const info = await checked(ctx, input.phoneId, input.token.trim());
    const id = crypto.randomUUID();
    const verify = verifyToken();
    await ctx.transaction(async (tx) => {
      // As the person: the rules say they manage the space.
      await tx.db.collection("whatsapp_number").insertOne({
        _id: id,
        in: input.in,
        phoneId: input.phoneId,
        phone: info.display_phone_number ?? input.phoneId,
        ...(info.verified_name ? { name: info.verified_name } : {}),
        ...(input.url ? { url: input.url.replace(/\/+$/, "") } : {}),
        by: `person:${ctx.actor!.id}`,
        at: new Date().toISOString(),
      });
      await tx.db.collection("whatsapp_secret").insertOne({
        _id: id,
        token: input.token.trim(),
        secret: input.secret.trim(),
        verify,
      });
    });
    return { number: id, path: `${HOOKS}${id}`, verify };
  },
});
