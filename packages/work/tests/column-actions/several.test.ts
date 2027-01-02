/**
 * What a column starts in a workflow several spaces see: once for a card, in the first space it's
 * for, never in one that only watches; who comes to see every card starts nothing; and as the
 * workflow is shown to others, or to fewer, its actions go along.
 */
import assert from "node:assert/strict";
import { test } from "pairz/testing";
import { routines } from "pairz/features/routines";
import type { Routine, RoutineRun } from "pairz/features/routines/contract";
import { columnActions } from "../../mod.ts";
import { entering } from "../../contract.ts";
import { org, stores } from "../workflows/start.ts";

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: a column's action runs once for a card, where it's for, and goes where the workflow does`, async () => {
    const { rt, call, all, card, workflow } = await org(make, ["alpha", "beta"], [
      routines,
      columnActions,
    ]);
    const settle = async () => {
      do {
        await rt.idle();
        await new Promise((resolve) => setTimeout(resolve, 10));
      } while (rt.stats().pending > 0);
    };
    try {
      await call("ana", "seen.set", {
        on: "workflow",
        id: workflow,
        in: ["alpha", "beta", "mgmt"],
      });
      await call("ana", "workflow.update", { workflow, fields: [], watch: ["mgmt"] });
      // As Setup makes it: for every space that sees the workflow.
      const make = async (who: string, at: string, schedule: unknown) =>
        (await call<{ routine: string }>(who, "routine.create", {
          in: at,
          name: "Look",
          schedule,
          text: "Look at {card.title}",
          agent: "north",
          post: "card",
        })).routine;
      const look = await make("ana", `workflow:${workflow}`, entering(workflow, "doing"));
      const changes = await make("ana", `workflow:${workflow}`, {
        kind: "event",
        on: ["card.updated"],
      });
      const mine = await make("bob", "alpha", entering(workflow, "doing"));
      const at = async (id: string) =>
        (await all<Routine>("ana", "routine")).find((r) => r._id === id)!.in;
      assert.deepEqual(await at(look), ["alpha", "beta", "mgmt"]);

      const a = await card("bob", "A", { in: ["alpha"] });
      const b = await card("bea", "B", { in: ["beta"] });
      const both = await card("dee", "AB", { in: ["alpha", "beta"] });
      for (const [who, id] of [["bob", a], ["bea", b], ["dee", both]]) {
        await call(who, "card.move", { card: id, column: "doing" });
      }
      await settle();
      const runs = async (id: string) =>
        (await rt.query<RoutineRun[]>("routine.runs", { routine: id, limit: 100 }, {
          actor: { kind: "person", id: "ana" },
        })).length;
      assert.deepEqual([await runs(look), await runs(changes), await runs(mine)], [3, 3, 2]);
      const threads = await all<{ _id: string; in: string[]; title?: string }>("ana", "thread");
      assert.deepEqual(
        threads.filter((t) => t.in).map((t) => t.in.join()).sort(),
        [...Array(6).fill("alpha"), "beta", "beta"],
      );

      // Who sees every card, from here on: no card changed, and nothing starts.
      const before = await runs(changes);
      await call("ana", "workflow.update", { workflow, watch: [] });
      await settle();
      assert.equal(await runs(changes), before);

      // Only Alpha's, then every space's: its actions go along.
      await call("ana", "seen.set", { on: "workflow", id: workflow, in: ["alpha"] });
      await settle();
      assert.deepEqual([await at(look), await at(mine)], [["alpha"], ["alpha"]]);
      await call("ana", "seen.set", { on: "workflow", id: workflow, in: ["*"] });
      await settle();
      assert.deepEqual(await at(look), ["*"]);
    } finally {
      await rt.close();
    }
  });
}
