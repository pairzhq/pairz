/**
 * A finished column only grows, so what agents' tools read of it is its
 * latest cards: they say there are older ones, and how to read them. What's
 * finished goes on top, unless someone says where; a place given by hand
 * stays. And a card's move reads its new neighbours, not its column, and lands
 * where it always did.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import { LATEST } from "../../features/workflows/lib/cards.ts";
import { ana, ask, finished, inColumn, peekAs, start, stores } from "./start.ts";

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: an agent reads a finished column's latest cards, and older ones by asking`, async () => {
    const rt = await start(make);
    try {
      const { space, ids } = await finished(rt, LATEST + 5);
      const chat = { in: space } as { in?: string; thread?: string };
      assert.match(await ask(rt, chat, "list_workflows"), /: 51\+ cards \(Doing 1, Done 50\+\)/);
      const read = await ask(rt, chat, "read_workflow");
      assert.match(read, /: 6 columns, 51\+ cards\./);
      assert.match(read, /## Doing \(1\)\n/);
      assert.match(read, /## Done \(50\+\)\n/);
      assert.match(read, /There are older ones below these: to read them, give latest: 100\.$/);
      assert.deepEqual(
        [...read.matchAll(/\] Done (\d+) /g)].map((m) => Number(m[1])),
        ids.map((_, i) => LATEST + 5 - i).slice(0, LATEST),
      );
      const all = await ask(rt, chat, "read_workflow", { latest: 100 });
      assert.match(all, /: 6 columns, 56 cards\./);
      assert.match(all, /\] Done 2 /);
      assert.doesNotMatch(all, /older/);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: what's finished goes on top, unless someone says where`, async () => {
    const rt = await start(make);
    const as = { actor: ana };
    try {
      const { space, workflow, ids: [one, two, three], add } = await finished(rt, 3);
      const shown = async (column = "done") =>
        (await inColumn(rt, space, column)).map((c) => c._id);
      assert.deepEqual(await shown(), [three, two, one]);
      const [under] = await shown("doing");
      await rt.call("card.move", { card: under, column: "done" }, as);
      assert.deepEqual(await shown(), [under, three, two, one]);
      // A place given stays, a change to the card too.
      await rt.call("card.move", { card: under, after: two }, as);
      await rt.call("card.update", { card: one, labels: ["kept"] }, as);
      assert.deepEqual(await shown(), [three, two, under, one]);
      const last = await rt.call<{ card: string }>("card.create", {
        workflow,
        title: "Long ago",
        column: "done",
        at: "bottom",
      }, as);
      assert.deepEqual(await shown(), [three, two, under, one, last.card]);
      // An agent's move does as a person's, and says where.
      const asked = await add("Asked for", "review");
      const moved = await ask(rt, { in: space }, "move_card", { card: asked, column: "Done" });
      assert.match(moved, /from In review to Done/);
      assert.equal((await shown())[0], asked);
      assert.match(
        await ask(rt, { in: space }, "move_card", { card: two, column: "Done" }),
        /to the top of Done/,
      );
      const standing = [two, asked, three, under, one, last.card];
      assert.deepEqual(await shown(), standing);
      // Elsewhere, at the bottom.
      const [a, b] = [await add("A", "review"), await add("B", "review")];
      assert.deepEqual(await shown("review"), [a, b]);
      // A removed column's cards, on top in their order.
      const columns = (await peekAs(rt, ana, space)).workflows[0].columns;
      const without = columns.filter((c) => c.id !== "review");
      await rt.call("workflow.update", { workflow, columns: without, into: "done" }, as);
      assert.deepEqual(await shown(), [a, b, ...standing]);
      // A column that becomes a finished one has its last on top, and back as it was after.
      const [c, d, e] = [await add("C", "todo"), await add("D", "todo"), await add("E", "todo")];
      assert.deepEqual(await shown("todo"), [c, d, e]);
      const stage = async (stage: string) =>
        await rt.call("workflow.update", {
          workflow,
          columns: without.map((x) => x.id === "todo" ? { ...x, stage } : x),
        }, as);
      await stage("done");
      assert.deepEqual(await shown("todo"), [e, d, c]);
      await stage("todo");
      assert.deepEqual(await shown("todo"), [c, d, e]);
      // A finished column's cards, sent elsewhere: as they stood, at the bottom.
      const now = [a, b, ...standing];
      assert.deepEqual(await shown(), now);
      const open = without.filter((c) => c.id !== "done");
      await rt.call("workflow.update", { workflow, columns: open, into: "todo" }, as);
      assert.deepEqual(await shown("todo"), [c, d, e, ...now]);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a card lands where it's put, whatever its neighbours' orders`, async () => {
    const rt = await start(make);
    try {
      const { space, ids } = await finished(rt, 6);
      const shown = async () => (await inColumn(rt, space, "done")).map((c) => c._id);
      // A sequence that's the same each time: how the cards should stand, kept here, too.
      let seed = 7;
      const any = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
      const expected = ids.toReversed();
      for (let i = 0; i < 80; i++) {
        const card = ids[any(ids.length)];
        const others = expected.filter((c) => c !== card);
        const next = others[any(others.length)];
        const way = any(4);
        const place = [{ before: next }, { after: next }, { at: "top" }, { at: "bottom" }][way];
        const at = [others.indexOf(next), others.indexOf(next) + 1, 0, others.length][way];
        expected.splice(0, expected.length, ...others.toSpliced(at, 0, card));
        await rt.call("card.move", { card, ...place }, { actor: ana });
        assert.deepEqual(await shown(), expected, `move ${i}: ${JSON.stringify(place)}`);
      }
      // Two put in the same place at once may take the same order: the next one there parts them.
      const [a, b, c, d] = ids;
      await rt.call("card.move", { card: a, at: "top" }, { actor: ana });
      await Promise.all(
        [b, c].map((card) => rt.call("card.move", { card, after: a }, { actor: ana })),
      );
      const [, one, two] = await shown();
      assert.deepEqual([one, two].sort(), [b, c].sort());
      await rt.call("card.move", { card: d, after: one }, { actor: ana });
      assert.deepEqual((await shown()).slice(0, 4), [a, one, d, two]);
    } finally {
      await rt.close();
    }
  });
}
