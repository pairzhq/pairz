/**
 * What agents know of their space's workflows each turn (the `workflows` context): what each is for
 * and its cards under way or blocked, by their columns' stages, told when it changes, in a
 * subthread too, and again once history's summaries take what they were told.
 */
import assert from "node:assert/strict";
import { defineFeature, type Runtime } from "pairz";
import type { Prompt } from "pairz/features/chat";
import { history } from "pairz/features/history";
import { test } from "pairz/testing";
import type { Column } from "../../features/workflows/contract.ts";
import { ana, prompts, start, stores } from "./start.ts";

/** What `agent` would be told of the workflows next in `thread`: nothing when it knows it. */
async function told(rt: Runtime, thread: string, agent = "north") {
  const prompt = await rt.query<Prompt>("thread.prompt", { thread, agent }, { actor: ana });
  return prompt.turn.find((c) => c.name === "workflows")?.text
    .replace(/^<context name="workflows">\n|\n<\/context>$/g, "");
}

/** Whether what the agent is sent in `thread` says `words`, what it was told before included. */
const knows = async (rt: Runtime, thread: string, words: string) =>
  // As the app's own code: what an agent was told is its own, left out of what people read.
  JSON.stringify(await rt.query<Prompt>("thread.prompt", { thread, agent: "north" }))
    .includes(words);

const say = async (rt: Runtime, at: Record<string, unknown>, text: string) => {
  const { thread } = await rt.call<{ thread: string }>("chat.send", { ...at, text }, {
    actor: ana,
  });
  await rt.idle();
  return thread;
};

const spaceOf = async (rt: Runtime) =>
  (await rt.call<{ space: string }>("space.create", { name: "Lab" }, { actor: ana })).space;

async function workflowOf(rt: Runtime, space: string, input: Record<string, unknown>) {
  const made = await rt.call<{ workflow: string; columns: Column[] }>("workflow.create", {
    in: space,
    ...input,
  }, { actor: ana });
  const card = async (title: string, column: string, more = {}) =>
    (await rt.call<{ card: string }>("card.create", {
      workflow: made.workflow,
      title,
      column,
      ...more,
    }, { actor: ana })).card;
  return { workflow: made.workflow, card };
}

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: an agent knows its space's workflows: their goals, and what's doing or blocked`, async () => {
    const rt = await start(make);
    try {
      const space = await spaceOf(rt);
      const thread = await say(rt, { in: space }, "hello");
      assert.equal(await told(rt, thread), undefined, "no workflows, nothing to tell");

      const ideas = await workflowOf(rt, space, { name: "Ideas" });
      await ideas.card("Try glass", "backlog");
      const lab = await workflowOf(rt, space, {
        name: "Milestones",
        description: "Find what makes it stick.\nOne at a time.",
        columns: [
          { name: "Next" },
          { name: "Lab work", stage: "doing" },
          { name: "Paused" },
          { name: "Done" },
        ],
      });
      const second = await lab.card("Second result", "lab-work", { assignee: "agent:north" });
      const third = await lab.card("Third result", "paused");
      await lab.card("Fourth result", "next");
      await lab.card("First result", "done");
      assert.equal(
        await told(rt, thread),
        "This space's workflows, with what each is for and its cards under way or blocked " +
          "(read_workflow has the rest):\n" +
          `- “Milestones” (/workflow/${lab.workflow}): Find what makes it stick. One at a time.\n` +
          `  - Lab work: “Second result” [${second}], for north\n` +
          `  - Paused: “Third result” [${third}]\n` +
          `- “Ideas” (/workflow/${ideas.workflow})`,
      );

      // Told as its next turn starts, then not again until it says something else.
      await say(rt, { thread }, "go on");
      assert.equal(await told(rt, thread), undefined);
      await ideas.card("Try wood", "backlog");
      assert.equal(await told(rt, thread), undefined, "a card nobody works on changes nothing");
      await rt.call("card.move", { card: second, column: "done" }, { actor: ana });
      const now = (await told(rt, thread))!;
      assert.ok(!now.includes("Second result") && now.includes("Third result"));

      // Another space's agents aren't told, nor is one archived.
      const elsewhere = await say(rt, { in: await spaceOf(rt) }, "hello");
      assert.equal(await told(rt, elsewhere), undefined);
      for (const workflow of [ideas.workflow, lab.workflow]) {
        await rt.call("workflow.update", { workflow, archived: true }, { actor: ana });
      }
      assert.equal(await told(rt, thread), undefined);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a workflow with many cards under way says how many more, and hides no other's`, async () => {
    const rt = await start(make);
    try {
      const space = await spaceOf(rt);
      const small = await workflowOf(rt, space, { name: "Milestones" });
      await small.card("The one that matters", "blocked");
      const big = await workflowOf(rt, space, { name: "Tasks" });
      for (let n = 0; n < 30; n++) await big.card(`Task ${n} ${"x".repeat(250)}`, "doing");
      const thread = await say(rt, { in: space }, "hello");
      // One more among those it doesn't list says nothing new; another it does, all of it again.
      await big.card("One more", "doing");
      assert.equal(await told(rt, thread), undefined);
      await small.card("Next", "doing");
      const text = (await told(rt, thread))!;
      assert.match(text, /The one that matters/);
      assert.equal(text.match(/ {2}- Doing: “Task/g)?.length, 12);
      assert.match(text, / {2}- and more/);
      assert.ok(text.length < 3_000, `${text.length} characters`);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a card that moves adds to the prompt, and leaves what was sent as it was`, async () => {
    const rt = await start(make);
    try {
      const space = await spaceOf(rt);
      const { card } = await workflowOf(rt, space, { name: "Milestones", description: "The goal" });
      const [first, second] = [await card("First", "doing"), await card("Second", "blocked")];
      const thread = await say(rt, { in: space }, "hello");
      const move = (card: string, to: Record<string, unknown>) =>
        rt.call("card.move", { card, ...to }, { actor: ana });
      const spoken = async () => {
        await say(rt, { thread }, "go on");
        const text = JSON.stringify(prompts.at(-1)!.at(-1));
        return text.includes("The goal");
      };
      assert.equal(await spoken(), false, "nothing new to say");
      await move(first, { column: "done" });
      assert.equal(await spoken(), true, "said again, at the end");
      // By an agent too, in the middle of its turn.
      await say(rt, { thread }, `tool move_card {"card":"${second}","column":"Doing"}`);
      assert.equal(await spoken(), true);
      await move(second, { column: "blocked" });
      const third = await card("Third", "blocked");
      assert.equal(await spoken(), true);
      // Dragged within its column, it means nothing else.
      await move(third, { column: "blocked", at: "top" });
      assert.equal(await spoken(), false);

      // Each call starts with all of the one before, so the model's cache holds.
      const sent = prompts.map((all) =>
        all.map(({ cache: _, ...m }: Record<string, unknown>) => JSON.stringify(m)).join("")
      );
      assert.ok(sent.length >= 7);
      for (let n = 1; n < sent.length; n++) assert.ok(sent[n].startsWith(sent[n - 1]), `call ${n}`);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a subthread knows them, and history's summaries don't take them away`, async () => {
    const summarized = defineFeature({
      name: "summarized",
      requires: ["history"],
      resources: {
        history: { summarizer: "s/one", line: 40, tail: [60, 120], outline: [80, 160] },
      },
    });
    const rt = await start(make, [history, summarized]);
    try {
      const space = await spaceOf(rt);
      const { card } = await workflowOf(rt, space, { name: "Milestones", description: "The goal" });
      await card("The one that matters", "doing");
      const thread = await say(rt, { in: space }, "hello");
      assert.equal(await told(rt, thread), undefined, "told in its first turn");

      const [first] = await rt.query<{ _id: string }[]>("message.history", { thread }, {
        actor: ana,
      });
      const sub = await say(rt, { under: first._id }, "look into this");
      assert.ok(await knows(rt, sub, "The one that matters"), "in its subthread too");

      // Said once, it isn't in every message: only again when what it was told has left the prompt.
      let again = 0;
      for (let n = 0; n < 12; n++) {
        if (await told(rt, thread)) again++;
        await say(rt, { thread }, `message number ${n}, long enough to fill the tail`);
        assert.ok(await knows(rt, thread, "The one that matters"), `known after message ${n}`);
      }
      assert.ok(again > 0 && again < 6, `told again ${again} times of 12`);
    } finally {
      await rt.close();
    }
  });
}
