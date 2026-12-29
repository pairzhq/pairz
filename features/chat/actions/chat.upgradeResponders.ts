/**
 * `chat.upgradeResponders`: until rc.124 every thread kept who answered in it
 * as it was made (`agents`: its space's default then, unless it was started
 * naming someone), and a people-only one said so apart (`peopleOnly`). Now
 * `agents` is only a thread's own choice (lib/responders.ts), so:
 *
 * - a people-only one says no agent answers there (`agents: []`);
 * - a channel, staff notes, a subthread under a person's message, and a chat a
 *   person started naming none of its agents follow what they're in, as does
 *   one that had nobody;
 * - a subthread under an agent's message that had nobody is with that agent;
 * - any other keeps whom it's with: a chat started with `@maya`, a routine's
 *   run, what an agent handed over, a contact's chat, a fork.
 *
 * It runs once per store, as the owner first starts with it, before anything
 * else runs (one of chat's `upgrades`: a deploy), and never again: what's
 * chosen since is people's. It logs what each thread it changed said before
 * (`was`), to put back by hand.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { handles } from "../lib/agents.ts";
import { isSubthread } from "../lib/chat-of.ts";

/** How many ids a read, a write or a line of the log takes. */
const PART = 500;

const parts = <T>(all: T[]): T[][] =>
  Array.from(
    { length: Math.ceil(all.length / PART) },
    (_, i) => all.slice(i * PART, (i + 1) * PART),
  );

/** Said by an agent: its turn's, or sent by one. */
const byAgent = (m: Message) => m.turn !== undefined || (m.hops ?? 0) > 0;

/** What a thread says of its own responder now: whom, none (`[]`), or nothing (it follows). */
function ownOf(t: Thread, opened: Message | undefined): string[] | undefined {
  if (t.peopleOnly) return [];
  if (t.channel || t.about) return undefined;
  if (isSubthread(t)) {
    if (!opened || !byAgent(opened)) return undefined;
    return t.agents?.length ? t.agents : [opened.from];
  }
  if (!t.agents?.length) return undefined;
  const theirs = !!opened && !byAgent(opened) && !opened.via && !opened.from.startsWith("contact:");
  const named = theirs ? handles(opened.text ?? "") : [];
  return theirs && !t.agents.some((name) => named.includes(name)) ? undefined : t.agents;
}

export default defineAction({
  description:
    "Has threads from before follow their space's default responder, but those with their own",
  run: async (ctx) => {
    const system = ctx.as();
    const threads = await system.db.collection<Thread>("thread").find({}, {
      projection: {
        agents: 1,
        peopleOnly: 1,
        channel: 1,
        about: 1,
        fork: 1,
        parent: 1,
        opened: 1,
      },
    });
    // What each opened with: the message a subthread hangs from, else its first.
    const openedBy = (t: Thread) => isSubthread(t) ? t.parent!.message : t.opened;
    const opened = new Map<string, Message>();
    for (const ids of parts([...new Set(threads.flatMap((t) => openedBy(t) ?? []))])) {
      const found = await system.db.collection<Message>("message").find({ _id: { $in: ids } }, {
        projection: { from: 1, text: 1, turn: 1, hops: 1, via: 1 },
      });
      for (const m of found) opened.set(m._id, m);
    }
    const changed = threads.flatMap((t) => {
      const own = ownOf(t, opened.get(openedBy(t) ?? ""));
      const same = !t.peopleOnly && JSON.stringify(own) === JSON.stringify(t.agents);
      return same ? [] : [{ thread: t, own }];
    });
    await system.transaction(async (tx) => {
      const write = (
        ids: string[],
        update: { $set?: { agents: string[] }; $unset: Record<string, ""> },
      ) => tx.db.collection("thread").updateMany({ _id: { $in: ids } }, update);
      const follow = changed.filter((c) => !c.own).map((c) => c.thread._id);
      for (const ids of parts(follow)) await write(ids, { $unset: { agents: "" } });
      for (const { thread, own } of changed.filter((c) => c.own)) {
        await write([thread._id], { $set: { agents: own! }, $unset: { peopleOnly: "" } });
      }
    });
    // It says what it did, and nothing when there was nothing.
    for (const some of parts(changed)) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "chat.upgradeResponders",
        threads: threads.length,
        changed: changed.length,
        was: Object.fromEntries(some.map(({ thread: { _id, agents, peopleOnly } }) => [
          _id,
          { ...(agents ? { agents } : {}), ...(peopleOnly ? { peopleOnly } : {}) },
        ])),
        at: new Date().toISOString(),
      }));
    }
    return { threads: threads.length, changed: changed.length };
  },
});
