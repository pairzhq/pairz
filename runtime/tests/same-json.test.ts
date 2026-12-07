/**
 * `sameJson` decides what `canonical` equality did (key order and undefined
 * fields don't count), without serializing: the owner asks it on every storage
 * op a job sends (`authorize`, `within`) and for every field of an update.
 */
import { assert, assertEquals } from "@std/assert";
import { canonical, sameJson } from "../registry.ts";
import { test } from "../../testing/mod.ts";

test("sameJson: key order and undefined fields don't count; anything else does", () => {
  const person = { kind: "person", id: "ana" };
  assert(
    sameJson({ kind: "agent", id: "north", for: person }, {
      for: person,
      id: "north",
      kind: "agent",
    }),
  );
  assert(sameJson({ id: "ana", in: undefined, kind: "person" }, person));
  assert(sameJson(null, null));
  assert(sameJson([1, { a: 1, b: 2 }], [1, { b: 2, a: 1 }]));
  assert(!sameJson(person, { ...person, id: "bruno" }));
  assert(!sameJson(person, { ...person, in: "space-1" }));
  assert(!sameJson([1, 2], [2, 1]));
  assert(!sameJson({ a: [] }, { a: {} }));
  assert(!sameJson(0, null));
  assert(!sameJson("1", 1));
  assert(!sameJson(undefined, null));
});

test("sameJson agrees with canonical equality, on actors with via chains and on documents", () => {
  let seed = 7;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const pick = <T>(items: T[]) => items[Math.floor(next() * items.length)];
  const value = (depth: number): unknown => {
    const kind = depth > 2 ? pick(["s", "n", "b", "u"]) : pick(["s", "n", "b", "u", "o", "a"]);
    if (kind === "s") return pick(["ana", "north", "", "space-1"]);
    if (kind === "n") return pick([0, 1, 2.5]);
    if (kind === "b") return pick([true, false, null]);
    if (kind === "u") return undefined;
    if (kind === "a") return Array.from({ length: Math.floor(next() * 3) }, () => value(depth + 1));
    const entries = Array.from(
      { length: Math.floor(next() * 4) },
      () => [pick(["id", "kind", "for", "in", "via"]), value(depth + 1)] as const,
    );
    return Object.fromEntries(entries);
  };
  // A copy with its keys in another order: equal by canonical.
  const shuffled = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(shuffled)
      : v && typeof v === "object"
      ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, shuffled(x)]))
      : v;
  for (let i = 0; i < 2000; i++) {
    const a = value(0);
    const b = next() < 0.5 ? shuffled(a) : value(0);
    assertEquals(
      sameJson(a, b),
      canonical(a) === canonical(b),
      `${canonical(a)} vs ${canonical(b)}`,
    );
  }
});
