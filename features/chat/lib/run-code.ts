/**
 * `run_code`'s sandbox: JavaScript an agent wrote, run in QuickJS compiled to WebAssembly, on
 * Node and Deno alike. The code reaches nothing of the host: no network, no files, no
 * environment, no timers, no imports (there's no `fetch`, `Deno`, `process` or `require` in it).
 * Its one way out is `tools`, each call handed to the caller (`call`), which runs it as any
 * other: `await tools.read_board({ board: "Launch" })`.
 *
 * Each run gets its own WebAssembly instance, its memory capped (`memory`), and is thrown away
 * whole when it ends, however it ends: a runaway loop (interrupted at `ms`), a stop (`signal`),
 * too many calls (`calls`), too big a result (`maxResult`), or memory run out. After that, no
 * call it asks for runs.
 */
import {
  newQuickJSWASMModuleFromVariant,
  newVariant,
  type QuickJSContext,
  type QuickJSHandle,
  type QuickJSSyncVariant,
} from "quickjs-emscripten-core";
import release from "@jitl/quickjs-wasmfile-release-sync";

// Its default export is the variant (its types say a module, under Deno's resolution).
const base = release as unknown as QuickJSSyncVariant;

export type CodeLimits = {
  /** Wall time, in ms (2 min: `codeMs`). */
  ms: number;
  /** Its memory, in bytes (64 MB). */
  memory: number;
  /** Tool calls (50). */
  calls: number;
  /** Its result's length as JSON, and its logs' (100,000). */
  maxResult: number;
};

export const CODE_LIMITS: CodeLimits = {
  ms: 120_000,
  memory: 64 << 20,
  calls: 50,
  maxResult: 100_000,
};

/**
 * A run's time, in ms: an app's (`chat.toolSearch.codeMs`), kept within 5 s and 10 min, or
 * 2 min without one.
 */
export const codeMs = (ms?: unknown): number =>
  typeof ms === "number" && Number.isFinite(ms)
    ? Math.min(600_000, Math.max(5_000, ms))
    : CODE_LIMITS.ms;

/** What a run comes to: what its code returned, and what it logged. */
export type CodeRan = { result: unknown; logs: string[] };

/** Why a run ended without a result, in words for the agent. */
export class CodeFailed extends Error {
  public = true as const;
}

const PAGE = 64 << 10;

/**
 * Runs `code` (an async function's body: it `return`s its result) with `tools`, each call to one
 * going to `call(name, input)`, whose answer the code gets (a failure, thrown in it).
 */
export async function runCode(
  code: string,
  call: (name: string, input: Record<string, unknown>) => Promise<unknown>,
  limits: CodeLimits = CODE_LIMITS,
  signal?: AbortSignal,
): Promise<CodeRan> {
  const pages = Math.ceil(limits.memory / PAGE);
  const wasmMemory = new WebAssembly.Memory({ initial: Math.min(256, pages), maximum: pages });
  const QuickJS = await newQuickJSWASMModuleFromVariant(
    newVariant(base, { wasmMemory }) as QuickJSSyncVariant,
  );
  const runtime = QuickJS.newRuntime();
  // QuickJS's own count, under the instance's: what it can't have fails as "out of memory".
  runtime.setMemoryLimit(limits.memory - (8 << 20));
  runtime.setMaxStackSize(1 << 20);
  const deadline = Date.now() + limits.ms;
  let over: string | undefined;
  runtime.setInterruptHandler(() => over !== undefined || Date.now() > deadline);
  const vm = runtime.newContext();
  const logs: string[] = [];
  let logged = 0;
  let made = 0;

  // `__call(name, input)`: a promise in the code, settled when the host's call is.
  const bridge = vm.newFunction("__call", (nameH, inputH) => {
    const promise = vm.newPromise();
    const name = vm.getString(nameH);
    const input = vm.dump(inputH);
    const fail = (why: string) => {
      const error = vm.newError(why);
      promise.reject(error);
      error.dispose();
    };
    if (over !== undefined) fail(over);
    else if (++made > limits.calls) fail(`More than ${limits.calls} tool calls in one run.`);
    else if (typeof input !== "object" || input === null || Array.isArray(input)) {
      fail(`${name}'s input must be an object.`);
    } else {
      call(name, input as Record<string, unknown>).then(
        (answer) => {
          if (over !== undefined) return;
          const json = vm.newString(JSON.stringify(answer ?? null));
          promise.resolve(json);
          json.dispose();
        },
        (error) =>
          over === undefined && fail(error instanceof Error ? error.message : String(error)),
      ).finally(() => over === undefined && runtime.executePendingJobs());
    }
    return promise.handle;
  });
  vm.setProp(vm.global, "__call", bridge);
  bridge.dispose();
  const log = vm.newFunction("__log", (lineH) => {
    const line = vm.getString(lineH);
    logged += line.length;
    if (logged <= limits.maxResult) logs.push(line);
  });
  vm.setProp(vm.global, "__log", log);
  log.dispose();

  const source = `(() => {
  const call = __call, log = __log;
  const text = (v) => typeof v === "string" ? v : JSON.stringify(v);
  globalThis.console = { log: (...a) => log(a.map(text).join(" ")) };
  globalThis.tools = new Proxy({}, {
    get: (_, name) => async (input = {}) => JSON.parse(await call(String(name), input)),
  });
  delete globalThis.__call;
  delete globalThis.__log;
})();
(async () => {
${code}
})()`;

  let stoppedTimer: ReturnType<typeof setTimeout> | undefined;
  const stopped = new Promise<never>((_, no) => {
    const end = (why: string) => {
      over ??= why;
      no(new CodeFailed(why));
    };
    stoppedTimer = setTimeout(() => end(`It ran past ${limits.ms / 1000} s.`), limits.ms);
    signal?.addEventListener("abort", () => end("Stopped."), { once: true });
    if (signal?.aborted) end("Stopped.");
  });
  stopped.catch(() => {});
  try {
    const started = vm.evalCode(source, "code.js");
    const value = unwrap(vm, started, limits);
    const settled = vm.resolvePromise(value);
    value.dispose();
    runtime.executePendingJobs();
    const outcome = await Promise.race([settled, stopped]);
    const result = unwrap(vm, outcome, limits);
    const answer = vm.dump(result);
    result.dispose();
    const json = JSON.stringify(answer ?? null);
    if (json.length > limits.maxResult) {
      throw new CodeFailed(
        `Its result is ${json.length} characters, past ${limits.maxResult}: return less ` +
          "(filter, count or pick in the code).",
      );
    }
    return { result: answer, logs };
  } finally {
    over ??= "It's over.";
    clearTimeout(stoppedTimer);
    // Nothing disposed one by one: the instance, its memory with it, is dropped whole.
  }
}

/** A value, or what its code threw, as words for the agent. */
function unwrap(
  vm: QuickJSContext,
  r: { value: QuickJSHandle; error?: undefined } | { error: QuickJSHandle; value?: undefined },
  limits: CodeLimits,
): QuickJSHandle {
  if (!r.error) return r.value!;
  const thrown = vm.dump(r.error) as { name?: string; message?: string } | string;
  r.error.dispose();
  const message = typeof thrown === "string" ? thrown : thrown?.message ?? JSON.stringify(thrown);
  if (message === "interrupted") throw new CodeFailed(`It ran past ${limits.ms / 1000} s.`);
  if (message === "out of memory") {
    throw new CodeFailed(`It ran out of memory (${limits.memory >> 20} MB).`);
  }
  // A plain Error says only its message; a TypeError or the like, its kind too.
  const kind = typeof thrown === "object" ? thrown?.name : undefined;
  const name = kind && kind !== "Error" ? `${kind}: ` : "";
  throw new CodeFailed(`${name}${message}`);
}
