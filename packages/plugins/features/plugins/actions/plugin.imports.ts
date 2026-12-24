/**
 * `plugin.imports`: the plugins brought from outside to a space, for who
 * manages it; or, with no space, all that wait for a yes and those whose
 * source took them down, for the org's owners and admins. Unrecorded.
 */
import { defineAction, forbidden, people } from "pairz";
import { may } from "pairz/features/spaces/contract";
import { approves, runsIt } from "../lib/outside/approve.ts";
import { settingsOf } from "../lib/outside/get.ts";
import { importsOf } from "../lib/outside/imports.ts";
import { listedImports } from "../lib/outside/reading.ts";

export default defineAction({
  description: "Lists the plugins brought from outside, and those that wait for a yes",
  record: false,
  allow: people,
  run: async (ctx, { space }: {
    /** @minLength 1 */
    space?: string;
  }) => {
    const on = !!settingsOf(ctx);
    if (space === undefined) {
      if (!await runsIt(ctx)) throw forbidden("Only the org's owners and admins see all of them.");
      const all = await importsOf(ctx).find({}, { sort: { at: -1 } });
      return {
        on,
        approves: true,
        imports: await listedImports(ctx, all.filter((one) => one.waiting || one.gone)),
      };
    }
    const decides = await approves(ctx, space);
    // What waits is between those who bring it and those who decide on it.
    if (!decides && !await may(ctx, "manage", space)) return { on, approves: false, imports: [] };
    const all = await importsOf(ctx).find({ space }, { sort: { title: 1 } });
    return { on, approves: decides, imports: await listedImports(ctx, all) };
  },
});
