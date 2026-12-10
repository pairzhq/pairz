/**
 * `scripts/same-features.ts` compares two readings of Pairz's features. An
 * enum without a `type` and the same enum with one are the same when that
 * type takes every member (what a type gives for a bare enum written by
 * hand), and each one taken as the same is counted; anything else differs.
 */
import assert from "node:assert/strict";
import { runtime, test } from "../../testing/mod.ts";

/** A reading of one feature whose Action `act` takes `input`. */
const reading = (input: unknown) => ({
  features: {
    orders: {
      from: ["pairz/features/orders#orders"],
      describe: { actions: [{ name: "act", input }] },
      data: {},
    },
  },
  exports: {},
  failures: [],
});

const object = (field: unknown) => ({
  type: "object",
  properties: { field },
  additionalProperties: false,
});

test({
  name: "a typed enum is the same as a bare one when its type takes every member, and is counted",
  ignore: runtime !== "deno",
  async fn() {
    // Deno-only: the script reads trees with Deno's APIs and its own imports.
    const { compare } = await import("../same-features.ts");
    const same = [
      [{ enum: ["b", "a"] }, { type: "string", enum: ["a", "b"] }],
      [{ enum: [1, 2.5] }, { type: "number", enum: [1, 2.5] }],
      [{ enum: [1, 2] }, { type: "integer", enum: [2, 1] }],
      // Either way round, and beside the rest of the schema.
      [{ type: "string", enum: ["a"], description: "x" }, { enum: ["a"], description: "x" }],
    ];
    for (const [before, now] of same) {
      const normalized: string[] = [];
      assert.deepEqual(compare(reading(object(before)), reading(object(now)), [], normalized), []);
      assert.deepEqual(normalized, ["orders: describe actions[act].input.properties.field"]);
    }
    const different = [
      // A type that refuses a member: the bare enum took it.
      [{ enum: ["a", 1] }, { type: "string", enum: ["a", 1] }],
      [{ enum: [1, 2.5] }, { type: "integer", enum: [1, 2.5] }],
      [{ enum: ["a", null] }, { type: ["string", "null"], enum: ["a", null] }],
      // Other members, or another difference beside the type.
      [{ enum: ["a", "b"] }, { type: "string", enum: ["a", "c"] }],
      [{ enum: ["a"] }, { type: "string", enum: ["a"], description: "x" }],
    ];
    for (const [before, now] of different) {
      const normalized: string[] = [];
      const found = compare(reading(object(before)), reading(object(now)), [], normalized);
      assert.ok(found.length, JSON.stringify([before, now]));
    }
  },
});

test({
  name: "a removed entry is no difference when each of its names is where the migration moves it",
  ignore: runtime !== "deno",
  async fn() {
    const { compare } = await import("../same-features.ts");
    const tree = (exports: Record<string, string[]>) => ({ features: {}, exports, failures: [] });
    const before = tree({ "pairz/features/theme": ["orders", "Order", "old"] });
    const now = tree({ "pairz/features/orders": ["orders", "Order", "renamed"] });
    const moved = (entry: string, name: string): [string, string][] | undefined =>
      entry !== "pairz/features/theme"
        ? undefined
        : [["pairz/features/orders", name === "old" ? "renamed" : name]];
    assert.deepEqual(compare(before, now, [], [], moved), []);
    // Moved where the entry doesn't export it, nowhere, or an entry the migration doesn't know.
    const lost = tree({ "pairz/features/orders": ["orders", "Order"] });
    assert.deepEqual(compare(before, lost, [], [], moved), [
      "entry pairz/features/theme: removed, and these aren't where the migration moves them: " +
      "old (renamed from pairz/features/orders)",
    ]);
    assert.match(
      compare(before, now, [], [], () => [])[0],
      /orders \(nowhere\), Order \(nowhere\)/,
    );
    assert.deepEqual(compare(before, now), ["entry pairz/features/theme: missing"]);
  },
});

test({
  name: "a name an entry no longer exports is no difference where the migration moves it",
  ignore: runtime !== "deno",
  async fn() {
    const { compare } = await import("../same-features.ts");
    const tree = (exports: Record<string, string[]>) => ({ features: {}, exports, failures: [] });
    const before = tree({ "@pairz/x/contract": ["useX", "X"], "@pairz/x/web": ["xWeb"] });
    const now = tree({ "@pairz/x/contract": ["X"], "@pairz/x/web": ["xWeb", "useX"] });
    const moved = (entry: string, name: string): [string, string][] | undefined =>
      entry === "@pairz/x/contract"
        ? [[name === "useX" ? "@pairz/x/web" : entry, name]]
        : undefined;
    assert.deepEqual(compare(before, now, [], [], moved), []);
    // Not where it moves, or an entry the migration doesn't know: still a difference.
    const gone = tree({ "@pairz/x/contract": ["X"], "@pairz/x/web": ["xWeb"] });
    assert.deepEqual(compare(before, gone, [], [], moved), [
      "entry @pairz/x/contract: no longer exports useX",
    ]);
    assert.deepEqual(compare(before, now), ["entry @pairz/x/contract: no longer exports useX"]);
  },
});
