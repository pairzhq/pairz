/**
 * `card.place`: the order that puts a card at a place in a column: just before
 * or after another card, or at its top or bottom (unless said: the top of a
 * finished column, the bottom of any other). It's the midpoint of its new
 * neighbours' orders; when there's no room left between them, the whole column
 * is read and numbered again.
 *
 * A column has one order for every space that sees it, so its neighbours are
 * read whoever's they are: only other Actions call it, in their commit, and it
 * says nothing of them.
 */
import { defineAction } from "pairz";
import type { Card, Place, Workflow } from "../contract.ts";
import { invalid } from "../lib/errors.ts";
import { between, byOrder, indexOf, orderAt, placeIn, usual } from "../lib/order.ts";

export default defineAction({
  description: "Finds a card's place in a column",
  as: "workflows",
  atomic: true,
  record: false,
  // No `allow`: only code calls it. Off the record: others are numbered again as they stood.
  run: async (ctx, { workflow, column: id, card = "", before, after, at }: {
    workflow: string;
    column: string;
    // The card itself, when it's there already.
    card?: string;
    before?: string;
    after?: string;
    at?: "top" | "bottom";
  }): Promise<{ order: number }> => {
    const cards = ctx.db.collection<Card>("card");
    const found = await ctx.db.collection<Workflow>("workflow").findOne({ _id: workflow });
    const column = found?.columns.find((c) => c.id === id);
    if (!column) throw invalid("That column was just removed.");
    const place: Place = placeIn(
      column,
      before !== undefined ? { before } : after !== undefined ? { after } : {
        at: at ?? usual(column),
      },
    );
    const beside = before ?? after;
    const neighbour = beside === undefined ? undefined : await cards.findOne({ _id: beside });
    if (neighbour === null) throw invalid("That card isn't in this workflow any more.");
    const here = { workflow, column: column.id };
    /** The order of its first card (`1`) or last (`-1`), or of the next that way `from` another. */
    const nearest = async (way: 1 | -1, from?: Card) =>
      (await cards.find({
        ...here,
        _id: { $nin: [card, ...(from ? [from._id] : [])] },
        ...(from ? { order: { [way > 0 ? "$gte" : "$lte"]: from.order } } : {}),
      }, { sort: { order: way }, limit: 1 }))[0]?.order;
    const fits = neighbour
      ? "before" in place
        ? between(await nearest(-1, neighbour), neighbour.order)
        : between(neighbour.order, await nearest(1, neighbour))
      : "at" in place && place.at === "top"
      ? between(undefined, await nearest(1))
      : between(await nearest(-1), undefined);
    if (fits !== undefined) return { order: fits };
    const others = byOrder(await cards.find({ ...here, _id: { $ne: card } }));
    const { order, renumbered } = orderAt(others, indexOf(others, place));
    for (const [id, fresh] of Object.entries(renumbered)) {
      await cards.updateOne({ _id: id }, { $set: { order: fresh } }, { writeConcern: { w: 0 } });
    }
    return { order };
  },
});
