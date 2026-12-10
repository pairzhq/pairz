/**
 * `whatsapp.credentials`: replaces a connected number's access token or app
 * secret (see lib/connect.ts). Not recorded: its input is credentials.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { WhatsAppNumber } from "../collections/whatsapp_number.ts";
import type { WhatsAppSecret } from "../collections/whatsapp_secret.ts";
import { checked, mustManage } from "../lib/connect.ts";

export default defineAction({
  description: "Replaces a connected WhatsApp number's access token or app secret",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    number: string;
    /**
     * @minLength 20
     * @maxLength 1000
     */
    token?: string;
    /**
     * @minLength 16
     * @maxLength 200
     */
    secret?: string;
  }) => {
    const found = await ctx.db.collection<WhatsAppNumber>("whatsapp_number")
      .findOne({ _id: input.number });
    if (!found) throw failure("not_found", "No such number here.");
    await mustManage(ctx, found.in, "change its number");
    if (found.declared) {
      throw failure("invalid", "This number is the app's own: its settings say how it works.");
    }
    const token = input.token?.trim();
    if (token) await checked(ctx, found.phoneId, token);
    const system = ctx.as().db;
    await system.collection<WhatsAppSecret>("whatsapp_secret").updateOne({ _id: found._id }, {
      $set: {
        ...(token ? { token } : {}),
        ...(input.secret ? { secret: input.secret.trim() } : {}),
      },
    });
    if (token && found.problem) {
      await system.collection("whatsapp_number").updateOne({ _id: found._id }, {
        $unset: { problem: "" },
      });
    }
    return { number: found._id };
  },
});
