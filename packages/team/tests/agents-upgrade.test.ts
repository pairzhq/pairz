/**
 * Where agents worked as rc.134 kept it (rc134.json: what that release stored, run with this same
 * app, and whom each person met in each space), on this one: each agent's list, the memberships
 * gone, everyone meeting the same agents but where that's said below; the same again when it runs
 * twice; and back, as rc.134 reads it.
 */
import { assertEquals } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Doc,
  type Feature,
  type Runtime,
  type Store,
  unshape,
} from "pairz";
import { memoryStore } from "pairz/stores/memory";
import { postgresPool, postgresStore } from "pairz/stores/postgres";
import { sqliteStore } from "pairz/stores/sqlite";
import models from "pairz/features/models";
import { type Agent, chat, type Team } from "pairz/features/chat";
import { seated, spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
import { team } from "../features/team/mod.ts";
import { tempFile, test } from "pairz/testing";

type Met = { here: string[]; default: string[] };
const KEPT: Record<"space" | "member" | "agent", Doc[]> & {
  met: Record<string, Met | string[]>;
} = JSON.parse(await Deno.readTextFile(new URL("./rc134.json", import.meta.url)));

const person = (id: string): Actor => ({ kind: "person", id });
const ana = person("ana");
const agent = (name: string, more: Record<string, unknown> = {}) => ({
  name,
  instructions: `I'm ${name}.`,
  model: "s/one",
  ...more,
});
const resources = {
  shared: { thread: {}, message: {} },
  provider: { s: { adapter: "s" } },
  agents: {
    north: agent("North", { default: true, description: "Leads." }),
    east: agent("East", { default: true }),
    west: agent("West", { default: true }),
    scout: agent("Scout"),
    hired: agent("Hired", { outside: true }),
  },
  spaces: { line: { name: "Line", agents: ["scout"] } },
};
const app = defineFeature({
  name: "app",
  adapters: {
    llm: {
      s: {
        async *generate() {
          yield await Promise.resolve({ type: "text" as const, text: "ok" });
        },
      },
    },
  },
  resources,
});

/** The app on a store; `old`, as if this release had changed nothing yet. */
const open = (store: Store, { old = false, more = [] as Feature[] } = {}) =>
  createRuntime({
    store,
    features: [
      models,
      chat,
      old ? { ...spaces, upgrades: [] } : spaces,
      identity,
      contacts,
      old ? { ...team, reshapes: {} } : team,
      app,
      ...more,
    ],
  });

/** What rc.134 stored, in a store with something on its record. */
async function kept(
  make: () => Store | Promise<Store>,
  more: Feature[] = [],
  docs: Record<string, Doc[]> = {},
) {
  const rt = await open(await make(), { old: true, more });
  await rt.call("org.join", { person: "zoe", role: "member" });
  await rt.close();
  const store = await make();
  const { epoch } = await store.open();
  await store.transaction(epoch, async (tx) => {
    for (const [collection, all] of Object.entries({ ...KEPT, ...docs })) {
      if (collection !== "met") await tx.insert(collection, all as Doc[]);
    }
  });
  await store.close();
}

const lists = async (store: Store) =>
  Object.fromEntries(
    (await store.find("agent", {}, { sort: { _id: 1 } })).map((doc) => [doc._id, doc.in]),
  );
const agentSeats = async (store: Store) =>
  (await store.find("member", { member: { $regex: "^agent:" } })).map((doc) => doc._id).sort();

/** Whom everyone meets in each space, and knows of, as the fixture has it. */
async function met(rt: Runtime): Promise<Record<string, Met | string[]>> {
  const found: Record<string, Met | string[]> = {};
  for (const [key] of Object.entries(KEPT.met)) {
    const [who, where, space] = key.split(" ");
    if (where === "in") {
      const { here, default: answers } = await rt.query<Team>("thread.agents", { in: space }, {
        actor: person(who),
      });
      found[key] = { here: here.sort(), default: answers };
    } else if (where === "knows") {
      found[key] = Object.keys(
        await rt.query<Record<string, Agent>>("agent.known", {}, { actor: person(who) }),
      ).sort();
    }
  }
  return found;
}

/** What they met in rc.134, with what changes for them. */
const then = (() => {
  const { line: _, ...was } = structuredClone(KEPT.met);
  const at = (key: string) => was[key] as Met;
  // There until a day to come: a list says for good.
  for (const who of ["ana", "bob"]) {
    at(`${who} in beta`).here = at(`${who} in beta`).here.filter((a) => a !== "temp");
  }
  // Made since Old was put away, and in every space: there too.
  at("ana in old").here = ["east", "ledger", "north"];
  // One in no space is for who runs the org to find.
  for (const who of ["bob", "gus"]) {
    was[`${who} knows`] = (was[`${who} knows`] as string[]).filter((a) => a !== "lone");
  }
  return was;
})();

const LISTS = {
  east: ["*", "*guests", "-", "-beta"],
  hired: ["beta"],
  ledger: ["*", "*guests", "-", "-alpha", "line"],
  lone: [],
  maya: ["alpha", "beta", "personal:ana"],
  north: ["*", "*guests", "-personal:bob"],
  scout: ["alpha", "line"],
  temp: ["alpha"],
  vera: ["alpha"],
  west: ["beta"],
};

for (
  const [name, make] of [
    ["memory", () => {
      const store = memoryStore();
      return () => store;
    }],
    ["sqlite", () => {
      const path = tempFile(".sqlite");
      return () => sqliteStore({ path });
    }],
    ["pglite", () => {
      const url = `file://${tempFile()}`;
      return async () => await postgresStore({ pool: await postgresPool({ url }) });
    }],
  ] as const
) {
  test(`${name}: rc.134's agents say where they work, and everyone meets the same`, async () => {
    const again = make();
    await kept(again);
    let store = await again();
    let rt = await open(store);
    try {
      assertEquals(await lists(store), LISTS);
      assertEquals(await agentSeats(store), []);
      assertEquals((await store.find("member", {})).length, 11 + 1, "nobody else's place changed");
      assertEquals(await met(rt), then);
      // What the org changed of the app's is all its document says.
      const docs = await store.find("agent", {});
      const fields = (id: string) =>
        Object.keys(docs.find((doc) => doc._id === id)!).filter((field) =>
          !["_id", "in", "by", "at"].includes(field)
        );
      assertEquals([fields("north"), fields("west"), fields("east")], [["description"], [], []]);
      // A new space has the org's, and none of those a space has of its own.
      const { space } = await rt.call<{ space: string }>("space.create", { name: "New" }, {
        actor: ana,
      });
      const roster = await rt.call<{ agents: string[]; default?: string }>("space.roster", {
        space,
      });
      assertEquals(
        roster,
        {
          agents: ["north", "east", "ledger"],
          default: "north",
          people: ["ana"],
        } as unknown as typeof roster,
      );
      // Again, by hand: nothing to do.
      assertEquals(await rt.call("member.upgradeAgents", {}), {
        agents: [],
        seats: 0,
        read: 0,
        until: 0,
        lost: [],
      });
      await rt.close();
      store = await again();
      rt = await open(store);
      assertEquals(await lists(store), LISTS);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: and back to rc.134, and here again`, async () => {
    const again = make();
    await kept(again);
    await (await open(await again())).close();
    let store = await again();
    const { epoch } = await store.open();
    await seated(store, epoch, resources);
    await unshape(store, epoch, team.reshapes!);
    // Who only read there, or was there for a time, has no place; the org's are in the space put
    // away since too; the rest is as it was.
    const was = (KEPT.member as (Doc & { member: string; role: string; until?: string })[])
      .filter((m) => m.member.startsWith("agent:") && m.role === "editor" && !m.until)
      .map((m) => m._id);
    assertEquals(await agentSeats(store), [...was, "old|agent:ledger"].sort());
    const seen = (docs: Doc[]) =>
      Object.fromEntries(docs.map(({ _id, in: at, off, name, instructions, description }) => [
        _id,
        { in: at, off: !!off, name, instructions, description },
      ]));
    const { lone: _, east, ...rest } = seen(await store.find("agent", {})) as Record<
      string,
      Record<string, unknown>
    >;
    const { lone: __, ...before } = seen(KEPT.agent);
    // East, which says no more than where it works, needs no document there.
    assertEquals([rest, east], [before, undefined]);
    await store.close();
    // This release again: the same lists, made anew.
    store = await again();
    const rt = await open(store);
    try {
      assertEquals(await lists(store), LISTS);
      assertEquals(await agentSeats(store), []);
    } finally {
      await rt.close();
    }
  });
}

test("an agent a plugin brought to the whole org works in every space, but where it was taken out", async () => {
  const store = memoryStore();
  const plugins = defineFeature({
    name: "plugins",
    collections: { pluginInstall: { schema: { type: "object" } } },
  });
  // Scout, brought to all: taken out of Beta since.
  const seat = (space: string) => ({
    _id: `${space}|agent:scout`,
    space,
    member: "agent:scout",
    role: "editor",
  });
  await kept(() => store, [plugins], {
    pluginInstall: [{
      _id: "help@org",
      in: ["*", "*guests"],
      state: "installed",
      parts: { uses: { scout: "scout" } },
    }],
    member: [...KEPT.member, seat("personal:ana"), seat("personal:bob")],
  });
  const rt = await open(store, { more: [plugins] });
  try {
    assertEquals((await lists(store)).scout, ["*", "*guests", "-", "-beta", "line"]);
  } finally {
    await rt.close();
  }
});
