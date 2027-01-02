/**
 * `card.move`: moves a card, by someone who may write in a space that sees it
 * (the rules say): to a column (its own, unless given) and a place there: just
 * before or after another card (whose column it then joins), or at the top or
 * bottom (unless given: the top of a finished column, the bottom of any
 * other). `card.place` finds it, in the same commit as the move. A card leaves the
 * workflow's first column only with what the workflow requires.
 */
import { defineAction, type Infer, people } from "pairz";
import { mustCoverChange } from "pairz/features/spaces/contract";
import type { Card } from "../contract.ts";
import { leaves } from "../lib/workflow-fields.ts";
import { invalid, readOnly, said } from "../lib/errors.ts";
import { keyOf, type POSITION } from "../lib/fields.ts";
import { cardOn } from "../lib/load.ts";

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
    const known = await cardOn(ctx, input.card);
    await mustCoverChange(ctx, known.card.own, known.card.title);
    const by = keyOf(ctx.actor);
    const updated = new Date().toISOString();
    return await ctx.transaction(async (tx) => {
      const cards = tx.db.collection<Card>("card");
      const { card, workflow } = await cardOn(tx, input.card);
      const beside = input.before ?? input.after;
      const neighbour = beside === undefined ? undefined : await cards.findOne({ _id: beside });
      if (neighbour === null || (neighbour && neighbour.workflow !== workflow._id)) {
        throw invalid("That card isn't in this workflow any more.");
      }
      const target = neighbour?.column ?? input.column ?? card.column;
      if (input.column && neighbour && input.column !== neighbour.column) {
        throw invalid("That card is in another column.");
      }
      const column = workflow.columns.find((c) => c.id === target);
      if (!column) throw invalid(`“${workflow.name}” has no column “${target}”.`);
      const first = workflow.columns[0].id;
      if (card.column === first && column.id !== first) {
        const { to } = await tx.call<{ to: { field: string }[] }>("card.linked", {
          cards: [card._id],
        });
        leaves(workflow, card, to.map((row) => row.field));
      }
      const { order } = await tx.call<{ order: number }>("card.place", {
        workflow: workflow._id,
        column: column.id,
        card: card._id,
        ...(input.before ? { before: input.before } : {}),
        ...(input.after ? { after: input.after } : {}),
        ...(input.at ? { at: input.at } : {}),
      });
      const moved = await cards.updateOne(
        { _id: card._id },
        { $set: { column: column.id, order, updatedBy: by, updated } },
      );
      if (!moved.matchedCount) throw readOnly();
      return {
        card: card._id,
        workflow: workflow._id,
        column: column.id,
        columnName: column.name,
        from: card.column,
        order,
      };
    }).catch(said());
  },
});
