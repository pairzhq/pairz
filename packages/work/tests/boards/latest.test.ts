/**
 * A finished column only grows, so what agents' tools read of it is its
 * latest cards: they say there are older ones, and how to read them. And a
 * card's move reads its new neighbours, not its column, and lands where it
 * always did.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import { LATEST } from "../../features/boards/lib/cards.ts";
import { byOrder } from "../../features/boards/lib/order.ts";
import { ana, ask, finished, peekAs, start, stores } from "./start.ts";

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: an agent reads a finished column's latest cards, and older ones by asking`, async () => {
    const rt = await start(make);
    try {
      const { space, ids } = await finished(rt, LATEST + 5);
      // Changed now, the oldest is among the latest.
      await rt.call("card.update", { card: ids[0], labels: ["kept"] }, { actor: ana });
      const chat = { in: space } as { in?: string; thread?: string };
      assert.match(await ask(rt, chat, "list_boards"), /: 51\+ cards \(Doing 1, Done 50\+\)/);
      const read = await ask(rt, chat, "read_board");
      assert.match(read, /: 6 columns, 51\+ cards\./);
      assert.match(read, /## Doing \(1\)\n/);
      assert.match(read, /## Done \(50\+\)\n/);
      assert.match(read, /These are the latest to change\. For older ones, give latest: 100\.$/);
      assert.match(read, /\] Done 1 · .*kept/);
      assert.match(read, /\] Done 55 /);
      for (const old of [2, 3, 4, 5, 6]) assert.doesNotMatch(read, new RegExp(`\\] Done ${old} `));
      assert.match(read, /\] Done 7 /);
      const all = await ask(rt, chat, "read_board", { latest: 100 });
      assert.match(all, /: 6 columns, 56 cards\./);
      assert.match(all, /\] Done 2 /);
      assert.doesNotMatch(all, /older/);
    } finally {
      await rt.close();
    }
  });

  test(`${name}: a card lands where it's put, whatever its neighbours' orders`, async () => {
    const rt = await start(make);
    try {
      const { space, ids } = await finished(rt, 6);
      const shown = async () =>
        byOrder((await peekAs(rt, ana, space)).cards.filter((c) => c.column === "done"))
          .map((c) => c._id);
      // A sequence that's the same each time: how the cards should stand, kept here, too.
      let seed = 7;
      const any = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
      const expected = [...ids];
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
