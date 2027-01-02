/**
 * The owner (cell): the only holder of its store. It commits every write,
 * sequences events, publishes events and live frames, and schedules
 * Processors. Feature code runs in executors, which reach the store only by
 * sending ops to the owner over Oxian.
 */
import type { AppName } from "./names.ts";
import { workerPresence } from "./presence.ts";
import { plan } from "./aggregate.ts";
import { type Metrics, noMetrics } from "./metrics.ts";
import { type Clock, type Scheduled, systemClock, TIMERS } from "./schedules.ts";
import { createTimers } from "./timers.ts";
import { actionInput } from "./action-input.ts";
import { allows, callIdOf, deliveryActor, inScope, rootless, rootOf } from "./actor.ts";
import { createApi } from "./api.ts";
import { migrateActors } from "./actor-migration.ts";
import { moveUsage } from "./usage-migration.ts";
import { JOB_USED, MOVED } from "./use.ts";
import { USAGE, usageRows } from "./usage-rows.ts";
import {
  claimOf,
  ONCE,
  type Priced,
  pricedBy,
  type PriceRule,
  type PriceRules,
  priceRules,
  readsLarge,
} from "./prices.ts";
import { createExecutor, type Executor } from "./executor.ts";
import { pendingUpgrades, upgradeFailed, UPGRADES } from "./upgrades.ts";
import { reshape } from "./reshape.ts";
import type { IndexSpec, ScalarType } from "./store.ts";
import { createHypervisor, type Hypervisor, type HypervisorOptions } from "@oxian/oxian-js";
import type {
  Description,
  Features,
  Guard,
  ProcessorDef,
  ReadContext,
  RenderOptions,
  ViewDef,
  WorkerJob,
  WriteKind,
} from "./define.ts";
import { type Blobs, hydrate, isBlobRef, offload, refuseBlobKeys } from "./blobs.ts";
import { type Problem, problemsOf, updateCheck } from "./updates.ts";

/** A document's fields, as its schema sees them: without its `_id`. */
const withoutId = ({ _id: _, ...fields }: Doc) => fields;
import { createCache } from "./cache.ts";
import { createMaintenance, type Maintenance } from "./maintain.ts";
import {
  createObservers,
  type Dep,
  depOf,
  type Observation,
  type ObserveOptions,
} from "./observe.ts";
import { createKept } from "./kept.ts";
import { queryAllowed, reading, startup } from "./reads.ts";
import {
  BROWSER,
  type BrowserLimits,
  createBrowsers,
  limitsProblem,
  READ_VIEW,
  readView,
  SESSION,
} from "./browsers.ts";
import { expiring } from "./expiring.ts";
import { checkHttp, createFetch, SOCKET, testModeProblem } from "./fetch.ts";
import { createTickets } from "./tickets.ts";
import { memoryStore } from "./memory.ts";
import {
  type Hooks,
  isRead,
  names,
  type Op,
  type Outcome,
  perform,
  privateIn,
  type Queued,
  read,
  type ReadOp,
  RESULTS,
  type StoreOp,
  type WriteOp,
} from "./ops.ts";
import { retained, retention, sweep, SWEEP_MS } from "./retain.ts";
import {
  applyUpdate,
  check,
  checkPath,
  checkProjection,
  equalitiesOf,
  get,
  matches,
  project,
  seedOf,
} from "./mongo.ts";
import {
  allowedFields,
  canonical,
  checked,
  compile,
  deepest,
  described,
  events,
  fingerprint,
  invalid,
  json,
  merge,
  queriesOf,
  sameJson,
  schemaFailure,
  unknown,
  unprivate,
} from "./registry.ts";
import { forbidden, notFound } from "./errors.ts";
import type {
  Actor,
  Blob,
  Change,
  Command,
  Doc,
  Emitted,
  Event,
  Filter,
  Projection,
  Reader,
  Store,
  Transaction,
  Update,
} from "./store.ts";
import {
  decode,
  DISPATCH,
  encode,
  failure,
  type Job,
  type Line,
  lines,
  OP,
  type OpRequest,
  raise,
  RUN,
  type Running,
  STOP,
  STOP_MS,
  WORK_MS,
} from "./wire.ts";

export type Transport = HypervisorOptions["transports"][number];

export type Feed =
  | {
    kind: "event";
    /** As the log holds it: a large value is a blob reference. */
    event: Event;
    /** The event with its large values in place of their references, read when asked. */
    full(): Promise<Event>;
  }
  | { kind: "frame"; channel: string; data: unknown };

export type Stats = {
  /** Database round trips (0 for memory). */
  roundTrips: number;
  /** Processor deliveries and timer occurrences not yet finished. */
  pending: number;
  /** Jobs sent to executors. */
  jobs: number;
  /** Calls executors made to the owner, each carrying one or more ops. */
  calls: number;
  /** Executors connected and ready for jobs. */
  executors: number;
  /** Browsers connected, as people. */
  browsers: number;
  /** Reads answered from the owner's cache, and reads that went to the store. */
  hits: number;
  misses: number;
};

/** What `Owner.lost` resolves with: another owner took the store, and this one stopped. */
export type Lost = {
  /** The epoch this owner held: a newer owner's `open` moved the store past it. */
  epoch: number;
  /** The line it logged: which store, the epoch each holds, and that it stopped serving. */
  message: string;
};

/** A large value's bytes (see `Owner.bytes`): how many, and a part of them. */
export type Bytes = {
  size: number;
  /** The bytes from `start` up to `end` (not included), as `slice` takes them. */
  read(start: number, end: number): Promise<Uint8Array>;
};

export type Owner<
  Action extends string = AppName<"actions">,
  Query extends string = AppName<"queries">,
> = {
  /**
   * Runs an action. Pass your own `id` to make retries safe: a call whose id
   * already completed returns its recorded result without running again, and
   * a call whose id is still running joins it.
   *
   * With `actor`, it runs for them: the Action must `allow` them (and be in
   * their `scope`, if they have one: a key's), and everything it causes is
   * theirs, its reads and writes checked against the rules (`guard`), never
   * against the scope. Without, it runs as the system.
   */
  call<R = unknown>(
    action: Action,
    input?: unknown,
    options?: { id?: string; actor?: Actor },
  ): Promise<R>;
  /**
   * Runs a collection's named query: `query("message.history", { thread })`.
   * With `actor`, the query must `allow` them (and be in their `scope`).
   */
  query<R = unknown>(
    name: Query,
    params?: unknown,
    options?: { actor?: Actor },
  ): Promise<R>;
  /**
   * A large value as bytes, for trusted host code that sends it on (a route
   * serving a file): the string at `field` (a dotted path) of the first
   * document `filter` finds in `collection`, its UTF-8 bytes read in parts
   * from where it's kept, in the document or as its blob. The document is
   * read as `actor` reads it (under the rules, without private fields), or
   * as the system without one. Null when none is in reach, or its field
   * isn't a string.
   *
   * An actor (anyone but the system) reads it only as they read the
   * collection directly from outside: where a rule speaks for its reads by
   * them, and their scope (a key's) lists it. Elsewhere it's refused
   * (`forbidden`): a collection no rule speaks for is feature code's alone,
   * and the runtime's own (`sys.*`) nobody's outside.
   *
   * The owner reads it itself, so it crosses no wire: a query's answer comes
   * whole from an executor over Oxian, no way to move megabytes. Nor does the
   * blob's reference leave the owner: the caller gets bytes, never a
   * reference it could keep, change or forge.
   */
  bytes(
    collection: string,
    filter: Filter,
    field: string,
    options?: { actor?: Actor },
  ): Promise<Bytes | null>;
  /**
   * Renders `item` through the View named `name`; undefined when there is none.
   */
  render<R = unknown>(
    name: string,
    item: unknown,
    options?: RenderOptions,
  ): Promise<R | undefined>;
  /** What the features declare: collections' schemas, Actions, Views by name, resources. */
  describe(): Description;
  /**
   * Observes a View: its output now, and again whenever what it read
   * changes; each View it shows is a part that runs again on its own (see
   * runtime/observe.ts). Its Views run here, in this process, and call
   * Actions from their handlers: what a terminal or a browser draws. For an
   * actor with a `scope`, only a View it lists (else it fails, `forbidden`).
   */
  observe<R = unknown>(
    name: string,
    item: unknown,
    options?: ObserveOptions,
  ): Observation<R>;
  /** Commits an event, as a client does: Processors that handle its type react to it. */
  emit(
    type: string,
    data?: Record<string, unknown>,
    options?: { id?: string; actor?: Actor },
  ): Promise<void>;
  subscribe(listener: (item: Feed) => void): () => void;
  /**
   * Stops work: an Action call by id (one a client or a timer started), or
   * what a Processor is doing for a key. It ends as failed with code
   * `cancelled`, and a cancelled delivery isn't retried (see
   * `Context.cancel`). False when there was nothing to stop.
   */
  cancel(
    target: { call: string } | { processor: string; key: string; event?: string },
  ): Promise<boolean>;
  /**
   * Ends an actor's browsers, when who they were ends (signed out, erased):
   * their resume credentials go and each connection closes (one let in but
   * not yet ready is never ready); one comes back only with a new ticket,
   * which only a cookie that's still someone gets. How many connections it
   * ended.
   */
  disconnect(actor: Actor): number;
  /**
   * Resolves when no Processor delivery, timer occurrence or retention sweep
   * is pending, and observed Views caught up.
   */
  idle(): Promise<void>;
  /**
   * Fires the timers now due and arms the clock for the next. The clock does
   * this itself; a host whose clock only rings (a Durable Object's alarm) calls it.
   */
  wake(): Promise<void>;
  stats(): Stats;
  /**
   * SQL beside the collections, for trusted host code only (the maintenance
   * feature's routes): feature code never gets it. See runtime/maintain.ts.
   */
  maintenance: Maintenance;
  /** The Oxian Hypervisor executors connect to; serve it to accept remote executors. */
  hypervisor: Hypervisor;
  /**
   * Answers a request (see fetch.ts): features' routes, as whoever the
   * request is, and the runtime's own paths, its socket (`/oxian`) and
   * `POST /connect`. A host only calls it: `Deno.serve(runtime.fetch)`.
   * `info` is what a listener gives beside the request (Deno's, Bun's server).
   */
  fetch(request: Request, info?: unknown): Promise<Response>;
  /**
   * Features' workers, for trusted host code (a route streaming a request to a
   * computer): what `ctx.workers.dispatch` sends from an Action, with the
   * job's input as bytes (`body`, streamed) rather than JSON. Fails with code
   * `offline` when none with that id is connected, `invalid` for a workload
   * its kind doesn't serve.
   */
  workers: {
    dispatch(
      kind: string,
      id: string,
      workload: string,
      body?: ReadableStream<Uint8Array> | Uint8Array,
      options?: { signal?: AbortSignal },
    ): Promise<WorkerJob>;
  };
  /**
   * Resolves once another owner has taken the store: a process that opened
   * it since (a newer deploy, a second instance) moved its fencing epoch,
   * and this owner found out, at its next write or within `fenceCheck` ms
   * while idle. By then it has stopped serving, for good: every request gets
   * a 503 with `retry-after` (sockets and `/health` too); its sockets are
   * moved off, so browsers and executors reconnect later, to whoever serves
   * then; its executors and workers are let go; its timers and Processors
   * stop; nothing more goes to the store; and it has logged one line saying
   * which store, the epochs, and that it stopped. `close()` after it only
   * waits for that.
   *
   * What's left is the host's: `serve` and `listen` (`pairz/web/node`)
   * exit the process with code 1, so the platform starts a new one; a pool
   * (`runtimes`) keeps it answering 503 a while (see runtimes.ts). Never
   * resolves for an owner that keeps its store.
   */
  lost: Promise<Lost>;
  /**
   * Stops. No Processor delivery or timer occurrence starts; those running
   * get `drain` ms (5 s by default) to finish, then stop where they are. A
   * delivery that didn't finish keeps its Processor's cursor before its
   * event, so the next owner delivers it again (`retry`). Closing again, or
   * after `lost`, waits for the same stop.
   */
  close(options?: { drain?: number }): Promise<void>;
};

const SYSTEM = "sys.";
const WRITES = ["insert", "update", "replace", "delete"];
/**
 * A held transaction left waiting on its executor this long is rolled back
 * (the executor stuck, or gone unnoticed): from when it answered an op until
 * the next one arrives. Short: it holds the store's writer, the app's only
 * one, and every other write waits for it. An op queued or running, however
 * long it takes, isn't idleness.
 */
const HOLD_IDLE_MS = 5_000;
/** An idle owner saves Processor cursors this long after their last advance. */
const CURSOR_FLUSH_MS = 200;
const DAY = 86_400_000;
/**
 * A Processor delivery is tried this many times before `processor.failed`,
 * a start that delivers again what a stop or a crash cut short counting as a
 * try; once, when its failure is `final` (it was tried again already, as long
 * as it should be).
 */
const DELIVERY_ATTEMPTS = 3;
/** How long a closing owner waits for running deliveries to finish, by default (ms). */
const DRAIN_MS = 5_000;
/** How long a worker welcomed has to say it's ready (ms) before its connection closes. */
const READY_MS = 10_000;
/**
 * How long a connection lasts without word from its worker (ms), not
 * Oxian's 30 s: a browser tab in the background runs its timers about once
 * a minute (Chrome, a few minutes after it's hidden), so its heartbeats come
 * that far apart, and its connection was cut every minute or two. A
 * connection gone without a word (a network lost, no close) is let go this
 * late.
 */
const LEASE_MS = 3 * 60_000;
/** How often an owner that hasn't committed since makes sure it still holds its store (ms). */
const FENCE_CHECK_MS = 5_000;
/** How long a lost owner lets its connections move off before it shuts the rest (ms). */
const MOVE_MS = 1_000;

const aborted = Object.freeze({ aborted: true });

/** A refusal of the owner's own plumbing (a job, a worker's key): not about anyone's request. */
const internal = (code: string, message: string) => Object.assign(new Error(message), { code });

/** What an outsider may do to a collection directly (see `admitted`): read it, and write it. */
const OUTSIDE = new Set(["find", "findOne", "count", "aggregate", "nearest", ...WRITES]);

/** Copies `from`'s value at a dot path into `to` (none there: none in `to` either). */
function carry(from: Record<string, unknown>, to: Record<string, unknown>, path: string) {
  const keys = path.split(".");
  let source: unknown = from;
  for (const key of keys) {
    source = source && typeof source === "object"
      ? (source as Record<string, unknown>)[key]
      : undefined;
  }
  let at = to;
  for (const key of keys.slice(0, -1)) {
    if (!at[key] || typeof at[key] !== "object") {
      if (source === undefined) return;
      at[key] = {};
    }
    at = at[key] as Record<string, unknown>;
  }
  if (source === undefined) delete at[keys.at(-1)!];
  else at[keys.at(-1)!] = source;
}

/** Strings compared in time that doesn't depend on where they differ (keys). */
function same(a: string, b: string): boolean {
  const [x, y] = [new TextEncoder().encode(a), new TextEncoder().encode(b)];
  let differ = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) differ |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return differ === 0;
}

export async function createOwner(
  options: {
    store: Store;
    features: Features;
    transports: Transport[];
    /** Executors connecting over a remote transport must present this key. */
    key?: string;
    /** Where large values live; by default, in the store itself. */
    blobs?: Blobs;
    /** Strings over this many bytes become blobs (default 16 KiB). */
    blobThreshold?: number;
    /**
     * The read cache's size, and how many answers the rules work out it keeps
     * (`kept`: see kept.ts), or false to read the store every time.
     */
    cache?: { documents?: number; queries?: number; kept?: number } | false;
    /** Where the owner records its metrics (jobs, ops, commits, events, lag, cache). */
    metrics?: Metrics;
    /** What feature code (`ctx.fetch`) calls outside services with (default: the platform's). */
    fetch?: typeof fetch;
    /** What timers run on (the system's by default; `manualClock` in tests). */
    clock?: Clock;
    /** How much browsers may hold (see browsers.ts): contacts' caps, a pool shared with others. */
    browsers?: BrowserLimits;
    /**
     * What's told of what looks wrong at startup (a schema that names no
     * fields…): each message, once a process, on the console by default;
     * `false` tells nothing.
     */
    warn?: ((message: string) => void) | false;
    /**
     * How often an owner that hasn't committed since makes sure it still
     * holds its store, in ms (5 000 by default): an empty fenced transaction,
     * which another owner's `open` makes fail, so an idle owner finds out it
     * was taken over (`lost`) without waiting for its next write. On the
     * `clock`. `false` never checks: a store no other process can open.
     */
    fenceCheck?: number | false;
    /**
     * How long the record keeps what Actions' calls were given and answered,
     * for those that don't say (`ActionDef.retain`): a duration ("30d",
     * "12h") or ms, an hour at least. Without it, for good. See retain.ts.
     */
    retain?: string | number;
    /**
     * How often, in ms, the owner drops what's past `retain` (an hour by
     * default), on the `clock`: at start, then so often, a batch at a time.
     */
    retainSweep?: number;
    /**
     * Test mode, for a server an app's end-to-end tests drive on this machine
     * (see fetch.ts): it answers this machine's requests alone, and lifts
     * what keeps one person from asking too much: tickets a minute, browsers
     * at once, and what features count (`ctx.testMode`: sign-in's tries). It
     * doesn't start where the app's `links` origin is public.
     */
    testMode?: boolean;
    /** Told when what an older release stored is about to be made what this one reads. */
    upgrading?: () => void;
  },
): Promise<Owner> {
  const { store } = options;
  const fenceCheck = options.fenceCheck ?? FENCE_CHECK_MS;
  if (fenceCheck !== false && !(typeof fenceCheck === "number" && fenceCheck > 0)) {
    throw invalid("fenceCheck is a number of milliseconds over 0, or false");
  }
  const sweepEvery = options.retainSweep ?? SWEEP_MS;
  if (!(typeof sweepEvery === "number" && sweepEvery > 0 && Number.isFinite(sweepEvery))) {
    throw invalid("retainSweep is a number of milliseconds over 0");
  }
  const limited = limitsProblem(options.browsers);
  if (limited) throw invalid(limited);
  const registry = merge(options.features);
  // Recorded Actions by how long the record keeps their calls' payloads: none, nothing to sweep.
  const retaining = retained(
    registry.actions,
    options.retain === undefined ? undefined : retention(options.retain, "createRuntime"),
  );
  checkHttp(registry);
  const testMode = options.testMode === true;
  const untestable = testMode ? testModeProblem(registry.resources) : undefined;
  if (untestable) throw invalid(untestable);
  // What looks wrong: told through `warn` (the console, once a message, by default).
  const warn = options.warn === false ? () => {} : options.warn ?? warnOnce;
  for (const message of registry.warnings) warn(message);
  // What browsers connect with: a one-time ticket, from `POST /connect` (see fetch.ts).
  const tickets = createTickets(
    testMode
      ? { perMinute: Infinity }
      : options.browsers?.tickets !== undefined
      ? { perMinute: options.browsers.tickets }
      : {},
  );
  // The socket `runtime.fetch` accepts, `/oxian`, beside the transports the app gives.
  const transports: Transport[] =
    options.transports.some((t) => t.type === "websocket" && t.config.path === SOCKET)
      ? options.transports
      : [...options.transports, { type: "websocket", config: { path: SOCKET } }];
  // The View a browser's watched read is: one read, made as its person.
  registry.views[READ_VIEW] = readView as ViewDef;
  const declared = events(registry);
  const metrics = options.metrics ?? noMetrics;
  const outside = options.fetch ?? globalThis.fetch.bind(globalThis);
  for (const off of await checked(registry, startup(registry, metrics, outside))) warn(off);
  const measure = {
    jobs: metrics.histogram("pairz.job.duration", {
      unit: "ms",
      description: "Jobs run on executors: Action calls, Processor deliveries, queries",
    }),
    ops: metrics.histogram("pairz.op.duration", {
      unit: "ms",
      description: "Executors' requests, as the owner served them",
    }),
    commits: metrics.histogram("pairz.commit.duration", {
      unit: "ms",
      description: "Commits to the store",
    }),
    transactions: metrics.histogram("pairz.transaction.duration", {
      unit: "ms",
      description: "Transactions executors held open: how long each held the store's writer",
    }),
    events: metrics.counter("pairz.events", { description: "Events committed" }),
    lag: metrics.gauge("pairz.processor.lag", {
      unit: "{event}",
      description: "Events a Processor has yet to finish",
    }),
    executors: metrics.gauge("pairz.executors", { description: "Executors connected" }),
    cache: metrics.counter("pairz.cache.reads", {
      description: "Reads the owner's cache answered (hit) or passed to the store (miss)",
    }),
    elevated: metrics.counter("pairz.elevated.ops", {
      description:
        "Ops trusted code made as the system beyond the actor it acted for, or as a named grant",
    }),
  };
  // A Processor filter the reference can't evaluate fails here, not when an event arrives.
  for (const [name, processor] of Object.entries(registry.processors)) {
    try {
      if (processor.where) check(processor.where);
    } catch (error) {
      throw invalid(`Processor "${name}" where: ${(error as Error).message}`);
    }
  }
  const validators = Object.fromEntries(
    Object.entries(registry.collections).map(([name, def]) => [
      name,
      compile(def.schema, `collection "${name}"`),
    ]),
  );
  // Updates, checked against the schema before any store applies them (updates.ts).
  const updateChecks = Object.fromEntries(
    Object.entries(registry.collections).map(([name, def]) => [
      name,
      updateCheck(def.schema, `collection "${name}"`, def.vectors ?? []),
    ]),
  );
  /** Refuses an update that can't fit; whether it's sure what the update leaves is valid. */
  const checkUpdate = (collection: string, update: Update): boolean =>
    collection.startsWith(SYSTEM) || updateChecks[collection](update);
  const valid = (collection: string, doc: Record<string, unknown>) => {
    try {
      validators[collection](doc);
      return true;
    } catch {
      return false;
    }
  };
  /** Whether the document an upsert would make, if nothing matches, is valid. */
  const seeds = (collection: string, op: { filter: Filter; update: Update }): boolean => {
    if (collection.startsWith(SYSTEM)) return true;
    try {
      const { _id: _, ...fields } = applyUpdate(seedOf(op.filter), op.update, true);
      return valid(collection, fields);
    } catch {
      return false;
    }
  };
  // What's wrong with a document, for the update checks below.
  const problems = Object.fromEntries(
    Object.entries(registry.collections).map(([name, def]) => [name, problemsOf(def.schema)]),
  );
  /**
   * Checks what an update left (large values back in place) against the schema: a document
   * that was valid stays valid. One that wasn't (older than its schema) may still be updated:
   * what the update adds to what was wrong with it is refused, which every store tells alike (see
   * updates.ts).
   */
  const checkResult = async (reader: Reader, collection: string, changes: Change[]) => {
    if (collection.startsWith(SYSTEM)) return;
    const of = (doc: Doc) => problems[collection](withoutId(doc));
    const key = (p: Problem) => `${p.instanceLocation} ${p.keyword}`;
    for (const { before, after } of changes) {
      if (!after) continue;
      const now = of(await hydrate(after, blobsOf(reader)));
      if (!now.length) continue;
      const had = before ? of(await hydrate(before, blobsOf(reader))) : [];
      const known = new Set(had.map(key));
      const why = deepest(now.filter((p) => !known.has(key(p))));
      const label = `collection "${collection}"`;
      const allowed = allowedFields(registry.collections[collection].schema, now, why);
      if (why) throw schemaFailure(label, why.error, why.instanceLocation, why.keyword, allowed);
    }
  };
  const vectorFields = (collection: string) => registry.collections[collection]?.vectors ?? [];
  // Collections kept in memory only (`durable: false`): not in the store, no events.
  const fleeting = new Set(
    Object.entries(registry.collections).flatMap(([name, def]) =>
      def.durable === false ? [name] : []
    ),
  );
  const memory = fleeting.size ? memoryStore() : undefined;
  const inMemory = (op: Op): boolean => "collection" in op && fleeting.has(op.collection);
  // Collections read from what events used (`from: "usage"`): not in the store, never written.
  const used = new Set(
    Object.entries(registry.collections).flatMap(([name, def]) => def.from ? [name] : []),
  );
  /** A read as the store takes it: of a collection from `usage`, the events' entries. */
  const lowered = <O extends ReadOp>(op: O): O =>
    "collection" in op && used.has(op.collection) ? { ...op, collection: USAGE } : op;
  // Collections of price rules (`prices`), each with the grant that writes it.
  const pricing = new Map(
    Object.entries(registry.collections).flatMap(([name, def]) =>
      def.prices === undefined ? [] : [[name, def.prices] as const]
    ),
  );
  /**
   * Refuses whoever isn't the system what's in a collection of price rules, and
   * writing it to any grant but its own: a feature that reads or writes a
   * collection it's told the name of, as whoever asked, gets nowhere here.
   */
  const mayPrice = (op: Op, actor: Actor | undefined) => {
    if (!pricing.size || !("collection" in op) || !pricing.has(op.collection)) return;
    if (
      !actor ||
      (actor.kind === "system" &&
        (isRead(op) || actor.id === "system" || actor.id === pricing.get(op.collection)))
    ) return;
    throw forbidden(
      `"${op.collection}" holds price rules: only what installs them reads or changes them.`,
    );
  };
  const known = (op: Op, actor: Actor | undefined) => {
    mayPrice(op, actor);
    // What feature code writes holds no `$blob` key (see blobs.ts). Offloading looks as it walks
    // what's stored; an upsert's filter (it seeds the new document) and in-memory writes (never
    // offloaded) are looked at here. So are an update's field paths: `{ $set: { "a.$blob": … } }`
    // would make one, as would a path through `__proto__` reach every object's prototype.
    if ((op.op === "update" || op.op === "replace") && op.options?.upsert) {
      refuseBlobKeys(op.filter);
    }
    if (op.op === "update" && Object.keys(op.update).some((key) => key.startsWith("$"))) {
      for (const fields of Object.values(op.update)) {
        for (const path of Object.keys(fields ?? {})) checkPath(path);
      }
    }
    if (inMemory(op) && !isRead(op)) refuseBlobKeys(op);
    if (op.op === "emit") {
      // What it used is stored beside its data, out of `offload`'s sight; its date is the owner's.
      if (op.event.usage) refuseBlobKeys(op.event.usage);
      if ("at" in op.event) throw invalid("An event is dated as it commits");
    }
    if (!("collection" in op)) return;
    if (op.collection === USAGE) {
      throw invalid(`"${USAGE}" is read through a collection \`from: "usage"\``);
    }
    if (op.collection === ONCE && !isRead(op)) {
      throw invalid(`"${ONCE}" is what price rules charged for: only the runtime writes it`);
    }
    if (op.collection.startsWith(SYSTEM)) return;
    if (!validators[op.collection]) {
      throw unknown("collection", op.collection, Object.keys(registry.collections));
    }
    if (used.has(op.collection) && !isRead(op)) {
      throw invalid(
        `"${op.collection}" reads what events used, and nothing writes it: ` +
          "say what was used with ctx.use",
      );
    }
    // An update says what changes, with operators: one with none would replace the whole
    // document unchecked. MongoDB refuses it too; replaceOne replaces.
    if (op.op === "update" && !Object.keys(op.update).some((key) => key.startsWith("$"))) {
      throw invalid(
        `An update of "${op.collection}" needs operators ($set, $unset, $inc…): ` +
          "replaceOne replaces a whole document",
      );
    }
    // A pipeline the stores can't run fails here, before any store sees it.
    if (op.op === "aggregate") plan(op.pipeline);
    // Records are appended, once: the same record sent again is the one already kept.
    if (registry.collections[op.collection].records) {
      if (op.op === "insert") op.ifAbsent = true;
      else if (op.op === "update" || op.op === "replace" || op.op === "delete") {
        throw invalid(`"${op.collection}" holds records: they are appended, never changed`);
      }
    }
    if (op.op === "nearest") {
      // The collection's vector field, when it has just one.
      const fields = vectorFields(op.collection);
      op.field ??= fields.length === 1 ? fields[0] : undefined;
      if (!op.field || !fields.includes(op.field)) {
        throw invalid(
          op.field
            ? `"${op.field}" is not a vector field of "${op.collection}"`
            : `Name the vector field of "${op.collection}" to search`,
        );
      }
      if (!Array.isArray(op.vector) || !op.vector.every(Number.isFinite)) {
        throw invalid("nearest takes a vector: an array of numbers");
      }
    }
  };
  const validate = (collection: string, doc: Record<string, unknown>) => {
    if (!collection.startsWith(SYSTEM)) validators[collection](doc);
  };

  const closing = new AbortController();
  // Closing begins: nothing new starts (deliveries, timer occurrences), and what runs may finish.
  const draining = new AbortController();
  // Time calls Actions: one clock, for the earliest timer (see timers.ts).
  const timers = createTimers({
    store,
    clock: options.clock ?? systemClock,
    schedules: registry.schedules,
    actions: registry.actions,
    write: (ops) => writeEach(ops),
    // A timer keeps its input as stored, large values as blob references: the Action gets it whole.
    call: async (action, input, id, scheduled, actor) =>
      await begin(action, await hydrate(input, blobsOf(store)), id, true, scheduled, actor),
    track: (work) => track(work),
    signal: draining.signal,
    metrics,
  });

  // Indexed fields must be scalars their schema types, or a list of them (one a index), so stores
  // may compare them as such.
  const indexes = Object.fromEntries(
    Object.entries(registry.collections).filter(([name, def]) =>
      def.indexes?.length && !fleeting.has(name)
    ).map((
      [name, def],
    ) => [
      name,
      def.indexes!.map((index): IndexSpec => {
        const { fields, where } = Array.isArray(index) ? { fields: index } : index;
        const typed = fields.map((path) => {
          const field = path === "_id" ? undefined : indexedOf(def.schema, path);
          if (!field) {
            const absent = path === "_id" ? undefined : absentField(def.schema, path);
            throw invalid(
              absent
                ? `Collection "${name}" indexes "${path}", a field its schema doesn't have: ` +
                  `${absent}. Add "${path}" to the schema, or index one of its fields`
                : `Collection "${name}" indexes "${path}", which its schema doesn't type as a ` +
                  `string, number or boolean, or a list of them`,
            );
          }
          return { path, ...field };
        });
        const lists = typed.filter((field) => field.list);
        if (lists.length > 1) {
          throw invalid(
            `Collection "${name}" indexes ${lists.map(({ path }) => `"${path}"`).join(" and ")} ` +
              `together, which both hold a list: an index has one at most`,
          );
        }
        return {
          fields: typed,
          ...(where
            ? {
              where: {
                filter: where,
                fields: Object.keys(where).flatMap((path) => {
                  const type = scalarOf(def.schema, path);
                  return type ? [{ path, type }] : [];
                }),
              },
            }
            : {}),
        };
      }),
    ]),
  );
  // Timers are found by when they're due.
  indexes[TIMERS] = [{ fields: [{ path: "at", type: "string" }] }];
  const { epoch } = await store.open();
  const memoryEpoch = memory ? (await memory.open()).epoch : 0;
  await store.describe?.(
    Object.fromEntries(
      Object.entries(registry.collections).flatMap(([name, def]) =>
        fleeting.has(name) || used.has(name) ? [] : [[name, def.schema]]
      ),
    ),
  );
  // Documents older releases stored become what this one reads (reshape.ts), before anything does:
  // their indexes too, which are made once, of what the documents are then.
  const reshaped = await reshape(store, epoch, registry.reshapes, options.upgrading);
  for (const [name, documents] of Object.entries(reshaped)) {
    if (documents) console.log(JSON.stringify({ severity: "NOTICE", reshape: name, documents }));
  }
  const left = await store.index?.(indexes);
  // Actors stored before actors kept their facts are made as they are now, before anything runs
  // as one: what was written since the last start (an owner of before's too).
  const { unsupported, failed } = await migrateActors(store, epoch);
  if (failed) {
    warn(
      `${failed} actor${failed === 1 ? "" : "s"} stored by 1.0.0-rc.100 or older couldn't be ` +
        "made as actors are now, and stay as they were: anything run as them is refused " +
        "anything done as someone else.",
    );
  }
  if (unsupported) {
    warn(
      "this store can't rewrite actors on its record (Store.migrateActors): events written " +
        "by 1.0.0-rc.100 or older, by code acting for someone, are refused anything done as " +
        "someone else if anything runs as them.",
    );
  }
  // What was used, kept as documents by 1.0.0-rc.119 and older, moves onto events before anything
  // reads it, or hears of it.
  if (used.has("usage")) await moveUsage(store, epoch);
  // The upgrades this store hasn't done (upgrades.ts): they run before anything else (below).
  const upgrades = await pendingUpgrades(store, epoch, registry.upgrades);
  if (upgrades.length) options.upgrading?.();
  /** While upgrades run: what they commit waits for Processors and timers until they're done. */
  let upgrading = false;
  /** The first event an upgrade committed: from it on, what recovery reads is new, not retried. */
  let upgradedFrom = Infinity;
  const listeners = new Set<(item: Feed) => void>();
  const publish = (item: Feed) => {
    for (const listener of listeners) listener(item);
  };
  let jobs = 0;
  let calls = 0;

  // Processor cursors ride on the next commit that writes documents, and are
  // saved on their own at most CURSOR_FLUSH_MS after they first move.
  const unsaved = new Map<string, number>();
  let flushing: ReturnType<typeof setTimeout> | undefined;

  /** Once another owner took the store: what every caller is refused with from then on. */
  let lostWith: { error: Error; lost: Lost } | undefined;
  const losing = Promise.withResolvers<Lost>();
  /**
   * What finding the store lost does (it stops everything: given below, once
   * all it stops is made). Lost before then, the owner just fails to start.
   */
  let lose: (error: Error) => void = () => {};
  /** Whether a commit went through since the last fence check: it checked the fence itself. */
  let committedSince = false;
  /** Refuses anything once the store is lost: nothing more goes to it. */
  const alive = () => {
    if (lostWith) throw lostWith.error;
  };
  /**
   * A commit to the store, as every write goes: refused once the store is
   * lost, and a `fenced` failure means it just was.
   */
  const fenced = async <T>(commit: () => Promise<T>): Promise<T> => {
    alive();
    try {
      const done = await commit();
      committedSince = true;
      return done;
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code === "fenced") lose(error as Error);
      throw error;
    }
  };

  /**
   * Transactions executors hold run one after another: what one read, no other changes before it
   * commits. PostgreSQL, with a connection each, would run them side by side.
   */
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <R>(work: () => Promise<R>): Promise<R> => {
    const done = turn.then(work);
    turn = done.catch(() => {});
    return done;
  };

  /**
   * One store transaction = one owner command. Committed events go out at once.
   * `cursors: false` keeps a commit that only records events from carrying
   * cursor writes, so a store can make it a single statement.
   */
  const commit = async <R>(
    work: (tx: Transaction, seen: Seen, staged?: Transaction) => Promise<R>,
    { cursors = true, withMemory = false } = {},
  ): Promise<R> => {
    const saving: [string, number][] = cursors ? [...unsaved] : [];
    const seen: Seen = [];
    const started = performance.now();
    const durable = (staged?: Transaction) =>
      fenced(() =>
        store.transaction(epoch, (tx) => work(tx, seen, staged), {
          ...(saving.length ? { positions: Object.fromEntries(saving) } : {}),
        })
      );
    // The private memory store publishes its staged changes only when the durable commit returns.
    // It has a single owner and writer, so applying that validated layer cannot be fenced. It runs
    // one transaction at a time; with no collection in memory, `inTurn` does.
    const { result, events } = !withMemory
      ? await durable()
      : memory
      ? (await memory.transaction(memoryEpoch, durable)).result
      : await inTurn(() => durable());
    measure.commits.record(performance.now() - started, { path: "transaction" });
    committed(saving, events, seen);
    return result;
  };

  /** The documents a command changed, by collection. The cache hears them once committed. */
  type Seen = [string, Change[]][];

  const committed = (saving: [string, number][], events: Event[], written: Seen = []) => {
    // What they used is new to whoever read it: a document each, as it's read.
    const rows = used.size
      ? events.flatMap(usageRows).map((after): Change => ({ _id: after._id, before: null, after }))
      : [];
    const seen: Seen = rows.length
      ? [...written, ...[...used].map((name): Seen[number] => [name, rows])]
      : written;
    // Before the events go out, so anything reacting to them reads the new state.
    for (const [collection, changes] of seen) {
      if (!fleeting.has(collection)) cache?.apply(collection, changes);
      // Timers an upgrade sets are armed with the rest, once upgrades are done (`recover`).
      if (collection === TIMERS && !upgrading) timers.changed(changes);
    }
    // What the rules worked out from what changed goes, before anything reacting reads it.
    kept?.changed(seen);
    if (seen.some(([collection, changes]) => pricing.has(collection) && changes.length)) {
      forgetPrices();
    }
    for (const [name, seq] of saving) if (unsaved.get(name) === seq) unsaved.delete(name);
    for (const event of events) {
      measure.events.add(1, { type: event.type });
      publish({ kind: "event", event, full: () => whole(event) });
      // What an upgrade commits, Processors read from the store once upgrades are done.
      if (upgrading) upgradedFrom = Math.min(upgradedFrom, event.seq);
      else route(event, true);
    }
    if (seen.length) observers.changed(seen);
  };

  /**
   * A request of writes (with any emits among them) runs as the store's single
   * command when it can: fence, writes, their events, blobs and positions in
   * one round trip. Otherwise it is an ordinary transaction.
   */
  const write = async (ops: StoreOp[], by: By = {}): Promise<unknown> => {
    const results = await writeEach(ops, by);
    // Like a transaction, the request answers with its last op's result.
    return ops.at(-1)!.op === "emit" ? undefined : results.at(-1);
  };

  /**
   * On whose behalf writes happen: what they answer to, who does them, and
   * the rules what they leave must keep, by collection.
   */
  type By = {
    cause?: string;
    actor?: Actor;
    /**
     * The writes are feature code's or a caller's, not the owner's own: what they store may
     * hold no `$blob` key, as only the owner makes references (offloading refuses one).
     */
    foreign?: true;
    keep?: Map<string, Filter>;
    /** Hears what each read returned (for labels). */
    saw?: (op: ReadOp, value: unknown) => void;
  };

  /** Commits ops together: each write's result, in order (emits answer nothing). */
  const writeEach = async (ops: StoreOp[], by: By = {}): Promise<unknown[]> => {
    // The record keeps who acted, never the job they were made in.
    if (by.actor?.root !== undefined) by = { ...by, actor: rootless(by.actor) };
    if (!memory || !ops.some(inMemory)) return await writeStore(ops, by);
    const work = (tx: Transaction, seen: Seen, staged?: Transaction) =>
      performEach(tx, ops, by, seen, staged);
    if (ops.every(inMemory)) {
      const seen: Seen = [];
      const { result } = await memory.transaction(memoryEpoch, (tx) => work(tx, seen, tx));
      committed([], [], seen);
      return result;
    }
    const result = await commit(work, { withMemory: true });
    return result.filter((_, i) => ops[i].op !== "emit");
  };

  // Price rules, kept as last read until a commit changes one: every save looks at them, and
  // with none that's all it does. Not among what `kept` holds: those answers may go, and are
  // shared as they're worked out, which work in a transaction that may fail can't be.
  let keptPrices: PriceRules | undefined;
  let pricesChanged = 0;
  const forgetPrices = () => {
    keptPrices = undefined;
    pricesChanged++;
  };
  const readPrices = async (reader: Reader): Promise<PriceRules> => {
    const docs = await Promise.all(
      [...pricing.keys()].map((collection) =>
        answer(reader, { op: "find", collection, filter: {}, options: {} })
      ),
    );
    return priceRules(docs.flat() as PriceRule[], warn);
  };
  /** The rules as committed, read by `reader`: in a transaction its own, so it waits for no other. */
  const pricesNow = (reader: Reader): PriceRules | Promise<PriceRules> => {
    if (keptPrices) return keptPrices;
    const asked = pricesChanged;
    return readPrices(reader).then((rules) => {
      // A commit that changed one meanwhile may be newer than what was read.
      if (asked === pricesChanged) keptPrices = rules;
      return rules;
    });
  };
  /**
   * The rules of a transaction that changed one: they apply from there on, in
   * it too, so a rule and what it prices may be saved together. None: to read.
   */
  const pricesIn = new WeakMap<Transaction, PriceRules | null>();

  /** Commits durable ops to the store, returning each write's result in order. */
  const writeStore = async (ops: StoreOp[], by: By): Promise<unknown[]> => {
    const { cause, actor } = by;
    const writes = ops.filter((o): o is WriteOp => !isRead(o) && o.op !== "emit");
    // Writes to collections with vector fields also write the store's vectors, and
    // what writes leave may have to keep to a rule: a transaction.
    // An event a price rule may be for is priced in one too, and so is what follows a changed rule.
    const rules = pricing.size ? keptPrices ?? await pricesNow(store) : undefined;
    const plain = writes.every((o) =>
      !("collection" in o) ||
      (!vectorFields(o.collection).length && !rules?.hears(o.collection) &&
        (ops.length === 1 || !pricing.has(o.collection)))
    ) &&
      !by.keep?.size &&
      !(rules && ops.some((o) => o.op === "emit" && rules.of(o.event).length));
    // In one statement, the store applies updates out of sight: only those checked in full
    // beforehand go that way, an upsert only when the document it would make is valid too.
    const checked = () =>
      writes.every((o) =>
        o.op !== "update" ||
        (checkUpdate(o.collection, o.update) && (!o.options.upsert || seeds(o.collection, o)))
      );
    if (store.command && writes.length && plain && ops.every((o) => !isRead(o)) && checked()) {
      for (const op of writes) {
        if (op.op === "insert") {
          for (const { _id: _, ...fields } of op.docs) validate(op.collection, fields);
        }
        if (op.op === "replace") validate(op.collection, op.doc);
      }
      const blobs: Blob[] = [];
      const put = (blob: Blob) => (blobs.push(blob), Promise.resolve());
      const large = <T>(value: T) => offload(value, put, options.blobThreshold, by.foreign);
      // The same values perform() offloads: documents, updates, edge data, event data.
      const steps: Command["steps"] = await Promise.all(ops.map(async (op) => {
        switch (op.op) {
          case "emit":
            return {
              emit: { ...op.event, ...(actor ? { actor } : {}), data: await large(op.event.data) },
            };
          case "insert":
            return { write: { ...op, docs: await large(op.docs) }, ...recording(op.collection) };
          case "update":
            return {
              write: { ...op, update: await large(op.update) },
              ...recording(op.collection),
            };
          case "replace":
            return { write: { ...op, doc: await large(op.doc) }, ...recording(op.collection) };
          case "delete":
            return { write: op, ...recording(op.collection) };
          case "link":
            return { write: { ...op, edge: await large(op.edge) }, record: false };
          default:
            return { write: op as WriteOp, record: false };
        }
      }));
      // Blobs kept elsewhere are written before anything can refer to them.
      if (options.blobs) await Promise.all(blobs.map((blob) => options.blobs!.put(blob)));
      const saving: [string, number][] = [...unsaved];
      alive();
      const run = store.command(epoch, {
        steps,
        ...(cause ? { cause } : {}),
        ...(actor ? { actor } : {}),
        blobs: options.blobs ? [] : blobs,
        ...(saving.length ? { positions: Object.fromEntries(saving) } : {}),
      });
      if (run) {
        const started = performance.now();
        const { results, events, changes } = await fenced(() => run);
        measure.commits.record(performance.now() - started, { path: "command" });
        const seen: Seen = writes.flatMap((op, i) =>
          "collection" in op ? [[op.collection, changes[i] ?? []] as [string, Change[]]] : []
        );
        committed(saving, events, seen);
        return results;
      }
    }
    const results = await commit(
      (tx, seen) => performEach(tx, ops, by, seen),
      { cursors: ops.some((op) => op.op !== "emit") },
    );
    return results.filter((_, i) => ops[i].op !== "emit");
  };

  // Large values: in the configured blob store, or in the store's own blobs.
  const blobsOf = (reader: Reader) => (id: string) =>
    options.blobs ? options.blobs.get(id) : reader.blob(id);
  /** A committed event with its large values in place. */
  const whole = async (event: Event): Promise<Event> => ({
    ...event,
    data: await hydrate(event.data, blobsOf(store)),
  });
  // Reads of committed state go through the cache; reads in a transaction see its own writes.
  const cache = options.cache === false ? undefined : createCache({
    ...options.cache,
    onRead: (hit) => measure.cache.add(1, { result: hit ? "hit" : "miss" }),
  });
  const kept = options.cache === false
    ? undefined
    : createKept(options.cache?.kept !== undefined ? { max: options.cache.kept } : {});
  const cached = (op: ReadOp): Promise<unknown> => {
    switch (op.op) {
      case "find":
        return cache!.find(
          op.collection,
          op.filter,
          op.options,
          () => read(store, lowered(op)) as Promise<Doc[]>,
        );
      case "findOne": {
        const options = { ...op.options, limit: 1 };
        return cache!.find(
          op.collection,
          op.filter,
          options,
          () => read(store, lowered({ ...op, op: "find", options })) as Promise<Doc[]>,
        ).then((docs) => docs[0] ?? null);
      }
      case "count":
        return cache!.count(
          op.collection,
          op.filter,
          () => read(store, lowered(op)) as Promise<number>,
        );
      case "aggregate":
        return cache!.aggregate(
          op.collection,
          op.pipeline,
          () => read(store, lowered(op)) as Promise<Doc[]>,
        );
      default:
        return read(store, op);
    }
  };
  /** A find's projection, taken off the op (stores never see one) and checked. */
  const projectionOf = (op: ReadOp): [ReadOp, Projection | undefined] => {
    if ((op.op !== "find" && op.op !== "findOne") || op.options?.projection === undefined) {
      return [op, undefined];
    }
    const { projection, ...options } = op.options;
    checkProjection(projection);
    return [{ ...op, options }, projection];
  };
  /** Reads with `load`, the op's projection (if any) taken off and applied to what it found. */
  const projecting = async (given: ReadOp, load: (op: ReadOp) => Promise<unknown>) => {
    const [op, projection] = projectionOf(given);
    const value = await load(op);
    if (!projection || !value) return value;
    return Array.isArray(value)
      ? value.map((doc: Doc) => project(doc, projection))
      : project(value as Doc, projection);
  };
  /**
   * A read as stored, projected: large values are still blob references
   * (`answer` loads them), so a field a projection leaves out loads nothing.
   */
  const stored = (reader: Reader, given: ReadOp): Promise<unknown> =>
    projecting(
      given,
      (op) =>
        memory && inMemory(op)
          ? read(memory, op)
          : reader === store && cache
          ? cached(op)
          : read(reader, lowered(op)),
    );
  const answer = async (reader: Reader, op: ReadOp, staged?: Reader) => {
    if (staged && inMemory(op)) return projecting(op, (readOp) => read(staged, readOp));
    const value = await stored(reader, op);
    return memory && inMemory(op) ? value : hydrate(value, blobsOf(reader));
  };

  // Views observed here read committed state, as clients do; their handlers call and emit.
  // What comes from outside is a declared event, and the actor one it lets emit it. An actor
  // with a scope (a key) emits nothing: a scope lists no events.
  const emit = async (
    type: string,
    data: Record<string, unknown> = {},
    options: { id?: string; actor?: Actor } = {},
  ) => {
    const def = declared(type, data);
    const { actor } = options;
    if (
      actor && actor.kind !== "system" &&
      (!def.allow || !allows(def.allow, actor, undefined) || actor.scope !== undefined)
    ) {
      throw forbidden(`${actor.kind} ${actor.id} may not emit "${type}".`);
    }
    await write(
      [{
        op: "emit",
        event: { type, data: json(data), ...(options.id ? { id: options.id } : {}) },
      }],
      { ...(options.actor ? { actor: options.actor } : {}), foreign: true },
    );
  };
  async function checkElevation(
    actor?: Actor,
    action?: string,
    rules = ruleReads,
    track?: (op: Op | Dep) => void,
    load?: (op: ReadOp) => Promise<unknown>,
  ) {
    if (actor?.kind !== "system" || !actor.via || !action || !registry.labels?.elevate) return;
    const allow = registry.actions[action]?.allow;
    const said = await registry.labels.elevate(
      actor.via,
      allow &&
        ((who, input) => allow(who, input, callerReads(who, track, undefined, load, rules))),
      rules,
    );
    if (said === true) return;
    // What it goes beyond, as the labels' feature says it, or as the runtime does.
    const beyond = typeof said === "string" && said.trim()
      ? said
      : "what the actor it acts for may do";
    // Words for whoever's work asked it, a model included: what it would show, not what's there.
    throw forbidden(`"${action}" goes beyond ${beyond}`);
  }
  const callerReads = (
    actor?: Actor,
    track?: (read: Op | Dep) => void,
    view?: string,
    load?: (op: ReadOp) => Promise<unknown>,
    rules = actor && track ? ruling(track) : ruleReads,
  ) => {
    // An actor's Views see what they reach, and what the rules read to
    // know it (memberships) is what they read too, kept or not: they follow its changes.
    // Reads as `who`, within their reach; `hide`: without private fields.
    const runFor = (who: Actor | undefined, hide: boolean, action?: string) => async (op: Op) => {
      await checkElevation(who, action, rules, track, load);
      known(op, who);
      track?.(op);
      const [read] = (await guard([op as ReadOp], who, rules)).ops;
      const value = load ? await load(read as ReadOp) : await answer(store, read as ReadOp);
      return hide ? hidden(read as ReadOp, value) : value;
    };
    // An unrecorded Action the View calls may act as someone else, as from an Action: the
    // system (or a grant) reads private fields there, as Actions do.
    const runAs = (who: Actor | undefined, action?: string) =>
      runFor(who, !!who && who.kind !== "system", action);
    return reading(
      registry,
      runFor(actor, !!actor),
      {
        // What a read used (an embedding's tokens), on an event of its own.
        use: (entry) =>
          void writeEach([{
            op: "emit",
            event: { type: JOB_USED, data: view ? { view } : {}, usage: [entry] },
          }], { ...(actor ? { actor } : {}), foreign: true }).catch((error) =>
            warn(
              `What a watched View used wasn't kept: ${
                error instanceof Error ? error.message : String(error)
              }`,
            )
          ),
        record: (collection, doc, origin) => {
          const _id = typeof doc._id === "string" ? doc._id : crypto.randomUUID();
          const op: StoreOp = { op: "insert", collection, docs: [{ ...doc, _id }] };
          const who = origin?.actor ?? actor;
          known(op, who);
          void (async () => {
            await checkElevation(who, origin?.action, rules, track, load);
            const { ops, keep } = await guard([op], who, rules);
            await writeEach(ops, { actor: who, keep, foreign: true });
          })().catch((error) =>
            warn(
              `A record in "${collection}", made by an Action a watched View called, was refused ` +
                `for its caller and not kept: ${
                  error instanceof Error ? error.message : String(error)
                }`,
            )
          );
          return _id;
        },
      },
      metrics,
      outside,
      actor,
      undefined,
      runAs,
      view === READ_VIEW,
    );
  };
  const observers = createObservers({
    views: registry.views,
    reads: (track, actor, view) => callerReads(actor, track, view),
    call: (action, input, actor) => api.call(action, input, actor ? { actor } : {}),
    emit: (type, data, actor) => emit(type, data, actor ? { actor } : {}),
    // A handler's write is its viewer's own, as REST and the socket write.
    write: (op, actor) =>
      actor
        ? writeOutside(actor, op)
        : Promise.reject(invalid("A View writes as whoever it's observed for: give it an actor.")),
  });

  // Every change to a declared collection is an event, committed with it; records are their own.
  const recorded = (collection: string) =>
    !collection.startsWith(SYSTEM) && registry.collections[collection]?.events !== false &&
    !registry.collections[collection]?.records && !fleeting.has(collection);
  // The log keeps no private field: a token or key never lands in an event.
  const unlogged = (collection: string) => registry.collections[collection]?.private ?? [];
  /** How a store's command records a write: whether it does, and without which fields. */
  const recording = (collection: string) => {
    const hidden = unlogged(collection);
    return { record: recorded(collection), ...(hidden.length ? { private: hidden } : {}) };
  };
  /**
   * The one place an event joins the log in a transaction, a collection's change or one emitted:
   * what it carries (`usage`) is final from here on.
   */
  const log = async (tx: Transaction, event: Emitted, given = event.data): Promise<void> => {
    if (!pricing.size) return tx.emit(event);
    let rules = pricesIn.get(tx);
    if (rules === null) pricesIn.set(tx, rules = await readPrices(tx));
    rules ??= keptPrices ?? await pricesNow(tx);
    const found = rules.of(event);
    if (!found.length) return tx.emit(event);
    const at = new Date().toISOString();
    let priced: Priced | undefined;
    try {
      // As it was given: a large value a rule reads, back in its place.
      const data = given === event.data && readsLarge(found, given)
        ? await hydrate(given, blobsOf(tx))
        : given;
      priced = pricedBy(found, event, data, at);
    } catch (error) {
      // What it's charged never stops what it's for.
      warn(
        `An event "${event.type}" wasn't priced: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    if (!priced) return tx.emit(event);
    let { usage } = priced;
    if (priced.claim) {
      const { entry, rule, value } = priced.claim;
      // One sent again is the event already there: it claims nothing for what's never kept.
      const { id, type } = event;
      if (id !== undefined && (await tx.related(id, [type])).some((e) => e.id === id)) return;
      const _id = await claimOf(rule, value);
      const { changes } = await tx.insert(ONCE, [{ _id, at }], { ifAbsent: true });
      if (!changes.length) usage = usage.filter((one) => one !== entry);
    }
    tx.emit({ ...event, usage });
  };
  const lifecycle = async (tx: Transaction, collection: string, changes: Change[], by: By) => {
    if (!recorded(collection)) return;
    const { cause } = by;
    const actor = by.actor ? { actor: by.actor } : {};
    const hidden = unlogged(collection);
    const open = <D extends Record<string, unknown>>(doc: D): D => unprivate(doc, hidden);
    for (const { _id, before, after } of changes) {
      if (!before) {
        await log(tx, {
          type: `${collection}.created`,
          data: { _id, doc: open(after!) },
          cause,
          ...actor,
        });
      } else if (!after) {
        await log(tx, {
          type: `${collection}.deleted`,
          data: { _id, doc: open(before) },
          cause,
          ...actor,
        });
      } else {
        const changed = Object.keys(after).filter((key) => !sameJson(after[key], before[key]))
          .sort();
        const removed = Object.keys(before).filter((key) => !(key in after)).sort();
        await log(tx, {
          type: `${collection}.updated`,
          data: { _id, doc: open(after), changed, removed },
          cause,
          ...actor,
        });
      }
    }
  };

  const performAll = async (
    tx: Transaction,
    ops: StoreOp[],
    by: By,
    seen?: Seen,
    staged?: Transaction,
  ) => (await performEach(tx, ops, by, seen, staged)).at(-1);

  /** Performs each op against the transaction for its collection. */
  const performEach = async (
    tx: Transaction,
    ops: StoreOp[],
    by: By,
    seen?: Seen,
    staged?: Transaction,
  ) => {
    const hooksFor = (target: Transaction, fleeting: boolean): Hooks => {
      const offloading: Hooks["offload"] = (value) =>
        fleeting ? Promise.resolve(value) : offload(
          value,
          (blob) => options.blobs ? options.blobs.put(blob) : tx.putBlob(blob),
          options.blobThreshold,
          by.foreign,
        );
      return {
        validate,
        checkUpdate: (collection, update) => void checkUpdate(collection, update),
        checkResult: (collection, changes) => checkResult(target, collection, changes),
        offload: offloading,
        log: async (event) =>
          await log(tx, { ...event, data: await offloading(event.data) }, event.data),
        changed: async (collection, changes) => {
          // What an actor's write leaves must stay within what they reach.
          const keep = by.keep?.get(collection);
          if (keep && changes.some(({ after }) => after && !matches(after, keep))) {
            throw forbidden(`That would put a "${collection}" document out of your reach.`);
          }
          seen?.push([collection, changes]);
          await lifecycle(tx, collection, changes, by);
          if (pricing.has(collection) && changes.length) pricesIn.set(tx, null);
        },
        vectors: vectorFields,
      };
    };
    const hooks = hooksFor(tx, false);
    const memoryHooks = staged && hooksFor(staged, true);
    const values: unknown[] = [];
    for (const op of ops) {
      if (isRead(op)) {
        const value = await answer(tx, op, staged);
        by.saw?.(op, value);
        values.push(value);
      } else if (staged && memoryHooks && inMemory(op)) {
        values.push(await perform(staged, op, memoryHooks));
      } else if (op.op === "emit" && by.actor) {
        values.push(await perform(tx, { ...op, event: { ...op.event, actor: by.actor } }, hooks));
      } else values.push(await perform(tx, op, hooks));
    }
    return values;
  };

  // Who reaches what: the features' rules, as filters (see `Guard`). They read freely, and what
  // they work out over and over (reach) is kept until a commit changes what it read (kept.ts).
  // `track` hears each read, kept or not: an observed View follows what its rules read.
  function ruling(
    track?: (dep: Dep) => void,
    load?: (op: ReadOp) => Promise<unknown>,
  ): ReadContext {
    return reading(
      registry,
      (op) => {
        if (track) {
          const dep = depOf(op);
          if (dep) track(dep);
        }
        return load ? load(op as ReadOp) : answer(store, op as ReadOp);
      },
      // A rule only reads: what it would keep goes nowhere.
      {
        record: (_, doc) => typeof doc._id === "string" ? doc._id : crypto.randomUUID(),
        use: () => {},
      },
      metrics,
      outside,
      undefined,
      (key, work, ctx) =>
        kept && !load ? kept.get(key, (heard) => work(ruling(heard)), track) : work(ctx),
    );
  }
  const ruleReads = ruling();
  /** An actor's rule on a collection, for an operation with this filter; none: unrestricted. */
  const rule = async (
    actor: Actor,
    access: "read" | "write",
    collection: string,
    filter?: Filter,
    reads = ruleReads,
    write?: WriteKind,
    changed?: string[],
    docs?: Doc[],
  ): Promise<Filter | undefined> => {
    if (actor.kind === "system" || collection.startsWith(SYSTEM)) return undefined;
    const rules: Filter[] = [];
    for (const guard of registry.guards as Guard[]) {
      const found = await guard(
        actor,
        {
          collection,
          access,
          ...(write ? { write } : {}),
          ...(changed ? { changed } : {}),
          ...(docs ? { docs } : {}),
          ...(filter ? { filter } : {}),
        },
        reads,
      );
      if (found !== undefined && found !== true) rules.push(found);
    }
    return rules.length > 1 ? { $and: rules } : rules[0];
  };
  /**
   * Whether any rule speaks for a collection's reads (or writes) by this
   * actor: from outside, an actor reads (or writes) nothing else directly.
   * Asked as its own read (`direct`), with its filter: a rule may refuse one
   * it won't watch (thrown), as is one its scope doesn't list. Not `direct`
   * for a read trusted host code makes for them once (`bytes`), which no rule
   * watches.
   */
  const ruled = async (
    actor: Actor,
    collection: string,
    filter?: Filter,
    access: "read" | "write" = "read",
    direct = true,
    write?: WriteKind,
    changed?: string[],
  ) => {
    if (!inScope(actor, access, collection)) {
      throw forbidden(
        `${actor.kind} ${actor.id} may not ${access} "${collection}": not in its scope.`,
      );
    }
    // What things cost is in it: only what the app's queries and Actions answer goes out.
    if (used.has(collection)) {
      throw forbidden(`"${collection}" is what events used: nobody outside reads it directly.`);
    }
    // And in price rules: nor are their changes told to whoever follows the app's events.
    if (pricing.has(collection)) {
      throw forbidden(`"${collection}" holds price rules: nobody outside reads or changes them.`);
    }
    let found = false;
    const speaking: string[] = [];
    for (const [i, guard] of (registry.guards as Guard[]).entries()) {
      const said = await guard(
        actor,
        {
          collection,
          access,
          ...(write ? { write } : {}),
          ...(changed ? { changed } : {}),
          ...(filter ? { filter } : {}),
          ...(direct ? { direct: true } : {}),
        },
        ruleReads,
      );
      if (said !== undefined) {
        found = true;
        speaking.push(registry.guardFeatures[i]);
      }
    }
    if (found) foreignRule(collection, speaking);
    return found;
  };
  /**
   * Said once a collection: an outsider let in by another feature's guard alone, where the
   * collection's own feature says nothing of who reaches it (no guard, no `shared` entry of its own).
   */
  const foreignRuled = new Set<string>();
  const foreignRule = (collection: string, speaking: string[]) => {
    const ruled = registry.ruledBy[collection];
    if (!ruled || ruled.own || speaking.includes(ruled.feature) || foreignRuled.has(collection)) {
      return;
    }
    foreignRuled.add(collection);
    warn(
      `Collection "${collection}" (${ruled.feature}) was opened to an outsider by ` +
        `${
          [...new Set(speaking)].join(", ")
        }'s guard alone: say who reaches it in ${ruled.feature}.`,
    );
  };
  /**
   * Whether an actor may run a query from outside: one that lets them, as
   * Actions do, and that their scope lists, if they have one.
   */
  const askable = (
    actor: Actor | undefined,
    collection: string,
    query: string,
    params: unknown,
  ) => {
    if (!actor || actor.kind === "system") return true;
    const def = registry.collections[collection]?.queries?.[query];
    return queryAllowed(def, `${collection}.${query}`, params, actor, callerReads);
  };
  // Queries' `input`, compiled once each.
  const paramChecks = new Map<string, (value: unknown) => void>();
  const paramsCheck = (collection: string, query: string) => {
    const def = registry.collections[collection]?.queries?.[query];
    if (typeof def !== "object" || !def.input) return undefined;
    const key = `${collection}.${query}`;
    let check = paramChecks.get(key);
    if (!check) paramChecks.set(key, check = compile(def.input, `query "${key}" params`));
    return check;
  };
  const both = (filter: Filter | undefined, rule: Filter): Filter =>
    filter && Object.keys(filter).length ? { $and: [filter, rule] } : rule;

  /**
   * An upsert under a rule makes its new document from the caller's filter and
   * the rule's equalities (see `seedOf`). Where the rule's say otherwise than
   * the caller's (another `_id` than the rule's own), the document the caller
   * names is out of their reach: refused, as an insert of it is, rather than
   * made under the rule's.
   */
  const madeInReach = (collection: string, filter: Filter, rule: Filter) => {
    const named = equalitiesOf(filter);
    const made = equalitiesOf(both(filter, rule));
    if (Object.keys(named).some((path) => !sameJson(named[path], made[path]))) {
      throw forbidden(`That "${collection}" document would be out of your reach.`);
    }
  };

  /**
   * An actor's ops within the rules: reads, updates and deletes reach only
   * what matches; inserts must; and what updates leave must still match
   * (`keep`, checked as they're written).
   */
  const guard = async (ops: StoreOp[], actor: Actor | undefined, reads = ruleReads) => {
    const keep = new Map<string, Filter>();
    if (!actor || !registry.guards.length) return { ops, keep };
    const checked = await Promise.all(ops.map(async (op): Promise<StoreOp> => {
      if (!("collection" in op)) return op;
      switch (op.op) {
        case "find":
        case "findOne":
        case "count":
        case "delete": {
          const access = op.op === "delete" ? "write" : "read";
          const found = await rule(
            actor,
            access,
            op.collection,
            op.filter,
            reads,
            op.op === "delete" ? "delete" : undefined,
          );
          return found ? { ...op, filter: both(op.filter, found) } : op;
        }
        case "aggregate": {
          const found = await rule(actor, "read", op.collection, undefined, reads);
          if (!found) return op;
          // One `$match`, first: a pipeline's own joins the rule's.
          const [first, ...rest] = op.pipeline;
          const own = first && Object.keys(first).length === 1 && "$match" in first
            ? (first as { $match: Filter }).$match
            : undefined;
          return {
            ...op,
            pipeline: own
              ? [{ $match: both(own, found) }, ...rest]
              : [{ $match: found }, ...op.pipeline],
          };
        }
        case "nearest": {
          const found = await rule(actor, "read", op.collection, op.options.filter, reads);
          return found
            ? { ...op, options: { ...op.options, filter: both(op.options.filter, found) } }
            : op;
        }
        case "insert": {
          const found = await rule(
            actor,
            "write",
            op.collection,
            undefined,
            reads,
            "insert",
            undefined,
            op.docs,
          );
          if (found && op.docs.some((doc) => !matches(doc, found))) {
            throw forbidden(`That "${op.collection}" document would be out of your reach.`);
          }
          return op;
        }
        case "update":
        case "replace": {
          const changed = changedBy(op, registry.collections[op.collection]?.schema);
          const [found, all] = await Promise.all([
            rule(actor, "write", op.collection, op.filter, reads, op.op, changed),
            rule(actor, "write", op.collection, undefined, reads, op.op, changed),
          ]);
          if (all) keep.set(op.collection, all);
          if (found && op.options.upsert) madeInReach(op.collection, op.filter, found);
          return found ? { ...op, filter: both(op.filter, found) } : op;
        }
      }
    }));
    return { ops: checked, keep };
  };

  // Private fields: what an outside reader's reads come without (see `CollectionDef.private`).
  const hidden = (op: ReadOp, value: unknown): unknown => {
    const fields = "collection" in op ? registry.collections[op.collection]?.private : undefined;
    if (!fields?.length || value === null || typeof value !== "object") return value;
    const without = (doc: Record<string, unknown>) => unprivate(doc, fields);
    return Array.isArray(value)
      ? value.map((doc) => without(doc as Record<string, unknown>))
      : without(value as Record<string, unknown>);
  };

  /**
   * Whether an outsider (REST, the socket) may make an op on a collection
   * directly, refused (thrown) when not: only reads (`find`, `findOne`,
   * `count`, `aggregate`, `nearest`) and writes (insert, update, replace,
   * delete) of a declared collection, never `sys.*`; never naming a private
   * field; and only where a rule speaks for the collection's reads (or
   * writes) by them, asked as their own (`direct`), and their scope lists it.
   * A collection no rule speaks for is feature code's alone.
   */
  const admitted = async (actor: Actor, op: StoreOp): Promise<void> => {
    if (!("collection" in op) || !OUTSIDE.has(op.op)) {
      throw forbidden(`Nobody outside makes "${op.op}" directly.`);
    }
    const { collection } = op;
    const access = isRead(op) ? "read" : "write";
    if (collection.startsWith(SYSTEM)) {
      throw forbidden(`"${collection}" is the runtime's own: nobody outside ${access}s it.`);
    }
    const def = registry.collections[collection];
    if (!def) throw notFound(`No collection "${collection}".`);
    const named = privateIn(op, def.private ?? []);
    if (named) {
      throw forbidden(`"${collection}.${named}" is private: nobody outside reads or writes it.`);
    }
    const filter = "filter" in op ? op.filter : undefined;
    const write = isRead(op) ? undefined : op.op as WriteKind;
    if (!await ruled(actor, collection, filter, access, true, write, changedBy(op, def.schema))) {
      throw forbidden(
        `No rule lets ${actor.kind} ${actor.id} ${access} "${collection}" directly: ` +
          (access === "read"
            ? "read it through one of its queries"
            : "change it through its Actions"),
      );
    }
  };

  /** An outsider's own read of a collection, admitted: under the rules, without private fields. */
  const readOutside = async (actor: Actor, op: ReadOp): Promise<unknown> => {
    if (!isRead(op)) throw invalid("Not a read.");
    await admitted(actor, op);
    known(op, actor);
    const [read] = (await guard([op], actor)).ops as ReadOp[];
    return hidden(read, await answer(store, read));
  };

  /**
   * An outsider's own write to a collection, admitted, as their own
   * operation: inserts stay in their reach, updates and deletes touch only
   * what's in it, and what an update leaves stays in it; the schema checks
   * it; its events are recorded, theirs. An update with no operator sets the
   * fields it gives (`$set`); a replacement keeps the private fields it
   * can't write. It answers as MongoDB does (`insertedId`, `matchedCount`…).
   */
  const writeOutside = async (actor: Actor, given: WriteOp): Promise<unknown> => {
    try {
      return await writeAs(actor, given);
    } catch (error) {
      // What doesn't fit the schema is the caller's to fix: said to them, with its field.
      if ((error as { schema?: unknown }).schema === true) {
        throw Object.assign(error as Error, { public: true });
      }
      throw error;
    }
  };
  const writeAs = async (actor: Actor, given: WriteOp): Promise<unknown> => {
    const op = outsideWrite(given);
    await admitted(actor, op);
    known(op, actor);
    const { ops: [guarded], keep } = await guard([op], actor);
    const by: By = { actor, ...(keep.size ? { keep } : {}), foreign: true };
    const fields = registry.collections[op.collection].private ?? [];
    let result: unknown;
    if (guarded.op === "replace" && fields.length) {
      if (fleeting.has(guarded.collection)) {
        throw invalid(`Change "${guarded.collection}" with an update: it keeps private fields.`);
      }
      // What it can't write stays as it was: read and replaced in one transaction.
      result = await commit(async (tx, seen) => {
        const [old] = await performEach(
          tx,
          [{ op: "findOne", collection: guarded.collection, filter: guarded.filter, options: {} }],
          by,
        ) as (Record<string, unknown> | null)[];
        const doc = { ...guarded.doc };
        for (const field of fields) if (old) carry(old, doc, field);
        const filter = old ? { _id: old._id as string } : guarded.filter;
        return (await performEach(tx, [{ ...guarded, filter, doc }], by, seen))[0];
      });
    } else result = await write([guarded], by);
    switch (guarded.op) {
      case "insert":
        return guarded.docs.length === 1
          ? { acknowledged: true, insertedId: guarded.docs[0]._id }
          : {
            acknowledged: true,
            insertedCount: guarded.docs.length,
            insertedIds: guarded.docs.map((doc) => doc._id),
          };
      case "delete":
        return { acknowledged: true, deletedCount: result as number };
      default: {
        const done = result as { matched: number; modified?: number; upsertedId?: string };
        return {
          acknowledged: true,
          matchedCount: done.matched,
          modifiedCount: done.modified ?? done.matched,
          upsertedCount: done.upsertedId ? 1 : 0,
          upsertedId: done.upsertedId ?? null,
        };
      }
    }
  };

  // Labels: what each actor's job read, carried to what it then writes (see `Labels`).
  const labelled = new Map<string, Set<string>>();
  const notice = (
    job: string,
    actor: Actor | undefined,
    op: ReadOp,
    value: unknown,
    rules = ruleReads,
  ) => {
    if (!registry.labels || !actor || actor.kind === "system" || !("collection" in op)) return;
    if (op.op !== "find" && op.op !== "findOne" && op.op !== "nearest") return;
    const docs = (Array.isArray(value) ? value : value ? [value] : []) as Record<string, unknown>[];
    if (!docs.length) return;
    const found = registry.labels.read(op.collection, docs, rules);
    if (!found.length) return;
    if (!labelled.has(job)) labelled.set(job, new Set());
    for (const one of found) labelled.get(job)!.add(one);
  };
  /** An actor's inserts and replaces, as the labels have them, given what their job read. */
  const label = async (
    ops: StoreOp[],
    actor: Actor | undefined,
    job: string,
    rules = ruleReads,
  ) => {
    const labels = registry.labels;
    if (!labels || !actor || actor.kind === "system") return ops;
    if (!ops.some((op) => op.op === "insert" || op.op === "replace")) return ops;
    const seen = [...labelled.get(job) ?? []];
    return await Promise.all(ops.map(async (op): Promise<StoreOp> => {
      if (op.op === "insert") {
        return {
          ...op,
          docs: await Promise.all(
            op.docs.map((doc) => labels.write(actor, op.collection, doc, seen, rules)),
          ) as typeof op.docs,
        };
      }
      if (op.op === "replace") {
        return {
          ...op,
          doc: await labels.write(actor, op.collection, op.doc, seen, rules) as typeof op.doc,
        };
      }
      return op;
    }));
  };

  // Transactions an executor holds open across several calls, bound to the job that opened them.
  type HeldRequest = Extract<OpRequest, { tx: string }>;
  type Held = { job: string; send(request: HeldRequest): Promise<unknown> };
  const held = new Map<string, Held>();
  const heldBy = new Map<string, Set<string>>();
  /**
   * A running job's transactions that ended under it, not by its own `end`: an
   * op in one failed or was refused, or it sat idle. They stay closed to it,
   * so its next op can't begin another by the same id, without what was
   * rolled back.
   */
  const endedBy = new Map<string, Set<string>>();
  const ended = (job: string, id: string) => {
    if (!pinned.has(job)) return;
    if (!endedBy.has(job)) endedBy.set(job, new Set());
    endedBy.get(job)!.add(id);
  };
  const hold = (id: string, job: string): Held => {
    type Message = {
      request: HeldRequest;
      reply: PromiseWithResolvers<unknown>;
    };
    const inbox: Message[] = [];
    let wake: (() => void) | undefined;
    let closed = false;
    let idle = false;
    let refused = false;
    let ending: { reply: PromiseWithResolvers<unknown>; value: unknown } | undefined;
    // Armed only while it waits on its executor: from an answer to the next request.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waiting = () => {
      timer = setTimeout(() => {
        idle = true;
        send({ tx: id, ops: [], end: "abort" }).catch(() => {});
      }, HOLD_IDLE_MS);
    };
    const send: Held["send"] = (request) => {
      if (closed) return Promise.reject(invalid("The transaction is closed."));
      clearTimeout(timer);
      timer = undefined;
      if (request.end) closed = true;
      const reply = Promise.withResolvers<unknown>();
      inbox.push({ request, reply });
      wake?.();
      return reply.promise;
    };
    const next = async () => {
      while (!inbox.length) await new Promise<void>((resolve) => wake = resolve);
      return inbox.shift()!;
    };
    // How long it held the store's writer: from when the store began it to its commit or rollback.
    let began: number | undefined;
    const measured = (outcome: "commit" | "abort" | "idle" | "error") => {
      if (began !== undefined) measure.transactions.record(performance.now() - began, { outcome });
    };
    commit(
      async (tx, seen, staged) => {
        began = performance.now();
        const load = (op: ReadOp) => answer(tx, op, staged);
        const rules = ruling(undefined, load);
        for (;;) {
          const { request, reply } = await next();
          if (request.end === "abort") {
            ending = { reply, value: undefined };
            throw aborted;
          }
          let value: unknown;
          try {
            // A queued write can change who may read the very next op in the same request.
            for (const op of request.ops) {
              refused = true;
              const { ops, by } = await prepareOps({ ...request, ops: [op] }, job, rules, load);
              refused = false;
              value = await performAll(tx, ops, by, seen, staged);
            }
          } catch (error) {
            reply.reject(error);
            throw error;
          }
          if (!request.end) {
            reply.resolve(value);
            // Answered, and nothing else asked: it waits on its executor now.
            if (!inbox.length && !closed) waiting();
            continue;
          }
          ending = { reply, value };
          return;
        }
      },
      { withMemory: true },
    ).then(
      () => {
        measured("commit");
        ending!.reply.resolve(ending!.value);
      },
      (error) => {
        closed = true;
        const outcome = error !== aborted ? "error" : idle ? "idle" : "abort";
        measured(refused ? "abort" : outcome);
        if (outcome !== "abort") ended(job, id);
        for (const { reply } of inbox.splice(0)) reply.reject(error);
        if (error === aborted) ending?.reply.resolve(undefined);
        else ending?.reply.reject(error);
      },
    ).finally(() => {
      clearTimeout(timer);
      held.delete(id);
      heldBy.get(job)?.delete(id);
    });
    const entry = { job, send };
    held.set(id, entry);
    if (!heldBy.has(job)) heldBy.set(job, new Set());
    heldBy.get(job)!.add(id);
    return entry;
  };

  async function prepareOps(
    request: OpRequest,
    job: string,
    rules = ruleReads,
    load?: (op: ReadOp) => Promise<unknown>,
  ) {
    await checkElevation(request.actor, request.action ?? acting.get(job), rules, undefined, load);
    const lowered = request.ops.map((op) => timers.lower(op, request.actor));
    for (const op of lowered) known(op, request.actor);
    const guarded = await guard(lowered, request.actor, rules);
    return {
      ops: await label(guarded.ops, request.actor, job, rules),
      by: {
        cause: request.cause,
        actor: request.actor,
        keep: guarded.keep,
        saw: (op: ReadOp, value: unknown) => notice(job, request.actor, op, value, rules),
        foreign: true as const,
      },
    };
  }

  const serve = (request: OpRequest, job: string): Promise<unknown> => {
    const started = performance.now();
    const kind = "tx" in request
      ? "transaction"
      : request.ops.length === 1 && isRead(request.ops[0])
      ? "read"
      : "write";
    const done = () => measure.ops.record(performance.now() - started, { kind });
    const served = handle(request, job);
    served.then(done, done);
    return served;
  };

  const handle = async (request: OpRequest, job: string): Promise<unknown> => {
    calls++;
    alive();
    const [first] = request.ops;
    if (first?.op === "cancel") {
      if ("tx" in request || request.ops.length !== 1) throw invalid("A cancel goes on its own.");
      return cancel(first);
    }
    if (first?.op === "queued") {
      if ("tx" in request || request.ops.length !== 1) {
        throw invalid("What's queued is asked on its own.");
      }
      const { processor, key } = first;
      const waiting = key === undefined
        ? [...lanes].flatMap(([lane, { events }]) =>
          lane.startsWith(`${processor}\u0000`) ? events : []
        )
        : laneOf({ processor, key }).slice(1);
      return waiting.map(({ stop: _, ...event }) => event);
    }
    if (first?.op === "disconnect") {
      if ("tx" in request || request.ops.length !== 1) {
        throw invalid("A disconnect goes on its own.");
      }
      return disconnect(first.actor);
    }
    // Beyond the actor it acts for (`via`), or as a Processor's own grant, for nobody.
    if (request.actor?.kind === "system" && (request.actor.via || request.actor.id !== "system")) {
      measure.elevated.add(request.ops.length, { grant: request.actor.id });
    }
    if (!("tx" in request)) {
      const { ops, by } = await prepareOps(request, job);
      const [first, ...rest] = ops;
      if (!rest.length && isRead(first)) {
        const value = await answer(store, first);
        by.saw(first, value);
        return request.outside ? hidden(first, value) : value;
      }
      return write(ops, by);
    }
    let transaction = held.get(request.tx);
    if (transaction && transaction.job !== job) throw invalid("Not this job's transaction.");
    if (!transaction) {
      if (request.end === "abort") return Promise.resolve(undefined);
      if (endedBy.get(job)?.has(request.tx)) throw invalid("The transaction is closed.");
      transaction = hold(request.tx, job);
    }
    const value = await transaction.send(request);
    const last = request.ops.at(-1);
    return request.outside && last && isRead(last) ? hidden(last, value) : value;
  };

  // Workers of features' kinds (computers…): admitted by their kind's Action, then found by id.
  const connected = workerPresence();
  /** What a worker shows to reconnect: a secret of its own, for a day. */
  const resumed = expiring<string, { kind: string; id: string }>(DAY);
  /** Who a worker of a feature's kind is, from `<kind>:<secret>`; undefined: not one. */
  const workerOf = async (credential: { kind: string; capability: unknown }) => {
    const capability = String(credential.capability);
    const kind = capability.slice(0, Math.max(capability.indexOf(":"), 0));
    const def = registry.workers[kind];
    if (!def) return undefined;
    if (credential.kind === "resume") {
      const kept = resumed.get(capability);
      if (!kept) throw internal("invalid", `Unknown ${kind}.`);
      return kept;
    }
    const who = await api.call<{ id: string } | null>(def.admit, {
      secret: capability.slice(kind.length + 1),
    });
    if (!who?.id) throw internal("invalid", `Unknown ${kind}.`);
    return { kind, id: String(who.id) };
  };

  // Remote executors prove the shared key; a browser, a ticket `/connect` issued; a feature's
  // worker, what its kind's Action knows. Oxian fences their sessions.
  let generation = 0;
  const admit: HypervisorOptions["admit"] = async (
    { identity, credential, workloads, capacity },
  ) => {
    // A lost owner lets nobody in, its own executors coming back included.
    alive();
    const secret = String(credential.capability);
    const worker = await workerOf(credential);
    if (worker) {
      const now = Date.now();
      const again = `${worker.kind}:${crypto.randomUUID()}${crypto.randomUUID()}`;
      resumed.set(again, { kind: worker.kind, id: worker.id });
      return {
        definition: {
          workerId: identity.workerId,
          providerId: `worker:${worker.kind}`,
          // What it may say it serves: its kind's work, and any newer work named for its kind (a
          // newer program, before the app knows that work: it's never sent any). Never anything
          // else, such as the runtime's jobs.
          workloads: workloads.filter((w) =>
            registry.workers[worker.kind].workloads.includes(w) || w.startsWith(`${worker.kind}.`)
          ),
          capacity,
          providerConfig: { kind: worker.kind, id: worker.id },
          labels: {},
        },
        sessionGeneration: ++generation,
        authenticatedWith: credential.kind,
        resume: { credential: { kind: "resume", capability: again }, expiresAtMs: now + DAY },
      };
    }
    if (!options.key || !same(secret, options.key)) {
      // Who's ended from here on (signed out, erased) isn't let in by what it showed before.
      const since = browsers.ends();
      const actor = credential.kind === "resume"
        ? browsers.resumed(secret, identity.workerId)
        : tickets.admit(secret);
      if (!actor) throw internal("invalid", "Unknown executor key.");
      browsers.room(actor, identity.workerId, since);
      // A browser: its person rides on the connection, and it takes no work but its session. Its
      // place is taken as it's let in (`onHandshake`).
      return {
        definition: {
          workerId: identity.workerId,
          providerId: BROWSER,
          workloads: [SESSION],
          capacity: 1,
          providerConfig: browsers.config(actor, since),
          labels: {},
        },
        sessionGeneration: ++generation,
        authenticatedWith: credential.kind,
        resume: browsers.resume(actor, identity.workerId),
      };
    }
    return {
      definition: {
        workerId: identity.workerId,
        providerId: "pairz",
        workloads,
        capacity,
        providerConfig: {},
        labels: {},
      },
      sessionGeneration: ++generation,
      authenticatedWith: credential.kind,
      resume: {
        credential: { kind: "resume", capability: options.key },
        expiresAtMs: Date.now() + DAY,
      },
    };
  };

  /**
   * Each running job's authority: whom the owner sent it to work for (null:
   * the system). Every op an executor sends in a job is checked against it.
   * It acts as that actor, or, from an executor holding the owner's key, as
   * someone its code chose with `ctx.as()`, which keeps whose job it was
   * (`via`). What an executor claims never widens what its job was given.
   */
  const pinned = new Map<string, Actor | null>();
  /** The Action each job runs, if it runs one: its `allow` says who it's for. */
  const acting = new Map<string, string>();
  const pinning = new Map<string, PromiseWithResolvers<Actor | null>>();
  const pin = (job: string, actor: Actor | undefined) => {
    pinned.set(job, actor ?? null);
    pinning.get(job)?.resolve(actor ?? null);
    pinning.delete(job);
  };
  /** A job's authority, once its dispatch has returned: its first op can come sooner. */
  const authority = (job: string): Promise<Actor | null> => {
    if (pinned.has(job)) return Promise.resolve(pinned.get(job)!);
    let waiting = pinning.get(job);
    if (!waiting) {
      const made = Promise.withResolvers<Actor | null>();
      const late = setTimeout(
        () => made.reject(internal("forbidden", "Not a job this owner sent")),
        10_000,
      );
      void made.promise.finally(() => clearTimeout(late)).catch(() => {});
      pinning.set(job, waiting = made);
    }
    return waiting.promise;
  };
  /**
   * Whether `actor` acts within the job whose actor is `given`: trusted code made it from that
   * actor (`ctx.as()`, as many times as it likes), which it names (`root`). An actor that names
   * another job, or none, isn't within it.
   */
  const within = (actor: Actor | undefined, given: Actor): boolean =>
    actor?.via !== undefined && typeof actor.root === "string" && actor.root === rootOf(given);
  const authorize = async (request: OpRequest, job: string, trusted: boolean) => {
    const given = await authority(job);
    const claimed = request.actor;
    if (sameJson(claimed ?? null, given)) return;
    // Trusted code may act for others, and says in whose job it did.
    if (trusted && (!given || within(claimed, given))) return;
    throw internal("forbidden", "This job can't act as that");
  };

  const ready = new Set<string>();
  /** Every connection that's ready, of any kind, and the worker on it: what a lost owner moves off. */
  const linked = new Map<string, string>();
  // Upgrades run on an executor of the owner's own, on a transport only it knows (see below).
  const own: Transport | undefined = upgrades.length
    ? { type: "in-process", config: { topic: `pairz.upgrades.${crypto.randomUUID()}` } }
    : undefined;
  const hypervisor = createHypervisor({
    transports: own ? [...transports, own] : transports,
    // Its own admission: anyone but its in-process executors may connect, over its socket.
    admit,
    // A worker says it's ready as soon as it's welcomed (none starts anything first): one that
    // doesn't soon is closed, so a connection let in can't hold its place without being used.
    config: {
      maxQueuedDispatches: 100_000,
      dispatchQueueTimeoutMs: 30_000,
      readyTimeoutMs: READY_MS,
      leaseTimeoutMs: LEASE_MS,
    },
    workerCalls: {
      maxConcurrent: 65_536,
      maxPerConnection: 1_024,
      // As long as work sent on to a worker lasts (see `WORK_MS`); a storage op ends sooner.
      timeoutMs: WORK_MS,
      // The most one read answers: what a turn of over a thousand steps left, more than any model
      // reads at once (Oxian's own is 16 MiB).
      maxResponseBytes: 64 * 1024 * 1024,
      admit: (context) => {
        const job = context.parent?.operationId;
        // Only executors, in a job, reach storage or send work on: browsers and features'
        // workers ask nothing here.
        const provider = context.definition.providerId;
        if (!job || provider === BROWSER || provider.startsWith("worker:")) return undefined;
        if (context.workload === DISPATCH) return sending(context.metadata);
        if (context.workload !== OP) return undefined;
        // Executors holding the owner's key run the app's own code. One admitted as bound
        // (`bound:…`, an org's own) runs only as its jobs: it ends nobody's browsers.
        const trusted = !provider.startsWith("bound:");
        return async ({ input }) => {
          try {
            const request = await decode<OpRequest>(input);
            if (!trusted && request.ops.some((op) => op.op === "disconnect")) {
              throw internal("forbidden", "This job can't end browsers");
            }
            await authorize(request, job, trusted);
            // Which job it was made in stays in the job: nothing it writes keeps it.
            const served = request.actor?.root === undefined
              ? request
              : { ...request, actor: rootless(request.actor) };
            return encode({ value: await serve(served, job) });
          } catch (error) {
            return encode({ error: failure(error) });
          }
        };
      },
      // A browser's own calls: reads, Actions, events, as its person.
      admitUnassigned: (context) => browsers.admit(context),
    },
  }, {
    // A browser takes its place as it's let in: connections let in together can't pass a limit.
    onHandshake: ({ fence, definition }) => {
      if (definition.providerId !== BROWSER) return;
      browsers.take(fence.identity.workerId, fence.connectionId, definition.providerConfig);
    },
    onReady: ({ fence, definition }) => {
      linked.set(fence.connectionId, fence.identity.workerId);
      if (definition.providerId === BROWSER) {
        return browsers.ready(fence.identity.workerId, fence.connectionId);
      }
      if (definition.providerId.startsWith("worker:")) {
        const { kind, id } = definition.providerConfig as { kind: string; id: string };
        // Moved to a fresh connection (Oxian's handoff), it never left: nothing to tell.
        if (!connected.arrived(kind, id, fence.identity.workerId, fence.connectionId)) return;
        return tell(registry.workers[kind]?.ready, id);
      }
      ready.add(fence.connectionId);
      measure.executors.set(ready.size);
    },
    onDisconnect: ({ fence, definition }) => {
      linked.delete(fence.connectionId);
      browsers.gone(fence.identity.workerId, fence.connectionId);
      if (definition.providerId.startsWith("worker:")) {
        const { kind, id } = definition.providerConfig as { kind: string; id: string };
        // Gone only if this was the connection it's on: back, or moved, on another, it's there.
        if (!connected.left(kind, id, fence.identity.workerId, fence.connectionId)) return;
        return tell(registry.workers[kind]?.gone, id);
      }
      ready.delete(fence.connectionId);
      measure.executors.set(ready.size);
    },
  });
  // Its REST API (`/api/`, see api.ts): outsiders' own reads and writes, calls, queries, Views.
  const rest = createApi({
    registry,
    owner: () => api,
    clock: options.clock ?? systemClock,
    admitted,
    read: readOutside,
    write: writeOutside,
    askable,
    ruled,
    rule: (actor, collection, access = "read") => rule(actor, access, collection),
    watch: (remote, actor) => observers.observe(READ_VIEW, remote, { actor }),
  });
  // The runtime as a fetch handler: its socket, `/connect`, `/api/`, and features' routes.
  const http = createFetch({
    registry,
    runtime: () => api,
    tickets,
    hypervisor,
    api: rest,
    lost: { now: () => lostWith !== undefined, promise: losing.promise },
    testMode,
  });
  /**
   * A worker kind's Action hears one come or go, as the system; its failure
   * is only logged. Closing waits for what it's telling.
   */
  const telling = new Set<Promise<void>>();
  const tell = (action: string | undefined, id: string) => {
    if (!action || closing.signal.aborted) return;
    const told = api.call(action, { id }).then(() => {}, (error) => {
      if (!closing.signal.aborted) {
        console.error(`${action}:`, error instanceof Error ? error.message : error);
      }
    });
    telling.add(told);
    void told.finally(() => telling.delete(told));
  };

  /**
   * A job's work sent on to a worker of a feature's kind: it says first
   * (its metadata) whether that worker took it, then streams its output.
   */
  const sending =
    (meta: Record<string, unknown>) =>
    async ({ input, signal }: { input: ReadableStream<Uint8Array>; signal: AbortSignal }) => {
      const { kind, id, workload } = meta as { kind: string; id: string; workload: string };
      const def = registry.workers[kind];
      const refused = (message: string, code: string) => {
        void input.cancel().catch(() => {});
        return { metadata: { error: { message, code } } };
      };
      if (!def || !def.workloads.includes(workload)) {
        return refused(`No ${kind} work "${workload}"`, "invalid");
      }
      const workerId = connected.workerOf(kind, String(id));
      if (!workerId) return refused(`${kind} ${id} isn't connected`, "offline");
      const handle = await hypervisor.dispatch({
        workload,
        target: { workerId },
        body: input,
        signal,
      });
      return { metadata: {}, body: handle.output };
    };

  /** Ends an actor's browsers, their tickets, and what `who` kept for them: see `Owner.disconnect`. */
  const disconnect = (actor: Actor) => {
    tickets.end(actor);
    http.forget(actor);
    rest.end(actor);
    return browsers.end(actor, (workerId) => {
      void hypervisor.drain(workerId, "ended").catch(() => {});
    });
  };
  const browsers = createBrowsers({
    observers,
    admitted,
    write: writeOutside,
    askable,
    call: (action, input, actor, id) =>
      api.call(action, input, { actor, ...(id !== undefined ? { id: callIdOf(actor, id) } : {}) }),
    emit: (type, data, actor) => emit(type, data, { actor }),
    dispatch: (input) => hypervisor.dispatch(input),
    // In test mode, anyone's browsers at once are as many as a suite opens.
    ...(testMode
      ? {
        limits: {
          ...options.browsers,
          sockets: Infinity,
          contact: { ...options.browsers?.contact, sockets: Infinity },
        },
      }
      : options.browsers
      ? { limits: options.browsers }
      : {}),
  });

  // Sends a job to an executor; its live frames are published as they arrive.
  const run = async (job: Job, signal?: AbortSignal): Promise<unknown> => {
    const started = performance.now();
    const what = job.kind === "call"
      ? job.action
      : job.kind === "process"
      ? job.processor
      : job.kind === "render"
      ? job.view
      : `${job.collection}.${job.query}`;
    try {
      const result = await dispatch(job, signal);
      measure.jobs.record(performance.now() - started, {
        kind: job.kind,
        name: what,
        outcome: "ok",
      });
      return result;
    } catch (error) {
      measure.jobs.record(performance.now() - started, {
        kind: job.kind,
        name: what,
        outcome: (error as { code?: string }).code === "executor_lost"
          ? "lost"
          : (error as { code?: string }).code === "cancelled"
          ? "cancelled"
          : "error",
      });
      throw error;
    }
  };

  /**
   * A signal that aborts when either does, unlinked when the job ends:
   * `AbortSignal.any` keeps an entry of its own per call (WeakRefs its
   * sources hold until collected), which adds up over many short calls.
   */
  const either = (a: AbortSignal, b: AbortSignal): { signal: AbortSignal; unlink(): void } => {
    if (a.aborted || b.aborted) {
      return { signal: AbortSignal.abort(a.aborted ? a.reason : b.reason), unlink() {} };
    }
    const both = new AbortController();
    const fromA = () => both.abort(a.reason);
    const fromB = () => both.abort(b.reason);
    a.addEventListener("abort", fromA, { once: true });
    b.addEventListener("abort", fromB, { once: true });
    return {
      signal: both.signal,
      unlink() {
        a.removeEventListener("abort", fromA);
        b.removeEventListener("abort", fromB);
      },
    };
  };

  const dispatch = async (job: Job, signal?: AbortSignal): Promise<unknown> => {
    jobs++;
    // A job's actor starts a job of its own: what its code makes from it names this one (`root`).
    job = job.kind === "process"
      ? job.event.actor?.root === undefined
        ? job
        : { ...job, event: { ...job.event, actor: rootless(job.event.actor) } }
      : job.actor?.root === undefined
      ? job
      : { ...job, actor: rootless(job.actor) };
    // Stopped before an executor has it, it's dropped; from then on, its executor stops it.
    const cut = signal ? new AbortController() : undefined;
    const linked = cut ? either(closing.signal, cut.signal) : undefined;
    let handle: Awaited<ReturnType<typeof hypervisor.dispatch>> | undefined;
    let late: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      if (!handle) return cut!.abort(signal!.reason);
      late = setTimeout(() => cut!.abort(signal!.reason), STOP_MS);
      handle.metadata.then((running) => {
        const { worker, job } = running as Running;
        return hypervisor.dispatch({
          workload: STOP,
          target: { workerId: worker },
          body: encode(job),
          signal: linked!.signal,
        });
      }).then((told) => told.completed).catch(() => cut!.abort(signal!.reason));
    };
    const settled = () => {
      clearTimeout(late);
      signal?.removeEventListener("abort", stop);
      linked?.unlink();
    };
    if (signal?.aborted) stop();
    else signal?.addEventListener("abort", stop, { once: true });
    handle = await hypervisor.dispatch({
      workload: RUN,
      body: encode(job),
      signal: linked?.signal ?? closing.signal,
    }).catch((error) => {
      settled();
      throw error;
    });
    // A delivery's authority is the event's actor, or the Processor's own grant (`as`).
    pin(
      handle.operationId,
      job.kind === "process"
        ? deliveryActor(registry.processors[job.processor] ?? {}, job.event)
        : job.actor,
    );
    if (job.kind === "call") acting.set(handle.operationId, job.action);
    let outcome: Exclude<Line, { frame: unknown }> | undefined;
    let lost: unknown;
    try {
      for await (const line of lines(handle.output)) {
        if ("frame" in line) publish({ kind: "frame", ...line.frame });
        else outcome = line;
      }
      await handle.completed;
    } catch (error) {
      if (!outcome) lost = error;
    } finally {
      for (const id of heldBy.get(handle.operationId) ?? []) {
        held.get(id)?.send({ tx: id, ops: [], end: "abort" }).catch(() => {});
      }
      heldBy.delete(handle.operationId);
      endedBy.delete(handle.operationId);
      labelled.delete(handle.operationId);
      pinned.delete(handle.operationId);
      acting.delete(handle.operationId);
      settled();
    }
    if (signal?.aborted && !closing.signal.aborted && !(outcome && "result" in outcome)) {
      // Stopped: what it committed stays; `recorded` when it ended on its own record.
      throw Object.assign(new Error("Cancelled"), { code: "cancelled", recorded: !!outcome });
    }
    if (!outcome) {
      // Cut short because another owner took the store: that's what it says.
      if (lostWith) throw lostWith.error;
      // The job started and its executor went away: the work may be partly done.
      const reason = lost instanceof Error ? lost.message : "it ended without a result";
      throw Object.assign(new Error(`The executor was lost: ${reason}`), { code: "executor_lost" });
    }
    if ("error" in outcome) throw raise(outcome.error);
    return outcome.result;
  };

  // Action calls the clients started, by id: a repeated id joins the running call.
  const calling = new Map<
    string,
    { what: string; call: Promise<unknown>; stop: AbortController }
  >();

  const conflict = (id: string) =>
    Object.assign(new Error(`Call id "${id}" was already used for a different call.`), {
      code: "id_conflict",
    });

  /** Starts a call, or joins the running one with its id (refusing a different call under it). */
  const begin = (
    action: string,
    input: unknown,
    id: string,
    known: boolean,
    scheduled?: Scheduled,
    actor?: Actor,
  ) => {
    const what = canonical([action, input ?? null]);
    const running = calling.get(id);
    if (running) return running.what === what ? running.call : Promise.reject(conflict(id));
    const stop = new AbortController();
    const call = callAction(action, input, id, known, scheduled, stop.signal, actor)
      .finally(() => calling.delete(id));
    calling.set(id, { what, call, stop });
    return call;
  };

  const callAction = async (
    action: string,
    input: unknown,
    id: string,
    known: boolean,
    scheduled?: Scheduled,
    signal?: AbortSignal,
    actor?: Actor,
  ) => {
    let attempt = 1;
    let after: "failed" | "lost" | undefined;
    if (known) {
      // The log is the receipt: a completed call answers again without running.
      const prior = await answer(store, { op: "outcome", call: id }) as Outcome;
      if (
        prior.attempts &&
        (prior.action !== action || prior.inputHash !== await fingerprint(action, input))
      ) throw conflict(id);
      if (prior.completed) return prior.result;
      attempt = prior.attempts + 1;
      if (prior.attempts) after = prior.lost ? "lost" : "failed";
    }
    const begun = performance.now();
    const startedAt = new Date().toISOString();
    try {
      return await run({
        kind: "call",
        action,
        input,
        id,
        attempt,
        ...(after ? { after } : {}),
        ...(scheduled ? { scheduled } : {}),
        ...(actor ? { actor } : {}),
      }, signal);
    } catch (error) {
      const { code, recorded } = error as { code?: string; recorded?: boolean };
      // An executor lost, or a call stopped before it recorded its own end.
      if (code !== "executor_lost" && !(code === "cancelled" && !recorded)) throw error;
      // The executor died mid-call, so nothing on its side can record it.
      // Its start and retry marks are dropped if they already committed.
      const ms = Math.round((performance.now() - begun) * 100) / 100;
      const emit = (event: Extract<Op, { op: "emit" }>["event"]) => ({
        op: "emit" as const,
        event,
      });
      const inputHash = await fingerprint(action, input);
      await commit((tx) =>
        performAll(tx, [
          emit({
            id,
            type: "action.started",
            // An unrecorded Action's input stays out of the log, whatever became of it,
            // and so do an Action's private fields.
            data: {
              action,
              input: registry.actions[action]?.record === false
                ? null
                : unprivate(input ?? null, registry.actions[action]?.private ?? []),
              inputHash,
              startedAt,
              attempt,
            },
          }),
          ...(after
            ? [emit({
              id: `${id}:retry:${attempt}`,
              type: "action.retried",
              data: { action, attempt, after },
              cause: id,
            })]
            : []),
          // Named as the call names its end (executor.ts): if that did commit, this adds nothing.
          emit({
            id: `${id}:end:${attempt}`,
            type: "action.failed",
            data: { action, error: failure(error), ms, attempt },
            cause: id,
          }),
        ], { cause: id, ...(actor ? { actor } : {}) }), { cursors: false }).catch(() => {});
      throw error;
    }
  };

  // Processors: per-key ordering, a durable cursor, at-least-once delivery.
  type Lane = { tail: Promise<void>; events: (Queued & { stop: AbortController })[] };
  const lanes = new Map<string, Lane>();
  const inflight = new Map<string, Set<number>>();
  const seen = new Map<string, number>();
  const saved = new Map<string, number>();
  let pending = 0;
  let drained = Promise.withResolvers<void>();
  drained.resolve();
  /** Counts work toward `idle` until it settles. */
  const track = <T>(work: Promise<T>): Promise<T> => {
    if (pending++ === 0) drained = Promise.withResolvers<void>();
    return work.finally(() => {
      if (--pending === 0) drained.resolve();
    });
  };

  /** The Processors whose filter asks what an event used (`usage`), which its data doesn't hold. */
  const asksUsage = new Set(
    Object.values(registry.processors).filter(({ where }) => where && names(where, "usage")),
  );
  const wants = (processor: ProcessorDef, event: Event) =>
    // What the owner moved onto the log happened before: whoever hears events heard it then.
    event.type !== MOVED &&
    [processor.on].flat().some((type) => type === "*" || type === event.type) &&
    (!processor.where ||
      matches(
        asksUsage.has(processor) ? { ...event.data, usage: event.usage } : event.data,
        processor.where,
      ));

  // The latest event routed: a Processor's lag is how far its cursor is behind it.
  let head = 0;
  const advance = (name: string) => {
    const open = inflight.get(name) ?? new Set<number>();
    const safe = open.size ? Math.min(...open) - 1 : seen.get(name)!;
    measure.lag.set(Math.max(0, head - safe), { processor: name });
    if (safe <= (saved.get(name) ?? 0)) return;
    saved.set(name, safe);
    unsaved.set(name, safe);
    flushing ??= setTimeout(() => {
      flushing = undefined;
      if (unsaved.size && !closing.signal.aborted) commit(async () => {}).catch(() => {});
    }, CURSOR_FLUSH_MS);
  };

  /** What a Processor delivers for a key: the event it's on, then those waiting their turn. */
  const laneOf = ({ processor, key }: { processor: string; key: string }) =>
    lanes.get(`${processor}\u0000${key}`)?.events ?? [];

  /**
   * Stops a running call, or what a Processor is doing for a key: what its lane delivers now or,
   * with `event`, that event's delivery and those going on from it, waiting their turn there too.
   * False when there was nothing to stop.
   */
  const cancel = (
    target: { call: string } | { processor: string; key: string; event?: string },
  ): boolean => {
    if ("call" in target) {
      const stop = calling.get(target.call)?.stop;
      stop?.abort();
      return !!stop;
    }
    const { event } = target;
    const events = laneOf(target);
    const found =
      (event
        ? events.filter(({ id }) => id === event || id.startsWith(`${event}:`))
        : events.slice(0, 1)).filter(({ stop }) => !stop.signal.aborted);
    for (const { stop } of found) stop.abort();
    return found.length > 0;
  };

  /**
   * Puts a delivery's failed try on the record: the try that follows it
   * (`processor.retried`, after what), or, last, its failure.
   */
  const tried = (
    name: string,
    event: Event,
    attempt: number,
    error: unknown,
    after: "failed" | "lost" | "restart",
    last: boolean,
  ) =>
    commit((tx) =>
      log(tx, {
        id: `${event.id}:${name}:${last ? "failed" : `retry:${attempt + 1}`}`,
        type: last ? "processor.failed" : "processor.retried",
        // A final failure carries what failed, and for whom, so a processor can answer for it.
        data: last
          ? {
            processor: name,
            event: event.id,
            type: event.type,
            data: event.data,
            ...(event.actor ? { actor: event.actor } : {}),
            error: failure(error),
            attempts: attempt,
          }
          : {
            processor: name,
            event: event.id,
            attempt: attempt + 1,
            after,
            error: failure(error),
          },
        cause: event.id,
      }), { cursors: false }).catch(() => {});

  const attempts = async (
    name: string,
    event: Event,
    recovered: boolean,
    stop: AbortSignal,
    held: boolean,
  ) => {
    let attempt = 1;
    // What held a Processor's cursor back at start may be what a stop or a crash cut short:
    // each start that delivers it again is a try, on the record, so a delivery that never
    // finishes isn't started again at every start, forever.
    if (held) {
      const before = (await store.related(event.id, ["processor.retried"]))
        .filter((e) => e.data.processor === name).length + 1;
      const error = Object.assign(
        new Error(
          `It didn't finish: a stop or a crash cut it short (try ${before} of ${DELIVERY_ATTEMPTS})`,
        ),
        { code: "interrupted" },
      );
      const last = before >= DELIVERY_ATTEMPTS;
      await tried(name, event, before, error, "restart", last);
      if (last) return true;
      attempt = before + 1;
    }
    for (;; attempt++) {
      try {
        // Stopped before its turn came.
        if (stop.aborted) throw Object.assign(new Error("Cancelled"), { code: "cancelled" });
        const full = await whole(event);
        await run({
          kind: "process",
          processor: name,
          event: full,
          retry: recovered || attempt > 1,
        }, stop);
        return true;
      } catch (error) {
        // Cut short by closing: not done, and not failed either.
        if (closing.signal.aborted) return false;
        // Every failed attempt is on record: the retry that follows, or the final failure.
        const after = (error as { code?: string }).code === "executor_lost" ? "lost" : "failed";
        // A stopped delivery is over, and so is one whose failure says trying again won't help.
        const last = attempt >= DELIVERY_ATTEMPTS || stop.aborted ||
          (error as { final?: boolean }).final === true;
        await tried(name, event, attempt, error, after, last);
        if (last) return true;
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 200 * attempt);
          AbortSignal.any([stop, closing.signal]).addEventListener(
            "abort",
            () => (clearTimeout(timer), resolve(undefined)),
            { once: true },
          );
        });
        if (closing.signal.aborted) return false;
      }
    }
  };

  // Events routed while recovering may have been handled before the restart.
  let recovering = false;
  /** The Processors given back, while recovering, the event that held their cursor (the first). */
  const heldBack = new Set<string>();
  /**
   * Gives an event to the Processors that want it. One read back from the log
   * goes to those whose cursor is before it; one just committed (`live`) is
   * new to all of them, whatever their cursors say: writes running together
   * take their numbers in one order and may commit in another, so a cursor
   * can be past an event that commits after it.
   */
  function route(event: Event, live = false) {
    // What upgrades committed as the owner started was never delivered: it's not a retry.
    const retry = recovering && event.seq < upgradedFrom;
    head = Math.max(head, event.seq);
    for (const [name, processor] of Object.entries(registry.processors)) {
      if (!live && event.seq <= (saved.get(name) ?? 0)) continue;
      if (!wants(processor, event)) {
        // Nothing to do for it: the cursor may move past it.
        seen.set(name, Math.max(seen.get(name) ?? 0, event.seq));
        if (!inflight.get(name)?.size) advance(name);
        continue;
      }
      const key = `${name}\u0000${processor.key?.(event) ?? event.id}`;
      const lane = lanes.get(key) ?? { tail: Promise.resolve(), events: [] };
      lanes.set(key, lane);
      if (!inflight.has(name)) inflight.set(name, new Set());
      inflight.get(name)!.add(event.seq);
      seen.set(name, Math.max(seen.get(name) ?? 0, event.seq));
      // Read back at start, the first event it wants is the one that held its cursor back.
      const held = retry && !live && !heldBack.has(name);
      if (held) heldBack.add(name);
      const { id, data, actor } = event;
      const delivery = { id, data, ...(actor ? { actor } : {}), stop: new AbortController() };
      lane.events.push(delivery);
      // Stopped while it waits, it's over at once: what's before it goes on.
      const stopped = new Promise<void>((resolve) =>
        delivery.stop.signal.addEventListener("abort", () => resolve(), { once: true })
      );
      const before = lane.tail;
      const done = Promise.race([before, stopped]).then(async () => {
        // One not delivered stays in flight: its Processor's cursor never moves past it.
        if (
          draining.signal.aborted ||
          !await attempts(name, event, retry, delivery.stop.signal, held)
        ) return;
        inflight.get(name)!.delete(event.seq);
        advance(name);
      }).finally(() => lane.events.splice(lane.events.indexOf(delivery), 1));
      const tail = track(Promise.all([before, done]).then(() => {})).finally(() => {
        if (lane.tail === tail) lanes.delete(key);
      });
      lane.tail = tail;
    }
  }

  /** Its stop, once begun: closing again, or once it's lost, waits for the same one. */
  let stopped: Promise<void> | undefined;
  const clock = options.clock ?? systemClock;
  /** Cancels the next fence check (see `arm`). */
  let unarm: (() => void) | undefined;
  /**
   * Stops (see `Owner.close`). A lost owner stops at once and leaves the
   * store as it is: it saves no cursor and tells no worker kind anything
   * (the owner that took the store does both), and it moves its connections
   * off (Oxian's drain: each worker connects again, later, to whoever
   * answers then) rather than ending them.
   */
  const stop = (drain: number): Promise<void> =>
    stopped ??= (async () => {
      // What's running (deliveries, timer occurrences) gets a while to finish,
      // workers still there to serve it; nothing new starts.
      draining.abort();
      timers.close();
      unarm?.();
      unsweep?.();
      if (drain > 0 && pending && !lostWith) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          (async () => {
            while (pending) await drained.promise;
          })(),
          new Promise((resolve) => timer = setTimeout(resolve, drain)),
          // Lost while it waits: what's running can't commit anyway.
          losing.promise,
        ]);
        clearTimeout(timer);
      }
      // Workers still connected go with it: their kinds hear so while it still runs.
      if (!lostWith) {
        for (const [kind, id] of connected.all()) tell(registry.workers[kind]?.gone, id);
      }
      connected.clear();
      await Promise.all(telling);
      closing.abort();
      clearTimeout(flushing);
      // A browser's session is a stream that never ends on its own: end them, so the
      // shutdown's drain doesn't wait them out.
      browsers.close();
      rest.close();
      resumed.close();
      tickets.close();
      if (lostWith) {
        // Sent elsewhere, they come back when someone serves (until then, `fetch` answers 503).
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          Promise.allSettled([...linked.values()].map((id) => hypervisor.drain(id, "lost"))),
          new Promise((resolve) => timer = setTimeout(resolve, MOVE_MS)),
        ]);
        clearTimeout(timer);
      }
      await hypervisor.shutdown();
      // Processors' last positions are saved if they can be (a fenced owner can't): the store
      // closes either way, and a failure still reaches the caller.
      try {
        if (unsaved.size && !lostWith) await commit(async () => {});
      } finally {
        await store.close();
      }
    })();

  lose = (error) => {
    if (lostWith) return;
    const message = `${error.message} It held epoch ${epoch}, and stopped serving: every ` +
      "request gets 503 from now on.";
    lostWith = { error, lost: { epoch, message } };
    console.error(`pairz: ${message}`);
    losing.resolve(lostWith.lost);
    void stop(0).catch(() => {});
  };

  // Idle, it makes sure now and then that it still holds the store: see `fenceCheck`.
  const arm = () => {
    if (fenceCheck === false || stopped) return;
    unarm = clock.wake(clock.now() + fenceCheck, () => {
      unarm = undefined;
      void checkFence();
    });
  };
  const checkFence = async () => {
    if (stopped) return;
    // A commit since checked the fence itself. A check that fails otherwise (the database away
    // a moment) isn't a loss: the next one tries again.
    if (!committedSince) {
      await fenced(() => store.transaction(epoch, () => Promise.resolve())).catch(() => {});
    }
    committedSince = false;
    arm();
  };

  // Retention (retain.ts): at start, then every `retainSweep`, calls past their Action's `retain`
  // lose what they were given and answered. With no Action retained, nothing is armed.
  /** Cancels the next sweep (see `armSweep`). */
  let unsweep: (() => void) | undefined;
  /** Refused by a store that can't drop payloads: it's told once, and nothing sweeps again. */
  const cannotDrop = new Error("Transaction.dropPayloads");
  let sweeping = retaining.size > 0;
  const armSweep = (at: number) => {
    if (!sweeping || stopped) return;
    unsweep = clock.wake(at, () => {
      unsweep = undefined;
      // Armed again before it counts as done, so `idle()` returns with the next one set.
      void track(sweepNow().then(() => armSweep(clock.now() + sweepEvery)));
    });
  };
  /** One batch, a commit of its own; a result kept whole apart goes with its event's. */
  const dropBatch = (actions: string[], before: string, limit: number) =>
    commit(async (tx, seen) => {
      if (!tx.dropPayloads) throw cannotDrop;
      const { dropped, private: apart } = await tx.dropPayloads({ actions, before, limit });
      if (apart.length) {
        await performEach(
          tx,
          [{
            op: "delete",
            collection: RESULTS,
            filter: { _id: { $in: apart } },
            options: { many: true },
          }],
          {},
          seen,
        );
      }
      return dropped;
    });
  const sweepNow = async () => {
    try {
      // What the sweep finds calls by, made the first time (a long log's takes a while).
      await store.indexPayloads?.();
      await sweep(retaining, clock.now(), dropBatch, { signal: draining.signal });
    } catch (error) {
      // Stopping (lost, or closing): what's left waits for the next owner.
      if (stopped) return;
      if (error === cannotDrop) {
        sweeping = false;
        warn(
          "this store can't drop calls' payloads (Transaction.dropPayloads): `retain` is " +
            "ignored, and the record keeps them for good.",
        );
        return;
      }
      // The database away a moment: the next sweep goes on from where this one stopped.
      console.error(
        `pairz: dropping calls' payloads past their retain failed, and the next sweep tries ` +
          `again: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };

  // Upgrades first, each to completion, in order, before anything else runs: the transports
  // given aren't served yet (nothing returned the owner), so its own executor runs them. Each
  // one done is recorded; one failing stops the owner from opening.
  if (own) {
    upgrading = true;
    const id = `upgrades-${crypto.randomUUID()}`;
    const executor: Executor = createExecutor({
      features: options.features,
      transport: own,
      id,
      key: options.key,
      metrics,
      fetch: outside,
      ...(testMode ? { testMode: true } : {}),
    });
    // It's sent nothing more from the moment it goes: what's sent next waits for the others.
    const retire = async () => {
      await hypervisor.shutdownWorker(id).catch(() => {});
      await executor.stop().catch(() => {});
    };
    try {
      await executor.ready;
      for (const { action, call } of upgrades) {
        try {
          await begin(action, {}, call, true);
        } catch (error) {
          throw upgradeFailed(action, error);
        }
        await commit((tx) =>
          tx.replace(UPGRADES, { _id: action }, { at: new Date().toISOString() }, { upsert: true })
        );
      }
    } catch (error) {
      await retire();
      await stop(0).catch(() => {});
      throw error;
    } finally {
      upgrading = false;
    }
    await retire();
  }

  // Recover: resume every Processor from its durable cursor, then every timer.
  for (const [name, seq] of Object.entries(await store.positions())) saved.set(name, seq);
  // One that starts now and has no cursor yet starts at the log's end, saved before anything is
  // delivered: a restart resumes there, never at a later end. No position is past the end.
  const fresh = Object.keys(registry.processors).filter((name) =>
    registry.processors[name].start === "now" && !saved.has(name)
  );
  if (fresh.length) {
    let end = Math.max(0, ...saved.values());
    for (
      let batch = await store.events(end, 500);
      batch.length;
      batch = await store.events(end, 500)
    ) {
      end = batch.at(-1)!.seq;
    }
    for (const name of fresh) {
      saved.set(name, end);
      unsaved.set(name, end);
    }
    await commit(async () => {});
  }
  const from = Math.min(
    ...Object.keys(registry.processors).map((name) => saved.get(name) ?? 0),
  );
  if (Number.isFinite(from)) {
    recovering = true;
    for (let after = from;;) {
      const batch = await store.events(after, 500);
      if (!batch.length) break;
      for (const event of batch) route(event);
      after = batch.at(-1)!.seq;
    }
    recovering = false;
  }
  await timers.recover();
  arm();
  armSweep(clock.now());
  // Its indexes over what's there already, while it works: gone on with as an owner next starts, if
  // they fail or this one stops first.
  left?.rest().catch((error) => {
    if (draining.signal.aborted) return;
    warn(
      "making the store's indexes failed, so some reads are slower until the app starts again: " +
        (error instanceof Error ? error.message : String(error)),
    );
  });

  const api: Owner<string, string> = {
    maintenance: createMaintenance({
      // Its writes commit as the owner's do: fenced, and refused once the store is lost.
      store: {
        transaction: (owner, work, options) =>
          fenced(() => store.transaction(owner, work, options)),
        ...(store.inspect
          ? { inspect: (sql, params, options) => store.inspect!(sql, params, options) }
          : {}),
        blob: (id) => store.blob(id),
      },
      epoch,
      blobs: options.blobs,
      blobThreshold: options.blobThreshold,
      // SQL changed what nothing follows: forget what came from documents, then tell.
      wrote: (events) => {
        cache?.clear();
        kept?.clear();
        forgetPrices();
        committed([], events);
        observers.stale();
        void timers.wake();
      },
    }),
    workers: {
      async dispatch(kind, id, workload, body, options = {}) {
        alive();
        const def = registry.workers[kind];
        if (!def || !def.workloads.includes(workload)) {
          throw invalid(`No ${kind} work "${workload}"`);
        }
        const workerId = connected.workerOf(kind, String(id));
        if (!workerId) {
          throw Object.assign(new Error(`${kind} ${id} isn't connected`), { code: "offline" });
        }
        const input = body instanceof Uint8Array
          ? new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(body);
              controller.close();
            },
          })
          : body ?? new ReadableStream<Uint8Array>({ start: (controller) => controller.close() });
        const handle = await hypervisor.dispatch({
          workload,
          target: { workerId },
          body: input,
          ...(options.signal ? { signal: options.signal } : {}),
        });
        return { output: handle.output, done: handle.completed.then(() => {}) };
      },
    },
    async call(action, input, options = {}) {
      alive();
      const def = registry.actions[action];
      if (!def) throw unknown("action", action, Object.keys(registry.actions));
      const { actor } = options;
      // An actor calls only what lets them (an agent, for whom it works for too), and what their
      // scope lists (a key's).
      input = actionInput(def, input);
      if (
        actor && actor.kind !== "system" &&
        (!def.allow || !await allows(def.allow, actor, input, callerReads))
      ) {
        throw forbidden(`${actor.kind} ${actor.id} may not call "${action}".`);
      }
      if (actor && actor.kind !== "system" && !inScope(actor, "call", action)) {
        throw forbidden(`${actor.kind} ${actor.id} may not call "${action}": not in its scope.`);
      }
      const given = json(input);
      // What an Action is given goes on record as it is: it may hold no `$blob` key.
      refuseBlobKeys(given);
      const id = options.id ?? crypto.randomUUID();
      return begin(action, given, id, options.id !== undefined, undefined, actor) as never;
    },
    async render(name, item, options = {}) {
      alive();
      return await run({
        kind: "render",
        view: name,
        item: json(item),
        ...(options.viewer ? { viewer: options.viewer } : {}),
        ...(options.hints ? { hints: json(options.hints) } : {}),
      }) as never;
    },
    observe: (name, item, options) =>
      lostWith
        ? refusedView(lostWith.error)
        // Rendered here for an actor with a scope (a key), the View is one it lists.
        : options?.actor && options.actor.kind !== "system" &&
            !inScope(options.actor, "view", name)
        ? refusedView(
          forbidden(
            `${options.actor.kind} ${options.actor.id} may not see "${name}": not in its scope.`,
          ),
        )
        : observers.observe(name, item, options),
    emit,
    describe: () => described(registry),
    async query(name, params, options = {}) {
      alive();
      const dot = name.lastIndexOf(".");
      const [collection, query] = [name.slice(0, dot), name.slice(dot + 1)];
      if (!registry.collections[collection]?.queries?.[query]) {
        throw unknown("query", name, queriesOf(registry));
      }
      const { actor } = options;
      // An actor runs only what lets them, with params its `input` takes.
      if (actor && !await askable(actor, collection, query, params)) {
        throw forbidden(`${actor.kind} ${actor.id} may not run "${name}".`);
      }
      if (actor && actor.kind !== "system") paramsCheck(collection, query)?.(json(params ?? {}));
      return await run({
        kind: "query",
        collection,
        query,
        params: json(params),
        ...(options.actor ? { actor: options.actor } : {}),
      }) as never;
    },
    async bytes(collection, filter, field, options = {}) {
      alive();
      const op: ReadOp = {
        op: "findOne",
        collection,
        filter,
        options: { projection: { [field]: 1 } },
      };
      const { actor } = options;
      known(op, actor);
      // For someone, only what they'd read from outside: a collection a rule speaks for, in their
      // scope. Without one, the rules have nothing to narrow, and the read would be everyone's.
      if (actor && actor.kind !== "system") {
        if (collection.startsWith(SYSTEM)) {
          throw forbidden(`"${collection}" is the runtime's own: nobody outside reads it.`);
        }
        if (!await ruled(actor, collection, filter, "read", false)) {
          throw forbidden(`No rule lets ${actor.kind} ${actor.id} read "${collection}".`);
        }
      }
      const [read] = (await guard([op], actor)).ops as ReadOp[];
      const doc = await stored(store, read);
      const value = get(actor ? hidden(read, doc) : doc, field);
      if (typeof value === "string") {
        const data = new TextEncoder().encode(value);
        return { size: data.length, read: (start, end) => Promise.resolve(data.slice(start, end)) };
      }
      // The reference is the store's, as this read found it: nothing outside named it.
      if (!isBlobRef(value)) return null;
      const { $blob: id, size } = value;
      // Loaded once, at the first part asked for, and only then.
      let loading: Promise<Uint8Array> | undefined;
      const load = () =>
        loading ??= blobsOf(store)(id).then((blob) => {
          if (!blob) throw Object.assign(new Error(`Missing blob ${id}`), { code: "missing_blob" });
          return blob.data;
        });
      return { size, read: async (start, end) => (await load()).slice(start, end) };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    cancel: (target) => Promise.resolve(cancel(target)),
    disconnect: (actor) => disconnect(actor),
    // Nothing pending, and every observed View showing what that left.
    async idle() {
      do {
        await drained.promise;
        await observers.idle();
      } while (pending);
    },
    wake: () => timers.wake(),
    stats: () => ({
      roundTrips: store.roundTrips(),
      pending,
      jobs,
      calls,
      executors: ready.size,
      browsers: browsers.count(),
      hits: cache?.stats().hits ?? 0,
      misses: cache?.stats().misses ?? 0,
    }),
    hypervisor,
    // Its own handler, as made: a listener knows it's this runtime's (see `lostOf`).
    fetch: http.fetch,
    lost: losing.promise,
    close: (options = {}) => stop(options.drain ?? DRAIN_MS),
  };
  return api;
}

/** A plain object, or a refusal saying what `what` is. */
function objectOf(value: unknown, what: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw invalid(`${what} is an object.`);
  }
  return value as Record<string, unknown>;
}

/**
 * A write an outsider sent, as the op it is (only what each write says,
 * checked): an insert's documents, each with an `_id` (a new one when it
 * has none); an update with no operator sets the fields it gives (`$set`).
 */
function outsideWrite(given: unknown): Extract<WriteOp, { collection: string }> {
  const op = objectOf(given, "A write");
  const collection = op.collection;
  if (typeof collection !== "string" || !collection) throw invalid("A write names its collection.");
  const options = op.options === undefined ? {} : objectOf(op.options, "A write's options");
  const flag = (name: string) =>
    options[name] === undefined ? {} : { [name]: options[name] === true };
  const filter = () => (op.filter === undefined ? {} : objectOf(op.filter, "A filter")) as Filter;
  switch (op.op) {
    case "insert": {
      if (!Array.isArray(op.docs) || !op.docs.length) throw invalid("An insert gives documents.");
      return {
        op: "insert",
        collection,
        docs: op.docs.map((doc) => {
          const { _id, ...fields } = objectOf(doc, "A document");
          if (_id !== undefined && (typeof _id !== "string" || !_id)) {
            throw invalid("A document's _id is a string.");
          }
          return { ...fields, _id: (_id as string | undefined) ?? crypto.randomUUID() };
        }),
      };
    }
    case "update": {
      const update = objectOf(op.update, "An update");
      const operators = Object.keys(update).some((key) => key.startsWith("$"));
      return {
        op: "update",
        collection,
        filter: filter(),
        update: (operators ? update : { $set: update }) as Update,
        options: { ...flag("many"), ...flag("upsert") },
      };
    }
    case "replace": {
      const { _id: _, ...doc } = objectOf(op.doc, "A replacement");
      return { op: "replace", collection, filter: filter(), doc, options: flag("upsert") };
    }
    case "delete":
      return { op: "delete", collection, filter: filter(), options: flag("many") };
    default:
      throw invalid("A write is an insert, an update, a replace or a delete.");
  }
}

/**
 * The top-level fields a write may change, as a rule is told them (`changed`): an update's, those
 * its operators name (`$set: { "due.day": … }` names `due`), whether or not their values differ;
 * a replace's, every field (its schema's and the replacement's). None for other ops.
 */
function changedBy(op: StoreOp, schema: unknown): string[] | undefined {
  if (op.op !== "update" && op.op !== "replace") return undefined;
  const paths = op.op === "update"
    ? Object.values(op.update).flatMap((fields) => Object.keys(fields ?? {}))
    : [
      ...Object.keys((schema as { properties?: object } | undefined)?.properties ?? {}),
      ...Object.keys(op.doc),
    ];
  return [...new Set(paths.map((path) => path.split(".")[0]))].filter((f) => f !== "_id").sort();
}

/** Each warning once a process, however many runtimes start (tests start many). */
const warned = new Set<string>();
const warnOnce = (message: string) => {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(`pairz: ${message}`);
};

/** An observation that failed before it began: refused. */
function refusedView<R>(error: Error): Observation<R> {
  const failed = { status: "failed" as const, error };
  return {
    get: () => failed,
    subscribe: () => () => {},
    ready: Promise.resolve(failed),
    close: () => {},
  };
}

/**
 * When a dot path names no field of a schema (through properties; any key of an object with
 * `additionalProperties` or `patternProperties` is one), what its schema has instead, in words:
 * `its fields are name, total` or `the fields of "address" are city`.
 */
function absentField(schema: unknown, path: string): string | undefined {
  let node = schema as Record<string, unknown> | undefined;
  const keys = path.split(".");
  for (const [i, key] of keys.entries()) {
    const properties = (node?.properties ?? {}) as Record<string, unknown>;
    if (Object.hasOwn(properties, key)) {
      node = properties[key] as Record<string, unknown> | undefined;
      continue;
    }
    // Only an object that says its fields, and takes no others, tells a field it doesn't have.
    const open = ["additionalProperties", "patternProperties", "anyOf", "oneOf", "allOf", "$ref"]
      .some((k) => node?.[k] !== undefined && !(k === "additionalProperties" && node[k] === false));
    if (open || !node?.properties || typeof node.properties !== "object") return undefined;
    const of = i ? `the fields of "${keys.slice(0, i).join(".")}"` : "its fields";
    return `${of} are ${Object.keys(properties).join(", ")}`;
  }
  return undefined;
}

/** The scalar type a schema gives a dot path, if one. */
const scalarOf = (schema: unknown, path: string): ScalarType | undefined =>
  scalar(at(schema, path));

/** What an index holds a dot path as: a scalar of a type, or each value of a list of them. */
function indexedOf(schema: unknown, path: string): { type: ScalarType; list?: true } | undefined {
  const node = at(schema, path);
  const type = scalar(node);
  if (type) return { type };
  const item = typesOf(node).join() === "array" ? scalar(node?.items as Node) : undefined;
  return item && { type: item, list: true };
}

type Node = Record<string, unknown> | undefined;

/** The schema of a dot path (through properties, additionalProperties and a list's items, by place). */
function at(schema: unknown, path: string): Node {
  let node = schema as Node;
  for (const key of path.split(".")) {
    if (/^\d+$/.test(key) && typesOf(node).join() === "array") {
      node = node?.items as Node;
      continue;
    }
    const properties = node?.properties as Record<string, unknown> | undefined;
    const more = node?.additionalProperties;
    node = (properties?.[key] ?? (more && typeof more === "object" ? more : undefined)) as
      | Record<string, unknown>
      | undefined;
  }
  return node;
}

/** The types a schema allows, but null. */
const typesOf = (node: Node) => [node?.type].flat().filter((type) => type && type !== "null");

/** The one scalar type a schema allows, if that's what it does. */
function scalar(node: Node): ScalarType | undefined {
  const types = typesOf(node);
  if (types.length !== 1) return undefined;
  const [type] = types;
  return type === "string"
    ? "string"
    : type === "number" || type === "integer"
    ? "number"
    : type === "boolean"
    ? "boolean"
    : undefined;
}
