/**
 * `computer.engine.logout`: signs a plan's CLI out on one of the person's
 * computers: it runs the CLI's own sign-out there, for every plan's CLI,
 * and checks it (see lib/program/agents/engines.ts); then what the computer
 * says of it is kept, so the plan shows signed out and Connect works again.
 *
 * Only the person themselves, on their own computers. Signing out wakes a
 * computer that sleeps; a laptop that's off must be turned on.
 */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import type { Computer } from "../collections/computer.ts";
import { type EngineName, engineStatus, signedOut } from "../lib/engines.ts";
import { failed } from "../lib/failed.ts";
import { awake } from "../lib/wake.ts";
import { WORK } from "../lib/workloads.ts";

export default defineAction({
  description:
    "Signs a plan's CLI out on one of your computers: its own sign-out, else the sign-in kept in its folder there goes",
  allow: inPerson,
  run: async (ctx, input: {
    computer: string;
    engine: EngineName;
  }) => {
    const computer = await ctx.as().db.collection<Computer>("computer")
      .findOne({ _id: input.computer, owner: ctx.actor!.id });
    if (!computer) throw forbidden("That isn't one of your computers.");
    await awake(
      ctx,
      computer,
      `${computer.name ?? "The computer"} is off: turn it on to sign out there.`,
    );
    const answer = await ctx.workers.call("computer", computer._id, WORK.agentsLogout, {
      engine: input.engine,
    });
    const error = failed(answer);
    if (error) throw error;
    const said = await engineStatus(ctx, computer._id, [input.engine]);
    if (!said) await signedOut(ctx, computer._id, input.engine);
    return { ok: true };
  },
});
