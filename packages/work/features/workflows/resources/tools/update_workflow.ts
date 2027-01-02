/**
 * `update_workflow`, for agents: what people set in a workflow's Setup, by name: what it's called
 * and is for, its columns and its cards' own fields (added, renamed, moved, changed, taken off,
 * brought back), who sees it and who sees every card, putting it away, deleting it. Taking off
 * what something uses, and deleting, wait for the yes of whom it works for.
 */
import { personOf } from "pairz";
import { askPerson, tool, type ToolContext, workIn } from "pairz/features/chat/contract";
import { type Seen, tidy } from "pairz/features/spaces/contract";
import type { FieldType, Stage, Workflow } from "../../contract.ts";
import { fieldSaid, type GivenField, kept, onWorkflow } from "../../lib/workflow-fields.ts";
import { columnOf, fold } from "../../lib/columns.ts";
import { onWorkflow as saidOn } from "../../lib/said.ts";
import {
  ELSEWHERE,
  type In,
  inSpace,
  seenSaid,
  spacesNamed,
  workflowNamed,
} from "../../lib/tools.ts";

type FieldChange = {
  /**
   * The field's name now, or a new field's.
   * @minLength 1
   * @maxLength 60
   */
  name: string;
  /**
   * Its new name.
   * @minLength 1
   * @maxLength 60
   */
  rename?: string;
  /** What it holds: say it for a new field. */
  type?: FieldType;
  /** A card needs it filled in to leave the first column. */
  required?: boolean;
  /** A choice's options, by name: the whole list, in order. Cards keep one you take off. */
  options?: string[];
  /** A card field's: whether it points to several cards, rather than one. */
  many?: boolean;
  /** A card field's: the only workflow whose cards it points to, by name or id; empty for any. */
  workflow?: string | null;
  /** Its place among the fields: 1 is first, and the first two show on the cards. */
  place?: number;
  /** Take it off the workflow. Cards keep their values: name it again to bring it back. */
  remove?: boolean;
};

type ColumnChange = {
  /**
   * The column's name now (or its id), or a new column's.
   * @minLength 1
   * @maxLength 40
   */
  name: string;
  /**
   * Its new name.
   * @minLength 1
   * @maxLength 40
   */
  rename?: string;
  /** What its cards are, whatever its name: "Lab work" may be doing, "Paused" blocked. */
  stage?: Stage;
  /** Its place, left to right: 1 is first. */
  place?: number;
  /** Take it off the workflow; into says where its cards go. */
  remove?: boolean;
  /** With remove: the column its cards go to, by name or id. */
  into?: string;
};

type GivenColumn = { id?: string; name: string; stage?: Stage };

/**
 * A whole list of columns or fields with one of them changed, moved, added or taken off (`now`: it
 * as it is there; `next`, as it's to be), and what that did.
 */
function changed<T extends { name: string }>(
  all: T[],
  now: T | undefined,
  next: T,
  { rename, place, remove }: Pick<FieldChange, "rename" | "place" | "remove">,
  { kind = "", added = "added" } = {},
): { all: T[]; said: string } {
  const others = all.filter((one) => one !== now);
  if (now && remove) return { all: others, said: `took off ${kind}${now.name}` };
  const at = place ? place - 1 : now ? all.indexOf(now) : others.length;
  return {
    all: others.toSpliced(Math.max(0, at), 0, next),
    said: !now
      ? `${added} ${kind}${next.name}`
      : rename && rename !== now.name
      ? `renamed ${kind}${now.name} to ${rename}`
      : `changed ${kind}${now.name}`,
  };
}

/** The workflow's columns with one change made, and where cards go; or why not. */
function columnsWith(
  workflow: Workflow,
  columns: GivenColumn[],
  change: ColumnChange,
): { all: GivenColumn[]; said: string; into?: string } | string {
  const { name, rename, stage, remove, into } = change;
  const was = columnOf(workflow.columns, name);
  const now = columns.find((c) => was ? c.id === was.id : fold(c.name) === fold(name));
  if (remove && !now) return `“${workflow.name}” has no column “${name}” to take off.`;
  const to = remove && into ? columnOf(workflow.columns, into) : undefined;
  if (remove && into && !to) return `“${workflow.name}” has no column “${into}”.`;
  const next = { ...now, name: rename || now?.name || name, ...(stage ? { stage } : {}) };
  return {
    ...changed(columns, now, next, change, { kind: "the column " }),
    ...(to ? { into: to.id } : {}),
  };
}

/** The workflow's fields with one change made; or why not. */
function fieldsWith(
  workflow: Workflow,
  fields: GivenField[],
  change: FieldChange,
): { all: GivenField[]; said: string } | string {
  const { name, rename, type, required, options, many, workflow: only, remove } = change;
  const now = fields.find((f) => fold(f.name) === fold(name));
  if (remove && !now) return `“${workflow.name}” has no field “${name}” to take off.`;
  const off = (workflow.fields ?? []).find((f) =>
    f.removed && fold(f.name) === fold(name) && (!type || type === f.type)
  );
  if (!now && !off && !type) {
    return `“${workflow.name}” has no field “${name}”. To add it, say its type: text, ` +
      "number, date, choice, checkbox, link or card.";
  }
  const next: GivenField = {
    ...(now ?? { ...(off ? { id: off.id } : {}), name: off?.name ?? name }),
    ...(rename ? { name: rename } : {}),
    ...(type ? { type } : {}),
    ...(required === undefined ? {} : { required }),
    // An option it has, by its name, is that one (changeFields): its cards' too.
    ...(options ? { options: options.map((name) => ({ name })) } : {}),
    ...(many === undefined ? {} : { many }),
    ...(only === undefined ? {} : { workflow: only || null }),
  };
  return changed(fields, now, next, change, { added: off ? "brought back" : "added" });
}

/** Whether the person it works for lets it delete the workflow. */
async function mayDelete(ctx: ToolContext, { _id, name }: Workflow): Promise<true | string> {
  const person = personOf(ctx.actor);
  if (!person) return "Only a person can say to delete a workflow.";
  return await askPerson(ctx, person, {
    work: "workflow",
    on: `workflow:${_id}:delete`,
    detail: name,
    text: `delete the workflow “${name}”`,
    doing: "delete a workflow",
    question: `May I delete “${name}”? Its cards go with it, for everyone who sees it, ` +
      "and it can't be brought back.",
  });
}

/** Whether the person it works for lets it take off what something uses (`uses` names it). */
async function mayTakeOff(
  ctx: ToolContext,
  { _id, name }: Workflow,
  uses: string,
): Promise<true | string> {
  const person = personOf(ctx.actor);
  if (!person) return `${uses} Only a person can say to take it off anyway.`;
  const doing = "take off what's in use";
  return await askPerson(ctx, person, {
    work: "workflow",
    on: `workflow:${_id}`,
    detail: `${name}: ${uses}`,
    text: doing,
    covers: doing,
    doing,
    question: `May I take it off “${name}” anyway?\n${uses}`,
  });
}

export default tool({
  code: true,
  offer: inSpace,
  description: "Set up a workflow in this space (its first unless you name one): its name, what " +
    "it's for, its columns and its cards' own fields: add one, rename it, change it, move it, take " +
    "it off or bring it back (what you don't name stays as it is); who sees it, and who sees every " +
    "card; or archive or delete it. Every space that sees it has the same setup, so changing it " +
    "takes someone who may change things in each. What a card entering a column starts is a " +
    "routine, on card.created and card.updated, where doc.workflow and doc.column are theirs " +
    "(their ids) and changed is column." + ELSEWHERE,
  run: async (input: {
    in?: In;
    /** Its name or id. */
    workflow?: string;
    /**
     * Its new name.
     * @minLength 1
     * @maxLength 80
     */
    name?: string;
    /** What it's for, in a line or two; empty to clear. */
    description?: string | null;
    /** The fields to change, by name, one change each. */
    fields?: FieldChange[];
    /** The columns to change, by name, one change each. */
    columns?: ColumnChange[];
    /** The spaces that see it, by name or id, or all: the whole list. */
    seen_by?: string[];
    /** The spaces, of those, that see every card, whoever's it is: the whole list; none for nobody. */
    every_card?: string[];
    /** Whether it's put away, apart from those in use. */
    archived?: boolean;
    /** Delete it, with its cards: your person is asked first. */
    delete?: boolean;
  }, ctx) => {
    const where = await workIn(ctx, input.in, "write");
    if (typeof where === "string") return where;
    const workflow = await workflowNamed(ctx, where.in, input.workflow);
    if (typeof workflow === "string") return workflow;
    if (input.delete) {
      const yes = await mayDelete(ctx, workflow);
      if (yes !== true) return yes;
      await ctx.call("workflow.delete", { workflow: workflow._id });
      return `Deleted the workflow “${workflow.name}”, with its cards.`;
    }
    const said: string[] = [];
    if (input.name?.trim() && input.name.trim() !== workflow.name) {
      said.push(`named it “${input.name.trim()}”`);
    }
    if (input.description !== undefined) {
      said.push(input.description ? "wrote what it's for" : "cleared what it's for");
    }
    let fields: GivenField[] = onWorkflow(workflow).map(({ id, name }) => ({ id, name }));
    for (const given of input.fields ?? []) {
      const only = given.workflow ? await workflowNamed(ctx, where.in, given.workflow) : undefined;
      if (typeof only === "string") return only;
      const change = only ? { ...given, workflow: only._id } : given;
      const made = fieldsWith(workflow, fields, change);
      if (typeof made === "string") return made;
      fields = made.all;
      said.push(made.said);
    }
    let columns: GivenColumn[] = workflow.columns.map(({ id, name }) => ({ id, name }));
    let into: string | undefined;
    for (const change of input.columns ?? []) {
      const made = columnsWith(workflow, columns, change);
      if (typeof made === "string") return made;
      columns = made.all;
      into = made.into ?? into;
      said.push(made.said);
    }
    if (input.archived !== undefined && input.archived !== !!workflow.archived) {
      said.push(input.archived ? "archived it" : "brought it back");
    }
    let seen: Seen = workflow.in;
    if (input.seen_by?.length) {
      const list = await spacesNamed(ctx, input.seen_by);
      if (typeof list === "string") return list;
      seen = tidy(list) ?? seen;
      if (seen.join() !== workflow.in.join()) {
        const [whose] = await seenSaid(ctx, "", [seen]);
        said.push(`seen by ${whose} now`);
      }
    }
    const watch = input.every_card ? await spacesNamed(ctx, input.every_card, seen) : undefined;
    if (typeof watch === "string") return watch;
    if (watch) {
      const [whose] = await seenSaid(ctx, "", [watch]);
      said.push(watch.length ? `every card seen by ${whose}` : "no space sees every card");
    }
    if (!said.length) return `Nothing to change on “${workflow.name}”.`;
    // Who sees it first: who sees every card is among them.
    if (seen.join() !== workflow.in.join()) {
      await ctx.call("seen.set", { on: "workflow", id: workflow._id, in: seen });
    }
    const save = (confirm?: true) =>
      ctx.call<{ name: string; fields: Workflow["fields"] }>("workflow.update", {
        workflow: workflow._id,
        ...(input.name ? { name: input.name } : {}),
        ...(input.description === undefined ? {} : { description: input.description || null }),
        ...(input.fields?.length ? { fields } : {}),
        ...(input.columns?.length ? { columns } : {}),
        ...(into ? { into } : {}),
        ...(input.archived === undefined ? {} : { archived: input.archived }),
        ...(watch ? { watch } : {}),
        ...(confirm ? { confirm } : {}),
      });
    const done = await save().catch(async (error) => {
      const uses = (error as { detail?: { uses?: string } }).detail?.uses;
      if ((error as { code?: string }).code !== "in_use" || !uses) throw error;
      const yes = await mayTakeOff(ctx, workflow, uses);
      return yes === true ? await save(true) : yes;
    });
    if (typeof done === "string") return done;
    const now = kept(done.fields);
    return `${
      saidOn(`Changed a workflow: ${said.join(", ")}`, { ...workflow, name: done.name })
    }\n` +
      (now.length ? `Its fields: ${now.map(fieldSaid).join(", ")}.` : "It has no fields.");
  },
});
