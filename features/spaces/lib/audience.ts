/**
 * Who sees what's written somewhere, and whether they all reach what a
 * work may read (its bound, reach.ts). Labels ask it of every write an
 * agent's work makes (a write beyond its bound is a share: `needs_approval`),
 * and so does code handing work's answer somewhere itself (chat, an answer
 * going back where work was handed over from: `beyond`, in the contract).
 *
 * - **Where it shows.** A conversation shared on its own with someone
 *   outside its space (a contact's chat, `thread:<id>`) shows to them;
 *   anything else, to its space.
 * - **Covered.** Everyone there reaches all the work may read: each space
 *   the work reaches is that place, one it draws on, or (its own Personal
 *   space) one its person reaches; a conversation's, one everyone it's shared
 *   with reaches. The Personal space of the person the work is for is never
 *   asked about: what's theirs, said where they asked, is theirs to answer for.
 * - **Who'd see it.** A space's people: its members and those of the spaces
 *   drawing on it; a Personal space, its person; a conversation shared with
 *   contacts, its contacts, by name.
 */
import { type Actor, type ReadContext, whereOf } from "../../../runtime/mod.ts";
import type { Member } from "../collections/member.ts";
import { nameOf, namesFor, namesOf, PROFILE } from "./names.ts";
import { PERSONAL } from "./personal.ts";
import { ALL, GUESTS, listOf, only, OUT, type Seen, spacesOn, thingAt } from "./seen.ts";
import {
  CHAT,
  coverOf,
  coverOfAll,
  homeOf,
  live,
  narrows,
  ORG,
  ownPersonalOf,
  PUBLIC,
  reachOf,
  runsOrg,
  sharedWith,
} from "./reach.ts";

/** Somewhere a write would show that not everyone reaches all its work may read. */
export type Beyond = {
  /** Where it shows: a space, all (`*`), a conversation (`thread:<id>`), or spaces, a blank between. */
  to: string;
  /** As people say it: "Launch", "Bob's Personal space"; a contact's chat, its contacts' names. */
  named: string;
  /** How many would see it: a space's people; a conversation's contacts. */
  people: number;
  /** It goes to contacts: a conversation shared with someone outside the org. */
  contacts?: true;
};

/**
 * Where what's written to `to` (a space, or a conversation: `thread:<id>`)
 * shows: the conversation, when it's shared on its own with someone outside
 * its space; else its space.
 */
export async function shownAt(to: string, ctx: ReadContext): Promise<string> {
  if (!to.startsWith(`${CHAT}:`)) return to;
  if ((await sharedWith(to, ctx)).length) return to;
  return await homeOf(to, ctx) ?? to;
}

/**
 * Whether everyone who sees what has the list `to` also sees what has the list `from`: work in a
 * channel several spaces see drew only on what they all do.
 */
export const within = (to: Seen, from: Seen): boolean =>
  to.every((one) =>
    one === ALL
      ? from.includes(ALL) && (!from.includes(OUT) || to.includes(OUT))
      : one === GUESTS
      ? from.includes(GUESTS)
      : one.startsWith(OUT) || from.includes(one) ||
        (from.includes(GUESTS) && !from.includes(OUT))
  ) && (!from.includes(OUT) || from.every((one) => !one.startsWith(OUT) || to.includes(one)));

/** Whether everyone who reaches `cover` (a place's, `coverOf`) reaches all `actor`'s work may read. */
export async function covers(
  actor: Actor,
  cover: Set<string>,
  ctx: ReadContext,
): Promise<boolean> {
  if (!narrows(actor) || whereOf(actor) === undefined) return true;
  // Asked elsewhere, its person's own Personal space is theirs to say where they asked: it asks
  // nothing. Work *in* that Personal space reaches all they do, and asks as ever before it goes.
  const where = whereOf(actor);
  const mine = await ownPersonalOf(actor, ctx);
  const own = mine === where ? undefined : mine;
  for (const [key, held] of await reachOf(actor, ctx)) {
    // What the public reads, everyone there reads too.
    if (key === ORG || key === GUESTS || key === own || held.open || cover.has(key)) continue;
    if (held.home && (cover.has(held.home) || held.home === own)) continue;
    return false;
  }
  return true;
}

/** Whether everyone `target` shows to reaches all that `actor`'s work may read. */
export async function covered(actor: Actor, target: string, ctx: ReadContext): Promise<boolean> {
  const at = whereOf(actor);
  if (!narrows(actor) || at === undefined || at === target) return true;
  const wide = (place: string) =>
    place === ALL || place === GUESTS || thingAt(place, ctx) !== undefined;
  // A chat shared with a contact shows to them: what several spaces see is no news of theirs.
  if (target.startsWith(`${CHAT}:`) && (await sharedWith(target, ctx)).length) {
    return !wide(at) && await covers(actor, await coverOf(target, ctx), ctx);
  }
  // To or from what all spaces see, or several do: by their lists.
  if (wide(target) || wide(at)) {
    const [to, from] = await Promise.all([listOf(target, ctx), listOf(at, ctx)]);
    return await coveredBy(actor, to, from, ctx);
  }
  return await covers(actor, await coverOf(target, ctx), ctx);
}

/** The same, by the lists: of what it's written to, and of where the work is. */
export async function coveredBy(
  actor: Actor,
  to: Seen,
  from: Seen,
  ctx: ReadContext,
): Promise<boolean> {
  if (!narrows(actor) || whereOf(actor) === undefined) return true;
  if (!to.length) return true;
  // From one space: as ever, by what its work may read, which every space it goes to must reach.
  if (only(from)) return await covers(actor, await coverOfAll(to, ctx), ctx);
  return within(to, from);
}

/** The people who read `space`: its own, and those of the spaces drawing on it, each once. */
async function peopleOf(space: string, ctx: ReadContext): Promise<Set<string>> {
  const members = ctx.db.collection<Member>("member");
  const people = new Set<string>();
  const seen = new Set<string>([space]);
  let frontier = [space];
  for (let depth = 0; frontier.length && depth < 8; depth++) {
    const found = await members.find(
      frontier.length === 1 ? { space: frontier[0] } : { space: { $in: frontier } },
    );
    frontier = [];
    for (const m of found) {
      if (m.member.startsWith("person:")) people.add(m.member);
      else if (m.member.startsWith("space:")) {
        const drawing = m.member.slice("space:".length);
        if (seen.has(drawing)) continue;
        seen.add(drawing);
        frontier.push(drawing);
      }
    }
  }
  return people;
}

/**
 * Who else reads what's said in `space`, besides the org's own people: its guests, or anyone at
 * all. What all spaces see isn't theirs to read unless it says so (`*guests`), so an agent there
 * doesn't bring it up. Kept.
 */
export const othersAt = (space: string, ctx: ReadContext): Promise<"none" | "guests" | "public"> =>
  ctx.kept(`spaces.others:${space}`, async (ctx) => {
    const members = ctx.db.collection<Member>("member");
    if (await members.findOne({ space, member: PUBLIC })) return "public";
    const people = [...await peopleOf(space, ctx)];
    const guests = people.length
      ? await members.findOne({ _id: { $in: people.map((one) => `${ORG}|${one}`) }, role: "guest" })
      : null;
    return guests ? "guests" : "none";
  });

/** Names, joined as people say them: "Maria", "Maria and João", "Maria, João and Ana". */
const listed = (names: string[]) =>
  names.length < 2 ? names[0] ?? "" : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** `target` as people say it, and who'd see what's written there. */
export async function audienceOf(target: string, ctx: ReadContext): Promise<Omit<Beyond, "to">> {
  if (target.startsWith(`${CHAT}:`)) {
    const outside = (await sharedWith(target, ctx)).filter((m) => m.startsWith("contact:"));
    if (outside.length) {
      const names = await namesFor(ctx, outside);
      return {
        named: listed(outside.map((id) => names[id] ?? "a contact")),
        people: outside.length,
        contacts: true,
      };
    }
  }
  if (target === ALL || target === GUESTS || thingAt(target, ctx)) {
    return await seenBy(await listOf(target, ctx), ctx);
  }
  // A list of several, as `beyond` says it.
  if (target.includes(" ")) return await seenBy(target.split(" "), ctx);
  const space = await ctx.db.collection<{ name: string; kind: string; owner?: string }>("space")
    .findOne({ _id: target });
  if (!space) return { named: "another space", people: 0 };
  if (space.kind === PERSONAL && space.owner) {
    const names = namesOf(
      await ctx.db.collection<{ _id: string; name?: string }>(PROFILE).find({ _id: space.owner }),
    );
    return { named: `${nameOf(space.owner, names)}'s Personal space`, people: 1 };
  }
  return { named: space.name, people: (await peopleOf(target, ctx)).size };
}

/**
 * Who sees what has this list: everyone in a space it names, and, when all spaces see it, the
 * org's people, but those only in spaces left out of it (who runs the org sees it all the same)
 * and, unless it's marked for them too, its guests. `guests`: those among them who are.
 */
export async function readersOf(
  list: Seen,
  ctx: ReadContext,
): Promise<{ people: Set<string>; guests: Set<string> }> {
  const members = ctx.db.collection<Member>("member");
  const named = spacesOn(list);
  const people = new Set<string>();
  for (const found of await Promise.all(named.map((space) => peopleOf(space, ctx)))) {
    for (const one of found) people.add(one);
  }
  const inOrg = await members.find({ space: ORG });
  const roles = new Map(inOrg.map((m) => [m.member, m.role]));
  if (list.includes(ALL)) {
    const everyone = (await members.find({ on: { $exists: false } }))
      .filter((m) => m.member.startsWith("person:") && live(m));
    // Someone's Personal space isn't one they'd see it in.
    const out = list.includes(OUT)
      ? new Set([
        ...list.filter((one) => one.startsWith(OUT)).map((one) => one.slice(1)),
        ...(await ctx.db.collection("space").find({ kind: PERSONAL })).map((s) => String(s._id)),
      ])
      : new Set<string>();
    const places = new Map<string, string[]>();
    for (const m of everyone) {
      const theirs = places.get(m.member) ?? [];
      if (m.space !== ORG) theirs.push(m.space);
      places.set(m.member, theirs);
    }
    for (const [one, spaces] of places) {
      const role = roles.get(one);
      if (role === "guest") {
        if (list.includes(GUESTS)) people.add(one);
        continue;
      }
      const hidden = spaces.some((s) => list.includes(`${OUT}${s}`)) &&
        spaces.every((s) => out.has(s));
      if (runsOrg(role) || !hidden) people.add(one);
    }
  }
  return {
    people,
    guests: new Set([...people].filter((one) => roles.get(one) === "guest")),
  };
}

/** A list as people say it ("Alpha and Beta", "all spaces"), and how many people see what has it. */
export async function seenBy(list: Seen, ctx: ReadContext): Promise<Omit<Beyond, "to">> {
  const named = await Promise.all(spacesOn(list).map((space) => audienceOf(space, ctx)));
  return {
    named: list.includes(ALL)
      ? list.includes(GUESTS) ? "all spaces, and their guests" : "all spaces"
      : listed(named.map((space) => space.named)),
    people: (await readersOf(list, ctx)).people.size,
  };
}

/**
 * Whether writing to `to` (a space, or a conversation: `thread:<id>`) as
 * `actor` shows its work to someone who can't see all it may read: where,
 * as people say it, and who'd see it. Undefined when everyone there could,
 * or the work isn't narrowed (a person's own, the system's).
 */
export async function beyond(
  actor: Actor,
  to: string | Seen,
  ctx: ReadContext,
): Promise<Beyond | undefined> {
  const at = whereOf(actor);
  if (!narrows(actor) || at === undefined) return undefined;
  if (typeof to !== "string") {
    const place = to.length === 1 ? to[0] : to.includes(ALL) ? ALL : to.join(" ");
    if (to.length === 1) return await beyond(actor, place, ctx);
    if (await coveredBy(actor, to, await listOf(at, ctx), ctx)) return undefined;
    return { to: place, ...await seenBy(to, ctx) };
  }
  const target = await shownAt(to, ctx);
  if (await covered(actor, target, ctx)) return undefined;
  return { to: target, ...await audienceOf(target, ctx) };
}
