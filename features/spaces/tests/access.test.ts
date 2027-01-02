/**
 * Who reads, changes, makes and takes away what, over lists, people and agents made at random: what
 * the runtime answers against `may…` below, written from what the rules are meant to say, and not
 * from how they're written. Each world is one runtime, asked as each of its people and agents.
 */
import { assertEquals } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Doc,
  type Filter,
  matches,
  type Runtime,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresPool, postgresStore } from "../../../stores/sql/postgres/mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";
import { identity } from "../../identity/mod.ts";
import { within } from "../lib/audience.ts";
import { spaces } from "../mod.ts";
import { placed } from "./placed.ts";

// ---- Chance, the same each time ----

function chance(seed: number) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n: number) => Math.floor(next() * n);
  const one = <T>(list: readonly T[]): T => list[upTo(list.length)];
  const some = <T>(list: readonly T[], p = 0.5): T[] => list.filter(() => next() < p);
  return { upTo, one, some, is: (p: number) => next() < p };
}
type Chance = ReturnType<typeof chance>;

// ---- What's there ----

type Role = "viewer" | "editor" | "manager";
type Who = {
  id: string;
  /** Their role in the org. None: they're in a space, and nothing in the org. */
  org?: "owner" | "admin" | "finance" | "member" | "guest";
  in: Record<string, Role>;
};
type World = {
  people: Who[];
  /** A space that draws on another, as what: who's in the first is, there, at most that. */
  draws: [string, string, Role][];
  /** Each thing's list. */
  things: Record<string, string[]>;
  /** Where the agent works. */
  north: string[];
  /** A space the public reads, and one that's put away: read and managed, not written in. */
  open?: string;
  away?: string;
};
const SHARED = ["alpha", "beta", "hr"];
/** How many things there are in a world. */
const THINGS = 14;
const personal = (who: Who) => `personal:${who.id}`;

/** A list as people may give it, kept as the app keeps it. */
function listFrom(c: Chance, people: Who[]): string[] {
  if (c.is(0.08)) return [personal(c.one(people))];
  const named = c.some(SHARED, 0.4);
  if (c.is(0.5)) return named.length ? named : [c.one(SHARED)];
  const out = c.some(SHARED.filter((s) => !named.includes(s)), 0.4);
  return [
    "*",
    ...(c.is(0.3) ? ["*guests"] : []),
    ...(out.length ? ["-", ...out.map((s) => `-${s}`)] : []),
    ...named,
  ];
}

function worldFrom(c: Chance): World {
  const roles: Role[] = ["viewer", "editor", "manager"];
  const people = Array.from({ length: 6 }, (_, i): Who => ({
    id: `p${i}`,
    org: i === 0
      ? c.one(["owner", "admin"] as const)
      : c.one(["member", "member", "guest", "finance", undefined] as const),
    in: Object.fromEntries(c.some(SHARED, 0.45).map((s) => [s, c.one(roles)])),
  }));
  // (Never both: an agent in a space the public reads says what that space draws on.)
  const open = c.is(0.2);
  return {
    people,
    draws: !open && c.is(0.5) ? [["alpha", "beta", c.one(roles)]] : [],
    things: Object.fromEntries(
      Array.from({ length: THINGS }, (_, i) => [`t${i}`, listFrom(c, people)]),
    ),
    north: c.is(0.5)
      ? ["*", "*guests"]
      : ["alpha", ...c.some(["beta", "hr"], 0.6), personal(people[1])],
    ...(open ? { open: c.one(SHARED) } : {}),
    ...(c.is(0.2) ? { away: c.one(SHARED) } : {}),
  };
}

// ---- What the rules are meant to say ----

const CAN: Record<Role, number> = { viewer: 1, editor: 2, manager: 3 };
const NEEDS = { read: 1, write: 2, manage: 3 };
type Verb = keyof typeof NEEDS;
const names = (list: string[]) => list.filter((s) => s !== "*" && s !== "*guests" && s[0] !== "-");

/** What someone may do in a space, as one in it, or in one that draws on it. 0: nothing. */
function roleIn({ draws }: World, who: Who, space: string): number {
  const own = space === personal(who) ? 3 : who.in[space] ? CAN[who.in[space]] : 0;
  return Math.max(
    own,
    ...draws.filter(([, on]) => on === space)
      .map(([from, , role]) => Math.min(who.in[from] ? CAN[who.in[from]] : 0, CAN[role])),
  );
}
const runs = (who: Who) => who.org === "owner" || who.org === "admin";
const may = (world: World, who: Who, space: string, verb: Verb) =>
  (roleIn(world, who, space) >= NEEDS[verb] && !(verb === "write" && space === world.away)) ||
  (verb === "read" && space === world.open);

/** Whether they're in the org: in it as something, or in a space of it. */
const inOrg = (world: World, who: Who) =>
  !!who.org || SHARED.some((s) => roleIn(world, who, s) > 0);

/** Someone reads what names a space of theirs; and what all spaces see, unless all theirs are left out. */
function mayRead(world: World, who: Who, list: string[]): boolean {
  if (runs(who)) return true;
  if (names(list).some((s) => may(world, who, s, "read"))) return true;
  if (!list.includes("*") || (who.org === "guest" && !list.includes("*guests"))) return false;
  if (!inOrg(world, who)) return false;
  const theirs = SHARED.filter((s) => roleIn(world, who, s) > 0);
  return !theirs.length || theirs.some((s) => !list.includes(`-${s}`));
}

/** They work on what names a space they may write in; and on what all spaces see, as one of the org's. */
function mayWork(world: World, who: Who, list: string[]): boolean {
  if (runs(who)) return list.some((s) => s !== world.away);
  if (names(list).some((s) => may(world, who, s, "write"))) return true;
  return list.includes("*") && who.org !== "guest" &&
    mayRead({ ...world, open: undefined }, who, list);
}

/** They make it, take it away, and say who sees it, where they may in every space on it. */
const mayWhole = (world: World, who: Who, list: string[], verb: Verb): boolean =>
  runs(who)
    ? verb === "manage" || list.some((s) => s !== world.away)
    : !list.includes("*") && names(list).every((s) => may(world, who, s, verb));

/** Whether whoever reads `list` reads `other` too; of `members`, not guests nor the public. */
const alsoRead = (world: World, list: string[], other: string[], members = false) =>
  world.people.every((one) =>
    (members && one.org === "guest") ||
    !mayRead(members ? { ...world, open: undefined } : world, one, list) ||
    mayRead(world, one, other)
  );

/**
 * What an agent, at work for someone where `at` is seen, reads at most: what they do, that
 * everyone who's there sees as well, and what's in their own Personal space. What it works with
 * (`used`) isn't told, so guests there don't count.
 */
const mayReadFor = (world: World, who: Who, at: string[], list: string[], used: boolean) =>
  mayRead(world, who, list) &&
  (list[0] === personal(who) || at[0] === personal(who) || alsoRead(world, at, list, used));

/** And at least: what names each space that's there, and, with no guest there, what they all see. */
const readsFor = (world: World, who: Who, at: string[], list: string[]) =>
  mayRead(world, who, list) && !at.includes("*") && world.north.includes("*") &&
  names(at).every((s) => list.includes(s));

// ---- The runtime ----

const anyone = { input: { type: "object" as const }, allow: () => true };
const list = {
  schema: {
    type: "object" as const,
    properties: {
      in: { type: "array" as const, items: { type: "string" as const } },
      n: { type: "number" as const },
    },
  },
  indexes: [["in"]],
};
type Tried = { changed: string[]; deleted: string[]; made: string[] };
const app = defineFeature({
  name: "app",
  collections: {
    thing: list,
    gear: list,
    note: {
      schema: {
        type: "object",
        properties: { in: { type: "string" }, thing: { type: "string" }, n: { type: "number" } },
      },
    },
  },
  actions: {
    "t.put": defineAction({
      input: { type: "object" },
      run: async (ctx, { docs }: { docs: [string, Doc][] }) => {
        for (const c of new Set(docs.map(([c]) => c))) {
          await ctx.as().db.collection(c).insertMany(
            docs.filter(([d]) => d === c).map(([, d]) => d),
          );
        }
      },
    }),
    /** What's found by each filter, each way there is to look. */
    "t.find": defineAction({
      ...anyone,
      run: async (ctx, { c, filters }: { c: string; filters: Filter[] }) => {
        const all = ctx.db.collection<Doc>(c);
        return await Promise.all(filters.map(async (f) => {
          const found = (await all.find(f)).map((d) => String(d._id)).sort();
          const groups = await all.aggregate([{ $match: f }, {
            $group: { _id: "$_id", n: { $sum: 1 } },
          }]);
          return {
            found,
            grouped: groups.map((g) => String(g._id)).sort(),
            n: await all.countDocuments(f),
          };
        }));
      },
    }),
    /** What of these they may change, take away and make: tried, and left as it was. */
    "t.try": defineAction({
      ...anyone,
      run: async (ctx, { c, ids }: { c: string; ids: string[] }): Promise<Tried> => {
        const [mine, system] = [ctx.db.collection<Doc>(c), ctx.as().db.collection<Doc>(c)];
        const tried: Tried = { changed: [], deleted: [], made: [] };
        for (const _id of ids) {
          const was = (await system.findOne({ _id }))!;
          if ((await mine.updateOne({ _id }, { $set: { n: 2 } })).matchedCount) {
            tried.changed.push(_id);
          }
          if ((await mine.deleteOne({ _id })).deletedCount) {
            tried.deleted.push(_id);
            await system.insertOne(was);
          }
          try {
            await mine.insertOne({ ...was, _id: "new" });
            tried.made.push(_id);
            await system.deleteOne({ _id: "new" });
          } catch { /* Not theirs to make. */ }
        }
        return tried;
      },
    }),
  },
  resources: {
    shared: {
      thing: { list: true },
      gear: { list: true, write: "manage" },
      note: { part: "thing" },
    },
  },
});

/** Where a thing's notes say they are. */
const placeOf = (id: string, list: string[]) =>
  list.length === 1 ? list[0] : list.join() === "*,*guests" ? "*guests" : `thing:${id}`;

async function start(store: Store, world: World): Promise<Runtime> {
  const runtime = await createRuntime({ store, features: [identity, spaces, placed, app] });
  const member = (space: string, who: string, role: string): [string, Doc] => [
    "member",
    { _id: `${space}|${who}`, space, member: who, role },
  ];
  await runtime.call("t.put", {
    docs: [
      ...SHARED.map((id): [string, Doc] => [
        "space",
        { _id: id, name: id, kind: "shared", ...(id === world.away ? { archived: "2027" } : {}) },
      ]),
      ...(world.open ? [member(world.open, "public", "viewer")] : []),
      ...world.people.flatMap((p): [string, Doc][] => [
        ["space", { _id: personal(p), name: "Personal", kind: "personal", owner: p.id }],
        member(personal(p), `person:${p.id}`, "manager"),
        ...(p.org ? [member("*", `person:${p.id}`, p.org)] : []),
        ...Object.entries(p.in).map(([s, role]) => member(s, `person:${p.id}`, role)),
      ]),
      ...world.draws.map(([from, on, role]) => member(on, `space:${from}`, role)),
      ["agent", { _id: "north", name: "North", in: world.north }],
      ...Object.entries(world.things).flatMap(([id, list]): [string, Doc][] => [
        ["thing", { _id: id, in: list, n: 1 }],
        ["gear", { _id: id, in: list, n: 1 }],
        ["note", { _id: id, in: placeOf(id, list), thing: id, n: 1 }],
      ]),
    ],
  });
  return runtime;
}

/** What someone may ask for: everything, a space's, a list of theirs, a thing by its name. */
const asked = (c: Chance, part: boolean): Filter[] => {
  const space = c.one(SHARED);
  return [
    {},
    { in: space },
    { in: { $in: [space, "*"], $ne: `-${space}` } },
    { in: { $ne: "*" } },
    { [part ? "thing" : "_id"]: `t${c.upTo(THINGS)}` },
    { $or: [{ [part ? "thing" : "_id"]: { $in: ["t1", "t2", "t3"] } }, { in: space }] },
  ];
};

type Found = { found: string[]; grouped: string[]; n: number };
/** Everything wrong in one world, as people would say it; and how much was asked. */
async function wrongs(store: Store, c: Chance): Promise<{ wrong: string[]; asked: number }> {
  const world = worldFrom(c);
  const runtime = await start(store, world);
  const wrong: string[] = [];
  let count = 0;
  const ids = Object.keys(world.things);
  const check = (
    said: string,
    got: string[],
    /** At most what's let; and at least, that too, unless less is said. */
    most: (list: string[], id: string) => boolean,
    least = most,
  ) => {
    for (const id of ids) {
      count++;
      const is = got.includes(id);
      const list = world.things[id];
      if (is ? !most(list, id) : least(list, id)) {
        wrong.push(`${said} ${JSON.stringify(list)}: ${is ? "yes" : "no"}`);
      }
    }
  };
  type May = (list: string[], on: string) => boolean;
  const reads = async (said: string, actor: Actor, most: May, least = most) => {
    for (const on of ["thing", "gear", "note"]) {
      const filters = asked(c, on === "note");
      const answers = await runtime.call<Found[]>("t.find", { c: on, filters }, { actor });
      answers.forEach(({ found, grouped, n }, i) => {
        const asks = (may: May) => (list: string[], id: string) => {
          const doc = { _id: id, thing: id, in: on === "note" ? placeOf(id, list) : list };
          return may(list, on) && matches(doc, filters[i]);
        };
        check(
          `${said} reads ${on} by ${JSON.stringify(filters[i])}`,
          found,
          asks(most),
          asks(least),
        );
        if (found.join() !== grouped.join() || n !== found.length) {
          wrong.push(`${said} counts ${on} by ${JSON.stringify(filters[i])}: ${n}, ${grouped}`);
        }
      });
    }
  };
  try {
    for (const who of world.people) {
      const actor: Actor = { kind: "person", id: who.id };
      const said = JSON.stringify([who, world.draws, world.open, world.away]);
      const reading = (list: string[]) => mayRead(world, who, list);
      await reads(said, actor, reading);
      for (const on of ["thing", "gear", "note"]) {
        const tried = await runtime.call<Tried>("t.try", { c: on, ids }, { actor });
        const verb = on === "gear" ? "manage" : "write";
        const whole = (list: string[]) => mayWhole(world, who, list, verb);
        const works = (list: string[]) => mayWork(world, who, list);
        check(`${said} changes ${on}`, tried.changed, on === "gear" ? whole : works);
        // What's said in something is for who works on it to add, and take away.
        check(`${said} deletes ${on}`, tried.deleted, on === "note" ? works : whole);
        check(`${said} makes ${on}`, tried.made, on === "note" ? works : whole);
      }
    }
    // What someone's told before they show something: how many would see it, and whether more would.
    for (const list of Object.values(world.things).slice(0, 8)) {
      count++;
      const told = await runtime.call<{ people: number }>("seen.count", { in: list });
      const seen = world.people.filter((who) =>
        runs(who)
          ? list.includes("*") || names(list).some((s) => roleIn(world, who, s) > 0)
          : mayRead({ ...world, open: undefined }, who, list)
      );
      if (told.people !== seen.length) {
        wrong.push(`${list}: ${told.people} would see it, not ${seen.length}`);
      }
      // (Of the org's people: a Personal space may be someone's who isn't among them.)
      const org = {
        ...world,
        open: undefined,
        people: world.people.filter((p) => inOrg(world, p)),
      };
      for (const other of Object.values(world.things)) {
        count++;
        if (within(list, other) && !alsoRead(org, list, other)) {
          wrong.push(`who sees ${list} isn't within ${other}`);
        }
      }
    }
    const places: [string, string[]][] = [
      ...world.north.filter((s) => s[0] !== "*").map((s): [string, string[]] => [s, [s]]),
      ...(world.north.includes("*")
        ? [["*", ["*"]], ["*guests", ["*", "*guests"]], ["beta", ["beta"]]] as [string, string[]][]
        : []),
      ...ids.map((id): [string, string[]] => [placeOf(id, world.things[id]), world.things[id]])
        .filter(([at]) => at.startsWith("thing:")).slice(0, 4),
    ];
    for (const who of c.some(world.people, 0.5)) {
      for (const [place, at] of c.some(places, 0.3)) {
        if (!mayRead(world, who, at)) continue;
        const outside = !place.startsWith("personal:") && c.is(0.2)
          ? { outside: { integrations: [] } }
          : {};
        const actor: Actor = {
          kind: "agent",
          id: "north",
          for: { kind: "person", id: who.id },
          in: place,
          ...outside,
        };
        const said = `North (${world.north}) for ${JSON.stringify(who)} at ${place} ${at} ` +
          JSON.stringify([world.draws, world.open, world.away, outside]);
        await reads(
          said,
          actor,
          (list, on) => mayReadFor(world, who, at, list, on === "gear"),
          (list) => !("outside" in outside) && readsFor(world, who, at, list),
        );
        for (const on of ["thing", "gear", "note"]) {
          const tried = await runtime.call<Tried>("t.try", { c: on, ids }, { actor });
          const verb = on === "gear" ? "manage" : "write";
          const never = () => false;
          const works = (list: string[]) =>
            on !== "gear" && mayWork(world, who, list) && mayReadFor(world, who, at, list, false);
          const whole = (list: string[]) =>
            on === "note" ? works(list) : on !== "gear" && mayWhole(world, who, list, verb);
          // Nobody sees what it makes who doesn't see what's said where it is.
          const makes = (list: string[]) =>
            whole(list) && (list[0] === place || alsoRead(world, list, at));
          check(`${said} changes ${on}`, tried.changed, works, never);
          check(`${said} deletes ${on}`, tried.deleted, whole, never);
          check(`${said} makes ${on}`, tried.made, makes, never);
        }
      }
    }
  } finally {
    await runtime.close();
  }
  return { wrong, asked: count };
}

// (Worlds that each found something wrong as these rules were written, and a few others.)
const STORES: [string, () => Promise<Store>, number[]][] = [
  ["memory", () => Promise.resolve(memoryStore()), [4, 18, 30, 39, 200]],
  ["SQLite", () => sqliteStore({ path: tempFile(".db") }), [6]],
  ["PostgreSQL", async () => postgresStore({ pool: await postgresPool({ url: ":memory:" }) }), [
    40,
  ]],
];
for (const [name, open, worlds] of STORES) {
  test(`what each may read, change, make and take away, at random (${name})`, async () => {
    const wrong = new Set<string>();
    for (const seed of worlds) {
      const found = await wrongs(await open(), chance(seed));
      assertEquals(found.asked > 2_000, true);
      for (const one of found.wrong) wrong.add(one);
    }
    assertEquals([...wrong].slice(0, 20), []);
  });
}
