/**
 * What a workflow's Views read, as the person: the workflow, its cards (the latest
 * of a finished column's: lib/cards.ts), its space's members, what chat says
 * of the agents among them and on its cards
 * (their names and emojis), the people's names (their profiles', on its
 * cards too: who made and changed them), and the spaces the person reaches (what they
 * may do there, and what each is called). Each read is live: the View runs
 * again when what it read changes.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "pairz";
import { namesIn } from "pairz/features/spaces/contract";
import type { Card, Workflow } from "../../contract.ts";
import { cardReads, type Cards, cardsRead } from "../cards.ts";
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

/** What a space is called where it shows: yours is "Personal". */
export const placeName = (p?: Pick<Place, "name" | "kind">) =>
  !p ? "this space" : p.kind === "personal" ? "Personal" : p.name;

export const placesOf = (ctx: ViewContext<ReactNode>) =>
  ctx.db.collection("space").query<Place[]>("reached", {}).value;

export type Loaded = {
  cards?: Card[];
  /** The columns with older cards than those. */
  older?: string[];
  people?: Someone[];
  team?: Team;
  names?: Names;
};

/** A workflow's cards once they're all there, with the latest `latest` of each finished column. */
export function cardsOn(
  ctx: ViewContext<ReactNode>,
  workflow: Workflow,
  latest?: number,
): Cards | undefined {
  const cards = ctx.db.collection<Card>("card");
  const found = cardReads(workflow, latest).map((r) => cards.find(r.filter, r.options).value);
  return found.every((c) => c !== undefined) ? cardsRead(found, latest) : undefined;
}

/**
 * A workflow's cards, and who's in its space (people, then agents, shown as chat shows them): the
 * latest `latest` of each finished column, and the card `opened`, however old.
 */
export function workflowData(
  ctx: ViewContext<ReactNode>,
  workflow?: Workflow | null,
  { latest, opened }: { latest?: number; opened?: string } = {},
): Loaded {
  if (!workflow) return {};
  const on = cardsOn(ctx, workflow, latest);
  const one = opened
    ? ctx.db.collection<Card>("card").findOne({ _id: opened, workflow: workflow._id }).value
    : null;
  const cards = !on || one === undefined
    ? undefined
    : one && !on.cards.some((c) => c._id === one._id)
    ? [...on.cards, one]
    : on.cards;
  const members =
    ctx.db.collection<{ member: string }>("member").find({ space: workflow.in }).value;
  const held = (cards ?? []).flatMap((c) => c.assignee ? [c.assignee] : []);
  const agents = members
    ? [...new Set([...members.map((m) => m.member), ...held])]
      .filter((k) => k.startsWith("agent:")).map((k) => k.slice(6)).sort()
    : undefined;
  const team = agents
    ? ctx.db.collection("thread").query<Team>("agents", { in: workflow.in, names: agents }).value
    : undefined;
  const names = namesIn(
    ctx,
    [
      ...(members ?? []).map((m) => m.member),
      ...held,
      ...(cards ?? []).flatMap((c) => [c.by, c.updatedBy]),
    ].filter((k): k is string => !!k?.startsWith("person:")),
  );
  return {
    cards,
    older: on?.older,
    ...(members && (team || !agents?.length)
      ? { people: peopleOf(members, team, ctx.viewer?.name, held, names) }
      : {}),
    ...(team ? { team } : {}),
    names,
  };
}
