/**
 * What a card entering a column starts, end to end, on every store: workflows,
 * routines and chat, with a scripted model. Which moves start it and which
 * don't; fifty at once; two columns whose agents move cards to each other;
 * a tool and another routine; one chat for each card; who may set one up;
 * that its work stays in its space; what taking off the column, or its
 * workflow, does to it; and what agents read of it.
 */
import assert from "node:assert/strict";
import { type Actor, defineFeature, type Store } from "../../runtime/mod.ts";
import type { LlmAdapter, LlmMessage } from "../../features/models/mod.ts";
import { tool } from "../../features/chat/contract.ts";
import type { ListedRoutine, RoutineRun } from "../../features/routines/contract.ts";
import { routines } from "../../features/routines/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { tempFile, test } from "../../testing/mod.ts";
import { columnActions } from "../../packages/work/mod.ts";
import { entering } from "../../packages/work/contract.ts";
import {
  ana,
  bob,
  cy,
  failure,
  join,
  peekAs,
  start,
  stores,
} from "../../packages/work/tests/workflows/start.ts";
import { placed, works } from "../../features/spaces/tests/placed.ts";

const everyStore = { ...stores, sqlite: () => sqliteStore({ path: tempFile(".sqlite") }) };

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

/** What agents were told, and what the tools they called answered. */
let told: string[] = [];
let answers: string[] = [];
let stamped: { input: unknown; by?: Actor }[] = [];

/** An agent told "tool <name> <json>" calls it, and says "done"; else it says "ok". */
const script: LlmAdapter = {
  async *generate({ messages }) {
    const last = messages.at(-1)!;
    if (last.role === "tool") {
      answers.push(text(last));
      yield { type: "text", text: "done" };
      return;
    }
    const said = text(messages.filter((m) => !text(m).startsWith("<context")).at(-1)!);
    told.push(said);
    const [, name, input] = /tool (\w+) (\{.*\})/.exec(said.split("\n")[0]) ?? [];
    if (name) {
      yield {
        type: "tool_call",
        call: { id: crypto.randomUUID(), name, input: JSON.parse(input) },
      };
    } else yield { type: "text", text: "ok" };
  },
};

const app = defineFeature({
  name: "more",
  resources: {
    agents: { hired: { instructions: "I'm hired.", model: "s/one", outside: true } },
    tools: {
      stamp: tool({
        offer: true,
        description: "Stamps something.",
        input: { type: "object", additionalProperties: true },
        run: (input, ctx) => {
          stamped.push({ input, by: ctx.actor });
          return "Stamped.";
        },
      }),
    },
  },
  adapters: { llm: { s: script } },
});

/** A space with a workflow of four columns, Ana's, where Bob edits. */
async function jobs(make: () => Store | Promise<Store>) {
  told = [];
  answers = [];
  stamped = [];
  const rt = await start(make, [routines, columnActions, placed, app]);
  const { space } = await rt.call<{ space: string }>("space.create", { name: "Work" }, {
    actor: ana,
  });
  await join(rt, space, bob, "editor", ana);
  const { workflow } = await rt.call<{ workflow: string }>("workflow.create", {
    in: space,
    name: "Jobs",
    columns: ["To do", "Checking", "Review", "Done"].map((name) => ({ name })),
    fields: [{ name: "Site", type: "link" }, { name: "Pages", type: "number" }],
  }, { actor: ana });
  const settle = async () => {
    do {
      await rt.idle();
      await new Promise((resolve) => setTimeout(resolve, 10));
    } while (rt.stats().pending > 0);
  };
  return {
    rt,
    space,
    workflow,
    settle,
    /** An action of a column: what it does, over a message to North. */
    act: async (column: string, input: Record<string, unknown> = {}, actor: Actor = ana) =>
      (await rt.call<{ routine: string }>("routine.create", {
        in: space,
        schedule: entering(workflow, column),
        name: `On ${column}`,
        ...(input.tool || input.routine ? {} : { text: "Look at {card.title}", agent: "north" }),
        post: "card",
        ...input,
      }, { actor })).routine,
    add: async (title: string, more: Record<string, unknown> = {}, actor: Actor = ana) =>
      (await rt.call<{ card: string }>("card.create", { workflow, title, ...more }, { actor }))
        .card,
    move: (card: string, column: string, more: Record<string, unknown> = {}, actor = ana) =>
      rt.call("card.move", { card, column, ...more }, { actor }),
    update: (change: Record<string, unknown>, actor = ana) =>
      rt.call("workflow.update", { workflow, ...change }, { actor }),
    /** Its columns but these, as its people's form gives them back. */
    without: async (...ids: string[]) =>
      (await peekAs(rt, ana, space)).workflows.find((b) => b._id === workflow)!.columns
        .filter((c) => !ids.includes(c.id)),
    card: async (id: string) => (await peekAs(rt, ana, space)).cards.find((c) => c._id === id)!,
    runs: (routine: string) =>
      rt.query<RoutineRun[]>("routine.runs", { routine, limit: 100 }, { actor: ana }),
    listed: async (routine: string) =>
      (await rt.query<ListedRoutine[]>("routine.list", { in: space }, { actor: ana }))
        .find((r) => r._id === routine)!,
  };
}
type Jobs = Awaited<ReturnType<typeof jobs>>;

const outcomes = async (at: Jobs, routine: string) =>
  (await at.runs(routine)).map((r) => r.outcome);
const refused = async (promise: Promise<unknown>, says: RegExp, code: string) => {
  const error = await failure(promise);
  assert.equal(error.code, code, error.message);
  assert.match(error.message, says);
};

for (const [name, make] of Object.entries(everyStore)) {
  const each = (said: string, run: (at: Jobs) => Promise<void>) =>
    test(`${name}: ${said}`, async () => {
      const at = await jobs(make);
      try {
        await run(at);
      } finally {
        await at.rt.close();
      }
    });

  each(
    "a card entering a column starts its actions; any other change to it starts none",
    async (at) => {
      const asks = await at.act("checking", {
        text: "Check {card.fields.site} for “{card.title}”",
        paused: true,
      });
      const stamps = await at.act("checking", {
        tool: { name: "stamp", input: { pages: "{card.fields.pages}" } },
      });
      const card = await at.add("Harbor", {
        fields: { site: "https://harbor.example", pages: 12 },
      });
      await at.move(card, "checking", {}, bob);
      await at.settle();
      // Paused, one does nothing; the column's other one goes, as whoever set it up.
      assert.deepEqual([await outcomes(at, asks), await outcomes(at, stamps)], [[], ["done"]]);
      assert.deepEqual(stamped.map((s) => [s.input, s.by?.id, s.by?.in]), [
        [{ pages: 12 }, "ana", at.space],
      ]);

      await at.rt.call("routine.resume", { routine: asks }, { actor: ana });
      const other = await at.add("Bay", { column: "checking" });
      await at.settle();
      assert.deepEqual((await at.runs(asks)).map((r) => [r.outcome, r.event, r.about?.id]), [
        ["sent", "card.created", other],
      ]);
      const before = (await at.runs(stamps)).length;
      // Up and down its column, renamed, a field: it was there already.
      await at.move(other, "checking", { at: "top" });
      await at.rt.call("card.move", { card, after: other }, { actor: ana });
      await at.rt.call("card.update", { card, title: "Harbor 2", fields: { pages: 3 } }, {
        actor: ana,
      });
      // Out of it, to a column with none.
      await at.move(other, "done");
      await at.settle();
      assert.deepEqual([(await at.runs(asks)).length, (await at.runs(stamps)).length], [1, before]);

      // Back in it: once more, in the same chat for the same card.
      await at.move(other, "checking");
      await at.move(card, "to-do");
      await at.move(card, "checking");
      await at.settle();
      const all = await at.runs(asks);
      const chats = (id: string) => all.filter((r) => r.about?.id === id).map((r) => r.thread);
      assert.deepEqual([chats(other).length, new Set(chats(other)).size, chats(card).length], [
        2,
        1,
        1,
      ]);
      assert.notEqual(chats(card)[0], chats(other)[0]);
      assert.ok(
        told.some((said) =>
          said.split("\n")[0].endsWith("Check https://harbor.example for “Harbor 2”") &&
          said.includes('"pages": 3')
        ),
      );
    },
  );

  each("fifty cards moved at once make fifty runs, one each", async (at) => {
    const routine = await at.act("checking", {
      tool: { name: "stamp", input: { id: "{card._id}" } },
    });
    const cards = await Promise.all(
      Array.from({ length: 50 }, (_, i) => at.add(`Card ${i}`, { column: "done" })),
    );
    // In one commit: the column they're in goes, and they go to the one with the action.
    await at.update({ columns: await at.without("done"), into: "checking" });
    await at.settle();
    const runs = await at.runs(routine);
    assert.equal(runs.length, 50);
    assert.deepEqual(new Set(runs.map((r) => r.outcome)), new Set(["done"]));
    assert.deepEqual(stamped.map((s) => (s.input as { id: string }).id).sort(), [...cards].sort());

    // And each on its own, all at the same moment.
    await Promise.all(cards.map((card) => at.move(card, "review")));
    await Promise.all(cards.map((card) => at.move(card, "checking")));
    await at.settle();
    assert.equal((await at.listed(routine)).runs, 100);
    assert.equal(stamped.length, 100);
  });

  each("columns whose agents move cards to each other stop where they began", async (at) => {
    const to = (column: string) => `tool move_card {"card": "{card._id}", "column": "${column}"}`;
    const checks = await at.act("checking", { text: to("review") });
    const reviews = await at.act("review", { text: to("checking"), agent: "south" }, bob);
    const card = await at.add("Harbor");
    await at.move(card, "checking");
    await at.settle();
    // Checked, reviewed, back in Checking: which isn't started again by its own work.
    assert.equal((await at.card(card)).column, "checking");
    assert.deepEqual([await outcomes(at, checks), await outcomes(at, reviews)], [
      ["refused", "sent"],
      ["sent"],
    ]);
    // Someone moving it there starts it all again.
    await at.move(card, "to-do");
    await at.move(card, "checking", {}, bob);
    await at.settle();
    assert.equal((await at.runs(checks)).filter((r) => r.outcome === "sent").length, 2);
    assert.equal((await at.runs(reviews)).length, 2);
    // One that moves its own card within its column, or out and back, isn't either.
    const loops = await at.act("done", { text: to("done") });
    await at.move(card, "done");
    await at.settle();
    assert.deepEqual(await outcomes(at, loops), ["sent"]);
  });

  each(
    "a column runs another routine about its card, and one runs now about any card",
    async (at) => {
      const stamps = await at.act("done", {
        tool: { name: "stamp", input: { on: "{card.title}" } },
      });
      const runs = await at.act("checking", { routine: stamps });
      const card = await at.add("Harbor", { column: "checking" });
      await at.settle();
      assert.deepEqual([await outcomes(at, runs), await outcomes(at, stamps)], [["done"], [
        "done",
      ]]);
      const now = (about?: string, actor = ana) =>
        at.rt.call<{ outcome: string }>("routine.run", {
          routine: stamps,
          ...(about ? { about: { collection: "card", id: about } } : {}),
        }, { actor });
      assert.equal((await now(card)).outcome, "done");
      assert.deepEqual(stamped.map((s) => s.input), [{ on: "Harbor" }, { on: "Harbor" }]);
      await refused(now(), /say what to run it about/, "invalid");
      await refused(now(card, bob), /Only ana, who made/, "forbidden");
      await refused(now("nope"), /isn't in this routine's space/, "invalid");
    },
  );

  each(
    "a writer of the space sets one up: no viewer, stranger, contact or agent from outside",
    async (at) => {
      await join(at.rt, at.space, cy, "viewer", ana);
      await refused(at.act("checking", {}, cy), /may write in this space/, "forbidden");
      const dee: Actor = { kind: "person", id: "dee" };
      await refused(at.act("checking", {}, dee), /may write in this space/, "forbidden");
      assert.equal(
        (await failure(at.act("checking", {}, { kind: "contact", id: "x" }))).code,
        "forbidden",
      );
      assert.equal(
        (await failure(at.act("checking", {}, { kind: "agent", id: "north", for: bob }))).code,
        "forbidden",
      );
      const mine = await at.act("checking", {}, bob);
      assert.equal((await at.listed(mine)).by, "bob");

      // An agent from outside, asked by a writer, has no way to make one.
      await works(at.rt, "hired", at.space);
      const wanted = { text: "Hi", schedule: entering(at.workflow, "done") };
      await at.rt.call("chat.send", {
        in: at.space,
        to: ["hired"],
        text: `tool schedule_routine ${JSON.stringify(wanted)}`,
      }, { actor: ana });
      await at.settle();
      assert.equal(
        (await at.rt.query<unknown[]>("routine.list", { in: at.space }, { actor: ana })).length,
        1,
      );
      assert.deepEqual(await at.rt.query("approval.pending", {}, { actor: ana }), []);
      // But who moves a card in may be anyone who can: an agent for its person too.
      const card = await at.add("Harbor");
      await at.rt.call("chat.send", {
        in: at.space,
        to: ["south"],
        text: `tool move_card {"card": "${card}", "column": "Checking"}`,
      }, { actor: ana });
      await at.settle();
      assert.deepEqual(await outcomes(at, mine), ["sent"]);
    },
  );

  each("its work stays in its space", async (at) => {
    const { space: other } = await at.rt.call<{ space: string }>("space.create", { name: "Else" }, {
      actor: ana,
    });
    const { workflow: theirs } = await at.rt.call<{ workflow: string }>("workflow.create", {
      in: other,
      name: "Secret",
    }, { actor: ana });
    const secret = await at.rt.call<{ card: string }>("card.create", {
      workflow: theirs,
      title: "Merger",
    }, { actor: ana });
    await at.act("checking", { text: `tool read_workflow {"in": "${other}"}` });
    await at.act("review", { text: `tool move_card {"card": "${secret.card}", "column": "Done"}` });
    const card = await at.add("Harbor");
    await at.move(card, "checking");
    await at.move(card, "review");
    await at.settle();
    assert.equal(answers.length, 2);
    assert.doesNotMatch(answers.join("\n"), /Merger|Secret/);
    assert.equal((await peekAs(at.rt, ana, other)).cards[0].column, "backlog");
    // Nor does another space's card, in a column of the same name, start it here.
    const before = answers.length;
    await at.rt.call("card.move", { card: secret.card, column: "review" }, { actor: ana });
    await at.settle();
    assert.equal(answers.length, before);
  });

  each(
    "a column or a field one uses asks before it's taken off; gone, it pauses and says why",
    async (at) => {
      const checks = await at.act("checking", { name: "Check", text: "See {card.fields.site}" });
      const reviews = await at.act("review", { name: "Review", paused: true });
      // Its filter names the field; and one held to both columns.
      const both = await at.act("done", {
        name: "Both",
        schedule: {
          kind: "event",
          on: "card.updated",
          where: {
            "doc.workflow": at.workflow,
            "doc.column": { $in: ["checking", "done"] },
            "doc.fields.pages": { $gt: 3 },
          },
        },
      });
      await refused(
        at.update({ columns: await at.without("checking") }),
        /“Checking” is used by the routine “Check” and the routine “Both”\./,
        "in_use",
      );
      await refused(
        at.update({ fields: [] }),
        /“Site” is used by the routine “Check”\. “Pages” is used by the routine “Both”\./,
        "in_use",
      );
      // Renaming one is nothing to them, and nor is a column nobody uses.
      await at.update({
        columns: (await at.without("to-do")).map((c) =>
          c.id === "checking" ? { ...c, name: "Looking" } : c
        ),
      });
      await at.settle();
      assert.equal((await at.listed(checks)).paused, undefined);

      // Bob takes it off, who may not change Ana's routine.
      await at.update({ columns: await at.without("checking"), confirm: true }, bob);
      await at.settle();
      const paused = await at.listed(checks);
      assert.ok(paused.paused);
      assert.equal(paused.pausedFor, "Its column was taken off “Jobs”.");
      // The one that has another column still goes on.
      assert.equal((await at.listed(both)).paused, undefined);
      const resume = (routine: string) => at.rt.call("routine.resume", { routine }, { actor: ana });
      await refused(resume(checks), /Its column was taken off “Jobs”\. Bring it back/, "invalid");
      await refused(at.act("checking"), /Its column was taken off/, "invalid");
      // Back by its name, or the routine at another column, it turns on again.
      await at.update({ columns: [...await at.without(), { name: "Checking" }] });
      await resume(checks);
      await at.update({ columns: await at.without("checking"), confirm: true });
      await at.settle();
      await at.rt.call("routine.update", {
        routine: checks,
        schedule: entering(at.workflow, "review"),
      }, {
        actor: ana,
      });
      await resume(checks);
      assert.equal((await at.listed(checks)).pausedFor, undefined);

      // Archived, its workflow's routines pause; one paused by hand keeps its own word.
      await at.update({ archived: true });
      await at.settle();
      assert.equal((await at.listed(checks)).pausedFor, "Its workflow, “Jobs”, is archived.");
      assert.ok((await at.listed(both)).pausedFor);
      assert.equal((await at.listed(reviews)).pausedFor, undefined);
      await refused(resume(reviews), /is archived/, "invalid");
      await at.update({ archived: false });
      await resume(checks);
      await at.rt.call("workflow.delete", { workflow: at.workflow }, { actor: ana });
      await at.settle();
      assert.equal((await at.listed(checks)).pausedFor, "Its workflow was deleted.");
      await refused(resume(checks), /Its workflow was deleted/, "invalid");
    },
  );

  each("an agent that reads the workflow is told which columns start work", async (at) => {
    await at.act("checking", { name: "Check" });
    await at.act("checking", { name: "Stamp", tool: { name: "stamp" } });
    await at.act("review", { name: "Review", paused: true });
    await at.rt.call("chat.send", { in: at.space, to: ["north"], text: "tool read_workflow {}" }, {
      actor: ana,
    });
    await at.settle();
    const [read] = answers;
    assert.match(
      read,
      /## Checking \(0\)\nA card that enters it starts the routine “Check” and the routine “Stamp”\./,
    );
    assert.equal(read.split("A card that enters it").length, 2);
  });
}
