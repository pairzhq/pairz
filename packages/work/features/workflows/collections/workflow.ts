/**
 * Boards: kanban boards in a space (`in`), each with its columns in order.
 * Shared through the spaces feature (`shared: { board: {} }`), so everyone
 * there reads them and its editors change them; people change them with
 * `board.*`, agents with their tools.
 */
import { defineCollection } from "pairz";
import type { Stage } from "../contract.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had. Code
// reads a board as the contract's `Board`.
interface BoardFields {
  in: string;
  name: string;
  description?: string;
  // Its columns in order, left to right, each with the stage of work it stands for.
  columns: { id: string; name: string; stage: Stage; [field: string]: unknown }[];
  // Its cards' own fields, in order, then the removed ones.
  fields?: { id: string; name: string; type: string; [field: string]: unknown }[];
  archived?: string;
  by?: string;
  at: string;
  updatedBy?: string;
  updated?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<BoardFields>({
  indexes: [["in"]],
});
