/** `list_routines`, for agents: this space's routines, or another's it can read. */
import { tool } from "../../../chat/contract.ts";
import type { Listed } from "../../collections/routine.ts";
import { type In, line, offer, whereFor } from "../../lib/tools.ts";
import { namesFor } from "../../../spaces/contract.ts";

export default tool({
  code: true,
  annotations: { readOnly: true },
  offer,
  description: "The routines in this space: what each sends, to whom, when it runs next. In " +
    "another space you can read, give in (its id), or * for the org's.",
  run: async (input: { in?: In }, ctx) => {
    const where = await whereFor(ctx, input.in, "read");
    if ("missing" in where) return where.missing;
    const found = await where.as.db.collection("routine").query<Listed[]>("list", {
      in: where.space,
    });
    const names = await namesFor(ctx, found.map((r) => r.by));
    return found.length
      ? found.map((r) => line(r, names)).join("\n")
      : "No routines here yet. You can make one with schedule_routine.";
  },
});
