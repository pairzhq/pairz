/**
 * Who answers a message that names nobody: a conversation's default
 * responder. A thread says its own (`agents`: one, or none, "No agent"); one
 * that says nothing follows what it hangs from: a subthread, the thread it's
 * in; a chat's notes, their chat; anything else, its space (`space.agent`,
 * through the roster). One chosen that no longer answers there is passed
 * over, as if nobody had chosen it. `chat.send`, agents' own messages to
 * another chat and front ends (`thread.agents`, with `thread`) all ask here,
 * so what a page says is where a message goes.
 */
import { failure, type ReadContext } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { agentsNamed, type Roster } from "./agents.ts";
import { isSubthread, rootOf } from "./chat-of.ts";

type Reads = Pick<ReadContext, "db" | "resources" | "call">;

const threadOf = (ctx: Reads, id: string) =>
  ctx.db.collection<Thread>("thread").findOne({ _id: id });

const worksIn = (roster: Roster) => (name: string) => roster.open || roster.here.includes(name);

/** Throws unless each of `asked` is an agent that answers there (`not_here`). */
export async function mustAnswer(ctx: Reads, asked: string[], roster: Roster): Promise<void> {
  const agents = await agentsNamed(ctx, asked);
  const away = asked.filter((name) => !agents[name] || !worksIn(roster)(name));
  if (!away.length) return;
  throw failure(
    "not_here",
    `${away.join(", ")} ${away.length === 1 ? "doesn't" : "don't"} answer in that space.`,
    { public: true },
  );
}

/** Who answers in `thread` by default, where `roster` says who works there. */
export async function respondersIn(
  ctx: Reads,
  thread: Thread | null,
  roster: Roster,
): Promise<string[]> {
  const seen = new Set<string>();
  for (let at = thread; at && !seen.has(at._id);) {
    seen.add(at._id);
    const own = at.agents?.filter(worksIn(roster));
    if (own?.length || at.agents?.length === 0) return own!;
    const up = at.about ?? (isSubthread(at) ? at.parent!.thread : undefined);
    at = up ? await threadOf(ctx, up) : null;
  }
  return roster.default;
}

/**
 * The agent a thread hanging from `root` is with, as its first reply makes
 * it: whoever wrote that message, an agent working there.
 */
export async function authorOf(
  ctx: Reads,
  root: Message,
  roster: Roster,
): Promise<string | undefined> {
  if (!worksIn(roster)(root.from)) return undefined;
  return (await agentsNamed(ctx, [root.from]))[root.from] ? root.from : undefined;
}

/** `respondersIn`, by the thread's id: one its first reply hasn't made yet too (`<message>:sub`). */
export async function respondersOf(ctx: Reads, id: string, roster: Roster): Promise<string[]> {
  const thread = await threadOf(ctx, id);
  const under = thread ? undefined : rootOf(id);
  const root = under ? await ctx.db.collection<Message>("message").findOne({ _id: under }) : null;
  if (!root) return await respondersIn(ctx, thread, roster);
  const author = await authorOf(ctx, root, roster);
  return author ? [author] : await respondersIn(ctx, await threadOf(ctx, root.thread), roster);
}
