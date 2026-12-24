/**
 * A plugin the whole org has, on every store: its skills kept once and read
 * in every space, its agents working in each and in new ones, and a board,
 * routines and prices of its own in each space that turns it on; another
 * version, and taking it away, for all of them at once; one put away in the
 * meantime; and either one, stopped anywhere, goes on from there.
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
  test(`${store}: the whole org's: one skill, agents in every space, a board where it's turned on`, async () => {
    const rt = await at(make(), one1, "last", all);
    try {
      const { launch, shop } = await org(rt);
      assertEquals((await failed(install(rt, ORG, {}, bob))).code, "forbidden");
      assertEquals((await failed(install(rt, ORG, {}, cy))).code, "forbidden");
      const { parts, state } = await install(rt, ORG);
      assertEquals([state, Object.keys(parts).sort()], ["installed", ["agents", "skills", "uses"]]);
      const once = { agents: 2, skills: 1, boards: 0, routines: 0, installs: 1 };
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
      // Each space has a board of its own, which they find by its name.
      const reader = String((await one(rt, "agent", "reader"))!.instructions);
      assertStringIncludes(reader, "board\nReviews for each");

      // In a space it waits to be turned on, by those who manage it.
      const listed = async (space: string, actor = bob) =>
        (await rt.call<{ plugins: Listed[] }>("plugin.list", { space }, { actor })).plugins
          .map((l) => [l.state, l.everywhere]);
      assertEquals(await listed(shop), [["offered", true]]);
      const offered = await get(rt, shop, bob);
      assertEquals([offered.manage, offered.parts, offered.problems], [true, 4, []]);
      assertEquals(offered.adds.agents.map(({ id }) => id), ["reader", "checker"]);
      const on = await install(rt, shop, {}, bob);
      assertEquals(Object.keys(on.parts).sort(), ["boards", "prices", "routines"]);
      assertEquals(await counts(rt), { ...once, boards: 1, routines: 1, installs: 2 });
      const [board] = await everything(rt, "board");
      assertEquals([board._id, board.in, board.by], [on.parts.boards!.jobs, shop, "person:bob"]);
      const rules = await everything(rt, "priceRule");
      assertEquals(rules.map(({ _id }) => _id).sort(), [
        `reviews@${shop}/ai`,
        `reviews@${shop}/done`,
      ]);
      assertEquals(rules.find(({ _id }) => _id.endsWith("/ai"))!.use, {
        $and: [{ "tags.agent": { $in: ["reader", "checker"] } }, { "tags.space": shop }],
      }, "its agents' work, where the plugin is on");
      const [routine] = await everything(rt, "routine");
      assertEquals([routine.in, routine.agent, routine.by], [shop, "reader", "bob"]);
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
        board: board._id,
        title: "A review",
      }, { actor: bob });
      await remove(rt, shop, {}, bob);
      assertEquals(await counts(rt), { ...once, boards: 1, installs: 2 });
      assertEquals(await everything(rt, "priceRule"), []);
      assertEquals(await here(rt, shop), TEAM);
      assertEquals((await one(rt, "card", kept.card))!.board, board._id);
      assertEquals((await install(rt, shop, {}, bob)).parts.boards!.jobs, board._id);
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
    const boards: string[] = [];
    for (const [space, by] of [[launch, ana], [shop, bob], [attic, bob]] as const) {
      boards.push((await install(old, space, {}, by)).parts.boards!.jobs);
    }
    const kept = await card(old, boards[0]);
    const [routine] = (await everything(old, "routine")).filter((r) => r.in === shop);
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
        "boards/jobs",
        "routines/weekly-summary",
        "skills/triage",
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
      const columns = async (board: string) => columnsOf(await one(rt, "board", board)).length;
      assertEquals(await Promise.all(boards.map(columns)), [6, 6, 4]);
      const texts = async () =>
        Object.fromEntries((await everything(rt, "routine")).map((r) => [String(r.in), r.text]));
      assertEquals((await texts())[launch], `Say what changed, from ${boards[0]}.`);
      assertEquals((await texts())[shop], "My way.");
      assertEquals((await get(rt, shop, bob)).offers.map(({ part }) => part), [
        "routines/weekly-summary",
      ]);
      // The one that was put away has it once it's back, from those who manage it.
      await rt.call("space.archive", { space: attic, archived: false }, { actor: bob });
      assertEquals((await get(rt, attic, bob)).update!.version, "1.1.0");
      assertEquals((await update(rt, attic, {}, bob)).version, "1.1.0");
      assertEquals(await columns(boards[2]), 6);

      await rt.call("space.archive", { space: attic, archived: true }, { actor: bob });
      assertEquals((await failed(remove(rt, ORG, {}, bob))).code, "forbidden");
      await remove(rt, ORG);
      assertEquals(await everything(rt, "priceRule"), [], "nowhere, the one put away neither");
      assertEquals(await everything(rt, "agent"), []);
      assertEquals(await everything(rt, "skill"), []);
      assertEquals((await everything(rt, "board")).length, 3);
      assertEquals((await one(rt, "card", kept))!.board, boards[0]);
      assertEquals(await here(rt, launch), ["assistant", "helper"]);
      assertEquals(await here(rt, shop), ["assistant"]);
      assertEquals(await here(rt, await spaceOf(rt, bob, "Latest")), ["assistant"]);
      assertEquals(
        await installs(rt),
        [
          `reviews@${attic} removing`,
          `reviews@${launch} removed`,
          `reviews@${shop} removed`,
          "reviews@org removed",
        ].sort(),
      );
      await rt.call("space.archive", { space: attic, archived: false }, { actor: bob });
      await remove(rt, attic, {}, bob);
      assertEquals(await everything(rt, "routine"), []);
      // Again, by itself this time: it finds the board.
      assertEquals((await install(rt, shop, {}, bob)).parts.boards!.jobs, boards[1]);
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

test("the whole org's, stopped anywhere, goes on from there: installed, updated, removed", async () => {
  const work: Record<string, (rt: Runtime) => Promise<unknown>> = {
    install: (rt) => install(rt, ORG),
    update: (rt) => update(rt, ORG),
    remove: (rt) => remove(rt, ORG),
  };
  const whole = { agents: 2, skills: 1, boards: 2, routines: 2, installs: 3 };
  for (const [name, run] of Object.entries(work)) {
    let steps = 0;
    for (const done of [true, false]) {
      for (let n = 1; !steps || n <= steps; n++) {
        const open = stores.memory();
        const old = await at(open, one1, undefined, all);
        const { launch, shop } = await org(old);
        if (name !== "install") {
          await install(old, ORG);
          await install(old, launch);
          await install(old, shop, {}, bob);
        }
        await old.close();
        const stop = { at: n, done, seen: 0 };
        const stopped = [...stopping(stop), helper];
        const rt = await at(open, name === "update" ? two2 : one1, "last", stopped);
        try {
          const error = await run(rt).then(() => undefined, (e: Error) => e);
          if (!error) {
            steps = n - 1;
            break;
          }
          assertEquals(error.message.split("stopped at").length, 2, error.message);
          if (name === "remove") assertEquals(await everything(rt, "priceRule"), []);
          await run(rt);
          const when = `${name}, stopped at ${n}, done: ${done}`;
          if (name === "install") {
            assertEquals(await counts(rt), { ...whole, boards: 0, routines: 0, installs: 1 }, when);
          } else if (name === "update") assertEquals(await counts(rt), whole, when);
          else {
            assertEquals(await counts(rt), { ...whole, agents: 0, skills: 0, routines: 0 }, when);
          }
          const team = {
            install: TEAM,
            update: ["assistant", "helper", "reader", "writer"],
            remove: ["assistant"],
          }[name];
          for (const space of [launch, shop]) assertEquals(await here(rt, space), team, when);
        } finally {
          await rt.close();
        }
      }
    }
    assert(steps >= 5, `${name}: stopped at each of ${steps} steps`);
  }
});

test("a new org starts with one of its own agents, and its board in the first space there is", async () => {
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
    assertEquals(await counts(rt), { agents: 2, skills: 1, boards: 0, routines: 0, installs: 1 });
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    assertEquals(await here(rt, space), TEAM);
    await until(async () => (await installs(rt)).includes(`reviews@${space} installed`));
    const [board] = await everything(rt, "board");
    assertEquals([board.in, board.by], [space, "person:ana"]);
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
  assertEquals(await everything(old, "board"), [], "nothing until it's turned on");
  assertEquals((await failed(install(old, space, {}, cy))).code, "not_found");
  await install(old, space, {}, bob);
  await old.close();
  const rt = await at(open, two2, "last", all);
  try {
    await update(rt, ORG);
    const [board] = await everything(rt, "board");
    assertEquals([board.in, columnsOf(board).length], [space, 6]);
    await remove(rt, ORG);
    assertEquals(await everything(rt, "priceRule"), []);
    assertEquals(await everything(rt, "routine"), []);
    assertEquals((await everything(rt, "board")).length, 1);
    assertEquals(await here(rt, space), ["assistant"]);
  } finally {
    await rt.close();
  }
});
