/**
 * What workflows' tools for agents share (`resources/tools/`), wherever their
 * conversation is: the workflows its space sees, and that space's cards, or,
 * in a channel of several spaces or of them all, what all of them see. `list_workflows`,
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
import {
  ALL,
  listedFrom,
  listOf,
  only,
  type Seen,
  sees,
  spacesOn,
} from "pairz/features/spaces/contract";
import type {
  Card,
  Column,
  LinkedCard,
  Links,
  NamedSpace,
  Workflow,
  WorkflowField,
} from "../contract.ts";
import { fieldOf, fieldSaid, kept, onWorkflow, valueSaid } from "./workflow-fields.ts";
import { cardReads, cardsRead } from "./cards.ts";
import { columnOf, fold } from "./columns.ts";
import { titled } from "./find.ts";
import { everyone, shown, type Someone, whoIs } from "./people.ts";
import type { GivenFields } from "./links.ts";
import { cardNamed, named } from "./said.ts";
import { inWords } from "./uses.ts";

export type Ctx = ToolContext;

export const inSpace = (_agent: string, thread: Thread) => !!thread.in;

/** Each tool works here, or in another space its work reaches. */
export const ELSEWHERE = " In another space you can work in, give in (its id).";

/** At most `most` characters of `text`, on one line. */
export const gist = (text: string | undefined, most = 160) => {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  return flat.length > most ? `${flat.slice(0, most - 1).trimEnd()}…` : flat;
};

/** The workflows seen where it works (`place`), oldest first. */
export const workflowsOf = async (ctx: Ctx, place: string) =>
  await ctx.db.collection<Workflow>("workflow").find(listedFrom(place, ctx), { sort: { at: 1 } });

/** A workflow's cards that are seen there, with the latest `latest` of each finished column. */
export const cardsOn = async (ctx: Ctx, place: string, workflow: Workflow, latest?: number) =>
  cardsRead(
    await Promise.all(
      cardReads(workflow, listedFrom(place, ctx), latest).map((r) =>
        ctx.db.collection<Card>("card").find(r.filter, r.options)
      ),
    ),
    latest,
  );

/** Where it works, as an answer says it. */
export const hereSaid = async (ctx: Ctx, place: string): Promise<string> => {
  const list = await listOf(place, ctx);
  return only(list)
    ? place === ctx.in ? "this space" : "that space"
    : list.includes(ALL)
    ? "what all spaces see"
    : "what every space here sees";
};

/**
 * Whom something is for, as an answer says it when that's more than where it works: by name, for
 * the spaces the agent reaches ("Alpha, Beta and 1 more"), or is told of by a workflow whose every
 * card is seen there (`on`); nothing, when it's only that space's.
 */
export async function seenSaid(
  ctx: Ctx,
  place: string,
  lists: Seen[],
  on: Workflow[] = [],
): Promise<string[]> {
  const ids = [...new Set(lists.flatMap(spacesOn))];
  const wide = lists.some((list) => only(list) !== place);
  const names = new Map(
    wide && ids.length
      ? (await ctx.db.collection<{ _id: string; name: string }>("space").find({
        _id: { $in: ids },
      })).map((space) => [space._id, space.name])
      : [],
  );
  const watched = wide ? on.filter((w) => w.watch?.length).map((w) => w._id) : [];
  if (watched.length) {
    const told = await ctx.call<Record<string, NamedSpace[]>>("workflow.spaces", {
      workflows: watched,
    });
    for (const { _id, name } of Object.values(told).flat()) names.set(_id, name);
  }
  return lists.map((list) => {
    if (only(list) === place) return "";
    if (list.includes(ALL)) {
      return list.some((one) => one.startsWith("-")) ? "all spaces but some" : "all spaces";
    }
    const known = spacesOn(list).flatMap((space) => names.get(space) ?? []);
    const more = spacesOn(list).length - known.length;
    return inWords([
      ...known,
      ...(more ? [known.length ? `${more} more` : `${more} space${more > 1 ? "s" : ""}`] : []),
    ]);
  });
}

/**
 * The spaces `typed` names, each by its name or id (`all`: all of them, or all that see `on`), among
 * those the agent reaches; or why not.
 */
export async function spacesNamed(
  ctx: Ctx,
  typed: string[],
  on?: Seen,
): Promise<Seen | string> {
  const all = await ctx.db.collection<{ _id: string; name: string; kind: string }>("space")
    .query<{ _id: string; name: string; kind: string }[]>("reached", {});
  const list: Seen = [];
  for (const one of typed) {
    if (["all", "all spaces", "everyone"].includes(fold(one)) || one === ALL) {
      list.push(...(on ?? [ALL]));
      continue;
    }
    const space = all.find((s) => s._id === one) ?? all.find((s) => fold(s.name) === fold(one));
    if (!space) {
      const there = all.filter((s) => s.kind !== "personal" && (!on || sees(on, s._id)));
      return `No space “${one}” that you reach. ` +
        `There's ${there.map((s) => s.name).join(", ") || "none"}.`;
    }
    list.push(space._id);
  }
  return list;
}

/** The workflow `typed` names (its id or name), or the space's first in use; else why not. */
export async function workflowNamed(
  ctx: Ctx,
  space: string,
  typed?: string,
): Promise<Workflow | string> {
  const here = await hereSaid(ctx, space);
  const workflows = await workflowsOf(ctx, space);
  const active = workflows.filter((w) => !w.archived);
  const asked = typed?.trim();
  if (!asked) {
    return active[0] ??
      (workflows.length
        ? `The workflows in ${here} are all archived: ${workflows.map(named).join(", ")}.`
        : `There's no workflow in ${here} yet: make one with create_workflow.`);
  }
  const found = workflows.find((w) => w._id === asked) ??
    workflows.find((w) => fold(w.name) === fold(asked)) ??
    (() => {
      const close = workflows.filter((w) => fold(w.name).includes(fold(asked)));
      return close.length === 1 ? close[0] : undefined;
    })();
  if (found) return found;
  return `No workflow “${asked}” in ${here}.` +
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
  let card = await cards.findOne({ _id: asked, ...listedFrom(space, ctx) });
  if (!card) {
    const all = await cards.find({
      $and: [
        listedFrom(space, ctx),
        ...(workflow ? [{ workflow: workflow._id }] : []),
        ...titled(asked),
      ],
    }, { projection: { title: 1, workflow: 1 } });
    const exact = all.filter((c) => fold(c.title) === fold(asked));
    const close = exact.length ? exact : all.filter((c) => fold(c.title).includes(fold(asked)));
    if (close.length > 1) {
      return `Several cards match “${asked}”: ` +
        close.slice(0, 6).map((c) => cardNamed(c)).join(", ") + ". Say which by its id.";
    }
    card = close[0] ? await cards.findOne({ _id: close[0]._id }) : null;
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

/** What fields are given, by id, as the Actions take them, each said for the answer. */
export type Meant = { fields: GivenFields; said: string[] };

/**
 * What a call gives for the workflow's own fields, named as people name them (`{ Pages: 12 }`), by
 * their ids, each said for the answer; or why not. A choice is its option's name; a card, its
 * title or id, and several, all of them; a number or a checkbox given as text is what it says.
 * What doesn't fit, the Action refuses in words. `card` is the one they're for, if it's there.
 */
export async function valuesNamed(
  ctx: Ctx,
  workflow: Workflow,
  given: Values = {},
  card?: Card,
): Promise<Meant | string> {
  const fields: GivenFields = {};
  const said: string[] = [];
  for (const [typed, value] of Object.entries(given)) {
    const field = fieldOf(onWorkflow(workflow), typed);
    if (!field) {
      const has = onWorkflow(workflow);
      return `“${workflow.name}” has no field “${typed}”. ` +
        (has.length ? `Its fields: ${fieldsSaid(has)}.` : "It has no fields of its own.");
    }
    if (clearsValue(value)) {
      fields[field.id] = null;
      said.push(`${field.name} cleared`);
    } else if (field.type === "card") {
      const to = await cardsNamed(ctx, [value].flat().map(String), field, card);
      if (typeof to === "string") return to;
      fields[field.id] = to.ids;
      said.push(`${field.name}: ${inWords(to.said)}`);
    } else if (Array.isArray(value)) return `“${field.name}” holds one value, not a list.`;
    else {
      const meant = meantBy(field, value!);
      fields[field.id] = meant;
      said.push(`${field.name}: ${gist(valueSaid(field, meant))}`);
    }
  }
  return { fields, said };
}

const clearsValue = (value: Values[string]) =>
  value === null || value === "" || (Array.isArray(value) && !value.length);

/**
 * The cards a card field is to point to, each by its title or id, among all it sees where it works,
 * in any workflow; or why not. Those it points to already that it can't see stay, where several go.
 */
async function cardsNamed(
  ctx: Ctx,
  typed: string[],
  field: WorkflowField,
  card?: Card,
): Promise<{ ids: string[]; said: string[] } | string> {
  const cards = ctx.db.collection<Card>("card");
  const ids: string[] = [];
  const said: string[] = [];
  for (const one of typed) {
    const asked = one.trim().replace(/^\[|\]$/g, "");
    const found = await cards.findOne({ _id: asked });
    const all = found ? [found] : await cards.find({
      $and: [
        ...(card ? [{ _id: { $ne: card._id } }] : []),
        ...(field.workflow ? [{ workflow: field.workflow }] : []),
        ...titled(asked),
      ],
    }, { sort: { at: -1 }, projection: { title: 1 } });
    const exact = all.filter((c) => fold(c.title) === fold(asked));
    const close = found || !exact.length ? all : exact;
    if (!asked || !close.length) return `No card “${asked}” to point “${field.name}” to.`;
    if (close.length > 1) {
      return `Several cards match “${asked}”: ` +
        close.slice(0, 6).map(cardNamed).join(", ") + ". Say which by its id.";
    }
    ids.push(close[0]._id);
    said.push(cardNamed(close[0]));
  }
  if (!field.many || !card) return { ids, said };
  const hidden = (await linksOn(ctx, card)).to.filter((l) => l.field === field.id && !l.card);
  return {
    ids: [...ids, ...hidden.map((link) => link._id)],
    said: [...said, ...hidden.length ? [UNSEEN] : []],
  };
}

/** What a card points to, and what points to it, as the agent may see them. */
export const linksOn = (ctx: Ctx, card: { _id: string }): Promise<Links> =>
  ctx.db.collection("card").query<Links>("links", { card: card._id });

/** A card someone can't see, wherever it would show. */
export const UNSEEN = "a card you can't see";

/** A card as links say it: its title, id, and where it stands. */
export const linkSaid = (card?: LinkedCard): string =>
  card ? `${cardNamed(card)} (${card.workflow.name}, ${card.column.name})` : UNSEEN;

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
export type Values = Record<string, string | number | boolean | null | string[]>;

/** Another space, by its id (your context lists them). */
export type In = string;
