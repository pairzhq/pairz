/**
 * Measures runtime overhead per exchange with instant scripted models, so the
 * numbers are the runtime's own cost: no model time, only actions, processors,
 * storage and database round trips: "round trips" counts reads and commits
 * (what --rtt simulates); "statements" counts the SQL the store actually sends.
 *
 *   deno task bench [--turns=50] [--rounds=3] [--rtt=1.74] [--remote] [--ledger]
 *                   [--sqlite | --pglite | --postgres=URL] [--only=plain,approval]
 *                   [--out=path.json] [--compare=baseline.json]
 *
 * Scenarios: one agent answering (plain, and with a tool call); three agents
 * answering one message in parallel; an agent asking another in a subthread
 * and waiting for its reply; an agent whose tool asks the person for approval,
 * waiting for their yes; an agent sending one message to three agents and
 * waiting for all three (await); an agent and a helper going back and forth
 * `--rounds` times in notify mode; and two notify replies landing while their
 * agent is still working.
 *
 * Per exchange it also counts what the gate between releases reads: model
 * calls (the scripted adapter's, by agent); documents the store's writes
 * changed (inserts, updates, replaces, deletes, by collection, and their
 * bytes); events appended (by type, and by family: `action.*`,
 * `<collection>.*`, the rest) and the bytes of their data as JSON; Action
 * calls on the record; and Processor deliveries run, by Processor.
 * Collections kept in memory only (`durable: false`, such as `live`) never
 * reach the store, so they aren't writes. Each number printed is the median
 * over `--turns` exchanges, after 5 to warm up. `--out` writes every number
 * (median, mean, min, max) as JSON; `--compare` holds this run to such a
 * file, and fails when a count grew.
 *
 * `--remote` runs the executor in another process, over Oxian's WebSocket transport:
 * its models run there, so model calls aren't counted.
 * `--ledger` adds the usage feature, so every model call is also recorded.
 */
import { parseArgs } from "@std/cli/parse-args";
import { serve } from "@oxian/oxian-js/adapters/deno";
import { createExecutor, createRuntime, defineFeature, type Metrics } from "../../runtime/mod.ts";
import type { Change, Command, Event, Store } from "../../runtime/store.ts";
import { envVar } from "../../runtime/legacy-env.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../stores/sql/postgres/mod.ts";
import { withLatency } from "../../stores/latency/mod.ts";
import chat, { type Message, tool } from "../../features/chat/mod.ts";
import models, { fake, type LlmAdapter, type LlmMessage } from "../../features/models/mod.ts";
import usage from "../../features/usage/mod.ts";

const args = parseArgs(Deno.args, {
  string: ["turns", "rounds", "rtt", "executor", "postgres", "out", "only", "compare"],
  boolean: ["remote", "sqlite", "pglite", "ledger"],
});
const turns = Number(args.turns ?? 50);
const rounds = Number(args.rounds ?? 3);
const rtt = Number(args.rtt ?? 0);
const WARMUP = 5;

/**
 * VERSION-SPECIFIC: how the approval tool asks the person. Everything else
 * in this file runs on rc.105 and rc.106 alike, the person's answer included
 * (`approval` below: a reply to the question, `replyTo`).
 *
 * rc.105: the tool asks with `ctx.ask`, and its run waits; once the person
 * answers, chat runs the call again, told the answer (`ctx.answer`).
 *
 * rc.106: `ctx.ask` and `ctx.answer` go. The tool sends the question itself,
 * through chat's send action (the one `send_message` calls): to the person,
 * `await`, naming its own call (`again`), and returns that it asked. On their
 * answer to a plain question (or a yes to an approval card), chat calls it
 * again with the same input, as `<callId>:again`, before the model goes on.
 * To switch: delete rc.105's `approve`, and uncomment rc.106's, with the send
 * action's name as rc.106 ships it.
 */
const approve = tool({
  description: "Asks the person before going on.",
  run: (_input, ctx) =>
    ctx.answer ? `${ctx.answer.from}: ${ctx.answer.text}` : (
      ctx.ask?.({ to: "user", text: "May I?" }), "asked"
    ),
});
// const approve = tool({
//   description: "Asks the person before going on.",
//   run: async (_input, ctx) => {
//     // Called again once they answered: the same input, as `<callId>:again`.
//     if (ctx.callId.endsWith(":again")) return "approved";
//     await ctx.call("chat.message", {
//       to: ["user"],
//       text: "May I?",
//       mode: "await",
//       again: ctx.callId,
//     });
//     return "asked";
//   },
// });

/** Model calls in this process, by agent: the scripted adapter counts each. */
const modelCalls = new Map<string, number>();
/** Answers `x` and `y` gave in this process: a remote executor's `busy` waits on them. */
let helped = 0;
/** What `helped` was when `busy` sent its two messages. */
let helpedBefore = 0;
/**
 * Set by the `notify-busy` exchange in this process: resolves once both of
 * `busy`'s replies are on the record (true), or after 10 s (false).
 */
let arrived: Promise<boolean> | undefined;
/** Exchanges whose replies didn't land while `busy` worked. */
let late = 0;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Holds `busy`'s run until both replies it asked for are on the record, so
 * they land while it works. In this process the bench hears them commit
 * (`arrived`); a remote executor can't, so it waits until both helpers have
 * answered, and a little longer for their commits.
 */
async function landed() {
  if (arrived) {
    if (!await arrived) late++;
    return;
  }
  for (let i = 0; i < 1_000 && helped < helpedBefore + 2; i++) await sleep(10);
  await sleep(50);
}

/**
 * This exchange's messages: those after the person's message that started it
 * (it says `marker`). The thread keeps every exchange before it.
 */
const since = (messages: LlmMessage[], marker: string) =>
  messages.slice(
    messages.findLastIndex((m) => m.role === "user" && m.text.includes(marker)) + 1,
  );

/** How many times the agent called `tool` in this exchange so far. */
const called = (messages: LlmMessage[], marker: string, tool = "send_message") =>
  since(messages, marker).flatMap((m) =>
    m.role === "assistant" ? (m.toolCalls ?? []).filter((c) => c.name === tool) : []
  ).length;

const send = (input: Record<string, unknown>) => ({
  type: "tool_call" as const,
  call: { id: crypto.randomUUID(), name: "send_message", input },
});
const say = (text: string) => ({ type: "text" as const, text });

/**
 * Instant models, by name. `fake` echoes or calls the tool it is asked for;
 * `echo` answers; `reply` answers what it was sent (`round 2` → `round 2
 * done`, anything else → `noted`); `lead` asks the helper in a subthread,
 * then answers its reply; `asker` calls `approve`, which asks the person and
 * waits, then answers once the call has their yes; `gather` sends one message
 * to `a`, `b` and `c`, waits for all three, then answers; `rounds` sends
 * `replier` a message in notify mode and answers, and each reply wakes it to
 * send the next, `--rounds` in all; `busy` sends `x` and `y` a message each
 * in notify mode, then works on until both replies are in.
 */
const echo = fake({ delayMs: 0 });
const answers: LlmAdapter = {
  async *generate(request) {
    const { messages } = request;
    const last = messages.at(-1)!;
    switch (request.connection.model) {
      case "lead":
        yield called(messages, "start asking")
          ? say("done")
          : send({ to: "helper", text: "check this", in: "subthread" });
        return;
      case "asker":
        yield last.role === "tool" || called(messages, "start approval", "approve")
          ? say("done")
          : { type: "tool_call", call: { id: crypto.randomUUID(), name: "approve", input: {} } };
        return;
      case "gather":
        yield called(messages, "start gathering")
          ? say("all back")
          : send({ to: ["a", "b", "c"], text: "check this", mode: "await" });
        return;
      case "rounds": {
        // After a send its run goes on, and answers; the reply wakes it later.
        const sent = called(messages, "start rounds");
        yield last.role === "tool"
          ? say("waiting")
          : sent >= rounds
          ? say("done")
          : send({ to: "replier", text: `round ${sent + 1}`, mode: "notify" });
        return;
      }
      case "busy":
        if (last.role === "tool") {
          await landed();
          yield say("meanwhile");
        } else if (called(messages, "start busy")) yield say("done");
        else {
          helpedBefore = helped;
          yield send({ to: "x", text: "first", mode: "notify" });
          yield send({ to: "y", text: "second", mode: "notify" });
        }
        return;
      case "reply": {
        const asked = /\bround (\d+)\b(?! done)/;
        const n = messages.flatMap((m) => m.role === "user" ? [m.text.match(asked)?.[1]] : [])
          .findLast((n) => n !== undefined);
        if (["x", "y"].includes(request.tags?.agent ?? "")) helped++;
        yield say(n ? `round ${n} done` : "noted");
        return;
      }
      case "echo":
        yield say("ok");
        return;
      default:
        yield* echo.generate(request);
    }
  },
};

/** Every call also reports usage, so the ledger records it as a real model's would. */
const instant: LlmAdapter = {
  async *generate(request) {
    const agent = request.tags?.agent ?? request.connection.model;
    modelCalls.set(agent, (modelCalls.get(agent) ?? 0) + 1);
    yield* answers.generate(request);
    yield { type: "usage", input: 1200, output: 40, cached: 1000 };
  },
};

const agent = (model: string, tools: string[] = []) => ({
  instructions: "",
  model: `instant/${model}`,
  tools,
});
const bench = defineFeature({
  name: "bench",
  resources: {
    provider: { instant: { adapter: "instant" } },
    agents: {
      assistant: agent("fake", ["roll_dice"]),
      a: agent("echo"),
      b: agent("echo"),
      c: agent("echo"),
      lead: agent("lead", ["send_message"]),
      helper: agent("echo"),
      asker: agent("asker", ["approve"]),
      gatherer: agent("gather", ["send_message"]),
      caller: agent("rounds", ["send_message"]),
      replier: agent("reply"),
      busy: agent("busy", ["send_message"]),
      x: agent("reply"),
      y: agent("reply"),
    },
    tools: {
      roll_dice: tool({ description: "Roll a die.", run: () => 4 }),
      // A person's yes, asked for in the turn: it waits, and runs again with their answer.
      approve,
    },
  },
  adapters: { llm: { instant } },
});

// With --ledger, every model call is also recorded in the usage ledger.
const features = [models, chat, ...(args.ledger ? [usage] : []), bench];

const PATH = "/core/executors";

if (args.executor) {
  const url = `ws://127.0.0.1:${args.executor}${PATH}`;
  const executor = createExecutor({
    features,
    transport: { type: "websocket", config: { url, allowInsecureLoopback: true } },
    key: envVar("PAIRZ_EXECUTOR_KEY"),
  });
  await executor.ready;
  await new Promise(() => {});
}

/** What the store committed, as running totals. */
type Tally = {
  /** Documents changed, by `<collection> <op>` (insert, update, replace, delete). */
  writes: Map<string, number>;
  /** The documents those writes left, as JSON. */
  writeBytes: number;
  /** Events appended, by type. */
  events: Map<string, number>;
  /** Action calls on the record (their `action.started`), by Action. */
  actions: Map<string, number>;
  /** Events' `data`, as JSON. */
  eventDataBytes: number;
  /** Whole events, as JSON. */
  eventBytes: number;
  /** Large values handed to the store as blobs. */
  blobBytes: number;
};

const encoder = new TextEncoder();
const bytes = (value: unknown) => encoder.encode(JSON.stringify(value) ?? "").length;
const add = (map: Map<string, number>, key: string, n = 1) => map.set(key, (map.get(key) ?? 0) + n);

/**
 * Wraps a store to count what it commits: a transaction's writes (once it
 * commits) and events, and a command's. Everything else passes through, the
 * round trips `withLatency` counts included.
 */
function counted(store: Store): Store & { tally: Tally } {
  const tally: Tally = {
    writes: new Map(),
    writeBytes: 0,
    events: new Map(),
    actions: new Map(),
    eventDataBytes: 0,
    eventBytes: 0,
    blobBytes: 0,
  };
  type Written = [collection: string, op: string, changes: Change[]];
  const committed = (written: Written[], blobs: number, events: Event[]) => {
    for (const [collection, op, changes] of written) {
      if (changes.length) add(tally.writes, `${collection} ${op}`, changes.length);
      for (const change of changes) if (change.after) tally.writeBytes += bytes(change.after);
    }
    tally.blobBytes += blobs;
    for (const event of events) {
      add(tally.events, event.type);
      if (event.type === "action.started") add(tally.actions, String(event.data.action));
      tally.eventDataBytes += bytes(event.data);
      tally.eventBytes += bytes(event);
    }
  };
  return {
    ...store,
    transaction: async (epoch, work, options) => {
      let written: Written[] = [];
      let blobs = 0;
      const done = await store.transaction(epoch, (tx) => {
        // A store that runs the work again (a retry) counts only its last run.
        written = [];
        blobs = 0;
        return work({
          ...tx,
          insert: async (collection, docs, options) => {
            const result = await tx.insert(collection, docs, options);
            written.push([collection, "insert", result.changes]);
            return result;
          },
          update: async (collection, filter, update, options) => {
            const result = await tx.update(collection, filter, update, options);
            written.push([collection, "update", result.changes]);
            return result;
          },
          replace: async (collection, filter, doc, options) => {
            const result = await tx.replace(collection, filter, doc, options);
            written.push([collection, "replace", result.changes]);
            return result;
          },
          delete: async (collection, filter, options) => {
            const result = await tx.delete(collection, filter, options);
            written.push([collection, "delete", result.changes]);
            return result;
          },
          putBlob: (blob) => (blobs += blob.data.length, tx.putBlob(blob)),
        });
      }, options);
      committed(written, blobs, done.events);
      return done;
    },
    ...(store.command
      ? {
        command: (epoch: number, command: Command) => {
          const writes = command.steps.flatMap((step) => "write" in step ? [step.write] : []);
          return store.command!(epoch, command)?.then((done) => {
            committed(
              writes.flatMap((op, i): Written[] =>
                "collection" in op ? [[op.collection, op.op, done.changes[i] ?? []]] : []
              ),
              command.blobs.reduce((sum, blob) => sum + blob.data.length, 0),
              done.events,
            );
            return done;
          });
        },
      }
      : {}),
    tally,
  };
}

/**
 * Counts the jobs the owner runs, by kind and name, as it measures them
 * (`pairz.job.duration`): each Processor delivery's try is one.
 */
function jobCounter() {
  const jobs = new Map<string, number>();
  const none = { add() {}, record() {}, set() {} };
  const metrics: Metrics = {
    counter: () => none,
    gauge: () => none,
    histogram: (name) =>
      name === "pairz.job.duration"
        ? { record: (_ms, at) => void add(jobs, `${at?.kind}:${at?.name}`) }
        : none,
  };
  return { jobs, metrics };
}

/** Starts the runtime; with `--remote`, its executor is another process. */
async function start(store: Store, metrics: Metrics) {
  if (!args.remote) return { runtime: await createRuntime({ store, features, metrics }) };
  const key = crypto.randomUUID();
  const runtime = await createRuntime({
    store,
    features,
    metrics,
    key,
    executors: 0,
    transports: [{ type: "websocket", config: { path: PATH } }],
  });
  const listener = serve({ hypervisor: runtime.hypervisor, hostname: "127.0.0.1", port: 0 });
  const port = new URL(String(listener.url)).port;
  const child = new Deno.Command(Deno.execPath(), {
    args: [
      "run",
      "-A",
      new URL(import.meta.url).pathname,
      `--executor=${port}`,
      `--rounds=${rounds}`,
      ...(args.ledger ? ["--ledger"] : []),
    ],
    env: { PAIRZ_EXECUTOR_KEY: key },
    stdout: "inherit",
    stderr: "inherit",
  }).spawn();
  return {
    runtime,
    async stop() {
      child.kill();
      await child.status;
      await listener.shutdown();
    },
  };
}

const where = args.postgres
  ? "postgres"
  : args.pglite
  ? "pglite"
  : args.sqlite
  ? "sqlite"
  : "memory";

/** A new, empty store of the kind asked for: one per scenario. */
async function open(): Promise<Store> {
  if (args.postgres) {
    return await postgresStore({
      url: args.postgres,
      schema: `bench_${crypto.randomUUID().slice(0, 8)}`,
    });
  }
  // PostgreSQL in this process.
  if (args.pglite) return await postgresStore({ url: ":memory:" });
  if (args.sqlite) return await sqliteStore({ path: Deno.makeTempFileSync({ suffix: ".sqlite" }) });
  return memoryStore();
}

const p95 = (values: number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length * 0.95)];
const round2 = (n: number) => Math.round(n * 100) / 100;

type Runtime = Awaited<ReturnType<typeof createRuntime>>;
/** One exchange in `thread`, from the person's message until nothing is left to do. */
type Exchange = (runtime: Runtime, thread?: string) => Promise<string>;

const said = (input: Record<string, unknown>): Exchange => async (runtime, thread) => {
  const sent = await runtime.call<{ thread: string }>("chat.send", { thread, ...input });
  await runtime.idle();
  return sent.thread;
};

/** The person asks; the agent's tool asks them for a yes, and its turn waits; they approve. */
const approval: Exchange = async (runtime, thread) => {
  thread = await said({ text: "start approval", to: ["asker"] })(runtime, thread);
  const messages = await runtime.query<Message[]>("message.history", { thread });
  const question = messages.findLast((m) => m.from === "asker" && m.to.includes("user"))!;
  return await said({ text: "yes", replyTo: question._id })(runtime, thread);
};

/** The person asks `busy`, whose run holds (`landed`) until `x` and `y` have both replied. */
const busy: Exchange = async (runtime, thread) => {
  let heard = 0;
  let land!: (ok: boolean) => void;
  arrived = new Promise((resolve) => land = resolve);
  const timer = setTimeout(() => land(false), 10_000);
  const off = runtime.subscribe((item) => {
    if (item.kind !== "event" || item.event.type !== "message.created") return;
    const from = (item.event.data.doc as { from?: string } | undefined)?.from;
    if ((from === "x" || from === "y") && ++heard === 2) land(true);
  });
  try {
    return await said({ text: "start busy", to: ["busy"] })(runtime, thread);
  } finally {
    off();
    clearTimeout(timer);
    arrived = undefined;
  }
};

const scenarios: { name: string; about: string; exchange: Exchange }[] = [
  {
    name: "plain",
    about: "A person's message; the agent answers.",
    exchange: said({ text: "hello" }),
  },
  {
    name: "tool",
    about: "A person's message; the agent calls a tool, then answers.",
    exchange: said({ text: "roll dice please" }),
  },
  {
    name: "fan-out",
    about: "A person's message to three agents; each answers, in parallel.",
    exchange: said({ text: "hello", to: ["a", "b", "c"] }),
  },
  {
    name: "ask-agent",
    about: "The agent asks a helper in a subthread and waits (await); the reply resumes it.",
    exchange: said({ text: "start asking", to: ["lead"] }),
  },
  {
    name: "approval",
    about: "The agent's tool asks the person for a yes, and its run waits; the person says " +
      "yes, the call runs again, and the agent answers.",
    exchange: approval,
  },
  {
    name: "await-x3",
    about: "The agent sends one message to three agents (await), and resumes once all three " +
      "have replied.",
    exchange: said({ text: "start gathering", to: ["gatherer"] }),
  },
  {
    name: "notify-rounds",
    about: "The agent sends a helper a message (notify) and answers; the helper's reply wakes " +
      `it, and it sends the next: ${rounds} rounds, then it answers.`,
    exchange: said({ text: "start rounds", to: ["caller"] }),
  },
  {
    name: "notify-busy",
    about: "The agent sends two helpers a message each (notify), and both replies land while " +
      "its run is still working: rc.105 wakes it once per reply, rc.106 once for both.",
    exchange: busy,
  },
];

/** One exchange's numbers, by name. */
type Sample = Record<string, number>;
/** A number over a scenario's exchanges. */
type Stat = { median: number; mean: number; min: number; max: number };
/** Every number a scenario measured, as JSON. */
type Measured = { about: string; exchanges: number; [metric: string]: unknown };

async function scenario(name: string, exchange: Exchange): Promise<Measured> {
  const backing = await open();
  const store = counted(withLatency(backing, rtt));
  const { jobs, metrics } = jobCounter();
  const { runtime, stop } = await start(store, metrics);
  // `<collection>.created` and the like are a collection's; the runtime's own are `sys.*`.
  const collections = new Set(Object.keys(runtime.describe().collections));
  const family = (type: string) => {
    if (type.startsWith("action.")) return "action";
    const at = type.lastIndexOf(".");
    const of = type.slice(0, at);
    return /^(created|updated|deleted)$/.test(type.slice(at + 1)) &&
        (collections.has(of) || of.startsWith("sys."))
      ? "collection"
      : "other";
  };
  const snapshot = (): Sample => {
    const stats = runtime.stats();
    const { tally } = store;
    const now: Sample = {
      roundTrips: stats.roundTrips,
      statements: backing.roundTrips(),
      jobs: stats.jobs,
      calls: stats.calls,
      writeBytes: tally.writeBytes,
      eventDataBytes: tally.eventDataBytes,
      eventBytes: tally.eventBytes,
      blobBytes: tally.blobBytes,
    };
    for (const [agent, n] of modelCalls) now[`model:${agent}`] = n;
    for (const [key, n] of tally.writes) now[`write:${key}`] = n;
    for (const [type, n] of tally.events) now[`event:${type}`] = n;
    for (const [action, n] of tally.actions) now[`action:${action}`] = n;
    for (const [job, n] of jobs) {
      if (job.startsWith("process:")) now[`processor:${job.slice("process:".length)}`] = n;
    }
    return now;
  };
  let thread: string | undefined;
  const samples: Sample[] = [];
  const lateBefore = late;
  for (let i = 0; i < turns + WARMUP; i++) {
    const before = snapshot();
    const started = performance.now();
    thread = await exchange(runtime, thread);
    const ms = performance.now() - started;
    if (i < WARMUP) continue;
    const sample: Sample = { ms };
    for (const [key, n] of Object.entries(snapshot())) {
      if (n !== (before[key] ?? 0)) sample[key] = n - (before[key] ?? 0);
    }
    // Totals per exchange: a scenario's median is of these, not a sum of medians.
    const total = (prefix: string, keep = (_key: string) => true) =>
      Object.entries(sample).reduce(
        (sum, [key, n]) => key.startsWith(prefix) && keep(key) ? sum + n : sum,
        0,
      );
    sample.modelCalls = total("model:");
    sample.writes = total("write:");
    sample.events = total("event:");
    for (const kind of ["action", "collection", "other"]) {
      sample[`family:${kind}`] = total("event:", (key) => family(key.slice(6)) === kind);
    }
    sample.processorRuns = total("processor:");
    samples.push(sample);
  }
  await stop?.();
  await runtime.close();
  return measured(name, samples, late - lateBefore);
}

/** A scenario's samples as JSON: each number's median, mean, min and max over its exchanges. */
function measured(name: string, samples: Sample[], lateReplies: number): Measured {
  const keys = new Set(samples.flatMap((s) => Object.keys(s)));
  const stat = (key: string): Stat => {
    const values = samples.map((s) => s[key] ?? 0).toSorted((a, b) => a - b);
    return {
      median: round2(values[values.length >> 1]),
      mean: round2(values.reduce((a, b) => a + b, 0) / values.length),
      min: round2(values[0]),
      max: round2(values.at(-1)!),
    };
  };
  const by = (prefix: string) =>
    Object.fromEntries(
      [...keys].filter((key) => key.startsWith(prefix)).sort()
        .map((key) => [key.slice(prefix.length), stat(key)]),
    );
  const writes: Record<string, Record<string, Stat>> = {};
  for (const [key, value] of Object.entries(by("write:"))) {
    const [collection, op] = key.split(" ");
    (writes[collection] ??= {})[op] = value;
  }
  const times = samples.map((s) => s.ms);
  return {
    about: scenarios.find((s) => s.name === name)!.about,
    exchanges: samples.length,
    ms: { ...stat("ms"), p95: round2(p95(times)), samples: times.map(round2) },
    roundTrips: stat("roundTrips"),
    statements: stat("statements"),
    jobs: stat("jobs"),
    calls: stat("calls"),
    modelCalls: args.remote ? null : stat("modelCalls"),
    modelCallsByAgent: args.remote ? null : by("model:"),
    writes: stat("writes"),
    writesByCollection: writes,
    writeBytes: stat("writeBytes"),
    events: stat("events"),
    eventsByFamily: {
      action: stat("family:action"),
      collection: stat("family:collection"),
      other: stat("family:other"),
    },
    eventsByType: by("event:"),
    eventDataBytes: stat("eventDataBytes"),
    eventBytes: stat("eventBytes"),
    blobBytes: stat("blobBytes"),
    actionCalls: by("action:"),
    processorRuns: stat("processorRuns"),
    processorRunsByName: by("processor:"),
    ...(lateReplies
      ? { notes: [`In ${lateReplies} exchanges, the replies didn't land while the agent worked.`] }
      : {}),
  };
}

/** `name 2 · other 1`, from `{ name: { median: 2 }, other: { median: 1 } }`: medians not 0. */
const listed = (stats: unknown) =>
  Object.entries((stats ?? {}) as Record<string, Stat>).filter(([, s]) => s.median)
    .map(([key, s]) => `${key} ${s.median}`).join(" · ") || "none";

const medianOf = (m: Measured, key: string) => (m[key] as Stat | null)?.median;

/** What a scenario prints: the line it always did, then what it wrote, emitted and ran. */
function print(name: string, m: Measured) {
  const s = (key: string) => medianOf(m, key);
  const ms = m.ms as Stat & { p95: number };
  console.log(
    `${name.padEnd(13)} median ${ms.median.toFixed(2)} ms · p95 ${ms.p95.toFixed(2)} ms` +
      ` · ${s("roundTrips")} round trips (${s("statements")} statements) · ${s("jobs")} jobs` +
      ` · ${s("calls")} calls`,
  );
  const writes = Object.entries(m.writesByCollection as Record<string, Record<string, Stat>>)
    .flatMap(([collection, ops]) =>
      Object.entries(ops).filter(([, s]) => s.median)
        .map(([op, s]) => `${collection} ${op} ${s.median}`)
    ).join(" · ") || "none";
  const family = m.eventsByFamily as Record<string, Stat>;
  const lines = [
    ["models", m.modelCalls ? listed(m.modelCallsByAgent) : "not counted"],
    ["writes", `${writes} (${s("writeBytes")} bytes)`],
    [
      "events",
      `${s("events")}: ${family.action.median} action, ${family.collection.median} collection, ` +
      `${family.other.median} other (${s("eventDataBytes")} bytes of data)`,
    ],
    ["", listed(m.eventsByType)],
    ["actions", listed(m.actionCalls)],
    ["processors", listed(m.processorRunsByName)],
    ...((m.notes as string[] | undefined) ?? []).map((note) => ["note", note]),
  ];
  for (const [label, text] of lines) console.log(`  ${label.padEnd(10)} ${text}`);
}

/** The table at the end: what the gate between releases reads, a line a scenario. */
function table(results: Record<string, Measured>) {
  const head = ["", "model", "writes", "events", "act/coll/other", "data B", "proc runs", "ms"];
  const rows = Object.entries(results).map(([name, m]) => {
    const family = m.eventsByFamily as Record<string, Stat>;
    return [
      name,
      String(medianOf(m, "modelCalls") ?? "–"),
      String(medianOf(m, "writes")),
      String(medianOf(m, "events")),
      `${family.action.median}/${family.collection.median}/${family.other.median}`,
      String(medianOf(m, "eventDataBytes")),
      String(medianOf(m, "processorRuns")),
      medianOf(m, "ms")!.toFixed(2),
    ];
  });
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((row) => row[i].length)));
  for (const row of [head, ...rows]) {
    console.log(
      row.map((cell, i) => i ? cell.padStart(widths[i]) : cell.padEnd(widths[i])).join("  "),
    );
  }
}

/**
 * Holds this run to a baseline's JSON (`--out` of another run): model calls,
 * writes, events and Processor runs, scenario by scenario, by median. One
 * that grew fails the run. Event data's bytes and time are shown, not held:
 * the bytes may grow, and time depends on the machine.
 */
function compare(results: Record<string, Measured>, path: string): boolean {
  const base = JSON.parse(Deno.readTextFileSync(path)) as {
    bench: { version: string; commit?: string; store: string };
    scenarios: Record<string, Measured>;
  };
  console.log(
    `\nCompared with ${path} (${base.bench.version}${
      base.bench.commit ? `, ${base.bench.commit}` : ""
    }, ${base.bench.store}), before → now:`,
  );
  const held = ["modelCalls", "writes", "events", "processorRuns"];
  let ok = true;
  for (const [name, m] of Object.entries(results)) {
    const was = base.scenarios[name];
    if (!was) {
      console.log(`  ${name.padEnd(13)} not in the baseline`);
      continue;
    }
    const worse = held.filter((key) => (medianOf(m, key) ?? 0) > (medianOf(was, key) ?? 0));
    if (worse.length) ok = false;
    const cell = (key: string) =>
      `${key} ${medianOf(was, key) ?? "–"} → ${medianOf(m, key) ?? "–"}`;
    console.log(
      `  ${name.padEnd(13)} ${[...held, "eventDataBytes", "ms"].map(cell).join(" · ")}` +
        (worse.length ? `  WORSE: ${worse.join(", ")}` : ""),
    );
  }
  return ok;
}

/** The commit this runs from, when it's a git checkout. */
async function commit() {
  try {
    const { stdout, success } = await new Deno.Command("git", {
      args: ["rev-parse", "--short", "HEAD"],
      stdout: "piped",
      stderr: "null",
    }).output();
    return success ? new TextDecoder().decode(stdout).trim() : undefined;
  } catch {
    return undefined;
  }
}

const only = args.only?.split(",");
const { version } = JSON.parse(
  Deno.readTextFileSync(new URL("../../deno.json", import.meta.url)),
) as { version: string };

console.log(
  `${version} · ${turns} turns · rtt ${rtt} ms · ${
    args.remote ? "remote" : "in-process"
  } executor · ${where}${args.ledger ? " · ledger" : ""}`,
);
const results: Record<string, Measured> = {};
for (const { name, exchange } of scenarios.filter((s) => !only || only.includes(s.name))) {
  results[name] = await scenario(name, exchange);
  print(name, results[name]);
}
console.log();
table(results);

if (args.out) {
  const report = {
    bench: {
      version,
      commit: await commit(),
      store: where,
      turns,
      warmup: WARMUP,
      rounds,
      rtt,
      executor: args.remote ? "remote" : "in-process",
      ledger: !!args.ledger,
      deno: Deno.version.deno,
      platform: `${Deno.build.os}-${Deno.build.arch}`,
      at: new Date().toISOString(),
      // What each number is, for whoever reads the file without the bench.
      units: {
        stats: "per exchange, over `turns` exchanges after `warmup`: median, mean, min, max",
        ms: "wall time of an exchange: from the person's message until the runtime is idle",
        roundTrips: "reads and commits (what --rtt simulates)",
        statements: "SQL statements the store sent",
        jobs: "jobs the owner sent to executors",
        calls: "calls executors made to the owner",
        modelCalls: "calls to the scripted model adapter, by agent (null with --remote)",
        writes: "documents the store's writes changed, by collection and op (durable only)",
        writeBytes: "the documents those writes left, as JSON",
        events: "events appended to the log, by family and type",
        eventDataBytes: "events' data, as JSON",
        eventBytes: "whole events, as JSON",
        blobBytes: "large values handed to the store as blobs",
        actionCalls: "Action calls on the record (action.started), by Action",
        processorRuns: "Processor deliveries run (each try), by Processor",
      },
    },
    scenarios: results,
  };
  Deno.writeTextFileSync(args.out, JSON.stringify(report, null, 2) + "\n");
  console.log(`\nWrote ${args.out}`);
}

if (args.compare && !compare(results, args.compare)) Deno.exit(1);
