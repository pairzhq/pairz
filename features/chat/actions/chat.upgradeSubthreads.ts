/**
 * `chat.upgradeSubthreads`: threads kept as they stand alone now. What agents answered in a
 * subthread, for an agent that asked from the thread it hangs from, is said to that agent there
 * too (`also`, `private`: people read it where it was written). A turn waiting on such an answer
 * stops waiting for it, and goes on once it waits on nothing else: who works there sends it up. An
 * answer with no words to an agent is that agent's alone to read (`private`).
 *
 * It runs once per store, as the owner first starts with it, before anything else runs (one of
 * chat's `upgrades`: a deploy), and operators call it
 * (`POST /maintenance/actions/chat.upgradeSubthreads`), with `dryRun` to see first what it would
 * do: once, since answers written after it stay where they are.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { checkOff } from "../lib/awaits.ts";
import { isMaintenance } from "../../maintenance/contract.ts";

/** What it did, or would: answers said above too, waits let go, silent answers put away. */
type Upgraded = { answers: number; waits: number; silent: number };

export default defineAction({
  description: "Keeps what agents answered and waited for in subthreads as threads stand alone now",
  allow: isMaintenance,
  run: async (ctx, input: {
    // Only reads, and says what it would do.
    dryRun?: boolean;
  }) => {
    const system = ctx.as();
    const messages = system.db.collection<Message>("message");
    const done: Upgraded = { answers: 0, waits: 0, silent: 0 };
    // Sent by a run into another thread of its conversation: what came back came from there.
    const sent = (await messages.find({ mode: { $exists: true }, home: { $exists: true } }))
      .filter((m) => !m.back && (m.subthread ?? m.thread) !== m.home!.thread);
    const by = new Map(sent.map((m) => [m._id, m]));
    const steps = await messages.find({ "awaits.0": { $exists: true } });
    const answers = (await messages.find({ replyTo: { $in: [...by.keys()] } })).filter((m) => {
      const ask = by.get(m.replyTo!)!;
      return m.to.includes(ask.from) && m.thread !== ask.home!.thread && !m.silent;
    });
    done.answers = answers.length;
    const silent = { silent: true, hops: { $gt: 1 }, private: { $ne: true } };
    done.silent = await messages.countDocuments(silent);
    for (const m of input.dryRun ? [] : answers) {
      const { state: _, told: __, knew: ___, took: ____, ...said } = m;
      const thread = by.get(m.replyTo!)!.home!.thread;
      await messages.replaceOne(
        { _id: `${m._id}:also` },
        { ...said, thread, also: m.thread, private: true },
        { upsert: true },
      );
    }
    for (const step of steps) {
      const gone = step.awaits!.filter((e) => by.has(e.slice(0, e.indexOf("\n"))));
      done.waits += gone.length;
      const ask = by.get(gone[0]?.slice(0, gone[0].indexOf("\n")));
      if (ask && !input.dryRun) await checkOff(system, step._id, gone, ask.home!);
    }
    if (!input.dryRun) await messages.updateMany(silent, { $set: { private: true } });
    // As an upgrade (the system's call): it says what it did, and nothing when there was nothing.
    if (done.answers || done.waits || done.silent || ctx.actor) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "chat.upgradeSubthreads",
        dryRun: input.dryRun === true,
        ...done,
        at: new Date().toISOString(),
      }));
    }
    return done;
  },
});
