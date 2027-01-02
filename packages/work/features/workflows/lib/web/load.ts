/**
 * What a workflow's Views read, as the person: the workflow, the cards seen where
 * they are (a space's, or all they see: `*`), each column's latest when it's
 * finished (lib/cards.ts), who's in the spaces that see them, what chat says
 * of the agents among those and on its cards
 * (their names and emojis), the people's names (their profiles', on its
 * cards too: who made and changed them), what its cards point to, what the
 * person may do with each, and the spaces they reach (what they
 * may do there, and what each is called). Each read is live: the View runs
 * again when what it read changes.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "pairz";
import {
  ALL,
  listedAt,
  namesIn,
  only,
  type Seen,
  sees,
  spacesOn,
} from "pairz/features/spaces/contract";
import type { Card, Pointing, Workflow } from "../../contract.ts";
import { cardReads, type Cards, cardsRead } from "../cards.ts";
import { onWorkflow } from "../workflow-fields.ts";
import { type Names, peopleOf, type Someone, type Team } from "./shown.ts";

/** A space as `space.reached` answers: with what the person may do there. */
export type Place = {
  _id: string;
  name: string;
  kind: string;
  owner?: string;
  archived?: string;
  can?: string[];
};

/** What a place is called where it shows: yours is "Personal", `*` the org. */
export const placeName = (p?: Pick<Place, "name" | "kind">, place?: string) =>
  place === ALL ? "the org" : !p ? "this space" : p.kind === "personal" ? "Personal" : p.name;

export const placesOf = (ctx: ViewContext<ReactNode>) =>
  ctx.db.collection("space").query<Place[]>("reached", {}).value;

/** Whether the person may add to a space. */
export const writes = (place?: Place) => !!place?.can?.includes("write") && !place.archived;

/**
 * Where a workflow is looked at from: the space its address says, when it sees it; else its only
 * one, or, when several do, the org (`*`): every card of it they see.
 */
export const placeOn = (workflow: Workflow, said: unknown): string =>
  typeof said === "string" && said !== ALL && sees(workflow.in, said)
    ? said
    : said === ALL
    ? ALL
    : only(workflow.in) ?? ALL;

/** What someone may do with what a list of spaces sees: work on it, and, as `whole`, set it up, share it, take it away. */
export type Rights = { write: boolean; whole: boolean };
export const NO_RIGHTS: Rights = { write: false, whole: false };

/** The same of each list, by itself (`rightsOn`). */
export type AllRights = Record<string, Rights>;
export const rightsOn = (rights: AllRights | undefined, list: Seen): Rights =>
  rights?.[list.join()] ?? NO_RIGHTS;

export type Loaded = {
  cards?: Card[];
  /** The columns with older cards than those. */
  older?: string[];
  people?: Someone[];
  team?: Team;
  names?: Names;
  /** What each card points to, by its id, when the workflow has card fields. */
  pointing?: Pointing;
  /** What they may do with the workflow, and with each card. */
  rights?: AllRights;
};

/** A workflow's cards seen at `place` once they're all there, with the latest `latest` of each finished column. */
export function cardsOn(
  ctx: ViewContext<ReactNode>,
  workflow: Workflow,
  place: string,
  latest?: number,
): Cards | undefined {
  const cards = ctx.db.collection<Card>("card");
  const seen = place === ALL ? {} : listedAt(place);
  const found = cardReads(workflow, seen, latest).map((r) => cards.find(r.filter, r.options).value);
  return found.every((c) => c !== undefined) ? cardsRead(found, latest) : undefined;
}

/** What they may do with what each of these lists sees. */
export const rightsTo = (ctx: ViewContext<ReactNode>, lists: Seen[]): AllRights | undefined => {
  const each = [...new Map(lists.map((list) => [list.join(), list]))];
  const found = ctx.db.collection("workflow").query<Rights[]>("rights", {
    lists: each.map(([, list]) => list),
  }).value;
  return found && Object.fromEntries(each.map(([key], i) => [key, found[i]]));
};

/**
 * A workflow's cards seen at `place`, and who's in the spaces that see them (people, then agents,
 * shown as chat shows them): the latest `latest` of each finished column, and the card `opened`,
 * however old.
 */
export function workflowData(
  ctx: ViewContext<ReactNode>,
  workflow: Workflow | null | undefined,
  place: string,
  { latest, opened }: { latest?: number; opened?: string } = {},
): Loaded {
  if (!workflow) return {};
  const on = cardsOn(ctx, workflow, place, latest);
  const one = opened
    ? ctx.db.collection<Card>("card").findOne({ _id: opened, workflow: workflow._id }).value
    : null;
  const cards = !on || one === undefined
    ? undefined
    : one && !on.cards.some((c) => c._id === one._id)
    ? [...on.cards, one]
    : on.cards;
  const rights = rightsTo(ctx, [workflow.in, ...(cards ?? []).flatMap((c) => [c.in, c.own])]);
  // Those a card here may go to: who's in a space that sees it.
  const lists = [place === ALL ? workflow.in : [place], ...(cards ?? []).map((c) => c.in)];
  const all = lists.some((list) => list.includes(ALL));
  const spaces = [...new Set(lists.flatMap(spacesOn)), ...(all ? [ALL] : [])].sort();
  const members = ctx.db.collection<Member>("member").find(
    // Everyone in the org, and every space's agents, where all spaces see one.
    all
      ? { $or: [{ space: { $in: spaces } }, { member: { $regex: "^agent:" } }] }
      : { space: spaces.length === 1 ? spaces[0] : { $in: spaces } },
  ).value;
  const held = (cards ?? []).flatMap((c) => c.assignee ? [c.assignee] : []);
  const agents = members
    ? [...new Set([...members.map((m) => m.member), ...held])]
      .filter((k) => k.startsWith("agent:")).map((k) => k.slice(6)).sort()
    : undefined;
  const team = agents
    ? ctx.db.collection("thread").query<Team>("agents", { in: place, names: agents }).value
    : undefined;
  const names = namesIn(
    ctx,
    [
      ...(members ?? []).map((m) => m.member),
      ...held,
      ...(cards ?? []).flatMap((c) => [c.by, c.updatedBy]),
    ].filter((k): k is string => !!k?.startsWith("person:")),
  );
  const pointing = cards?.length && onWorkflow(workflow).some((f) => f.type === "card")
    ? ctx.db.collection("card").query<Pointing>("pointing", { cards: cards.map((c) => c._id) })
      .value
    : undefined;
  return {
    cards: rights ? cards : undefined,
    older: on?.older,
    ...(rights ? { rights } : {}),
    ...(pointing ? { pointing } : {}),
    ...(members && (team || !agents?.length)
      ? { people: peopleOf(members, team, ctx.viewer?.name, held, names) }
      : {}),
    ...(team ? { team } : {}),
    names,
  };
}

type Member = { space: string; member: string; role?: string };
