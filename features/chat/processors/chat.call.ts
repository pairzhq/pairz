/** A call whose last reply came in: its turn goes on (await) or is told (notify), once. */
import { defineProcessor } from "../../../runtime/mod.ts";
import type { Call } from "../collections/call.ts";

export default defineProcessor({
  on: "call.updated",
  // The change that emptied what it waits for: one event, however replies came in.
  where: { changed: "pending", "doc.pending.0": { $exists: false } },
  // One turn's calls one at a time: the last of a park to settle sees all the others settled.
  key: (event) => (event.data.doc as Call).turn ?? (event.data.doc as Call)._id,
  run: async (ctx, event) => {
    const call = event.data.doc as Call;
    const system = ctx.as();
    // Settled without waking anyone: a stop (its turn answered "(stopped)"), or past the hop limit.
    if (call.silent) return;
    if (call.mode === "await") {
      // The turn parked on it resumes once nothing else of that park is owed.
      const calls = system.db.collection<Call>("call");
      const park = call.parked
        ? await calls.find({ turn: call.turn, parked: call.parked })
        : [call];
      if (park.some((c) => c.pending.length > 0 || c.silent)) return;
      // Its calls that asked run again first, as themselves (see chat.turn's `again`). One resume
      // per park, however many of its calls settle at once: the event's id is the park's.
      const asked = park.some((c) => c.kind === "ask");
      await system.emit("turn.requested", {
        thread: call.thread,
        agent: call.agent,
        trigger: call.trigger,
        hops: call.hops,
        turn: call.turn,
        ...(asked ? { step: call.parked } : {}),
        ...(call.by ? { by: call.by } : {}),
      }, { id: `${call.turn}:${call.parked ?? call._id}:resumed` });
      return;
    }
    if (!call.settledBy) return;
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
