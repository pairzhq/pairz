/**
 * What workflows' tools for agents share (`resources/tools/`), wherever their
 * conversation is in a space: that space's workflows. `list_workflows`,
 * `read_workflow` (one by name or id, or the space's first: its columns and
 * their cards, each with its id), `create_workflow`, `update_workflow`,
 * `create_card`, `update_card` and `move_card`. They call the workflows'
 * Actions as the agent working for its person, so the rules
 * keep them to that space and to what both may do there. People and agents
 * are named as people say them (`me`, "North", an email), matched against
 * who's in the space. Answers are short and name the workflow with its link.
 * What an Action refuses (a public failure: a viewer can't change a workflow)
 * fails the call with its words, and a write that needs the person's yes
 * (`needs_approval`) waits for it: neither is caught here.
 */
import type { Thread, ToolContext } from "pairz/features/chat/contract";
import type { Card, Column, Workflow, WorkflowField } from "../contract.ts";
import {
  fieldOf,
  fieldSaid,
  type GivenValues,
  kept,
  onWorkflow,
  valueSaid,
} from "./workflow-fields.ts";
import { cardReads, cardsRead } from "./cards.ts";
import { columnOf, fold } from "./columns.ts";
import { everyone, shown, type Someone, whoIs } from "./people.ts";
import { cardNamed, named } from "./said.ts";

export type Ctx = ToolContext;

export const inSpace = (_agent: string, thread: Thread) => !!thread.in;

/** Each tool works here, or in another space its work reaches. */
export const ELSEWHERE = " In another space you can work in, give in (its id).";

/** At most `most` characters of `text`, on one line. */
export const gist = (text: string | undefined, most = 160) => {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  return flat.length > most ? `${flat.slice(0, most - 1).trimEnd()}…` : flat;
};

/** The space's workflows, oldest first. */
export const workflowsOf = async (ctx: Ctx, space: string) =>
  await ctx.db.collection<Workflow>("workflow").find({ in: space }, { sort: { at: 1 } });

/** A workflow's cards, with the latest `latest` of each finished column. */
export const cardsOn = async (ctx: Ctx, workflow: Workflow, latest?: number) =>
  cardsRead(
    await Promise.all(
      cardReads(workflow, latest).map((r) =>
        ctx.db.collection<Card>("card").find(r.filter, r.options)
      ),
    ),
    latest,
  );

/** The workflow `typed` names (its id or name), or the space's first in use; else why not. */
export async function workflowNamed(
  ctx: Ctx,
  space: string,
  typed?: string,
): Promise<Workflow | string> {
  const workflows = await workflowsOf(ctx, space);
  const active = workflows.filter((b) => !b.archived);
  const asked = typed?.trim();
  if (!asked) {
    return active[0] ??
      (workflows.length
        ? `This space's workflows are all archived: ${workflows.map(named).join(", ")}.`
        : "There's no workflow in this space yet: make one with create_workflow.");
  }
  const found = workflows.find((b) => b._id === asked) ??
    workflows.find((b) => fold(b.name) === fold(asked)) ??
    (() => {
      const close = workflows.filter((b) => fold(b.name).includes(fold(asked)));
      return close.length === 1 ? close[0] : undefined;
    })();
  if (found) return found;
  return `No workflow “${asked}” in this space.` +
    (workflows.length
      ? ` Its workflows: ${workflows.map(named).join(", ")}.`
      : " It has none yet.");
}

/** The card `typed` names (its id, or its title) in the space, on `workflow` if given; else why not. */
export async function cardFound(
  ctx: Ctx,
  space: string,
  typed: string,
  workflow?: Workflow,
): Promise<{ card: Card; workflow: Workflow } | string> {
  const cards = ctx.db.collection<Card>("card");
  const asked = typed.trim().replace(/^\[|\]$/g, "");
  let card = await cards.findOne({ _id: asked, in: space });
  if (!card) {
    const all = await cards.find({ in: space, ...(workflow ? { workflow: workflow._id } : {}) });
    const exact = all.filter((c) => fold(c.title) === fold(asked));
    const close = exact.length ? exact : all.filter((c) => fold(c.title).includes(fold(asked)));
    if (close.length > 1) {
      return `Several cards match “${asked}”: ` +
        close.slice(0, 6).map((c) => cardNamed(c)).join(", ") + ". Say which by its id.";
    }
    card = close[0] ?? null;
  }
  if (!card) return `No card “${asked}” here. read_workflow lists the cards with their ids.`;
  const its = workflow?._id === card.workflow
    ? workflow
    : await ctx.db.collection<Workflow>("workflow").findOne({ _id: card.workflow });
  return its ? { card, workflow: its } : "That card's workflow is gone.";
}

/** The column `typed` names on `workflow`, or why not. */
export function columnNamed(workflow: Workflow, typed: string): Column | string {
  return columnOf(workflow.columns, typed) ??
    `“${workflow.name}” has no column “${typed}”. Its columns: ${
      workflow.columns.map((c) => c.name).join(", ")
    }.`;
}

/** The workflow's fields, as an answer lists them. */
export const fieldsSaid = (fields: WorkflowField[]) => fields.map(fieldSaid).join(", ");

/**
 * What a call gives for the workflow's own fields, named as people name them (`{ Pages: 12 }`), by
 * their ids, each said for the answer; or why not. A choice is its option's name; a number or a
 * checkbox given as text is what it says. What doesn't fit, the Action refuses in words.
 */
export function valuesNamed(
  workflow: Workflow,
  given: GivenValues = {},
): { fields: GivenValues; said: string[] } | string {
  const fields: GivenValues = {};
  const said: string[] = [];
  for (const [typed, value] of Object.entries(given)) {
    const field = fieldOf(onWorkflow(workflow), typed);
    if (!field) {
      const has = onWorkflow(workflow);
      return `“${workflow.name}” has no field “${typed}”. ` +
        (has.length ? `Its fields: ${fieldsSaid(has)}.` : "It has no fields of its own.");
    }
    const meant = value === null || value === "" ? null : meantBy(field, value);
    fields[field.id] = meant;
    said.push(
      meant === null ? `${field.name} cleared` : `${field.name}: ${gist(valueSaid(field, meant))}`,
    );
  }
  return { fields, said };
}

function meantBy(field: WorkflowField, value: string | number | boolean) {
  const text = String(value).trim();
  if (field.type === "choice") {
    return (kept(field.options).find((o) => o.id === text) ??
      field.options?.find((o) => fold(o.name) === fold(text)))?.id ?? text;
  }
  if (field.type === "number" && /^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  if (field.type === "checkbox" && typeof value === "string") {
    if (["true", "yes", "done"].includes(fold(text))) return true;
    if (["false", "no"].includes(fold(text))) return false;
  }
  // A number typed where the field holds text is its text.
  return field.type === "text" && typeof value === "number" ? text : value;
}

/** Who `typed` is in the space (`me`, a name, an email), or why not. */
export function someoneNamed(typed: string, people: Someone[], agent: string): Someone | string {
  const found = whoIs(typed, people, agent);
  if ("found" in found) return found.found;
  if ("several" in found) {
    return `“${typed}” could be ${found.several.map(shown).join(" or ")}: say which.`;
  }
  return `Nobody called “${typed}” is in this space. Here: ${everyone(people)}.`;
}

/** Whether a value asks to clear a field: null, or nothing. */
export const clears = (value: unknown) =>
  value === null || value === "" || (Array.isArray(value) && !value.length) ||
  (typeof value === "string" && ["none", "nobody", "unassigned"].includes(fold(value)));

/** The workflow's own fields, by name. */
export type Values = Record<string, string | number | boolean | null>;

/** Another space, by its id (your context lists them). */
export type In = string;
