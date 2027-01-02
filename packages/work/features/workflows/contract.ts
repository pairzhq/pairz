/**
 * The workflows feature's contract: what other code may import from it. A
 * workflow is what's saved, and its board, how its cards are looked at. The
 * shapes of its documents (a `workflow` and its `card`s, both living `in` a
 * space) and where a workflow is on the web. The rest is reached by name: its
 * collections (`workflow`, `card`), its Actions (`workflow.create`,
 * `workflow.update`, `workflow.delete`, `card.create`, `card.update`,
 * `card.move`, `card.delete`) and the tools agents use them with
 * (`list_workflows`, `read_workflow`, `create_workflow`, `update_workflow`,
 * `create_card`, `update_card`, `move_card`).
 *
 * Two resource kinds are other features' to fill: `workflowUses`, what of
 * theirs uses a workflow's columns or fields, so removing one asks first
 * (`WorkflowUses`), and `workflowColumnItems`, what they add to a column's menu
 * (`WorkflowColumnItem`, for the web).
 */
import type { Context, ViewContext } from "pairz";
import type { IconName } from "pairz/web";

export { shownIn } from "./lib/order.ts";

/** The stages of work there are, first to last: what any workflow's columns stand for. */
export const STAGES = ["backlog", "todo", "doing", "blocked", "review", "done"] as const;

/** A stage of work. */
export type Stage = typeof STAGES[number];

/**
 * A column of a workflow: its id (kept when it's renamed), its name, which is the workflow's own,
 * and the stage of work it stands for (“Lab work” may be `doing`), kept when it's renamed too.
 */
export type Column = { id: string; name: string; stage: Stage };

/** What a workflow's own field holds. */
export type FieldType = "text" | "number" | "date" | "choice" | "checkbox" | "link";

/** One of a choice's options. `removed`: no longer offered; cards that have it keep it. */
export type FieldOption = { id: string; name: string; removed?: true };

/**
 * A field of a workflow's own, which its cards hold a value for: its id (made
 * from its name as a column's is, and kept when it's renamed), its name and
 * what it holds. `required`: a card needs it to leave the workflow's first
 * column. `removed`: off the workflow, kept so that adding it back shows the
 * values its cards still have.
 */
export type WorkflowField = {
  id: string;
  name: string;
  type: FieldType;
  required?: boolean;
  /** A choice's, in order. */
  options?: FieldOption[];
  removed?: true;
};

/**
 * A card's value for a field: text and links (`https://…`) as text, a date
 * as `YYYY-MM-DD`, a choice as its option's id, a checkbox as true or false.
 */
export type FieldValue = string | number | boolean;

/** A workflow in a space: its columns in order, left to right. */
export type Workflow = {
  _id: string;
  /** The space it's in. */
  in: string;
  name: string;
  description?: string;
  columns: Column[];
  /** Its cards' own fields, in order, then the removed ones; a workflow from before has none. */
  fields?: WorkflowField[];
  /** When it was archived: listed apart until it's brought back. */
  archived?: string;
  /** Who made it (`person:ana`, `agent:north`), and when. */
  by?: string;
  at: string;
  /** Who changed it last, and when. */
  updatedBy?: string;
  updated?: string;
};

/** One real outcome in a workflow: in a column, at an order within it (`shownIn`). */
export type Card = {
  _id: string;
  /** Its workflow's space. */
  in: string;
  workflow: string;
  /** Its column's id. */
  column: string;
  /**
   * Where it sits in its column: lowest first, and in a finished column lowest last (`shownIn`
   * puts a column's cards as it shows them). New places take midpoints between neighbours.
   */
  order: number;
  title: string;
  /** Markdown: what it is, how we'll know it's done, what blocks it. */
  description?: string;
  /** Who owns it: `person:<id>` or `agent:<name>`. */
  assignee?: string;
  labels?: string[];
  /** When it's due: `YYYY-MM-DD`. */
  due?: string;
  /** Its workflow's own fields, by their ids. */
  fields?: Record<string, FieldValue>;
  by?: string;
  at: string;
  updatedBy?: string;
  updated?: string;
};

/** Where a card goes in its column: before or after another card, or at the top or bottom. */
export type Place =
  | { before: string }
  | { after: string }
  | { at: "top" | "bottom" };

/** Something that uses a workflow's column or field, by its id, named as a question about it says. */
export type WorkflowUse = {
  /** What uses it, as a sentence names it: `the routine “Read the draft”`. */
  name: string;
  field?: string;
  column?: string;
  /** A card entering that column starts it, now: `read_workflow` says so to agents. */
  starts?: true;
};

/**
 * A `workflowUses` resource: what of a feature's uses a workflow's columns and
 * fields (its routines, its prices…). `workflow.update` asks each before it
 * removes one: when something uses it, it's refused as `in_use`, naming what
 * does, unless `confirm` says to go on. Asked as whoever changes the workflow:
 * read as the system (`ctx.as()`) what they may not see but should be told.
 *
 * ```ts
 * resources: {
 *   workflowUses: {
 *     routines: { find: async (workflow, ctx) => [{ name: "the routine “Tidy up”", column: "done" }] },
 *   },
 * }
 * ```
 */
export type WorkflowUses = {
  find(
    workflow: Pick<Workflow, "_id" | "in">,
    ctx: Context,
  ): WorkflowUse[] | Promise<WorkflowUse[]>;
};

/**
 * A `workflowColumnItems` resource, on the web: something a feature adds to a
 * column's menu, for those who may change the workflow (what happens when a card
 * enters it). Chosen, it opens its View: item `{ workflow, column }` (their
 * ids), hints `{ in }`.
 *
 * A column that has something of it shows its `icon` by its name, which opens
 * the same View, to everyone who sees the board: `marks` says which columns,
 * by id, and in a few words what each has ("2 actions"). It's asked as the
 * board is drawn, with the page's live reads.
 */
export type WorkflowColumnItem = {
  title: string;
  view: string;
  icon?: IconName;
  /** Among what's added: lowest first. */
  order?: number;
  marks?(workflow: Workflow, ctx: ViewContext): Record<string, string>;
};

/** A workflow's page; `space`, where the person is working (the sidebar marks it). */
export const workflowPath = (workflow: string, space?: string, card?: string): string => {
  const query = [
    ...(space ? [`in=${encodeURIComponent(space)}`] : []),
    ...(card ? [`card=${encodeURIComponent(card)}`] : []),
  ];
  return `/workflow/${encodeURIComponent(workflow)}${query.length ? `?${query.join("&")}` : ""}`;
};

/** A space's Workflows tab. */
export const workflowsTab = (space: string) => `/space/${encodeURIComponent(space)}?tab=workflows`;
