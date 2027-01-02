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
import { ALL, GUESTS, isAll, listOf, only, OUT, type Seen, spacesOn } from "./seen.ts";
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

/** Who a conversation (`thread:<id>`) is shared with on its own; nobody, for another place. */
const outsidersOf = async (place: string, ctx: ReadContext): Promise<string[]> =>
  place.startsWith(`${CHAT}:`) ? await sharedWith(place, ctx) : [];

/**
 * Where what's written to a place shows: a conversation, when it's shared on its own with someone
 * outside its space; else its space.
 */
export const shownAt = async (to: string, ctx: ReadContext): Promise<string> =>
  (await outsidersOf(to, ctx)).length ? to : await homeOf(to, ctx) ?? to;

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

/**
 * Whether everyone who sees what's written to `to` (a list; a conversation shared on its own, by
 * its key) reaches all that `actor`'s work, at `at`, may read.
 */
async function covered(
  actor: Actor,
  to: string | Seen,
  at: string,
  ctx: ReadContext,
): Promise<boolean> {
  const from = await listOf(at, ctx);
  // From where several spaces see it, or all do: to who all see it there. (Contacts don't.)
  if (!only(from)) return typeof to !== "string" && within(to, from);
  const cover = await (typeof to === "string" ? coverOf(to, ctx) : coverOfAll(to, ctx));
  // Asked elsewhere, its person's own Personal space is theirs to say where they asked: it asks
  // nothing. Work *in* that Personal space reaches all they do, and asks as ever before it goes.
  const mine = await ownPersonalOf(actor, ctx);
  const own = mine === at ? undefined : mine;
  return [...await reachOf(actor, ctx)].every(([key, held]) =>
    // What the public reads, everyone there reads too.
    isAll(key) || key === own || held.open || cover.has(key) ||
    (!!held.home && (cover.has(held.home) || held.home === own))
  );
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

/** A space, as people say it: "Launch", "Bob's Personal space". */
async function calledOf(space: string, ctx: ReadContext): Promise<string> {
  const found = await ctx.db.collection<{ name: string; kind: string; owner?: string }>("space")
    .findOne({ _id: space });
  if (!found) return "another space";
  if (found.kind !== PERSONAL || !found.owner) return found.name;
  const names = namesOf(
    await ctx.db.collection<{ _id: string; name?: string }>(PROFILE).find({ _id: found.owner }),
  );
  return `${nameOf(found.owner, names)}'s Personal space`;
}

/** Who'd see what's written to `to` (a place, or a list), as people say it. */
export async function audienceOf(
  to: string | Seen,
  ctx: ReadContext,
): Promise<Omit<Beyond, "to">> {
  if (typeof to === "string") {
    const outside = (await outsidersOf(to, ctx)).filter((m) => m.startsWith("contact:"));
    if (outside.length) {
      const names = await namesFor(ctx, outside);
      return {
        named: listed(outside.map((id) => names[id] ?? "a contact")),
        people: outside.length,
        contacts: true,
      };
    }
    // Spaces, as `beyond` says them, or a place.
    to = to.includes(" ") ? to.split(" ") : await listOf(to, ctx);
  }
  return {
    named: to.includes(ALL)
      ? to.includes(GUESTS) ? "all spaces, and their guests" : "all spaces"
      : listed(await Promise.all(spacesOn(to).map((space) => calledOf(space, ctx)))),
    people: (await readersOf(to, ctx)).people.size,
  };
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
      if (role === "guest" && !list.includes(GUESTS)) continue;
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

/**
 * Whether writing to `to` (a place, or a list) as `actor` shows its work to someone who can't see
 * all it may read: where, as people say it, and who'd see it. Undefined when everyone there could,
 * or the work isn't narrowed (a person's own, the system's).
 */
export async function beyond(
  actor: Actor,
  to: string | Seen,
  ctx: ReadContext,
): Promise<Beyond | undefined> {
  const at = whereOf(actor);
  if (!narrows(actor) || at === undefined) return undefined;
  const target = typeof to === "string" ? await shownAt(to, ctx) : to.length === 1 ? to[0] : to;
  if (target === at) return undefined;
  const alone = typeof target === "string" && (await outsidersOf(target, ctx)).length > 0;
  const sees = typeof target !== "string" || alone ? target : await listOf(target, ctx);
  if (!sees.length || await covered(actor, sees, at, ctx)) return undefined;
  return {
    to: typeof target === "string" ? target : target.includes(ALL) ? ALL : target.join(" "),
    ...await audienceOf(sees, ctx),
  };
}
