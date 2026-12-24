/**
 * Installing a plugin in an app that has it all (team's agents, work's
 * boards, skills, routines, integrations), on every store: what it makes and
 * how its parts name each other, names that are taken, installs that stop at
 * any point and go on, two at once, who may, what's refused before anything
 * is made, and what another space, or another org, sees of it: nothing.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  defineFeature,
  type Feature,
  type Runtime,
  type Store,
} from "../../runtime/mod.ts";
import { accounts } from "../../features/accounts/mod.ts";
import { mcpClient } from "../../features/mcpClient/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { webTools } from "../../features/webTools/mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { tempFile, test } from "../../testing/mod.ts";
import type { Install, Listed, Shown } from "../../packages/plugins/mod.ts";
import { idsOf } from "../../packages/plugins/features/plugins/lib/ids.ts";
import { features } from "./app.ts";
import {
  ana,
  bob,
  changed,
  counts,
  cy,
  everything,
  failed,
  install,
  mine,
  offering,
  reading,
  remove,
  spaceOf,
  start,
  stopping,
  stores,
} from "./harness.ts";

const WHOLE = { agents: 2, skills: 1, boards: 1, routines: 1, installs: 1 };
const NOTHING = { agents: 0, skills: 0, boards: 0, routines: 0, installs: 0 };

for (const [store, make] of Object.entries(stores)) {
  test(`${store}: one press makes every part, each naming the others rightly`, async () => {
    const rt = await start(make()(), [reading]);
    try {
      const space = await spaceOf(rt, ana);
      const done = await install(rt, space);
      assertEquals(done.state, "installed");
      assertEquals(done.answers, "reader");
      assertEquals(done.start, "Paste a review and ask reader to add it to the board.");
      assertEquals(await counts(rt), WHOLE);

      const board = done.parts.boards!.jobs;
      const [kept] = await everything(rt, "board");
      assertEquals([kept._id, kept.in], [board, space]);
      assertEquals([kept.name, kept.by], ["Reviews", "person:ana"]);
      const agents = await everything(rt, "agent");
      const reader = agents.find((a) => a._id === "reader")!;
      const checker = agents.find((a) => a._id === "checker")!;
      assertStringIncludes(String(reader.instructions), `board\n${board} for each`);
      assertStringIncludes(String(reader.instructions), "Follow the skill triage");
      // Each names the other, whichever was made first.
      assertStringIncludes(String(reader.instructions), "ask @checker");
      assertStringIncludes(String(checker.instructions), "@reader wrote");
      assertEquals(checker.tools, ["read_board", "update_card"]);
      // They work there, as the space's own.
      const team = await rt.query<{ here: string[] }>("thread.agents", { in: space }, {
        actor: ana,
      });
      assertEquals([...team.here].sort(), ["assistant", "checker", "reader"]);
      // A file's own braces are its own.
      const files = await rt.query<{ text: string }[]>("skill.files", {
        skill: done.parts.skills!.triage,
      }, { actor: ana });
      assertStringIncludes(files[0].text, "Hello {{customer}},");
      // The routine waits until someone turns it on, and runs as who installed it.
      const [routine] = await everything(rt, "routine");
      assert(routine.paused);
      assertEquals([routine.agent, routine.by], ["reader", "ana"]);
      assertStringIncludes(String(routine.text), `the board ${board}.`);

      const [record] = await everything(rt, "pluginInstall") as unknown as Install[];
      assertEquals(
        [record.plugin, record.version, record.scope, record.space, record.by, record.state],
        ["reviews", "1.0.0", "space", space, "person:ana", "installed"],
      );
      assertEquals(record.parts, done.parts);
      // A hash of each part as it was installed, and nothing left of the way there.
      const keys = (kept: Install["parts"]) =>
        Object.fromEntries(Object.entries(kept).map(([k, v]) => [k, Object.keys(v).sort()]));
      assertEquals(keys(record.hashes), keys(record.parts));
      assertEquals([record.problem, record.found, record.tried], ["", {}, {}]);
    } finally {
      await rt.close();
    }
  });

  test(`${store}: taken names get a number, and every text says the one they got`, async () => {
    const rt = await start(make()(), [reading]);
    try {
      const space = await spaceOf(rt, ana);
      const other = await spaceOf(rt, bob, "Other");
      await rt.call("agent.create", { in: other, name: "Checker" }, { actor: bob });
      await rt.call("skill.create", {
        in: space,
        name: "triage",
        description: "Another",
        instructions: "Another.",
      }, { actor: ana });
      const done = await install(rt, space, { running: true });
      assertEquals(done.parts.agents, { reader: "reader", checker: "checker-2" });
      const reader = (await everything(rt, "agent")).find((a) => a._id === "reader")!;
      assertStringIncludes(String(reader.instructions), "ask @checker-2");
      assertStringIncludes(String(reader.instructions), "Follow the skill triage-2");
      const names = (await everything(rt, "skill")).map((s) => s.name).sort();
      assertEquals(names, ["triage", "triage-2"]);
      const [routine] = await everything(rt, "routine");
      assertEquals(routine.paused, undefined, "turned on as it was installed");
    } finally {
      await rt.close();
    }
  });

  test(`${store}: an install that stops goes on from there, and makes nothing twice`, async () => {
    let whole = 0;
    for (const made of [true, false]) {
      for (let at = 1; !whole || at <= whole; at++) {
        const stop = { at, done: made, seen: 0 };
        const rt = await start(make()(), [reading], stopping(stop));
        try {
          const space = await spaceOf(rt, ana);
          stop.seen = 0;
          const error = await install(rt, space).then(() => undefined, (e: Error) => e);
          if (!error) {
            whole = at - 1;
            break;
          }
          assertStringIncludes(error.message, "“Reviews” stopped at “");
          assertStringIncludes(error.message, "Install it again to go on from there.");
          assert(!error.message.includes("power"), "a fault's words aren't for people");
          const [record] = await everything(rt, "pluginInstall") as unknown as Install[];
          assertEquals([record.state, record.problem], ["installing", error.message]);
          const done = await install(rt, space);
          assertEquals(done.state, "installed");
          assertEquals(await counts(rt), WHOLE, `stopped at ${at}, made: ${made}`);
          assertEquals(done.parts.agents, { reader: "reader", checker: "checker" });
          const reader = (await everything(rt, "agent")).find((a) => a._id === "reader")!;
          assertStringIncludes(String(reader.instructions), "ask @checker ");
          const team = await rt.query<{ here: string[] }>("thread.agents", { in: space }, {
            actor: ana,
          });
          assertEquals([...team.here].sort(), ["assistant", "checker", "reader"]);
        } finally {
          await rt.close();
        }
      }
    }
    assert(whole >= 7, `stopped at each of ${whole} steps`);
  });

  test(`${store}: installed twice is once: again, and two at once`, async () => {
    const rt = await start(make()(), [reading]);
    try {
      const space = await spaceOf(rt, ana);
      const both = await Promise.all([install(rt, space), install(rt, space)]);
      assertEquals(both.map((one) => one.state), ["installed", "installed"]);
      assertEquals(both[0].parts, both[1].parts);
      assertEquals(await counts(rt), WHOLE);
      const again = await install(rt, space);
      assertEquals(again.parts, both[0].parts);
      assertEquals(await counts(rt), WHOLE);
      // Another space of hers is another install.
      const other = await spaceOf(rt, ana, "Other");
      const there = await install(rt, other);
      assertEquals(there.parts.agents, { reader: "reader-2", checker: "checker-2" });
      assertEquals((await everything(rt, "pluginInstall")).length, 2);
    } finally {
      await rt.close();
    }
  });

  test(`${store}: only its managers install; another space and org see nothing`, async () => {
    const rt = await start(make()(), [reading]);
    const elsewhere = await start(make()(), [reading]);
    try {
      const space = await spaceOf(rt, ana);
      await rt.call("person.set", { person: "bob", email: "bob@example.com" });
      const { invitation } = await rt.call<{ invitation: string }>("invitation.send", {
        space,
        email: "bob@example.com",
        role: "editor",
      }, { actor: ana });
      await rt.call("invitation.accept", { invitation }, { actor: bob });

      const editor = await failed(install(rt, space, {}, bob));
      assertEquals(
        [editor.code, editor.message],
        ["forbidden", "Only those who manage this space change its plugins."],
      );
      const stranger = await failed(install(rt, space, {}, cy));
      assertEquals([stranger.code, stranger.message], ["not_found", "No such space here."]);
      // Nor an agent, even for someone who could.
      const agent = { kind: "agent", id: "assistant", for: ana, in: space };
      assertEquals((await failed(install(rt, space, {}, agent))).code, "forbidden");
      assertEquals(await counts(rt), NOTHING);

      await install(rt, space);
      const listed = (actor: Actor, at = space) =>
        rt.call<{ manage: boolean; plugins: Listed[] }>("plugin.list", { space: at }, { actor });
      assertEquals(await listed(bob).then((l) => [l.manage, l.plugins[0].state]), [
        false,
        "installed",
      ]);
      assertEquals((await failed(listed(cy))).code, "forbidden");
      assertEquals((await mine(rt, "pluginInstall", bob)).length, 1);
      assertEquals(await mine(rt, "pluginInstall", cy), []);
      const cys = await spaceOf(rt, cy, "Cy's");
      assertEquals((await listed(cy, cys)).plugins.map((p) => p.state), ["offered"]);
      // Nobody writes a record from outside, who manages the space neither.
      const direct = await rt.fetch(
        new Request("http://x/api/data/pluginInstall", { method: "POST", body: "{}" }),
      );
      assert(direct.status >= 400);
      assertEquals(await counts(elsewhere), NOTHING);

      await rt.call("space.archive", { space, archived: true }, { actor: ana });
      const late = await spaceOf(rt, ana, "Late");
      await rt.call("space.archive", { space: late, archived: true }, { actor: ana });
      assertStringIncludes((await failed(install(rt, late))).message, "archived");
    } finally {
      await rt.close();
      await elsewhere.close();
    }
  });
}

test("sqlite: killed between two parts, it goes on in a new process's runtime", async () => {
  const path = tempFile(".sqlite");
  let hang: () => void = () => {};
  const reached = new Promise<void>((resolve) => hang = resolve);
  const hanging = features.map((feature): Feature =>
    feature.name === "team"
      ? {
        ...feature,
        actions: {
          ...feature.actions,
          "agent.create": {
            ...feature.actions!["agent.create"]!,
            run: async (ctx, input) => {
              const answer = await feature.actions!["agent.create"]!.run(ctx, input);
              hang();
              // It never comes back: what was made is there, and nobody kept its id.
              return await new Promise((_, no) =>
                ctx.signal.addEventListener("abort", () => no(ctx.signal.reason ?? answer))
              );
            },
          },
        },
      }
      : feature
  );
  const first = await start(sqliteStore({ path }), [reading], hanging);
  const space = await spaceOf(first, ana);
  const left = install(first, space).catch(() => {});
  await reached;
  assertEquals((await counts(first)).agents, 1);
  await first.close();
  await left;

  const rt = await start(sqliteStore({ path }), [reading]);
  try {
    assertEquals((await counts(rt)).agents, 1, "made, before it was killed");
    const shown = await rt.call<Shown>("plugin.get", { plugin: "reviews", space }, { actor: ana });
    assertEquals([shown.state, shown.made, shown.parts], ["installing", 2, 5]);
    const done = await install(rt, space);
    assertEquals(done.state, "installed");
    assertEquals(await counts(rt), WHOLE);
    assertEquals(done.parts.agents, { reader: "reader", checker: "checker" });
  } finally {
    await rt.close();
  }
});

test("what one run made and couldn't say so stays for another that came upon it", async () => {
  const store = memoryStore();
  let space: string;
  let other: Promise<unknown> | undefined;
  // Keeping the board's id fails once, and another run finds the board meanwhile.
  const failing: Store = {
    ...store,
    transaction: async (epoch, work, options) => {
      let hit = false;
      return await store.transaction(epoch, (tx) =>
        work({
          ...tx,
          update: (collection, filter, update, more) => {
            if (
              !other && collection === "pluginInstall" &&
              JSON.stringify(update).includes('"parts":{"boards":{"jobs"')
            ) {
              hit = true;
              throw Object.assign(new Error("deadlock detected"), { code: "40P01" });
            }
            return tx.update(collection, filter, update, more);
          },
        }), options).catch(async (error) => {
          if (hit) await (other = install(rt, space));
          throw error;
        });
    },
  };
  const rt: Runtime = await start(failing, [reading]);
  try {
    space = await spaceOf(rt, ana);
    const error = await failed(install(rt, space));
    assertStringIncludes(error.message, "stopped at “Reviews”");
    await other;
    assertEquals(await counts(rt), WHOLE);
    const [record] = await everything(rt, "pluginInstall") as unknown as Install[];
    assertEquals(record.state, "installed");
    assertEquals((await everything(rt, "board"))[0]._id, record.parts.boards!.jobs);
  } finally {
    await rt.close();
  }
});

test("what an install made and couldn't say so goes too, once it's removed: nothing charges on", async () => {
  const more = changed({}, {
    name: "more",
    uses: ["assistant", "helper"],
    integrations: [{ name: "files", url: "https://files.example.com/mcp", tools: ["read"] }],
    prices: [{ name: "ai", use: { "tags.agent": { $in: "{{agents}}" } }, price: 1 }],
  });
  const helper = defineFeature({
    name: "helper",
    resources: {
      agents: {
        helper: { name: "Helper", instructions: "Help.", model: "fake/echo", default: false },
      },
      mcpClient: { url: "https://app.example.com", key: "k".repeat(32) },
    },
  });
  for (
    const [kind, key] of [
      ["integrations", "files"],
      ["uses", "helper"],
      ["agents", "reader"],
      [
        "skills",
        "triage",
      ],
      ["routines", "weekly-summary"],
      ["prices", "ai"],
    ] as const
  ) {
    for (const scope of ["space", "org"]) {
      if (scope === "org" && ["routines", "prices"].includes(kind)) continue;
      const store = memoryStore();
      // The record can't be written once the part is there.
      const failing: Store = {
        ...store,
        transaction: (epoch, work, options) =>
          store.transaction(epoch, (tx) =>
            work({
              ...tx,
              update: (collection, filter, update, more) => {
                const { parts } = (update as { $set?: Partial<Install> }).$set ?? {};
                if (collection === "pluginInstall" && parts?.[kind]?.[key]) {
                  throw new Error("the power went");
                }
                return tx.update(collection, filter, update, more);
              },
            }), options),
      };
      const plugin = changed({}, { ...more.manifest, where: ["org", "space"] });
      const rt = await start(failing, [
        reading,
        accounts,
        webTools,
        mcpClient,
        usage,
        helper,
        offering(plugin),
      ]);
      try {
        await rt.call("org.join", { person: "ana", role: "owner" });
        const mine = await spaceOf(rt, ana);
        const space = scope === "org" ? "*" : mine;
        const error = await failed(install(rt, space, { plugin: "more" }));
        assertStringIncludes(error.message, "stopped at", `${kind} ${scope}`);
        const it: Record<string, string> = {
          integrations: "mcpServer",
          uses: "member",
          agents: "agent",
          skills: "skill",
          routines: "routine",
          prices: "priceRule",
        };
        const left = async () =>
          (await everything(rt, it[kind])).filter((one) =>
            kind !== "uses" || one.member === "agent:helper"
          ).length;
        assertEquals(await left() > 0, true, `${kind} ${scope}: made`);
        await remove(rt, space, { plugin: "more" });
        assertEquals(await left(), 0, `${kind} ${scope}: left`);
      } finally {
        await rt.close();
      }
    }
  }
});

test("a bad plugin lists everything wrong with it, and makes nothing", async () => {
  const bad = changed({
    "agents/checker.md": null,
    "agents/reader.md": "---\nname: Reader\ntools: create_card, fly\nmood: calm\n---\n\n" +
      "Ask {{agent.nobody}}.",
  }, {
    name: "bad",
    color: "red",
    boards: [{ key: "jobs", name: "Reviews", columns: ["To do", "to do"] }],
    routines: [{
      name: "On a card",
      schedule: { kind: "event", on: "card.created", where: { "doc.board": "{{board.jobs}}" } },
      agent: "reader",
      text: "Look.",
    }],
    prices: [{ name: "finished", on: "card.updated", price: 5 }],
  });
  const rt = await start(memoryStore(), [reading, offering(bad)]);
  try {
    const space = await spaceOf(rt, ana);
    const error = await failed(install(rt, space, { plugin: "bad" }));
    assertEquals(error.code, "invalid");
    for (
      const line of [
        "“Reviews” can't be installed:",
        "- plugin.json: color: there's no such field",
        "- agents/checker.md: the file is missing",
        '- agents/reader.md: "mood" isn\'t something an agent has',
        '- agents/reader.md: this app has no tool "fly"',
        "- agents/reader.md: nothing in the plugin is called {{agent.nobody}}",
        '- plugin.json: boards[0].columns: two are called "to do"',
        "- plugin.json: prices: this app can't install prices yet",
        "- plugin.json: prices[0]: it isn't tied to the plugin",
      ]
    ) assertStringIncludes(error.message, line);
    // What this app's routines take is routine.create's to say.
    assert(/- plugin\.json: routines\[0\]\.schedule/.test(error.message), error.message);
    assertEquals(await counts(rt), NOTHING);
    // The screen says the same to who could install it, before they try.
    const shown = await rt.call<Shown>("plugin.get", { plugin: "bad", space }, { actor: ana });
    assertEquals(shown.problems.length, error.message.split("\n").length - 1);
  } finally {
    await rt.close();
  }
});

test("a part already there is used as it is; prices are kept where it takes them", async () => {
  const search = { url: "https://search.example.com/mcp", tools: ["search"] };
  const more = changed({}, {
    name: "more",
    uses: ["assistant", "helper"],
    integrations: [{ name: "search", ...search }, {
      name: "files",
      url: "https://files.example.com/mcp",
      tools: ["read"],
    }],
    prices: [
      {
        name: "finished",
        title: "A finished review",
        on: ["card.created", "card.updated"],
        where: { "doc.board": "{{board.jobs}}", "doc.column": "done" },
        once: "doc._id",
        cost: 1,
        price: 5,
      },
      { name: "ai", use: { "tags.agent": { $in: "{{agents}}" } }, price: 0 },
      {
        name: "extra",
        use: { "tags.agent": "{{agent.reader}}" },
        price: { $multiply: ["$cost", 2] },
      },
    ],
  });
  const helper = defineFeature({
    name: "helper",
    resources: {
      agents: { helper: { name: "Helper", instructions: "Help.", model: "fake/echo" } },
      mcpClient: { url: "https://app.example.com", key: "k".repeat(32) },
    },
  });
  const rt = await start(memoryStore(), [
    reading,
    accounts,
    webTools,
    mcpClient,
    usage,
    helper,
    offering(more),
  ]);
  try {
    const space = await spaceOf(rt, ana);
    const { server } = await rt.call<{ server: string }>("mcp.add", {
      name: "ours",
      space,
      ...search,
    }, { actor: ana });
    const before = await rt.call<Shown>("plugin.get", { plugin: "more", space }, { actor: ana });
    assertEquals(before.problems, []);
    assertEquals(before.reaches, {
      integrations: [{ name: "search", ...search }, {
        name: "files",
        url: "https://files.example.com/mcp",
        tools: ["read"],
      }],
      tools: ["create_card", "move_card", "read_board", "read_skill", "update_card"],
      agents: ["Assistant", "Helper"],
    });
    // What it charges, and never what it costs the business, nor a price that would tell.
    assertEquals(before.charges, [
      { name: "finished", title: "A finished review", price: 5, per: "once" },
      { name: "ai", title: "ai", price: 0, per: "use" },
      { name: "extra", title: "extra", per: "use" },
    ]);
    const done = await install(rt, space, { plugin: "more" });
    assertEquals(done.parts.integrations!.search, server);
    assertEquals((await everything(rt, "mcpServer")).map((s) => s.name).sort(), ["files", "ours"]);
    assertEquals(done.parts.uses, { assistant: "assistant", helper: "helper" });
    const [record] = await everything(rt, "pluginInstall") as unknown as Install[];
    assertEquals(record.found, { integrations: { search: true }, uses: { assistant: true } });

    const [ai, extra, finished] = (await everything(rt, "priceRule")).sort((a, b) =>
      a._id < b._id ? -1 : 1
    );
    const its = { plugin: "more", install: `more@${space}`, space, installedAt: record.at };
    assertEquals(finished, {
      _id: `more@${space}/finished`,
      ...its,
      order: 0,
      on: ["card.created", "card.updated"],
      where: { "doc.board": done.parts.boards!.jobs, "doc.column": "done" },
      once: "doc._id",
      cost: 1,
      price: 5,
    });
    assertEquals(ai, {
      _id: `more@${space}/ai`,
      ...its,
      order: 1,
      use: { "tags.agent": { $in: ["reader", "checker"] } },
      price: 0,
    });
    assertEquals(extra.use, { "tags.agent": "reader" });
  } finally {
    await rt.close();
  }
});

test("one no longer offered is still listed where it is; a new version doesn't replace it", async () => {
  const path = tempFile(".sqlite");
  const first = await start(sqliteStore({ path }));
  const space = await spaceOf(first, ana);
  await install(first, space);
  await first.close();
  const next = changed({}, { version: "1.1.0" });
  const second = await start(sqliteStore({ path }), [offering(next)]);
  const error = await failed(install(second, space));
  assertEquals(error.code, "invalid");
  assertEquals(error.message, "“Reviews” 1.0.0 is installed here already: update it.");
  await second.close();
  const gone = defineFeature({ name: "gone", resources: { plugins: { reviews: null } } });
  const rt = await start(sqliteStore({ path }), [gone]);
  try {
    const { plugins } = await rt.call<{ plugins: Listed[] }>("plugin.list", { space }, {
      actor: ana,
    });
    assertEquals(plugins.map((p) => [p.plugin, p.title, p.state]), [[
      "reviews",
      "Reviews",
      "installed",
    ]]);
    const shown = await rt.call<Shown>("plugin.get", { plugin: "reviews", space }, { actor: ana });
    assertEquals([shown.offered, shown.state], [false, "installed"]);
    assertEquals((await failed(install(rt, space))).code, "not_found");
  } finally {
    await rt.close();
  }
});

test("the ids a plugin's prices name are those a board gives its columns", async () => {
  const long = "Ready to ship to the customer";
  const names = ["To do", "In review", "in-review", "Revisão final", "2 Days!", "✓", long];
  const rt = await start(memoryStore(), [reading]);
  try {
    const { board } = await rt.call<{ board: string }>("board.create", {
      in: await spaceOf(rt, ana),
      name: "Jobs",
      columns: names,
    }, { actor: ana });
    const [{ columns }] = (await everything(rt, "board")).filter(({ _id }) =>
      _id === board
    ) as unknown as {
      columns: { id: string }[];
    }[];
    assertEquals(idsOf(names, "column"), columns.map(({ id }) => id));
  } finally {
    await rt.close();
  }
});
