/** `forget`: offered to the agents with memory, where they have it. */
import { tool } from "../../../chat/contract.ts";
import type { Memory } from "../../collections/memory.ts";
import { now, readable, scopeFor } from "../../lib/scope.ts";
import { applies } from "../../lib/settings.ts";

export default tool({
  offer: (agent, _thread, ctx) => applies(ctx, agent),
  description: "Forget a memory that is wrong or no longer wanted, by its [id].",
  run: async (input: { id: string; why?: string }, ctx) => {
    const memories = ctx.db.collection<Memory>("memory");
    // Any memory it found, wherever: by its id.
    const { in: _, ...scope } = await scopeFor(ctx);
    const found = await memories.findOne({ _id: input.id, ...readable(scope) });
    if (!found) return `Nothing to forget: no memory ${input.id} here.`;
    await memories.updateOne({ _id: input.id }, {
      $set: {
        forgotten: now(),
        ...(input.why ? { was: `${found.text} (forgotten: ${input.why})` } : {}),
      },
      $unset: { embedding: 1 },
    });
    return `Forgotten [${input.id}].`;
  },
});
