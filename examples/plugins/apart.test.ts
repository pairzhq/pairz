/**
 * What rc.134 kept of the whole org's plugins, as it wrote it (rc134.json): one on in Launch and
 * Shop, with a workflow, a routine and prices of their own there, and not in Plain; and one on
 * nowhere. Each space's is its own install now, with all it had; the org's is for the rest, its
 * workflow there once who runs the org brings it. Nobody gets or loses anything by itself.
 */
import { readFileSync } from "node:fs";
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { defineFeature, type Doc, type Runtime, unshape } from "../../runtime/mod.ts";
import { type Install, pluginOf, plugins } from "../../packages/plugins/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { test } from "../../testing/mod.ts";
import { features } from "./app.ts";
import {
  ana,
  bob,
  counts,
  everything,
  failed,
  here,
  one,
  type Open,
  reading,
  type Row,
  spaceOf,
  start,
  stores,
} from "./harness.ts";

const KEPT: Record<string, Doc[]> = JSON.parse(
  readFileSync(new URL("./rc134.json", import.meta.url), "utf8"),
);

const said = (name: string, more: Record<string, unknown>, files: Record<string, string>) =>
  pluginOf({
    "plugin.json": JSON.stringify({
      format: 1,
      name,
      version: "1.0.0",
      title: name[0].toUpperCase() + name.slice(1),
      where: ["org", "space"],
      ...more,
    }),
    ...files,
  });
/** The two plugins as they were, in this release's words. */
const jobs = said("jobs", {
  skills: ["triage"],
  agents: ["reader"],
  uses: ["helper"],
  workflows: [{ key: "jobs", name: "Jobs", columns: ["To do", "Done"] }],
  routines: [{
    name: "Weekly",
    schedule: { kind: "weekly", days: [1], time: "09:00", timezone: "UTC" },
    agent: "reader",
    text: "Say what's on {{workflow.jobs}}.",
  }],
  prices: [
    {
      name: "done",
      on: "card.updated",
      where: { "doc.workflow": "{{workflow.jobs}}", "doc.column": "done" },
      once: "doc._id",
      price: 5,
    },
    { name: "ai", use: { "tags.agent": { $in: "{{agents}}" } }, price: 0 },
  ],
}, {
  "skills/triage/SKILL.md":
    "---\nname: triage\ndescription: Sorts jobs\n---\n\nPut each on {{workflow.jobs}}.\n",
  "agents/reader.md": "---\nname: Reader\ndescription: Reads jobs\ntools: read_workflow\n---\n\n" +
    "Follow {{skill.triage}}, on {{workflow.jobs}}.\n",
});
const idle = said("idle", {
  skills: ["plan"],
  workflows: [{ key: "plans", name: "Plans", columns: ["To do", "Done"] }],
}, {
  "skills/plan/SKILL.md":
    "---\nname: plan\ndescription: Plans\n---\n\nPlan on {{workflow.plans}}.\n",
});
const more = [
  reading,
  usage,
  defineFeature({
    name: "more",
    resources: {
      plugins: { jobs, idle },
      agents: {
        helper: {
          name: "Helper",
          instructions: "Help.",
          model: "fake/echo",
          default: false,
        },
      },
    },
  }),
];

/** A store as rc.134 left it: an org that was opened before, with what it kept. */
async function kept(open: Open) {
  const rt = await start(open("again"), [], features);
  await rt.call("org.join", { person: "ana" });
  await rt.close();
  const store = await open("again");
  const { epoch } = await store.open();
  await store.transaction(epoch, async (tx) => {
    await tx.delete("sys.upgrades", {}, { many: true });
    await tx.delete("member", {}, { many: true });
    for (const [collection, docs] of Object.entries(KEPT)) {
      await tx.insert(collection, structuredClone(docs));
    }
  });
  await store.close();
}

const call = <R = { update?: { adds: { part: string }[]; asks?: unknown } }>(
  rt: Runtime,
  actor: typeof ana,
  action: string,
  plugin: string,
  space: string,
) => rt.call<R>(action, { plugin, space }, { actor });
const installs = async (rt: Runtime) =>
  Object.fromEntries(
    (await everything(rt, "pluginInstall")).map((doc) => [doc._id, (doc.in as string[]).join()]),
  );
const charged = async (rt: Runtime) =>
  (await everything(rt, "usage")).filter((entry) => entry.price === 5)
    .map((entry) => (entry.tags as { space: string }).space);

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: what rc.134 kept of the whole org's plugins goes on, space by space, and back`, async () => {
    const open = make();
    await kept(open);

    let rt = await start(open("again"), more, features);
    const jobsOf = (space: string) => String(KEPT.board.find((board) => board.in === space)!._id);
    try {
      assertEquals(await installs(rt), {
        "idle@org": "*,*guests",
        "jobs@launch": "launch",
        "jobs@org": "*,*guests,-,-launch,-shop",
        "jobs@shop": "shop",
      });
      // No workflow, routine, agent, skill or price more than there was, and each where it was.
      assertEquals(await counts(rt), {
        agents: 2,
        skills: 2,
        workflows: 2,
        routines: 2,
        installs: 4,
      });
      for (const space of ["launch", "shop"]) {
        assertEquals((await one(rt, "workflow", jobsOf(space)))!.in, [space]);
      }
      assertEquals(
        (await everything(rt, "routine")).map((r) => [String(r.in), !!r.paused]).sort(),
        [["launch", false], ["shop", true]],
      );
      const TEAM = ["assistant", "helper", "reader"];
      for (const space of ["launch", "shop", "plain"]) assertEquals(await here(rt, space), TEAM);
      assertEquals(await here(rt, await spaceOf(rt, bob, "Later")), TEAM, "and new ones");

      // A card that was charged for isn't again; another is, in its space.
      const [before] = KEPT.card.filter((doc) => doc.in === "launch");
      const move = (card: unknown, column: string) =>
        rt.call("card.move", { card, column }, { actor: ana });
      await move(before._id, "to-do");
      await move(before._id, "done");
      const { card } = await rt.call<{ card: string }>("card.create", {
        workflow: jobsOf("shop"),
        title: "Another",
      }, { actor: bob });
      await move(card, "done");
      assertEquals(await charged(rt), ["shop"]);

      // Each space's is its managers' to change; the org's, who runs it.
      assertEquals(
        (await failed(call(rt, bob, "plugin.update", "idle", "shop"))).code,
        "forbidden",
      );
      const shop = await call(rt, bob, "plugin.get", "jobs", "shop");
      assertEquals([shop.update?.adds, shop.update?.asks], [[], undefined]);
      await call(rt, bob, "plugin.update", "jobs", "shop");
      assertEquals((await call(rt, bob, "plugin.get", "jobs", "shop")).update, undefined);

      // The org's brings its workflow as they say so: one, for every other space.
      const org = await call(rt, ana, "plugin.get", "jobs", "*");
      assertEquals([org.update!.adds.map(({ part }) => part), org.update!.asks], [
        ["workflows/jobs", "routines/weekly"],
        undefined,
      ]);
      const { parts } = await call<Install>(rt, ana, "plugin.update", "jobs", "*");
      const made = await one(rt, "workflow", parts.workflows!.jobs);
      assertEquals(made!.in, ["*", "*guests", "-", "-launch", "-shop"]);
      assertEquals((await everything(rt, "agent")).map(({ _id }) => _id).sort(), [
        "helper",
        "reader",
      ]);
      // Its agents find each space's own by its name.
      assertStringIncludes(
        String((await one(rt, "agent", "reader"))!.instructions),
        "on Jobs.",
      );
    } finally {
      await rt.close();
    }

    // Opened again, nothing's left to do; and each is taken away by itself.
    rt = await start(open("again"), more, features);
    try {
      const reader = async () => (await one(rt, "agent", "reader"))?.in;
      await call(rt, ana, "plugin.remove", "jobs", "*");
      assertEquals(await reader(), ["launch", "shop"]);
      assertEquals(await here(rt, "plain"), ["assistant"]);
      await call(rt, bob, "plugin.remove", "jobs", "shop");
      assertEquals(await reader(), ["launch"]);
      assertEquals(
        (await everything(rt, "priceRule")).map(({ _id }) => _id).sort(),
        ["jobs@launch/ai", "jobs@launch/done"],
      );
      await call(rt, ana, "plugin.remove", "jobs", "launch");
      assertEquals(await reader(), undefined);
      assertEquals((await everything(rt, "workflow")).length, 3, "people's work stays");
    } finally {
      await rt.close();
    }
  });
}

test("going back: each install says its one space again, and the org's its team", async () => {
  const open = stores.memory();
  await kept(open);
  const store = await open();
  const rt = await start(store, more, features);
  await rt.close();
  assertEquals((await store.find("pluginInstall", { under: { $exists: true } })).length, 0);
  const { epoch } = await store.open();
  await unshape(store, epoch, plugins.reshapes!);
  const back = await store.find("pluginInstall", {}, { sort: { _id: 1 } }) as Row[];
  const at = (docs: Doc[]) =>
    docs.map(({ _id, space, scope, team, in: list }) => [_id, space, scope, team, list]);
  assertEquals(at(back), at(KEPT.pluginInstall));
  for (const doc of back) {
    const was = KEPT.pluginInstall.find(({ _id }) => _id === doc._id)!;
    const parts = (kept: unknown) => Object.entries(kept as Install["parts"]);
    for (const [kind, its] of parts(was.parts)) {
      assertEquals((doc.parts as Record<string, unknown>)[kind], its, `${doc._id} ${kind}`);
    }
    assert(parts(doc.parts).every(([kind]) => kind !== "workflows"));
  }
});

for (const had of [true, false]) {
  test(`who answers in new spaces is who did, its plugin ${had ? "there" : "given to it now"}`, async () => {
    const open = Object.values(stores)[0]();
    const rt = await start(open("again"), [], features);
    await rt.call("org.join", { person: "ana" });
    await rt.close();
    // As rc.134 kept it: Zoe led the team, and had left Shop.
    const store = await open("again");
    const { epoch } = await store.open();
    const its = { uses: { abe: "abe", zoe: "zoe" } };
    const team = ["zoe", "abe"];
    const seats = KEPT.space.flatMap(({ _id: space }) =>
      team.filter((one) => one !== "zoe" || space !== "shop").map((one): Doc => ({
        _id: `${space}|agent:${one}`,
        member: `agent:${one}`,
        space,
        role: "editor",
      }))
    );
    const before = KEPT.pluginInstall.find((doc) => doc._id === "idle@org")!;
    await store.transaction(epoch, async (tx) => {
      await tx.delete("sys.upgrades", {}, { many: true });
      await tx.insert("space", structuredClone(KEPT.space));
      await tx.insert("member", seats);
      if (had) {
        await tx.insert("pluginInstall", [
          { ...before, _id: "crew@org", plugin: "crew", team, parts: its, hashes: its, said: its },
        ]);
      }
    });
    await store.close();

    const agent = (name: string) => ({
      name,
      instructions: "Help.",
      model: "fake/echo",
      default: false,
    });
    const crewed = defineFeature({
      name: "crewed",
      ...(had ? {} : { upgrades: ["plugin.adopt"] }),
      resources: {
        plugins: { crew: said("crew", { uses: team, answers: "zoe" }, {}) },
        pluginDefaults: { org: "crew" },
        agents: { assistant: agent("Assistant"), zoe: agent("Zoe"), abe: agent("Abe") },
      },
    });
    const now = await start(open("again"), [reading, crewed], features);
    try {
      type Roster = { agents: string[]; default?: string };
      const later = await now.call<Roster>("space.roster", {
        space: await spaceOf(now, ana, "Later"),
      });
      assertEquals([later.agents.toSorted(), later.default], [["abe", "zoe"], "zoe"]);
      assertEquals((await now.call<Roster>("space.roster", { space: "shop" })).agents, ["abe"]);
    } finally {
      await now.close();
    }
  });
}
