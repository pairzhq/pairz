/**
 * `voice.hangup`: a call's relay is over (the `<Connect>`'s `action`): what
 * Twilio says about it is noted on the call, which is over (see lib/ring.ts).
 * Only trusted code calls it (no `allow`): Twilio's webhook.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { over } from "../lib/ring.ts";

export default defineAction({
  description: "A call's relay is over, as Twilio says",
  record: false,
  run: async (ctx, input: { call: string; status?: string; error?: string; reason?: string }) =>
    await over(ctx, input.call, input),
});
