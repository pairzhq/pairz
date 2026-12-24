/**
 * Whether the columns a routine starts at are still there, as a sentence
 * people read when they aren't: on its page, once it's paused for it, and
 * when they turn it on again. Read as the system: it says only that.
 */
import type { Context } from "pairz";
import type { Routine } from "pairz/features/routines/contract";
import type { Board } from "../../boards/contract.ts";
import { cardsOf } from "./entering.ts";

/** Why no card can enter where this routine starts; nothing, when one can or it names no board. */
export async function gone(
  routine: Pick<Routine, "in" | "schedule">,
  ctx: Context,
): Promise<string | undefined> {
  const { boards, columns } = cardsOf(routine) ?? {};
  if (!boards) return undefined;
  const found = await ctx.as().db.collection<Board>("board").find({
    in: routine.in,
    _id: { $in: boards },
  });
  if (!found.length) return "Its board was deleted.";
  const used = found.filter((board) => !board.archived);
  if (!used.length) return `Its board, “${found[0].name}”, is archived.`;
  if (!columns || used.some((b) => b.columns.some((c) => columns.includes(c.id)))) return undefined;
  return `Its column was taken off “${used[0].name}”.`;
}
