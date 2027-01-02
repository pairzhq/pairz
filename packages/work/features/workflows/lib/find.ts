/**
 * Choosing a card among all its asker sees, in every workflow: the latest made
 * first, or those whose titles have each word typed, whatever its case or
 * accents. It goes from the latest back and stops once it has enough, so with
 * nothing typed it reads as little however many cards there are; words that
 * few titles have are looked for in every card's.
 */
import type { Filter, ReadContext } from "pairz";
import type { Card, LinkedCard } from "../contract.ts";
import { fold } from "./columns.ts";
import { shownAs } from "./linked.ts";

/** How many are offered, unless more are asked for. */
const OFFERED = 20;

/** Letters that are written with accents too, as a pattern finds them either way. */
const ACCENTED: Record<string, string> = {
  a: "aáàâãäå",
  c: "cç",
  e: "eéèêë",
  i: "iíìîï",
  n: "nñ",
  o: "oóòôõö",
  u: "uúùûü",
  y: "yýÿ",
};

/** A word as a pattern that finds it in any case, with or without accents. */
const loosely = (word: string) =>
  [...word].map((letter) =>
    ACCENTED[letter]
      ? `[${ACCENTED[letter]}${ACCENTED[letter].toUpperCase()}]`
      : letter.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  ).join("");

/** Titles that have each word typed. */
export const titled = (typed: string): Filter[] =>
  fold(typed).split(" ").filter(Boolean)
    .map((word) => ({ title: { $regex: loosely(word), $options: "i" } }));

export async function chosen(
  ctx: Pick<ReadContext, "db" | "call">,
  { typed = "", workflow, not, limit = OFFERED }: {
    typed?: string;
    /** Only this workflow's. */
    workflow?: string;
    /** Not this card: the one that's to point to it. */
    not?: string;
    limit?: number;
  },
): Promise<LinkedCard[]> {
  const asked: Filter[] = [
    ...(workflow ? [{ workflow }] : []),
    ...(not ? [{ _id: { $ne: not } }] : []),
    ...titled(typed),
  ];
  const found = await ctx.db.collection<Card>("card").find(
    asked.length ? { $and: asked } : {},
    { sort: { at: -1 }, limit, projection: { description: 0 } },
  );
  const shown = await shownAs(ctx, found);
  return found.flatMap((card) => shown.get(card._id) ?? []);
}
