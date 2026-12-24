/**
 * Another version of a plugin, and taking one away, on every store: what
 * nobody changed is replaced and what someone did stays, theirs to swap for
 * the plugin's own; more access or a new price asks first; boards and cards
 * outlast it all; and either one, stopped anywhere, goes on from there.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { defineFeature, type Feature, type Runtime } from "../../runtime/mod.ts";
import { accounts } from "../../features/accounts/mod.ts";
import { mcpClient } from "../../features/mcpClient/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { webTools } from "../../features/webTools/mod.ts";
import { test } from "../../testing/mod.ts";
import { features, reviews } from "./app.ts";
import {
  ana,
  at,
  bob,
  card,
  changed,
  columnsOf,
  counts,
  done,
  everything,
  failed,
  first,
  get,
  here,
  install,
  offering,
  one,
  type Open,
  readers,
  reading,
  recordOf,
  remove,
  type Row,
  second,
  spaceOf,
  start,
  stopping,
  stores,
  textOf,
  update,
  withdrawn,
} from "./harness.ts";

for (const [store, make] of Object.entries(stores)) {
  test(`${store}: another version replaces what nobody changed, and keeps what someone did`, async () => {
    const open = make();
    const old = await at(open, first);
    const space = await spaceOf(old, ana);
    const { parts } = await install(old, space);
    const [board, skill] = [parts.boards!.jobs, parts.skills!.triage];
    // Hers now: the skill's words, a column she added, one she took off, and a card.
    await old.call("skill.update", { skill, instructions: "My own way." }, { actor: ana });
    const [toDo, , review, finished] = (await one(old, "board", board))!.columns as Row[];
    await old.call("board.update", {
      board,
      name: "Our reviews",
      columns: [toDo, { name: "Blocked" }, review, finished],
    }, { actor: ana });
    const kept = await card(old, board);
    const rules = (await everything(old, "priceRule")).map((rule) => rule._id).sort();
    assertEquals((await get(old, space)).update, undefined);
    await old.close();

    const rt = await at(open, second, "last");
    try {
      const before = await get(rt, space);
      assertEquals([before.version, before.state, before.problems], ["1.0.0", "installed", []]);
      const names = (list: { part: string }[]) => list.map(({ part }) => part).sort();
      const { adds, changes, drops, keeps, asks, version } = before.update!;
      assertEquals([version, asks], ["1.1.0", undefined], "a lower price asks nothing");
      assertEquals(names(adds), ["agents/writer"]);
      assertEquals(names(changes), ["agents/reader", "boards/jobs", "routines/weekly-summary"]);
      assertEquals(names(drops), ["agents/checker"]);
      assertEquals(names(keeps), ["skills/triage"]);

      const after = await update(rt, space);
      assertEquals([after.state, after.version], ["installed", "1.1.0"]);
      assertEquals(after.parts.boards!.jobs, board);
      assertEquals(await here(rt, space), ["assistant", "reader", "writer"]);
      assertEquals((await everything(rt, "agent")).map((a) => a._id).sort(), ["reader", "writer"]);
      const reader = String((await one(rt, "agent", "reader"))!.instructions);
      assertStringIncludes(reader, "Be brief.");
      assertStringIncludes(reader, "@writer");
      assertStringIncludes(
        String((await one(rt, "agent", "writer"))!.instructions),
        `@reader read, on ${board}.`,
      );
      const [routine] = await everything(rt, "routine");
      assertEquals([routine.text, !!routine.paused], [`Say what changed, from ${board}.`, true]);

      // Her board: what this version brings, where it says, and nothing she did undone.
      const now = await one(rt, "board", board);
      assertEquals(now!.name, "Our reviews");
      assertEquals(columnsOf(now), ["to-do", "asked", "blocked", "in-review", "done", "sent"]);
      assertEquals((now!.fields as Row[]).map(({ id, type }) => [id, type]), [["page", "link"]]);
      assertEquals((await one(rt, "card", kept))!.column, "to-do");

      // The prices kept their names, so what was charged once isn't again.
      const priced = await everything(rt, "priceRule");
      assertEquals(priced.map((rule) => rule._id).sort(), rules);
      assertEquals(priced.find((rule) => rule._id === rules[1])!.price, 4);
      assertEquals(priced.find((rule) => rule._id === rules[0])!.use, {
        $and: [{ "tags.agent": { $in: ["reader", "writer"] } }, { "tags.space": space }],
      });

      // Her skill as she left it, with the plugin's beside it.
      assertEquals(await textOf(rt, skill), "My own way.");
      const { offers, update: more } = await get(rt, space);
      assertEquals(more, undefined);
      assertEquals(offers.map(({ part, gone }) => [part, gone]), [["skills/triage", undefined]]);
      const instructions = offers[0].differences.find(({ what }) => what === "SKILL.md")!;
      assertEquals(instructions.yours, "My own way.");
      assertStringIncludes(instructions.theirs, "Sort by date.");
      assertEquals(offers[0].differences.map(({ what }) => what), ["SKILL.md", "reply.md"]);

      // Taken, it's as the plugin says; and another version replaces it from then on.
      await update(rt, space, { take: ["skills/triage"] });
      assertStringIncludes(await textOf(rt, skill), "Sort by date.");
      assertEquals(await textOf(rt, skill, "reply.md"), "Hi {{customer}}!\n");
      assertEquals((await get(rt, space)).offers, []);
      const refused = await failed(update(rt, space, { take: ["skills/nope"] }));
      assertStringIncludes(refused.message, "has no part called skills/nope");
    } finally {
      await rt.close();
    }
  });

  test(`${store}: more access, or a price that's new or higher, asks for a yes to that version`, async () => {
    const open = make();
    const old = await at(open, first);
    const space = await spaceOf(old, ana);
    await install(old, space);
    await old.close();
    const more = changed({
      "agents/reader.md": readers("\nBe brief.\n").replace("tools: ", "tools: delete_nothing, ")
        .replace("delete_nothing", "list_boards"),
    }, {
      version: "2.0.0",
      prices: [{ ...done, price: 6 }, { ...done, name: "second", title: "Another", price: 1 }],
    });
    const rt = await at(open, more, "last");
    try {
      const rev = (await recordOf(rt)).rev;
      const { asks } = (await get(rt, space)).update!;
      assertEquals(asks!.tools, ["list_boards"]);
      assertEquals(asks!.charges.map(({ now, before }) => [now.name, before?.price, now.price]), [
        ["done", 5, 6],
        ["second", undefined, 1],
      ]);
      // Its agents' AI was free, and isn't any more.
      assertEquals(asks!.usual.map(({ name }) => name), ["ai"]);
      for (const confirm of [undefined, "1.0.0"]) {
        const refused = await failed(update(rt, space, { ...(confirm ? { confirm } : {}) }));
        assertEquals(refused.code, "needs_confirm");
        assertStringIncludes(refused.message, "- it uses the tool list_boards");
        assertStringIncludes(refused.message, "- it changes a price: A finished review: 6");
        assertStringIncludes(refused.message, "- it has a new price: Another: 1");
        assertStringIncludes(refused.message, "Confirm version 2.0.0");
      }
      assertEquals((await recordOf(rt)).rev, rev, "nothing changed");
      assertEquals((await everything(rt, "priceRule")).length, 2);
      const after = await update(rt, space, { confirm: "2.0.0" });
      assertEquals(after.version, "2.0.0");
      assertEquals(
        (await everything(rt, "priceRule")).map(({ price }) => price).sort(),
        [1, 6],
      );
      // Said yes to once: it's what the next version is held against.
      assertEquals((await update(rt, space)).version, "2.0.0");
    } finally {
      await rt.close();
    }
  });

  test(`${store}: removed, what it added goes and what people did stays; it comes back to its board`, async () => {
    const rt = await at(make(), first, "last");
    try {
      const space = await spaceOf(rt, ana);
      // Theirs, or another install's: none of it is this one's to take.
      await rt.call("agent.create", { in: space, name: "Helper" }, { actor: ana });
      const other = await spaceOf(rt, ana, "Other");
      const elsewhere = await install(rt, other);
      const { parts } = await install(rt, space);
      const board = parts.boards!.jobs;
      const kept = await card(rt, board);
      await rt.call("agent.update", { agent: parts.agents!.checker, instructions: "My words." }, {
        actor: ana,
      });
      assertEquals((await get(rt, space)).edited.map(({ part, name }) => [part, name]), [
        ["agents/checker", "Checker"],
      ]);

      const { state, kept: stayed } = await remove(rt, space);
      assertEquals([state, stayed.map(({ part }) => part)], ["removed", ["agents/checker"]]);
      assertEquals(
        (await everything(rt, "priceRule")).filter(({ _id }) => _id.startsWith(`reviews@${space}`)),
        [],
      );
      assertEquals(
        (await everything(rt, "agent")).map((a) => a._id).sort(),
        [
          elsewhere.parts.agents!.checker,
          parts.agents!.checker,
          "helper",
          elsewhere.parts.agents!.reader,
        ].sort(),
      );
      assertEquals(await here(rt, space), ["assistant", parts.agents!.checker]);
      assertEquals((await everything(rt, "routine")).map((r) => r.in), [other]);
      assertEquals((await everything(rt, "skill")).map((s) => s.in), [other]);
      assertEquals((await one(rt, "card", kept))!.board, board, "the cards stay");
      assertEquals((await get(rt, space)).state, "offered");
      assertEquals((await get(rt, other)).state, "installed");
      assertEquals((await failed(remove(rt, space))).code, "not_found");

      // Again: the board it left, put away meanwhile, with its card, and prices by the same names.
      await rt.call("board.update", { board, archived: true }, { actor: ana });
      const again = await install(rt, space);
      assertEquals(again.parts.boards!.jobs, board);
      const back = await one(rt, "board", board);
      assertEquals([back!.archived, columnsOf(back).length], [undefined, 4]);
      const rule = await one(rt, "priceRule", `reviews@${space}/done`);
      assertEquals((rule!.where as Row)["doc.board"], board);
      // And where the board is gone too, another one.
      await remove(rt, space, { discard: ["agents/checker"] });
      await rt.call("board.delete", { board }, { actor: ana });
      assert((await install(rt, space)).parts.boards!.jobs !== board);
    } finally {
      await rt.close();
    }
  });

  test(`${store}: only its managers update and remove, and two at once are one`, async () => {
    const open = make();
    const old = await at(open, first);
    const space = await spaceOf(old, ana);
    await install(old, space);
    await old.call("person.set", { person: "bob", email: "bob@example.com" });
    const { invitation } = await old.call<{ invitation: string }>("invitation.send", {
      space,
      email: "bob@example.com",
      role: "editor",
    }, { actor: ana });
    await old.call("invitation.accept", { invitation }, { actor: bob });
    await old.close();
    const rt = await at(open, second, "last");
    try {
      const agent = { kind: "agent", id: "assistant", for: ana, in: space };
      for (const by of [bob, agent]) {
        assertEquals((await failed(update(rt, space, {}, by as typeof ana))).code, "forbidden");
        assertEquals((await failed(remove(rt, space, {}, by as typeof ana))).code, "forbidden");
      }
      const seen = await get(rt, space, bob);
      assertEquals([seen.manage, seen.update, seen.edited], [false, undefined, []]);
      const both = await Promise.all([update(rt, space), update(rt, space)]);
      assertEquals(both.map(({ version }) => version), ["1.1.0", "1.1.0"]);
      assertEquals(await counts(rt), { agents: 2, skills: 1, boards: 1, routines: 1, installs: 1 });
      await Promise.all([remove(rt, space), remove(rt, space)]);
      assertEquals(await counts(rt), { agents: 0, skills: 0, boards: 1, routines: 0, installs: 1 });
      assertEquals(await everything(rt, "priceRule"), []);
    } finally {
      await rt.close();
    }
  });
}

/** Runs `work` in an app that fails at each of its changes in turn, and again to the end. */
async function eachStop(
  make: () => Open,
  work: (rt: Runtime, space: string) => Promise<unknown>,
  said: string,
  whole: (rt: Runtime, space: string, stopped: string) => Promise<void>,
) {
  let steps = 0;
  for (const done of [true, false]) {
    for (let n = 1; !steps || n <= steps; n++) {
      const open = make();
      const old = await at(open, first);
      const space = await spaceOf(old, ana);
      await install(old, space);
      await old.close();
      const stop = { at: n, done, seen: 0 };
      const rt = await at(open, second, "last", stopping(stop));
      try {
        const error = await work(rt, space).then(() => undefined, (e: Error) => e);
        if (!error) {
          steps = n - 1;
          break;
        }
        assertStringIncludes(error.message, "“Reviews” stopped at “");
        assertStringIncludes(error.message, said);
        assertEquals((await get(rt, space)).problem, error.message);
        await work(rt, space);
        await whole(rt, space, `stopped at ${n}, done: ${done}`);
      } finally {
        await rt.close();
      }
    }
  }
  return steps;
}

for (const store of ["memory", "sqlite"]) {
  test(`${store}: an update that stops goes on from there, and nothing it did reads as someone's`, async () => {
    const steps = await eachStop(
      stores[store],
      (rt, space) => update(rt, space),
      "Update it again to go on from there.",
      async (rt, space, when) => {
        const { state, version, offers, update: more } = await get(rt, space);
        assertEquals([state, version, offers, more], ["installed", "1.1.0", [], undefined], when);
        assertEquals(await here(rt, space), ["assistant", "reader", "writer"], when);
        const all = { agents: 2, skills: 1, boards: 1, routines: 1, installs: 1 };
        assertEquals(await counts(rt), all, when);
        const board = (await recordOf(rt)).parts.boards!.jobs;
        assertEquals(columnsOf(await one(rt, "board", board)).length, 6, when);
      },
    );
    assert(steps >= 6, `stopped at each of ${steps} steps`);
  });

  test(`${store}: a removal that stops goes on from there, and charges nothing meanwhile`, async () => {
    const steps = await eachStop(
      stores[store],
      async (rt, space) => {
        try {
          return await remove(rt, space);
        } finally {
          assertEquals(await everything(rt, "priceRule"), [], "the prices went first");
        }
      },
      "Remove it again to go on from there.",
      async (rt, space, when) => {
        assertEquals((await recordOf(rt)).state, "removed", when);
        const left = { agents: 0, skills: 0, boards: 1, routines: 0, installs: 1 };
        assertEquals(await counts(rt), left, when);
        assertEquals(await here(rt, space), ["assistant"], when);
      },
    );
    assert(steps >= 4, `stopped at each of ${steps} steps`);
  });
}

test("an install that stopped is removed with what it had made and not said", async () => {
  for (const at of [1, 2, 3, 4, 5]) {
    const stop = { at, done: true, seen: 0 };
    const rt = await start(
      stores.memory()(),
      [reading, usage, withdrawn, offering(first)],
      stopping(stop),
    );
    try {
      const space = await spaceOf(rt, ana);
      stop.seen = 0;
      await failed(install(rt, space));
      stop.at = 0;
      await remove(rt, space);
      const { boards: _, ...left } = await counts(rt);
      assertEquals(left, { agents: 0, skills: 0, routines: 0, installs: 1 }, `stopped at ${at}`);
      assertEquals((await install(rt, space)).state, "installed");
    } finally {
      await rt.close();
    }
  }
});

test("what two plugins of a space use goes with the last of them", async () => {
  const search = { name: "search", url: "https://search.example.com/mcp", tools: ["find"] };
  const helper = defineFeature({
    name: "helper",
    resources: {
      agents: { helper: { name: "Helper", instructions: "Help.", model: "fake/echo" } },
      mcpClient: { url: "https://app.example.com", key: "k".repeat(32) },
    },
  });
  const bare = {
    skills: [],
    agents: [],
    boards: [],
    routines: [],
    answers: undefined,
    start: undefined,
  };
  const files = {
    "skills/triage/SKILL.md": null,
    "skills/triage/reply.md": null,
    "agents/reader.md": null,
    "agents/checker.md": null,
  };
  const [first, second] = ["one", "two"].map((name) =>
    changed(files, { ...bare, name, title: name, uses: ["helper"], integrations: [search] })
  );
  const rt = await start(stores.memory()(), [
    reading,
    accounts,
    webTools,
    mcpClient,
    helper,
    offering(first, second),
  ]);
  try {
    const space = await spaceOf(rt, ana);
    const act = (action: string, plugin: string) =>
      rt.call(action, { plugin, space }, { actor: ana });
    await act("plugin.install", "one");
    await act("plugin.install", "two");
    await act("plugin.remove", "one");
    assertEquals(await here(rt, space), ["assistant", "helper"]);
    assertEquals((await everything(rt, "mcpServer")).length, 1);
    await act("plugin.remove", "two");
    assertEquals(await here(rt, space), ["assistant"]);
    assertEquals(await everything(rt, "mcpServer"), []);
  } finally {
    await rt.close();
  }
});

test("one they deleted is offered, and made again when they ask; an integration's tools change", async () => {
  const search = { name: "search", url: "https://search.example.com/mcp", tools: ["find"] };
  const connected: Feature[] = [
    accounts,
    webTools,
    mcpClient,
    defineFeature({
      name: "outside",
      resources: { mcpClient: { url: "https://app.example.com", key: "k".repeat(32) } },
    }),
  ];
  const open = stores.sqlite();
  const all = [...features, ...connected];
  const old = await at(open, changed({}, { integrations: [search] }), undefined, all);
  const space = await spaceOf(old, ana);
  const { parts } = await install(old, space);
  await old.call("agent.delete", { agent: "checker" }, { actor: ana });
  await old.close();
  const next = changed({
    "agents/checker.md": reviews.files["agents/checker.md"] + "\nCheck twice.\n",
  }, { version: "1.1.0", integrations: [{ ...search, tools: ["find", "write"] }] });
  const rt = await at(open, next, "last", all);
  try {
    const { update: more } = await get(rt, space);
    assertEquals(more!.keeps.map(({ part }) => part), ["agents/checker"]);
    assertEquals(more!.asks!.integrations, [{ ...search, tools: ["write"] }]);
    await update(rt, space, { confirm: "1.1.0" });
    const [server] = await everything(rt, "mcpServer");
    assertEquals([server._id, server.tools], [parts.integrations!.search, ["find", "write"]]);
    assertEquals(await one(rt, "agent", "checker"), undefined, "it stays gone");
    assertEquals((await get(rt, space)).offers.map(({ part, gone }) => [part, gone]), [
      ["agents/checker", true],
    ]);
    const back = await update(rt, space, { take: ["agents/checker"] });
    assertStringIncludes(
      String((await one(rt, "agent", back.parts.agents!.checker))!.instructions),
      "Check twice.",
    );
    assertEquals(await here(rt, space), ["assistant", "checker", "reader"]);
    assertEquals((await get(rt, space)).offers, []);
  } finally {
    await rt.close();
  }
});
