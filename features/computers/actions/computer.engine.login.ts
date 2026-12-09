/**
 * `computer.engine.login`: signs a plan's CLI in on one of the person's
 * computers (see lib/engines.ts), step by step: it runs the CLI's own
 * sign-in there and is asked again until it's done. On a laptop the CLI
 * opens their browser itself; elsewhere (a cloud computer) it says a link,
 * and the code its page shows goes back to it as `input`. Nothing of the
 * sign-in is kept here: only whether it's done. Asked to (`install`), it
 * first runs the CLI's official installer there when the CLI is missing
 * (macOS and Linux; `INSTALL`, never a command from the caller): the
 * person's click is the consent. A cloud computer signed in to a plan isn't
 * shared with others' agents, so one that's shared that way signs in none.
 *
 * Only the person themselves, on their own computers. Signing in wakes a
 * computer that sleeps; a laptop that's off must be turned on.
 */
import { defineAction, forbidden, inPerson } from "../../../runtime/mod.ts";
import type { Computer } from "../collections/computer.ts";
import { type EngineName, ENGINES, engineStatus, sharedWithOthers } from "../lib/engines.ts";
import { failed } from "../lib/failed.ts";
import { INSTALL } from "../lib/install.ts";
import { awake } from "../lib/wake.ts";
import { type LoginState, WORK } from "../lib/workloads.ts";

export default defineAction({
  description: "Signs a plan's CLI in on one of your computers, step by step",
  // What's typed is a sign-in code: never recorded.
  record: false,
  // Written by hand: `engine` is an enum without a `type`, which a type would add.
  input: {
    type: "object",
    properties: {
      computer: { type: "string" },
      engine: { enum: [...ENGINES] },
      /** What the CLI asks for (the code the sign-in page shows). */
      input: { type: "string", maxLength: 4096 },
      /** Stops a sign-in under way. */
      stop: { type: "boolean" },
      /** Installs the CLI first, with its official installer, when it's missing there (not on Windows). */
      install: { type: "boolean" },
    },
    required: ["computer", "engine"],
    additionalProperties: false,
  },
  allow: inPerson,
  run: async (ctx, input): Promise<LoginState> => {
    const computer = await ctx.as().db.collection<Computer>("computer")
      .findOne({ _id: input.computer, owner: ctx.actor!.id });
    if (!computer) throw forbidden("That isn't one of your computers.");
    if (await sharedWithOthers(ctx, computer._id)) {
      throw forbidden(
        "Others' agents work on this computer as you: your plan's sign-in would be theirs to reach.",
      );
    }
    await awake(ctx, computer, "The computer is offline.");
    const answer = await ctx.workers.call<LoginState>("computer", computer._id, WORK.agentsLogin, {
      engine: input.engine,
      ...(input.input !== undefined ? { input: input.input } : {}),
      ...(input.stop ? { stop: true } : {}),
      ...(input.install ? { install: INSTALL[input.engine as EngineName] } : {}),
    });
    const error = failed(answer);
    if (error) throw error;
    if (answer.state !== "done") return answer;
    // Done: what's true there now, kept, and whether its CLI is there (an installer may have failed).
    const said = (await engineStatus(ctx, computer._id, [input.engine as EngineName]))
      ?.[input.engine as EngineName];
    return said ? { ...answer, installed: said.installed } : answer;
  },
});
