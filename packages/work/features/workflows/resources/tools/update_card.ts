/**
 * `update_card`, for agents: a card's title, description, assignee, labels, due date or its
 * workflow's own fields, by name.
 */
import { tool, workIn } from "pairz/features/chat/contract";
import { peopleIn, shown } from "../../lib/people.ts";
import { ownOf, seenBy } from "../../lib/whose.ts";
import type { Card } from "../../contract.ts";
import { cardNamed, onWorkflow } from "../../lib/said.ts";
import {
  cardFound,
  clears,
  ELSEWHERE,
  type In,
  inSpace,
  seenSaid,
  someoneNamed,
  spacesNamed,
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
    "title, description, assignee, labels (the whole set), due date, the workflow's own fields, or the spaces it's for. " +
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
    /** The workflow's own fields to change, by name: {"Pages": 12}; a card field's cards by title or id, the whole list. The others stay as they are. */
    fields?: Values;
    /** The spaces it's for, by name or id, or all: the whole list, among those that see the workflow. */
    for?: string[];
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
    let own = found.card.own;
    if (input.for?.length) {
      const given = await spacesNamed(ctx, input.for, found.workflow.in);
      if (typeof given === "string") return given;
      const list = ownOf(given, found.workflow.in);
      if (!list) return `A card is for spaces that see its workflow, “${found.workflow.name}”.`;
      if (list.join() !== own.join()) {
        own = list;
        const [whose] = await seenSaid(ctx, "", [own], [found.workflow]);
        said.push(`for ${whose}`);
      }
    }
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
        const people = await peopleIn(ctx, space, seenBy(own, found.workflow.watch));
        const owner = someoneNamed(input.assignee!, people, ctx.agent);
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
    const values = await valuesNamed(ctx, found.workflow, input.fields, found.card);
    if (typeof values === "string") return values;
    if (values.said.length) {
      change.fields = values.fields;
      said.push(...values.said);
    }
    if (!said.length) return `Nothing to change on ${cardNamed(found.card)}.`;
    const _id = found.card._id;
    // Whose it is first: who it goes to may be in a space it's only now for.
    if (own !== found.card.own) {
      const { assignee } = found.card;
      await ctx.call("seen.set", { on: "card", id: _id, in: own });
      const now = await ctx.db.collection<Card>("card").findOne({ _id });
      if (assignee && now && !now.assignee && !change.assignee) {
        said.push("unassigned, as its owner is in none of its spaces now");
      }
    }
    if (Object.keys(change).length) await ctx.call("card.update", { card: _id, ...change });
    return onWorkflow(
      `Updated ${cardNamed({ ...found.card, title: input.title?.trim() || found.card.title })}: ${
        said.join(", ")
      }`,
      found.workflow,
    );
  },
});
