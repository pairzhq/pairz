/**
 * A store as rc.134 left it, when workflows went by `board`, opened by this release, on every
 * store: its boards and cards, a column's routine, an agent people made, a developer's key and a
 * plugin installed there all go on, and nobody's asked about a change they didn't make. Then back,
 * as it was, for rc.134 to open again.
 */
import assert from "node:assert/strict";
import { defineFeature, type Doc, type Feature, type Store, unshape } from "../../runtime/mod.ts";
import { api } from "../../features/api/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { test } from "../../testing/mod.ts";
import { type Plugin, pluginOf } from "../../packages/plugins/mod.ts";
import { hashOf } from "../../packages/plugins/features/plugins/lib/record.ts";
import { termsOf } from "../../packages/plugins/features/plugins/lib/terms.ts";
import { columnActions } from "../../packages/work/mod.ts";
import { features } from "../plugins/app.ts";
import {
  ana,
  everything,
  offering,
  type Open,
  reading,
  spaceOf,
  start,
  stores,
} from "../plugins/harness.ts";

/** What a routine's tool was given. */
const stamped: unknown[] = [];
const more: Feature[] = [
  columnActions,
  usage,
  api,
  reading,
  defineFeature({
    name: "stamps",
    resources: {
      tools: {
        stamp: {
          description: "Stamps something.",
          offer: () => true,
          input: { type: "object", additionalProperties: true },
          run: (input: unknown) => {
            stamped.push(input);
            return "Stamped.";
          },
        },
      },
    },
  }),
];

/** A plugin, as the format has it now, or as it had it. */
const checkup = (word: "workflow" | "board"): Plugin =>
  pluginOf({
    "plugin.json": JSON.stringify({
      format: 1,
      name: "checkup",
      version: "1.0.0",
      title: "Checkup",
      where: ["space"],
      agents: ["clerk"],
      [`${word}s`]: [{ key: "jobs", name: "Jobs", columns: ["To do", "Done"] }],
      routines: [{
        name: "On done",
        schedule: {
          kind: "event",
          on: "card.updated",
          where: { [`doc.${word}`]: `{{${word}.jobs}}`, "doc.column": "done" },
        },
        tool: { name: "stamp", input: { on: `{card.${word}}`, title: "{card.title}" } },
      }],
      prices: [{
        name: "finished",
        title: "A finished one",
        on: "card.updated",
        where: { [`doc.${word}`]: `{{${word}.jobs}}`, "doc.column": "done" },
        once: "doc._id",
        price: 5,
      }],
    }),
    "agents/clerk.md":
      `---\nname: Clerk\ndescription: Keeps it\ntools: read_${word}, create_card\n---\n\nKeep it.\n`,
  });

const AT = "2026-12-28T10:00:00.000Z";
const columns = (...names: string[]) =>
  names.map((name) => ({
    id: name.toLowerCase().replace(" ", "-"),
    name,
    stage: name === "Done" ? "done" : name === "To do" ? "todo" : "doing",
  }));
const fieldsOf = (doc: Doc, ...fields: string[]) =>
  Object.fromEntries(fields.map((field) => [field, doc[field]]));

/** What rc.134 kept of a space, as it wrote it. */
async function kept(space: string): Promise<Record<string, Doc[]>> {
  const install = `checkup@${space}`;
  const by = "person:ana";
  const card = (_id: string, board: string, column: string, order: number, title: string) => ({
    _id,
    in: space,
    board,
    column,
    order,
    title,
    by,
    at: AT,
  });
  const routine = (
    _id: string,
    name: string,
    board: string,
    column: string,
    input: Record<string, unknown>,
  ) => ({
    _id,
    in: space,
    name,
    schedule: {
      kind: "event",
      on: ["card.created", "card.updated"],
      where: { "doc.board": board, "doc.column": column },
    },
    tool: { name: "stamp", input },
    post: "new",
    by: "ana",
    at: AT,
  });
  const clerk = {
    _id: "clerk",
    name: "Clerk",
    description: "Keeps it",
    instructions: "Keep it.",
    tools: ["read_board", "create_card"],
    model: "fake/echo",
    in: space,
    by,
    at: AT,
  };
  const weekly = routine("r2", "On done", "b2", "done", {
    on: "{card.board}",
    title: "{card.title}",
  });
  const finished = {
    _id: `${install}/finished`,
    on: "card.updated",
    where: { "doc.board": "b2", "doc.column": "done" },
    once: "doc._id",
    price: 5,
    space,
    plugin: "checkup",
    install,
    order: 0,
    installedAt: AT,
  };
  const { _id: _, ...rule } = finished;
  const jobs = { key: "jobs", name: "Jobs", columns: ["To do", "Done"] };
  return {
    board: [
      { _id: "b1", in: space, name: "Plan", columns: columns("To do", "Checking"), by, at: AT },
      { _id: "b2", in: space, name: "Jobs", columns: columns("To do", "Done"), by, at: AT },
    ],
    card: [
      card("c1", "b1", "to-do", 1024, "One"),
      card("c2", "b1", "checking", 512, "Two"),
      card("c3", "b2", "to-do", 2048, "Three"),
    ],
    routine: [routine("r1", "On checking", "b1", "checking", { title: "{card.title}" }), weekly],
    agent: [clerk, {
      _id: "maya",
      name: "Maya",
      instructions: "Use create_board.",
      tools: ["list_boards", "create_board"],
      model: "fake/echo",
      in: space,
      by,
      at: AT,
    }],
    priceRule: [finished],
    api_key: [{
      _id: "k1",
      hash: "h",
      person: "ana",
      in: space,
      name: "Bot",
      hint: "pk",
      role: "editor",
      scope: { call: ["board.create", "card.create"], read: ["board", "card"] },
      at: AT,
    }],
    pluginInstall: [{
      _id: install,
      plugin: "checkup",
      title: "Checkup",
      version: "1.0.0",
      digest: "another",
      scope: "space",
      space,
      by,
      state: "installed",
      parts: {
        boards: { jobs: "b2" },
        agents: { clerk: "clerk" },
        routines: { "on-done": "r2" },
        prices: { finished: finished._id },
      },
      hashes: {
        boards: { jobs: "b" },
        agents: {
          clerk: await hashOf(
            fieldsOf(clerk, "name", "description", "instructions", "tools", "model"),
          ),
        },
        routines: {
          "on-done": await hashOf(fieldsOf(weekly, "name", "schedule", "tool", "post")),
        },
        prices: { finished: await hashOf(rule) },
      },
      said: {
        boards: { jobs },
        agents: { clerk: "a" },
        routines: { "on-done": "r" },
        prices: { finished: "p" },
      },
      found: {},
      agreed: await termsOf(checkup("board")),
      at: AT,
      installed: AT,
    }],
  };
}

const open: Record<string, () => Open | Promise<Open>> = {
  ...stores,
  "postgres, here": async () => {
    const pool = await postgresPool({ url: ":memory:" });
    return () => postgresStore({ pool, schema: "app" });
  },
};
const sorted = (store: Store, collection: string) =>
  store.find(collection, {}, { sort: { _id: 1 } });

for (const [name, make] of Object.entries(open)) {
  test(`${name}: what rc.134 kept as boards goes on as workflows, and back`, async () => {
    const opened = await make();
    // A space there, on the record, before anything is renamed.
    const asBefore = features.map((one) => ({ ...one, reshapes: {}, upgrades: [] }));
    let rt = await start(opened("again"), more, asBefore);
    const space = await spaceOf(rt, ana);
    await rt.close();
    const was = await kept(space);
    let store = await opened("again");
    let { epoch } = await store.open();
    await store.transaction(epoch, async (tx) => {
      for (const [collection, docs] of Object.entries(was)) await tx.insert(collection, docs);
    });
    await store.close();

    rt = await start(opened("again"), [...more, offering(checkup("workflow"))]);
    const call = (action: string, input: unknown) =>
      rt.call<Record<string, unknown>>(action, input, { actor: ana });
    const all = async (collection: string) =>
      (await everything(rt, collection)).sort((a, b) => a._id < b._id ? -1 : 1);
    try {
      // The same boards and cards, each where it was: in a list of one.
      const listed = (docs: Doc[]) => docs.map((doc) => ({ ...doc, in: [doc.in] }));
      assert.deepEqual(await all("workflow"), listed(was.board));
      assert.deepEqual(
        (await all("card")).map(({ workflow, own, ...card }) => {
          assert.deepEqual(own, card.in);
          return { ...card, board: workflow };
        }),
        listed(was.card),
      );
      // A card that enters the column starts its routine still, and the plugin's.
      stamped.length = 0;
      await call("card.move", { card: "c1", column: "checking" });
      await call("card.move", { card: "c3", column: "done" });
      await rt.idle();
      // The two at once, in any order.
      assert.deepEqual(
        stamped.sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? 1 : -1),
        [{ title: "One" }, { on: "b2", title: "Three" }],
      );
      assert.deepEqual((await all("card")).map((card) => [card._id, card.column]), [
        ["c1", "checking"],
        ["c2", "checking"],
        ["c3", "done"],
      ]);
      // An agent people made has its tools, and a key what it could use.
      const team = await rt.query<{ agents: Record<string, { tools?: string[] }> }>(
        "thread.agents",
        { in: space, names: ["maya"] },
        { actor: ana },
      );
      assert.deepEqual(team.agents.maya.tools, ["list_workflows", "create_workflow"]);
      assert.deepEqual((await all("api_key"))[0].scope, {
        call: ["workflow.create", "card.create"],
        read: ["workflow", "card"],
      });
      // What the plugin made is as it made it, and it asks nothing for its new names.
      const shown = await call("plugin.get", { plugin: "checkup", space });
      assert.deepEqual([shown.edited, shown.problems], [[], []]);
      const { asks, keeps } = shown.update as { asks?: unknown; keeps: unknown[] };
      assert.deepEqual([asks, keeps], [undefined, []]);
      const { parts } = await call("plugin.update", { plugin: "checkup", space });
      assert.deepEqual((parts as Record<string, unknown>).workflows, { jobs: "b2" });
      assert.deepEqual((await all("workflow")).map(({ _id }) => _id), ["b1", "b2"]);
      const { kept: theirs } = await call("plugin.remove", { plugin: "checkup", space });
      assert.deepEqual(theirs, []);
      assert.deepEqual((await all("priceRule")).length, 0);
      assert.deepEqual((await all("routine")).map(({ _id }) => _id), ["r1"]);
    } finally {
      await rt.close();
    }

    // Back: what's there is as rc.134 reads it.
    store = await opened("again");
    ({ epoch } = await store.open());
    const reshapes = Object.assign({}, ...features.map((one) => one.reshapes ?? {}));
    await unshape(store, epoch, reshapes);
    assert.deepEqual(await sorted(store, "board"), was.board);
    assert.deepEqual(await store.find("workflow", {}), []);
    assert.deepEqual(await store.findOne("card", { _id: "c2" }), was.card[1]);
    assert.deepEqual(await store.find("card", { workflow: { $exists: true } }), []);
    assert.deepEqual(await sorted(store, "api_key"), was.api_key);
    const [maya] = was.agent.filter(({ _id }) => _id === "maya");
    assert.deepEqual(await store.findOne("agent", { _id: "maya" }), maya);
    const routine = await store.findOne("routine", { _id: "r1" }) as Doc;
    assert.deepEqual(routine.schedule, was.routine[0].schedule);
    await store.close();
  });
}
