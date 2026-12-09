/**
 * `voice.start`: the call is on: its caller is a contact, in a chat in the
 * line's space, answered by the line's agent (see lib/call.ts).
 */
import { defineAction, type TransactionScope } from "../../../runtime/mod.ts";
import type { VoiceCall } from "../collections/voice_call.ts";
import type { VoicePhone } from "../collections/voice_phone.ts";
import { numberOf } from "../lib/caller.ts";
import { calls, chatFor, chatOf, greeting, type Started, whom } from "../lib/call.ts";
import { sha256 } from "../lib/ring.ts";
import { declaredOf } from "../lib/settings.ts";

export default defineAction({
  description: "A call is on: its caller's contact and chat",
  record: false,
  run: async (ctx, input: {
    call: string;
    /** @maxLength 100 */
    session?: string;
  }): Promise<Started> => {
    const call = await calls(ctx).findOne({ _id: input.call });
    const line = call ? declaredOf(ctx, call.line) : undefined;
    if (!call || !line || call.state === "over") {
      throw Object.assign(new Error("No such call going on"), { code: "not_found" });
    }
    const system = ctx.as();
    if (call.contact && call.thread) {
      return {
        contact: call.contact,
        thread: call.thread,
        since: call.started!,
        ...await whom(ctx, line, call.thread),
        ...greeting(call),
      };
    }
    // Its space, when the app declares that too: made, or kept, first.
    await system.call("space.keep", { id: line.in });
    // Who they are goes by their number only when it's proof enough of it.
    const number = numberOf(call.from);
    const trusted = number && (call.verified || line.trustCallerId) ? number : undefined;
    const phones = system.db.collection<VoicePhone>("voice_phone");
    const key = `${line.name}:${trusted}`;
    const known = trusted ? await phones.findOne({ _id: key }) : null;
    // From the call, so asking again makes the same one.
    const { contact } = await system.call<{ contact: string }>("contact.start", {
      id: known?.contact ?? `c-${(await sha256(`voice:${call._id}`)).slice(0, 24)}`,
      in: line.in,
      via: "voice",
    });
    // The chat they were in, if it goes on; else a new one. Another call on in it (two at once
    // from one number) is checked again with the write that puts this one live: nobody joins.
    let thread = await chatOf(ctx, line, contact, known?.thread);
    const now = new Date().toISOString();
    const live = async (tx: TransactionScope, chat: string, joining: boolean) => {
      const calls = tx.db.collection<VoiceCall>("voice_call");
      if (joining && (await calls.find({ thread: chat, state: "live" })).length) return false;
      if (trusted) {
        await tx.db.collection("voice_phone").replaceOne(
          { _id: key },
          { line: line.name, phone: trusted, contact, thread: chat, at: now },
          { upsert: true },
        );
      }
      await calls.updateOne({ _id: call._id }, {
        $set: {
          state: "live",
          contact,
          thread: chat,
          started: now,
          ...(input.session ? { session: input.session } : {}),
        },
      });
      return true;
    };
    if (!thread || !await system.transaction((tx) => live(tx, thread!, true))) {
      thread = await chatFor(ctx, line, contact, call);
      await system.transaction((tx) => live(tx, thread!, false));
    }
    const { agent } = await whom(ctx, line, thread);
    // What Twilio says first, in the chat: the agent doesn't say it again.
    const text = line.texts.greeting;
    if (text) {
      await system.call("chat.say", {
        id: `voice:${call._id}`,
        thread,
        from: agent,
        text,
        to: [`contact:${contact}`],
      });
    }
    return {
      contact,
      thread,
      since: now,
      agent,
      ...(text ? greeting({ _id: call._id, thread }) : {}),
    };
  },
});
