/**
 * What the webhook (lib/hook.ts) asks of the feature, as plain data; only
 * trusted code calls them (no `allow`), and neither is recorded: what isn't
 * signed leaves nothing in the log.
 *
 * - `whatsapp.number`: which number a webhook path is, and what checks Meta's
 *   call to it: its verify token and the Meta app's secret. A number the app
 *   declares, at the path it chose (`/hooks/whatsapp/<name>` unless it says
 *   another); else a number connected here, at `/hooks/whatsapp/<number>`.
 *   Null when the path is neither.
 * - `whatsapp.receive` (actions/whatsapp.receive.ts): a delivery Meta signed (the route checked it). Each
 *   message it carries is recorded as `whatsapp.received`, by WhatsApp's id
 *   for it, so a delivery Meta sends again changes nothing; what happens
 *   next is the Processors' (see processors/whatsapp.receive.ts). So is each failed
 *   status of what was sent (`whatsapp.undelivered`: see processors/whatsapp.undelivered.ts).
 *   One delivery may carry messages to several of the app's numbers, as long
 *   as they share its Meta app.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { WhatsAppSecret } from "../collections/whatsapp_secret.ts";
import { numbersOf } from "../lib/settings.ts";
import { type HookNumber, HOOKS } from "../lib/hook.ts";

export default defineAction({
  description: "Which number a webhook path is, and what checks Meta's calls to it",
  record: false,
  run: async (ctx, input: {
    /** @maxLength 1000 */
    path: string;
  }): Promise<HookNumber | null> => {
    const declaredNumbers = numbersOf(ctx);
    const path = input.path.replace(/\/$/, "");
    const declared = Object.entries(declaredNumbers)
      .find(([name, number]) => (number.path ?? `${HOOKS}${name}`).replace(/\/$/, "") === path)
      ?.[0];
    if (declared) {
      const { verify, secret } = declaredNumbers[declared];
      return { number: declared, verify, secret };
    }
    let id = "";
    try {
      id = path.startsWith(HOOKS) ? decodeURIComponent(path.slice(HOOKS.length)) : "";
    } catch {
      // A malformed id names no number.
    }
    // A declared number is reached at its own path alone.
    if (!id || Object.hasOwn(declaredNumbers, id)) return null;
    const own = await ctx.as().db.collection<WhatsAppSecret>("whatsapp_secret").findOne({
      _id: id,
    });
    return own ? { number: id, verify: own.verify, secret: own.secret } : null;
  },
});
