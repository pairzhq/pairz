/**
 * A workflow's own fields, by hand and through agents, on every store: made
 * with the workflow and changed after it (added, renamed, moved, given another
 * type, taken off, brought back, a choice's options), cards' values checked
 * against them, what's required to leave the first column (whichever way a
 * card leaves it), what other features say uses one (it asks first), and
 * what the record holds, for a Processor to filter on. A workflow from before
 * there were fields works as it was.
 */
import assert from "node:assert/strict";
import { type Actor, defineCollection, defineFeature, type Runtime } from "pairz";
import { sqliteStore } from "pairz/stores/sqlite";
import { tempFile, test } from "pairz/testing";
import type { Card, WorkflowField, WorkflowUses } from "../../features/workflows/contract.ts";
import { ana, ask, bob, cy, failure, join, outputs, peekAs, start, stores } from "./start.ts";

const everyStore = { ...stores, sqlite: () => sqliteStore({ path: tempFile(".sqlite") }) };

const JOBS = {
  name: "Jobs",
  columns: [
    { name: "To do", stage: "todo" },
    { name: "Doing", stage: "doing" },
    { name: "Done", stage: "done" },
  ],
  fields: [
    { name: "Site", type: "link", required: true },
    { name: "Pages", type: "number" },
    { name: "Size", type: "choice", options: ["Small", "Large"] },
  ],
};

/** A space with a workflow of its own fields, and how a test reads and changes it. */
async function jobs(rt: Runtime, input: Record<string, unknown> = JOBS) {
  const { space } = await rt.call<{ space: string }>("space.create", { name: "Work" }, {
    actor: ana,
  });
  const { workflow } = await rt.call<{ workflow: string }>("workflow.create", {
    in: space,
    ...input,
  }, {
    actor: ana,
  });
  const read = async () =>
    (await peekAs(rt, ana, space)).workflows.find((b) => b._id === workflow)!;
  return {
    space,
    workflow,
    read,
    /** Its fields, as a person's form gives them back: each by its id. */
    fields: async () =>
      ((await read()).fields ?? []).filter((f) => !f.removed)
        .map(({ id, name }): Pick<WorkflowField, "id" | "name"> => ({ id, name })),
    update: (change: Record<string, unknown>, actor: Actor = ana) =>
      rt.call<{ fields: WorkflowField[] }>("workflow.update", { workflow, ...change }, { actor }),
    add: async (title: string, extra: Record<string, unknown> = {}) =>
      (await rt.call<{ card: string }>("card.create", { workflow, title, ...extra }, {
        actor: ana,
      }))
        .card,
    set: (card: string, fields: Record<string, unknown>, actor: Actor = ana) =>
      rt.call("card.update", { card, fields }, { actor }),
    move: (card: string, column: string, actor: Actor = ana) =>
      rt.call("card.move", { card, column }, { actor }),
    card: async (id: string) =>
      (await peekAs(rt, ana, space)).cards.find((c) => c._id === id) as Card,
  };
}

const refused = async (promise: Promise<unknown>, says: RegExp, code = "invalid") => {
  const error = await failure(promise);
  assert.equal(error.code, code, error.message);
  assert.match(error.message, says);
};

for (const [name, make] of Object.entries(everyStore)) {
  test(`${name}: a workflow has fields of its own, and its cards hold values that fit them`, async () => {
    const rt = await start(make);
    try {
      const at = await jobs(rt);
      assert.deepEqual((await at.read()).fields, [
        { id: "site", name: "Site", type: "link", required: true },
        { id: "pages", name: "Pages", type: "number" },
        {
          id: "size",
          name: "Size",
          type: "choice",
          options: [{ id: "small", name: "Small" }, { id: "large", name: "Large" }],
        },
      ]);
      const card = await at.add("A site", {
        fields: { site: " https://example.com/a ", pages: 12, size: null },
      });
      assert.deepEqual((await at.card(card)).fields, { site: "https://example.com/a", pages: 12 });

      // One changes alone; null, or nothing, clears one; none given changes none.
      await at.set(card, { size: "large" });
      await at.set(card, { pages: null, site: "" });
      assert.deepEqual((await at.card(card)).fields, { size: "large" });
      await rt.call("card.update", { card, title: "Their site" }, { actor: ana });
      assert.deepEqual((await at.card(card)).fields, { size: "large" });

      await at.update({
        fields: [...await at.fields(), { name: "Day", type: "date" }, {
          name: "Approved",
          type: "checkbox",
        }, { name: "Notes", type: "text" }],
      });
      await at.set(card, { day: "2026-11-02", approved: false, notes: " Two words ", pages: 0 });
      assert.deepEqual((await at.card(card)).fields, {
        size: "large",
        day: "2026-11-02",
        approved: false,
        notes: "Two words",
        pages: 0,
      });
      const bad: [Record<string, unknown>, RegExp][] = [
        [{ pages: "12" }, /“Pages” holds a number, and “12” isn't one/],
        [{ day: "2026-02-30" }, /“Day” holds a date, as YYYY-MM-DD/],
        [{ size: "huge" }, /“Size” holds one of Small, Large, not “huge”/],
        [{ approved: "yes" }, /“Approved” holds true or false/],
        [{ notes: 5 }, /“Notes” holds text/],
        [{ site: "example.com" }, /“Site” holds a web link that starts with https/],
        [{ site: "javascript:alert(1)" }, /web link/],
        [{ site: "java\nscript:alert(1)" }, /web link/],
        [{ site: "ftp://example.com" }, /web link/],
        [{ site: "https://example.com/a b" }, /web link/],
        [{ notes: "x".repeat(2001) }, /at most 2000 characters/],
        [{ colour: "red" }, /“Jobs” has no field “colour”/],
        [{ constructor: "red" }, /has no field “constructor”/],
        // One that doesn't fit keeps out those that do.
        [{ pages: 99, site: "nope" }, /web link/],
      ];
      for (const [fields, says] of bad) {
        await refused(at.set(card, fields), says);
        await refused(at.add("Bad", { fields }), says);
      }
      const { cards } = await peekAs(rt, ana, at.space);
      assert.equal(cards.length, 1);
      assert.equal(cards[0].fields?.pages, 0);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a card leaves the first column only with what's required, whoever moves it`, async () => {
    const rt = await start(make);
    try {
      const at = await jobs(rt);
      const chat = { in: at.space } as { in?: string; thread?: string };
      const card = await at.add("A site");
      const needs = /“A site” needs “Site” filled in before it leaves To do\./;
      await refused(at.move(card, "doing"), needs);
      assert.match(await ask(rt, chat, "move_card", { card, column: "Doing" }), needs);
      // Beside a card in another column, too.
      const there = await at.add("There", {
        column: "doing",
        fields: { site: "https://example.com" },
      });
      await refused(rt.call("card.move", { card, after: there }, { actor: ana }), needs);
      // Nor is one made past it, by a person or an agent.
      await refused(at.add("A site", { column: "doing" }), needs);
      assert.match(
        await ask(rt, chat, "create_card", { title: "A site", column: "Doing" }),
        needs,
      );
      // Nor sent past it with its column gone; to what's first now, it can go.
      const without = { columns: [{ id: "doing", name: "Doing" }, { id: "done", name: "Done" }] };
      await refused(at.update({ ...without, into: "done" }), needs);
      assert.equal((await at.card(card)).column, "to-do");
      // Within its column it moves freely.
      await rt.call("card.move", { card, at: "top" }, { actor: ana });

      await at.set(card, { site: "https://example.com" });
      await at.move(card, "doing");
      // Past it, nothing asks again: what's required later doesn't hold back what already left.
      await at.update({
        fields: [...await at.fields(), { name: "Agreed", type: "checkbox", required: true }],
      });
      await at.move(card, "done");
      // A checkbox is filled in once it's ticked.
      const next = await at.add("Next", {
        fields: { site: "https://example.com", agreed: false },
      });
      await refused(at.move(next, "doing"), /needs “Agreed” filled in/);
      await at.set(next, { agreed: true });
      await at.move(next, "doing");
      const last = await at.add("Last");
      await refused(at.move(last, "done"), /needs “Site”, “Agreed” filled in/);
      await at.update({ ...without, into: "doing" });
      assert.equal((await at.card(last)).column, "doing");
    } finally {
      await rt.close();
    }
  });

  test(`${name}: changing a field, each way, by hand`, async () => {
    const rt = await start(make);
    try {
      const at = await jobs(rt);
      const a = await at.add("A", {
        fields: { site: "https://a.example", pages: 3, size: "small" },
      });
      const b = await at.add("B", { fields: { pages: 5, size: "large" } });

      // Renamed and moved: the ids stay, and so do the values; what isn't said stays as it was.
      const [site, pages, size] = await at.fields();
      let { fields } = await at.update({
        fields: [{ ...pages, name: "How many pages" }, size, site],
      });
      assert.deepEqual(fields.map((f) => [f.id, f.name, f.type, !!f.required]), [
        ["pages", "How many pages", "number", false],
        ["size", "Size", "choice", false],
        ["site", "Site", "link", true],
      ]);
      assert.equal((await at.card(a)).fields?.pages, 3);
      // Its old name is free, and takes an id of its own.
      ({ fields } = await at.update({
        fields: [...await at.fields(), { name: "Pages", type: "text" }],
      }));
      assert.equal(fields.at(-1)!.id, "pages-2");
      await refused(
        at.update({ fields: [...await at.fields(), { name: "SITE", type: "text" }] }),
        /already a field called “SITE”/,
      );

      // Another type, while cards hold values that don't fit: refused, saying how many.
      const retype = async (id: string, type: string, more = {}) =>
        at.update({
          fields: (await at.fields()).map((f) => f.id === id ? { ...f, type, ...more } : f),
        });
      await refused(retype("pages", "text"), /“How many pages” can't become text yet: 2 cards/);
      await at.set(b, { pages: null });
      await refused(retype("pages", "date"), /can't become a date yet: a card holds a value/);
      await refused(retype("size", "text"), /“Size” can't become text yet: 2 cards hold/);
      assert.equal((await at.read()).fields![0].type, "number");
      await at.set(a, { pages: null });
      await retype("pages", "text");
      await at.set(a, { pages: "https://a.example/pages" });
      // One whose values all fit changes at once: text that is a link.
      await retype("pages", "link");
      await refused(retype("pages", "choice"), /is a choice: give its options/);
      await refused(retype("pages", "text", { options: [{ name: "One" }] }), /only a choice has/);

      // Taken off: it's gone from the workflow, its values stay, and adding it back shows them.
      await at.update({ fields: (await at.fields()).filter((f) => f.id !== "size") });
      const off = (await at.read()).fields!.find((f) => f.id === "size")!;
      assert.equal(off.removed, true);
      assert.equal((await at.card(b)).fields?.size, "large");
      await refused(at.set(b, { size: "small" }), /has no field “size”/);
      ({ fields } = await at.update({ fields: [...await at.fields(), { name: "size" }] }));
      const back = fields.at(-1)!;
      assert.deepEqual([back.id, back.type, back.removed], ["size", "choice", undefined]);
      assert.deepEqual(back.options!.map((o) => o.id), ["small", "large"]);
      // By that name but another type, it's another field: the old one's values aren't its.
      await at.update({ fields: (await at.fields()).filter((f) => f.id !== "size") });
      ({ fields } = await at.update({
        fields: [...await at.fields(), { name: "Size", type: "number" }],
      }));
      assert.equal(fields.at(-1)!.id, "size-2");
      await at.update({
        fields: [...(await at.fields()).filter((f) => f.id !== "size-2"), {
          id: "size",
          name: "Size",
        }],
      });

      // An option renamed keeps its id; one taken off stays on the cards that have it, as an old
      // one, and no other card takes it.
      const options = (given: { id?: string; name: string }[]) =>
        retype("size", "choice", { options: given });
      await options([{ id: "small", name: "S" }, { name: "Medium" }]);
      assert.deepEqual((await at.read()).fields!.find((f) => f.id === "size")!.options, [
        { id: "small", name: "S" },
        { id: "medium", name: "Medium" },
        { id: "large", name: "Large", removed: true },
      ]);
      await at.set(b, { size: "large", site: "https://b.example" });
      assert.equal((await at.card(b)).fields?.size, "large");
      await refused(at.set(a, { size: "large" }), /one of S, Medium, not “large”/);
      await refused(options([]), /give its options/);
      await refused(options([{ name: "One" }, { name: "one" }]), /already an option called “one”/);
      await options([{ id: "small", name: "S" }, { name: "large" }]);
      await at.set(a, { size: "large" });
    } finally {
      await rt.close();
    }
  });

  test(`${name}: changing a field, each way, through an agent`, async () => {
    const rt = await start(make);
    try {
      const { space } = await rt.call<{ space: string }>("space.create", { name: "Work" }, {
        actor: ana,
      });
      const chat = { in: space } as { in?: string; thread?: string };
      const tell = (tool: string, input = {}) => ask(rt, chat, tool, input);
      assert.match(
        await tell("create_workflow", JOBS),
        /^Made the workflow “Jobs” \(\/workflow\/\w+\), with columns To do, Doing, Done, and fields Site \(link; required\), Pages \(number\), Size \(choice: Small, Large\)\./,
      );
      const made = await tell("create_card", {
        title: "A site",
        fields: { site: "https://example.com", Pages: "12", size: "small" },
      });
      assert.match(made, /^Created “A site”/);
      assert.match(
        await tell("update_card", { card: "A site", fields: { PAGES: 14, Size: "Large" } }),
        /^Updated “A site” \[\w+\]: Pages: 14, Size: Large — on “Jobs”/,
      );
      assert.match(
        await tell("update_card", { card: "A site", fields: { Weight: 14 } }),
        /^“Jobs” has no field “Weight”\. Its fields: Site \(link; required\), Pages/,
      );
      assert.match(
        await tell("update_card", { card: "A site", fields: { Pages: "a dozen" } }),
        /“Pages” holds a number, and “a dozen” isn't one/,
      );
      const read = await tell("read_workflow");
      assert.match(
        read,
        /\nFields: Site \(link; required\), Pages \(number\), Size \(choice: Small, Large\)\n/,
      );
      assert.match(
        read,
        /A site · unassigned · Site: https:\/\/example\.com · Pages: 14 · Size: Large/,
      );

      // Renamed, moved first, one added; the ones it doesn't name stay.
      const changed = await tell("update_workflow", {
        fields: [
          { name: "pages", rename: "Page count", place: 1 },
          { name: "Approved", type: "checkbox" },
        ],
      });
      assert.match(
        changed,
        /^Changed a workflow: renamed Pages to Page count, added Approved — on “Jobs” \(\/workflow\/\w+\)\.\nIts fields: Page count \(number\), Site \(link; required\), Size \(choice: Small, Large\), Approved \(checkbox\)\.$/,
      );
      assert.match(await tell("read_workflow"), /Page count: 14 · Site: https/);
      assert.match(
        await tell("update_workflow", { fields: [{ name: "Page count", type: "date" }] }),
        /“Page count” can't become a date yet: a card holds a value that doesn't fit/,
      );
      // A choice's options: those that go stay on the cards that have them.
      await tell("update_workflow", { fields: [{ name: "Size", options: ["Small", "Medium"] }] });
      assert.match(await tell("read_workflow"), /Size: Large \(an old choice\)/);
      assert.match(
        await tell("create_card", { title: "Another", fields: { Size: "Large" } }),
        /“Size” holds one of Small, Medium, not “large”/,
      );
      // Taken off, then brought back by its name, its values with it.
      assert.match(
        await tell("update_workflow", { fields: [{ name: "Size", remove: true }] }),
        /took off Size — on/,
      );
      assert.doesNotMatch(await tell("read_workflow"), /Size/);
      assert.match(
        await tell("update_workflow", { fields: [{ name: "size" }] }),
        /brought back Size/,
      );
      assert.match(await tell("read_workflow"), /Size: Large \(an old choice\)/);
      assert.match(
        await tell("update_workflow", { fields: [{ name: "Weight" }] }),
        /has no field “Weight”\. To add it, say its type/,
      );
      assert.match(
        await tell("update_workflow", { fields: [{ name: "Weight", remove: true }] }),
        /has no field “Weight” to take off/,
      );
      assert.match(
        await tell("update_workflow", { name: "Sites", description: "Every site" }),
        /^Changed a workflow: named it “Sites”, wrote what it's for — on “Sites”/,
      );
      assert.match(await tell("update_workflow"), /^Nothing to change on “Sites”/);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: taking off what another feature uses asks first, naming it`, async () => {
    // A feature with something on the workflow's Pages field and its Done column.
    const uses: WorkflowUses = {
      find: async (workflow, ctx) => {
        const all = await ctx.as().db.collection<{ workflow: string; name: string }>("bill").find({
          workflow: workflow._id,
        });
        return all.flatMap(({ name }) => [{ name, field: "pages" }, { name, column: "done" }]);
      },
    };
    const bills = defineFeature({
      name: "bills",
      collections: {
        bill: defineCollection({
          schema: {
            type: "object",
            properties: { workflow: { type: "string" }, name: { type: "string" } },
          },
        }),
      },
      actions: {
        "bill.create": {
          run: (ctx, input) =>
            ctx.db.collection("bill").insertOne({
              _id: "one",
              ...input as Record<string, unknown>,
            }),
        },
      },
      resources: { workflowUses: { bills: uses, gone: null } },
    });
    const rt = await start(make, [bills]);
    try {
      const at = await jobs(rt);
      const less = async (id: string) => ({
        fields: (await at.fields()).filter((f) => f.id !== id),
      });
      const pages = async () => (await at.read()).fields!.find((f) => f.id === "pages")!;
      await rt.call("bill.create", { workflow: at.workflow, name: "the price “Per page”" });

      // Renaming one, or taking off another, asks nothing.
      await at.update({
        fields: (await at.fields()).map((f) => f.id === "pages" ? { ...f, name: "How many" } : f),
      });
      await at.update(await less("size"));
      const says = /^“How many” is used by the price “Per page”\. Confirm to take it off anyway\.$/;
      await refused(at.update(await less("pages")), says, "in_use");
      assert.equal((await pages()).removed, undefined);
      // Who can't change the workflow isn't told what uses it.
      await join(rt, at.space, cy, "viewer", ana);
      await refused(at.update(await less("pages"), cy), /only its space's editors/, "forbidden");
      await at.update({ ...await less("pages"), confirm: true });
      assert.equal((await pages()).removed, true);
      await at.update({ fields: [...await at.fields(), { id: "pages", name: "How many" }] });

      // A column likewise: renamed freely, taken off with a yes.
      const columns = [{ id: "to-do", name: "To do" }, { id: "doing", name: "Doing" }];
      await at.update({ columns: [...columns, { id: "done", name: "Shipped" }] });
      await refused(at.update({ columns }), /^“Shipped” is used by the price “Per page”/, "in_use");
      await refused(
        at.update({ columns, confirm: true, into: "gone" }),
        /column the workflow keeps/,
      );
      await at.update({ columns, confirm: true });
      assert.equal((await at.read()).columns.length, 2);

      // An agent asks its person: nothing changes until they say yes.
      const chat = { in: at.space } as { in?: string; thread?: string };
      const off = { fields: [{ name: "How many", remove: true }] };
      for (const answer of ["deny", "once"]) {
        const sent = await rt.call<{ thread: string }>("chat.send", {
          ...chat,
          text: `tool update_workflow ${JSON.stringify(off)}`,
        }, { actor: ana });
        await rt.idle();
        chat.thread = sent.thread;
        delete chat.in;
        assert.deepEqual(outputs.splice(0), []);
        const [asked] = await rt.query<{ _id: string; detail: string }[]>("approval.pending", {}, {
          actor: ana,
        });
        assert.match(asked.detail, /^Jobs: “How many” is used by the price “Per page”\.$/);
        await rt.call("chat.approve", { approval: asked._id, answer }, { actor: ana });
        await rt.idle();
        const [said] = outputs.splice(0);
        assert.equal((await pages()).removed, answer === "once" ? true : undefined, said);
        assert.match(said, answer === "once" ? /took off How many — on “Jobs”/ : /no/i);
      }
    } finally {
      await rt.close();
    }
  });

  test(`${name}: the record holds a card's column and fields, for a Processor to filter on`, async () => {
    const heard: string[] = [];
    const updates: { doc: Card; changed: string[]; removed: string[] }[] = [];
    const listener = defineFeature({
      name: "listener",
      processors: {
        // A card enters Done with ten pages or more: made there, or moved there.
        "big.done": {
          on: ["card.created", "card.updated"],
          where: {
            "doc.column": "done",
            "doc.fields.pages": { $gte: 10 },
            $or: [{ changed: { $exists: false } }, { changed: "column" }],
          },
          run: (_ctx, event) => {
            heard.push((event.data as { doc: Card }).doc.title);
          },
        },
        "every.update": {
          on: ["card.updated"],
          run: (_ctx, event) => {
            updates.push(event.data as typeof updates[number]);
          },
        },
        "size.changed": {
          on: ["card.updated"],
          where: { changed: "fields", "doc.fields.size": "large" },
          run: (_ctx, event) => {
            heard.push(`${(event.data as { doc: Card }).doc.title} is large`);
          },
        },
      },
    });
    const rt = await start(make, [listener]);
    try {
      const at = await jobs(rt);
      const site = "https://example.com";
      const small = await at.add("Small", { fields: { site, pages: 2 } });
      const big = await at.add("Big", { fields: { site, pages: 12 } });
      await at.add("Made there", { column: "done", fields: { site, pages: 30 } });
      await at.move(small, "done");
      await at.move(big, "done");
      await rt.idle();
      assert.deepEqual(heard.sort(), ["Big", "Made there"]);
      // Changed while it's there: it didn't enter it. A field cleared is changed too.
      heard.length = 0;
      await at.set(big, { pages: 40 });
      await at.set(big, { size: "large" });
      await at.set(big, { size: null });
      await rt.call("card.update", { card: big, title: "Bigger" }, { actor: ana });
      await rt.idle();
      assert.deepEqual(heard, ["Big is large"]);
      // What each event says: the workflow, the column and every field as they are now, and that
      // `fields` changed.
      const last = updates.at(-2)!;
      assert.equal(last.doc.workflow, at.workflow);
      assert.equal(last.doc.column, "done");
      assert.deepEqual(last.doc.fields, { site, pages: 40 });
      assert.deepEqual(last.changed.filter((c) => c !== "updated"), ["fields"]);
      assert.deepEqual(last.removed, []);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: only the space's editors change fields and values, and a workflow from before has none`, async () => {
    const rt = await start(make);
    try {
      const at = await jobs(rt, { name: "Old", columns: [{ name: "To do" }, { name: "Done" }] });
      const card = await at.add("As before");
      await at.move(card, "done");
      assert.equal("fields" in await at.read(), false);
      assert.equal("fields" in await at.card(card), false);
      const chat = { in: at.space } as { in?: string; thread?: string };
      assert.doesNotMatch(await ask(rt, chat, "read_workflow"), /Fields/);
      await refused(at.set(card, { pages: 2 }), /has no field “pages”/);

      await join(rt, at.space, cy, "viewer", ana);
      const field = { fields: [{ name: "Pages", type: "number" }] };
      await refused(at.update(field, cy), /only its space's editors change it/, "forbidden");
      await refused(at.update(field, bob), /No such workflow/, "not_found");
      await at.update(field);
      await refused(at.set(card, { pages: 2 }, cy), /only its space's editors/, "forbidden");
      await refused(at.set(card, { pages: 2 }, bob), /No such card/, "not_found");
      await at.set(card, { pages: 2 });
      assert.deepEqual((await at.card(card)).fields, { pages: 2 });
    } finally {
      await rt.close();
    }
  });
}
