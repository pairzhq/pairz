/**
 * Whether the caller may do something in a space (`read`, `write`, `manage`):
 * what reach says, with every limit on them; and whether they're there at all
 * (`present`: the space, or a document in it, such as a contact's chat).
 * Trusted code asks here before it goes on as the system, and no one else
 * works this out.
 */
import {
  type Actor,
  type Context,
  forbidden,
  invalid,
  matches,
  personOf,
  type ReadContext,
  whereOf,
} from "../../../runtime/mod.ts";
import type { Member } from "../collections/member.ts";
import { audienceOf, type Beyond, beyond as beyondOf, shownAt, shownTo } from "./audience.ts";
import { needsApproval } from "./labels.ts";
import { PERSONAL } from "./personal.ts";
import { docKey, narrows, reachOf, type Verb, verbsOn } from "./reach.ts";
import { whole } from "./rules.ts";
import { ALL, GUESTS, listOf, OUT, type Seen, spacesOn, thingAt, tidy } from "./seen.ts";

export async function may(
  ctx: Context,
  verb: Verb,
  space: string,
  /** A document of this collection, its id `space`, shared on its own: asked about as itself. */
  on?: string,
): Promise<boolean> {
  const { actor } = ctx;
  if (!actor || actor.kind === "system") return true;
  // Read as the system: what's read to decide labels nothing the caller then writes.
  const reach = await reachOf(actor, ctx.as());
  // Where several spaces see what's there (a channel of theirs): as its list says.
  if (!on && thingAt(space, ctx)) return (await verbsAt(ctx, space)).has(verb);
  const held = reach.get(on ? docKey(on, space) : space);
  // A document shared on its own is never a space: only asked about as that document.
  return !!held && !!held.on === !!on && held.can.has(verb);
}

/** What the caller may do with what has this list, or what's at this place. */
export async function verbsAt(ctx: Context, at: string | Seen): Promise<Set<Verb>> {
  const { actor } = ctx;
  if (!actor || actor.kind === "system") return new Set<Verb>(["read", "write", "manage"]);
  const system = ctx.as();
  const reach = await reachOf(actor, system);
  // Work there: what its place lets it.
  const held = typeof at === "string" ? reach.get(at) : undefined;
  if (held) return held.can;
  return verbsOn(typeof at === "string" ? await listOf(at, system) : at, reach);
}

/** Throws `forbidden`, with `message`, unless the caller may, of what has this list or is there. */
export async function mustSee(
  ctx: Context,
  verb: Verb,
  at: string | Seen,
  message: string,
): Promise<void> {
  if (!(await verbsAt(ctx, at)).has(verb)) throw forbidden(message);
}

/** Whether `actor` may make, take away or say who sees what has this list: in every space on it. */
async function mayWhole(
  actor: Actor | undefined,
  verb: Verb,
  list: Seen,
  ctx: ReadContext,
): Promise<boolean> {
  if (!actor || actor.kind === "system") return true;
  const reach = await reachOf(actor, ctx);
  // A space put away is read, not written in: nothing new is only there.
  const named = spacesOn(list);
  const away = named.filter((space) => reach.get(space)?.can.has(verb) === false);
  if (verb === "write" && named.length && away.length === list.length) return false;
  const rule = await whole(actor, reach, verb, ctx);
  return rule === true || matches({ in: list }, rule);
}

/**
 * What the asker may do with what has this list, for a page to offer: work on it (`write`), and,
 * as who may in every space on it, take it away or say who sees it (`whole`).
 */
export async function rightsTo(
  ctx: ReadContext,
  list: Seen,
  verb: Verb = "write",
): Promise<{ write: boolean; whole: boolean }> {
  const { actor } = ctx;
  if (!actor || actor.kind === "system") return { write: true, whole: true };
  return {
    write: verbsOn(list, await reachOf(actor, ctx)).has(verb),
    whole: await mayWhole(actor, verb, list, ctx),
  };
}

/**
 * Who sees something, as an Action is given it, checked: spaces that are there, one Personal space
 * alone, or all of them. An agent `works` for someone in their Personal space, so others may be on
 * its list too; anything else there is its person's alone. Read as the system.
 */
export async function listGiven(
  system: Context,
  given: readonly string[],
  works = false,
): Promise<Seen> {
  const list = tidy(given);
  if (!list) throw invalid("Say who sees it: at least one space, or all of them.");
  const named = spacesOn(list);
  const all = [
    ...named,
    ...list.filter((one) => one.startsWith(OUT) && one !== OUT).map((one) => one.slice(OUT.length)),
  ];
  const spaces = await system.db.collection("space").find({ _id: { $in: all } });
  if (spaces.length !== all.length) throw invalid("One of those spaces isn't there.");
  if (
    !works && list.length > 1 &&
    spaces.some((space) => space.kind === PERSONAL && named.includes(String(space._id)))
  ) {
    throw invalid("A Personal space is one person's: what others see too isn't kept there.");
  }
  return list;
}

/**
 * Refuses, in words for whoever called, making something with this list where the caller may not:
 * what all spaces see is for who runs the org to make, and what several see, for who may write in
 * each. Work that would show it to more people than are where it is asks its person first
 * (`needs_approval`, showing `says`).
 */
export async function mustMake(ctx: Context, list: Seen, says: string): Promise<void> {
  const { actor } = ctx;
  // As it would be once its person said yes.
  const yes = actor && {
    ...actor,
    approved: [...Array.isArray(actor.approved) ? actor.approved : [], ALL],
  };
  if (!await mayWhole(yes, "write", list, ctx.as())) {
    throw forbidden(
      list.includes(ALL) || list.includes(GUESTS)
        ? "Only the org's owners and admins make what all spaces see. Make it in a space."
        : list.length > 1
        ? "Only someone who may write in every space that sees this makes things here. Make it " +
          "in a space of yours."
        : "You can read what's in this space but not add to it: an editor or a manager of it can.",
    );
  }
  await mustCover(ctx, list, says);
}

/**
 * Whether the caller is in `space` at all: they reach it, or a document in it
 * on its own (a contact, its chat there). What's said to anyone there (who
 * answers in it) is said to them too.
 */
export async function present(ctx: Context, space: string): Promise<boolean> {
  const { actor } = ctx;
  if (!actor || actor.kind === "system") return true;
  const reach = await reachOf(actor, ctx.as());
  return (!!reach.get(space) && !reach.get(space)!.on) ||
    [...reach.values()].some((held) => held.on && held.home === space);
}

/** Throws `forbidden`, with `message`, unless the caller may. */
export async function must(
  ctx: Context,
  verb: Verb,
  space: string,
  message = `You can't ${verb} in that space.`,
): Promise<void> {
  if (!await may(ctx, verb, space)) throw forbidden(message);
}

/** Throws `forbidden`, with `message`, unless it's the caller's own (`owner`), or the caller may. */
export async function mustOwnOr(
  ctx: Context,
  owner: string,
  verb: Verb,
  space: string,
  message: string,
): Promise<void> {
  if (owner !== personOf(ctx.actor)) await must(ctx, verb, space, message);
}

/**
 * Who a document is shared with on its own (a chat's contacts:
 * `contact:c1`), read as the system: none for one that isn't.
 */
export async function sharedWith(
  ctx: Pick<Context, "as">,
  on: string,
  id: string,
): Promise<string[]> {
  const found = await ctx.as().db.collection<Member>("member").find({ space: docKey(on, id) });
  return found.map((m) => m.member);
}

/**
 * Whether what the caller's work writes to `to` (a space, or a
 * conversation: `thread:<id>`) would show it to someone who can't see all
 * that work may read (its bound, reach.ts): where it would show, as people
 * say it, and how many would see it there. Undefined when everyone there
 * could, or the caller's work isn't narrowed (a person's own, the
 * system's). Code that writes somewhere for an agent's work itself (an
 * answer handed back) asks here first, as the rules do of the work's own
 * writes. Read as the system: deciding it reads what the caller may not.
 */
export async function beyond(ctx: Context, to: string | Seen): Promise<Beyond | undefined> {
  return ctx.actor ? await beyondOf(ctx.actor, to, ctx.as()) : undefined;
}

/**
 * Refuses what the caller's work would change at `to` (`needs_approval`, which its turn asks its
 * person about, showing `says`) when that goes `beyond` its bound and they haven't said yes to
 * there. For an Action that changes what's there already: the rules ask of what's new by
 * themselves, not of an update.
 */
export async function mustCover(ctx: Context, to: string | Seen, says: string): Promise<void> {
  asked(ctx, await beyond(ctx, to), says);
}

/** Refuses what would show somewhere (`wider`), till whom the caller works for says yes to there. */
function asked(ctx: Context, wider: Beyond | undefined, says: string): void {
  const approved = ctx.actor?.approved;
  if (!wider || (Array.isArray(approved) && approved.includes(wider.to))) return;
  throw needsApproval(wider.to, wider.named, says);
}

/**
 * The same, of what shows more than what's said where the work is (other spaces' things: every card
 * of a workflow): whom it's for is asked wherever it's done.
 */
export async function mustAsk(ctx: Context, to: Seen, says: string): Promise<void> {
  const { actor } = ctx;
  if (!actor || !narrows(actor) || whereOf(actor) === undefined) return;
  asked(ctx, await shownTo(to, actor, ctx.as()), says);
}

/**
 * The same, of a change to what has this list already: one that names where the work is asks
 * nothing, as a person chose who sees it.
 */
export async function mustCoverChange(ctx: Context, list: Seen, says: string): Promise<void> {
  if (!ctx.in || !list.includes(ctx.in) || ctx.in === ALL) await mustCover(ctx, list, says);
}

/**
 * Who'd see what's written to `to` (a space, or a conversation:
 * `thread:<id>`): where it shows, as people say it, and how many would see
 * it there (a space's people; a conversation shared with contacts, its
 * contacts). For asking someone about a share. Read as the system.
 */
export async function audience(ctx: Context, to: string): Promise<Beyond> {
  const system = ctx.as();
  const target = await shownAt(to, system);
  return { to: target, ...await audienceOf(target, system, ctx.actor) };
}
