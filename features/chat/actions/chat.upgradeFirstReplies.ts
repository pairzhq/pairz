/**
 * `chat.upgradeFirstReplies`: a message a person's reply under it opened a
 * subthread from, before rc.107, gets that reply as rc.107 writes it
 * (`firstReply`, see `chat.hung`): agents then read the subthread there,
 * where it came, and the message as they were sent it. The reply is the
 * subthread's first message (its `opened`); a subthread an agent opened
 * starts with the message itself, and keeps nothing.
 *
 * It runs once per store, as the owner first starts with it, before anything
 * else runs (one of chat's `upgrades`: a deploy), and operators call it
 * (`POST /maintenance/actions/chat.upgradeFirstReplies`), with `dryRun` to
 * see first what it would do. Safe to run again: a message that says its
 * first reply keeps it.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Thread } from "../collections/thread.ts";
import { isSubthread } from "../lib/chat-of.ts";
import { isMaintenance } from "../../maintenance/contract.ts";

/** What it did, or would: subthreads read, those a reply opened, messages marked. */
type Upgraded = { subthreads: number; replied: number; marked: number };

export default defineAction({
  description: "Marks the messages people opened subthreads under with the reply that opened them",
  allow: isMaintenance,
  run: async (ctx, input: {
    // Only reads, and says what it would do.
    dryRun?: boolean;
  }) => {
    const system = ctx.as();
    // Read once: forks that hang from a message, with what each opened with.
    const forks = await system.db.collection<Thread>("thread").find(
      { fork: true, "parent.message": { $exists: true } },
      { projection: { _id: 1, fork: 1, parent: 1, opened: 1 } },
    );
    const subthreads = forks.filter(isSubthread);
    const replied = subthreads.filter((t) => t.opened && t.opened !== t.parent!.message);
    const done: Upgraded = { subthreads: subthreads.length, replied: replied.length, marked: 0 };
    if (!input.dryRun) {
      const messages = system.db.collection("message");
      for (const t of replied) {
        const { modifiedCount } = await messages.updateOne(
          { _id: t.parent!.message, subthread: t._id, firstReply: { $exists: false } },
          { $set: { firstReply: t.opened } },
        );
        done.marked += modifiedCount;
      }
    }
    // As an upgrade (the system's call): it says what it did, and nothing when there was nothing.
    if (done.replied || ctx.actor) {
      console.log(JSON.stringify({
        severity: "NOTICE",
        migration: "chat.upgradeFirstReplies",
        dryRun: input.dryRun === true,
        ...done,
        at: new Date().toISOString(),
      }));
    }
    return done;
  },
});
