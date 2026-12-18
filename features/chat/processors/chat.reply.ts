/**
 * `chat.reply`: what a message to agents starts, just after its commit.
 *
 * - **A reply to what a run sent with a mode** (found by `replyTo`) goes back
 *   to that run, whoever wrote it and wherever: in `await` mode it checks
 *   its entry off the step that sent it, and the run resumes once nothing
 *   is left (lib/awaits.ts); in `notify` mode it wakes the run's agent at
 *   home (a notification: its run answers nobody, and doesn't run if a run
 *   of that agent there already read the reply: chat.turn's take-in rule).
 *   A person's reply that wakes it is a turn of its own, answered as theirs.
 *   Nothing goes back to a stopped run, but a person's message is still a
 *   turn of its own.
 * - **Anything else** starts a turn for each agent it's to, in its thread
 *   (or the subthread hanging from it): `<message>:<agent>`, or, sent with
 *   `quiet`, once its sender has been quiet that long (`chat.quiet`). An
 *   agent doesn't start itself where it is; handed between spaces, it's
 *   other work. A stopped answer starts nothing. People get no turns.
 *
 * The hop limit isn't checked here: agents' messages to agents pass it as
 * they're sent (`chat.post`).
 */
import { type Context, defineProcessor } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { agentsNamed } from "../lib/agents.ts";
import { awaitOf, checkOff, owedOf } from "../lib/awaits.ts";
import { quietId } from "../lib/delivery.ts";
import { DELEGATED } from "../lib/types.ts";

export default defineProcessor({
  on: "message.created",
  // What people and agents say to someone, from now on: not a step, not one with no hops (an
  // imported conversation starts nothing), not the system's (a job's end wakes its agent itself).
  where: {
    "doc.private": { $ne: true },
    "doc.hops": { $exists: true },
    "doc.from": { $ne: "system" },
    "doc.to.0": { $exists: true },
  },
  // A thread's messages in order: a burst sets its quiet timer again, latest last.
  key: (event) => String((event.data.doc as Message).thread),
  start: "now",
  run: (ctx, event) => reply(ctx, event.data.doc as Message),
});

async function reply(ctx: Context, m: Message) {
  const agents = await agentsNamed(ctx, m.to);
  const named = m.to.filter((name) => agents[name]);
  if (!named.length) return;
  const system = ctx.as();
  // What it replies to, sent by a run with a mode, to its agent: it goes back to that run.
  const sent = m.replyTo
    ? await system.db.collection<Message>("message").findOne({ _id: m.replyTo })
    : null;
  const owed = sent?.mode && sent.home && sent.turn && named.includes(sent.from)
    ? owedOf(sent, m)
    : undefined;
  for (const name of named) {
    if (sent && owed && name === sent.from) {
      await back(ctx, system, sent, m, owed);
      continue;
    }
    if (m.stopped || (name === m.from && m.via?.kind !== DELEGATED)) continue;
    await start(ctx, m, name);
  }
}

/** A reply to what a run sent with a mode: it checks off its wait, or wakes its agent at home. */
async function back(ctx: Context, system: Context, sent: Message, m: Message, owed: string) {
  const home = sent.home!;
  const over = await system.db.collection<Message>("message").findOne({
    _id: `${sent.turn}:reply`,
  });
  if (over?.stopped) {
    // Nothing goes back to a stopped run; a person's message is still a turn of its own.
    if (m.hops === 0) await start(ctx, m, sent.from);
    return;
  }
  if (sent.mode === "await") {
    return await checkOff(system, sent.step!, [awaitOf(sent._id, owed)], home);
  }
  // A stopped answer wakes nobody: its run was stopped, and so was what it was asked.
  if (m.stopped) return;
  // A person's reply is theirs to be answered; an agent's (its answer) is a notification, which
  // answers nobody. Either works for whom the run worked, never for who replied.
  const person = m.hops === 0;
  await system.emit("turn.requested", {
    thread: home.thread,
    agent: sent.from,
    trigger: m._id,
    hops: m.hops,
    ...(person ? {} : { notified: m.at }),
    ...(home.by ? { by: home.by } : {}),
  }, { id: person ? `${m._id}:${sent.from}` : `${m._id}:${sent.from}:notified` });
}

/** A turn for `agent`, where the message is (or the subthread hanging from it). */
async function start(ctx: Context, m: Message, agent: string) {
  const where = m.subthread ?? m.thread;
  const turn = { thread: where, agent, trigger: m._id, hops: m.hops ?? 0 };
  // Its sender may write on a while (a customer who writes in bursts): each of their messages
  // sets the timer again, in its place, so the agent answers them all, once.
  if (m.quiet) {
    await ctx.schedule("chat.quiet", turn, {
      at: Date.parse(m.at) + m.quiet,
      id: quietId(where, m.from, agent),
    });
    return;
  }
  await ctx.emit("turn.requested", turn, { id: `${m._id}:${agent}` });
}
