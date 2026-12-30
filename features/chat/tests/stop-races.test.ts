/**
 * Focused tests for two possible Stop races in Pairz rc.104 (before M1.3):
 *
 * 1. Stop vs. the last owed reply (memory + PGlite):
 *    - 1A: Stop writes "(stopped)" before setting call.silent=true; last reply's $pull lands in
 *          between -> does the stopped turn wake, call the LLM again, and hit duplicate_key?
 *    - 1B: Stop reads the parked steps; the last reply commits (its check-off and the run's
 *          resume with it) and the run answers before Stop goes on -> does the turn end up
 *          answered once, neither stopped twice nor stuck?
 *    - 1C: The last reply reads whether its run was stopped before Stop runs, and commits (its
 *          check-off, with the resume) after Stop returned -> does the turn wake after Stop
 *          returned?
 *    Since rc.106's integration a reply's check-off, its read of the step and the resume are
 *    one commit (lib/delivery.ts `deliver`): there's no gap between them to race in, so 1B and
 *    1C race the commit as a whole.
 *    - 1D: Un-instrumented concurrent Promise.all([reply, stop]) across repeated trials.
 *
 * 2. Recursive Stop (memory + PGlite):
 *    - 2A: Existing thread — unrelated agent's running turn in destination thread.
 *    - 2B: Existing thread — unrelated turn of the SAME agent running while lead's child turn is
 *          queued behind it on the same lane (kills unrelated turn AND misses child turn?).
 *    - 2C: Existing thread — unrelated parked turn in destination thread.
 *    - 2D: Subthread — already-settled call in an active multi-call turn vs. new unrelated work
 *          started in that subthread.
 *    - 2E: Same-thread agent-scoped stop (`chat.stop({ thread, agent: "lead" })`) when lead
 *          delegated to another agent in the same thread.
 *
 * Each test asserts the SAFE invariant: passing means rc.104 is safe on that case; failing
 * reproduces the bug.
 */
import { assert, assertEquals } from "@std/assert";
import {
  createRuntime,
  defineFeature,
  type Event,
  type Filter,
  type FindOptions,
  type Store,
  type ViewContext,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { chat, type Live, type Message } from "../mod.ts";
import { test } from "../../../testing/mod.ts";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

/**
 * Wraps a store's `find` and `findOne` to coordinate real async read boundaries without touching
 * transactions, commands, or locks.
 */
function hookReads(
  inner: Store,
  onRead: (
    op: "find" | "findOne",
    collection: string,
    filter: Filter | undefined,
    run: () => Promise<unknown>,
  ) => Promise<unknown>,
): Store {
  return new Proxy(inner, {
    get(target, prop, receiver) {
      if (prop === "find") {
        return (collection: string, filter?: Filter, options?: FindOptions) =>
          onRead("find", collection, filter, () => target.find(collection, filter, options));
      }
      if (prop === "findOne") {
        return (collection: string, filter?: Filter, options?: FindOptions) =>
          onRead("findOne", collection, filter, () => target.findOne(collection, filter, options));
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  pglite: () => postgresStore({ url: ":memory:" }),
};

const ana = { kind: "person", id: "ana" } as const;

// ---------------------------------------------------------------------------
// Group 1: Stop vs. the last owed reply
// ---------------------------------------------------------------------------

function makeReplyRaceApp() {
  /** Number of LLM calls per logical turn id (`tags.turn`). */
  const llmCallsByTurn = new Map<string, number>();
  /** Non-cancellation failures and retries on `chat.turn` (e.g. duplicate_key). */
  const unexpectedErrors: { type: string; event: string; error: unknown }[] = [];
  const resumedEvents: Event[] = [];

  const adapter: LlmAdapter = {
    async *generate({ connection, messages, tags }) {
      const turnId = tags?.turn ?? "unknown";
      llmCallsByTurn.set(turnId, (llmCallsByTurn.get(turnId) ?? 0) + 1);
      if (connection.model === "asker") {
        if (messages.some((m) => m.role === "tool")) {
          yield { type: "text", text: "Resumed after reply." };
          return;
        }
        yield {
          type: "tool_call",
          call: {
            id: "q0",
            name: "send_message",
            input: { to: "ana", text: "Which city?", mode: "await" },
          },
        };
        return;
      }
      yield { type: "text", text: "ok" };
    },
  };

  const app = defineFeature({
    name: "app",
    resources: {
      provider: { m: { adapter: "m" } },
      agents: {
        asker: { instructions: "Hi.", model: "m/asker", tools: ["send_message"], default: true },
      },
    },
    adapters: { llm: { m: adapter } },
    processors: {
      watchTurnFailed: {
        on: "processor.failed",
        where: { processor: "chat.turn" },
        run: (_ctx, event) => {
          const error = event.data.error as { code?: string } | undefined;
          if (error?.code !== "cancelled") {
            unexpectedErrors.push({
              type: event.type,
              event: String(event.data.event ?? ""),
              error,
            });
          }
        },
      },
      watchTurnRetried: {
        on: "processor.retried",
        where: { processor: "chat.turn" },
        run: (_ctx, event) => {
          unexpectedErrors.push({
            type: event.type,
            event: String(event.data.event ?? ""),
            error: event.data.error,
          });
        },
      },
      watchResumed: {
        on: "turn.requested",
        where: { turn: { $exists: true } },
        run: (_ctx, event) => {
          resumedEvents.push(event);
        },
      },
    },
  });
  return { app, llmCallsByTurn, unexpectedErrors, resumedEvents };
}

for (const [storeName, makeStore] of Object.entries(stores)) {
  test(`${storeName} [1A]: Stop writes (stopped) before call.silent=true while last reply $pulls`, async () => {
    const { app, llmCallsByTurn, unexpectedErrors, resumedEvents } = makeReplyRaceApp();
    let armed = false;
    let hookFired = false;
    let targetThread = "";
    const stopEnteredWorkingIn = deferred();
    const releaseStop = deferred();

    const raw = await makeStore();
    const store = hookReads(raw, async (_op, collection, filter, run) => {
      // In chat.stop.ts, after answer(..., "(stopped)") commits, workingIn() calls
      // thread.findOne({ _id: thread }) before call.updateOne({ pending: [], silent: true }).
      if (armed && !hookFired && collection === "thread" && filter?._id === targetThread) {
        const stoppedAlready = await raw.find("message", { thread: targetThread, stopped: true });
        if (stoppedAlready.length > 0) {
          hookFired = true;
          stopEnteredWorkingIn.resolve();
          await releaseStop.promise;
        }
      }
      return await run();
    });

    const runtime = await createRuntime({ store, features: [models, chat, app], cache: false });
    try {
      const { thread, message: firstMsg } = await runtime.call<
        { thread: string; message: string }
      >("chat.send", {
        from: "ana",
        to: ["asker"],
        text: "Plan a trip",
      });
      targetThread = thread;
      const turnId = `${firstMsg}:asker`;
      await runtime.idle();
      const asked = (await runtime.query<Message[]>("message.questions", { person: "ana" }))[0];
      assertEquals(asked.text, "Which city?");
      assertEquals(llmCallsByTurn.get(turnId), 1);

      // Arm the hook so chat.stop pauses right between answer("(stopped)") and call.updateOne.
      armed = true;
      const stopPromise = runtime.call<{ stopped: number }>("chat.stop", { thread });
      await stopEnteredWorkingIn.promise;

      // Last owed reply arrives right in that window and settles the call.
      await runtime.call("chat.send", {
        thread,
        from: "ana",
        text: "Lisbon",
        replyTo: asked._id,
      });
      // Give what the reply started a moment to run before Stop finishes.
      await pause(100);
      releaseStop.resolve();

      await stopPromise;
      await runtime.idle();

      assert(hookFired, "Expected Stop workingIn() read hook to fire");
      const callsForStoppedTurn = llmCallsByTurn.get(turnId) ?? 0;
      assertEquals(
        callsForStoppedTurn,
        1,
        `Stopped turn ${turnId} resumed and called LLM again after Stop (llmCalls=${callsForStoppedTurn}, resumedEvents=${resumedEvents.length}, unexpectedErrors=${
          JSON.stringify(unexpectedErrors)
        })`,
      );
      assertEquals(
        unexpectedErrors,
        [],
        `Stopped turn hit unexpected retry/failure: ${JSON.stringify(unexpectedErrors)}`,
      );
    } finally {
      await runtime.close();
    }
  });

  test(`${storeName} [1B]: Stop reads the parked steps; the last reply commits, and its run answers, before Stop goes on`, async () => {
    const { app, llmCallsByTurn, unexpectedErrors } = makeReplyRaceApp();
    let armed = false;
    let hookFired = false;
    let targetThread = "";
    const stopReadParked = deferred();
    const releaseStop = deferred();

    const raw = await makeStore();
    const store = hookReads(raw, async (_op, collection, filter, run) => {
      // chat.stop reads the steps parked in the thread first (`awaits` set): let it read them
      // (the run still waits), then hold it there.
      if (
        armed && !hookFired && collection === "message" && filter?.thread === targetThread &&
        filter && "awaits" in filter
      ) {
        hookFired = true;
        const docs = await run();
        stopReadParked.resolve();
        await releaseStop.promise;
        return docs;
      }
      return await run();
    });

    // No cache: Stop's reads go to the store, where the hook is.
    const runtime = await createRuntime({ store, features: [models, chat, app], cache: false });
    try {
      const { thread, message: firstMsg } = await runtime.call<
        { thread: string; message: string }
      >("chat.send", {
        from: "ana",
        to: ["asker"],
        text: "Plan a trip",
      });
      targetThread = thread;
      const turnId = `${firstMsg}:asker`;
      await runtime.idle();
      const asked = (await runtime.query<Message[]>("message.questions", { person: "ana" }))[0];
      assertEquals(asked.text, "Which city?");

      armed = true;
      const stopping = runtime.call<{ stopped: number }>("chat.stop", { thread });
      await stopReadParked.promise;
      // The last reply commits now: its check-off, and the run's resume with it.
      await runtime.call("chat.send", {
        thread,
        from: "ana",
        text: "Lisbon",
        replyTo: asked._id,
      });
      // The resumed run answers while Stop waits.
      for (let i = 0; i < 200; i++) {
        if (await raw.findOne("message", { _id: `${turnId}:reply` })) break;
        await pause(10);
      }
      releaseStop.resolve();
      const stopResult = await stopping;
      await runtime.idle();

      assert(hookFired, "Expected Stop's read of the parked steps to be held");
      const history = await runtime.query<Message[]>("message.history", { thread });
      const answers = history.filter((m) => m._id === `${turnId}:reply`);
      assertEquals(
        answers.map((m) => ({ text: m.text, stopped: m.stopped ?? false })),
        [{ text: "Resumed after reply.", stopped: false }],
        `Turn ${turnId} wasn't answered once (stopResult=${JSON.stringify(stopResult)}, llmCalls=${
          llmCallsByTurn.get(turnId)
        })`,
      );
      assertEquals(llmCallsByTurn.get(turnId), 2);
      assertEquals(unexpectedErrors, []);
    } finally {
      await runtime.close();
    }
  });

  test(`${storeName} [1C]: the last reply reads its run's state before Stop, then commits after Stop returns`, async () => {
    const { app, llmCallsByTurn } = makeReplyRaceApp();
    let armed = false;
    let answer = "";
    let hookFired = false;
    const replyRead = deferred();
    const releaseReply = deferred();

    const raw = await makeStore();
    const store = hookReads(raw, async (_op, collection, filter, run) => {
      // The reply reads whether the run it goes back to was stopped (its answer), before its
      // commit: let it read (not stopped yet), then hold it there.
      if (armed && !hookFired && collection === "message" && filter?._id === answer) {
        hookFired = true;
        const docs = await run();
        replyRead.resolve();
        await releaseReply.promise;
        return docs;
      }
      return await run();
    });

    // No cache: the answer is read by id, which a cache would answer without the store.
    const runtime = await createRuntime({ store, features: [models, chat, app], cache: false });
    try {
      const { thread, message: firstMsg } = await runtime.call<
        { thread: string; message: string }
      >("chat.send", {
        from: "ana",
        to: ["asker"],
        text: "Plan a trip",
      });
      const turnId = `${firstMsg}:asker`;
      answer = `${turnId}:reply`;
      await runtime.idle();
      const asked = (await runtime.query<Message[]>("message.questions", { person: "ana" }))[0];

      armed = true;
      const replying = runtime.call("chat.send", {
        thread,
        from: "ana",
        text: "Lisbon",
        replyTo: asked._id,
      });
      await replyRead.promise;

      // Stop runs and finishes: the run answers "(stopped)", and waits on nothing.
      const stopResult = await runtime.call<{ stopped: number }>("chat.stop", { thread });
      releaseReply.resolve();
      await replying;
      await runtime.idle();

      assert(hookFired, "Expected the reply's read of its run's answer to be held");
      // Safe invariant: once Stop returned, the turn must NOT wake and run its LLM.
      const callsForTurn = llmCallsByTurn.get(turnId) ?? 0;
      assertEquals(
        callsForTurn,
        1,
        `Turn ${turnId} woke and ran LLM after Stop completed (llmCalls=${callsForTurn}, stopResult=${
          JSON.stringify(stopResult)
        })`,
      );
      const history = await runtime.query<Message[]>("message.history", { thread });
      const answers = history.filter((m) => m._id === answer);
      assertEquals(answers.map((m) => m.stopped), [true]);
    } finally {
      await runtime.close();
    }
  });

  test(`${storeName} [1D]: un-instrumented Promise.all([reply, stop]) race across 12 trials`, async () => {
    const { app, llmCallsByTurn, unexpectedErrors } = makeReplyRaceApp();
    const runtime = await createRuntime({
      store: await makeStore(),
      features: [models, chat, app],
    });
    try {
      const badOutcomes: string[] = [];
      for (let i = 0; i < 12; i++) {
        const beforeErr = unexpectedErrors.length;
        const { thread, message: firstMsg } = await runtime.call<
          { thread: string; message: string }
        >("chat.send", {
          from: "ana",
          to: ["asker"],
          text: `Plan trip ${i}`,
        });
        const turnId = `${firstMsg}:asker`;
        await runtime.idle();
        const asked = (await runtime.query<Message[]>("message.questions", { person: "ana" }))
          .find((m) => m.thread === thread)!;

        // Fire stop and reply concurrently with zero hooks. The reply may win, and the run resume
        // before Stop reaches it, which then stops it there: nothing of it runs once Stop returned.
        let callsAtStop = 0;
        const [stopRes] = await Promise.all([
          runtime.call<{ stopped: number }>("chat.stop", { thread }).then((stopped) => {
            callsAtStop = llmCallsByTurn.get(turnId) ?? 0;
            return stopped;
          }),
          runtime.call("chat.send", {
            thread,
            from: "ana",
            text: `Lisbon ${i}`,
            replyTo: asked._id,
          }),
        ]);
        await runtime.idle();

        const history = await runtime.query<Message[]>("message.history", { thread });
        const ownReply = history.find((m) => m._id === `${turnId}:reply`);
        const callsForTurn = llmCallsByTurn.get(turnId) ?? 0;
        const newErrs = unexpectedErrors.slice(beforeErr);

        if (!ownReply) {
          badOutcomes.push(`trial ${i}: STUCK (no ${turnId}:reply, stopped=${stopRes.stopped})`);
        } else if (ownReply.stopped && callsForTurn > callsAtStop) {
          badOutcomes.push(
            `trial ${i}: STOPPED AND RESUMED (llmCalls=${callsForTurn}, errs=${
              JSON.stringify(newErrs)
            })`,
          );
        } else if (newErrs.length > 0) {
          badOutcomes.push(`trial ${i}: UNEXPECTED ERROR (${JSON.stringify(newErrs)})`);
        }
      }
      assertEquals(badOutcomes, [], `Natural concurrent race failures: ${badOutcomes.join("; ")}`);
    } finally {
      await runtime.close();
    }
  });
}

// A fan-out's last replies at once: each checks itself off the step (a `$pull` of its own entry,
// one statement on PostgreSQL), and its run resumes once, however they interleave.
for (const [storeName, makeStore] of Object.entries(stores)) {
  test(`${storeName} [1E]: concurrent last replies to a fan-out resume its run once, across 8 trials`, async () => {
    const llmCalls = new Map<string, number>();
    const adapter: LlmAdapter = {
      async *generate({ messages, tags }) {
        const run = tags?.turn ?? "unknown";
        llmCalls.set(run, (llmCalls.get(run) ?? 0) + 1);
        if (messages.some((m) => m.role === "tool")) {
          yield { type: "text", text: "Both in." };
          return;
        }
        for (const [i, to] of ["ana", "bob"].entries()) {
          yield {
            type: "tool_call",
            call: {
              id: `q${i}`,
              name: "send_message",
              input: { to, text: `${to}?`, mode: "await" },
            },
          };
        }
      },
    };
    const app = defineFeature({
      name: "app",
      resources: {
        provider: { m: { adapter: "m" } },
        agents: {
          asker: { instructions: "Hi.", model: "m/asker", tools: ["send_message"], default: true },
        },
      },
      adapters: { llm: { m: adapter } },
    });
    const runtime = await createRuntime({
      store: await makeStore(),
      features: [models, chat, app],
    });
    try {
      const bad: string[] = [];
      for (let i = 0; i < 8; i++) {
        // Ana and Bob both in the conversation, so the asker can ask each.
        const { thread } = await runtime.call<{ thread: string }>("chat.send", {
          from: "ana",
          to: [],
          text: `Trip ${i}`,
        });
        await runtime.call("chat.send", { thread, from: "bob", to: [], text: "I'm in." });
        const { message } = await runtime.call<{ message: string }>("chat.send", {
          thread,
          from: "ana",
          to: ["asker"],
          text: "Ask us.",
        });
        const run = `${message}:asker`;
        await runtime.idle();
        const asked: Message[] = [];
        for (const person of ["ana", "bob"]) {
          asked.push(
            ...(await runtime.query<Message[]>("message.questions", { person }))
              .filter((m) => m.turn === run),
          );
        }
        await Promise.all(asked.map((m) =>
          runtime.call("chat.send", {
            thread,
            from: m.to[0],
            text: "yes",
            replyTo: m._id,
          })
        ));
        await runtime.idle();
        const answer = await runtime.query<Message[]>("message.history", { thread })
          .then((h) => h.find((m) => m._id === `${run}:reply`));
        if (asked.length !== 2 || answer?.text !== "Both in." || llmCalls.get(run) !== 2) {
          bad.push(
            `trial ${i}: asked=${asked.length} calls=${llmCalls.get(run)} answer=${answer?.text}`,
          );
        }
      }
      assertEquals(bad, []);
    } finally {
      await runtime.close();
    }
  });
}

// ---------------------------------------------------------------------------
// Group 2: Recursive Stop
// ---------------------------------------------------------------------------

function makeRecursiveStopApp() {
  const ran: { agent: string; prompt: string; completed: boolean }[] = [];
  const gates = new Map<string, ReturnType<typeof deferred>>();

  const adapter: LlmAdapter = {
    async *generate({ connection, signal, messages }) {
      const lastUser = [...messages].reverse().find((m) => m.role === "user")?.text ?? "";

      if (connection.model === "lead") {
        if (messages.some((m) => m.role === "tool")) {
          yield { type: "text", text: "Lead done." };
          return;
        }
        const toThread = lastUser.match(/to-thread:([^:]+):([^:]+):(.+)/);
        if (toThread) {
          const [, thread, to, text] = toThread;
          yield {
            type: "tool_call",
            call: { id: "c0", name: "send_message", input: { thread, to, text } },
          };
          return;
        }
        const parallel = lastUser.match(/parallel-sub:([^|]+)\|(.+)/);
        if (parallel) {
          const [, fastText, slowText] = parallel;
          yield {
            type: "tool_call",
            call: {
              id: "c0",
              name: "send_message",
              input: { to: "fast", text: fastText, in: "subthread" },
            },
          };
          yield {
            type: "tool_call",
            call: {
              id: "c1",
              name: "send_message",
              input: { to: "slow", text: slowText, in: "subthread" },
            },
          };
          return;
        }
        const same = lastUser.match(/same-thread:([^:]+):(.+)/);
        if (same) {
          const [, to, text] = same;
          yield {
            type: "tool_call",
            call: { id: "c0", name: "send_message", input: { to, text, in: "thread" } },
          };
          return;
        }
        yield { type: "text", text: "Lead default." };
        return;
      }

      if (connection.model === "parker") {
        if (messages.some((m) => m.role === "tool")) {
          yield { type: "text", text: "Parker resumed." };
          return;
        }
        yield {
          type: "tool_call",
          call: {
            id: "p0",
            name: "send_message",
            input: { to: "ana", text: "Parker question?", mode: "await" },
          },
        };
        return;
      }

      if (connection.model === "fast") {
        yield { type: "text", text: `Fast: ${lastUser}` };
        return;
      }

      const entry = { agent: connection.model, prompt: lastUser, completed: false };
      ran.push(entry);
      const gateKey = `${connection.model}:${lastUser.trim()}`;
      const gate = gates.get(gateKey);
      yield { type: "text", text: `[${connection.model}] start` };
      if (gate) {
        await new Promise<void>((resolve) => {
          if (signal?.aborted) return resolve();
          signal?.addEventListener("abort", () => resolve(), { once: true });
          void gate.promise.then(() => resolve());
        });
        if (signal?.aborted) return;
      } else {
        for (let k = 0; k < 4; k++) {
          await pause(80);
          if (signal?.aborted) return;
        }
      }
      entry.completed = true;
      yield { type: "text", text: ` end` };
    },
  };

  const app = defineFeature({
    name: "app",
    resources: {
      provider: { m: { adapter: "m" } },
      agents: {
        lead: { instructions: "Hi.", model: "m/lead", tools: ["send_message"] },
        worker: { instructions: "Hi.", model: "m/worker", default: true },
        other: { instructions: "Hi.", model: "m/other" },
        slow: { instructions: "Hi.", model: "m/slow" },
        fast: { instructions: "Hi.", model: "m/fast" },
        parker: { instructions: "Hi.", model: "m/parker", tools: ["send_message"] },
      },
    },
    adapters: { llm: { m: adapter } },
    views: {
      writing: (item: { thread: string }, ctx: ViewContext) =>
        (ctx.db.collection<Live>("live").find({ thread: item.thread }).value ?? []).map((l) => ({
          agent: l.agent,
          text: l.text,
        })),
    },
  });

  return { app, ran, gates };
}

async function waitForWriting(
  runtime: Awaited<ReturnType<typeof createRuntime>>,
  thread: string,
  agent: string,
) {
  const obs = runtime.observe<{ agent: string; text: string }[]>("writing", { thread });
  try {
    await new Promise<void>((resolve) => {
      const check = () => {
        const out = obs.get();
        if (
          out.status === "ready" && out.value.some((l) => l.agent === agent && l.text.length > 0)
        ) {
          resolve();
        }
      };
      obs.subscribe(check);
      check();
    });
  } finally {
    obs.close();
  }
}

for (const [storeName, makeStore] of Object.entries(stores)) {
  test(`${storeName} [2A]: recursive Stop in existing thread does NOT stop an unrelated agent's turn`, async () => {
    const { app, gates } = makeRecursiveStopApp();
    const otherGate = deferred();
    const workerGate = deferred();
    gates.set("other:Ana asks other", otherGate);
    gates.set("worker:Check B", workerGate);

    const runtime = await createRuntime({
      store: await makeStore(),
      features: [models, chat, app],
    });
    try {
      const { thread: threadB } = await runtime.call<{ thread: string }>("chat.send", {
        to: ["other"],
        text: "Ana asks other",
      }, { actor: ana });
      await waitForWriting(runtime, threadB, "other");

      const { thread: threadA } = await runtime.call<{ thread: string }>("chat.send", {
        to: ["lead"],
        text: `to-thread:${threadB}:worker:Check B`,
      }, { actor: ana });
      await waitForWriting(runtime, threadB, "worker");

      await runtime.call("chat.stop", { thread: threadA }, { actor: ana });
      otherGate.resolve();
      workerGate.resolve();
      await runtime.idle();

      const msgsB = await runtime.query<Message[]>("message.history", { thread: threadB });
      const otherReply = msgsB.find((m) => m.from === "other" && m._id.endsWith(":reply"))!;
      const workerReply = msgsB.find((m) => m.from === "worker" && m._id.endsWith(":reply"))!;

      assertEquals(workerReply.stopped, true, "lead's child turn (worker) should be stopped");
      assertEquals(
        otherReply.stopped,
        undefined,
        `Unrelated agent 'other' in thread B was stopped! text="${otherReply.text}"`,
      );
      assertEquals(otherReply.text, "[other] start end");
    } finally {
      await runtime.close();
    }
  });

  test(`${storeName} [2B]: recursive Stop in existing thread does NOT kill same agent's unrelated turn nor miss queued child turn`, async () => {
    const { app, gates } = makeRecursiveStopApp();
    const anaGate = deferred();
    gates.set("worker:Ana task in B", anaGate);

    const runtime = await createRuntime({
      store: await makeStore(),
      features: [models, chat, app],
    });
    try {
      const { thread: threadB } = await runtime.call<{ thread: string }>("chat.send", {
        to: ["worker"],
        text: "Ana task in B",
      }, { actor: ana });
      await waitForWriting(runtime, threadB, "worker");

      const { thread: threadA } = await runtime.call<{ thread: string }>("chat.send", {
        to: ["lead"],
        text: `to-thread:${threadB}:worker:Lead task in B`,
      }, { actor: ana });
      for (let i = 0; i < 40; i++) {
        const msgs = await runtime.query<Message[]>("message.history", { thread: threadB });
        if (msgs.some((m) => m.from === "lead" && m.text === "Lead task in B")) break;
        await pause(25);
      }

      await runtime.call("chat.stop", { thread: threadA }, { actor: ana });
      anaGate.resolve();
      await runtime.idle();

      const msgsB = await runtime.query<Message[]>("message.history", { thread: threadB });
      const anaMsg = msgsB.find((m) => m.text === "Ana task in B")!;
      const leadMsg = msgsB.find((m) => m.text === "Lead task in B")!;
      const anaReply = msgsB.find((m) => m.from === "worker" && m.replyTo === anaMsg._id);
      const leadReply = msgsB.find((m) => m.from === "worker" && m.replyTo === leadMsg._id);

      const problems: string[] = [];
      if (anaReply?.stopped !== undefined) {
        problems.push(`Ana's unrelated turn on worker was killed (text="${anaReply?.text}")`);
      }
      if (leadReply && leadReply.stopped !== true) {
        problems.push(
          `Lead's queued child turn was MISSED by Stop and ran to completion (text="${leadReply.text}")`,
        );
      }
      assertEquals(problems, [], problems.join("; "));
    } finally {
      await runtime.close();
    }
  });

  test(`${storeName} [2C]: recursive Stop in existing thread does NOT kill an unrelated parked turn`, async () => {
    const { app, gates } = makeRecursiveStopApp();
    const workerGate = deferred();
    gates.set("worker:Check B", workerGate);

    const runtime = await createRuntime({
      store: await makeStore(),
      features: [models, chat, app],
    });
    try {
      const { thread: threadB } = await runtime.call<{ thread: string }>("chat.send", {
        to: ["parker"],
        text: "Start parker",
      }, { actor: ana });
      await runtime.idle();
      const questionsBefore = await runtime.query<Message[]>("message.questions", {
        person: "ana",
      });
      assertEquals(questionsBefore.length, 1);

      const { thread: threadA } = await runtime.call<{ thread: string }>("chat.send", {
        to: ["lead"],
        text: `to-thread:${threadB}:worker:Check B`,
      }, { actor: ana });
      await waitForWriting(runtime, threadB, "worker");

      await runtime.call("chat.stop", { thread: threadA }, { actor: ana });
      workerGate.resolve();
      await runtime.idle();

      const msgsB = await runtime.query<Message[]>("message.history", { thread: threadB });
      const parkerStopped = msgsB.find((m) => m.from === "parker" && m.stopped);
      assertEquals(
        parkerStopped,
        undefined,
        `Unrelated parked turn 'parker' in thread B was stopped!`,
      );
      const questionsAfter = await runtime.query<Message[]>("message.questions", {
        person: "ana",
      });
      assertEquals(questionsAfter.length, 1, "parker's open question should still be pending");
    } finally {
      await runtime.close();
    }
  });

  test(`${storeName} [2D]: Stop in parent does NOT stop unrelated later turn in an already-settled subthread`, async () => {
    const { app, gates } = makeRecursiveStopApp();
    const slowGate = deferred();
    const followupGate = deferred();
    gates.set("slow:Slow work", slowGate);
    gates.set("other:Followup in S1", followupGate);

    const runtime = await createRuntime({
      store: await makeStore(),
      features: [models, chat, app],
    });
    try {
      const { thread: threadA } = await runtime.call<{ thread: string }>("chat.send", {
        to: ["lead"],
        text: "parallel-sub:Fast work|Slow work",
      }, { actor: ana });

      let sub1 = "";
      let sub2 = "";
      for (let i = 0; i < 40; i++) {
        const msgsA = await runtime.query<Message[]>("message.history", { thread: threadA });
        const m1 = msgsA.find((m) => m.text === "Fast work" && m.subthread);
        const m2 = msgsA.find((m) => m.text === "Slow work" && m.subthread);
        if (m1?.subthread && m2?.subthread) {
          sub1 = m1.subthread;
          sub2 = m2.subthread;
          break;
        }
        await pause(25);
      }
      assert(sub1 && sub2, "Expected both subthreads to exist");
      await waitForWriting(runtime, sub2, "slow");
      for (let i = 0; i < 40; i++) {
        const msgs1 = await runtime.query<Message[]>("message.history", { thread: sub1 });
        if (msgs1.some((m) => m.from === "fast" && m._id.endsWith(":reply"))) break;
        await pause(25);
      }

      await runtime.call("chat.send", {
        thread: sub1,
        to: ["other"],
        text: "Followup in S1",
      }, { actor: ana });
      await waitForWriting(runtime, sub1, "other");

      await runtime.call("chat.stop", { thread: threadA }, { actor: ana });
      slowGate.resolve();
      followupGate.resolve();
      await runtime.idle();

      const msgs1 = await runtime.query<Message[]>("message.history", { thread: sub1 });
      const otherReply = msgs1.find((m) => m.from === "other" && m._id.endsWith(":reply"))!;
      assertEquals(
        otherReply.stopped,
        undefined,
        `Unrelated turn in already-settled subthread S1 was stopped! text="${otherReply.text}"`,
      );
      assertEquals(otherReply.text, "[other] start end");
    } finally {
      await runtime.close();
    }
  });

  test(`${storeName} [2E]: agent-scoped Stop in same thread stops child turn started by that agent`, async () => {
    const { app, gates } = makeRecursiveStopApp();
    const slowGate = deferred();
    gates.set("slow:Help in same thread", slowGate);

    const runtime = await createRuntime({
      store: await makeStore(),
      features: [models, chat, app],
    });
    try {
      const { thread: threadA } = await runtime.call<{ thread: string }>("chat.send", {
        to: ["lead"],
        text: "same-thread:slow:Help in same thread",
      }, { actor: ana });
      await waitForWriting(runtime, threadA, "slow");

      await runtime.call("chat.stop", { thread: threadA, agent: "lead" }, { actor: ana });
      slowGate.resolve();
      await runtime.idle();

      const msgsA = await runtime.query<Message[]>("message.history", { thread: threadA });
      const slowReply = msgsA.find((m) => m.from === "slow" && m._id.endsWith(":reply"))!;
      assertEquals(
        slowReply.stopped,
        true,
        `Child turn 'slow' started by 'lead' in same thread was NOT stopped when stopping lead! text="${slowReply.text}"`,
      );
    } finally {
      await runtime.close();
    }
  });
}
