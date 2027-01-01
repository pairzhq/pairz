/**
 * Boards as 1.0.0-rc.132 kept them, each finished card at the bottom of its
 * column: the deploy (`board.upgradeDone`) puts the latest first, once, and
 * leaves the other columns as they are.
 */
import assert from "node:assert/strict";
import { createRuntime, defineFeature, type Store } from "pairz";
import { chat } from "pairz/features/chat";
import { identity } from "pairz/features/identity";
import { models } from "pairz/features/models";
import { spaces } from "pairz/features/spaces";
import { memoryStore } from "pairz/stores/memory";
import { postgresStore } from "pairz/stores/postgres";
import { sqliteStore } from "pairz/stores/sqlite";
import { env, tempFile, test } from "pairz/testing";
import { boards } from "../../mod.ts";
import type { Card } from "../../features/boards/contract.ts";
import { DEFAULT_COLUMNS } from "../../features/boards/lib/columns.ts";
import { byOrder } from "../../features/boards/lib/order.ts";

const app = defineFeature({
  name: "app",
  actions: { "test.cards": { run: (ctx) => ctx.as().db.collection<Card>("card").find({}) } },
});

const url = env("PAIRZ_TEST_POSTGRES_URL");
const stores: Record<string, () => () => Store | Promise<Store>> = {
  memory: () => {
    const store = memoryStore();
    return () => store;
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return () => sqliteStore({ path });
  },
  ...(url
    ? {
      postgres: () => {
        const schema = `test_${crypto.randomUUID().replaceAll("-", "")}`;
        return () => postgresStore({ url, schema });
      },
    }
    : {}),
};

for (const [kind, place] of Object.entries(stores)) {
  test(`${kind}: finished cards from before stand latest first, once`, async () => {
    const open = place();
    const base = [models, chat, spaces, identity];
    const old = { ...boards, upgrades: ["board.upgradeStages"] };
    const was = await createRuntime({ store: await open(), features: [...base, old, app] });
    await was.call("test.cards", {});
    await was.close();
    const store = await open();
    const { epoch } = await store.open();
    const at = (minute: number) => new Date(Date.UTC(2026, 11, 28, 10, minute)).toISOString();
    const card = (id: string, column: string, order: number, made: number, updated?: number) => ({
      _id: id,
      in: "lab",
      board: "plan",
      column,
      order,
      title: id,
      at: at(made),
      ...(updated === undefined ? {} : { updated: at(updated) }),
    });
    await store.transaction(epoch, async (tx) => {
      await tx.insert("board", [{
        _id: "plan",
        in: "lab",
        name: "Plan",
        at: at(0),
        // Called something else, it's a finished one all the same.
        columns: DEFAULT_COLUMNS.map((c) => c.id === "done" ? { ...c, name: "Shipped" } : c),
      }]);
      await tx.insert("card", [
        card("first", "done", 1024, 1, 10),
        // Dropped among the others on its way in, or put there: nothing tells which.
        card("dropped", "done", 1536, 2, 30),
        card("second", "done", 2048, 3, 20),
        // Made there, and never changed.
        card("made", "done", 3072, 25),
        card("a", "todo", 1024, 4, 40),
        card("b", "todo", 2048, 5),
      ]);
    });
    if (kind !== "memory") await store.close();
    const log = console.log;
    const said: string[] = [];
    console.log = (line: string) => void said.push(line);
    const start = async (then?: string) => {
      const rt = await createRuntime({ store: await open(), features: [...base, boards, app] });
      const cards = byOrder(await rt.call<Card[]>("test.cards", {}));
      if (then) await rt.call("card.move", { card: then, at: "bottom" });
      await rt.close();
      const of = (column: string) => cards.filter((c) => c.column === column).map((c) => c._id);
      return { done: of("done"), todo: of("todo") };
    };
    try {
      assert.deepEqual(await start("dropped"), {
        done: ["dropped", "made", "second", "first"],
        todo: ["a", "b"],
      });
      assert.deepEqual(
        (await start()).done,
        ["made", "second", "first", "dropped"],
        "what people put somewhere since stays",
      );
      const lines = said.filter((l) => String(l).includes("board.upgradeDone"));
      assert.equal(lines.length, 1);
      assert.equal(JSON.parse(lines[0]).columns, 1);
    } finally {
      console.log = log;
    }
  });
}
