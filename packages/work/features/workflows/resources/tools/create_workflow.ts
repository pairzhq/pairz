/**
 * `create_workflow`, for agents: a workflow where it works, with the usual columns or the ones
 * named, and fields of its own.
 */
import { tool, workIn } from "pairz/features/chat/contract";
import type { Column, FieldType, Stage, WorkflowField } from "../../contract.ts";
import { named } from "../../lib/said.ts";
import { ELSEWHERE, fieldsSaid, type In, inSpace } from "../../lib/tools.ts";

type NewColumn = {
  /**
   * @minLength 1
   * @maxLength 40
   */
  name: string;
  /** What its cards are, whatever its name: "Lab work" may be doing, "Paused" blocked. */
  stage: Stage;
};

type NewField = {
  /**
   * @minLength 1
   * @maxLength 60
   */
  name: string;
  /** What it holds. */
  type: FieldType;
  /** A card needs it filled in to leave the first column. */
  required?: boolean;
  /** A choice's options, by name. */
  options?: string[];
  /** A card field's: it points to several cards (the epic is one; what it needs may be many). */
  many?: boolean;
};

export default tool({
  code: true,
  offer: inSpace,
  description:
    "Make a workflow in this space: columns that cards go through, shown as a board, for work " +
    "that takes more than one step. It starts with Backlog, To do, Doing, Blocked, In review and Done, unless you say its columns. Give " +
    "it fields for what every card should say (a link, a number, a choice…)." + ELSEWHERE,
  run: async ({ name, description, columns, fields, in: there }: {
    in?: In;
    /**
     * @minLength 1
     * @maxLength 80
     */
    name: string;
    /** What it's for, in a line or two. */
    description?: string;
    /** Its columns, left to right (only if the usual ones don't fit). */
    columns?: NewColumn[];
    /** What each card holds besides its title, owner, labels and due date. */
    fields?: NewField[];
  }, ctx) => {
    const where = await workIn(ctx, there, "write");
    if (typeof where === "string") return where;
    const space = where.in;
    const made = await ctx.call<
      { workflow: string; name: string; columns: Column[]; fields: WorkflowField[] }
    >(
      "workflow.create",
      {
        in: space,
        name,
        ...(description ? { description } : {}),
        ...(columns?.length ? { columns } : {}),
        ...(fields?.length ? { fields } : {}),
      },
    );
    return `Made the workflow ${named({ _id: made.workflow, name: made.name })}, with columns ` +
      `${made.columns.map((c) => c.name).join(", ")}${
        made.fields.length ? `, and fields ${fieldsSaid(made.fields)}` : ""
      }. Add cards with create_card.`;
  },
});
