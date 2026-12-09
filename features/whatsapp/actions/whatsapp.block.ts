/**
 * `whatsapp.block`: those who manage a number's space block the phone of
 * one of its chats (a customer who abuses the line), or let it in again:
 * what a blocked phone sends goes nowhere, and nothing is said to it, even
 * once the contact is erased (the block is kept by the phone's hash).
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import type { WhatsAppNumber } from "../collections/whatsapp_number.ts";
import type { WhatsAppThread } from "../collections/whatsapp_thread.ts";
import { blockedKey } from "../lib/blocked.ts";
import { mustManage } from "../lib/connect.ts";

export default defineAction({
  description: "Blocks the phone behind a WhatsApp chat, or lets it in again",
  allow: inPerson,
  run: async (ctx, input: { thread: string; blocked: boolean }) => {
    const system = ctx.as().db;
    const chat = await system.collection<WhatsAppThread>("whatsapp_thread")
      .findOne({ _id: input.thread });
    const number = chat
      ? await system.collection<WhatsAppNumber>("whatsapp_number").findOne({ _id: chat.number })
      : null;
    if (!chat || !number) throw failure("not_found", "No WhatsApp chat here.");
    await mustManage(ctx, number.in, "block a phone");
    const _id = await blockedKey(number._id, chat.phone);
    const blocks = system.collection("whatsapp_blocked");
    if (input.blocked) {
      await blocks.replaceOne({ _id }, { number: number._id, at: new Date().toISOString() }, {
        upsert: true,
      });
    } else await blocks.deleteOne({ _id });
    return { blocked: input.blocked };
  },
});
