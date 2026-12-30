/**
 * `chat.replied`: what a reply to a message a run sent with a mode does to
 * that run, in the commit that writes the reply (lib/delivery.ts
 * `deliver`), as the system, for whom the run worked (`home.by`): waited
 * for, it checks its entry off the step that sent it, and the run resumes
 * once none is left (lib/awaits.ts); else it wakes the run's agent, there.
 *
 * It answers whether its check-off may have missed the step (`missed`: not
 * written yet, or written after the check-off ran): its writer checks again
 * once its commit is in. Internal, atomic and unrecorded: the reply is on
 * the record.
 */
import { defineAction, principalOf } from "../../../runtime/mod.ts";
import { checkOff, type Home } from "../lib/awaits.ts";
import type { Message } from "../collections/message.ts";
import type { Integer } from "../lib/types.ts";

// What came back, and to which run. Its comments are `//`: a doc comment would be a description
// its schema never had.
export type Replied = {
  // The reply, and its hops.
  reply: string;
  hops: Integer;
  // The agent whose run sent what it replies to.
  agent: string;
  // What the turn it wakes answers.
  trigger: string;
  // Waited for: the step that sent it, and the entry this reply checks off there.
  step?: string;
  entry?: string;
  // Where the run works, what it answers, its hops, whom it works for.
  home: {
    thread: string;
    trigger: string;
    hops: Integer;
    by?: { kind: string; id: string; [field: string]: unknown };
    [field: string]: unknown;
  };
};

export default defineAction({
  atomic: true,
  // Its reply is on the record; this is what writing it does.
  record: false,
  run: async (ctx, input: Replied): Promise<{ missed?: true }> => {
    const system = ctx.as();
    const home = input.home as Home;
    if (input.step && input.entry) {
      // Checked off already (a later answer to what was asked: a job's end woke its agent for
      // it): its run went on without it, so it wakes a turn, below.
      const step = await system.db.collection<Message>("message").findOne({ _id: input.step });
      if (!step?.awaits || step.awaits.includes(input.entry)) {
        const found = await checkOff(system, input.step, [input.entry], home);
        return found ? {} : { missed: true };
      }
    }
    // A person's reply is theirs to be answered, on their own authority; an agent's works for
    // whom the run worked.
    const person = input.hops === 0;
    const by = person ? principalOf(ctx.actor) : home.by;
    await system.emit("turn.requested", {
      thread: home.thread,
      agent: input.agent,
      trigger: input.trigger,
      hops: input.hops,
      ...(person ? {} : { woke: input.reply }),
      ...(by ? { by } : {}),
    }, { id: `${input.reply}:${input.agent}` });
    return {};
  },
});
