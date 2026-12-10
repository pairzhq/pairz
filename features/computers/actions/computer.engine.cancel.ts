/**
 * `computer.engine.cancel` `{ computer, session }`: stops what an agent's
 * model call is doing on its person's plan, on their computer (see
 * `computer.engine`). Only the person's own, while it's online.
 */
import { defineAction, people, personOf } from "../../../runtime/mod.ts";
import { failed } from "../lib/failed.ts";
import { WORK } from "../lib/workloads.ts";

export default defineAction({
  description: "Stops what an agent's model call is doing on its person's plan",
  allow: people,
  run: async (ctx, input: { computer: string; session: string }) => {
    const person = personOf(ctx.actor);
    const computer = person
      ? await ctx.as().db.collection("computer").findOne({ _id: input.computer, owner: person })
      : null;
    if (!computer?.online) return { ok: false };
    const answer = await ctx.workers.call("computer", input.computer, WORK.agentsCancel, {
      session: input.session,
    });
    const error = failed(answer);
    if (error) throw error;
    return { ok: true };
  },
});
