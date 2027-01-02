/**
 * The rules, as filters (the runtime's `guard`): what an actor reads, and what each of its writes
 * may touch and leave behind, asked at every operation of what it reaches (reach.ts).
 *
 * **What the org has** says who sees it: one space (`in`, a string), or a list of them (`in`,
 * seen.ts). What's part of it (a chat's messages) says where it is, and goes with it.
 * - It's **read** where a space of theirs sees it, and **worked on** where they may write in one
 *   (standing.ts, `somewhere`).
 * - It's **made**, **taken away** and **shown to others** by who may in every space that sees it,
 *   and so is changed what only managers change (`everywhere`).
 * - An **agent at work** reads what everyone where it works sees, and its person's own Personal
 *   space; it works on what names that place (`sight`).
 * - **Shared on its own** with someone (a chat with a contact), it's theirs too, and its parts.
 *
 * **Who's where** (spaces, members, invitations, requests, the org) is read where reached, and
 * changed only by who manages it, through Actions: never written directly from outside.
 *
 * **A contact** acting itself reads only what its collection lets one (not its agents' private
 * steps), and its browser names what of its own it reads, 32 ids at most: its chats or documents,
 * or its memberships by its key. It adds through Actions, where the app says what a stranger may do.
 *
 * A query that names a space it reaches, or a document, goes to the store as it is.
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
  approved,
  CHAT,
  homeOf,
  keyOf,
  memberKey,
  narrows,
  ORG,
  type Reach,
  reachOf,
  type Verb,
} from "./reach.ts";
import {
  GUESTS,
  isAll,
  isPersonal,
  listOf,
  OUT,
  placeKey,
  placeOf,
  type Seen,
  spaceAt,
  spacesOn,
  thingAt,
  without,
} from "./seen.ts";
import { everywhere, naming, runs, somewhere, spacesWhere, theirs, where } from "./standing.ts";

/** The `shared` resource: what lives in spaces, by collection, and what its rules go by. */
export type Shared = Record<
  string,
  {
    /** It keeps a list of who sees it, in `in` (seen.ts), rather than the one space it's in. */
    list?: boolean;
    /** The field that says its one space: `in`, unless said. */
    field?: string;
    /**
     * It's part of a document of this collection, which its field of that name names (a
     * message's `thread`): reached with it, and, where that keeps a list, `in` says its place.
     */
    part?: string;
    /** What changing one takes where it is: `write`, unless only its managers do (`manage`). */
    write?: Verb;
    /** Changing one in any way takes who may in every space on its list: a workflow's setup. */
    whole?: boolean;
    /**
     * The field with those of the spaces on its list whose it is, when others only watch (a card,
     * whose workflow says who sees every one): those it takes to make, take away or show it.
     */
    own?: string;
    /**
     * The Action that changes who sees it, when more than its list does (a chat's messages say
     * where it is; a name is used once in a space). `seen.set` alone calls it, as its caller, with
     * `{ id, in }`, once it's sure of who may, that it's a list, and that an agent's person said
     * yes. So it has no `allow`; it writes the list itself, with what goes with it, on its own
     * authority (`as`, or `ctx.as()`: whoever takes their own space off may change nothing else);
     * and throws, in words for whoever asked, what doesn't suit. It's `atomic`, so a list changes
     * in another's transaction, unless it goes on past its commit (a long chat's messages).
     */
    seen?: string;
    /** It works in the spaces on its list: agents, those the app declares in code too. */
    works?: boolean;
    /** It keeps what its writer's work drew on (labels.ts). */
    drew?: boolean;
    /** What of it a contact reads, acting itself: a chat's messages without its private steps. */
    contact?: Filter;
  }
>;

const NOTHING = naming([]);

/** Every one of these rules, or any of these filters, as one. */
function every(rules: (Filter | true)[]): Filter | true {
  const filters = rules.filter((rule) => rule !== true);
  return filters.length > 1 ? { $and: filters } : filters[0] ?? true;
}
const any = (filters: Filter[]): Filter =>
  filters.length > 1 ? { $or: filters } : filters[0] ?? NOTHING;

/**
 * What everyone at `one`, an entry of the list `of` where work is, reads: a space's own, what it
 * draws on, and what all spaces see, unless someone there doesn't.
 */
async function readAt(one: string, of: Seen, used: boolean, ctx: ReadContext): Promise<string[]> {
  if (one === GUESTS) return [GUESTS];
  if (one === ORG) return of.includes(GUESTS) ? [GUESTS] : [ORG, GUESTS];
  const drawn = (await reachOf({ kind: "space", id: one }, ctx)).keys();
  const others = used ? "none" : await othersAt(one, ctx);
  return [
    one,
    ...drawn,
    ...(others === "none" ? [ORG] : []),
    ...(others === "public" ? [] : [GUESTS]),
  ];
}

/** What whoever `actor` works for reaches themselves, wherever the work is. */
const reachBehind = (actor: Actor, ctx: ReadContext): Promise<Reach> =>
  reachOf(
    { ...(principalOf(actor) ?? actor), in: undefined, outside: outsideOf(actor) } as Actor,
    ctx,
  );

/** What an actor reads, or works on: things, by their list, and the places of what's part of them. */
type Sight = { things: Filter; places: string[] };

/**
 * What `actor` sees of what keeps a list, and works on. Themselves, or at work in their person's own
 * Personal space: all that's theirs. At work elsewhere: what everyone there sees, so what it says
 * there is never news to them, as far as its person does too, and what's their person's own.
 */
async function sight(
  actor: Actor,
  reach: Reach,
  verb: "read" | "write",
  /** What agents work with (skills, apps), not what's said or written: guests aren't told it. */
  used: boolean,
  ctx: ReadContext,
): Promise<Sight> {
  const at = narrows(actor) ? whereOf(actor) : undefined;
  const here = at === undefined ? undefined : reach.get(at);
  if (at === undefined || (here?.own && here.can.has("write"))) {
    const mine = { things: theirs(reach, verb), places: where(reach, verb) };
    if (actor.kind !== "agent" || !narrows(actor)) return mine;
    // It may not work in all its person's spaces: what those are left out of, it doesn't see either.
    const person = theirs(await reachBehind(actor, ctx), verb);
    return { ...mine, things: every([mine.things, person]) as Filter };
  }
  if (verb === "write" && spaceAt(at)) {
    // What names where it is. What all spaces see shows to more, so its person says yes first.
    const places = spacesWhere(reach, "write");
    if (here?.can.has("write") && approved(actor, ORG, GUESTS)) places.push(ORG, GUESTS);
    return { things: somewhere(places, places.filter((key) => !isAll(key))), places };
  }
  const list = await listOf(at, ctx);
  // Where several spaces see it, or anyone at all, its reach says only that: its person's says too.
  const person = list.length > 1 || !spaceAt(at) || here?.open
    ? await reachBehind(actor, ctx)
    : undefined;
  const each = await Promise.all(
    list.filter((one) => !one.startsWith(OUT)).map(async (one) =>
      (await readAt(one, list, used, ctx)).filter((key) =>
        // In one space, no more than its person and it both reach there.
        list.length > 1 || isAll(one) || reach.has(key)
      )
    ),
  );
  const all = (each[0] ?? []).filter((key) =>
    each.every((keys) => keys.includes(key)) && (!person || person.get(key)?.can.has("read"))
  );
  // What all spaces see but these, or one of these, isn't what everyone here sees; nor, in someone
  // else's Personal space, what any is left out of, as theirs may be.
  const hidden = {
    in: list.includes(ORG) || isPersonal(at) ? { $ne: OUT } : { $nin: list.map(without) },
  };
  // What names a space they all draw on is theirs, whatever else it's left out of.
  const drawn = all.filter((key) => !isAll(key) && !list.includes(key));
  const seen = any([
    { $and: [...each.map(naming), hidden] },
    ...(drawn.length ? [naming(drawn)] : []),
  ]);
  const there = person ? { $and: [seen, theirs(person, verb)] } : seen;
  if (verb === "write") {
    return here?.can.has("write")
      ? { things: there, places: at === ORG ? [ORG, GUESTS] : [at] }
      : { things: NOTHING, places: [] };
  }
  const own = [...reach.keys()].filter((key) => reach.get(key)!.own);
  return {
    things: own.length ? any([there, naming(own)]) : there,
    places: [...new Set([...all, ...own, ...(list.length > 1 ? [at] : [])])],
  };
}

/**
 * What an actor may make, take away, or say who sees: what's seen only in spaces where they may
 * (true: anything; who runs the org). Work where several spaces see it: as the person it's for
 * may in each of them. An agent never manages.
 */
export async function whole(
  actor: Actor,
  reach: Reach,
  verb: Verb,
  ctx: ReadContext,
  /** The field that says whose it is: its list, or those on it that don't only watch (`own`). */
  field = "in",
): Promise<Filter | true> {
  if (!narrows(actor) && runs(reach)) return inUse(reach, verb);
  if (verb === "manage" && actor.kind === "agent" && narrows(actor)) return NOTHING;
  const may = spacesWhere(reach, verb);
  const at = narrows(actor) ? whereOf(actor) : undefined;
  if (at !== undefined) {
    const person = await reachBehind(actor, ctx);
    const list = await listOf(at, ctx);
    const named = spacesOn(list);
    if (list.length > 1 && named.every((one) => person.get(one)?.can.has(verb))) may.push(...named);
    if ((list.includes(ORG) || approved(actor, ORG, GUESTS)) && runs(person)) may.push(ORG, GUESTS);
  }
  return everywhere(may, field);
}

/** All there is (true), for who runs the org; but to write, not what's only in spaces put away. */
function inUse(reach: Reach, verb: Verb, part = false): Filter | true {
  const away = verb === "write"
    ? where(reach, "read").filter((key) => !reach.get(key)!.can.has("write"))
    : [];
  return !away.length || { in: part ? { $nin: away } : { $elemMatch: { $nin: away } } };
}

/**
 * The places that are things several spaces see (a channel: `thread:t1`), of those an actor `sees`:
 * where its `parts` are, or a thread in it says it is. Of the things `ids` name, or all there are.
 */
async function severalOf(
  of: string,
  ids: string[] | undefined,
  sees: Filter,
  parts: boolean,
  ctx: ReadContext,
): Promise<string[]> {
  type Thing = { _id: string; in: string[] };
  const things = ctx.db.collection<Thing>(of);
  // All: few, in the whole org, and the same for whoever asks, so read once, then told apart here.
  const found = await things.find(
    ids ? { _id: { $in: ids } } : { "in.1": { $exists: true } },
    { projection: { in: 1 } },
  );
  const places = new Set<string>();
  for (const doc of found) {
    const channel = thingAt(placeOf(of, doc));
    const itself = channel?.id === doc._id;
    // What one space sees has parts that say the thing itself only while who sees it changes.
    if (!channel && !(ids && parts)) continue;
    // A channel's own list says enough of it: it's a thread in it that says it.
    if (itself && ids && !parts) continue;
    const says = !channel || itself ? doc : await things.findOne({ _id: channel.id });
    if (says && matches(says, sees)) places.add(placeKey(of, says._id));
  }
  return [...places];
}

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

/** What says who's where, rather than what the org has. */
const WHO = ["space", "member", "request", "invitation", "org"];

export const rules: Guard = async (actor, operation, ctx) => {
  const { collection, access, write: kind, filter, direct } = operation;
  const shared = (ctx.resources.shared ?? {}) as Shared;
  const who = WHO.includes(collection);
  if (!who && !Object.hasOwn(shared, collection)) return undefined;
  if (direct && access === "write" && who) {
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
  // Of these, a contact's browser names its memberships, by its key.
  if (
    direct && who && actor.kind === "contact" &&
    (collection !== "member" || filter?.member !== memberKey(actor))
  ) {
    throw unnamed(collection, "its memberships, by its own key (member)");
  }
  const reach = await reachOf(actor, ctx);
  return who
    ? await whosWhere(actor, operation, reach, ctx)
    : await content(actor, operation, shared, reach, ctx);
};

/** The rule of who's where: read where they reach, and changed by who manages it. */
async function whosWhere(
  actor: Actor,
  { collection, access, filter }: Parameters<Guard>[1],
  reach: Reach,
  ctx: ReadContext,
): Promise<Filter | true> {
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
      : { _id: { $in: [] } };
  }
  // Requests: seen by the managers of their space, and by whom they're for.
  if (collection === "request") {
    return { $or: [{ space: { $in: where(reach, "manage") } }, { member: memberKey(actor) }] };
  }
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

/** The rule of what the org has: what's in spaces, and what's part of it. */
async function content(
  actor: Actor,
  { collection, access, write: kind, filter, direct, changed, docs }: Parameters<Guard>[1],
  shared: Shared,
  reach: Reach,
  ctx: ReadContext,
): Promise<Filter | true> {
  const { field = "in", write = "write", part, contact, own = "in", ...entry } = shared[collection];
  const verb = access === "read" ? "read" : write;
  // What an update leaves, asked with no filter: who sees it is as it was, unless it says it.
  const moves = changed?.some((one) => [field, own, part].includes(one));
  if ((kind === "update" || kind === "replace") && !filter && !moves) return true;

  // What's shared with them on its own (a contact's chat), by its id, or the whole it's part of.
  const alone = [collection, ...(part ? [part] : [])].flatMap((of) =>
    [...reach].filter(([, r]) => r.on === of && r.home && r.can.has(verb)).map(([key, r]) => ({
      key: of === collection ? "_id" : of,
      id: key.slice(of.length + 1),
      home: r.home!,
      itself: r.home === key,
    }))
  );
  if (direct && actor.kind === "contact") {
    // Wider, it would run again on every change to the collection.
    const names = ["_id", ...(part ? [part] : [])].some((key) => {
      const ids = idsIn(filter?.[key]);
      return !!ids?.length && ids.length <= NAMED &&
        ids.every((id) => alone.some((one) => one.key === key && one.id === id));
    });
    if (!names) {
      throw unnamed(
        collection,
        `${part ? `a ${part} of its own (${part})` : "a document of its own (_id)"}, ` +
          `${NAMED} at most`,
      );
    }
  }
  const limits: Filter[] = [
    ...(contact && actor.kind === "contact" ? [contact] : []),
    // Until chat.unmark has run (it goes with it), what still carries the old marks (`sources`)
    // stays from a contact, and from an agent working for one.
    ...([actor, actor.for as Actor | undefined].some((one) => one?.kind === "contact")
      ? [{ sources: { $exists: false } }]
      : []),
  ];

  // Made, taken away, shown to others, or its managers' alone to change: every space counts.
  const strict = access === "write" && !!entry.list &&
    (kind === "insert" || kind === "delete" || write === "manage" || entry.whole || moves);
  const named = filter?.[field];
  const there = typeof named === "string" && !isAll(named) ? reach.get(named) : undefined;
  if (!strict && there?.can.has(verb) && !there.on && !there.open) return every(limits);

  const rest = alone.flatMap(({ key, id, home, itself }): Filter[] =>
    // Only where it lives, so nothing written as one of them lands in another space.
    !itself ? [{ [key]: id, [field]: home }] : entry.list && !strict ? [{ _id: id }] : []
  );
  const of = entry.list ? collection : part && shared[part]?.list ? part : undefined;
  if (!of) {
    const spaces = where(reach, verb);
    const here = spaces.length ? [{ [field]: { $in: spaces } }] : [];
    return every([any([...here, ...rest]), ...limits]);
  }
  if (runs(reach) && !narrows(actor)) return inUse(reach, verb, !entry.list);
  const seen = verb === "manage"
    ? { things: await whole(actor, reach, verb, ctx) as Filter, places: where(reach, verb) }
    : await sight(actor, reach, verb, shared[of].write === "manage", ctx);
  const key = entry.list ? "_id" : of;
  const ids = idsIn(filter?.[key]) ?? docs?.map((doc) => String(doc[key]));
  if (!entry.list) {
    const places = new Set([...seen.places, ...await severalOf(of, ids, seen.things, true, ctx)]);
    return every([any([...(places.size ? [naming([...places])] : []), ...rest]), ...limits]);
  }
  // A thread of a channel several spaces see says the channel.
  const channels = of === CHAT ? await severalOf(of, ids, seen.things, false, ctx) : [];
  const mine = strict && verb !== "manage"
    ? every([
      await whole(actor, reach, verb, ctx, own),
      // Taken away, or shown to others: of what it works on.
      ...(kind === "insert" ? [] : [seen.things]),
    ]) as Filter
    : seen.things;
  return every([
    any([mine, ...(channels.length ? [naming(channels)] : []), ...rest]),
    ...limits,
  ]);
}
