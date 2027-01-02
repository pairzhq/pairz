/**
 * Workflows as rc.125 kept them, whose columns had no stage of their own: the deploy
 * (`board.upgradeStages`) says each one's, from its name or what it was made as, and runs once.
 */
import assert from "node:assert/strict";
import { createRuntime, type Store } from "pairz";
import { chat } from "pairz/features/chat";
import { identity } from "pairz/features/identity";
import { models } from "pairz/features/models";
import { spaces } from "pairz/features/spaces";
import { memoryStore } from "pairz/stores/memory";
import { sqliteStore } from "pairz/stores/sqlite";
import { tempFile, test } from "pairz/testing";
import { defineFeature } from "pairz";
import { workflows } from "../../mod.ts";
import type { Stage, Workflow } from "../../features/workflows/contract.ts";

const app = defineFeature({
  name: "app",
  actions: {
    "test.workflows": { run: (ctx) => ctx.as().db.collection<Workflow>("workflow").find({}) },
  },
});

const stores: Record<string, () => () => Store | Promise<Store>> = {
  memory: () => {
    const store = memoryStore();
    return () => store;
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return () => sqliteStore({ path });
  },
};

const columns: [id: string, name: string, Stage][] = [
  ["todo", "To do", "todo"],
  ["not-started", "Not started", "todo"],
  ["paused", "Paused", "blocked"],
  ["em-andamento", "Em andamento", "doing"],
  // Renamed since: what it was made as says it.
  ["doing", "Lab work", "doing"],
  ["done", "Done", "done"],
];

for (const [kind, place] of Object.entries(stores)) {
  test(`${kind}: columns from before say their stage, once, and people's own stay`, async () => {
    const open = place();
    const store = await open();
    const base = [models, chat, spaces, identity];
    const old = { ...workflows, upgrades: [], reshapes: {} };
    await (await createRuntime({ store, features: [...base, old, app] })).call(
      "test.workflows",
      {},
    );
    const { epoch } = await store.open();
    await store.transaction(epoch, async (tx) => {
      await tx.insert("board", [{
        _id: "plan",
        in: "lab",
        name: "Plan",
        at: "2026-12-28T10:00:00.000Z",
        columns: columns.map(([id, name]) => ({ id, name })),
      }]);
    });
    const log = console.log;
    const said: string[] = [];
    console.log = (line: string) => void said.push(line);
    const start = async (change?: Stage) => {
      const rt = await createRuntime({ store: await open(), features: [...base, workflows, app] });
      const [workflow] = await rt.call<Workflow[]>("test.workflows", {});
      if (change) {
        await rt.call("workflow.update", {
          workflow: "plan",
          columns: workflow.columns.map((c) => c.id === "paused" ? { ...c, stage: change } : c),
        });
      }
      await rt.close();
      return workflow.columns.map((c) => [c.id, c.name, c.stage]);
    };
    try {
      assert.deepEqual(await start("review"), columns);
      assert.equal((await start())[2][2], "review", "what people choose since is theirs");
      const lines = said.filter((l) => String(l).includes("board.upgradeStages"));
      assert.equal(lines.length, 1);
      assert.equal(JSON.parse(lines[0]).workflows, 1);
    } finally {
      console.log = log;
    }
  });
}
