/**
 * What cards point to, by the card fields of their workflows: one row for each card pointed to.
 * It goes with the card that points (`from`): who may change that card changes its links, and
 * either card deleted takes them along. Asked by its other end, it's what points to a card.
 *
 * A row names two cards, and its reader may see only one. So nobody reads them as they are (the
 * feature's `guard`), nor do events tell of them: `card.links` answers what each may see.
 */
import { defineCollection } from "pairz";

interface CardLinkFields {
  // The workflow whose field it is, the card that points, and the field, by its id.
  workflow: string;
  from: string;
  field: string;
  to: string;
  // Its place among that field's.
  n: number;
  at: string;
}

export type CardLink = CardLinkFields & { _id: string };

export default defineCollection<CardLinkFields>({
  events: false,
  indexes: [["from", "field"], ["to", "at"], ["workflow", "field"]],
});
