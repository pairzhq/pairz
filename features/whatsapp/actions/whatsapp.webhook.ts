/**
 * `whatsapp.webhook`: the webhook to set up in Meta's dashboard for a
 * number, for those who manage its space: where it is, and its verify token.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import type { WhatsAppNumber } from "../collections/whatsapp_number.ts";
import type { WhatsAppSecret } from "../collections/whatsapp_secret.ts";
import { mustManage, notHere } from "../lib/connect.ts";
import { HOOKS } from "../lib/hook.ts";

export default defineAction({
  description: "Where a WhatsApp number's webhook is, and its verify token, for Meta's dashboard",
  // Its answer is the verify token: kept out of the log.
  record: false,
  allow: inPerson,
  run: async (ctx, input: { number: string }) => {
    const found = await ctx.db.collection<WhatsAppNumber>("whatsapp_number")
      .findOne({ _id: input.number });
    if (!found) throw notHere();
    await mustManage(ctx, found.in, "see its webhook");
    const own = await ctx.as().db.collection<WhatsAppSecret>("whatsapp_secret")
      .findOne({ _id: found._id });
    return { path: `${HOOKS}${found._id}`, verify: own?.verify ?? "" };
  },
});
