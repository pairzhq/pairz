/**
 * What workflows' Actions read first, as whoever calls them: a workflow, a card,
 * and whether someone is in a space that sees a card (its owner has to be). What the
 * caller doesn't reach, the rules keep out of sight, so it reads as missing.
 */
import {
  ALL,
  nameOf,
  namesFor,
  OUT,
  type Seen,
  spacesOn,
} from "pairz/features/spaces/contract";
import type { Card, Workflow } from "../contract.ts";
import { invalid, notFound } from "./errors.ts";

type Reads = {
  db: {
    collection<T>(name: string): {
      findOne(filter: Record<string, unknown>): Promise<T | null>;
    };
  };
};

export async function workflowOf(ctx: Reads, id: string): Promise<Workflow> {
  const found = await ctx.db.collection<Workflow>("workflow").findOne({ _id: id });
  if (!found) {
    throw notFound(
      "No such workflow here: it may have been deleted, or it's in a space you're not in.",
    );
  }
  return found;
}

/** A card, and its workflow: a card whose workflow they don't see (any more) isn't there either. */
export async function cardOn(ctx: Reads, id: string): Promise<{ card: Card; workflow: Workflow }> {
  const card = await ctx.db.collection<Card>("card").findOne({ _id: id });
  const workflow = card &&
    await ctx.db.collection<Workflow>("workflow").findOne({ _id: card.workflow });
  if (!workflow) throw notFound("No such card here: it may have been deleted or moved away.");
  return { card, workflow };
}

/** Whether `who` (`person:ana`, `agent:north`) is in a space on this list. */
export async function isAmong(ctx: Reads, list: Seen, who: string): Promise<boolean> {
  const members = ctx.db.collection<{ role: string }>("member");
  const named = spacesOn(list);
  if (named.length && await members.findOne({ space: { $in: named }, member: who })) return true;
  if (!list.includes(ALL)) return false;
  // All spaces: everyone in the org but its guests, and but those only in what's left out.
  const org = await members.findOne({ space: ALL, member: who });
  if (org?.role === "guest") return false;
  const left = list.filter((one) => one.startsWith(OUT) && one !== OUT).map((one) => one.slice(1));
  return !!await members.findOne({ space: { $nin: [ALL, ...left] }, member: who }) ||
    (!!org && (!left.length || !await members.findOne({ space: { $in: left }, member: who })));
}

/**
 * Throws unless `who` is in a space that sees the card: cards go to those who can. Who isn't, it
 * names (a person by their name).
 */
export async function mustBeAmong(
  ctx: Reads & Parameters<typeof namesFor>[0],
  list: Seen,
  who: string,
): Promise<void> {
  if (await isAmong(ctx, list, who)) return;
  const name = who.startsWith("agent:")
    ? `The agent ${nameOf(who)}`
    : nameOf(who, await namesFor(ctx, [who]));
  throw invalid(
    `${name} isn't in ${list.length > 1 ? "any space that sees this card" : "this space"}.`,
  );
}
