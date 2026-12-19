/**
 * Where an agent's run is, as its prompt says it (`llm.thread`). In a
 * subthread, a line says so: the thread it hangs from and the message that
 * opened it; and a marker shows where it starts, after what it inherited from
 * there, before that message. A reply written elsewhere than the run's place
 * (the `visible` query's `elsewhere`) says where (`llm.message`'s label). All
 * of it in two reads a prompt at most, made together: the threads, and the
 * messages subthreads hang from (and, in a subthread, the name of who opened
 * it). A conversation that's neither reads nothing more. In the main
 * conversation, an agent that sends messages is told where it is too (`MAIN`):
 * what it answers there, the agents it sent work to elsewhere don't read.
 */
import type { ViewContext } from "../../../runtime/mod.ts";
import type { Message, Visible } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { nameOf, namesIn } from "../../spaces/contract.ts";
import { isSubthread, rootOf } from "./chat-of.ts";
import { gist } from "./conversations.ts";
import { said } from "./summary.ts";

/**
 * Where a message the prompt shows was written, when that isn't the run's
 * place: a subthread (what opened it), the conversation the run's subthread
 * hangs from, or another conversation (its title).
 */
export type Written = { subthread: string; id: string } | { main: true } | { other: string };

/**
 * A message as the prompt's View hands it to `llm.message`: where it was
 * written (`written`), or that the run's subthread starts with it (`opens`).
 */
export type Placed = Visible & { written?: Written; opens?: true };

/** What marks where a subthread starts: before the message that opened it. */
export const STARTS = "[subthread starts here]";

/**
 * Where an agent that sends messages is, in a conversation that isn't a subthread: what it answers
 * stays there, unread by the agents it sent work to elsewhere, which it reaches by sending. Said
 * the same in every run there, so the prompt's system text stays as it was (and cached).
 */
export const MAIN = "You're in the main conversation: your answers stay in it. An agent working " +
  "in a subthread or another conversation doesn't see them, even one that wrote to you from " +
  "there; to reach one, send_message with thread: its id.";

/** A message's first words, as a subthread is named by what opened it. */
const opening = (m: Message | undefined) => gist(said(m), 60);

/**
 * The run's place said: its line (in a subthread; in the main conversation,
 * `MAIN`, to an agent that sends), and its messages with where those written
 * elsewhere were, and the marker where it starts. `sends`: the agent has
 * `send_message`, so it's told how to post up, or how to reach the others.
 */
export function placed(
  thread: Thread,
  messages: Visible[],
  ctx: ViewContext,
  sends: boolean,
): { line?: string; messages: Placed[] } {
  const sub = isSubthread(thread) ? thread.parent! : undefined;
  const away = [...new Set(messages.flatMap((m) => m.elsewhere ? [m.thread] : []))];
  const main = !sub && sends ? { line: MAIN } : {};
  if (!sub && !away.length) return { messages, ...main };
  // The threads, and the messages subthreads hang from (by their ids): read together.
  const threadIds = [...(sub ? [sub.thread] : []), ...away];
  const rootIds = [...(sub ? [sub.message] : []), ...away.flatMap((id) => rootOf(id) ?? [])];
  const threads = ctx.db.collection<Thread>("thread").find({ _id: { $in: threadIds } }).value;
  const roots = rootIds.length
    ? ctx.db.collection<Message>("message").find({ _id: { $in: rootIds } }).value
    : [];
  const byId = new Map((threads ?? []).map((t) => [t._id, t]));
  const rootById = new Map((roots ?? []).map((m) => [m._id, m]));
  const writtenIn = (id: string): Written => {
    const at = byId.get(id);
    if (at && isSubthread(at)) {
      return { subthread: at.title ?? opening(rootById.get(rootOf(id)!)), id };
    }
    if (id === sub?.thread) return { main: true };
    return { other: at?.title ?? "" };
  };
  // Where it starts, when something it inherited shows: the message that opened it, else its
  // own first (its agent sent that message, which its step shows).
  const inherited = (m: Visible) => !m.elsewhere && m.thread !== thread._id;
  const opens = sub && messages.some(inherited)
    ? messages.findIndex((m) => !m.elsewhere && (m._id === sub.message || !inherited(m)))
    : -1;
  const marked = messages.map((m, i): Placed =>
    m.elsewhere ? { ...m, written: writtenIn(m.thread) } : i === opens ? { ...m, opens: true } : m
  );
  if (!sub) return { messages: marked, ...main };
  const parent = byId.get(sub.thread);
  const root = rootById.get(sub.message);
  // Opened from its own message, the agent working here is another run of it: "your".
  const who = !root
    ? undefined
    : root.from === ctx.viewer?.name
    ? "your"
    : `${nameOf(root.from, namesIn(ctx, [root.from]))}'s`;
  const line = [
    `You're in a subthread${parent?.title ? ` of "${parent.title}"` : ""}${
      root ? `, opened from ${who} message "${opening(root)}"` : ""
    }. Your answers stay in it.`,
    opens >= 0 ? `Messages before "${STARTS}" are from the thread it hangs from.` : "",
    sends ? 'To post in the thread it hangs from, send_message with in: "parent".' : "",
  ].filter(Boolean).join(" ");
  return { line, messages: marked };
}
