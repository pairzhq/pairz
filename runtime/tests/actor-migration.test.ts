/**
 * Actors stored before actors kept their facts (1.0.0-rc.100 and older) are
 * made as actors are now, once, as the owner starts (actor-migration.ts):
 * the record's (each event's actor, a failure's for whom it was) and the
 * timers', in every store. Made so, they answer every rule as they did, and
 * asked again, it changes nothing. A delivery stored before runs as it did,
 * its code within its job; in a store that can't rewrite its record, it's
 * refused anything it would do as someone else.
 */
import { assert, assertEquals } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  inPerson,
  personOf,
} from "../mod.ts";
import { acting, onBehalf, principalOf, unmigrated } from "../actor.ts";
import { migrateActors, migrated } from "../actor-migration.ts";
import { TIMERS } from "../schedules.ts";
import type { Store } from "../store.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../stores/sql/postgres/mod.ts";
import { tempFile, test } from "../../testing/mod.ts";
import {
  ana,
  answers,
  ARE,
  BEFORE,
  lap,
  RC100,
  shapes,
  stored,
  turn,
  WERE,
} from "./fixtures/actors.ts";

/** Actors as stores kept them before: each shape that came via someone, one that doubled, one cut. */
function before(): Record<string, Actor> {
  const olds = Object.entries(shapes(BEFORE)).filter(([, actor]) => actor.via);
  let doubled = turn(BEFORE, ana);
  let cut = turn(RC100, ana);
  for (let i = 0; i < 8; i++) doubled = lap(BEFORE, doubled);
  for (let i = 0; i < 12; i++) cut = lap(RC100, cut);
  return Object.fromEntries(
    [...olds, ["one that doubled", doubled], ["one 1.0.0-rc.100 cut", cut]].map((
      [name, actor],
    ) => [name, stored(actor as Actor)]),
  );
}

/** Each of `olds` as an event's actor and a failure's, and a timer's; and two of now. */
async function seed(store: Store, epoch: number, olds: Record<string, Actor>) {
  await store.transaction(epoch, async (tx) => {
    tx.emit({ type: "test.plain", data: {}, actor: ana });
    for (const [name, actor] of Object.entries(olds)) {
      tx.emit({ type: "test.told", data: { name }, actor });
      tx.emit({ type: "processor.failed", data: { processor: "test", name, actor } });
    }
    tx.emit({ type: "test.now", data: {}, actor: stored(acting(ana, { ...ana, in: "s1" })!) });
    await tx.insert(
      TIMERS,
      Object.entries(olds).map(([name, actor]) => ({ _id: name, call: "test.none", actor })),
    );
  });
}

for (
  const [kind, make] of Object.entries({
    memory: memoryStore,
    sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
    pglite: () => postgresStore({ url: ":memory:" }),
  })
) {
  test(`${kind}: actors stored before are made as now, to the same answers, and an old owner's after`, async () => {
    const store = await make();
    try {
      const { epoch } = await store.open();
      const olds = before();
      const n = Object.keys(olds).length;
      await seed(store, epoch, olds);
      const was = await store.events(0, 1_000);
      assertEquals(
        await migrateActors(store, epoch),
        { events: 2 * n, timers: n, failed: 0, unsupported: false },
      );
      const now = await store.events(0, 1_000);
      assertEquals(now.length, was.length);
      for (const [i, event] of now.entries()) {
        const old = was[i];
        assertEquals([event.seq, event.id, event.type, event.at], [
          old.seq,
          old.id,
          old.type,
          old.at,
        ]);
        const name = event.data.name as string;
        if (event.type === "test.told") {
          assertEquals(event.actor, migrated(olds[name]), name);
          assertEquals(answers(ARE, event.actor!), answers(WERE, olds[name]), name);
        } else if (event.type === "processor.failed") {
          assertEquals(event.actor, old.actor);
          assertEquals(event.data, { ...old.data, actor: migrated(olds[name]) }, name);
        } else assertEquals(event, old, "one of now, or nobody's before, stays as it is");
      }
      const timers = await store.find(TIMERS, {}, { sort: { _id: 1 } });
      assertEquals(timers.length, n);
      for (const timer of timers) assertEquals(timer.actor, migrated(olds[timer._id]), timer._id);
      // The largest was megabytes; now it's as large as any.
      const sizes = now.filter((e) => e.type === "test.told").map((e) => JSON.stringify(e).length);
      assert(Math.max(...sizes) < 3_000, `${Math.max(...sizes)} bytes`);
      // Again: nothing to do, nothing changed.
      assertEquals(
        await migrateActors(store, epoch),
        { events: 0, timers: 0, failed: 0, unsupported: false },
      );
      assertEquals(await store.events(0, 1_000), now);
      assertEquals(await store.find(TIMERS, {}, { sort: { _id: 1 } }), timers);
      // An owner of before, rolled back to, writes as it did; the next start makes those too.
      const { epoch: rolledBack } = await store.open();
      const old = olds["an agent's tool as the system (ctx.as())"];
      await store.transaction(rolledBack, (tx) => {
        tx.emit({ type: "test.told", data: { name: "after" }, actor: old });
        return Promise.resolve();
      });
      const { epoch: again } = await store.open();
      assertEquals(
        await migrateActors(store, again),
        { events: 1, timers: 0, failed: 0, unsupported: false },
      );
      const after = await store.events(0, 1_000);
      assertEquals(after.slice(0, now.length), now, "what was made before stays as it is");
      assertEquals(after.at(-1)!.actor, migrated(old));
    } finally {
      await store.close();
    }
  });
}

/** A random number from a seed, again and again (mulberry32): the same shapes every run. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An actor as code before might have stored it: any kinds, `via` and `for` nested any way. */
function shapeOf(next: () => number, depth: number): Actor {
  const kinds = ["person", "contact", "agent", "system", "routine"];
  const kind = kinds[Math.floor(next() * kinds.length)];
  return {
    kind,
    id: `${kind[0]}${Math.floor(next() * 3)}`,
    ...(next() < 0.3 ? { in: "s1" } : {}),
    ...(kind === "agent" && next() < 0.6 ? { thread: "t1" } : {}),
    ...(next() < 0.1 ? { key: "k1" } : {}),
    ...(depth && next() < 0.6 ? { via: shapeOf(next, depth - 1) } : {}),
    ...(depth && next() < 0.4 ? { for: shapeOf(next, depth - 1) } : {}),
  };
}

test("every actor stored before migrates, however it nested, and is used as one made now", () => {
  const next = random(101);
  const odd: Actor = {
    kind: "system",
    id: "system",
    via: {
      kind: "agent",
      id: "a",
      for: { kind: "agent", id: "b", for: { kind: "person", id: "ana", via: { ...ana } } },
    },
  };
  const olds = [odd, ...Array.from({ length: 2_000 }, () => shapeOf(next, 6))]
    .map((actor) => stored(actor));
  let made = 0;
  for (const old of olds) {
    const now = migrated(old);
    if (!now) {
      assert(!unmigrated(old), JSON.stringify(old));
      continue;
    }
    made++;
    assert(!unmigrated(now), JSON.stringify(old));
    assertEquals(migrated(stored(now)), undefined, JSON.stringify(old));
    // Whose work it is, as the old walk found it where it found one.
    const was = WERE.principalOf(old);
    if (was) assertEquals(principalOf(now)?.id, was.id, JSON.stringify(old));
    // Code acting from it is as code acting from any.
    acting(now, ana);
    acting(now);
  }
  assert(made > 1_000, `${made} of ${olds.length}`);
});

test("an actor that can't be made again stays as it was, and the owner starts", async () => {
  // A store handing the migration something no rule can read: it's counted, and left.
  const unreadable = new Proxy({} as Actor, {
    get: () => {
      throw new Error("unreadable");
    },
    has: () => {
      throw new Error("unreadable");
    },
  });
  const odd = (): Store => {
    const store = memoryStore();
    return {
      ...store,
      migrateActors: (_owner, rewrite) => Promise.resolve(rewrite(unreadable) ? 1 : 0),
    };
  };
  const store = odd();
  const { epoch } = await store.open();
  assertEquals(await migrateActors(store, epoch), {
    events: 0,
    timers: 0,
    failed: 1,
    unsupported: false,
  });
  const rt = await createRuntime({ store: odd(), features: [] });
  await rt.close();
});

/** What a delivery stored before did, as it was, as someone else, and as the person. */
type Done = { _id: string; onBehalf: boolean; person?: string; as: string; inPerson: string };

const told = defineFeature({
  name: "told",
  events: { "test.told": { schema: { type: "object" } } },
  collections: {
    done: { schema: { type: "object", properties: { onBehalf: { type: "boolean" } } } },
  },
  actions: {
    "test.inPerson": defineAction({
      input: { type: "object" },
      allow: inPerson,
      run: () => "done",
    }),
  },
  processors: {
    "test.told": {
      on: "test.told",
      run: async (ctx, event) => {
        const failed = (e: unknown) => (e as { code?: string }).code ?? String(e);
        const code = (work: () => Promise<unknown>) =>
          Promise.resolve().then(work).then(() => "done", failed);
        let person: string | undefined;
        try {
          person = personOf(ctx.actor);
        } catch (e) {
          person = failed(e);
        }
        await ctx.db.collection("done").insertOne({
          _id: event.data.name as string,
          onBehalf: onBehalf(ctx.actor!),
          person,
          // As the system, then as its person: code acting for another, within its job.
          as: await code(() => ctx.as().db.collection("done").countDocuments({})),
          inPerson: await code(() =>
            ctx.as({ kind: "person", id: "ana" }).call("test.inPerson", {})
          ),
        });
      },
    },
  },
});

test("a delivery stored before runs as it did once migrated, its code within its job", async () => {
  const olds = {
    "a job notice": stored(shapes(BEFORE)["a job notice (computer.watch's tell)"]),
    "a tool as the system": stored(shapes(BEFORE)["an agent's tool as the system (ctx.as())"]),
    "a hand-over": stored(shapes(BEFORE)["a hand-over's turn"]),
  };
  const run = async (store: Store) => {
    const { epoch } = await store.open();
    await store.transaction(epoch, (tx) => {
      for (const [name, actor] of Object.entries(olds)) {
        tx.emit({ type: "test.told", data: { name }, actor });
      }
      return Promise.resolve();
    });
    const rt = await createRuntime({ store, features: [told] });
    try {
      await rt.idle();
      const done = await store.find("done", {}) as Done[];
      return Object.fromEntries(done.map(({ _id, ...done }) => [_id, done]));
    } finally {
      await rt.close();
    }
  };
  // Migrated as the owner starts: whose work it is is known, it's done for them (an agent's),
  // and acting on from it is within its job; what only a person decides is refused.
  assertEquals(await run(memoryStore()), {
    "a job notice": { onBehalf: true, person: "ana", as: "done", inPerson: "forbidden" },
    "a tool as the system": { onBehalf: true, person: "ana", as: "done", inPerson: "forbidden" },
    "a hand-over": { onBehalf: true, person: "ana", as: "done", inPerson: "forbidden" },
  });
  // In a store that can't rewrite its record: done for someone, whose work it is known only of
  // who it is or whom it works for, and nothing done as anyone else.
  const { migrateActors: _, ...store } = memoryStore();
  assertEquals(await run(store as Store), {
    "a job notice": { onBehalf: true, person: "ana", as: "forbidden", inPerson: "forbidden" },
    "a tool as the system": {
      onBehalf: true,
      person: "forbidden",
      as: "forbidden",
      inPerson: "forbidden",
    },
    "a hand-over": { onBehalf: true, person: "ana", as: "forbidden", inPerson: "forbidden" },
  });
});
