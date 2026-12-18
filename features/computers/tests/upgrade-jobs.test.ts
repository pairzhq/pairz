/**
 * Jobs agents are told of, as releases before rc.106 kept them
 * (`computer.upgradeJobs`): an open job call (chat's `call`, kind `job`) and
 * an older watch (`jobWatch`) become jobs, their waits armed again under
 * their new timers and the old ones gone, as the deploy starts, before
 * anything runs. A call whose job ended wakes its agent, if `chat.call`
 * never did; one settled otherwise is only deleted. A dry run writes
 * nothing; running it again changes nothing. A job kept so is told as any
 * is: at home, from the system, replying to its call.
 */
import { assertEquals } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  TIMERS,
} from "../../../runtime/mod.ts";
import type { Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models from "../../models/mod.ts";
import { chat, type Message } from "../../chat/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { computers } from "../mod.ts";
import { tempDir, tempFile, test } from "../../../testing/mod.ts";

const maintainer: Actor = { kind: "maintenance", id: "maintenance" };

const seed = defineFeature({
  name: "seed",
  resources: {
    agents: { assistant: { instructions: "Hi.", model: "fake/echo", default: true } },
  },
  actions: {
    // What rc.105 left, written as it wrote it: by trusted code.
    "test.seed": defineAction({
      input: { type: "object" },
      run: (ctx, input: { docs: Record<string, Record<string, unknown>[]> }) =>
        ctx.as().transaction(async (tx) => {
          for (const [collection, docs] of Object.entries(input.docs)) {
            await tx.db.collection(collection).insertMany(docs);
          }
        }),
    }),
    // Timers as those releases set them: only their ids matter here.
    "test.timers": defineAction({
      input: { type: "object" },
      run: async (ctx, input: { ids: string[] }) => {
        for (const id of input.ids) {
          await ctx.schedule("computer.watch", { job: id }, { at: Date.now() + 1e9, id });
        }
      },
    }),
    "test.remove": defineAction({
      input: { type: "object" },
      run: (ctx, input: { collection: string; _id: string }) =>
        ctx.as().db.collection(input.collection).deleteMany({ _id: input._id }),
    }),
    "test.records": defineAction({
      input: { type: "object", properties: { collection: { type: "string" } } },
      run: (ctx, input) => ctx.as().db.collection(input.collection!).find({}),
    }),
  },
});

const features = [models, chat, spaces, identity, contacts, computers, seed];
/** As releases before had them, with no upgrades: the first runtime holds them back. */
const before = features.map((feature) => ({ ...feature, upgrades: [] }));
/** Chat's turns aren't this test's: the wake is put on the record, and nothing answers it here. */
const { "chat.turn": _turn, ...others } = chat.processors!;
const after = features.map((feature) =>
  feature === chat ? { ...chat, processors: others } : feature
);
const at = "2026-12-17T12:00:00.000Z";
const scope = { space: "s1", folder: "s1", who: "agent:assistant" };

/** Each kind of store, opened again by each runtime (one closing it closes it). */
const stores: Record<string, () => () => Store | Promise<Store>> = {
  memory: () => {
    const store = memoryStore();
    return () => store;
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return () => sqliteStore({ path });
  },
  pglite: () => {
    const path = tempDir();
    return () => postgresStore({ url: `file://${path}` });
  },
};

for (const [kind, place] of Object.entries(stores)) {
  test(`${kind}: the jobs agents are told of, kept the old ways, are kept as jobs, watched again`, () =>
    upgrades(place()));
}

async function upgrades(open: () => Store | Promise<Store>) {
  const first = await createRuntime({ store: await open(), features: before });
  const records = <T>(runtime: typeof first, collection: string) =>
    runtime.call<T[]>("test.records", { collection });
  let thread = "";
  try {
    ({ thread } = await first.call<{ thread: string }>("chat.send", {
      text: "build it",
      from: "ana",
      to: ["assistant"],
    }));
    await first.call("test.seed", {
      docs: {
        // Away: a wait on it waits until it comes.
        computer: [{ _id: "c1", owner: "ana", secret: "x", online: false, at }],
        call: [
          {
            _id: "call-open",
            kind: "job",
            job: { computer: "c1", id: "job-1", name: "build", scope, in: "s1", origin: { r: 1 } },
            turn: "run-1",
            agent: "assistant",
            thread,
            trigger: "m1",
            hops: 0,
            mode: "notify",
            by: { kind: "person", id: "ana" },
            to: ["job-1"],
            pending: ["job-1"],
            at,
          },
          {
            _id: "call-done",
            kind: "job",
            job: { computer: "c1", id: "job-2", name: "lint", scope, in: "s1" },
            turn: "run-1",
            agent: "assistant",
            thread,
            trigger: "m1",
            hops: 0,
            mode: "notify",
            to: ["job-2"],
            pending: [],
            outcome: "succeeded",
            at,
          },
          // It ended and its notice was written; `chat.call` never woke its agent.
          {
            _id: "call-ended",
            kind: "job",
            job: { computer: "c1", id: "job-4", name: "test", scope, in: "s1" },
            turn: "run-1",
            agent: "assistant",
            thread,
            trigger: "m1",
            hops: 0,
            mode: "notify",
            by: { kind: "person", id: "ana" },
            to: ["job-4"],
            pending: [],
            settledBy: "call-ended:ended",
            outcome: "succeeded",
            at,
          },
          // Its agent stopped it: told to nobody.
          {
            _id: "call-stopped",
            kind: "job",
            job: { computer: "c1", id: "job-5", name: "watch", scope, in: "s1" },
            turn: "run-1",
            agent: "assistant",
            thread,
            trigger: "m1",
            hops: 0,
            mode: "notify",
            to: ["job-5"],
            pending: [],
            silent: true,
            outcome: "stopped",
            at,
          },
        ],
        message: [{
          _id: "call-ended:ended",
          thread,
          in: "s1",
          from: "system",
          to: ["assistant"],
          text: "OK.",
          via: { kind: "job", name: "test" },
          at,
        }],
        jobWatch: [{
          _id: "c1:job-3",
          computer: "c1",
          job: "job-3",
          name: "serve",
          scope,
          thread,
          in: "s1",
          agent: "assistant",
          person: "ana",
          at,
        }],
      },
    });
    await first.call("test.timers", {
      ids: ["computer.watch:call:call-open", "computer.watch:c1:job-3"],
    });
    const dry = await first.call("computer.upgradeJobs", { dryRun: true }, { actor: maintainer });
    assertEquals(dry, { calls: 1, watches: 1, woken: 1, deleted: 4 + 1 });
    assertEquals(await records(first, "job"), []);
  } finally {
    await first.close();
  }

  const store = await open();
  const runtime = await createRuntime({ store, features: after });
  try {
    await runtime.idle();
    // The job that ended woke its agent, as `chat.call` would have, to answer its notice.
    const woken = (await store.events(0)).filter((e) => e.id.endsWith(":settled"));
    assertEquals(woken.map((e) => [e.id, e.data]), [[
      "call-ended:settled",
      {
        thread,
        agent: "assistant",
        trigger: "call-ended:ended",
        hops: 0,
        by: { kind: "person", id: "ana" },
      },
    ]]);
    const jobs = await records<Record<string, unknown>>(runtime, "job");
    assertEquals(jobs.map((j) => [j._id, j.id, j.run, j.call, j.by, j.ended]), [
      [
        "call-open",
        "job-1",
        "run-1",
        "call-open",
        { kind: "person", id: "ana", origin: { r: 1 } },
        undefined,
      ],
      ["c1:job-3", "job-3", undefined, undefined, { kind: "person", id: "ana" }, undefined],
    ]);
    assertEquals(await records(runtime, "call"), []);
    assertEquals(await records(runtime, "jobWatch"), []);
    // Each was waited on again at once (its computer away, it waits for it to come); the old
    // timers are gone.
    const timers = (await store.find(TIMERS, {})).map((t) => String(t._id));
    assertEquals(timers.filter((id) => id.startsWith("computer.watch:")), []);
    // Run again: nothing left to do.
    assertEquals(
      await runtime.call("computer.upgradeJobs", {}, { actor: maintainer }),
      { calls: 0, watches: 0, woken: 0, deleted: 0 },
    );
    // Its computer gone, a job is told as unknown: at home, from the system, replying to its call.
    await runtime.call("test.remove", { collection: "computer", _id: "c1" });
    await runtime.call("computer.watch", { job: "call-open" });
    const [notice] = (await records<Message>(runtime, "message")).filter((m) =>
      m._id === "call-open:ended"
    );
    assertEquals([notice.from, notice.to, notice.replyTo, notice.thread], [
      "system",
      ["assistant"],
      "call-open",
      thread,
    ]);
  } finally {
    await runtime.close();
  }
}
