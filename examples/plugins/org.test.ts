/**
 * A plugin the whole org has, on every store: its skills kept once and read
 * in every space, its agents working in each and in new ones, and a workflow,
 * routines and prices of its own in each space that turns it on; another
 * version, and taking it away, for all of them at once; one put away in the
 * meantime; and either one, stopped anywhere, leaves no space half changed.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { type Actor, defineFeature, type Feature, type Runtime } from "../../runtime/mod.ts";
import { test } from "../../testing/mod.ts";
import type { Install, Listed, Plugin } from "../../packages/plugins/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { features } from "./app.ts";
import {
  ana,
  at,
  bob,
  card,
  columnsOf,
  counts,
  cy,
  everyPart,
  everything,
  failed,
  first,
  get,
  here,
  install,
  mine,
  offering,
  one,
  type Open,
  reading,
  remove,
  second,
  spaceOf,
  start,
  stopping,
  stores,
  textOf,
  update,
  withdrawn,
} from "./harness.ts";
import { pluginOf } from "../../packages/plugins/mod.ts";

const ORG = "*";

/** A version of the example's for the whole org, which also uses an agent of the app's. */
const forAll = ({ files, manifest }: Plugin): Plugin =>
  pluginOf({
    ...files,
    "plugin.json": JSON.stringify({ ...manifest, where: ["org", "space"], uses: ["helper"] }),
  });
const [one1, two2] = [forAll(first), forAll(second)];

const helper = defineFeature({
  name: "helper",
  resources: {
    agents: { helper: { name: "Helper", instructions: "Help.", model: "fake/echo" } },
  },
});
const all = [...features, helper];

/** An org `ana` runs and `bob` is in, each with a space, where the example's helper isn't yet. */
async function org(rt: Runtime) {
  await rt.call("org.join", { person: "ana", role: "owner" });
  await rt.call("org.join", { person: "bob", role: "member" });
  return { launch: await spaceOf(rt, ana), shop: await spaceOf(rt, bob, "Shop") };
}
const installs = async (rt: Runtime) =>
  (await everything(rt, "pluginInstall") as unknown as Install[]).map(({ _id, state }) =>
    `${_id} ${state}`
  ).sort();
const TEAM = ["assistant", "checker", "helper", "reader"];

for (const [store, make] of Object.entries(stores)) {
  test(`${store}: the whole org's: one skill, agents in every space, a workflow where it's turned on`, async () => {
    const rt = await at(make(), one1, "last", all);
    try {
      const { launch, shop } = await org(rt);
      assertEquals((await failed(install(rt, ORG, {}, bob))).code, "forbidden");
      assertEquals((await failed(install(rt, ORG, {}, cy))).code, "forbidden");
      const { parts, state } = await install(rt, ORG);
      assertEquals([state, Object.keys(parts).sort()], ["installed", ["agents", "skills", "uses"]]);
      const once = { agents: 2, skills: 1, workflows: 0, routines: 0, installs: 1 };
      assertEquals(await counts(rt), once);
      assertEquals(await everything(rt, "priceRule"), []);
      const later = await spaceOf(rt, bob, "Later");
      for (const space of [launch, shop, later]) assertEquals(await here(rt, space), TEAM);

      // The same skill for the agents of two spaces; someone from outside reads none.
      const agent = { kind: "agent", id: "reader" };
      const contact: Actor = { kind: "contact", id: "c1" };
      const skills = async (actor: Actor) => (await mine(rt, "skill", actor)).map(({ _id }) => _id);
      for (const actor of [{ ...agent, for: ana, in: launch }, { ...agent, for: bob, in: shop }]) {
        assertEquals(await skills(actor), [parts.skills!.triage]);
      }
      for (const actor of [contact, { ...agent, for: contact, in: shop }, cy]) {
        assertEquals(await skills(actor), []);
      }
      // Each space has a workflow of its own, which they find by its name.
      const reader = String((await one(rt, "agent", "reader"))!.instructions);
      assertStringIncludes(reader, "workflow\nReviews for each");

      // In a space it waits to be turned on, by those who manage it.
      const listed = async (space: string, actor = bob) =>
        (await rt.call<{ plugins: Listed[] }>("plugin.list", { space }, { actor })).plugins
          .map((l) => [l.state, l.everywhere]);
      assertEquals(await listed(shop), [["offered", true]]);
      const offered = await get(rt, shop, bob);
      assertEquals([offered.manage, offered.problems], [true, []]);
      assertEquals(offered.adds.agents.map(({ id }) => id), ["reader", "checker"]);
      const on = await install(rt, shop, {}, bob);
      assertEquals(Object.keys(on.parts).sort(), ["prices", "routines", "workflows"]);
      assertEquals(await counts(rt), { ...once, workflows: 1, routines: 1, installs: 2 });
      const [workflow] = await everything(rt, "workflow");
      assertEquals([workflow._id, workflow.in, workflow.by], [
        on.parts.workflows!.jobs,
        shop,
        "person:bob",
      ]);
      const rules = await everything(rt, "priceRule");
      assertEquals(rules.map(({ _id }) => _id).sort(), [
        `reviews@${shop}/ai`,
        `reviews@${shop}/done`,
      ]);
      assertEquals(rules.find(({ _id }) => _id.endsWith("/ai"))!.use, {
        $and: [{ "tags.agent": { $in: ["reader", "checker"] } }, { "tags.space": shop }],
      }, "its agents' work, where the plugin is on");
      const [routine] = await everything(rt, "routine");
      assertEquals([routine.in, routine.agent, routine.by], [[shop], "reader", "bob"]);
      assertEquals((await get(rt, shop, bob)).answers, { id: "reader", name: "Reader" });
      assertEquals(await listed(shop), [["installed", true]]);
      assertEquals(await listed(launch, ana), [["offered", true]]);
      // Who works there sees both records, as they change; someone from outside, none.
      const records = async (actor: Actor) =>
        (await mine(rt, "pluginInstall", actor)).map(({ _id }) => _id).sort();
      assertEquals(await records(bob), [`reviews@${shop}`, "reviews@org"].sort());
      assertEquals(await records(cy), []);
      const whole = await get(rt, ORG);
      assertEquals([whole.state, whole.manage, whole.spaces], ["installed", true, ["Shop"]]);

      // Turned off there, the rest of the org keeps it.
      const kept = await rt.call<{ card: string }>("card.create", {
        workflow: workflow._id,
        title: "A review",
      }, { actor: bob });
      await remove(rt, shop, {}, bob);
      assertEquals(await counts(rt), { ...once, workflows: 1, installs: 2 });
      assertEquals(await everything(rt, "priceRule"), []);
      assertEquals(await here(rt, shop), TEAM);
      assertEquals((await one(rt, "card", kept.card))!.workflow, workflow._id);
      assertEquals((await install(rt, shop, {}, bob)).parts.workflows!.jobs, workflow._id);
    } finally {
      await rt.close();
    }
  });

  test(`${store}: another version, and taking it away, for every space that has it`, async () => {
    const open = make();
    const old = await at(open, one1, undefined, all);
    const { launch, shop } = await org(old);
    const attic = await spaceOf(old, bob, "Attic");
    // By hand, before the plugin: it stays there after it.
    await old.call("member.set", {
      space: launch,
      member: { kind: "agent", id: "helper" },
      role: "editor",
    }, { actor: ana });
    const { parts } = await install(old, ORG);
    const workflows: string[] = [];
    for (const [space, by] of [[launch, ana], [shop, bob], [attic, bob]] as const) {
      workflows.push((await install(old, space, {}, by)).parts.workflows!.jobs);
    }
    const kept = await card(old, workflows[0]);
    const [routine] = (await everything(old, "routine")).filter((r) =>
      (r.in as string[])[0] === shop
    );
    await old.call("routine.update", { routine: routine._id, text: "My way." }, { actor: bob });
    await old.call("space.archive", { space: attic, archived: true }, { actor: bob });
    await old.close();

    const rt = await at(open, two2, "last", all);
    try {
      const { update: more, spaces } = await get(rt, ORG);
      assertEquals(spaces, ["Attic", "Launch", "Shop"]);
      const names = (list: { part: string }[]) => list.map(({ part }) => part).sort();
      assertEquals(names(more!.adds), ["agents/writer"]);
      assertEquals(names(more!.changes), [
        "agents/reader",
        "routines/weekly-summary",
        "skills/triage",
        "workflows/jobs",
      ]);
      assertEquals([names(more!.drops), names(more!.keeps)], [
        ["agents/checker"],
        ["routines/weekly-summary"],
      ]);
      assertEquals((await get(rt, shop, bob)).update, undefined, "the org's to have first");
      const alone = await failed(update(rt, shop, {}, bob));
      assertStringIncludes(alone.message, "Those who run the org update “Reviews”");
      assertEquals((await failed(update(rt, ORG, {}, bob))).code, "forbidden");

      await update(rt, ORG);
      assertEquals(await here(rt, shop), ["assistant", "helper", "reader", "writer"]);
      assertStringIncludes(await textOf(rt, parts.skills!.triage), "Sort by date.");
      const columns = async (workflow: string) =>
        columnsOf(await one(rt, "workflow", workflow)).length;
      assertEquals(await Promise.all(workflows.map(columns)), [6, 6, 4]);
      const texts = async () =>
        Object.fromEntries((await everything(rt, "routine")).map((r) => [String(r.in), r.text]));
      assertEquals((await texts())[launch], `Say what changed, from ${workflows[0]}.`);
      assertEquals((await texts())[shop], "My way.");
      assertEquals((await get(rt, shop, bob)).offers.map(({ part }) => part), [
        "routines/weekly-summary",
      ]);
      // The one that was put away has it once it's back, from those who manage it.
      await rt.call("space.archive", { space: attic, archived: false }, { actor: bob });
      assertEquals((await get(rt, attic, bob)).update!.version, "1.1.0");
      assertEquals((await update(rt, attic, {}, bob)).version, "1.1.0");
      assertEquals(await columns(workflows[2]), 6);

      await rt.call("space.archive", { space: attic, archived: true }, { actor: bob });
      assertEquals((await failed(remove(rt, ORG, {}, bob))).code, "forbidden");
      await remove(rt, ORG);
      assertEquals(await everything(rt, "priceRule"), [], "nowhere, the one put away neither");
      assertEquals(await everything(rt, "agent"), []);
      assertEquals(await everything(rt, "skill"), []);
      assertEquals((await everything(rt, "workflow")).length, 3);
      assertEquals((await one(rt, "card", kept))!.workflow, workflows[0]);
      assertEquals(await here(rt, launch), ["assistant", "helper"]);
      assertEquals(await here(rt, shop), ["assistant"]);
      assertEquals(await here(rt, await spaceOf(rt, bob, "Latest")), ["assistant"]);
      assertEquals(
        await installs(rt),
        [
          `reviews@${attic} installed`,
          `reviews@${launch} removed`,
          `reviews@${shop} removed`,
          "reviews@org removed",
        ].sort(),
      );
      await rt.call("space.archive", { space: attic, archived: false }, { actor: bob });
      await remove(rt, attic, {}, bob);
      assertEquals(await everything(rt, "routine"), []);
      // Again, by itself this time: it finds the workflow.
      assertEquals((await install(rt, shop, {}, bob)).parts.workflows!.jobs, workflows[1]);
      const refused = await failed(install(rt, ORG));
      assertStringIncludes(
        refused.message,
        "is installed by itself in Shop: remove it there first",
      );
    } finally {
      await rt.close();
    }
  });
}

test("an agent the org took off, then dropped its changes to, isn't back where nothing brings it", async () => {
  const rt = await start(stores.memory()(), [reading, usage, withdrawn, offering(one1)], all);
  try {
    const { launch } = await org(rt);
    const drop = () => rt.call("agent.reset", { agent: "helper" }, { actor: ana });
    await install(rt, ORG);
    await rt.call("agent.delete", { agent: "helper" }, { actor: ana });
    assertEquals((await here(rt, launch)).includes("helper"), false);
    await drop();
    assertEquals(await here(rt, launch), TEAM, "the plugin still brings it");
    await rt.call("agent.delete", { agent: "helper" }, { actor: ana });
    await remove(rt, ORG);
    await drop();
    assertEquals(await here(rt, launch), ["assistant"]);
  } finally {
    await rt.close();
  }
});

/** Every part an install's record names is there, and each one there is named: none is half made. */
async function noneHalfMade(rt: Runtime, said: string) {
  const on = (await everything(rt, "pluginInstall") as unknown as Install[])
    .filter(({ state }) => state === "installed");
  for (const kind of ["agent", "skill", "routine", "priceRule"]) {
    const field = kind === "priceRule" ? "prices" : `${kind}s` as "agents";
    assertEquals(
      (await everything(rt, kind)).map(({ _id }) => _id).sort(),
      on.flatMap(({ parts }) => Object.values(parts[field] ?? {})).sort(),
      `${said}: ${kind}`,
    );
  }
  // Each space's routine is of the version its record says.
  for (const { in: seen, text } of await everything(rt, "routine")) {
    const { version } = on.find((one) => one.space === (seen as string[])[0])!;
    assertEquals(String(text).startsWith("Say what changed"), version === "1.1.0", said);
  }
}

test("the whole org's, stopped anywhere, leaves no space half changed, and goes on when asked again", async () => {
  const whole = { agents: 2, skills: 1, workflows: 2, routines: 2, installs: 3 };
  const work = {
    install: {
      run: (rt: Runtime) => install(rt, ORG),
      left: { ...whole, workflows: 0, routines: 0, installs: 1 },
      team: TEAM,
    },
    update: {
      run: (rt: Runtime) => update(rt, ORG),
      left: whole,
      team: ["assistant", "helper", "reader", "writer"],
    },
    remove: {
      run: (rt: Runtime) => remove(rt, ORG),
      left: { ...whole, agents: 0, skills: 0, routines: 0 },
      team: ["assistant"],
    },
  };
  for (const [name, { run, left, team }] of Object.entries(work)) {
    let steps = 0;
    for (let n = 1; !steps; n++) {
      const [open, stop] = [stores.memory(), { at: 0 }];
      const old = await at(open, one1, undefined, all);
      const { launch, shop } = await org(old);
      if (name !== "install") {
        await install(old, ORG);
        await install(old, launch);
        await install(old, shop, {}, bob);
      }
      const before = await everyPart(old);
      await old.close();
      const rt = await at(stopping(open, stop), name === "update" ? two2 : one1, "last", all);
      try {
        stop.at = n;
        const error = await run(rt).then(() => undefined, (e: Error) => e);
        stop.at = 0;
        if (error) {
          await noneHalfMade(rt, `${name}, stopped at ${n}`);
          if (name === "install") assertEquals(await everyPart(rt), before, `stopped at ${n}`);
          await run(rt);
        } else steps = n - 1;
        assertEquals(await counts(rt), left, `${name}, stopped at ${n}`);
        for (const space of [launch, shop]) assertEquals(await here(rt, space), team, name);
        for (const { _id, version } of await everything(rt, "pluginInstall")) {
          if (name === "update") assertEquals(version, "1.1.0", _id);
        }
      } finally {
        await rt.close();
      }
    }
    assert(steps > 6, `${name}: stopped at each of ${steps} writes`);
  }
});

test("a new org starts with one of its own agents, and its workflow in the first space there is", async () => {
  const starts = defineFeature({
    name: "starts",
    resources: { pluginDefaults: { org: "reviews" } },
  });
  const more = [reading, usage, withdrawn, offering(one1), starts];
  const rt = await start(stores.memory()(), more, all as Feature[]);
  const until = async (is: () => Promise<boolean>) => {
    for (let i = 0; i < 200 && !await is(); i++) await new Promise((r) => setTimeout(r, 25));
    assert(await is(), "in time");
  };
  try {
    await until(async () => (await installs(rt)).includes("reviews@org installed"));
    assertEquals(await counts(rt), {
      agents: 2,
      skills: 1,
      workflows: 0,
      routines: 0,
      installs: 1,
    });
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    assertEquals(await here(rt, space), TEAM);
    await until(async () => (await installs(rt)).includes(`reviews@${space} installed`));
    const [workflow] = await everything(rt, "workflow");
    assertEquals([workflow.in, workflow.by], [space, "person:ana"]);
  } finally {
    await rt.close();
  }
});

test("a Personal space is one like any other: turned on there, it changes and goes with the org's", async () => {
  const open = stores.memory();
  const old = await at(open, one1, undefined, all);
  await org(old);
  await old.call("org.join", { person: "cy", role: "member" });
  const { space } = await old.call<{ space: string }>("space.personal", {}, { actor: bob });
  await install(old, ORG);
  assertEquals(await here(old, space), TEAM);
  assertEquals(await everything(old, "workflow"), [], "nothing until it's turned on");
  assertEquals((await failed(install(old, space, {}, cy))).code, "not_found");
  await install(old, space, {}, bob);
  await old.close();
  const rt = await at(open, two2, "last", all);
  try {
    await update(rt, ORG);
    const [workflow] = await everything(rt, "workflow");
    assertEquals([workflow.in, columnsOf(workflow).length], [space, 6]);
    await remove(rt, ORG);
    assertEquals(await everything(rt, "priceRule"), []);
    assertEquals(await everything(rt, "routine"), []);
    assertEquals((await everything(rt, "workflow")).length, 1);
    assertEquals(await here(rt, space), ["assistant"]);
  } finally {
    await rt.close();
  }
});
