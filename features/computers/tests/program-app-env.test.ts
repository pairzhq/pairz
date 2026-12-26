/**
 * A published app's environment, with the computer program itself: the app says what it runs with
 * at its own address. It gets all of its space's variables, those kept off the computers too, and
 * its own over them; what else runs on that computer doesn't. A change starts it again with it, and
 * so does its computer coming back; its job replaced, the new one gets it; unpublished, it's a job
 * of the computer's again, without what's only for apps.
 */
import { assert, assertEquals, equal } from "@std/assert";
import { join } from "node:path";
import process from "node:process";
import { type Actor, createRuntime, defineFeature } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models from "../../models/mod.ts";
import { chat } from "../../chat/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { computers, type Desk } from "../mod.ts";
import { startComputer } from "../lib/program/computer.ts";
import type { Job, JobsLogs } from "../lib/workloads.ts";
import { host, runtime, tempDir, test } from "../../../testing/mod.ts";
import { until } from "./program-setup.ts";

const ana: Actor = { kind: "person", id: "ana" };

const app = defineFeature({
  name: "app",
  resources: {
    hosts: { "app.test": true },
    agents: { assistant: { instructions: "Hi.", model: "fake/echo", default: true } },
    computers: {
      key: "a long secret that seals the app's secrets at rest",
      previews: { domains: ["preview.test"], key: "the-key", app: "https://app.test" },
      publish: { domains: ["apps.test"] },
    },
  },
});

/** Answers with the variables it runs with that the test names (`T_…`). */
const SERVER = `
import { createServer } from "node:http";
import process from "node:process";
const env = Object.fromEntries(Object.entries(process.env).filter(([n]) => n.startsWith("T_")));
createServer((_, res) => res.end(JSON.stringify(env))).listen(Number(process.env.T_PORT), "127.0.0.1");
`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A port nothing listens on now. */
async function freePort(): Promise<number> {
  const { createServer } = await import("node:net");
  return await new Promise((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

/** Ana's computer in her space, serving `SERVER` as a job, and what the test asks of them. */
async function setup(fn: (world: World) => Promise<void>) {
  const rt = await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, contacts, computers, app],
    transports: [{ type: "websocket", config: { path: "/oxian" } }],
  });
  const listener = await host(rt.hypervisor);
  const url = `http://127.0.0.1:${new URL(String(listener.url)).port}`;
  const options = {
    url,
    root: join(tempDir(), "Computer"),
    statePath: join(tempDir(), "config", "computer.json"),
    chromium: null,
    log: () => {},
  };
  const { code } = await rt.call<{ code: string }>("computer.code", {}, { actor: ana });
  let computer = await startComputer({ ...options, code });
  try {
    await computer.ready;
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    const desk = async () =>
      (await rt.query<Desk[]>("desk.here", { in: space }, { actor: ana }))[0];
    const online = () => until(async () => (await desk())?.online === true, "it came");
    await online();
    const work = async <R>(name: string, input: Record<string, unknown> = {}) =>
      await rt.call<R>("computer.work", { desk: (await desk())._id, work: name, input }, {
        actor: ana,
      });
    const port = await freePort();
    await work("files.write", { path: "server.mjs", content: SERVER });
    const program = `${JSON.stringify(process.execPath)}${runtime === "deno" ? " run -A" : ""}`;
    await fn({
      space,
      call: (action, input) => rt.call(action, input, { actor: ana }) as never,
      query: (name, input) => rt.query(name, input, { actor: ana }),
      set: (name, value, more = {}) =>
        rt.call("env.set", { in: space, name, value, ...more }, { actor: ana }).then(() => {}),
      work,
      serve: (env = {}) =>
        work<Job>("jobs.start", {
          command: `${program} server.mjs`,
          name: "site",
          port,
          keep: true,
          env: { T_PORT: String(port), ...env },
        }),
      has: async (expected) => {
        const wanted = { T_PORT: String(port), ...expected };
        let said: unknown;
        for (const end = Date.now() + 15_000; Date.now() < end; await sleep(50)) {
          const answer = await rt.fetch(new Request("https://shop.apps.test/"));
          const text = await answer.text();
          said = answer.status === 200 ? JSON.parse(text) : text;
          if (equal(said, wanted)) return;
        }
        assertEquals(said, wanted);
      },
      restart: async () => {
        await computer.stop();
        await until(async () => (await desk())?.online === false, "it went");
        return async () => {
          computer = await startComputer(options);
          await computer.ready;
          await online();
        };
      },
    });
  } finally {
    await computer.stop();
    await listener.shutdown();
    await rt.close();
  }
}

type World = {
  space: string;
  call<R = unknown>(action: string, input: unknown): Promise<R>;
  query(name: string, input: unknown): Promise<unknown>;
  set(name: string, value: string, more?: Record<string, unknown>): Promise<void>;
  work<R>(name: string, input?: Record<string, unknown>): Promise<R>;
  /** Starts the server as a job, with `env` over the space's. */
  serve(env?: Record<string, string>): Promise<Job>;
  /** Until the app, at its address, says it runs with exactly these. */
  has(expected: Record<string, string>): Promise<void>;
  /** Stops the computer; what it answers starts it again. */
  restart(): Promise<() => Promise<void>>;
};

/** What a job or shell of Ana's on that computer says it has of the test's variables. */
const PRINT = "env | grep ^T_ | sort";

// bash's `env`; a job's environment on Windows is program-powershell.test.ts's.
const posix = { ignore: process.platform === "win32" };

test({
  name: "a published app gets all of its space's variables, and its own over them; nothing else " +
    "on its computer gets what's only for apps",
  ...posix,
  fn: () =>
    setup(async ({ space, call, query, set, work, serve, has }) => {
      await set("T_URL", "https://api.test");
      await set("T_TOKEN", "for-apps-only-0123456789", { secret: true, computers: false });
      await set("T_PLAIN", "for apps only", { computers: false });
      const job = await serve({ T_MODE: "started with" });
      const { label } = await call<{ label: string }>("computer.preview", {
        in: space,
        job: job.id,
      });
      // The app's own: one of the space's, and one only it has.
      await set("T_URL", "https://shop-api.test", { app: label });
      await set("T_SHOP_KEY", "the-shop-s-own-0123456789", { app: label, secret: true });
      assertEquals(await call("computer.publish", { label, name: "shop" }), {
        label,
        name: "shop",
        urls: ["https://shop.apps.test/"],
      });
      await has({
        T_MODE: "started with",
        T_PLAIN: "for apps only",
        T_SHOP_KEY: "the-shop-s-own-0123456789",
        T_TOKEN: "for-apps-only-0123456789",
        T_URL: "https://shop-api.test",
      });

      // A shell and a job on the same computer: the space's, those given to computers.
      const shell = await work<{ stdout: string }>("terminal", { stdin: PRINT });
      assertEquals(shell.stdout.trim(), "T_URL=https://api.test");
      const other = await work<Job>("jobs.start", { command: PRINT });
      let logs = await work<JobsLogs>("jobs.logs", { id: other.id });
      for (; logs.job.running; logs = await work("jobs.logs", { id: other.id })) await sleep(20);
      assertEquals(logs.stdout.trim(), "T_URL=https://api.test");

      // Unpublished, its job is one of the computer's again.
      await call("computer.unpublish", { label });
      let plain: Record<string, string> | undefined;
      await until(async () => {
        plain = await fetch(`http://127.0.0.1:${job.port}/`).then((r) => r.json(), () => undefined);
        return plain !== undefined && !("T_TOKEN" in plain);
      }, "it started again without what's for apps");
      assertEquals(plain, {
        T_MODE: "started with",
        T_PORT: String(job.port),
        T_URL: "https://api.test",
      });
      // Taken away, what was its own goes with it.
      await call("computer.unpreview", { label });
      assertEquals(await query("envVar.apps", { in: space }), []);
    }),
});

test({
  name: "a variable changed, added or removed reaches an app that's already published, " +
    "its computer away meanwhile too",
  ...posix,
  fn: () =>
    setup(async ({ space, call, set, serve, has, work, restart }) => {
      await set("T_TOKEN", "first-0123456789abcdef", { secret: true, computers: false });
      const job = await serve();
      const { label } = await call<{ label: string }>("computer.preview", {
        in: space,
        job: job.id,
      });
      await call("computer.publish", { label, name: "shop" });
      await has({ T_TOKEN: "first-0123456789abcdef" });

      await set("T_TOKEN", "second-0123456789abcde", { secret: true, computers: false });
      await set("T_NEW", "added");
      await has({ T_TOKEN: "second-0123456789abcde", T_NEW: "added" });
      await call("env.unset", { in: space, name: "T_NEW" });
      await has({ T_TOKEN: "second-0123456789abcde" });
      // The same job all along.
      const kept = (await work<Job[]>("jobs.list")).find((j) => j.name === "site")!;
      assertEquals([kept.id, kept.running, kept.keep], [job.id, true, true]);

      // Changed while its computer is off: it has it soon after the computer is back.
      const back = await restart();
      await set("T_TOKEN", "third-0123456789abcdef", { secret: true, computers: false });
      await back();
      await has({ T_TOKEN: "third-0123456789abcdef" });
    }),
});

test({
  name: "an app whose job is replaced (stopped, and another started on its port) gets them again",
  ...posix,
  fn: () =>
    setup(async ({ space, call, set, serve, has, work }) => {
      await set("T_TOKEN", "for-apps-only-0123456789", { secret: true, computers: false });
      const first = await serve();
      const { label } = await call<{ label: string }>("computer.preview", {
        in: space,
        job: first.id,
      });
      await call("computer.publish", { label, name: "shop" });
      await has({ T_TOKEN: "for-apps-only-0123456789" });
      await work("jobs.stop", { id: first.id });
      const second = await serve();
      assert(second.id !== first.id);
      await has({ T_TOKEN: "for-apps-only-0123456789" });
    }),
});
