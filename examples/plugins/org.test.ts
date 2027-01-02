/**
 * A plugin for several spaces or the whole org, on every store: installed
 * once, with one skill, its agents working in each space, one workflow where
 * each has its own cards, one routine that runs in each, and prices that say
 * whose card it was; who may say who has it, and what goes with it when they
 * do; another version, and taking it away; and a new org that starts with one.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { type Actor, defineFeature, type Feature, type Runtime } from "../../runtime/mod.ts";
import { test } from "../../testing/mod.ts";
import type { Install, Listed, Plugin } from "../../packages/plugins/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { join } from "../../features/spaces/tests/join.ts";
import { features } from "./app.ts";
import {
  ana,
  at,
  bob,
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
  reading,
  remove,
  second,
  spaceOf,
  start,
  stopping,
  stores,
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
const WHOLE = { agents: 3, skills: 1, workflows: 1, routines: 1, installs: 1 };
/** Who sees each part of the one install there is, once each. */
const lists = async (rt: Runtime) => {
  const all = await Promise.all(
    ["pluginInstall", "agent", "skill", "workflow", "routine"].map((of) => everything(rt, of)),
  );
  return [...new Set(all.flat().map((doc) => (doc.in as string[]).join()))];
};
const see = (rt: Runtime, id: string, list: string[], by = ana, on = "pluginInstall") =>
  rt.call("seen.set", { on, id, in: list }, { actor: by });

for (const [store, make] of Object.entries(stores)) {
  test(`${store}: for the whole org: once, its parts for every space, new ones too`, async () => {
    const rt = await at(make(), one1, "last", all);
    try {
      const { launch, shop } = await org(rt);
      await rt.call("org.join", { person: "gus", role: "guest" });
      const gus: Actor = { kind: "person", id: "gus" };
      for (const by of [bob, cy, gus]) {
        assertEquals((await failed(install(rt, ORG, {}, by))).code, "forbidden");
      }
      const { parts, state, install: id } = await install(rt, ORG);
      assertEquals([id, state, Object.keys(parts).sort()], [
        "reviews@org",
        "installed",
        ["agents", "prices", "routines", "skills", "uses", "workflows"],
      ]);
      // The app's agent has a document from when it's said where it works.
      assertEquals(await counts(rt), WHOLE);
      const later = await spaceOf(rt, bob, "Later");
      for (const space of [launch, shop, later]) assertEquals(await here(rt, space), TEAM);

      // The same skill and workflow for two spaces' agents; someone from outside reads none.
      const agent = { kind: "agent", id: "reader" };
      const contact: Actor = { kind: "contact", id: "c1" };
      const reads = async (actor: Actor) => [
        ...(await mine(rt, "skill", actor)).map(({ _id }) => _id),
        ...(await mine(rt, "workflow", actor)).map(({ _id }) => _id),
      ];
      const both = [parts.skills!.triage, parts.workflows!.jobs];
      for (const actor of [{ ...agent, for: ana, in: launch }, { ...agent, for: bob, in: shop }]) {
        assertEquals(await reads(actor), both);
      }
      for (const actor of [contact, { ...agent, for: contact, in: shop }, cy, gus]) {
        assertEquals(await reads(actor), []);
      }
      // They find it by its name: a space that's left out may have another by it.
      const reader = String((await one(rt, "agent", "reader"))!.instructions);
      assertStringIncludes(reader, "workflow\nReviews for each");
      const [routine] = await everything(rt, "routine");
      assertStringIncludes(String(routine.text), `the workflow ${parts.workflows!.jobs}.`);
      assertEquals([routine.agent, routine.by, !!routine.paused], ["reader", "ana", true]);

      // What its agents use is its price, in any space; what's charged for a card is that space's.
      const rules = await everything(rt, "priceRule");
      assertEquals(
        rules.map(({ _id, space, spaceIn, use }) => [_id, space, spaceIn, use]).sort(),
        [
          ["reviews@org/ai", undefined, "doc.own", {
            $and: [{ "tags.agent": { $in: ["reader", "checker"] } }, {}],
          }],
          ["reviews@org/done", undefined, "doc.own", undefined],
        ],
      );

      // Each space has it, and who manages one reads it but doesn't change it.
      const listed = async (space: string, actor = bob) =>
        (await rt.call<{ plugins: Listed[] }>("plugin.list", { space }, { actor })).plugins
          .map((l) => [l.state, l.in]);
      for (const space of [shop, later, ORG]) {
        assertEquals(await listed(space), [["installed", [ORG]]]);
      }
      const shown = await get(rt, shop, bob);
      assertEquals([shown.manage, shown.answers], [false, { id: "reader", name: "Reader" }]);
      assertEquals((await get(rt, ORG)).manage, true);
      for (const work of [update, remove]) {
        assertEquals((await failed(work(rt, shop, {}, bob))).code, "forbidden");
      }
      assertStringIncludes(
        (await failed(install(rt, shop, {}, bob))).message,
        "“Reviews” is installed for all spaces already",
      );
      assertEquals((await mine(rt, "pluginInstall", bob)).map((r) => r._id), ["reviews@org"]);
      assertEquals(await mine(rt, "pluginInstall", cy), []);
      assertEquals(await mine(rt, "pluginInstall", gus), []);

      // Taken away, the workflow and its cards stay, for it to come back to.
      const kept = (await rt.call<{ card: string }>("card.create", {
        workflow: parts.workflows!.jobs,
        in: [shop],
        title: "A review",
      }, { actor: bob })).card;
      await remove(rt, ORG);
      assertEquals(await counts(rt), { ...WHOLE, agents: 1, skills: 0, routines: 0 });
      assertEquals(await everything(rt, "priceRule"), []);
      assertEquals(await here(rt, shop), ["assistant"]);
      assertEquals((await one(rt, "card", kept))!.workflow, parts.workflows!.jobs);
      const back = await install(rt, ORG);
      assertEquals([back.install, back.parts.workflows], [id, parts.workflows]);
    } finally {
      await rt.close();
    }
  });

  test(`${store}: who has it: several spaces, more, fewer, and what goes with it`, async () => {
    const rt = await at(make(), one1, "last", all);
    try {
      const { launch, shop } = await org(rt);
      const attic = await spaceOf(rt, ana, "Attic");
      assertEquals((await failed(install(rt, [launch, shop] as never, {}, bob))).code, "forbidden");
      const { parts, install: id } = await install(rt, [launch, attic] as never);
      const workflow = parts.workflows!.jobs;
      assertEquals(await lists(rt), [[attic, launch].sort().join()]);
      assertEquals(await here(rt, shop), ["assistant"]);
      const reader = String((await one(rt, "agent", "reader"))!.instructions);
      assertStringIncludes(reader, `workflow\n${workflow} for each`);
      const kept = (await rt.call<{ card: string }>("card.create", {
        workflow,
        in: [launch],
        title: "A review",
      }, { actor: ana })).card;

      // Only who manages every space of it, before and after.
      assertEquals((await failed(see(rt, id, [launch, shop], bob))).code, "not_found");
      await see(rt, id, [launch, shop]);
      assertEquals(await lists(rt), [[launch, shop].sort().join()]);
      assertEquals([await here(rt, attic), await here(rt, shop)], [["assistant"], TEAM]);
      const use = async () =>
        (await everything(rt, "priceRule")).filter((rule) => rule.use)
          .map((rule) => (rule.use as { $and: unknown[] }).$and[1]);
      assertEquals(await use(), [{
        $or: [
          { "tags.space": { $in: [launch, shop].sort() } },
          { "tags.space": { $regex: "^thread:" } },
        ],
      }]);

      // A space has it once; another has one of its own.
      assertStringIncludes(
        (await failed(install(rt, shop, {}, bob))).message,
        "“Reviews” is installed in Shop already",
      );
      const own = await install(rt, attic);
      assert(own.install !== id);
      assertStringIncludes(
        (await failed(see(rt, id, [ORG]))).message,
        "“Reviews” is installed in Attic already",
      );
      await see(rt, id, [ORG, "-", `-${attic}`]);
      assertEquals(await use(), [
        { "tags.space": { $nin: [attic] } },
        { "tags.space": attic },
      ]);
      assertEquals(await here(rt, attic), ["assistant", "checker-2", "helper", "reader-2"]);
      await remove(rt, attic);
      assertEquals(await here(rt, attic), ["assistant"]);

      // One given who sees it by itself keeps that; the rest goes with the plugin.
      await see(rt, parts.skills!.triage, [shop], ana, "skill");
      await see(rt, id, [launch, attic]);
      assertEquals((await one(rt, "skill", parts.skills!.triage))!.in, [shop]);
      assertEquals(
        (await one(rt, "workflow", workflow))!.in,
        [attic, launch].sort(),
      );
      // Who manages one space takes it off theirs alone.
      await see(rt, id, [launch, shop]);
      await see(rt, id, [launch], bob);
      assertEquals([await here(rt, launch), await here(rt, shop)], [TEAM, ["assistant"]]);
      assertEquals((await get(rt, shop, bob)).state, "offered");
      assertEquals((await one(rt, "card", kept))!.in, [launch]);
      // By itself again, its prices say so as when it was made there.
      assertEquals(await use(), [{ "tags.space": launch }]);
      const [rule] = (await everything(rt, "priceRule")).filter((each) => !each.use);
      assertEquals([rule.space, rule.spaceIn], [launch, undefined]);
      assertEquals((await get(rt, launch)).update, undefined);
    } finally {
      await rt.close();
    }
  });

  test(`${store}: another version, for every space at once`, async () => {
    const open = make();
    const old = await at(open, one1, undefined, all);
    const { launch, shop } = await org(old);
    // By hand, before the plugin: it stays there after it.
    await see(old, "helper", [launch], ana, "agent");
    const { parts } = await install(old, ORG);
    const [routine] = await everything(old, "routine");
    await old.call("routine.update", { routine: routine._id, text: "My way." }, { actor: ana });
    await old.close();

    const rt = await at(open, two2, "last", all);
    try {
      const { update: more } = await get(rt, ORG);
      const names = (list: { part: string }[]) => list.map(({ part }) => part).sort();
      assertEquals([names(more!.adds), names(more!.changes), names(more!.drops)], [
        ["agents/writer"],
        ["agents/reader", "skills/triage", "workflows/jobs"],
        ["agents/checker"],
      ]);
      assertEquals(names(more!.keeps), ["routines/weekly-summary"]);
      assertEquals((await get(rt, shop, bob)).update, undefined, "who runs the org brings it");
      await update(rt, ORG);
      for (const space of [launch, shop]) {
        assertEquals(await here(rt, space), ["assistant", "helper", "reader", "writer"]);
      }
      assertEquals(columnsOf(await one(rt, "workflow", parts.workflows!.jobs)).length, 6);
      assertEquals((await everything(rt, "routine")).map(({ text }) => text), ["My way."]);
      await remove(rt, ORG);
      assertEquals([await here(rt, launch), await here(rt, shop)], [
        ["assistant", "helper"],
        ["assistant"],
      ]);
      assertEquals(await installs(rt), ["reviews@org removed"]);
    } finally {
      await rt.close();
    }
  });
}

test("for the whole org, stopped anywhere, nothing changed, and it goes on when asked again", async () => {
  const work = {
    install: (rt: Runtime) => install(rt, ORG),
    show: (rt: Runtime) => see(rt, "reviews@org", [ORG, "*guests"]),
    update: (rt: Runtime) => update(rt, ORG),
    remove: (rt: Runtime) => remove(rt, ORG),
  };
  for (const [name, run] of Object.entries(work)) {
    let steps = 0;
    for (let n = 1; !steps; n++) {
      const [open, stop] = [stores.memory(), { at: 0 }];
      const old = await at(open, one1, undefined, all);
      await org(old);
      if (name !== "install") await install(old, ORG);
      await old.close();
      const rt = await at(stopping(open, stop), name === "update" ? two2 : one1, "last", all);
      try {
        const before = await everyPart(rt);
        stop.at = n;
        const error = await run(rt).then(() => undefined, (e: Error) => e);
        stop.at = 0;
        if (!error) steps = n - 1;
        else assertEquals(await everyPart(rt), before, `${name}, stopped at ${n}`);
      } finally {
        await rt.close();
      }
    }
    assert(steps > 5, `${name}: stopped at each of ${steps} writes`);
  }
});

test("a new org starts with one of its own agents, and its routine once someone who runs it is there", async () => {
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
    assertEquals(await counts(rt), { ...WHOLE, routines: 0 });
    const launch = await spaceOf(rt, bob);
    await rt.idle();
    assertEquals((await everything(rt, "routine")).length, 0, "he doesn't run the org");
    await rt.call("org.join", { person: "ana", role: "owner" });
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    await until(async () => (await everything(rt, "routine")).length === 1);
    const [routine] = await everything(rt, "routine");
    assertEquals([routine.in, routine.by, !!routine.paused], [[ORG, "*guests"], "ana", false]);
    for (const at of [space, launch]) assertEquals(await here(rt, at), TEAM);
    const roster = await rt.call<{ default?: string }>("space.roster", { space: launch });
    assertEquals(roster.default, "reader", "who the plugin says to talk to first");
  } finally {
    await rt.close();
  }
});

test("in a Personal space it's its person's, like any other of theirs", async () => {
  const rt = await at(stores.memory(), one1, "last", all);
  try {
    const { launch } = await org(rt);
    await rt.call("org.join", { person: "cy", role: "member" });
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: bob });
    assertEquals((await failed(install(rt, space, {}, cy))).code, "not_found");
    const { install: id } = await install(rt, space, {}, bob);
    assertEquals(await here(rt, space), TEAM);
    assertEquals(await lists(rt), [space]);
    // What others have too isn't kept there.
    assertEquals((await failed(see(rt, id, [space, launch], bob))).code, "invalid");
    assertEquals(
      (await rt.call<{ plugins: Listed[] }>("plugin.list", { space: ORG }, {
        actor: bob,
      })).plugins.map((one) => one.in),
      [undefined],
    );
  } finally {
    await rt.close();
  }
});

test("who reads an install: whoever is in a space that has it, and whose work is there", async () => {
  const rt = await at(stores.memory(), one1, "last", all);
  try {
    const { launch, shop } = await org(rt);
    const attic = await spaceOf(rt, ana, "Attic");
    for (const person of ["eve", "gus"]) {
      await rt.call("org.join", { person, role: person === "gus" ? "guest" : "member" });
    }
    const gus: Actor = { kind: "person", id: "gus" };
    const eve: Actor = { kind: "person", id: "eve" };
    await join(rt, launch, gus, "editor", ana);
    await join(rt, launch, eve, "viewer", ana);
    const { install: some } = await install(rt, [launch, shop] as never);
    const { install: own } = await install(rt, attic);
    const reads = async (actor: Actor) =>
      (await mine(rt, "pluginInstall", actor))
        .map(({ _id }) => _id === own ? "attic" : "some").sort().join();
    const north = (who: Actor, space: string): Actor => ({
      kind: "agent",
      id: "assistant",
      for: who,
      in: space,
    });
    // One from outside reads what its space has of its own, and nothing all spaces have.
    const outside = { ...north(ana, launch), outside: { integrations: [] } };
    for (
      const [actor, seen] of [
        [ana, "attic,some"],
        [bob, "some"],
        [eve, "some"],
        [gus, "some"],
        [cy, ""],
        [{ kind: "contact", id: "c1" }, ""],
        [north(ana, launch), "some"],
        [north(ana, attic), "attic"],
        [north(bob, shop), "some"],
        [north(gus, launch), "some"],
        [north({ kind: "contact", id: "c1" }, launch), ""],
        [outside, "some"],
      ] as [Actor, string][]
    ) assertEquals(await reads(actor), seen, JSON.stringify(actor));
    // For all spaces: everyone in the org, and its guests once it's for them.
    await remove(rt, attic);
    await see(rt, some, [ORG]);
    for (
      const [actor, seen] of [[cy, ""], [eve, "some"], [gus, ""], [outside, ""]] as [
        Actor,
        string,
      ][]
    ) {
      assertEquals(await reads(actor), seen, actor.id);
    }
    await see(rt, some, [ORG, "*guests"]);
    assertEquals(await reads(gus), "some");
    for (
      const [by, code] of [[bob, "forbidden"], [eve, "forbidden"], [gus, "forbidden"]] as const
    ) {
      assertEquals((await failed(see(rt, some, [launch], by))).code, code);
    }
  } finally {
    await rt.close();
  }
});
