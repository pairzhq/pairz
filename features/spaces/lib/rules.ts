/**
 * The rules, as filters (the runtime's `guard`). A shared collection's
 * documents live `in` a space (the `shared` resource names them and their
 * field): an actor reads those in spaces they may read, and writes those in
 * spaces they may write (or manage, for some), plus documents shared with
 * them on their own and those documents' parts (a chat's messages come with
 * it), a contact only what its collection lets one read (a chat's messages,
 * not its agents' private steps). What keeps a list of who sees it goes by
 * that. A query that names a space, or a document it reaches, needs nothing more:
 * it goes to the store as it is. Spaces and memberships are readable where reached and
 * changed only by those who manage them (and a contact's own memberships read by
 * its own key: where its chats are); invitations are their
 * managers', and read by whom they're to (by the email they signed in with).
 * A contact's own read from its browser (`direct`) names what of its own it
 * reads, 32 ids at most: its chats or documents, or its memberships by its key.
 * Spaces, memberships, invitations and requests are never written directly
 * from outside (`direct`): who's where changes only through their Actions.
 * Nor does a contact add anything directly: it adds through Actions, where
 * the app says what a stranger may do.
 */
import {
  type Actor,
  failure,
  type Filter,
  type Guard,
  matches,
  principalOf,
  type ReadContext,
  whereOf,
} from "../../../runtime/mod.ts";
import { othersAt } from "./audience.ts";
import { outsideOf } from "./outside.ts";
import {
  CHAT,
  homeOf,
  inASpace,
  keyOf,
  memberKey,
  narrows,
  ORG,
  type Reach,
  reachOf,
  type Verb,
  where,
} from "./reach.ts";
import { GUESTS, isPersonal, listOf, OUT, placeKey, placeOf, thingAt, without } from "./seen.ts";

/**
 * The `shared` resource: collections whose documents live in spaces, the
 * field saying where (`in`), whether they keep what their writers' work drew
 * on (`drew`, see labels.ts), what
 * changing one needs where it lives (`write`: "write" by default, "manage"
 * for those only its managers change), whether each works in the spaces on its list (`works`:
 * agents; the app declares some in code, each there with no document until
 * someone says more of it, and who manages a space brings one in and takes it
 * out, showing.ts), and whether each is part of a document
 * of another shared collection (`part`: that collection, which its field of
 * the same name names: a message's `thread`), reached with it when that
 * document is shared on its own, and what of it a contact reads (`contact`:
 * a filter its documents must match too, for a contact acting itself, never
 * the agent working for it: a chat's messages without its agents' private
 * steps), and whether each keeps a list of who sees it (`list`, its `in`;
 * seen.ts) rather than the one space it's in, and the Action that changes it
 * when more than the list does (`seen`: a chat's messages say where it is);
 * whether changing one in any way takes who may in every space on its list,
 * as making one does (`whole`: a workflow's setup is the same for all who
 * see it), rather than in one of them; and the field that says which of the
 * spaces that see it are its own (`own`), when others only watch: those it
 * takes to make, take away or show it (a card, whose workflow says who sees
 * every one of its cards).
 */
export type Shared = Record<
  string,
  {
    field?: string;
    drew?: boolean;
    write?: Verb;
    works?: boolean;
    part?: string;
    contact?: Filter;
    list?: boolean;
    seen?: string;
    whole?: boolean;
    own?: string;
  }
>;

/** A field's condition, as a filter. */
const on = (field: string, condition: unknown): Filter => ({ [field]: condition });
/** Every one of these, as one filter. */
const every = (filters: Filter[]): Filter =>
  filters.length > 1 ? { $and: filters } : filters[0] ?? {};
const NOTHING: Filter = { $in: [] };

/**
 * What of a shared collection with a list (`list`) an actor reads, or works on (`write`): where
 * one of its places is named (`places`: what's part of a thing says it), as its list says it
 * (`listed`).
 */
type Sight = { places: string[]; listed: Filter };

/**
 * What's listed for `places`, where someone reads or works: it names one, and, if all spaces see it
 * (guests too), one of theirs isn't left out. Theirs to read, whatever's asked: nobody works on
 * what they don't see.
 */
function among(places: string[], reach: Reach): Filter {
  const named = on("in", { $in: places });
  const all = places.includes(ORG) || places.includes(GUESTS);
  const spaces = where(reach, "read").filter((key) => inASpace(key, reach));
  if (!all || !spaces.length || reach.get(ORG)?.can.has("manage")) return named;
  const rule = spaces.length === 1
    ? on("in", { $in: places, $ne: without(spaces[0]) })
    : every([named, {
      $or: [OUT, ...spaces.map(without)].map((mark) => on("in", { $ne: mark })),
    }]);
  // What names a space the public reads is anyone's, whatever it's left out of.
  const open = places.filter((key) => reach.get(key)!.open);
  return open.length ? { $or: [rule, on("in", { $in: open })] } : rule;
}

/** What whoever `actor` works for reaches themselves, wherever the work is. */
const reachBehind = (actor: Actor, ctx: ReadContext): Promise<Reach> =>
  reachOf(
    { ...(principalOf(actor) ?? actor), in: undefined, outside: outsideOf(actor) } as Actor,
    ctx,
  );

/**
 * What `actor` sees of a collection's documents that keep a list, and works on. Their own: what
 * names a space of theirs, and what all spaces see. Work for them: what everyone where it is
 * sees, so what it says there is never news to them, as far as its person does too, and what's
 * their person's own.
 */
async function sight(
  actor: Actor,
  reach: Reach,
  verb: "read" | "write",
  /** What agents work with (skills, apps), not what's said or written: its words aren't told. */
  used: boolean,
  ctx: ReadContext,
): Promise<Sight> {
  const places = where(reach, verb);
  const at = narrows(actor) ? whereOf(actor) : undefined;
  const everywhere = at === undefined || !!reach.get(at)?.own && reach.get(at)!.can.has("write");
  if (everywhere) {
    const mine = among(places, reach);
    if (actor.kind !== "agent" || !narrows(actor)) return { places, listed: mine };
    // It may not work in all its person's spaces: what those are left out of, it doesn't see either.
    const theirs = await reachBehind(actor, ctx);
    return { places, listed: every([mine, among(where(theirs, verb), theirs)]) };
  }
  const own = places.filter((key) => reach.get(key)!.own);
  const list = await listOf(at, ctx);
  // Where several spaces see it, or anyone at all, its reach says only that: its person's says too.
  const theirs = list.length > 1 || reach.get(at)?.open ? await reachBehind(actor, ctx) : undefined;
  const each = await Promise.all(
    list.filter((one) => !one.startsWith(OUT)).map(async (one) => {
      if (one === GUESTS) return [GUESTS];
      if (one === ORG) return list.includes(GUESTS) ? [GUESTS] : [ORG, GUESTS];
      const drawn = list.length === 1
        ? places.filter((key) => !reach.get(key)!.own && key !== ORG && key !== GUESTS)
        : [one, ...(await reachOf({ kind: "space", id: one }, ctx)).keys()];
      if (!reach.has(GUESTS) && list.length === 1) return drawn;
      const others = used ? "none" : await othersAt(one, ctx);
      return [
        ...drawn,
        ...(others === "none" && (reach.has(ORG) || list.length > 1) ? [ORG] : []),
        ...(others === "public" ? [] : [GUESTS]),
      ];
    }),
  );
  const all = (each[0] ?? []).filter((key) =>
    each.every((keys) => keys.includes(key)) && (theirs?.get(key)?.can.has("read") ?? !theirs)
  );
  // What all spaces see but these, or one of these, isn't what everyone here sees: nor, in
  // someone else's Personal space, what any is left out of, as theirs may be.
  const hidden = on(
    "in",
    list.includes(ORG) || isPersonal(at) ? { $ne: OUT } : { $nin: list.map(without) },
  );
  const here = every([...each.map((keys) => on("in", { $in: keys })), hidden]);
  // What names a space they all draw on is theirs, whatever else it's left out of.
  const drawn = all.filter((key) => key !== ORG && key !== GUESTS && !list.includes(key));
  const seen = drawn.length ? { $or: [here, on("in", { $in: drawn })] } : here;
  const there = theirs ? every([seen, among(where(theirs, verb), theirs)]) : seen;
  if (verb === "write") {
    // It works on what names where it is. What all spaces see shows to more: its person says yes
    // first (`approved`), as they do of anything it would show further.
    const mine = places.filter((key) => key !== ORG && key !== GUESTS);
    const open = at === ORG || at === GUESTS || approvedToAll(actor);
    if (list.length === 1) {
      const may = [...mine, ...(open && reach.get(at)?.can.has("write") ? [ORG, GUESTS] : [])];
      const named = among(may, reach);
      const all = at === ORG || at === GUESTS;
      return { places: may, listed: all ? every([named, on("in", { $ne: OUT })]) : named };
    }
    const may = reach.get(at)?.can.has("write") ? [at] : [];
    return {
      places: may,
      listed: may.length ? there : on("in", NOTHING),
    };
  }
  return {
    // What's part of what several see says so; in one space, only where its work reaches it (not
    // from a contact's chat).
    places: [...new Set([...all, ...own, ...(list.length > 1 ? [at] : [])])],
    listed: own.length ? { $or: [there, on("in", { $in: own })] } : there,
  };
}

/** Whether its person said yes to what it does showing to all spaces, or to guests too. */
const approvedToAll = (actor: Actor) =>
  Array.isArray(actor.approved) &&
  [ORG, GUESTS].some((all) => (actor.approved as string[]).includes(all));

/**
 * Whose list an actor may make, take away or change: one naming only spaces where they may, and
 * what all spaces see, only who runs the org (true: anything). Work where several spaces see it:
 * as the person it's for may in each of them. An agent never manages.
 */
export async function whole(
  actor: Actor,
  reach: Reach,
  verb: Verb,
  ctx: ReadContext,
  /** The field that says whose it is: its list, or those on it that don't only watch (`own`). */
  field = "in",
): Promise<Filter | true> {
  if (!narrows(actor)) {
    if (reach.get(ORG)?.can.has("manage")) return true;
  } else if (verb === "manage" && actor.kind === "agent") return on(field, NOTHING);
  const own = (key: string) => key !== ORG && key !== GUESTS;
  const may = where(reach, verb).filter(own);
  const at = narrows(actor) ? whereOf(actor) : undefined;
  if (at !== undefined) {
    const theirs = await reachBehind(actor, ctx);
    const list = await listOf(at, ctx);
    const named = list.filter((one) => own(one) && !one.startsWith(OUT));
    if (list.length > 1 && named.every((one) => theirs.get(one)?.can.has(verb))) {
      may.push(...named);
    }
    const all = list.includes(ORG) || approvedToAll(actor);
    if (all && theirs.get(ORG)?.can.has("manage")) may.push(ORG, GUESTS);
  }
  return on(field, { $in: may, $not: { $elemMatch: { $nin: may } } });
}

/**
 * The places of things several spaces see (a channel's messages say the channel), of those
 * `named`, or else all, that `sees` answers for; asked for its `parts`, what they may still say.
 */
async function severalOf(
  of: string,
  named: string[] | undefined,
  sees: Filter | true,
  ctx: ReadContext,
  parts = false,
): Promise<string[]> {
  type Thing = { _id: string; in: string[] };
  const things = ctx.db.collection<Thing>(of);
  if (!named) {
    // Few, in the whole org, and the same for whoever asks: read once, then told apart here.
    const found = await things.find({ "in.1": { $exists: true } }, { projection: { in: 1 } });
    return found.filter((doc) => sees === true || matches(doc, sees))
      .map((doc) => placeOf(of, doc)).filter((place) => place !== GUESTS);
  }
  const found = await things.find({ _id: { $in: named } }, { projection: { in: 1 } });
  const places = new Set<string>();
  for (const doc of found) {
    const place = placeOf(of, doc);
    const thing = thingAt(place, ctx);
    if (!thing) {
      // One space sees it, or all: what's part of it says so, and what it hasn't come to yet,
      // while who sees it changes, still says the thing itself.
      if (parts && (sees === true || matches(doc, sees))) places.add(placeKey(of, doc._id));
      continue;
    }
    // A thread of a channel several spaces see: the channel says.
    const says = thing.id === doc._id ? doc : await things.findOne({ _id: thing.id });
    if (says && (sees === true || matches(says, sees))) places.add(place);
  }
  return [...places];
}

/** The documents of `on` reached on their own with `verb`: each id, and the space it lives in. */
const held = (reach: Reach, verb: Verb, on: string): [string, string][] =>
  [...reach].flatMap(([key, r]) =>
    r.on === on && r.home && r.can.has(verb)
      ? [[key.slice(on.length + 1), r.home] as [string, string]]
      : []
  );

/** The ids a filter's condition names by equality (a string, `$eq`, `$in` of strings); else none. */
const idsIn = (condition: unknown): string[] | undefined => {
  if (typeof condition === "string") return [condition];
  if (!condition || typeof condition !== "object") return undefined;
  const { $eq, $in, ...rest } = condition as { $eq?: unknown; $in?: unknown };
  if (Object.keys(rest).length) return undefined;
  if (typeof $eq === "string" && $in === undefined) return [$eq];
  if (Array.isArray($in) && $eq === undefined && $in.every((id) => typeof id === "string")) {
    return $in as string[];
  }
  return undefined;
};

/** The most ids a contact's own read names (each its own: a chat, a document). */
export const NAMED = 32;

/** Refuses a contact's own read that doesn't name what of its own it reads. */
const unnamed = (collection: string, what: string) =>
  failure("forbidden", `A contact reads "${collection}" naming what of its own it reads: ${what}`, {
    public: true,
  });

export const rules: Guard = async (
  actor,
  operation,
  ctx,
) => {
  const { collection, access, write: kind, filter, direct } = operation;
  const shared = (ctx.resources.shared ?? {}) as Shared;
  const own = ["space", "member", "request", "invitation", "org"];
  if (!Object.hasOwn(shared, collection) && !own.includes(collection)) return undefined;
  if (direct && access === "write" && own.includes(collection)) {
    throw failure(
      "forbidden",
      "Spaces, the org, members, invitations and requests change through their Actions.",
      { public: true },
    );
  }
  if (direct && kind === "insert" && actor.kind === "contact") {
    throw failure("forbidden", `A contact adds to "${collection}" only through Actions.`, {
      public: true,
    });
  }
  // A contact's own read from its browser names what of its own it reads (anything wider would
  // run again on every change to the collection): of these, only its memberships, by its key.
  const mineOnly = direct && actor.kind === "contact";
  if (mineOnly && own.includes(collection)) {
    if (collection !== "member" || filter?.member !== memberKey(actor)) {
      throw unnamed(collection, "its memberships, by its own key (member)");
    }
  }
  const reach = await reachOf(actor, ctx);
  if (collection === "invitation") {
    const managed = { space: { $in: where(reach, "manage") } };
    // A key isn't who an invitation to its person's email is for.
    if (access === "write" || actor.kind !== "person" || keyOf(actor)) return managed;
    const { email } = await ctx.call<{ email: string | null }>("person.email", {
      person: actor.id,
    });
    return email ? { $or: [managed, { email }] } : managed;
  }
  // What the org says of itself: its people's to read (who answers for it isn't content).
  if (collection === "org") {
    return reach.get(ORG)?.can.has(access === "read" ? "read" : "manage")
      ? true
      : on("_id", NOTHING);
  }
  // Requests: seen by the managers of their space, and by whom they're for.
  if (collection === "request") {
    return { $or: [{ space: { $in: where(reach, "manage") } }, { member: memberKey(actor) }] };
  }
  if (collection === "space" || collection === "member") {
    // Who's where isn't content: an agent reads it as far as the person it works for reaches, and
    // anyone reads it wherever their work is (`in` narrows what's in spaces, not who's in them);
    // work an agent from outside is behind, only where it works.
    const by = access !== "read" || outsideOf(actor)
      ? reach
      : await reachOf(actor.for ? actor.for as Actor : { ...actor, in: undefined }, ctx);
    // What all spaces see says nothing of who's in the org: that's for those who have a role there.
    const org = by.get(ORG)?.things;
    const spaces = where(by, access === "read" ? "read" : "manage")
      .filter((key) => key !== ORG || !org);
    if (collection === "space") return { _id: { $in: spaces } };
    // Where someone is a member, asked by their own key, or their role in the org: a contact finds
    // its chats so, and a page what a guest may do. (Anyone else reads memberships as far as they
    // reach, as below: a developer key, its space's.)
    const self = actor.kind === "contact" || (actor.kind === "person" && !narrows(actor));
    const own = memberKey(actor);
    if (
      access === "read" && self &&
      (filter?.member === own || filter?._id === `${ORG}|${own}`)
    ) return { member: own };
    // Who a document of a space is shared with on its own (a contact, in a chat), asked by its key.
    const named = filter?.space;
    if (access === "read" && typeof named === "string" && !spaces.includes(named)) {
      const home = await homeOf(named, ctx);
      if ((by.has(named) && named !== ORG) || (home && spaces.includes(home))) {
        return { space: named };
      }
    }
    return { space: { $in: spaces } };
  }
  const { field = "in", write = "write", part, contact, list } = shared[collection];
  const wholeOf = list ? collection : part && shared[part]?.list ? part : undefined;
  if (wholeOf) {
    return await listed(actor, operation, {
      shared: shared[collection],
      of: wholeOf,
      used: shared[wholeOf].write === "manage",
      reach,
    }, ctx);
  }
  const verb = access === "read" ? "read" : write;
  const spaces = where(reach, verb);
  // A contact acting itself reaches what its collection lets a contact reach of it (not an
  // agent's private steps). Until chat.unmark has run (it goes with it), what still carries the
  // old marks (`sources`) stays from a contact, and from an agent working for one.
  const outsider = actor.kind === "contact" ||
    (actor.for as Actor | undefined)?.kind === "contact";
  const also: Filter[] = [
    ...(contact && actor.kind === "contact" ? [contact] : []),
    ...(outsider ? [{ sources: { $exists: false } }] : []),
  ];
  const sourced: Filter | undefined = also.length > 1 ? { $and: also } : also[0];
  // A query naming a space it reaches goes to the store as it is.
  const named = filter?.[field];
  const there = typeof named === "string" ? reach.get(named) : undefined;
  if (there && !there.on && there.can.has(verb)) return sourced ?? true;
  const and = (f: Filter) => sourced ? { $and: [f, sourced] } : f;
  // Documents shared on their own, and their parts (a chat shared with a contact, its messages):
  // each only where it lives, so nothing written as one of them lands in another space.
  const docs = held(reach, verb, collection);
  const wholes = part ? held(reach, verb, part) : [];
  // A contact's own read from its browser names what of its own it reads: documents it holds, or
  // its chats' parts. Anything wider would run again on every change to the collection.
  if (mineOnly) {
    // So many at most (a name said again counts again): what's watched is matched against
    // every change it might see.
    const mine = (ids: string[] | undefined, of: [string, string][]) =>
      !!ids?.length && ids.length <= NAMED &&
      [...new Set(ids)].every((id) => of.some(([held]) => held === id));
    if (!mine(idsIn(filter?._id), docs) && !(part && mine(idsIn(filter?.[part]), wholes))) {
      throw unnamed(
        collection,
        `${part ? `a ${part} of its own (${part})` : "a document of its own (_id)"}, ` +
          `${NAMED} at most`,
      );
    }
  }
  const whole = part ? filter?.[part] : undefined;
  const asked = wholes.find(([id]) => id === whole);
  if (asked) return and({ [field]: asked[1] });
  // Only what's reached, so a store can use its indexes (a contact reaches no space at all).
  const anyOf: Filter[] = [
    ...(spaces.length ? [{ [field]: { $in: spaces } }] : []),
    ...docs.map(([id, home]) => ({ _id: id, [field]: home })),
    ...wholes.map(([id, home]) => ({ [part!]: id, [field]: home })),
  ];
  return and(anyOf.length > 1 ? { $or: anyOf } : anyOf[0] ?? { [field]: { $in: [] } });
};

/**
 * The rule of what keeps a list of who sees it (`in`, seen.ts), and of what's part of it, which
 * says its place. Read where a space of theirs sees it, and worked on where they may write; made,
 * taken away, and its list changed, by who may in every space on it.
 */
async function listed(
  actor: Actor,
  { collection, access, write: kind, filter, direct, changed, docs }: Parameters<Guard>[1],
  { shared: { write = "write", part, contact, whole: all, own = "in" }, of, used, reach }: {
    shared: Shared[string];
    of: string;
    used: boolean;
    reach: Reach;
  },
  ctx: ReadContext,
): Promise<Filter | true> {
  const verb = access === "read" ? "read" : write;
  const isPart = of !== collection;
  // What an update leaves, asked with no filter: who sees it is as it was, unless it says it.
  const moves = changed?.some((field) => field === "in" || field === own || field === part);
  if ((kind === "update" || kind === "replace") && !filter && !moves) return true;
  // A contact's own read from its browser names what of its own it reads: anything wider would
  // run again on every change to the collection.
  const held_ = held(reach, verb, of);
  const key = isPart ? part! : "_id";
  const ids = idsIn(filter?.[key]) ??
    (docs ? [...new Set(docs.flatMap((doc) => doc[key] ? [String(doc[key])] : []))] : undefined);
  if (direct && actor.kind === "contact") {
    const mine = !!ids?.length && !docs && ids.length <= NAMED &&
      [...new Set(ids)].every((id) => held_.some(([one]) => one === id));
    if (!mine) {
      throw unnamed(
        collection,
        `${isPart ? `a ${part} of its own (${part})` : "a document of its own (_id)"}, ` +
          `${NAMED} at most`,
      );
    }
  }
  // Until chat.unmark has run (it goes with it), what still carries the old marks (`sources`)
  // stays from a contact, and from an agent working for one.
  const outsider = actor.kind === "contact" ||
    (actor.for as Actor | undefined)?.kind === "contact";
  const limits: Filter[] = [
    ...(contact && actor.kind === "contact" ? [contact] : []),
    ...(outsider ? [{ sources: { $exists: false } }] : []),
  ];
  const limited = (rule: Filter | true): Filter | true =>
    rule === true ? (limits.length ? every(limits) : true) : every([rule, ...limits]);
  // Who runs the org reaches all of it; what's only in spaces put away, they read and manage.
  if (reach.get(ORG)?.can.has("manage") && !narrows(actor)) {
    const away = verb === "write"
      ? [...reach.keys()].filter((key) => inASpace(key, reach) && !reach.get(key)!.can.has(verb))
      : [];
    if (!away.length) return limited(true);
    return limited(on("in", isPart ? { $nin: away } : { $elemMatch: { $nin: away } }));
  }
  // A query naming a space it reaches goes to the store as it is.
  const named = filter?.in;
  const there = typeof named === "string" ? reach.get(named) : undefined;
  if (access === "read" && there?.can.has("read") && inASpace(named as string, reach)) {
    return limited(true);
  }
  // Made, taken away, moved, or only for its managers (or all who see it) to change: the whole
  // list counts.
  const strict = access === "write" &&
    (kind === "insert" || kind === "delete" || write === "manage" || !!all || !!moves);
  const seen = verb === "manage"
    ? { places: where(reach, "manage"), listed: on("in", NOTHING) }
    : await sight(actor, reach, verb === "read" ? "read" : "write", used, ctx);
  const may = strict ? await whole(actor, reach, verb, ctx, own) : true;
  // Taken away or shown to others: what it works on, where it is.
  const rule = isPart || may === true && strict
    ? may
    : !strict
    ? seen.listed
    : kind === "insert" || verb === "manage"
    ? may
    : every([may as Filter, seen.listed]);
  if (rule === true && !isPart) return limited(true);
  const mine: Filter[] = [];
  if (isPart) {
    const wholes = verb === "manage" ? may : seen.listed;
    const places = [...seen.places, ...await severalOf(of, ids, wholes, ctx, true)];
    if (places.length) mine.push(on("in", { $in: [...new Set(places)] }));
  } else {
    mine.push(rule as Filter);
    // A thread of a channel several spaces see says the channel.
    const keys = of === CHAT ? await severalOf(of, ids, seen.listed, ctx) : [];
    if (keys.length) mine.push(on("in", { $in: keys }));
  }
  // What's shared with them on its own (a chat with a contact), and what's part of it: only where
  // it lives, so nothing written as one of them lands elsewhere.
  for (const [id, home] of held_) {
    if (home === `${of}:${id}`) {
      if (!isPart && !strict) mine.push({ _id: id });
      continue;
    }
    mine.push({ [key]: id, in: home });
  }
  return limited(mine.length > 1 ? { $or: mine } : mine[0] ?? on("in", NOTHING));
}
