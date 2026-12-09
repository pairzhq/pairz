/**
 * `voice.ring`: a call comes in on a line: taken, with a ticket for its
 * socket, or not (see lib/ring.ts). Only trusted code calls it (no
 * `allow`): Twilio's webhook, once it has checked Twilio's signature.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { taken } from "../lib/ring.ts";
import { declaredOf } from "../lib/settings.ts";

export default defineAction({
  description: "A call comes in on a line: taken, with a ticket for its socket, or not",
  record: false,
  run: async (ctx, input: {
    line: string;
    call: string;
    from?: string;
    to?: string;
    // Twilio's `StirVerstat`, if it sent one.
    verstat?: string;
  }): Promise<{ ticket: string } | null> => {
    const line = declaredOf(ctx, input.line);
    if (!line) return null;
    return await taken(ctx, line, input.call, input);
  },
});
