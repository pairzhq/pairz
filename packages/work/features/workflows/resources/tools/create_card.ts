/**
 * `create_card`, for agents: a card in a workflow in this space, by the workflow's,
 * column's and fields' names.
 */
import { tool, workIn } from "pairz/features/chat/contract";
import { peopleIn, shown, type Someone } from "../../lib/people.ts";
import { cardNamed, onWorkflow } from "../../lib/said.ts";
import {
  clears,
  columnNamed,
  ELSEWHERE,
  type In,
  inSpace,
  someoneNamed,
  type Values,
  valuesNamed,
  workflowNamed,
} from "../../lib/tools.ts";

/**
 * @minLength 1
 * @maxLength 32
 */
type Label = string;

export default tool({
  code: true,
  offer: inSpace,
  description: "Add a card to a workflow in this space: one real outcome, with its owner " +
    "(assignee), what done looks like and any blocker in its description, and an honest " +
    "column. The workflow is the space's first unless you name one; the column, its first. " +
    "read_workflow says which fields of its own the workflow has." + ELSEWHERE,
  run: async (input: {
    in?: In;
    /**
     * @minLength 1
     * @maxLength 300
     */
    title: string;
    /** The workflow's name or id. */
    workflow?: string;
    /** The column's name or id. */
    column?: string;
    /** Markdown: the outcome, how we'll know it's done, any blocker. */
    description?: string;
    /** Who owns it: me (you), an agent's name, or a person's name or email. */
    assignee?: string;
    labels?: Label[];
    /** YYYY-MM-DD */
    due?: string;
    /** The workflow's own fields, by name, a choice by its option's: {"Pages": 12, "Size": "Small"}. */
    fields?: Values;
    /** Where in the column (by default the bottom, or a finished column's top). */
    at?: "top" | "bottom";
  }, ctx) => {
    const where = await workIn(ctx, input.in, "write");
    if (typeof where === "string") return where;
    const space = where.in;
    const workflow = await workflowNamed(ctx, space, input.workflow);
    if (typeof workflow === "string") return workflow;
    const column = input.column ? columnNamed(workflow, input.column) : workflow.columns[0];
    if (typeof column === "string") return column;
    const values = valuesNamed(workflow, input.fields);
    if (typeof values === "string") return values;
    let owner: Someone | undefined;
    if (input.assignee && !clears(input.assignee)) {
      const found = someoneNamed(input.assignee, await peopleIn(ctx, space), ctx.agent);
      if (typeof found === "string") return found;
      owner = found;
    }
    const made = await ctx.call<{ card: string; title: string }>("card.create", {
      workflow: workflow._id,
      title: input.title,
      column: column.id,
      ...(input.at ? { at: input.at } : {}),
      ...(input.description ? { description: input.description } : {}),
      ...(owner ? { assignee: owner.key } : {}),
      ...(input.labels?.length ? { labels: input.labels } : {}),
      ...(input.due ? { due: input.due } : {}),
      ...(values.said.length ? { fields: values.fields } : {}),
    });
    const card = { _id: made.card, title: made.title };
    return onWorkflow(
      `Created ${cardNamed(card)} in ${column.name}${owner ? `, for ${shown(owner)}` : ""}`,
      workflow,
    );
  },
});
