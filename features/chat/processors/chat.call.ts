/** A call whose last reply came in: its turn goes on (await) or is told (notify), once. */
import { defineProcessor } from "../../../runtime/mod.ts";
import type { Call } from "../collections/call.ts";

export default defineProcessor({
  on: "call.updated",
  // The change that emptied what it waits for: one event, however replies came in.
  where: { changed: "pending", "doc.pending.0": { $exists: false } },
  key: (event) => (event.data.doc as Call)._id,
  run: async (ctx, event) => {
    const call = event.data.doc as Call;
    const system = ctx.as();
    if (call.mode === "await") {
      // The turn parked on it resumes once nothing else is owed it (a repeat pulls nothing).
      await system.db.collection("wait").updateOne(
        { _id: `${call.turn}:wait` },
        { $pull: { waitingFor: call._id } },
      );
      return;
    }
    if (call.silent || !call.settledBy) return;
    // One wake per call, however many times this runs: the event's id is the call's. It works for
    // the person its turn worked for, not for whoever answered.
    await system.emit("turn.requested", {
      thread: call.thread,
      agent: call.agent,
      trigger: call.settledBy,
      hops: call.replyHops ?? call.hops,
      ...(call.by ? { by: call.by } : {}),
    }, { id: `${call._id}:settled` });
  },
});
