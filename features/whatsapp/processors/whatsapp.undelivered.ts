/**
 * What Meta took and then said it couldn't deliver (`whatsapp.undelivered`;
 * see lib/reply.ts).
 */
import type { ProcessorDef } from "../../../runtime/mod.ts";
import type { Message } from "../../agents/chat/contract.ts";
import type { WhatsAppSent } from "../collections/whatsapp_sent.ts";
import type { WhatsAppThread } from "../collections/whatsapp_thread.ts";
import { connected } from "../lib/number.ts";
import { joined, type WaPart } from "../lib/parts.ts";
import {
  additionsAfter,
  addresseeOf,
  delivering,
  late,
  type Out,
  pastIn,
  whyNot,
} from "../lib/reply.ts";

/**
 * What Meta took and then couldn't deliver (`whatsapp.undelivered`): past
 * the 24 hours since the phone last wrote, the message's number's fallback
 * template goes in its place, once; an addition's part (a picture Meta
 * failed to fetch, a carousel) goes as that addition's fallback, once (its
 * parts on the ledger), with the answer's text when it went with it.
 * Anything else undelivered is only logged, with why.
 */
const undeliveredProcessor: ProcessorDef = {
  on: "whatsapp.undelivered",
  key: (event) => `${event.data.number}:${event.data.to}`,
  run: async (ctx, event) => {
    const { wamid, errors } = event.data as { wamid: string; errors?: unknown[] };
    const system = ctx.as().db;
    const sent = await system.collection<WhatsAppSent>("whatsapp_sent").find({ wamid });
    if (sent.length && pastIn(errors)) return void await late(ctx, sent[0], errors);
    // An addition's part (`<message>:<key>:<n>`), not one of its fallback's (`…:<key>:f<n>`).
    const failed = sent.find((s) =>
      s.key && s._id.startsWith(`${s.message}:${s.key}:`) &&
      !s._id.startsWith(`${s.message}:${s.key}:f`)
    );
    if (!failed) {
      if (sent.length) {
        console.error(
          `whatsapp: message ${wamid} (${sent[0].message}) wasn't delivered${whyNot(errors)}`,
        );
      }
      return;
    }
    const key = failed.key!;
    const [said, chat] = await Promise.all([
      system.collection<Message>("message").findOne({ _id: failed.message }),
      system.collection<WhatsAppThread>("whatsapp_thread").findOne({ _id: failed.thread }),
    ]);
    const whom = addresseeOf(chat);
    const on = chat ? await connected(ctx, chat.number) : null;
    if (!said || !chat || !whom || !on) return;
    const [addition] = await additionsAfter(ctx, said, whom.viewer, whom.reader, key);
    if (!addition?.fallback?.length) {
      return console.error(`whatsapp: addition "${key}" wasn't delivered, and has no fallback`);
    }
    const { sending } = await delivering(ctx, on, chat, said, whom.reader);
    const outs = addition.fallback.map((part, i): Out => ({
      ids: [`${said._id}:${key}:f${i}`],
      part,
      key,
    }));
    // The answer's text, if it went in the same message: with the fallback (or just before it).
    const lost = sent.find((s) => /^\d+$/.test(s._id.slice(s.message.length + 1)));
    const own = lost
      ? (await ctx.as(whom.reader).render("whatsapp.message", said, { viewer: whom.viewer }) ??
        []) as WaPart[]
      : [];
    const words = lost ? own[Number(lost._id.slice(said._id.length + 1))] : undefined;
    if (words?.type === "text") {
      const together = joined(words.text, outs[0].part, true);
      if (together) outs[0] = { ...outs[0], part: together };
      else outs.unshift({ ids: [`${said._id}:${key}:fa`], part: words, key });
    }
    for (const out of outs) await sending(out);
  },
};

export default undeliveredProcessor;
