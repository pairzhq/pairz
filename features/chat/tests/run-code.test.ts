/**
 * run_code's sandbox (lib/run-code.ts), alone: what code reaches, and what ends it; and that
 * only the server has it, not a page with chat's front end.
 */
import { assertEquals, assertRejects } from "@std/assert";
import { CODE_LIMITS, codeMs } from "../lib/code-limits.ts";
import { runCode } from "../lib/run-code.ts";
import { bundle } from "../../../hosts/web/node/mod.ts";
import { test } from "../../../testing/mod.ts";

const rows = [{ id: 1, v: 5 }, { id: 2, v: 50 }, { id: 3, v: 500 }];
const made: string[] = [];
const call = (name: string, input: Record<string, unknown>) => {
  made.push(name);
  if (name === "list") return Promise.resolve(rows);
  if (name === "get") return Promise.resolve({ id: input.id, detail: "x".repeat(1000) });
  return Promise.reject(new Error(`No tool "${name}"`));
};
const quick = { ...CODE_LIMITS, ms: 1000 };

test("run_code chains calls and answers only what it returns", async () => {
  made.length = 0;
  const ran = await runCode(
    `const big = (await tools.list()).filter((r) => r.v > 10);
     const got = await Promise.all(big.map((r) => tools.get({ id: r.id })));
     console.log("found", got.length);
     return got.map((g) => g.id);`,
    call,
  );
  assertEquals(ran, { result: [2, 3], logs: ["found 2"] });
  assertEquals(made, ["list", "get", "get"]);
});

test("run_code reaches no network, files or environment", async () => {
  const ran = await runCode(
    `return [typeof fetch, typeof Deno, typeof process, typeof require, typeof XMLHttpRequest,
      typeof setTimeout, typeof os, typeof std, typeof __call].join(" ")`,
    call,
  );
  assertEquals(ran.result, Array(9).fill("undefined").join(" "));
  await assertRejects(
    () => runCode(`return await import("https://example.com/x.js")`, call),
    Error,
    "could not load module",
  );
  await assertRejects(
    () => runCode(`return await import("file:///etc/hostname")`, call),
    Error,
    "could not load module",
  );
});

test("run_code: a tool's failure is thrown in the code", async () => {
  const ran = await runCode(
    `try { await tools.nope(); } catch (e) { return e.message; }`,
    call,
  );
  assertEquals(ran.result, 'No tool "nope"');
});

test("run_code's limits end a runaway", async () => {
  // A loop that never awaits: interrupted.
  await assertRejects(() => runCode(`while (true) {}`, call, quick), Error, "ran past 1 s");
  // One that awaits forever: its time runs out all the same.
  await assertRejects(
    () => runCode(`await new Promise(() => {})`, call, quick),
    Error,
    "ran past 1 s",
  );
  // Calls without end: the 51st fails, and nothing more runs.
  made.length = 0;
  await assertRejects(
    () => runCode(`while (true) await tools.list()`, call),
    Error,
    "More than 50 tool calls",
  );
  assertEquals(made.length, 50);
  // Memory: the instance's own, capped.
  await assertRejects(
    () => runCode(`const a = []; for (let i = 0;; i++) a.push(new Array(1e4).fill(i));`, call),
    Error,
    "out of memory",
  );
  // A result too big to hand back.
  await assertRejects(
    () => runCode(`return "y".repeat(200000)`, call),
    Error,
    "past 100000",
  );
});

test("run_code: stopped, it ends at once, and no call it asks for after runs", async () => {
  made.length = 0;
  const stop = new AbortController();
  const slow = (name: string) => {
    made.push(name);
    return new Promise((ok) => setTimeout(() => ok(1), 50));
  };
  const started = Date.now();
  setTimeout(() => stop.abort(), 120);
  await assertRejects(
    () => runCode(`for (;;) await tools.tick()`, slow, CODE_LIMITS, stop.signal),
    Error,
    "Stopped",
  );
  const calls = made.length;
  await new Promise((ok) => setTimeout(ok, 200));
  assertEquals(made.length, calls);
  assertEquals(Date.now() - started < 1000, true);
});

test("run_code: however it ends, it leaves nothing on the signal, which outlives it", async () => {
  // A listener left there keeps the run's whole sandbox in memory: a turn's signal lives on.
  const { signal } = new AbortController();
  const left = new Set<unknown>();
  const add = signal.addEventListener.bind(signal);
  const remove = signal.removeEventListener.bind(signal);
  signal.addEventListener = (type: string, listener: EventListener, options?: unknown) => {
    left.add(listener);
    add(type, listener, options as AddEventListenerOptions);
  };
  signal.removeEventListener = (type: string, listener: EventListener) => {
    left.delete(listener);
    remove(type, listener);
  };
  await runCode(`return 1`, call, CODE_LIMITS, signal);
  await assertRejects(() => runCode(`throw new Error("no")`, call, CODE_LIMITS, signal));
  await assertRejects(() => runCode(`for (;;);`, call, { ...CODE_LIMITS, ms: 100 }, signal));
  assertEquals(left.size, 0);
});

test("run_code's time: 2 min unless an app says, kept within 5 s and 10 min", () => {
  assertEquals(CODE_LIMITS.ms, 120_000);
  assertEquals(codeMs(undefined), 120_000);
  assertEquals(codeMs(45_000), 45_000);
  assertEquals(codeMs(1), 5_000);
  assertEquals(codeMs(-3), 5_000);
  assertEquals(codeMs(3_600_000), 600_000);
  assertEquals(codeMs(Number.NaN), 120_000);
  assertEquals(codeMs("60000"), 120_000);
});

test("run_code's sandbox stays on the server: a page with chat's front end bundles no QuickJS", async () => {
  // In rc.109 and rc.110 a page reached it through chat's contract (lib/tool-search.ts, for
  // its limits), and every app's bundle had QuickJS's chunks.
  const code = await bundle(new URL("./fixtures/page.ts", import.meta.url));
  const quickjs = Object.entries(code.files)
    .filter(([name, text]) => /quickjs|emscripten/i.test(`${name}\n${text}`))
    .map(([name]) => name);
  assertEquals(quickjs, []);
});

test("run_code: waiting past 30 s, within its time, it finishes", async () => {
  await onClock(async (clock) => {
    const waits = clock.calledOnce();
    const run = runCode(`await tools.wait({}); return "done"`, () => {
      waits.called();
      return new Promise((ok) => setTimeout(() => ok(1), 60_000));
    });
    await waits.done;
    await clock.advance(60_000);
    assertEquals((await run).result, "done");
  });
});

test("run_code: its time, the default's or an app's, ends it there and not before", async () => {
  for (
    const [limits, said] of [[CODE_LIMITS, "120 s"], [
      { ...CODE_LIMITS, ms: codeMs(45_000) },
      "45 s",
    ]] as const
  ) {
    await onClock(async (clock) => {
      const waits = clock.calledOnce();
      let ended = false;
      const run = runCode(`await tools.hang({})`, () => {
        waits.called();
        return new Promise(() => {});
      }, limits);
      run.catch(() => {}).finally(() => ended = true);
      await waits.done;
      await clock.advance(limits.ms - 1000);
      assertEquals(ended, false);
      await clock.advance(1001);
      await assertRejects(() => run, Error, `It ran past ${said}.`);
    });
  }
});

/**
 * A clock the test moves (`advance`): `Date.now` and timers, swapped while `fn` runs. Each step
 * fires what's due in order, and lets what it started settle.
 */
async function onClock(
  fn: (clock: {
    advance(ms: number): Promise<void>;
    calledOnce(): { called(): void; done: Promise<void> };
  }) => Promise<void>,
) {
  const real = { now: Date.now, set: globalThis.setTimeout, clear: globalThis.clearTimeout };
  let now = real.now();
  let next = 1;
  const timers = new Map<number, { at: number; fire: () => void }>();
  const settle = () => new Promise<void>((ok) => real.set(ok, 0));
  Date.now = () => now;
  globalThis.setTimeout = ((fire: () => void, ms = 0) => {
    timers.set(next, { at: now + ms, fire });
    return next++;
  }) as typeof setTimeout;
  globalThis.clearTimeout = ((id: number) => void timers.delete(id)) as typeof clearTimeout;
  try {
    await fn({
      async advance(ms) {
        const until = now + ms;
        for (;;) {
          await settle();
          const [id, due] = [...timers].filter(([, t]) => t.at <= until)
            .sort(([, a], [, b]) => a.at - b.at)[0] ?? [];
          if (!due) break;
          timers.delete(id!);
          now = due.at;
          due.fire();
        }
        now = until;
        await settle();
      },
      calledOnce() {
        let called = () => {};
        const done = new Promise<void>((ok) => called = ok);
        return { called: () => called(), done };
      },
    });
  } finally {
    Date.now = real.now;
    globalThis.setTimeout = real.set;
    globalThis.clearTimeout = real.clear;
  }
}
