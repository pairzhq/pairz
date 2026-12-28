/**
 * `chat.upgradeWaits`: the turns rc.123 left waiting for replies to what they
 * sent in `notify` mode, kept as chat keeps a wait now: each message the
 * step waits on is one its run waits for there (`mode` `await`, its `step`),
 * so its reply checks itself off, and the last one resumes the run, which
 * gives its answer. The words rc.123 said as it began to wait are a step of
 * the run (`toolCalls`, none), so it goes on after them. A turn still at work
 * needs nothing: it answers, and a reply that comes later wakes its agent.
 *
 * It runs once per store, as the owner first starts with it, before anything
 * else runs (one of chat's `upgrades`: a deploy), and operators call it
 * (`POST /maintenance/actions/chat.upgradeWaits`), with `dryRun` to see
 * first what it would do. Safe to run again: a wait it took is as chat keeps
 * them.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { isMaintenance } from "../../maintenance/contract.ts";

/** What it did, or would: steps waiting, and the messages it made waited for. */
type Upgraded = { waiting: number; sent: number };

export default defineAction({
  description: "Keeps what turns waited for in notify mode as chat keeps a wait now",
  allow: isMaintenance,
  run: async (ctx, input: {
    // Only reads, and says what it would do.
    dryRun?: boolean;
  }) => {
    const messages = ctx.as().db.collection<Message>("message");
    const steps = await messages.find(
      { "awaits.0": { $exists: true } },
      { projection: { _id: 1, awaits: 1, toolCalls: 1 } },
    );
    const done: Upgraded = { waiting: steps.length, sent: 0 };
    for (const step of steps) {
      const owed = {
        _id: { $in: step.awaits!.map((entry) => entry.slice(0, entry.indexOf("\n"))) },
        mode: "notify",
      };
      done.sent += await messages.countDocuments(owed);
      if (input.dryRun) continue;
      await messages.updateMany(owed, { $set: { mode: "await", step: step._id } });
      if (!step.toolCalls) {
        await messages.updateOne({ _id: step._id }, { $set: { toolCalls: [] } });
      }
    }
    // As an upgrade (the system's call): it says what it did, and nothing when there was nothing.
    if (done.sent || ctx.actor) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "chat.upgradeWaits",
        dryRun: input.dryRun === true,
        ...done,
        at: new Date().toISOString(),
      }));
    }
    return done;
  },
});
