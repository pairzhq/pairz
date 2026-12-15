/**
 * A job's authority is the owner's to give: an executor's op in a job acts
 * as whom the job works for. Claiming someone else, or nobody (the system),
 * is refused; trusted code that chose to act for another (`ctx.as()`) says
 * whose job it was (what it made names the job's actor, `root`), and only
 * then passes. A system job's code may act for
 * anyone. The executor here is a raw one, sending what it likes; the
 * runtime's own keeps to it too, in a call run again as well as the first.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import { createWorker } from "@oxian/oxian-js";
import { type Actor, createRuntime, defineAction, defineFeature } from "../mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { decode, encode, type Job, OP, type OpReply, output, RUN } from "../wire.ts";
import { acting, rootless } from "../actor.ts";
import { migrated } from "../actor-migration.ts";
import { test } from "../../testing/mod.ts";

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };

const app = defineFeature({
  name: "app",
  collections: { note: { schema: { type: "object" } } },
  actions: {
    // Its input names the actor the raw executor claims for its op.
    "note.read": defineAction({
      input: { type: "object", properties: { as: {} } },
      allow: () => true,
      run: () => null,
    }),
  },
});

test("an executor acts only as its job's actor, or says it acts for them", async () => {
  const topic = `authority-${crypto.randomUUID()}`;
  const rt = await createRuntime({
    store: memoryStore(),
    features: [app],
    executors: 0,
    transports: [{ type: "in-process", config: { topic } }],
  });
  // An executor in this process, as the owner's own are: no key to show.
  const worker = createWorker({
    id: "raw",
    transport: { type: "in-process", config: { topic } },
    capacity: 8,
    workloads: {
      [RUN]: async ({ input, callHost }) => {
        const job = await decode<Job>(input);
        const claimed = (job as { input?: { as?: Actor | null } }).input?.as;
        const call = await callHost({
          workload: OP,
          body: encode({
            ops: [{ op: "find", collection: "note", filter: {}, options: {} }],
            ...(claimed ? { actor: claimed } : {}),
          }),
        });
        const answer = await decode<OpReply>(call.output);
        await call.completed;
        const out = output();
        out.end({ result: "error" in answer ? answer.error.code ?? answer.error.message : "ok" });
        return out.readable;
      },
    },
  });
  await worker.ready;
  try {
    const as = (claimed: Actor | null, actor?: Actor) =>
      rt.call("note.read", { as: claimed }, actor ? { actor } : {});
    assertEquals(await as(ana, ana), "ok");
    assertEquals(await as(bob, ana), "forbidden");
    // Nobody named, in someone's job: that would be the system, unsaid.
    assertEquals(await as(null, ana), "forbidden");
    // Trusted code acting for another says whose job it was: what it made from the job's actor
    // names that job (`root`).
    assertEquals(await as(acting(ana, bob)!, ana), "ok");
    assertEquals(await as(acting(ana)!, ana), "ok");
    assertEquals(await as(acting(acting(acting(ana, bob)), ana)!, ana), "ok");
    assertEquals(await as({ ...bob, via: { kind: "person", id: "eve" } }, ana), "forbidden");
    assertEquals(await as(acting({ kind: "person", id: "eve" }, bob)!, ana), "forbidden");
    // Saying who it came via isn't saying whose job it was: only acting makes that.
    assertEquals(await as({ ...bob, via: ana }, ana), "forbidden");
    // A job that is itself someone acting for another (a timer set through ctx.as()), as it's
    // kept (without the job it was made in): acting on from it is within it, however often.
    const { root: _, ...bobForAna } = acting(ana, bob)!;
    assertEquals(await as(acting(bobForAna)!, bobForAna), "ok");
    assertEquals(await as(acting(acting(bobForAna, ana))!, bobForAna), "ok");
    // What leaves out whose job it was isn't: made from bob alone, or from who came before it.
    assertEquals(await as(acting(bob)!, bobForAna), "forbidden");
    assertEquals(await as(acting(ana, bob)!, bobForAna), "forbidden");
    assertEquals(await as(acting(acting(ana, bob))!, bobForAna), "forbidden");
    // One whose work went through many jobs (each made from the last, as kept): as large as
    // one job's, and acting on from it is within it; made from who it came via, it isn't.
    let long: Actor = ana;
    for (let i = 0; i < 12; i++) {
      long = rootless(acting(long, { kind: i % 2 ? "system" : "person", id: `p${i}` })!);
    }
    assert(JSON.stringify(long).length < 1_000, JSON.stringify(long));
    assertEquals(await as(acting(acting(long, bob), ana)!, long), "ok");
    assertEquals(await as(acting(long.via)!, long), "forbidden");
    // One stored before actors kept their facts acts only as itself, until it's migrated.
    const old: Actor = { kind: "system", id: "system", via: { ...bob, via: ana } };
    assertEquals(await as(old, old), "ok");
    assertEquals(await as({ kind: "system", id: "system", via: old }, old), "forbidden");
    // Migrated, acting on from it is within it; what wasn't made from it isn't.
    const now = migrated(old)!;
    assertEquals(await as(acting(acting(now, bob))!, now), "ok");
    assertEquals(await as({ kind: "system", id: "system", via: now }, now), "forbidden");
    assertEquals(await as(acting(bob, ana)!, now), "forbidden");
    assertEquals(await as(acting(migrated(old.via!)!, ana)!, now), "forbidden");
    // A system job's code may act for anyone.
    assertEquals(await as(bob), "ok");
    assertEquals(await as(null), "ok");
  } finally {
    await worker.stop();
    await rt.close();
  }
});

test("a call run again under its id finds what its nested calls did, as whom it works for", async () => {
  let inner = 0;
  let outer = 0;
  const retried = defineFeature({
    name: "retried",
    actions: {
      "retried.inner": defineAction({ input: { type: "object" }, run: () => ++inner }),
      // Fails once, after its nested call.
      "retried.outer": defineAction({
        input: { type: "object" },
        allow: () => true,
        run: async (ctx) => {
          const n = await ctx.call("retried.inner", {});
          if (++outer === 1) throw new Error("fails once");
          return n;
        },
      }),
    },
  });
  const rt = await createRuntime({ store: memoryStore(), features: [retried] });
  try {
    const call = () => rt.call("retried.outer", {}, { actor: ana, id: "o1" });
    await assertRejects(call, Error, "fails once");
    // Called again under its id, it's a retry: whether its nested call is done is asked in
    // Ana's job, as Ana, and it is: it isn't run again.
    assertEquals(await call(), 1);
    assertEquals([inner, outer], [1, 2]);
  } finally {
    await rt.close();
  }
});
