/**
 * Cards: one real outcome each, in a workflow (`workflow`), in one of its columns
 * (`column`), at an `order` there (lowest first). A card lives in its
 * workflow's space (`in`), so the spaces feature's rules keep it to those who
 * reach that space, as they do the workflow (`shared: { card: {} }`).
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had. Code
// reads a card as the contract's `Card`.
interface CardFields {
  in: string;
  workflow: string;
  column: string;
  order: number;
  title: string;
  description?: string;
  assignee?: string;
  labels?: string[];
  due?: string;
  // Its workflow's own fields, by their ids.
  fields?: Record<string, string | number | boolean>;
  by?: string;
  at: string;
  updatedBy?: string;
  updated?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<CardFields>({
  // By place, for its column in order, a finished one's first cards, and a card's neighbours.
  indexes: [["workflow", "column", "order"], ["in"]],
});
