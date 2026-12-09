/**
 * What's said on WhatsApp goes out: a message in a WhatsApp conversation to
 * that conversation's person or contact, whoever says it (an agent's answer,
 * a question it waits on them for, what trusted code says without a turn,
 * `chat.say`, or the desk's people taking a customer's chat over), as its
 * `whatsapp.message` View shows it: its Markdown as WhatsApp formats it, a
 * long one in several messages split where a reader would pause, then its
 * files. What's said to the whole chat (to nobody in particular, `to: []`)
 * goes too, but not a turn's answer to nobody (handed back elsewhere, or
 * one nobody waits for). Their own words never come back to them; agents'
 * steps (private), what's kept private, and what's said to others there
 * alone (agents to each other, the desk to an agent) stay in the app.
 *
 * After an answer come its additions (chat's `additions` resource, each an
 * `addition:<name>` View here): a carousel of trips, buttons to pay. Each
 * goes once per chat per key. Meta charges each message, so the answer's
 * last text and the first addition go as one when that addition has room
 * for it: the answer is its body (an interactive message's, a picture's
 * caption), its own words only what it says without one. A part Meta refuses (a
 * carousel it won't take) goes as its addition's fallback instead; with
 * none, the addition isn't shown, and that's logged.
 *
 * Only what they may read goes: a message drawing on what they can't see
 * (its `sources`) stays in the app, and a customer is told a turn failed
 * only in a line of their language, never its error. Each part sent is recorded
 * (`whatsapp_sent`, by the message's id), so a retried delivery sends only
 * what's left; each addition shown, in chat's `shown` (`chat.shown`). It
 * reads the conversation's number as the system: its token is what sends.
 *
 * A template said there (`whatsapp.template`) goes as the template, in its
 * message's place, at any time. Anything else goes only in the 24 hours
 * after the phone last wrote, as Meta lets a business write freely: past
 * them (as the phone's `wrote` says, or Meta when it refuses one, 131047),
 * the number's `fallback` template goes in its place, once, its `{name}` and
 * `{text}` filled; with none, it fails once, plainly (`window_closed`, the
 * `processor.failed` on the record), and stays in the app. Meta taking one
 * and then saying so is handled the same way. The Processors are
 * processors/whatsapp.reply.ts and processors/whatsapp.undelivered.ts; this
 * file has what they share.
 */
import type { Actor, Context, Viewer } from "../../../runtime/mod.ts";
import type {
  Addition,
  AdditionEntry,
  AdditionShown,
  Message,
} from "../../agents/chat/contract.ts";
import { CONTACT } from "../../contacts/contract.ts";
import type { WhatsAppPhone } from "../collections/whatsapp_phone.ts";
import { WINDOW } from "./times.ts";
import type { WhatsAppSent } from "../collections/whatsapp_sent.ts";
import type { WhatsAppThread } from "../collections/whatsapp_thread.ts";
import { CUSTOMERS } from "./customers.ts";
import { refused, type WaTemplate, WINDOW_CLOSED } from "./graph.ts";
import { type Connected, connected, pastWindow, send } from "./number.ts";
import { joined, type WaPart } from "./parts.ts";
import type { TemplateSend } from "./settings.ts";
import { fallbackOf } from "./template.ts";

/** One WhatsApp message: a part, the ids it's recorded under, and the addition it's of. */
export type Out = { ids: string[]; part: WaPart; key?: string };

/** Sends what goes to `to` (a part, or a template), once: each of its ids recorded, so a retry skips it. */
type Sending = (out: Out | { ids: string[]; part: WaTemplate; key?: undefined }) => Promise<void>;

/** Whom a WhatsApp chat is with, as messages name them, and as they read: none, when it's no one's. */
export function addresseeOf(chat: WhatsAppThread | null) {
  const to = chat?.person ?? (chat?.contact ? `${CONTACT}${chat.contact}` : undefined);
  if (!chat || !to) return undefined;
  const reader: Actor = chat.person
    ? { kind: "person", id: chat.person }
    : { kind: "contact", id: chat.contact! };
  const viewer: Viewer = { kind: chat.person ? "person" : "contact", name: to };
  return { to, reader, viewer };
}

/** Sending what goes out after `said` in its chat, once: what went already is `done`. */
export async function delivering(
  ctx: Context,
  on: Connected,
  chat: WhatsAppThread,
  said: Message,
  reader: Actor,
): Promise<{ sending: Sending; done: Set<string> }> {
  const done = new Set(
    (await ctx.as().db.collection<WhatsAppSent>("whatsapp_sent").find({ message: said._id }))
      .map((s) => s._id),
  );
  const sending: Sending = async ({ ids, part, key }) => {
    if (ids.every((id) => done.has(id))) return;
    const wamid = await send(ctx, on, chat.phone, part, reader);
    const at = new Date().toISOString();
    for (const id of ids) {
      ctx.record("whatsapp_sent", {
        _id: id,
        message: said._id,
        thread: said.thread,
        ...(key ? { key } : {}),
        wamid,
        at,
      });
      done.add(id);
    }
  };
  return { sending, done };
}

/**
 * Whether a message goes to the phone of the chat it's in (`to`, as messages
 * name them): addressed to them, or said to the whole chat (to nobody in
 * particular) by anyone but a turn; never what they said themselves.
 */
export const goesTo = (said: Pick<Message, "from" | "to" | "turn">, to: string): boolean =>
  said.from !== to &&
  ((said.to ?? []).includes(to) || (!said.to?.length && said.turn === undefined));

/**
 * A message's own parts, as its `whatsapp.message` View shows it to whom it
 * goes. A turn that failed tells a customer only that, in their line's
 * language: never its error.
 */
export async function ownOf(
  ctx: Context,
  on: Connected,
  chat: WhatsAppThread,
  said: Message,
  { reader, viewer }: { reader: Actor; viewer: Viewer },
): Promise<WaPart[]> {
  if (said.failed && chat.contact) {
    return [{ type: "text", text: CUSTOMERS[on.number.language ?? "en"].turn }];
  }
  return (await ctx.as(reader).render("whatsapp.message", said, { viewer }) ?? []) as WaPart[];
}

/** What a message that went as a template is on the ledger as, beside its id: `<message>:template`. */
export const TEMPLATE = "template";

/** Whether Meta's 24 hours since a phone last wrote are past, as far as the app knows. */
export const closed = (phone: WhatsAppPhone | null) =>
  !!phone?.wrote && Date.now() - Date.parse(phone.wrote) >= WINDOW * 3_600_000;

/** What a message would have said on WhatsApp, in words: its texts and captions, else its files. */
const wordsIn = (own: WaPart[]) =>
  own.map((part) =>
    part.type === "image"
      ? part.caption
      : part.type === "document"
      ? part.caption ?? part.filename
      : part.text
  ).filter(Boolean).join(" ");

/**
 * A message that found Meta's 24 hours past: its number's fallback template
 * goes in its place, once (`<message>:template` on the ledger), its `{name}`
 * the phone's WhatsApp name and its `{text}` what the message would have
 * said. With none, it fails, plainly (`window_closed`), and stays in the app;
 * a fallback its settings got wrong fails as that, once.
 */
export async function fallback(
  ctx: Context,
  { on, chat, said, own, phone, sending }: {
    on: Connected;
    chat: WhatsAppThread;
    said: Message;
    own: WaPart[];
    phone: WhatsAppPhone | null;
    sending: Sending;
  },
  cause?: unknown,
) {
  const instead = on.number.fallback as TemplateSend | undefined;
  if (!instead) throw cause ?? pastWindow();
  let part: WaTemplate;
  try {
    part = fallbackOf(ctx, instead, {
      name: phone?.name || `+${chat.phone}`,
      text: wordsIn(own),
    }).wire;
  } catch (error) {
    throw Object.assign(error as Error, { final: true });
  }
  await sending({ ids: [`${said._id}:${TEMPLATE}`], part });
}

/** Whether Meta says a message didn't go for being past the 24 hours since the phone last wrote. */
export const pastIn = (errors: unknown[] | undefined) =>
  ((errors ?? []) as { code?: number }[]).some((e) => e?.code === WINDOW_CLOSED);

/**
 * A message Meta took, then said was past the 24 hours since the phone last
 * wrote: its number's fallback template in its place, once; with none, it's
 * logged, and stays in the app.
 */
export async function late(ctx: Context, sent: WhatsAppSent, errors: unknown[] | undefined) {
  const system = ctx.as().db;
  const [said, chat] = await Promise.all([
    system.collection<Message>("message").findOne({ _id: sent.message }),
    system.collection<WhatsAppThread>("whatsapp_thread").findOne({ _id: sent.thread }),
  ]);
  const whom = addresseeOf(chat);
  const on = chat ? await connected(ctx, chat.number) : null;
  if (!said || !chat || !whom || !on) return;
  if (!on.number.fallback) {
    return console.error(
      `whatsapp: message ${sent.wamid} (${said._id}) wasn't delivered${whyNot(errors)}`,
    );
  }
  const [phone, own, { sending }] = await Promise.all([
    system.collection<WhatsAppPhone>("whatsapp_phone")
      .findOne({ _id: `${chat.number}:${chat.phone}` }),
    ownOf(ctx, on, chat, said, whom),
    delivering(ctx, on, chat, said, whom.reader),
  ]);
  await fallback(ctx, { on, chat, said, own, phone, sending });
}

/** Why Meta says it couldn't deliver a message, as a log line ends: its codes and titles. */
export function whyNot(errors: unknown[] | undefined): string {
  const said = (errors ?? []) as { code?: number; title?: string; message?: string }[];
  if (pastIn(said)) {
    return ": past the 24 hours since the phone last wrote, only a template message reaches it";
  }
  const reasons = said.map((e) => [e?.code, e?.title ?? e?.message].filter(Boolean).join(" "))
    .filter(Boolean);
  return reasons.length ? `: ${reasons.join("; ")}` : "";
}

/**
 * The additions that go after an answer, in order: each entry's View, here,
 * for the answer's agent, read as whom it goes to (`reader`: what they may
 * see, never what whoever's work it was reaches); those already shown in
 * this chat (by key) left out. A View that fails is logged and left out.
 */
export async function additionsAfter(
  ctx: Context,
  said: Message,
  viewer: Viewer,
  reader: Actor,
  /** Only the one of this key, shown or not (to send its fallback after all). */
  only?: string,
): Promise<Addition<WaPart>[]> {
  const entries = Object.entries((ctx.resources.additions ?? {}) as Record<string, AdditionEntry>)
    .filter(([, entry]) => entry && (!entry.agents || entry.agents.includes(said.from)))
    .sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0));
  if (!entries.length) return [];
  const system = ctx.as().db;
  const [thread, shown] = await Promise.all([
    system.collection("thread").findOne({ _id: said.thread }),
    system.collection<AdditionShown>("shown").find({ thread: said.thread }),
  ]);
  const seen = new Set(shown.map((s) => s.key));
  const found: Addition<WaPart>[] = [];
  for (const [name] of entries) {
    let made: unknown;
    try {
      made = await ctx.as(reader).render(`addition:${name}`, {
        thread,
        answer: said,
      }, { viewer });
    } catch (error) {
      console.error(`whatsapp: addition "${name}" failed:`, (error as Error).message);
      continue;
    }
    for (
      const addition of (Array.isArray(made) ? made : made ? [made] : []) as Addition<WaPart>[]
    ) {
      if (!/^[\w:.-]{1,120}$/.test(addition?.key ?? "") || !addition.parts?.length) {
        console.error(`whatsapp: addition "${name}" has no key or no parts`);
        continue;
      }
      if (only ? addition.key !== only : seen.has(addition.key)) continue;
      seen.add(addition.key);
      found.push(addition);
    }
  }
  return found;
}

/**
 * Shows one addition after an answer (with that answer's last text, `lead`,
 * in its first part when there's room), then records it. A part Meta refuses
 * sends its fallback instead (the lead joining it, or going first).
 */
export async function show(
  ctx: Context,
  said: Message,
  addition: Addition<WaPart>,
  sending: Sending,
  done: Set<string>,
  lead?: Out,
) {
  const { key } = addition;
  const record = (fallback: boolean) =>
    ctx.call("chat.shown", {
      thread: said.thread,
      key,
      after: said._id,
      medium: "whatsapp",
      ...(fallback ? { fallback: true } : {}),
      ...(addition.note ? { note: addition.note.slice(0, 500) } : {}),
    });
  const outs = (parts: WaPart[], tag = "") =>
    parts.map((part, i): Out => ({ ids: [`${said._id}:${key}:${tag}${i}`], part, key }));
  /**
   * The lead in the first part, when that has room (its body, or after a
   * fallback's own words); else the lead first, alone.
   */
  const led = (list: Out[], keep?: boolean): Out[] => {
    if (!lead || done.has(lead.ids[0]) || !list.length) return list;
    const together = lead.part.type === "text"
      ? joined(lead.part.text, list[0].part, keep || list[0].part.type === "text")
      : undefined;
    return together
      ? [{ ids: [...lead.ids, ...list[0].ids], part: together, key }, ...list.slice(1)]
      : [lead, ...list];
  };
  const fallback = outs(addition.fallback ?? [], "f");
  // A retry after its fallback went: the fallback, again (what's sent is skipped).
  if (!fallback.some((out) => done.has(out.ids[0]))) {
    try {
      for (const out of led(outs(addition.parts))) await sending(out);
      return void await record(false);
    } catch (error) {
      if (!refused(error)) throw error;
      console.error(`whatsapp: addition "${key}" couldn't go as it is:`, (error as Error).message);
    }
  }
  if (!fallback.length) return;
  for (const out of led(fallback, true)) await sending(out);
  await record(true);
}
