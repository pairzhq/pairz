/**
 * What of other features uses a board's columns and fields (`boardUses`, see
 * contract.ts): asked before one is taken off, so whoever does it is told
 * what it would stop, by name, and says to go on (`confirm`); and what a card
 * entering a column starts, as `read_board` tells agents.
 */
import { type Context, failure } from "pairz";
import type { Board, BoardUse, BoardUses } from "../contract.ts";

/** Everything that uses this board's columns or fields, as each feature says. */
export async function usesOf(ctx: Context, board: Board): Promise<BoardUse[]> {
  const sources = Object.values((ctx.resources.boardUses ?? {}) as Record<string, BoardUses | null>)
    .filter((source) => !!source);
  const its = { _id: board._id, in: board.in };
  const found = await Promise.all(sources.map((source) => source.find(its, ctx)));
  return found.flat();
}

/** Names in a sentence: "a, b and c". */
export const inWords = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** Refuses taking off what's in use (`in_use`), naming what uses it (`detail.uses` says it alone). */
export function unused(
  uses: BoardUse[],
  removed: { columns: { id: string; name: string }[]; fields: { id: string; name: string }[] },
): void {
  const said = (one: { id: string; name: string }, kind: "column" | "field") => {
    const by = [...new Set(uses.filter((u) => u[kind] === one.id).map((u) => u.name))];
    return by.length ? [`“${one.name}” is used by ${inWords(by)}.`] : [];
  };
  const all = [
    ...removed.columns.flatMap((c) => said(c, "column")),
    ...removed.fields.flatMap((f) => said(f, "field")),
  ].join(" ");
  if (!all) return;
  throw failure("in_use", `${all} Confirm to take it off anyway.`, {
    public: true,
    detail: { uses: all },
  });
}
