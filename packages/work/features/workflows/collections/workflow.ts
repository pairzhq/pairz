/**
 * Workflows, each with the columns its cards go through, in order, and who
 * sees it (`in`): a space, several, or all. By the spaces feature's rules
 * (resources/shared.ts) everyone there reads it, and who writes in every one of
 * them changes it; people with `workflow.*`, agents with their tools.
 */
import { defineCollection } from "pairz";
import type { Stage } from "../contract.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had. Code
// reads a workflow as the contract's `Workflow`.
interface WorkflowFields {
  in: string[];
  name: string;
  description?: string;
  // Its columns in order, left to right, each with the stage of work it stands for.
  columns: { id: string; name: string; stage: Stage; [field: string]: unknown }[];
  // Its cards' own fields, in order, then the removed ones.
  fields?: { id: string; name: string; type: string; [field: string]: unknown }[];
  // The spaces that see every card of it, whoever's it is.
  watch?: string[];
  // While its cards come to say who watches now (workflow.watched): how many do so far.
  watching?: number;
  archived?: string;
  by?: string;
  at: string;
  updatedBy?: string;
  updated?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<WorkflowFields>({
  indexes: [["in"]],
});
