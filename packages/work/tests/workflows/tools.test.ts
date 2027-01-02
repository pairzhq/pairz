/**
 * Workflows' tools, end to end: an agent in a space's conversation lists the
 * workflows there, makes one, adds cards (in a column named loosely, owned by
 * itself, another agent or a person named by email), moves them (by id or
 * title, top or bottom), changes them (empty clears), and reads the workflow
 * back; names that match nobody, columns that don't exist, and other
 * spaces' workflows and cards are said plainly. Each answer reads back as its
 * View in the conversation shows it (`heard`).
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import type { Actor, Runtime } from "pairz";
import { heard } from "../../features/workflows/lib/said.ts";
import { ana, ask, bob, failure, join, outputs, peekAs, start, stores } from "./start.ts";

/** Has the agent call `name`, which waits for ana's yes before it writes in `to`: her question. */
async function asks(rt: Runtime, at: { in?: string; thread?: string }, name: string, input = {}) {
  const sent = await rt.call<{ thread: string }>(
    "chat.send",
    { ...at, text: `tool ${name} ${JSON.stringify(input)}` },
    { actor: ana },
  );
  await rt.idle();
  at.thread = sent.thread;
  delete at.in;
  assert.deepEqual(outputs.splice(0), [], `${name} waits for her yes`);
  const [asked] = await rt.query<{ _id: string; detail: string }[]>("approval.pending", {}, {
    actor: ana,
  });
  assert.equal(asked.detail, "Launch");
  return asked._id;
}

/** Ana answers `approval`; what the call that waited answered then. */
async function answers(rt: Runtime, approval: string, answer: string) {
  await rt.call("chat.approve", { approval, answer }, { actor: ana });
  await rt.idle();
  return outputs.splice(0);
}

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: an agent keeps its space's workflow: lists, makes, adds, moves, changes, reads`, async () => {
    const rt = await start(make);
    try {
      const { space } = await rt.call<{ space: string }>("space.create", { name: "Launch" }, {
        actor: ana,
      });
      await join(rt, space, bob, "editor", ana);
      const chat = { in: space } as { in?: string; thread?: string };

      assert.match(await ask(rt, chat, "list_workflows"), /No workflows in this space yet/);
      assert.match(await ask(rt, chat, "read_workflow"), /no workflow in this space yet/);

      const made = await ask(rt, chat, "create_workflow", {
        name: "Launch plan",
        description: "Everything for the launch",
      });
      const workflow = heard(made).workflows[0];
      assert.equal(workflow.name, "Launch plan");
      assert.match(
        made,
        /^Made the workflow “Launch plan” \(\/workflow\/\w+\), with columns Backlog, To do/,
      );
      assert.equal((await peekAs(rt, ana, space)).workflows[0].by, "agent:north");

      // Cards: a column named loosely; owned by the agent itself, another agent, a person.
      const pricing = await ask(rt, chat, "create_card", {
        title: "Ship pricing page",
        column: "to-do",
        assignee: "me",
        labels: ["web"],
        due: "2026-11-02",
      });
      assert.match(
        pricing,
        /^Created “Ship pricing page” \[\w+\] in To do, for North — on “Launch plan” \(\/workflow\/\w+\)\.$/,
      );
      const pricingId = heard(pricing).card!;
      assert.deepEqual(heard(pricing), {
        ok: true,
        head: "Created “Ship pricing page” in To do, for North",
        workflows: [workflow],
        card: pricingId,
      });
      const faq = await ask(rt, chat, "create_card", {
        title: "Write the FAQ",
        assignee: "bob@example.com",
      });
      assert.match(faq, /in Backlog, for Bob \(bob@example\.com\)/);
      assert.match(
        await ask(rt, chat, "create_card", { title: "Test the checkout", assignee: "South" }),
        /for South/,
      );
      assert.match(
        await ask(rt, chat, "create_card", { title: "Hire", assignee: "bob" }),
        /for Bob/,
      );
      const nobody = await ask(rt, chat, "create_card", { title: "Legal", assignee: "West" });
      assert.match(nobody, /^Nobody called “West” is in this space\. Here: .*Bob.*North.*South/);
      assert.equal(heard(nobody).ok, false);
      assert.match(
        await ask(rt, chat, "create_card", { title: "Legal", column: "Later" }),
        /has no column “Later”\. Its columns: Backlog, To do, Doing, Blocked, In review, Done/,
      );

      // Moves: by id, by title, to the top.
      assert.match(
        await ask(rt, chat, "move_card", { card: pricingId, column: "Doing" }),
        /^Moved “Ship pricing page” \[\w+\] from To do to Doing — on “Launch plan”/,
      );
      const top = await ask(rt, chat, "move_card", {
        card: "write the faq",
        column: "doing",
        at: "top",
      });
      assert.match(top, /from Backlog to Doing \(at the top\)/);
      assert.equal(heard(top).head, "Moved “Write the FAQ” from Backlog to Doing (at the top)");
      assert.match(
        await ask(rt, chat, "move_card", { card: "Nothing like it", column: "Done" }),
        /^No card “Nothing like it” here/,
      );

      // Changes: empty clears; what changed is said.
      const updated = await ask(rt, chat, "update_card", {
        card: pricingId,
        assignee: "",
        due: null,
        labels: ["web", "launch"],
        description: "Done when /pricing is live with the three plans.",
      });
      assert.match(
        updated,
        /^Updated “Ship pricing page” \[\w+\]: description written, unassigned, labels web, launch, due date cleared — on/,
      );
      const card = (await peekAs(rt, ana, space)).cards.find((c) => c._id === pricingId)!;
      assert.equal(card.assignee, undefined);
      assert.equal(card.due, undefined);
      assert.deepEqual(card.labels, ["web", "launch"]);
      assert.equal(card.updatedBy, "agent:north");

      const read = await ask(rt, chat, "read_workflow", { workflow: "launch plan" });
      assert.match(read, /^Workflow “Launch plan” \(\/workflow\/\w+\): 6 columns, 4 cards\./);
      assert.match(read, /About: Everything for the launch/);
      assert.match(
        read,
        /## Doing \(2\)\n- \[\w+\] Write the FAQ · Bob \(bob@example\.com\)\n- \[\w+\] Ship pricing page · unassigned · labels: web, launch\n {2}Done when \/pricing is live/,
      );
      assert.match(read, /## Blocked \(0\)\n\(empty\)/);
      const listed = await ask(rt, chat, "list_workflows");
      assert.match(
        listed,
        /1 workflow in this space:\n- “Launch plan” \(\/workflow\/\w+\): 4 cards \(Backlog 2, Doing 2\)/,
      );

      // Another space's workflow and cards are nowhere to be found from here.
      const { space: personal } = await rt.call<{ space: string }>("space.personal", {}, {
        actor: ana,
      });
      const { workflow: privateWorkflow } = await rt.call<{ workflow: string }>("workflow.create", {
        in: personal,
        name: "Private",
      }, { actor: ana });
      const { card: secret } = await rt.call<{ card: string }>("card.create", {
        workflow: privateWorkflow,
        title: "Weekend plans",
      }, { actor: ana });
      assert.match(
        await ask(rt, chat, "read_workflow", { workflow: "Private" }),
        /^No workflow “Private” in this space\. Its workflows: “Launch plan”/,
      );
      assert.match(
        await ask(rt, chat, "move_card", { card: secret, column: "Done" }),
        /^No card/,
      );
      assert.match(
        await ask(rt, chat, "update_card", { card: "Weekend plans", title: "Mine now" }),
        /^No card/,
      );
      const untouched = (await peekAs(rt, ana, personal)).cards[0];
      assert.equal(untouched.title, "Weekend plans");
      assert.equal(untouched.column, "backlog");
    } finally {
      await rt.close();
    }
  });

  test(`${name}: people show by their names, never the ids they signed in with`, async () => {
    const rt = await start(make);
    try {
      const { space } = await rt.call<{ space: string }>("space.create", { name: "Launch" }, {
        actor: ana,
      });
      // Someone signed in with Google: their id says nothing, their name does.
      const dee: Actor = { kind: "person", id: "google:1139" };
      await rt.call("person.set", { person: dee.id, email: "dee@example.com", name: "Dee Ray" });
      const { invitation } = await rt.call<{ invitation: string }>("invitation.send", {
        space,
        email: "dee@example.com",
        role: "editor",
      }, { actor: ana });
      await rt.call("invitation.accept", { invitation }, { actor: dee });
      await rt.idle();
      const chat = { in: space } as { in?: string; thread?: string };
      await ask(rt, chat, "create_workflow", { name: "Launch plan" });
      assert.match(
        await ask(rt, chat, "create_card", { title: "Write the FAQ", assignee: "Dee" }),
        /for Dee Ray \(dee@example\.com\)/,
      );
      const read = await ask(rt, chat, "read_workflow");
      assert.match(read, /Write the FAQ · Dee Ray \(dee@example\.com\)/);
      assert.doesNotMatch(read, /google:1139/);

      // Gone from the space, their cards still say who they were.
      await rt.call("member.remove", { space, member: dee }, { actor: ana });
      const after = await ask(rt, chat, "read_workflow");
      assert.match(after, /Write the FAQ · Dee Ray\n/);
      assert.doesNotMatch(after, /google:1139/);
      assert.match(
        await ask(rt, chat, "create_card", { title: "Hire", assignee: "Dee" }),
        /^Nobody called “Dee” is in this space/,
      );
      const refused = await failure(
        rt.call("card.create", {
          workflow: (await peekAs(rt, ana, space)).workflows[0]._id,
          title: "Hire",
          assignee: `person:${dee.id}`,
        }, { actor: ana }),
      );
      assert.equal(refused.message, "Dee Ray isn't in this space.");
    } finally {
      await rt.close();
    }
  });
}

test("from Personal, an agent keeps another space's workflow once its person says yes; from a shared one, it can't", async () => {
  const rt = await start(stores.memory);
  try {
    const { space: personal } = await rt.call<{ space: string }>("space.personal", {}, {
      actor: ana,
    });
    const { space: launch } = await rt.call<{ space: string }>("space.create", { name: "Launch" }, {
      actor: ana,
    });
    await join(rt, launch, bob, "editor", ana);
    const mine = { in: personal } as { in?: string; thread?: string };

    // From ana's Personal space, a workflow in Launch would show Launch's people what her work
    // there may draw on: the call waits for her yes.
    const asked = await asks(rt, mine, "create_workflow", { in: launch, name: "Launch plan" });
    assert.deepEqual((await peekAs(rt, bob, launch)).workflows, []);
    // Once she says yes, the same call runs, as itself: Launch's workflow, for Launch's people.
    const [made] = await answers(rt, asked, "once");
    assert.match(made, /^Made the workflow “Launch plan”/);
    const seen = await peekAs(rt, bob, launch);
    assert.deepEqual(seen.workflows.map((b) => [b.name, b.by]), [["Launch plan", "agent:north"]]);
    // Reading it from there needs nothing; changing it, her yes again: a no changes nothing.
    assert.match(
      await ask(rt, mine, "list_workflows", { in: launch }),
      /^1 workflow in that space:\n- “Launch plan” .*: no cards yet/,
    );
    await answers(rt, await asks(rt, mine, "create_card", { in: launch, title: "Ship" }), "deny");
    assert.deepEqual((await peekAs(rt, bob, launch)).cards, []);

    // From a space ana shares with bob: only that space.
    const { space: team } = await rt.call<{ space: string }>("space.create", { name: "Team" }, {
      actor: ana,
    });
    await join(rt, team, bob, "editor", ana);
    assert.match(
      await ask(rt, { in: team }, "list_workflows", { in: launch }),
      /You can't read the space/,
    );
  } finally {
    await rt.close();
  }
});
