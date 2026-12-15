/**
 * What an actor keeps of the work before it (`acting`): who it came via and
 * whom it works for as they are, and the facts the rules read, worked out as
 * it's made. Every shape of actor Pairz makes answers every rule as the old
 * walk of its whole past did, within the steps that walk read; past them, it
 * answers as the whole past does, where the walk missed it. An agent waiting
 * on job after job keeps an actor of the same size, where it doubled. One
 * stored before (`unmigrated`) is never taken for a person's own work, nor
 * for nobody's, until it's migrated; migrated, it answers as it did.
 */
import { assert, assertEquals, assertRejects, assertThrows } from "@std/assert";
import { type Actor, createRuntime, defineAction, defineFeature, inPerson } from "../mod.ts";
import { acting, behalfOf, onBehalf, principalOf, unmigrated } from "../actor.ts";
import { migrated } from "../actor-migration.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { test } from "../../testing/mod.ts";
import {
  ana,
  answers,
  ARE,
  BEFORE,
  bot,
  lap,
  type Make,
  NOW,
  RC100,
  shapes,
  stored,
  turn,
  WERE,
} from "./fixtures/actors.ts";

const sizeOf = (actor: Actor) => JSON.stringify(actor).length;

test("every shape of actor answers every rule as the walk of its whole past did", () => {
  const was = shapes(BEFORE);
  const cut = shapes(RC100);
  for (const [name, now] of Object.entries(shapes(NOW))) {
    const expected = answers(WERE, was[name]);
    assertEquals(answers(ARE, now), expected, name);
    // 1.0.0-rc.100's, cut short, answered so too.
    assertEquals(answers(WERE, cut[name]), expected, `${name}, as 1.0.0-rc.100 kept it`);
    // As the record kept it, and gives it back.
    assertEquals(answers(ARE, stored(now)), expected, `${name}, stored`);
  }
});

test("an agent waiting on job after job: every rule answers as with the whole past, the same size", () => {
  let now = turn(NOW, ana);
  let was = turn(BEFORE, ana);
  const sizes: number[] = [];
  for (let i = 1; i <= 24; i++) {
    now = lap(NOW, now);
    sizes.push(sizeOf(stored(now)));
    // The whole past doubles each time: compared while it's small enough to make.
    if (i > 8) continue;
    was = lap(BEFORE, was);
    assertEquals(answers(ARE, now), answers(WERE, was), `lap ${i}`);
    assertEquals(answers(ARE, acting(now)!), answers(WERE, BEFORE.as(was)!), `lap ${i}, its tool`);
  }
  assertEquals(new Set(sizes.slice(1)).size, 1, `the same from lap 2 to 24: ${sizes.join(" ")}`);
  assert(sizes[23] < 2_000, `${sizes[23]} bytes`);
  assert(sizeOf(was) > 50 * sizes[7], `whole, it doubled: ${sizeOf(was)} bytes by lap 8`);
});

/** Code going on `steps` times as the system (each `ctx.as()` of the last), from `actor`. */
const onward = (m: Make, actor: Actor, steps: number) => {
  for (let i = 0; i < steps; i++) actor = m.as(actor)!;
  return actor;
};

test("an agent's work as its person, however far down, is never the person's own", () => {
  for (const steps of [1, 4, 6, 9, 20]) {
    const deep = (m: Make) => {
      const far = onward(m, turn(m, ana), steps);
      return m.as(far, { ...ana, in: "s1" })!;
    };
    assert(!inPerson(deep(NOW)), `${steps} steps down`);
    assertEquals(principalOf(deep(NOW))?.id, "ana");
    // The walk read 5 steps: further down, it took the agent's work for Ana's own.
    assertEquals(WERE.onBehalf(deep(BEFORE)), steps + 1 < 5, `${steps} steps down, before`);
  }
});

test("an agent working for nobody: its code as a person is never the person's own", async () => {
  const app = defineFeature({
    name: "app",
    actions: {
      "person.only": defineAction({
        input: { type: "object", properties: {} },
        allow: inPerson,
        run: () => "done",
      }),
      "bot.act": defineAction({
        input: { type: "object", properties: {} },
        allow: () => true,
        run: (ctx) => ctx.as({ kind: "person", id: "ana" }).call("person.only", {}),
      }),
    },
  });
  const rt = await createRuntime({ store: memoryStore(), features: [app] });
  try {
    assertEquals(await rt.call("person.only", {}, { actor: ana }), "done");
    await assertRejects(() => rt.call("bot.act", {}, { actor: bot }), Error, "may not call");
  } finally {
    await rt.close();
  }
});

test("the agent at work is found however far its code went on", () => {
  for (const steps of [1, 8, 9, 30]) {
    const far = onward(NOW, turn(NOW, ana, "lead", "t3"), steps);
    assertEquals(ARE.atWork(far), "lead:t3", `${steps} steps down`);
    assertEquals(ARE.atWork(far.via), "lead:t3", `${steps} steps down, who it came via`);
    assertEquals(ARE.atWork(NOW.as(far, ana)), "lead:t3", `${steps} steps down, as Ana`);
    // 1.0.0-rc.100 kept 8 steps of who came before: further down, it found nobody.
    const cut = onward(RC100, turn(RC100, ana, "lead", "t3"), steps);
    assertEquals(WERE.atWork(cut.via), steps <= 8 ? "lead:t3" : undefined, `${steps}, rc.100`);
  }
});

test("an actor stored before isn't a person's own work, nor nobody's, until it's migrated", () => {
  const was = shapes(BEFORE);
  for (const [name, before] of Object.entries(was)) {
    const old = stored(before);
    if (!unmigrated(old)) {
      // Nobody came before it: as it is, it's as it was.
      assertEquals(migrated(old), undefined, name);
      continue;
    }
    // Done for someone: never what only a person decides.
    assert(onBehalf(old), name);
    assert(!inPerson(old), name);
    // Whose work it is, and who works on their behalf, are known only of whom one works for
    // (`for`), or who one is: else they're refused. And nothing is done from it.
    const whom = old.for && typeof old.for === "object";
    if (whom || old.kind === "person" || old.kind === "contact") {
      assertEquals(principalOf(old)?.id, WERE.principalOf(before)?.id, name);
    } else assertThrows(() => principalOf(old), Error, "wasn't migrated", name);
    if (whom) assertEquals(behalfOf(old)?.id, old.id, name);
    else assertThrows(() => behalfOf(old), Error, "wasn't migrated", name);
    for (const work of [() => acting(old), () => acting(old, ana)]) {
      const refused = assertThrows(work, Error, "wasn't migrated", name);
      assertEquals((refused as { code?: string }).code, "forbidden");
    }
    // Migrated, it answers as it did, and again, it's as it is.
    const now = migrated(old)!;
    assertEquals(answers(ARE, now), answers(WERE, before), `${name}, migrated`);
    assertEquals(migrated(now), undefined, `${name}, migrated again`);
    assertEquals(migrated(stored(now)), undefined, `${name}, migrated and stored`);
  }
});

test("an actor that doubled, and one 1.0.0-rc.100 cut short, migrate to the same answers", () => {
  let was = turn(BEFORE, ana);
  let cut = turn(RC100, ana);
  let now = turn(NOW, ana);
  for (let i = 0; i < 12; i++) {
    was = lap(BEFORE, was);
    cut = lap(RC100, cut);
    now = lap(NOW, now);
  }
  const bloated = stored(was);
  assert(sizeOf(bloated) > 1_000_000, `${sizeOf(bloated)} bytes`);
  for (const [name, old] of [["whole", bloated], ["rc.100", stored(cut)]] as const) {
    const made = migrated(old)!;
    assertEquals(answers(ARE, made), answers(WERE, old), name);
    assertEquals(answers(ARE, made), answers(ARE, now), `${name}, as made now`);
    assertEquals(sizeOf(made), sizeOf(stored(now)), `${name}: as large as one made now`);
    // What its tools do is as it is for one made now.
    assertEquals(answers(ARE, acting(made)!), answers(ARE, acting(now)!), `${name}, its tool`);
  }
});

test("a job's code acts within its job however far it goes on, and from one stored before", async () => {
  const told = { kind: "person", id: "ana", in: "s1" };
  let agent = turn(NOW, ana);
  for (let i = 0; i < 12; i++) agent = lap(NOW, agent);
  // A job stored before, made as it is now.
  let was = turn(BEFORE, ana);
  for (let i = 0; i < 4; i++) was = lap(BEFORE, was);
  const notes = defineFeature({
    name: "notes",
    collections: { note: { schema: { type: "object", properties: { by: { type: "string" } } } } },
    actions: {
      "note.add": defineAction({
        input: { type: "object", properties: {} },
        allow: () => true,
        // As its person, then on as the system 12 times, then as an agent for them: each a step
        // further, and an Action run as the last.
        run: async (ctx) => {
          await ctx.as(told).db.collection("note").insertOne({ by: "near" });
          let far = ctx.as(told);
          for (let i = 0; i < 12; i++) far = far.as();
          far = far.as({ kind: "agent", id: "north", for: told, in: "s1", thread: "t1" });
          await far.db.collection("note").insertOne({ by: "far" });
          await far.call("note.count", {});
          return (await ctx.db.collection("note").find({})).length;
        },
      }),
      "note.count": defineAction({
        input: { type: "object", properties: {} },
        allow: () => true,
        run: async (ctx) => (await ctx.as().db.collection("note").find({})).length,
      }),
    },
  });
  const rt = await createRuntime({ store: memoryStore(), features: [notes] });
  try {
    assertEquals(await rt.call("note.add", {}, { actor: stored(agent) }), 2);
    assertEquals(await rt.call("note.add", {}, { actor: migrated(stored(was))! }), 4);
  } finally {
    await rt.close();
  }
});
