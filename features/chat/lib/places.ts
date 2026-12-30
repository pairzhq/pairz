/**
 * Where an agent's run is, as its prompt says it (`llm.thread`): the main conversation (`MAIN`),
 * or a subthread, with the message it was opened from, and a marker where it starts, after what
 * it inherited. A thread stands alone: what's said there is read there, unless someone sends it on.
 */
import type { ViewContext } from "../../../runtime/mod.ts";
import type { Message, Visible } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { nameOf, namesIn } from "../../spaces/contract.ts";
import { isSubthread } from "./chat-of.ts";
import { gist } from "./conversations.ts";
import { said } from "./summary.ts";

/**
 * A message as the prompt's View hands it to `llm.message`: with the first words of what the
 * subthread it opened hangs from (`under`), or that the run's subthread starts with it (`opens`).
 */
export type Placed = Visible & { under?: string; opens?: true };

/** What marks where a subthread starts: before the message that opened it. */
export const STARTS = "[subthread starts here]";

/**
 * Where an agent that sends messages is, in a conversation that isn't a subthread. Said the same
 * in every turn there, so the prompt's system text stays as it was (and cached).
 */
export const MAIN = "You're in the main conversation. Its subthreads go on apart: you see here " +
  "only what someone there sends here, and they don't see what you say here. To say something in " +
  "one, send_message with thread: its id.";

/** What an agent in a subthread is told of getting what's needed out, when it sends messages. */
export const UP = "Nobody in the thread it hangs from sees what's said here, your answers " +
  "included. Send up only what someone there needs (a result they asked for, or a question that " +
  "stops you): once, to them, with send_message, also: true, several results in one message; then " +
  "end your turn without a word. The rest stays here. A result that comes to you here without the " +
  "mark [sent up] hasn't left this subthread: if someone there is waiting for it, they won't get " +
  "it unless you send it up.";

/** A message's first words, as a subthread is named by what opened it. */
const opening = (m: Message | undefined) => gist(said(m), 60);

/**
 * The run's place said: its line, and its messages, with the marker where its subthread starts.
 * `sends`: the agent has `send_message`, so it's told how to reach the others.
 */
export function placed(
  thread: Thread,
  messages: Visible[],
  ctx: ViewContext,
  sends: boolean,
): { line?: string; messages: Placed[] } {
  const roots = new Map(messages.flatMap((m) => m.subthread ? [[m.subthread, m]] : []));
  const named = messages.map((m): Placed =>
    m.opened ? { ...m, under: opening(roots.get(m.thread)) } : m
  );
  if (!isSubthread(thread)) return { messages: named, ...(sends ? { line: MAIN } : {}) };
  const db = ctx.db;
  const above = db.collection<Thread>("thread").findOne({ _id: thread.parent!.thread }).value;
  const root = db.collection<Message>("message").findOne({ _id: thread.parent!.message }).value;
  // Where it starts, when something it inherited shows: the message it hangs from, when that
  // opened it, else its own first.
  const inherited = (m: Visible) => m.thread !== thread._id;
  const opens = named.some(inherited)
    ? named.findIndex((m) => m._id === root?._id || !inherited(m))
    : -1;
  if (opens >= 0) named[opens] = { ...named[opens], opens: true };
  const who = !root
    ? undefined
    : root.from === ctx.viewer?.name
    ? "your"
    : `${nameOf(root.from, namesIn(ctx, [root.from]))}'s`;
  const line = [
    `You're in a subthread${above?.title ? ` of "${above.title}"` : ""}${
      root ? `, opened from ${who} message "${opening(root)}"` : ""
    }.`,
    opens >= 0 ? `Messages before "${STARTS}" are from the thread it hangs from.` : "",
    sends ? UP : "",
  ].filter(Boolean).join(" ");
  return { line, messages: named };
}
