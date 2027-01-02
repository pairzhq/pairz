/**
 * Workflows' pure parts: where a card goes in a column (midpoints, the ends,
 * numbering again when there's no room), columns (ids from names, found as
 * people name them, their stage of work, changed as a whole list), due
 * dates against today, who a typed name is, and answers read back; and a
 * workflow's own fields as a list given whole (whose each one is), links that
 * are only the web's, and values as they're said.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import {
  type Column,
  type Stage,
  STAGES,
  type WorkflowField,
} from "../../features/workflows/contract.ts";
import {
  changeFields,
  fieldSaid,
  isLink,
  valueSaid,
} from "../../features/workflows/lib/workflow-fields.ts";
import {
  changeColumns,
  columnId,
  columnOf,
  DEFAULT_COLUMNS,
  stageFrom,
} from "../../features/workflows/lib/columns.ts";
import { daysUntil, dueSaid } from "../../features/workflows/lib/dates.ts";
import { between, byOrder, indexOf, orderAt, STEP } from "../../features/workflows/lib/order.ts";
import { type Someone, whoIs } from "../../features/workflows/lib/people.ts";
import { heard, onWorkflow } from "../../features/workflows/lib/said.ts";

const cards = (...orders: number[]) => orders.map((order, i) => ({ _id: `c${i}`, order }));

test("a card's place: midpoints between neighbours, a step past the ends, renumbered when full", () => {
  assert.equal(between(), STEP);
  assert.equal(between(undefined, 100), 100 - STEP);
  assert.equal(between(100, undefined), 100 + STEP);
  assert.equal(between(1, 2), 1.5);
  assert.equal(between(1, 1 + 1e-9), undefined);
  assert.equal(between(5, 5), undefined);

  const column = cards(1024, 2048, 3072);
  assert.equal(indexOf(column), 3);
  assert.equal(indexOf(column, { at: "top" }), 0);
  assert.equal(indexOf(column, { at: "bottom" }), 3);
  assert.equal(indexOf(column, { before: "c1" }), 1);
  assert.equal(indexOf(column, { after: "c1" }), 2);
  assert.equal(indexOf(column, { after: "gone" }), 3);
  assert.deepEqual(orderAt(column, 1), { order: 1536, renumbered: {} });
  assert.deepEqual(orderAt(column, 0), { order: 0, renumbered: {} });
  assert.deepEqual(orderAt([], 0), { order: STEP, renumbered: {} });

  // No room between the first two: the column is numbered again from the top.
  const full = cards(1, 1 + 1e-9, 7);
  const { order, renumbered } = orderAt(full, 1);
  assert.equal(order, 2 * STEP);
  assert.deepEqual(renumbered, { c0: STEP, c1: 3 * STEP, c2: 4 * STEP });
  // Ties show in the order they were made.
  assert.deepEqual(
    byOrder([
      { _id: "b", order: 1, at: "2026-01-02" },
      { _id: "a", order: 1, at: "2026-01-01" },
      { _id: "c", order: 0 },
    ]).map((c) => c._id),
    ["c", "a", "b"],
  );
});

test("columns: ids from names, found as people name them, and their stage of work", () => {
  assert.equal(columnId("In review", []), "in-review");
  assert.equal(columnId("QA", ["qa"]), "qa-2");
  assert.equal(columnId("✨", []), "column");
  assert.equal(columnId("Não começado", []), "nao-comecado");
  assert.equal(columnOf(DEFAULT_COLUMNS, "todo")?.name, "To do");
  assert.equal(columnOf(DEFAULT_COLUMNS, "TO DO")?.id, "todo");
  assert.equal(columnOf(DEFAULT_COLUMNS, "to-do")?.id, "todo");
  assert.equal(columnOf(DEFAULT_COLUMNS, "in review")?.id, "review");
  assert.equal(columnOf(DEFAULT_COLUMNS, "Later"), undefined);
  assert.deepEqual(DEFAULT_COLUMNS.map((c) => stageFrom(c.name)), [
    "backlog",
    "todo",
    "doing",
    "blocked",
    "review",
    "done",
  ]);
  assert.deepEqual(DEFAULT_COLUMNS.map((c) => c.stage), [...STAGES]);
  const said: Record<string, Stage> = {
    "In progress": "doing",
    "Shipped": "done",
    "Waiting on legal": "blocked",
    "Paused": "blocked",
    "Ideas": "backlog",
    "Not started": "todo",
    "This week": "todo",
    "Em andamento": "doing",
    "Concluído": "done",
    "Não iniciado": "todo",
    "Em revisão": "review",
  };
  for (const [name, stage] of Object.entries(said)) assert.equal(stageFrom(name), stage, name);
  // Its name says nothing: what it was made as does.
  assert.equal(stageFrom("Lab work", "doing"), "doing");

  const was: Column[] = [
    { id: "a", name: "A", stage: "doing" },
    { id: "b", name: "B", stage: "todo" },
    { id: "c", name: "C", stage: "todo" },
  ];
  const change = changeColumns(was, [
    { id: "c", name: "C!", stage: "blocked" },
    { name: "New" },
    { id: "a", name: "Done?" },
  ]);
  assert.deepEqual(change.columns, [
    { id: "c", name: "C!", stage: "blocked" },
    { id: "new", name: "New", stage: "todo" },
    { id: "a", name: "Done?", stage: "doing" },
  ]);
  assert.deepEqual(change.added, [{ id: "new", name: "New", stage: "todo" }]);
  assert.deepEqual(change.removed, [{ id: "b", name: "B", stage: "todo" }]);
  // An id given twice is a new column the second time; an unknown id too.
  assert.deepEqual(
    changeColumns(was, [{ id: "a", name: "A" }, { id: "a", name: "A2" }, { id: "zz", name: "Z" }])
      .columns.map((c) => c.id),
    ["a", "a2", "z"],
  );
  assert.throws(() => changeColumns(was, []), /at least one column/);
  assert.throws(() => changeColumns(was, [{ name: "Same" }, { name: "same" }]), /already a column/);
  assert.throws(() => changeColumns(was, [{ name: "  " }]), /needs a name/);
});

test("due dates against today", () => {
  assert.equal(daysUntil("2026-11-02", "2026-10-29"), 4);
  assert.equal(daysUntil("2026-10-27", "2026-10-29"), -2);
  assert.equal(daysUntil("2027-01-01", "2026-12-31"), 1);
  assert.equal(dueSaid("2026-11-02", "2026-10-29"), "due 2026-11-02 (in 4 days)");
  assert.equal(dueSaid("2026-10-29", "2026-10-29"), "due today (2026-10-29)");
  assert.equal(dueSaid("2026-10-30", "2026-10-29"), "due tomorrow (2026-10-30)");
  assert.equal(dueSaid("2026-10-28", "2026-10-29"), "overdue: was due 2026-10-28 (1 day ago)");
  assert.equal(dueSaid("2026-10-20", "2026-10-29", true), "was due 2026-10-20");
});

test("who a typed name is, among a space's people and agents", () => {
  const people: Someone[] = [
    {
      key: "person:ana",
      kind: "person",
      name: "Ana Lima",
      also: ["ana", "ana@example.com", "ana"],
    },
    {
      key: "person:google:1",
      kind: "person",
      name: "Bob",
      also: ["google:1", "bob@corp.com", "bob"],
    },
    { key: "agent:north", kind: "agent", name: "North", also: ["north", "@north", "North"] },
    { key: "agent:maya-2", kind: "agent", name: "Maya", also: ["maya-2", "@maya-2", "Maya"] },
  ];
  const key = (typed: string) => {
    const found = whoIs(typed, people, "north");
    return "found" in found ? found.found.key : "none" in found ? "none" : "several";
  };
  assert.equal(key("me"), "agent:north");
  assert.equal(key("North"), "agent:north");
  assert.equal(key("@north"), "agent:north");
  assert.equal(key("maya"), "agent:maya-2");
  assert.equal(key("bob@corp.com"), "person:google:1");
  assert.equal(key("BOB"), "person:google:1");
  assert.equal(key("ana lima"), "person:ana");
  assert.equal(key("lima"), "person:ana");
  assert.equal(key("West"), "none");
  assert.ok("none" in whoIs("me", people.slice(0, 2), "north"));
});

test("answers read back: what happened, the workflows named, the card", () => {
  const workflow = { _id: "b1", name: "Launch — v2" };
  assert.deepEqual(heard(onWorkflow("Moved “Pay — the bill” [c9] from To do to Doing", workflow)), {
    ok: true,
    head: "Moved “Pay — the bill” from To do to Doing",
    workflows: [{ name: "Launch — v2", id: "b1" }],
    card: "c9",
  });
  assert.deepEqual(heard("No card “x” here."), {
    ok: false,
    head: "No card “x” here",
    workflows: [],
  });
  assert.deepEqual(
    heard(
      "2 workflows in this space:\n- “A” (/workflow/a): no cards yet\n- “B” (/workflow/b): 1 card",
    )
      .workflows,
    [{ name: "A", id: "a" }, { name: "B", id: "b" }],
  );
  assert.deepEqual(heard(undefined), { ok: false, head: "", workflows: [] });
});

test("a workflow's fields, given whole: whose each one is, by its id, then by its name", () => {
  const was: WorkflowField[] = [
    { id: "a", name: "A", type: "text" },
    { id: "b", name: "B", type: "number", required: true },
    { id: "old", name: "Old", type: "date", removed: true },
  ];
  const ids = (given: Parameters<typeof changeFields>[1]) =>
    changeFields(was, given).fields.filter((f) => !f.removed).map((f) => f.id);
  // With no id, the field of that name, so a list of names alone loses nothing…
  assert.deepEqual(ids([{ name: "b" }, { name: "A" }, { name: "Old" }]), ["b", "a", "old"]);
  // …but not one another is given by its id: that one was renamed, and this is a new one.
  assert.deepEqual(ids([{ name: "A", type: "text" }, { id: "a", name: "First" }]), ["a-2", "a"]);
  // An id it doesn't know is a new field.
  assert.deepEqual(ids([{ id: "zz", name: "New", type: "link" }]), ["new"]);
  assert.deepEqual(ids([{ name: "✨", type: "text" }, { name: "Constructor", type: "text" }]), [
    "field",
    "constructor-2",
  ]);
  const { fields, removed, retyped } = changeFields(was, [{ id: "b", name: "B", type: "text" }]);
  assert.deepEqual(fields, [
    { id: "b", name: "B", type: "text", required: true },
    { id: "a", name: "A", type: "text", removed: true },
    { id: "old", name: "Old", type: "date", removed: true },
  ]);
  assert.deepEqual(removed.map((f) => f.id), ["a"]);
  assert.deepEqual(retyped.map((r) => [r.was.type, r.now.type]), [["number", "text"]]);
  // What's required stops being so when it's said.
  const [b] = changeFields(was, [{ id: "b", name: "B", required: false }]).fields;
  assert.equal(b.required, undefined);
  assert.throws(() => changeFields(was, [{ name: "New" }]), /Say what “New” holds: text, number/);
  assert.throws(() => changeFields(was, [{ id: "a", name: " " }]), /Each field needs a name/);
});

test("a link is the web's: http or https, whole", () => {
  for (const ok of ["https://example.com", "http://localhost:80/a?b=c#d", "HTTPS://EXAMPLE.COM"]) {
    assert.ok(isLink(ok), ok);
  }
  for (
    const no of [
      "example.com",
      "//example.com",
      "https://",
      "javascript:alert(1)",
      "data:text/html,x",
      "mailto:a@example.com",
      "https://a b.example",
      "java\tscript:alert(1)",
      "",
    ]
  ) assert.ok(!isLink(no), no);
});

test("fields and values, as an agent reads them", () => {
  const size: WorkflowField = {
    id: "size",
    name: "Size",
    type: "choice",
    required: true,
    options: [{ id: "s", name: "Small" }, { id: "l", name: "Large", removed: true }],
  };
  assert.equal(fieldSaid(size), "Size (choice: Small; required)");
  assert.equal(valueSaid(size, "s"), "Small");
  assert.equal(valueSaid(size, "l"), "Large (an old choice)");
  assert.equal(valueSaid({ id: "ok", name: "OK", type: "checkbox" }, false), "no");
  assert.equal(valueSaid({ id: "n", name: "N", type: "number" }, 0), "0");
});
