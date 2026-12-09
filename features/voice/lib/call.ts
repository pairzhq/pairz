/**
 * A call, as its socket goes (see lib/relay.ts, which calls these as
 * the system; nobody outside may; each is in actions/, and this file has
 * what they share):
 *
 * - `voice.admit`: the socket's ticket, used: the call, if the ticket is
 *   one Twilio was given for it, unused and under a minute old. It works
 *   once: the call then holds its place among the line's calls at once
 *   until its hard end (the line's longest call, the goodbye's wait and
 *   closing: `lastsMs`), which the socket never lets it outlast.
 * - `voice.start`: the call is on: its caller is a contact, in a chat in the
 *   line's space, answered by the line's agent (a line whose agent no longer
 *   answers there fails the call: no other agent takes it). Who the caller
 *   is goes by their number only when Twilio verified it, or the line
 *   trusts numbers (`trustCallerId`): then it's the contact that number was
 *   before, in the chat they were in, unless it's been quiet for the line's
 *   `gap`, or another call is on in it (checked in the very write that puts
 *   this call live, so two at once can't both join). Any other call, a hidden number's
 *   too, is a new contact in a new chat. The greeting Twilio says is
 *   written there too, as the agent's (`chat.say`), so the agent knows it
 *   was said and doesn't greet them again.
 * - `voice.heard`: the caller cut what an agent said short (a message), and
 *   heard this much of it (the agent is told, the next turn: views/context/voice.ts).
 * - `voice.over`: the call ended, and why. What the caller heard of a cut
 *   answer goes with it.
 *
 * None is recorded: they're the call's own bookkeeping, and the ticket
 * stays out of the log.
 */
import type { Context } from "../../../runtime/mod.ts";
import type { VoiceCall } from "../collections/voice_call.ts";
import type { Thread } from "../../agents/chat/contract.ts";
import type { VoiceNumber } from "./settings.ts";
import { sha256 } from "./ring.ts";

/** What the socket knows of its call once admitted. */
export type Admitted = Pick<VoiceCall, "_id" | "line" | "from" | "to">;

/**
 * What `voice.start` gives the socket: whom it's talking with, where, since
 * when, the agent answering, and the greeting's message (Twilio says it:
 * the socket doesn't).
 */
export type Started = {
  contact: string;
  thread: string;
  since: string;
  agent: string;
  greeting?: string;
};

/** Whether two strings are the same, in time that doesn't say where they differ. */
export const same = (a: string, b: string) => {
  let differ = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    differ |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return differ === 0;
};

/** A margin on a call's place, past its hard end: clocks and commits aren't instant. */
export const MARGIN_MS = 5_000;

export const calls = (ctx: Context) => ctx.as().db.collection<VoiceCall>("voice_call");

/** The greeting's message in a call's chat (`chat.say`'s id for it). */
export const greeting = (call: Pick<VoiceCall, "_id" | "thread">) =>
  call.thread ? { greeting: `${call.thread}:say:voice:${call._id}` } : {};

/** The agent answering in a call's chat: the line's, else the chat's own. */
export async function whom(
  ctx: Context,
  line: VoiceNumber,
  thread: string,
): Promise<{ agent: string }> {
  if (line.agent) return { agent: line.agent };
  const chat = await ctx.as().db.collection<Thread>("thread").findOne({ _id: thread });
  const agent = chat?.agents?.[0];
  if (!agent) throw Object.assign(new Error("Nobody answers this chat"), { code: "not_here" });
  return { agent };
}

/**
 * The chat a known caller was in, read as them, when it goes on: one they
 * no longer reach (taken out of it), or quiet for the line's gap, doesn't.
 */
export async function chatOf(
  ctx: Context,
  line: VoiceNumber,
  contact: string,
  thread: string | undefined,
): Promise<string | undefined> {
  if (!thread) return undefined;
  const current = await ctx.as({ kind: "contact", id: contact }).db
    .collection<{ at: string }>("thread").findOne({ _id: thread });
  return current && Date.now() - Date.parse(current.at) < line.gap * 3_600_000 ? thread : undefined;
}

/**
 * A new chat for a caller, in the line's space, opened by the line's agent
 * (else by whoever answers new chats there), with an id from the call. When
 * the line's agent doesn't answer in the space, the call fails: no other
 * agent takes it.
 */
export async function chatFor(ctx: Context, line: VoiceNumber, contact: string, call: VoiceCall) {
  const thread = `voice-${(await sha256(`voice:${call._id}`)).slice(0, 32)}`;
  await ctx.as().call("contact.chat", {
    contact,
    in: line.in,
    thread,
    ...(line.agent ? { agent: line.agent } : {}),
  });
  return thread;
}
