/**
 * Workflows on the web, their logic: a label's hue (the same everywhere), a due
 * date as a card shows it (overdue says so, unless it's done), who someone
 * is (people by their email's name, you marked; agents as chat shows them),
 * the space's people in order, what a filter keeps, the workflow's labels by
 * use, and cards by column with moves on their way shown where they go; and
 * the workflow's own fields: what a card shows of them, and filtering by them.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import type { Card, Workflow, WorkflowField } from "../../features/workflows/contract.ts";
import {
  byColumn,
  dueShown,
  fieldFilters,
  filtering,
  hueOf,
  HUES,
  kept,
  labelsOn,
  NO_FILTERS,
  onTile,
  peopleOf,
  someoneOf,
  standing,
  type Team,
  valueShown,
} from "../../features/workflows/lib/web/shown.ts";

const card = (over: Partial<Card>): Card => ({
  _id: "c",
  in: "s",
  workflow: "b",
  column: "todo",
  order: 1024,
  title: "A card",
  at: "2026-10-29T10:00:00Z",
  ...over,
});

test("a label's hue is the same wherever it shows, in any case", () => {
  assert.equal(hueOf("Web"), hueOf("web"));
  assert.equal(hueOf(" web "), hueOf("web"));
  const hues = new Set(
    ["web", "launch", "legal", "design", "ops", "growth", "bug", "q4"].map(hueOf),
  );
  assert.ok(hues.size > 3, "labels spread over the hues");
  for (const h of hues) assert.ok(h >= 0 && h < HUES);
});

test("a due date against today: overdue says so, unless it's done", () => {
  const today = "2026-10-29";
  assert.deepEqual(dueShown("2026-10-28", today), {
    text: "Overdue · yesterday",
    tone: "overdue",
    title: "1 day overdue",
  });
  assert.equal(dueShown("2026-10-20", today).text, "Overdue · Oct 20");
  assert.equal(dueShown("2026-10-29", today).text, "Today");
  assert.equal(dueShown("2026-10-30", today).tone, "soon");
  assert.equal(dueShown("2026-11-01", today).tone, "soon");
  assert.deepEqual(dueShown("2026-11-12", today), {
    text: "Nov 12",
    tone: "later",
    title: "Due in 14 days",
  });
  assert.equal(dueShown("2027-01-05", today).text, "Jan 5, 2027");
  assert.deepEqual(dueShown("2026-10-20", today, true), {
    text: "Oct 20",
    tone: "done",
    title: "Was due Oct 20",
  });
});

test("who someone is, and the space's people in order: you, people, then agents", () => {
  const team: Team = {
    here: ["north"],
    default: ["north"],
    agents: { north: { name: "North", icon: "🧭" }, maya: { name: "Maya" } },
  };
  assert.deepEqual(someoneOf("agent:north", team), {
    key: "agent:north",
    kind: "agent",
    name: "North",
    icon: "🧭",
  });
  assert.deepEqual(someoneOf("agent:gone"), { key: "agent:gone", kind: "agent", name: "gone" });
  assert.deepEqual(someoneOf("person:bob@example.com", team), {
    key: "person:bob@example.com",
    kind: "person",
    name: "bob",
    note: "bob@example.com",
  });
  assert.equal(someoneOf("person:ana@example.com", team, "ana@example.com").name, "ana (you)");
  const people = peopleOf(
    [
      { member: "agent:north" },
      { member: "person:zoe@example.com" },
      { member: "person:ana@example.com" },
      { member: "space:other" },
      { member: "person:bob@example.com" },
    ],
    team,
    "ana@example.com",
    ["agent:maya"],
  );
  assert.deepEqual(people.map((p) => p.name), ["ana (you)", "bob", "zoe", "Maya", "North"]);
});

test("people by their profiles' names; the id someone signed in with never shows", () => {
  const names = { "google:1139": "Dee Ray" };
  assert.deepEqual(someoneOf("person:google:1139", undefined, undefined, names), {
    key: "person:google:1139",
    kind: "person",
    name: "Dee Ray",
  });
  assert.equal(someoneOf("person:google:1139").name, "someone");
  assert.equal(
    someoneOf("person:google:1139", undefined, "google:1139", names).name,
    "Dee Ray (you)",
  );
  const people = peopleOf(
    [{ member: "person:google:1139" }, { member: "person:ana" }],
    undefined,
    undefined,
    [],
    names,
  );
  assert.deepEqual(people.map((p) => p.name), ["ana", "Dee Ray"]);
});

test("filters keep cards with every word, one of the owners, one of the labels", () => {
  const cards = [
    card({ _id: "1", title: "Ship the pricing page", labels: ["web"], assignee: "agent:north" }),
    card({ _id: "2", title: "Book the venue", description: "Near the station" }),
    card({ _id: "3", title: "Pricing FAQ", labels: ["Web", "docs"], assignee: "person:ana" }),
  ];
  const names = (k: string) => k === "agent:north" ? "North" : k;
  const ids = (f: typeof NO_FILTERS) => cards.filter((c) => kept(c, f, names)).map((c) => c._id);
  assert.equal(filtering(NO_FILTERS), false);
  assert.deepEqual(ids(NO_FILTERS), ["1", "2", "3"]);
  assert.deepEqual(ids({ ...NO_FILTERS, search: "pricing" }), ["1", "3"]);
  assert.deepEqual(ids({ ...NO_FILTERS, search: "station" }), ["2"]);
  assert.deepEqual(ids({ ...NO_FILTERS, search: "north ship" }), ["1"]);
  assert.deepEqual(ids({ ...NO_FILTERS, assignees: ["none"] }), ["2"]);
  assert.deepEqual(ids({ ...NO_FILTERS, assignees: ["agent:north", "person:ana"] }), ["1", "3"]);
  assert.deepEqual(ids({ ...NO_FILTERS, labels: ["WEB"] }), ["1", "3"]);
  assert.deepEqual(ids({ ...NO_FILTERS, search: "faq", labels: ["web"] }), ["3"]);
  assert.deepEqual(labelsOn(cards), [{ label: "web", count: 2 }, { label: "docs", count: 1 }]);
});

test("cards by column, in order, with a move on its way shown where it goes", () => {
  const workflow: Workflow = {
    _id: "b",
    in: "s",
    name: "Plan",
    columns: [{ id: "todo", name: "To do", stage: "todo" }, {
      id: "done",
      name: "Done",
      stage: "done",
    }],
    at: "2026-10-29T10:00:00Z",
  };
  const cards = [
    card({ _id: "a", order: 2048 }),
    card({ _id: "b", order: 1024 }),
    card({ _id: "c", column: "done" }),
    card({ _id: "d", column: "removed" }),
  ];
  const ids = (m: Map<string, Card[]>) =>
    Object.fromEntries([...m].map(([k, v]) => [k, v.map((c) => c._id)]));
  // A card of a column the workflow no longer has shows in its first, by its order.
  assert.deepEqual(ids(byColumn(workflow, cards)), { todo: ["b", "d", "a"], done: ["c"] });
  assert.deepEqual(ids(byColumn(workflow, cards, { a: { column: "done", order: 2048 } })), {
    todo: ["b", "d"],
    done: ["a", "c"],
  });
});

const FIELDS: WorkflowField[] = [
  { id: "site", name: "Site", type: "link" },
  { id: "ok", name: "Agreed", type: "checkbox" },
  { id: "pages", name: "Pages", type: "number" },
  {
    id: "size",
    name: "Size",
    type: "choice",
    options: [{ id: "s", name: "Small" }, { id: "xl", name: "Huge", removed: true }],
  },
];

test("a card shows the first two of its workflow's fields it has a value for", () => {
  const shown = (fields: Card["fields"]) =>
    onTile(FIELDS, card({ fields })).map(({ field, value }) =>
      `${field.name} ${valueShown(field, value, "2026-10-29")}`
    );
  assert.deepEqual(shown(undefined), []);
  assert.deepEqual(shown({ site: "https://www.example.com/", pages: 12500.5, size: "s" }), [
    "Site example.com",
    "Pages 12,500.5",
  ]);
  // A box shows once it's ticked; an option taken off, as an old one.
  assert.deepEqual(shown({ ok: false, pages: 0, size: "xl" }), [
    "Pages 0",
    "Size Huge (an old choice)",
  ]);
  assert.deepEqual(shown({ ok: true }), ["Agreed Yes"]);
  assert.equal(
    valueShown({ id: "d", name: "Day", type: "date" }, "2027-01-05", "2026-10-29"),
    "Jan 5, 2027",
  );
});

test("filters by the workflow's choices and checkboxes, and by the words in its fields", () => {
  const cards = [
    card({ _id: "1", fields: { size: "s", ok: true, site: "https://example.com/shop" } }),
    card({ _id: "2", fields: { size: "xl", pages: 40 } }),
    card({ _id: "3" }),
  ];
  const ids = (f: Partial<typeof NO_FILTERS>) =>
    cards.filter((c) => kept(c, { ...NO_FILTERS, ...f }, undefined, FIELDS)).map((c) => c._id);
  assert.deepEqual(ids({ fields: ["size:s"] }), ["1"]);
  // Any of a field's, and every field's; a box never ticked isn't ticked.
  assert.deepEqual(ids({ fields: ["size:s", "size:xl"] }), ["1", "2"]);
  assert.deepEqual(ids({ fields: ["size:s", "size:xl", "ok:no"] }), ["2"]);
  assert.deepEqual(ids({ fields: ["ok:no"] }), ["2", "3"]);
  assert.deepEqual(ids({ search: "example shop" }), ["1"]);
  assert.deepEqual(ids({ search: "huge" }), ["2"]);
  assert.deepEqual(ids({ search: "40" }), ["2"]);
  assert.equal(filtering({ ...NO_FILTERS, fields: ["ok:yes"] }), true);

  assert.deepEqual(fieldFilters(FIELDS, cards).map((o) => [o.group, o.label, o.count]), [
    ["Agreed", "Yes", 1],
    ["Agreed", "No", 2],
    ["Size", "Small", 1],
    ["Size", "Huge (an old choice)", 1],
  ]);
  // One on a field that's gone, or an old option no card has any more, filters nothing.
  const chosen = { ...NO_FILTERS, fields: ["size:xl", "ok:yes"] };
  assert.equal(standing(chosen, FIELDS, cards), chosen);
  assert.deepEqual(standing(chosen, FIELDS.slice(0, 2), cards).fields, ["ok:yes"]);
  assert.deepEqual(standing(chosen, FIELDS, cards.slice(2)).fields, ["ok:yes"]);
});
