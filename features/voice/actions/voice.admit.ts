/**
 * `voice.admit`: the socket's ticket, used (see lib/call.ts): the call, if
 * the ticket is one Twilio was given for it, unused and under a minute old.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { type Admitted, calls, MARGIN_MS, same } from "../lib/call.ts";
import { sha256 } from "../lib/ring.ts";
import { declaredOf, lastsMs } from "../lib/settings.ts";

export default defineAction({
  description: "Uses a call's socket ticket, once",
  record: false,
  run: async (ctx, input: {
    line: string;
    /** @maxLength 200 */
    ticket: string;
  }): Promise<Admitted | null> => {
    const line = declaredOf(ctx, input.line);
    const [id, secret] = input.ticket.split(".");
    if (!line || !id || !secret) return null;
    const found = await calls(ctx).findOne({ _id: id });
    const now = Date.now();
    if (
      !found?.ticket || found.state !== "ringing" || found.line !== line.name ||
      Date.parse(found.until) <= now || !same(found.ticket, await sha256(secret))
    ) return null;
    // Used once: only the first of two at once finds its ticket still there.
    const { modifiedCount } = await calls(ctx).updateOne({ _id: id, ticket: found.ticket }, {
      $set: { until: new Date(now + lastsMs(line) + MARGIN_MS).toISOString() },
      $unset: { ticket: "" },
    });
    if (!modifiedCount) return null;
    return { _id: id, line: found.line, ...(found.from ? { from: found.from } : {}), to: found.to };
  },
});
