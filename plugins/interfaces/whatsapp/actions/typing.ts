/**
 * "Typing…" while an agent works on what someone wrote on WhatsApp: shown as
 * their message comes (processors/receive.ts), then by a timer every 20
 * seconds, before WhatsApp hides it (after 25), while one of the chat's
 * agents has a step under way. It stops once something goes back to them
 * (processors/reply.ts ends it), or five minutes after their message came.
 * Nothing is sent to say "please wait". Called by its timer; by nobody else.
 */
import { defineAction } from "../../../../runtime/mod.ts";
import type { Live } from "../../../agents/chat/contract.ts";
import type { WhatsAppTyping } from "../collections/typing.ts";
import { markRead } from "../shared/graph.ts";
import { connected } from "../shared/number.ts";
import { AGAIN, typingTimer } from "../shared/typing.ts";

/** For how long after their message (ms). */
const LONGEST = 5 * 60_000;

export const typingAction = defineAction({
  description: 'Shows "typing…" again on WhatsApp while an agent works on the chat',
  input: {
    type: "object",
    properties: { thread: { type: "string" } },
    required: ["thread"],
    additionalProperties: false,
  },
  run: async (ctx, { thread }: { thread: string }) => {
    const system = ctx.as().db;
    const answering = await system.collection<WhatsAppTyping>("whatsapp_typing")
      .findOne({ _id: thread });
    // When it came due, on the runtime's clock.
    const now = Date.parse(ctx.scheduled?.at ?? new Date().toISOString());
    if (!answering || now - Date.parse(answering.at) > LONGEST) return;
    // An agent at work there: a step of its turn under way (its live document).
    if (await system.collection<Live>("live").findOne({ thread })) {
      const on = await connected(ctx, answering.number);
      if (on) await markRead(on.graph, answering.wamid, true).catch(() => {});
    }
    await ctx.schedule("whatsapp.typing", { thread }, { at: now + AGAIN, id: typingTimer(thread) });
  },
});
