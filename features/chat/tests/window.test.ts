/** What an agent is sent of its thread, and while others write there (lib/lineage.ts). */
import { assert, assertEquals } from "@std/assert";
import type { Message } from "../mod.ts";
import { lineage } from "../lib/lineage.ts";
import { matches } from "../../../runtime/mod.ts";
import type { Filter } from "../../../runtime/store.ts";
import { test } from "../../../testing/mod.ts";

type Db = Parameters<typeof lineage>[0];

/** Reads of what's `said` by then, as a store answers them; `counted` runs after each count. */
function reading(said: Message[], counted = () => {}) {
  const newest = (filter: Filter, n: number) =>
    said.filter((m) => matches(m, filter)).sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : 0)
      .slice(0, n);
  const read = {
    findOne: (filter: Filter) => Promise.resolve(newest(filter, 1)[0] ?? null),
    countDocuments: (filter: Filter) => {
      const count = newest(filter, Infinity).length;
      counted();
      return Promise.resolve(count);
    },
    find: (filter: Filter) => ({
      sort: () => ({ limit: (n: number) => Promise.resolve(newest(filter, n)) }),
    }),
  };
  return { collection: () => read } as unknown as Db;
}

test("a message that comes as an agent's thread is read never takes the place of an older one", async () => {
  const said = [{ _id: "asked", thread: "t", at: "1" }] as Message[];
  let came = false;
  const db = reading(said, () => {
    if (!came) said.push({ _id: "meanwhile", thread: "t", at: "2" } as Message);
    came = true;
  });
  const seen = await lineage(db, "t", { agent: "north", batched: true });
  assertEquals(seen.map((m) => m._id), ["asked", "meanwhile"]);
});

/** A thread as agents and Ana leave it: words, steps, and turns that ended with nothing to say. */
function talk(n: number, seed: number): Message[] {
  const next = () => (seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31;
  const agents = ["north", "south", "west"];
  const one = () => agents[Math.floor(next() * agents.length)];
  return Array.from({ length: n }, (_, k) => {
    const from = one();
    const what = next();
    return {
      _id: `m${k}`,
      thread: "t",
      from,
      to: [],
      // Hours apart, so its latest span days, and no two at once.
      at: new Date(Date.UTC(2026, 0, 1) + k * 3_600_000 * (1 + (seed % 5)) + k).toISOString(),
      ...(what < 0.4
        ? { private: true, toolCalls: [] }
        : what < 0.55
        ? { private: true, silent: true, to: [...new Set([one(), one()])] }
        : what < 0.7
        ? { private: false, to: [one()] }
        : { from: "ana", to: [one()] }),
    } as Message;
  }).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
}

test("an agent reads what's said, its own steps and what it's told, and no other agent's", async () => {
  // An agent alone reads what's private: its sender, and whom it's to.
  const sees = (m: Message, agent: string) =>
    m.private !== true || m.from === agent || m.to.includes(agent);
  for (const [n, seed] of [[30, 1], [90, 2], [140, 3], [400, 4], [400, 5]]) {
    const said = talk(n, seed);
    const db = reading(said);
    for (const agent of ["north", "south", "west", "nobody"]) {
      const all = said.filter((m) => sees(m, agent));
      const ids = async (options: Parameters<typeof lineage>[2]) =>
        (await lineage(db, "t", { agent, ...options })).map((m) => m._id);
      for (const limit of [5, 50, 100]) {
        assertEquals(await ids({ limit }), all.slice(-limit).map((m) => m._id));
      }
      for (const { at } of [said[0], said[n >> 1], said[n - 3]]) {
        assertEquals(await ids({ since: at }), all.filter((m) => m.at >= at).map((m) => m._id));
      }
      // From 50 to 100 of them, 50 leaving at a time.
      const window = await ids({ batched: true });
      assertEquals(window, all.slice(-window.length).map((m) => m._id));
      assert(
        all.length <= 100 ? window.length === all.length : window.length % 50 === all.length % 50,
      );
    }
  }
});
