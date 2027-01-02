/**
 * `update_card`, for agents: a card's title, description, assignee, labels, due date or its
 * workflow's own fields, by name.
 */
import { tool, workIn } from "pairz/features/chat/contract";
import { peopleIn, shown } from "../../lib/people.ts";
import { cardNamed, onWorkflow } from "../../lib/said.ts";
import {
  cardFound,
  clears,
  ELSEWHERE,
  type In,
  inSpace,
  someoneNamed,
  type Values,
  valuesNamed,
  workflowNamed,
} from "../../lib/tools.ts";

/** @maxLength 32 */
type Label = string;

export default tool({
  code: true,
  offer: inSpace,
  description: "Change a card in this space (by its id from read_workflow, or its title): its " +
    "title, description, assignee, labels (the whole set), due date or the workflow's own fields. " +
    "An empty value, or null, clears one. Moving it is move_card." + ELSEWHERE,
  run: async (input: {
    in?: In;
    /** Its id, or its title. */
    card: string;
    /** The workflow's name or id, if the title is on several. */
    workflow?: string;
    /**
     * @minLength 1
     * @maxLength 300
     */
    title?: string;
    /** Markdown; replaces what it says. */
    description?: string | null;
    /** me, an agent's name, a person's name or email; empty to unassign. */
    assignee?: string | null;
    labels?: Label[] | null;
    /** YYYY-MM-DD; empty to clear. */
    due?: string | null;
    /** The workflow's own fields to change, by name: {"Pages": 12}. The others stay as they are. */
    fields?: Values;
  }, ctx) => {
    const where = await workIn(ctx, input.in, "write");
    if (typeof where === "string") return where;
    const space = where.in;
    const workflow = input.workflow ? await workflowNamed(ctx, space, input.workflow) : undefined;
    if (typeof workflow === "string") return workflow;
    const found = await cardFound(ctx, space, input.card, workflow);
    if (typeof found === "string") return found;
    const change: Record<string, unknown> = {};
    const said: string[] = [];
    if (input.title !== undefined && input.title.trim() !== found.card.title) {
      change.title = input.title;
      said.push(`titled “${input.title.trim()}”`);
    }
    if (input.description !== undefined) {
      change.description = clears(input.description) ? null : input.description;
      said.push(change.description === null ? "description cleared" : "description written");
    }
    if (input.assignee !== undefined) {
      if (clears(input.assignee)) {
        change.assignee = null;
        said.push("unassigned");
      } else {
        const owner = someoneNamed(input.assignee!, await peopleIn(ctx, space), ctx.agent);
        if (typeof owner === "string") return owner;
        change.assignee = owner.key;
        said.push(`assigned to ${shown(owner)}`);
      }
    }
    if (input.labels !== undefined) {
      change.labels = clears(input.labels) ? null : input.labels;
      said.push(change.labels === null ? "labels cleared" : `labels ${input.labels!.join(", ")}`);
    }
    if (input.due !== undefined) {
      change.due = clears(input.due) ? null : input.due;
      said.push(change.due === null ? "due date cleared" : `due ${input.due}`);
    }
    const values = valuesNamed(found.workflow, input.fields);
    if (typeof values === "string") return values;
    if (values.said.length) {
      change.fields = values.fields;
      said.push(...values.said);
    }
    if (!said.length) return `Nothing to change on ${cardNamed(found.card)}.`;
    await ctx.call("card.update", { card: found.card._id, ...change });
    return onWorkflow(
      `Updated ${cardNamed({ ...found.card, title: input.title?.trim() || found.card.title })}: ${
        said.join(", ")
      }`,
      found.workflow,
    );
  },
});
