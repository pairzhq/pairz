/**
 * How much of the past an actor keeps (`acting`, `pastKept`): an agent that
 * waits on job after job keeps an actor of the same size, where it doubled
 * each time; every rule reading it answers as it did with the whole past; and
 * a job's code still acts within its job however long its actor's past is,
 * one stored before as well.
 */
import { assert, assertEquals } from "@std/assert";
import { type Actor, createRuntime, defineAction, defineFeature } from "../mod.ts";
import { acting, KEPT_FOR, KEPT_VIA, onBehalf, principalOf, stepsOf, whereOf } from "../actor.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { test } from "../../testing/mod.ts";

type Acting = (actor: Actor | undefined, other?: Actor) => Actor | undefined;

/** `acting` with each actor whole: all of its past, as it was. */
const whole: Acting = (actor, other) =>
  other
    ? {
      ...other,
      ...(actor ? { via: actor } : {}),
      ...(!("in" in other) && whereOf(actor) !== undefined ? { in: whereOf(actor) } : {}),
      ...(!("thread" in other) && typeof actor?.thread === "string"
        ? { thread: actor.thread }
        : {}),
      ...(!("approved" in other) && Array.isArray(actor?.approved)
        ? { approved: actor.approved }
        : {}),
    }
    : actor
    ? {
      kind: "system",
      id: "system",
      via: actor,
      ...(whereOf(actor) !== undefined ? { in: whereOf(actor) } : {}),
    }
    : undefined;

const AGENT = { kind: "agent", id: "north", in: "s1", thread: "t1" };

/**
 * One job an agent waited on, as the computers feature tells it: its watch,
 * in the agent's job, tells the agent's person (as the system, then as them);
 * the notice is stored and read back; the agent's next turn runs for whom it
 * works for, as chat's does.
 */
const lap = (as: Acting, agent: Actor, person: Actor): Actor => {
  const told = JSON.parse(JSON.stringify(as(as(agent), person)));
  return as(told, { ...AGENT, for: principalOf(told), approved: ["terminal"] })!;
};

const starts: Record<string, { first: Actor; told: Actor }> = {
  "a person signed in": {
    first: { kind: "person", id: "ana" },
    told: { kind: "person", id: "ana", in: "s1" },
  },
  "a routine": {
    first: { kind: "person", id: "ana", origin: { kind: "routine", id: "r1" } },
    told: { kind: "person", id: "ana", in: "s1", origin: { kind: "routine", id: "r1" } },
  },
  "a person's key": {
    first: { kind: "person", id: "ana", key: "k1", scope: { call: ["chat.send"] } },
    told: { kind: "person", id: "ana", in: "s1" },
  },
  "a contact": {
    first: { kind: "contact", id: "c1", in: "s1" },
    told: { kind: "person", id: "ana", in: "s1" },
  },
};

/** The agent at work, however its code went on (as the spaces feature finds it). */
const agentOf = (actor: Actor | undefined) => {
  let at = actor;
  while (at && !(at.kind === "agent" && typeof at.thread === "string")) at = at.via;
  return at && `${at.id}:${String(at.thread)}`;
};
/** What set the work going (as chat finds it): along `for`. */
const originOf = (actor: Actor | undefined) => {
  for (let at = actor, hops = 0; at && hops < 4; hops++) {
    if (at.origin) return at.origin;
    at = at.for as Actor | undefined;
  }
};

/** What the rules read of an actor, and of the ones before it. */
const answers = (actor: Actor, depth = 0): unknown => {
  const principal = principalOf(actor);
  const of = actor.for as Actor | undefined;
  return {
    onBehalf: onBehalf(actor),
    principal: principal && [principal.kind, principal.id, onBehalf(principal)],
    origin: originOf(actor),
    where: whereOf(actor),
    agent: agentOf(actor),
    for: of && [onBehalf(of), originOf(of), whereOf(of), agentOf(of)],
    via: actor.via && depth < 3 ? answers(actor.via, depth + 1) : null,
  };
};

for (const [name, { first, told }] of Object.entries(starts)) {
  test(`an agent waiting on job after job (${name}): every rule answers as with the whole past`, () => {
    let kept = acting(first, { ...AGENT, for: principalOf(first) })!;
    let all = whole(first, { ...AGENT, for: principalOf(first) })!;
    for (let i = 1; i <= 10; i++) {
      kept = lap(acting, kept, told);
      all = lap(whole, all, told);
      assertEquals(answers(kept), answers(all), `lap ${i}`);
      assertEquals(answers(acting(kept)!), answers(whole(all)!), `lap ${i}, its watch`);
      assertEquals(
        answers(acting(acting(kept), told)!),
        answers(whole(whole(all), told)!),
        `lap ${i}, its notice`,
      );
    }
    assert(JSON.stringify(all).length > 50 * JSON.stringify(kept).length, "whole, it doubled");
  });
}

test("an agent waiting on job after job keeps an actor of the same size", () => {
  const { first, told } = starts["a person signed in"];
  let agent = acting(first, { ...AGENT, for: principalOf(first) })!;
  const sizes: number[] = [];
  for (let i = 1; i <= 30; i++) {
    agent = lap(acting, agent, told);
    sizes.push(JSON.stringify(agent).length);
  }
  assertEquals(sizes[29], sizes[14], `the same from lap 15 to 30: ${sizes.join(" ")}`);
  assert(sizes[29] < 16_000, `${sizes[29]} bytes`);
});

test("a job's code acts within its job however long its actor's past is", async () => {
  const { first, told } = starts["a person signed in"];
  let agent = acting(first, { ...AGENT, for: principalOf(first) })!;
  for (let i = 0; i < 12; i++) agent = lap(acting, agent, told);
  assert(stepsOf(agent) > KEPT_VIA, "as long as an actor's past is kept");
  // Stored before: the past of whom it acts for is longer than is kept, its own isn't.
  let all = whole(first, { ...AGENT, for: principalOf(first) })!;
  for (let i = 0; i < 2; i++) all = lap(whole, all, told);
  const before = whole(first, { ...AGENT, for: all.for as Actor })!;
  assert(stepsOf(before.for as Actor) > KEPT_FOR && stepsOf(before) < KEPT_VIA);
  const notes = defineFeature({
    name: "notes",
    collections: { note: { schema: { type: "object", properties: { by: { type: "string" } } } } },
    actions: {
      "note.add": defineAction({
        input: { type: "object", properties: {} },
        allow: () => true,
        // As its person, then on as the system, then as an agent for them: each a step further.
        run: async (ctx) => {
          await ctx.as(told).db.collection("note").insertOne({ by: "near" });
          const far = ctx.as(told).as().as({ ...AGENT, for: told });
          await far.db.collection("note").insertOne({ by: "far" });
          return (await ctx.db.collection("note").find({})).length;
        },
      }),
    },
  });
  const rt = await createRuntime({ store: memoryStore(), features: [notes] });
  try {
    assertEquals(await rt.call("note.add", {}, { actor: agent }), 2);
    assertEquals(await rt.call("note.add", {}, { actor: before }), 4, "one stored before");
  } finally {
    await rt.close();
  }
});
