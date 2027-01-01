/**
 * Cards: one real outcome each, on a board (`board`), in one of its columns
 * (`column`), at an `order` there (lowest first). A card lives in its
 * board's space (`in`), so the spaces feature's rules keep it to those who
 * reach that space, as they do the board (`shared: { card: {} }`).
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had. Code
// reads a card as the contract's `Card`.
interface CardFields {
  in: string;
  board: string;
  column: string;
  order: number;
  title: string;
  description?: string;
  assignee?: string;
  labels?: string[];
  due?: string;
  // Its board's own fields, by their ids.
  fields?: Record<string, string | number | boolean>;
  by?: string;
  at: string;
  updatedBy?: string;
  updated?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<CardFields>({
  // By place, for its column in order and a card's neighbours; by change, for a finished one's latest.
  indexes: [["board", "column", "order"], ["board", "column", "updated"], ["in"]],
});
