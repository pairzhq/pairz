/**
 * Operation budgets: what a turn costs the owner, in executor→owner calls
 * (each one checked and answered by the owner) and jobs, held under ceilings
 * about 20% above what was measured, on the features a full app lists
 * (app.ts). The counts don't depend on timing: a test that fails here found
 * work a turn didn't do before (a read for each message, a job for each
 * step), not noise. Since 2026-12-30 a turn asks the owner before each of its steps what waits for
 * its agent: a call each, which reads nothing from the store. Since 2027-01-02 a turn reads who sees
 * where it works once more (what several spaces see, and the org's agents), however many its steps.
 *
 * Measured 2026-12-08 (before: on 1.0.0-rc.92):
 *
 *                                          calls          jobs
 *   a plain turn, empty / 300 messages     71 / 78        8
 *   a turn of 20 tool steps                135 (211)      9 (48)       (2026-12-30: 181, 11;
 *                                                                     2027-01-02: 188, 11)
 *   showing a 20-message conversation      13 (21)        1        (page.test.tsx)
 */
import { assert } from "@std/assert";
import { test } from "../../testing/mod.ts";
import { ana, cost, start, STEPS } from "./app.ts";

const PLAIN = { calls: 94, jobs: 10 };
const STEPPED = { calls: 195, jobs: 11 };

const within = (what: string, got: { calls: number; jobs: number }, max: typeof PLAIN) =>
  assert(
    got.calls <= max.calls && got.jobs <= max.jobs,
    `${what}: ${got.calls} calls and ${got.jobs} jobs, over ${max.calls} and ${max.jobs}`,
  );

/** Ana's conversation with the app's agents, and how she says something in it. */
async function conversation() {
  const { runtime, space } = await start();
  let thread = "";
  const say = async (text: string, to?: string[]) => {
    thread = (await runtime.call<{ thread: string }>("chat.send", {
      text,
      ...(to ? { to } : {}),
      ...(thread ? { thread } : { in: space }),
    }, { actor: ana })).thread;
  };
  await say("hello");
  await runtime.idle();
  /** Grows it by `n` messages, Ana's and the assistant's in turn, as an import brings them. */
  const grow = async (n: number) => {
    const base = Date.parse("2026-11-01T00:00:00Z");
    await runtime.call("chat.import", {
      thread,
      in: space,
      messages: Array.from({ length: n }, (_, k) => ({
        id: `old-${k}`,
        from: k % 2 ? "assistant" : "ana",
        to: [k % 2 ? "ana" : "assistant"],
        text: `${k}: ${"lorem ipsum dolor sit amet ".repeat(8)}`,
        at: new Date(base + k * 60_000).toISOString(),
      })),
    });
    await runtime.idle();
  };
  return { runtime, say, grow };
}

test("a plain turn costs at most 94 calls and 10 jobs, however long its conversation", async () => {
  const { runtime, say, grow } = await conversation();
  try {
    within("a plain turn", await cost(runtime, () => say("how are you?")), PLAIN);
    await grow(300);
    // Once after the import (what it brought is new to the owner's cache), then as usual.
    for (let i = 0; i < 2; i++) {
      within("a plain turn after 300 messages", await cost(runtime, () => say("and now?")), PLAIN);
    }
  } finally {
    await runtime.close();
  }
});

test(`a turn of ${STEPS} tool steps costs at most ${STEPPED.calls} calls and ${STEPPED.jobs} jobs: its steps start no jobs`, async () => {
  const { runtime, say } = await conversation();
  try {
    within(`a turn of ${STEPS} steps`, await cost(runtime, () => say("work", ["worker"])), STEPPED);
  } finally {
    await runtime.close();
  }
});
