/** `routine.tools`: the tools a routine of a space may call with no agent, for its form. */
import { defineAction, forbidden, people } from "../../../runtime/mod.ts";
import { toolsIn } from "../lib/routines.ts";
import { askedOf, spacesInUse } from "../lib/places.ts";
import { listFor, verbsAt } from "../../spaces/contract.ts";

/** @minLength 1 */
type Space = string;

export default defineAction({
  description: "The tools a routine in a space can call with no agent",
  allow: people,
  record: false,
  run: async (ctx, input: {
    // A space's id, or `*`; or the list of who sees it: what each of its spaces has.
    in: Space | Space[];
    // For one that an event starts, whose work uses no person's own apps.
    event?: boolean;
  }) => {
    const list = await listFor(ctx, input.in);
    if (!(await verbsAt(ctx, typeof input.in === "string" ? input.in : list)).has("write")) {
      throw forbidden("Only those who may write in this space make routines there.");
    }
    const places = typeof input.in === "string"
      ? input.in
      : askedOf(list, await spacesInUse(ctx.as()));
    return Object.entries(await toolsIn(ctx, places, input.event)).map(([name, tool]) => ({
      name,
      ...(tool.title ? { title: tool.title } : {}),
      description: tool.description,
      ...(tool.input ? { input: tool.input } : {}),
    }));
  },
});
