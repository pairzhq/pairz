/**
 * `card.move`: moves a card, by an editor of its space (the rules say): to a
 * column (its own, unless given) and a place there: just before or after
 * another card (whose column it then joins), or at the top or bottom (unless
 * given: the top of a finished column, the bottom of any other). It takes the
 * midpoint of its new neighbours' orders; when there's no room left between
 * them, the whole column is read and numbered again. The board and those
 * neighbours are read in the same commit as the move. A card leaves the
 * board's first column only with what the board requires.
 */
import { defineAction, type Infer, people } from "pairz";
import type { Board, Card } from "../contract.ts";
import { leaves } from "../lib/board-fields.ts";
import { invalid, notFound, readOnly, said } from "../lib/errors.ts";
import { keyOf, type POSITION } from "../lib/fields.ts";
import { between, byOrder, indexOf, orderAt, placeIn, usual } from "../lib/order.ts";

export default defineAction({
  description: "Moves a card: to a column, before or after another card, or to its top or bottom",
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    card: string;
    // The column's id: the card's own, unless given (or another card's, with before or after).
    column?: string;
    before?: string;
    after?: string;
    at?: Infer<typeof POSITION>;
  }) => {
    const places = [input.before, input.after, input.at].filter((p) => p !== undefined);
    if (places.length > 1) {
      throw invalid("Say one place: before a card, after one, or top or bottom.");
    }
    if (input.before === input.card || input.after === input.card) {
      throw invalid("A card can't go next to itself.");
    }
    const by = keyOf(ctx.actor);
    const updated = new Date().toISOString();
    return await ctx.transaction(async (tx) => {
      const cards = tx.db.collection<Card>("card");
      const card = await cards.findOne({ _id: input.card });
      if (!card) throw notFound("No such card here: it may have been deleted.");
      const board = await tx.db.collection<Board>("board").findOne({ _id: card.board });
      if (!board) throw notFound("Its board was just deleted.");
      const beside = input.before ?? input.after;
      const neighbour = beside === undefined ? undefined : await cards.findOne({ _id: beside });
      if (neighbour === null || (neighbour && neighbour.board !== board._id)) {
        throw invalid("That card isn't on this board any more.");
      }
      const target = neighbour?.column ?? input.column ?? card.column;
      if (input.column && neighbour && input.column !== neighbour.column) {
        throw invalid("That card is in another column.");
      }
      const column = board.columns.find((c) => c.id === target);
      if (!column) throw invalid(`“${board.name}” has no column “${target}”.`);
      const place = placeIn(
        column,
        input.before !== undefined
          ? { before: input.before }
          : input.after !== undefined
          ? { after: input.after }
          : { at: input.at ?? usual(column) },
      );
      const first = board.columns[0].id;
      if (card.column === first && column.id !== first) leaves(board, card);
      const here = { in: board.in, board: board._id, column: column.id };
      /** The order of its first card (`1`) or last (`-1`), or of the next that way `from` another. */
      const nearest = async (way: 1 | -1, from?: Card) =>
        (await cards.find({
          ...here,
          _id: { $nin: [card._id, ...(from ? [from._id] : [])] },
          ...(from ? { order: { [way > 0 ? "$gte" : "$lte"]: from.order } } : {}),
        }, { sort: { order: way }, limit: 1 }))[0]?.order;
      const fits = neighbour
        ? "before" in place
          ? between(await nearest(-1, neighbour), neighbour.order)
          : between(neighbour.order, await nearest(1, neighbour))
        : "at" in place && place.at === "top"
        ? between(undefined, await nearest(1))
        : between(await nearest(-1), undefined);
      const others = fits === undefined
        ? byOrder(await cards.find({ ...here, _id: { $ne: card._id } }))
        : [];
      const { order, renumbered } = fits === undefined
        ? orderAt(others, indexOf(others, place))
        : { order: fits, renumbered: {} };
      const moved = await cards.updateOne(
        { _id: card._id },
        { $set: { column: column.id, order, updatedBy: by, updated } },
      );
      if (!moved.matchedCount) throw readOnly();
      for (const [id, fresh] of Object.entries(renumbered)) {
        await cards.updateOne({ _id: id }, { $set: { order: fresh } }, { writeConcern: { w: 0 } });
      }
      return {
        card: card._id,
        board: board._id,
        column: column.id,
        columnName: column.name,
        from: card.column,
        order,
      };
    }).catch(said());
  },
});
