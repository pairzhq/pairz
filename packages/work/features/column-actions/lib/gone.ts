/**
 * Whether the columns a routine starts at are still there, as a sentence
 * people read when they aren't: on its page, once it's paused for it, and
 * when they turn it on again. Read as the system: it says only that.
 */
import type { Context } from "pairz";
import type { Routine } from "pairz/features/routines/contract";
import type { Workflow } from "../../workflows/contract.ts";
import { cardsOf } from "./entering.ts";

/** Why no card can enter where this routine starts; nothing, when one can or it names no workflow. */
export async function gone(
  routine: Pick<Routine, "in" | "schedule">,
  ctx: Context,
): Promise<string | undefined> {
  const { workflows, columns } = cardsOf(routine) ?? {};
  if (!workflows) return undefined;
  const found = await ctx.as().db.collection<Workflow>("workflow").find({
    in: { $in: routine.in },
    _id: { $in: workflows },
  });
  if (!found.length) return "Its workflow was deleted.";
  const used = found.filter((workflow) => !workflow.archived);
  if (!used.length) return `Its workflow, “${found[0].name}”, is archived.`;
  if (!columns || used.some((b) => b.columns.some((c) => columns.includes(c.id)))) return undefined;
  return `Its column was taken off “${used[0].name}”.`;
}
