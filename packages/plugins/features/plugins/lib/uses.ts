/**
 * What of a plugin's prices names a board's columns and fields: a rule holds
 * them by id, so a column taken off stops what's charged when a card enters
 * it, and a field, what's worked out from it.
 */
import { type Context, grant, type PriceRule } from "pairz";
import type { Install } from "../contract.ts";
import { columnsHeld, fieldsHeld, heldTo } from "./filters.ts";
import { fieldsOf } from "./formula.ts";

/** What uses a board, as the boards feature asks it (its `BoardUse`). */
type Use = { name: string; column?: string; field?: string };

/** The field of a card's own a path reads, if it's one: `doc.fields.pages` reads `pages`. */
const fieldIn = (path: string) => /^\$?doc\.fields\.([^.]+)/.exec(path)?.[1];

/** Each price held to a board, by the column and the field it names, said by its plugin. */
export async function usesOnBoard(board: { _id: string }, ctx: Context): Promise<Use[]> {
  if (!ctx.describe().collections.priceRule) return [];
  const system = ctx.as(grant("plugins"));
  const rules = (await system.db.collection<Omit<PriceRule, "_id">>("priceRule").find({}))
    .filter(({ where }) => heldTo(where, "doc.board").includes(board._id));
  if (!rules.length) return [];
  const installs = await system.db.collection<Install>("pluginInstall").find({
    _id: { $in: [...new Set(rules.map(({ install }) => install))] },
  });
  return rules.flatMap(({ install, plugin, where, once, cost, price }): Use[] => {
    const title = installs.find(({ _id }) => _id === install)?.title ?? plugin;
    const name = `the prices of “${title}”`;
    const fields = [once ?? "", ...fieldsOf(cost as never), ...fieldsOf(price as never)]
      .flatMap((path) => fieldIn(path) ?? []);
    return [
      ...columnsHeld(where).map((column) => ({ name, column })),
      ...[...new Set([...fieldsHeld(where), ...fields])].map((field) => ({ name, field })),
    ];
  });
}
