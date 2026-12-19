/**
 * run_code's sandbox (lib/run-code.ts), alone: what code reaches, and what ends it.
 */
import { assertEquals, assertRejects } from "@std/assert";
import { CODE_LIMITS, runCode } from "../lib/run-code.ts";

const rows = [{ id: 1, v: 5 }, { id: 2, v: 50 }, { id: 3, v: 500 }];
const made: string[] = [];
const call = (name: string, input: Record<string, unknown>) => {
  made.push(name);
  if (name === "list") return Promise.resolve(rows);
  if (name === "get") return Promise.resolve({ id: input.id, detail: "x".repeat(1000) });
  return Promise.reject(new Error(`No tool "${name}"`));
};
const quick = { ...CODE_LIMITS, ms: 1000 };

Deno.test("run_code chains calls and answers only what it returns", async () => {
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

Deno.test("run_code reaches no network, files or environment", async () => {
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

Deno.test("run_code: a tool's failure is thrown in the code", async () => {
  const ran = await runCode(
    `try { await tools.nope(); } catch (e) { return e.message; }`,
    call,
  );
  assertEquals(ran.result, 'No tool "nope"');
});

Deno.test("run_code's limits end a runaway", async () => {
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

Deno.test("run_code: stopped, it ends at once, and no call it asks for after runs", async () => {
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
