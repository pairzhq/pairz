/**
 * Threads as rc.124 kept them, each with who answered in it as it was made (`agents`) or as people
 * only (`peopleOnly`): the deploy (`chat.upgradeResponders`) leaves only a thread's own choice, says
 * what each said before, and runs once.
 */
import { assertEquals } from "@std/assert";
import { createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";
import models from "../../models/mod.ts";
import { chat, type Thread } from "../mod.ts";

const app = defineFeature({
  name: "app",
  resources: {
    provider: { m: { adapter: "m" } },
    agents: {
      north: { instructions: "Lead.", model: "m/x" },
      west: { instructions: "Sell.", model: "m/x" },
    },
  },
  adapters: { llm: { m: { async *generate() {} } } },
  actions: {
    "test.threads": { run: (ctx) => ctx.as().db.collection<Thread>("thread").find({}) },
  },
});

const stores: Record<string, () => () => Store | Promise<Store>> = {
  memory: () => {
    const store = memoryStore();
    return () => store;
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return () => sqliteStore({ path });
  },
};

const at = "2026-12-28T10:00:00.000Z";
const messages = [
  { _id: "hers", from: "ana", text: "How are sales?" },
  { _id: "named", from: "ana", text: "@north plan this" },
  { _id: "norths", from: "north", text: "Done.", turn: "run" },
  { _id: "sent", from: "north", text: "Draft it.", hops: 1 },
  { _id: "ran", from: "ana", text: "Weekly report", via: { kind: "routine", name: "Weekly" } },
  { _id: "carlas", from: "contact:c-carla", text: "Hi" },
].map((m) => ({ to: [], thread: "general", at, ...m }));
const under = (message: string) => ({ parent: { thread: "general", message }, fork: true });

/** Each thread, as it was, and who it says answers in it after (undefined: it follows). */
const threads: [string, Record<string, unknown>, string[] | undefined][] = [
  ["general", { channel: true, agents: ["north"], opened: "hers" }, undefined],
  ["named-channel", { channel: true, agents: ["north"], opened: "named" }, undefined],
  ["empty-channel", { channel: true }, undefined],
  ["people", { channel: true, agents: ["north"], peopleOnly: true }, []],
  ["notes", { about: "carla", agents: ["north"] }, undefined],
  ["hers:sub", { agents: ["north"], ...under("hers") }, undefined],
  ["norths:sub", { agents: ["north"], ...under("norths") }, ["north"]],
  ["sent:sub", { agents: [], ...under("sent") }, ["north"]],
  ["quiet:sub", { agents: ["north"], peopleOnly: true, ...under("norths") }, []],
  ["chat", { agents: ["north"], opened: "hers" }, undefined],
  ["with-north", { agents: ["north"], opened: "named" }, ["north"]],
  ["routine", { agents: ["west"], opened: "ran" }, ["west"]],
  ["handed", { agents: ["west"], opened: "sent" }, ["west"]],
  ["carla", { agents: ["west"], opened: "carlas" }, ["west"]],
  ["nobody", { agents: [], opened: "hers" }, undefined],
];

for (const [kind, place] of Object.entries(stores)) {
  test(`${kind}: threads kept with who answered in them follow their space, but their own`, async () => {
    const open = place();
    // A store with a release before this one on its record, whose upgrades aren't run yet.
    const store = await open();
    const old = { ...chat, upgrades: [] };
    await (await createRuntime({ store, features: [models, old, app] })).call("test.threads", {});
    const { epoch } = await store.open();
    await store.transaction(epoch, async (tx) => {
      await tx.insert("message", messages);
      await tx.insert("thread", threads.map(([_id, fields]) => ({ _id, at, ...fields })));
    });
    const said: string[] = [];
    const log = console.log;
    console.log = (line: string) => void said.push(line);
    const start = async () => {
      const runtime = await createRuntime({ store: await open(), features: [models, chat, app] });
      const now = await runtime.call<Thread[]>("test.threads", {});
      await runtime.close();
      return now;
    };
    try {
      const now = await start();
      for (const [id, , own] of threads) {
        const { agents, peopleOnly } = now.find((t) => t._id === id)!;
        assertEquals([id, agents, peopleOnly], [id, own, undefined]);
      }
      // What it logs is enough to put each back: those it changed, as they were.
      const told = said.map((line) => JSON.parse(line)).filter((line) => line.was);
      assertEquals(told.length, 1);
      assertEquals([told[0].threads, told[0].changed], [threads.length, 9]);
      for (const [id, was] of Object.entries(told[0].was)) {
        const { agents, peopleOnly } = threads.find(([one]) => one === id)![1];
        assertEquals(was, {
          ...(agents ? { agents } : {}),
          ...(peopleOnly ? { peopleOnly } : {}),
        });
      }
      // Started again, it changes nothing: what's chosen since is people's.
      said.length = 0;
      assertEquals(await start(), now);
      assertEquals(said, []);
    } finally {
      console.log = log;
    }
  });
}
