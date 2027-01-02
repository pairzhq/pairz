/**
 * What's stored says workflow where it said board (lib/renamed.ts), one document at a time: each
 * of other features' that names one, and back; only names, and only once.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import { reshapes, saidAs } from "../../features/workflows/lib/renamed.ts";

/** Said now, back as it was, and again the same. */
function goes(
  collection: string,
  was: Record<string, unknown>,
  is: Record<string, unknown>,
) {
  assert.deepEqual(saidAs(collection, was), is);
  assert.deepEqual(saidAs(collection, is, true), was);
  assert.deepEqual(saidAs(collection, is), is);
}

test("a routine starts on a card's workflow, and says it in what it asks", () => {
  const now = [{ changed: { $exists: false } }, { changed: "column" }];
  goes("routine", {
    schedule: {
      kind: "event",
      on: ["card.created", "card.updated"],
      where: { $and: [{ "doc.board": { $in: ["b1"] } }], "doc.column": "done", $or: now },
    },
    text: "Look at {card.title} on {doc.board}, {card.board}, for the board {board}",
    chatName: "{card.board} {name}",
  }, {
    schedule: {
      kind: "event",
      on: ["card.created", "card.updated"],
      where: { $and: [{ "doc.workflow": { $in: ["b1"] } }], "doc.column": "done", $or: now },
    },
    text: "Look at {card.title} on {doc.workflow}, {card.workflow}, for the board {board}",
    chatName: "{card.workflow} {name}",
  });
  goes("routine", {
    schedule: { kind: "event", on: "board.updated" },
    tool: { name: "update_board", input: { board: "{board.name}", fields: [{ name: "board" }] } },
  }, {
    schedule: { kind: "event", on: "workflow.updated" },
    tool: {
      name: "update_workflow",
      input: { workflow: "{workflow.name}", fields: [{ name: "board" }] },
    },
  });
});

test("another collection's own board, and a tool that isn't ours, stay as they are", () => {
  const doc = {
    schedule: { kind: "event", on: "task.updated", where: { "doc.board": "b1" } },
    tool: { name: "trello__create_board", input: { board: "{doc.board}", tool: "create" } },
  };
  assert.equal(saidAs("routine", doc), doc);
  assert.equal(saidAs("document", doc), doc);
  const price = { on: "task.updated", where: { "doc.board": "b1" }, price: 1 };
  assert.equal(saidAs("priceRule", price), price);
});

test("agents' tools, a key's scope and prices say it by its names", () => {
  goes("agent", { tools: ["read_board", "create_card"] }, {
    tools: ["read_workflow", "create_card"],
  });
  goes("agent", { tools: { add: ["list_boards"], remove: ["create_board"] } }, {
    tools: { add: ["list_workflows"], remove: ["create_workflow"] },
  });
  goes("api_key", {
    scope: { call: ["board.create", "card.move"], read: ["board", "card"], view: ["boards.tab"] },
  }, {
    scope: {
      call: ["workflow.create", "card.move"],
      read: ["workflow", "card"],
      view: ["workflows.tab"],
    },
  });
  goes("priceRule", {
    on: "card.updated",
    where: { "doc.board": "b1", "doc.column": "done" },
    once: "doc._id",
    price: { $multiply: ["$doc.fields.pages", 2] },
  }, {
    on: "card.updated",
    where: { "doc.workflow": "b1", "doc.column": "done" },
    once: "doc._id",
    price: { $multiply: ["$doc.fields.pages", 2] },
  });
});

test("work that waits on someone goes on by the names there are; what's past stays", () => {
  const calls = [
    { id: "1", name: "update_board", input: { board: "Jobs" }, output: "", asked: "q" },
    { id: "2", name: "call_tool", input: { name: "move_card", arguments: { board: "Jobs" } } },
  ];
  goes("message", { awaits: ["q\nana"], toolCalls: calls }, {
    awaits: ["q\nana"],
    toolCalls: [
      { id: "1", name: "update_workflow", input: { workflow: "Jobs" }, output: "", asked: "q" },
      { id: "2", name: "call_tool", input: { name: "move_card", arguments: { workflow: "Jobs" } } },
    ],
  });
  const past = { toolCalls: calls };
  assert.equal(saidAs("message", past), past);
  const call = { id: "1", name: "create_card", input: { board: "b1" } };
  goes("routineRun", { outcome: "waiting", call }, {
    outcome: "waiting",
    call: { ...call, input: { workflow: "b1" } },
  });
  goes("approval", { work: "board", on: "board:b1", detail: "Jobs" }, {
    work: "workflow",
    on: "workflow:b1",
    detail: "Jobs",
  });
});

test("a card's workflow is under its name, and it says whose it is, and back", () => {
  const { doc, back } = reshapes["card.workflow"];
  const card = { _id: "c1", in: "s1", board: "b1", column: "todo", order: 1024, title: "board" };
  const { board: _, ...rest } = card;
  const now = { ...rest, workflow: "b1", in: ["s1"], own: ["s1"] };
  assert.deepEqual(doc(card), now);
  assert.equal(doc(now), undefined);
  assert.deepEqual(back!(now), card);
});

test("a workflow says who sees it as a list, and back in its first space, without what's new", () => {
  const { doc, back } = reshapes["board.workflow"];
  const board = { _id: "b1", in: "s1", name: "Jobs", columns: [], fields: [] };
  const now = { ...board, in: ["s1"] };
  assert.deepEqual(doc(board), now);
  assert.equal(doc(now), undefined);
  assert.deepEqual(back!(now), board);
  assert.equal(back!(board), undefined);
  const field = { id: "epic", name: "Epic", type: "card" };
  assert.deepEqual(
    back!({ ...now, in: ["*", "-", "-hr"], watch: ["m"], watching: 0, fields: [field] }),
    { ...board, in: "*", fields: [{ ...field, removed: true }] },
  );
});
