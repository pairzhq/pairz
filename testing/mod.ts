/**
 * One test suite on every runtime: `deno test`, `node --test` and `bun test`.
 * Tests use `test` and the helpers here instead of a runtime's own APIs:
 * temporary files, environment variables, a local HTTP server, a child
 * process, serving an owner's Hypervisor to remote executors, saying
 * who a request is (`testWho`, `ticketFor`), what a kind of caller is let
 * into (`openTo`), a computer that runs nothing (`fakeComputer`), a
 * worker of the Oxian this Pairz runs on (`createWorker`), for fakes of
 * what else connects as one, and a running app driven as its web page
 * drives it (`testClient`).
 *
 * Only tests import this module; library code uses web standards alone.
 */
import { spawn as spawnProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Hypervisor } from "@oxian/oxian-js";

/**
 * Oxian's worker, as the computer program connects: an app's tests fake a
 * computer (or another worker) with it, on the same Oxian as the runtime, so
 * it reaches the runtime's in-process topics.
 */
export { createWorker, type WorkerWorkHandler } from "@oxian/oxian-js";
export { boundaries } from "./boundaries.ts";
/**
 * A computer for an app's tests (`fakeComputer(topic, "code:<code>")`): it
 * connects on the runtime's in-process topic as the computer program does and
 * answers its work (a command, files, jobs) without running anything, so an
 * app tests its agents' computer work, and the yes it waits for, offline.
 */
export { type FakeComputer, fakeComputer } from "./computer.ts";
/**
 * A test's client of a running app (`testClient(url)`): the app as its web
 * page drives it, over the same socket, with no browser. It signs in as the
 * sign-in page does, calls Actions, runs named queries, observes Views (and
 * waits for what they show), and signs out; cookies are kept as a browser
 * keeps them.
 */
export {
  type SignInWith,
  type TestActor,
  type TestClient,
  testClient,
  type TestClientOptions,
  type TestView,
} from "./client.ts";
import {
  type ActionDef,
  type Actor,
  type AllowContext,
  defineFeature,
  type Feature,
  type Features,
} from "../runtime/mod.ts";
import { merge } from "../runtime/registry.ts";
import { envVar } from "../runtime/legacy-env.ts";

type Fn = () => unknown;
type Options = { name: string; fn: Fn; ignore?: boolean };

// deno-lint-ignore no-explicit-any
const g = globalThis as any;

/** Which runtime runs the tests. */
export const runtime: "deno" | "bun" | "node" = g.Deno?.test ? "deno" : g.Bun ? "bun" : "node";

// Not literal, so no checker tries to resolve another runtime's module.
const BUN_TEST = "bun:test";
const NODE_TEST = "node:test";

const register: (options: Options) => void = runtime === "deno"
  ? (o) => g.Deno.test(o)
  : runtime === "bun"
  ? await import(BUN_TEST).then(({ test }) => (o: Options) =>
    o.ignore ? test.skip(o.name, o.fn) : test(o.name, o.fn, 60_000)
  )
  : await import(NODE_TEST).then(({ test }) => (o: Options) =>
    test(o.name, { skip: o.ignore }, o.fn)
  );

/**
 * A test: `test(name, fn)` or `test({ name, fn, ignore })`. What it made in
 * temporary directories goes when it ends (tests in a file run one by one).
 */
export function test(name: string | Options, fn?: Fn): void {
  const options = typeof name === "string" ? { name, fn: fn! } : name;
  register({
    ...options,
    fn: async () => {
      try {
        await options.fn();
      } finally {
        sweep();
      }
    },
  });
}

const read = (name: string): string | undefined =>
  runtime === "deno" ? g.Deno.env.get(name) : g.process?.env?.[name];

/** An environment variable, or undefined (a `PAIRZ_*` one, or the name it had before). */
export const env = (name: string): string | undefined =>
  name.startsWith("PAIRZ_") ? envVar(name as `PAIRZ_${string}`, read) : read(name);

/** The arguments a script was run with. */
export const args = (): string[] => runtime === "deno" ? [...g.Deno.args] : g.process.argv.slice(2);

// What tests make, gone when each test ends, and (for what's made outside one) when the
// process does. Deno's test runner fires no `unload`.
// On Windows a file still open (an emulated Durable Object's SQLite, say) can't go: its
// folder waits for the next sweep, and at the process's end is left to the system's.
const made: string[] = [];
function sweep(last = false) {
  for (const dir of made.splice(0)) {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== "EPERM" && code !== "EBUSY") throw error;
      if (!last) made.push(dir);
    }
  }
}
if (runtime === "deno") globalThis.addEventListener("unload", () => sweep(true));
else g.process?.on?.("exit", () => sweep(true));

/** A new, empty temporary directory, removed when the process ends. */
export const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "pairz-"));
  made.push(dir);
  return dir;
};

/** A store whose `close` also deletes what it holds (a test's own Postgres schema). */
export async function temporary<S extends { close(): Promise<void>; drop?(): Promise<void> }>(
  store: S | Promise<S>,
): Promise<S> {
  const s = await store;
  return s.drop ? Object.assign(s, { close: () => s.drop!() }) : s;
}

/** A path for a new file in a temporary directory (the file isn't created). */
export const tempFile = (suffix = ""): string => join(tempDir(), `file${suffix}`);

/** A local HTTP server answering with `handler`, streaming its responses. */
export async function serve(
  handler: (request: Request) => Response | Promise<Response>,
): Promise<{ url: string; close(): Promise<void> }> {
  const server = createServer(async (req, res) => {
    const chunks: Uint8Array[] = [];
    for await (const chunk of req) chunks.push(chunk as Uint8Array);
    const body = chunks.length ? new Blob(chunks as BlobPart[]) : undefined;
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === "string") headers.set(key, value);
      else if (Array.isArray(value)) { for (const v of value) headers.append(key, v); }
    }
    const response = await handler(
      new Request(`http://127.0.0.1${req.url}`, { method: req.method, headers, body }),
    );
    // Every cookie it sets: `Object.fromEntries` would keep only the last `set-cookie`.
    const cookies = response.headers.getSetCookie();
    res.writeHead(response.status, {
      ...Object.fromEntries(response.headers),
      ...(cookies.length ? { "set-cookie": cookies } : {}),
    });
    if (response.body) {
      for await (const chunk of response.body) res.write(chunk);
    }
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

/** Runs a TypeScript file in a child process of this same runtime. */
export function spawn(
  script: string,
  options: { args?: string[]; env?: Record<string, string> } = {},
): { kill(): void; exited: Promise<number | null> } {
  const exec = runtime === "deno" ? g.Deno.execPath() : g.process.execPath;
  const argv = runtime === "deno"
    ? ["run", "-A", "--unstable-no-legacy-abort", script, ...options.args ?? []]
    : runtime === "bun"
    ? ["run", script, ...options.args ?? []]
    : [script, ...options.args ?? []];
  const child = spawnProcess(exec, argv, {
    env: { ...(g.process?.env ?? {}), ...options.env },
    stdio: "ignore",
  });
  return {
    kill: () => child.kill("SIGKILL"),
    exited: new Promise((resolve) => child.on("exit", (code: number | null) => resolve(code))),
  };
}

/** Serves an owner's Hypervisor (for remote executors) with this runtime's Oxian host adapter. */
export async function host(
  hypervisor: Hypervisor,
): Promise<{ url: string | URL; shutdown(): Promise<void> }> {
  // A full specifier: a published module has no import map to resolve a bare one.
  const adapter = runtime === "deno"
    ? "jsr:@oxian/oxian-js@0.23.7/adapters/deno"
    : "@oxian/oxian-js/adapters/node";
  const { serve } = await import(adapter);
  return await serve({ hypervisor, hostname: "127.0.0.1", port: 0 });
}

/** The header `testWho` believes: who a test's request is, as JSON (`{ kind, id }`). */
export const TEST_ACTOR = "x-test-actor";

/**
 * A test's way to say who a request is: a feature whose `who` believes the
 * `x-test-actor` header (an actor, as JSON). For tests alone: in an app, it
 * would let anyone be anyone.
 */
export const testWho: Feature = defineFeature({
  name: "test-who",
  who: (request) => {
    const said = request.headers.get(TEST_ACTOR);
    return said ? JSON.parse(said) as Actor : null;
  },
});

/**
 * A one-time ticket for `actor`, from the runtime's `POST /connect` (with
 * `testWho` among its features): what an in-process client connects with.
 */
export async function ticketFor(
  runtime: { fetch(request: Request): Promise<Response> },
  actor: Actor,
): Promise<string> {
  const response = await runtime.fetch(
    new Request("http://localhost/connect", {
      method: "POST",
      headers: { [TEST_ACTOR]: JSON.stringify(actor) },
    }),
  );
  if (!response.ok) throw new Error(`ticketFor: /connect answered ${response.status}`);
  return (await response.json() as { ticket: string }).ticket;
}

/**
 * What `actor` is let into of each of `features`, each on its own (some are
 * alternatives to each other): the Actions whose `allow` admits it, the named
 * queries that do, and the events it may hear, asked as it would ask about
 * itself (its own id wherever one is named), sorted. For checking that a kind
 * of caller (a contact, a key) reaches only what's opened to it. This synchronous
 * inventory throws for an async or database-backed check. Test that rule with the running app.
 *
 * ```ts
 * assertEquals(openTo({ kind: "contact", id: "c-1" }, [workflows, documents]), []);
 * ```
 */
export function openTo(actor: Actor, features: Features): string[] {
  const own = { person: actor.id, agent: actor.id, id: actor.id };
  const admits = (allow?: ActionDef["allow"]) => {
    const dynamic = () => new Error("Check database-backed or async allow with a runtime call.");
    const answer = allow?.(actor, own, {
      actor,
      in: actor.in as string | undefined,
      get db(): AllowContext["db"] {
        throw dynamic();
      },
    });
    if (answer instanceof Promise) {
      void answer.catch(() => {});
      throw dynamic();
    }
    return answer;
  };
  return features.flat(Infinity as 1).flatMap((feature) => {
    const registry = merge([feature as Feature], { elsewhere: true });
    return [
      ...Object.entries(registry.actions).filter(([, def]) => admits(def.allow))
        .map(([name]) => name),
      ...Object.entries(registry.collections).flatMap(([collection, def]) =>
        Object.entries(def.queries ?? {}).filter(([, query]) =>
          typeof query === "object" && admits(query.allow)
        ).map(([name]) => `${collection}.${name}`)
      ),
      ...Object.entries(registry.events).filter(([, def]) => def.allow?.(actor))
        .map(([type]) => type),
    ];
  }).sort();
}
