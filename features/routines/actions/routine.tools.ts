/** `routine.tools`: the tools a routine of a space may call with no agent, for its form. */
import { defineAction, forbidden, people } from "../../../runtime/mod.ts";
import { toolsIn } from "../lib/routines.ts";
import { may } from "../../spaces/contract.ts";

export default defineAction({
  description: "The tools a routine in a space can call with no agent",
  allow: people,
  record: false,
  run: async (ctx, input: {
    /** @minLength 1 */
    in: string;
    // For one that an event starts, whose work uses no person's own apps.
    event?: boolean;
  }) => {
    if (!await may(ctx, "write", input.in)) {
      throw forbidden("Only those who may write in this space make routines there.");
    }
    return Object.entries(await toolsIn(ctx, input.in, input.event)).map(([name, tool]) => ({
      name,
      ...(tool.title ? { title: tool.title } : {}),
      description: tool.description,
      ...(tool.input ? { input: tool.input } : {}),
    }));
  },
});
