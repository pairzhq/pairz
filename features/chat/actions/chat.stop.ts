/**
 * `chat.stop`: stops agents' turns in a conversation, and what those turns
 * started in subthreads and other threads; every agent's, or one's. A running turn stops
 * where it is and answers with what it had written; a waiting one stops
 * waiting and answers so. Neither starts a new turn; whoever waited on them
 * resumes.
 */
import { type Context, defineAction, people } from "../../../runtime/mod.ts";
import type { Live } from "../collections/live.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import type { Wait } from "../collections/wait.ts";
import { agentsOf, rosterOf } from "../lib/agents.ts";
import { answer } from "../lib/delivery.ts";

export default defineAction({
  description: "Stops agents' turns in a conversation (and its subthreads)",
  allow: people,
  run: async (ctx, input: { thread: string; agent?: string }) => {
    // Someone stops only the conversations they reach (with the access feature).
    if (ctx.actor && !await ctx.db.collection("thread").findOne({ _id: input.thread })) {
      throw Object.assign(new Error(`No conversation "${input.thread}" to stop.`), {
        code: "forbidden",
      });
    }
    return { stopped: await stop(ctx.as(), input.thread, input.agent) };
  },
});

/**
 * Stops turns in `thread` and what they started: how many stopped. What a
 * turn sent has an id that begins with its run's (`<run>:<step>:<call>`), and
 * so do the subthread hanging from it and a new thread it opened. What hangs
 * here from a turn not yet over is that turn's work, and stops with it; any
 * other subthread (one a person opened, one a finished turn asked in) has
 * turns of its own, and they go on.
 */
async function stop(
  ctx: Context,
  thread: string,
  agent: string | undefined,
  seen = new Set<string>(),
): Promise<number> {
  if (seen.has(thread)) return 0;
  seen.add(thread);
  // What hangs from here, read before anything stops (a stopped turn answers, and is then over).
  const [asked, started] = await Promise.all([
    ctx.db.collection<Message>("message").find({ thread, subthread: { $exists: true } }),
    ctx.db.collection<Thread>("thread").find({ "parent.thread": thread, fork: { $exists: false } }),
  ]);
  const below = [
    ...asked.map((m) => ({ id: m._id, to: m.subthread! })),
    ...started.map((t) => ({ id: t._id.replace(/:thread$/, ""), to: t._id })),
  ];
  const open = await Promise.all(below.map((b) => runningOf(ctx, b.id, agent)));
  const theirs = below.filter((_, i) => open[i]);
  let stopped = 0;
  // Waiting turns first: once they answer, no reply from below resumes them.
  const waits = await ctx.db.collection<Wait>("wait").find({
    thread,
    ...(agent ? { agent } : {}),
    "waitingFor.0": { $exists: true },
  });
  for (const w of waits) {
    const run = w._id.slice(0, -":wait".length);
    await answer(ctx, w, run, "(stopped)", { stopped: true });
    stopped++;
  }
  for (const name of agent ? [agent] : await workingIn(ctx, thread)) {
    if (await ctx.cancel({ processor: "chat.turn", key: `${thread}:${name}` })) stopped++;
  }
  // What they asked in subthreads, and started apart from here (in another space too), stops too.
  for (const b of theirs) stopped += await stop(ctx, b.to, undefined, seen);
  return stopped;
}

/**
 * Whether what `sent` (`<run>:<step>:<call>`) belongs to a turn not yet over:
 * a turn's own message, one with no answer yet (`<run>:reply`). With `agent`,
 * only that agent's turn.
 */
async function runningOf(ctx: Context, sent: string, agent?: string): Promise<boolean> {
  const parts = sent.split(":");
  if (parts.length < 3) return false;
  const run = parts.slice(0, -2).join(":");
  const messages = ctx.db.collection<Message>("message");
  const [step, reply] = await Promise.all([
    messages.findOne({ turn: run }),
    messages.findOne({ _id: `${run}:reply` }),
  ]);
  return !!step && !reply && (!agent || step.from === agent);
}

/** Agents that may have a turn running in `thread`: its own, its space's, the app's, any writing. */
async function workingIn(ctx: Context, thread: string): Promise<string[]> {
  const [doc, live] = await Promise.all([
    ctx.db.collection<Thread>("thread").findOne({ _id: thread }),
    ctx.db.collection<Live>("live").find({ thread }),
  ]);
  return [
    ...new Set([
      ...Object.keys(agentsOf(ctx)),
      ...doc?.agents ?? [],
      ...(await rosterOf(ctx, doc?.in)).here,
      ...live.map((l) => l.agent),
    ]),
  ];
}
