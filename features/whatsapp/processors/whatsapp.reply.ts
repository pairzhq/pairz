/**
 * What's said on WhatsApp goes out (see lib/reply.ts): each message said in
 * a WhatsApp conversation, then its additions.
 */
import type { ProcessorDef } from "../../../runtime/mod.ts";
import { isAnswer, type Message } from "../../chat/contract.ts";
import type { WhatsAppPhone } from "../collections/whatsapp_phone.ts";
import type { WhatsAppTemplated } from "../collections/whatsapp_template.ts";
import type { WhatsAppThread } from "../collections/whatsapp_thread.ts";
import type { WaTemplate } from "../lib/graph.ts";
import { connected } from "../lib/number.ts";
import {
  additionsAfter,
  addresseeOf,
  closed,
  delivering,
  fallback,
  goesTo,
  type Out,
  ownOf,
  show,
  TEMPLATE,
} from "../lib/reply.ts";

const replyProcessor: ProcessorDef = {
  on: "message.created",
  // Anyone's, but never a step or what's kept private: whom it's to is the chat's to say, below.
  where: { "doc.private": { $ne: true } },
  key: (event) => String((event.data.doc as Message | undefined)?.thread),
  run: async (ctx, event) => {
    const said = event.data.doc as Message;
    const system = ctx.as().db;
    const chat = await system.collection<WhatsAppThread>("whatsapp_thread")
      .findOne({ _id: said.thread });
    const whom = addresseeOf(chat);
    if (!chat || !whom || !goesTo(said, whom.to)) return;
    const { reader, viewer } = whom;
    // Only what they may read: an answer drawing on what they can't see (its sources) stays here.
    if (!await ctx.as(reader).db.collection("message").findOne({ _id: said._id })) return;
    // Something goes back to them: "typing…" is over (actions/whatsapp.typing.ts).
    await system.collection("whatsapp_typing").deleteOne({ _id: said.thread });
    const on = await connected(ctx, chat.number);
    if (!on) return;
    const { sending, done } = await delivering(ctx, on, chat, said, reader);
    // Gone as a template already: nothing else of it goes.
    if (done.has(`${said._id}:${TEMPLATE}`)) return;
    const [templated, phone] = await Promise.all([
      system.collection<WhatsAppTemplated>("whatsapp_template").findOne({ _id: said._id }),
      system.collection<WhatsAppPhone>("whatsapp_phone")
        .findOne({ _id: `${chat.number}:${chat.phone}` }),
    ]);
    // A template said there: it goes in the message's place, whenever.
    if (templated) {
      const { name, language, components } = templated;
      const part: WaTemplate = {
        type: "template",
        name,
        language,
        ...(components ? { components } : {}),
      };
      return void await sending({ ids: [`${said._id}:${TEMPLATE}`], part });
    }
    const own = await ownOf(ctx, on, chat, said, whom);
    const instead = (cause?: unknown) =>
      fallback(ctx, { on, chat, said, own, phone, sending }, cause);
    // Past Meta's 24 hours since the phone last wrote: only a template reaches it.
    // (One with nothing to send, its turn ended without a word, needs none.)
    if (closed(phone)) return void (own.length && await instead());
    try {
      const additions = isAnswer(said) ? await additionsAfter(ctx, said, viewer, reader) : [];
      const mine: Out[] = own.map((part, i) => ({ ids: [`${said._id}:${i}`], part }));
      // Its last text goes with the first addition, as one message, when that has room.
      const last = mine.at(-1);
      const lead = last?.part.type === "text" && additions[0] ? last : undefined;
      for (const out of lead ? mine.slice(0, -1) : mine) await sending(out);
      for (const [n, addition] of additions.entries()) {
        await show(ctx, said, addition, sending, done, n === 0 ? lead : undefined);
        // Not shown with it (refused, with nothing instead): the answer still goes, before the rest.
        if (n === 0 && lead && !done.has(lead.ids[0])) await sending(lead);
      }
    } catch (error) {
      // Meta says the 24 hours are past, though the phone's `wrote` didn't know.
      if ((error as { code?: string }).code !== "window_closed") throw error;
      await instead(error);
    }
  },
};

export default replyProcessor;
