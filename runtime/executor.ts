/**
 * An executor runs feature code: Actions, Processor deliveries and queries. It
 * holds no store. Every storage call is an op sent to the owner, and live
 * frames ride the job's output back to it.
 */
import { createWorker, type WorkerOptions } from "@oxian/oxian-js";
import { collection, type Query, type Run } from "./collection.ts";
import type {
  ActionDef,
  Context,
  EmitOptions,
  Features,
  ReadContext,
  TransactionScope,
} from "./define.ts";
import { isRead, type Op, type Outcome, RESULTS, type TimerOp } from "./ops.ts";
import type { Scheduled, ScheduleOptions } from "./schedules.ts";
import {
  canonical,
  compile,
  described,
  events,
  fingerprintOf,
  invalid,
  json,
  merge,
  runAction,
  unknown,
  unprivate,
} from "./registry.ts";
import { presenter } from "./views.ts";
import { callId, callText, deliveryCaller, sameCall } from "./call-ids.ts";
import { refuseBlobKeys } from "./blobs.ts";
import {
  type Keeps,
  querying as queryingOver,
  reading as readingOver,
  type Recorder,
  type RunAs,
} from "./reads.ts";
import { type Metrics, noMetrics } from "./metrics.ts";
import type { Actor, Edge, Emitted, Event, UsageEntry } from "./store.ts";
import { actionInput } from "./action-input.ts";
import { acting, allows, deliveryActor, whereOf } from "./actor.ts";
import { forbidden } from "./errors.ts";
import { entryOf, JOB_USED } from "./use.ts";
import {
  decode,
  DISPATCH,
  encode,
  type Failure,
  failure,
  type Job,
  OP,
  OP_MS,
  type OpReply,
  type OpRequest,
  output,
  raise,
  RUN,
  type Running,
  STOP,
  WORK_MS,
} from "./wire.ts";

export type Executor = { ready: Promise<void>; stop(): Promise<void> };

type HostCaller = Parameters<WorkerOptions["workloads"][string]>[0]["callHost"];

/** Ops whose result the caller already knows, so a transaction can send them later. */
const UNANSWERED = new Set<Op["op"]>(["emit", "insert", "link", "unlink"]);

/** Ops that go on their own, and write nothing: nothing rides with them. */
const ALONE = new Set<Op["op"]>(["cancel", "disconnect"]);

/** What work stopped where it was fails with (see `Owner.cancel`). */
const cancelled = () => Object.assign(new Error("Cancelled"), { code: "cancelled" });

/**
 * All that a stopped job may still do: say how what it was doing ended, and what it had used; and
 * read, since what that costs is worked out from what's kept (an org's own price list).
 */
const isEnding = (request: OpRequest) =>
  "tx" in request ? request.end === "abort" : request.ops.every((op) =>
    isRead(op) ||
    op.op === "emit" && (op.event.type.startsWith("action.") || op.event.type === JOB_USED)
  );

/** Which work a job is, as its `job.used` event says it. */
const workOf = (job: Job): Record<string, unknown> => {
  switch (job.kind) {
    case "call":
      return { action: job.action };
    case "process":
      return { processor: job.processor };
    case "query":
      return { query: `${job.collection}.${job.query}` };
    case "render":
      return { view: job.view };
  }
};

/** An event code emits, with what it says it used, or gives back, on it (see `Context.use`). */
const emitted = (
  type: string,
  data: Record<string, unknown>,
  { id, usage }: EmitOptions,
  { cause, actor }: Who,
): Emitted => ({
  id,
  type,
  data,
  cause,
  ...(usage?.length ? { usage: usage.map((use) => entryOf(use, actor)) } : {}),
});

/** What one job's code can reach: the owner, its output and its cancellation. */
type Reach = {
  send(request: OpRequest): Promise<unknown>;
  /** Sends work on to a worker of a feature's kind, through the owner (see `Workers`). */
  dispatch(
    to: { kind: string; id: string; workload: string },
    input: unknown,
    signal: AbortSignal,
  ): ReturnType<HostCaller>;
  /** Appends to a records collection with the job's next write (see `Context.record`). */
  record: Recorder;
  /** Keeps what this code used, for the event that will carry it (see use.ts). */
  use(entry: UsageEntry): void;
  frame(channel: string, data: unknown): void;
  signal: AbortSignal;
  /** Whether it was stopped: what fails from then on was. */
  stopped(): boolean;
  /** This job may repeat earlier work: a retried call or delivery. */
  retry: boolean;
  /**
   * Counts, from 1, what's made under a key, in the order it's made: a
   * caller's calls of one Action with one input (`sameCall`), or its timers.
   */
  next(key: string): number;
};

/** For whom ops in a held transaction go: what their writes answer to, as whom, in whose code. */
type Who = { cause?: string; actor?: Actor; action?: string; outside?: true };

/** An op waiting to go in a held transaction, and for whom. */
type Sent = { op: Op; who: Who };

/** The owner's id and retry information when it dispatches a call. */
type Attempt = { id: string; attempt: number; after?: "failed" | "lost"; scheduled?: Scheduled };

/** An atomic Action asked for in a transaction, checked: its declaration and its input. */
type Asked = {
  name: string;
  def: ActionDef;
  input: unknown;
  /**
   * Its canonical `[name, input]` (`callText`): what its hash and its count are of. Only a
   * recorded call has one: an unrecorded one (a model's stream, with the whole conversation in
   * its input) is never made canonical.
   */
  text?: string;
};

/** A transaction a job holds open on the owner (see `holding`). */
type Held = {
  /** Sends an op (or, unanswered, queues it), for `who`. */
  run(op: Op, who: Who, options?: { unanswered?: boolean }): Promise<unknown>;
  /** Queues an op for the next request or the commit; throws once it's closed. */
  queue(op: Op, who: Who): void;
  /** Throws once it's closed: committed, rolled back, or ended under it. */
  ensure(): void;
  /** Runs work in it (an atomic Action, a transaction joining it): failing, it ends it. */
  join<R>(work: () => Promise<R>): Promise<R>;
  /** Hears what an event queued in it carries (`Emitted.usage`). */
  carry(usage: UsageEntry[]): void;
  /** What those carried, once it has rolled back: used all the same, for another event to carry. */
  dropped(): UsageEntry[];
  /** Does `work` once it commits; never, if it rolls back (ending browsers: `ctx.disconnect`). */
  after(work: () => Promise<unknown>): void;
  commit(): Promise<void>;
  abort(): Promise<void>;
};

/** The op that ends an actor's browsers (see `Context.disconnect`). */
const ending = (actor: Actor): Op => ({
  op: "disconnect",
  actor: {
    kind: actor.kind,
    id: actor.id,
    ...(typeof actor.key === "string" ? { key: actor.key } : {}),
  },
});

/** Whether ops for `a` and `b` may go in one request. */
const alike = (a: Who, b: Who) =>
  a === b ||
  (a.cause === b.cause && a.action === b.action && a.outside === b.outside &&
    canonical(a.actor ?? null) === canonical(b.actor ?? null));

/** Ops in order, in runs of the same `Who`: a request each. */
const byWho = (ops: Sent[]): { who: Who; ops: Op[] }[] => {
  const runs: { who: Who; ops: Op[] }[] = [];
  for (const { op, who } of ops) {
    const last = runs.at(-1);
    if (last && alike(last.who, who)) last.ops.push(op);
    else runs.push({ who, ops: [op] });
  }
  return runs;
};

/**
 * The event a call's attempt ends with, and what it used. It's named by the call and the attempt,
 * so one sent again (its answer lost) is the one already there.
 */
const ended = (
  call: string,
  type: "action.completed" | "action.failed",
  data: Record<string, unknown> & { attempt: number },
  usage: UsageEntry[],
): Emitted => ({
  id: `${call}:end:${data.attempt}`,
  type,
  data,
  cause: call,
  ...(usage.length ? { usage } : {}),
});

const reply = async (callHost: HostCaller, request: OpRequest) => {
  const call = await callHost({
    workload: OP,
    body: encode(request),
    deadlineAtMs: Date.now() + OP_MS,
  });
  const answer = await decode<OpReply>(call.output);
  await call.completed;
  if ("error" in answer) throw raise(answer.error);
  return answer.value;
};

export function createExecutor(
  options: {
    features: Features;
    transport: WorkerOptions["transport"];
    id?: string;
    capacity?: number;
    /** The owner's executor key, for remote transports. */
    key?: string;
    /** Where feature code (`ctx.metrics`) and this executor record metrics. */
    metrics?: Metrics;
    /** What feature code (`ctx.fetch`) calls outside services with (default: the platform's). */
    fetch?: typeof fetch;
    /** Its runtime runs in test mode: feature code sees `ctx.testMode`. */
    testMode?: boolean;
  },
): Executor {
  const registry = merge(options.features);
  const metrics = options.metrics ?? noMetrics;
  const outside = options.fetch ?? globalThis.fetch.bind(globalThis);
  const roundTrips = metrics.histogram("pairz.op.roundtrip", {
    unit: "ms",
    description: "Requests to the owner, as executors waited for them",
  });
  // Records are checked where they're made: a bad one never rides along with another write.
  const records = Object.fromEntries(
    Object.entries(registry.collections).filter(([, def]) => def.records).map(([name, def]) => [
      name,
      compile(def.schema, `record in "${name}"`),
    ]),
  );
  // What features emit is checked where it's emitted: declared, and as declared.
  const declared = events(registry);
  const inputs = Object.fromEntries(
    Object.entries(registry.actions).filter(([, def]) => def.input).map(([name, def]) => [
      name,
      compile(def.input, `action "${name}" input`),
    ]),
  );

  // Multi-op atomic work. Ops go to the owner in order, one call at a time.
  // Those with nothing to answer (emits, inserts, links, unlinks, and writes
  // with `w: 0`) wait for the next op or the commit, so they cost no call of
  // their own; a failing one fails that op or the commit. Work whose ops all
  // wait commits in one call, without holding a transaction open on the owner.
  const transaction = async <R>(
    job: Reach,
    work: (tx: TransactionScope) => Promise<R>,
    cause?: string,
    numbering = cause,
    actor?: Actor,
    action?: string,
  ): Promise<R> => {
    const opener: Who = {
      ...(cause ? { cause } : {}),
      ...(actor ? { actor } : {}),
      ...(action ? { action } : {}),
    };
    const held = holding(job, opener);
    try {
      const result = await work(scoped(job, held, opener, numbering));
      await held.commit();
      return result;
    } catch (error) {
      await held.abort();
      // What the atomic Actions it called used is this code's to answer for now.
      for (const entry of held.dropped()) job.use(entry);
      throw error;
    }
  };

  /**
   * A transaction this job holds. Each op goes for whoever made it (its
   * `Who`): the code that opened it, or an atomic Action it called. A run of
   * ops by the same one is one request, so each write answers to its own
   * Action's call, and what each sends is checked as its actor.
   */
  const holding = (job: Reach, opener: Who): Held => {
    const id = crypto.randomUUID();
    const queued: Sent[] = [];
    const later: (() => Promise<unknown>)[] = [];
    const carried: UsageEntry[] = [];
    let begun = false;
    let active = true;
    let chain: Promise<unknown> = Promise.resolve();
    const closed = () => invalid("The transaction is closed.");
    /** Sends ops, a request for each run of them by one `Who`; `end` goes with the last. */
    const send = async (ops: Sent[], end?: "commit") => {
      const runs = byWho(ops);
      if (!runs.length) runs.push({ who: opener, ops: [] });
      let value: unknown;
      for (const [i, { who, ops }] of runs.entries()) {
        const last = i === runs.length - 1;
        value = await job.send({ tx: id, ops, ...who, ...(end && last ? { end } : {}) });
      }
      return value;
    };
    const ensure = () => {
      if (!active) throw closed();
    };
    const abort = async () => {
      if (!active) return;
      active = false;
      queued.length = 0;
      later.length = 0;
      await chain;
      if (begun) await job.send({ tx: id, ops: [], end: "abort", ...opener }).catch(() => {});
    };
    return {
      run(op, who, options) {
        if (!active) return Promise.reject(closed());
        if (UNANSWERED.has(op.op) || options?.unanswered) {
          queued.push({ op, who });
          return Promise.resolve(undefined);
        }
        begun = true;
        const ops = [...queued.splice(0), { op, who }];
        const result = chain.then(() => send(ops));
        chain = result.catch(() => {});
        return result;
      },
      queue(op, who) {
        ensure();
        queued.push({ op, who });
      },
      ensure,
      carry(usage) {
        carried.push(...usage);
      },
      dropped: () => carried.splice(0),
      after(work) {
        ensure();
        later.push(work);
      },
      async join(work) {
        ensure();
        try {
          return await work();
        } catch (error) {
          // What it queued, or sent, can't be told from the rest: it all rolls back.
          await abort();
          throw error;
        }
      },
      async commit() {
        await chain;
        // Ended under it (an atomic Action failed): nothing commits.
        ensure();
        active = false;
        const rest = queued.splice(0);
        const runs = byWho(rest);
        if (begun || runs.length > 1) {
          begun = true;
          try {
            await send(rest, "commit");
          } catch (error) {
            // A later run may be refused before reaching the owner-held transaction.
            await job.send({ tx: id, ops: [], end: "abort", ...opener }).catch(() => {});
            throw error;
          }
        } else if (runs.length) await job.send({ ops: runs[0].ops, ...runs[0].who });
        // Committed: what waited for it. A failure here changes nothing committed.
        for (const work of later.splice(0)) await work().catch(() => {});
      },
      abort,
    };
  };

  /**
   * Checks a call's `allow` as its caller's actor: at once when the rule answers at once, else
   * a promise. A synchronous refusal throws before the call takes its number among identical
   * calls, as in rc.63, so a fallback making the same call (through a grant) takes the number
   * a retry finds. An asynchronous rule's call takes its number before waiting, so numbering
   * never hangs on timing; refused, it keeps it.
   */
  const admit = (
    { name, def, input }: Asked,
    actor: Actor | undefined,
    reads: (as: Actor) => ReadContext,
  ): void | Promise<void> => {
    if (!def.allow || !actor || actor.kind === "system") return;
    const check = (ok: boolean) => {
      if (!ok) throw forbidden(`${actor.kind} ${actor.id} may not call "${name}".`);
    };
    const ok = allows(def.allow, actor, input, reads);
    return typeof ok === "boolean" ? check(ok) : ok.then(check);
  };

  /**
   * What code acting as `who` does in a held transaction: the opener's
   * scope, or an atomic Action's. Its calls run one at a time, in the order
   * they're made; each takes its number among the caller's identical calls
   * as it's made, so calls made together number stably.
   */
  const scoped = (
    job: Reach,
    held: Held,
    who: Who,
    numbering: string | undefined,
  ): TransactionScope => {
    const run: Run = (op, options) => held.run(op, who, options);
    const runAs: RunAs = (as, action = who.action) => (op, options) =>
      held.run(op, { ...who, actor: as, action }, options);
    let turn: Promise<unknown> = Promise.resolve();
    return {
      db: {
        collection: (name) =>
          collection(
            name,
            run,
            querying(
              run,
              {
                record: (name, doc, origin) => job.record(name, doc, origin ?? who),
                use: job.use,
              },
              who.actor,
              runAs,
            ),
          ),
      },
      graph: {
        link: (from, type, to, data) =>
          run({ op: "link", edge: { from, type, to, data } }).then(() => {}),
        unlink: (from, type, to) => run({ op: "unlink", edge: { from, type, to } }).then(() => {}),
      },
      emit: (type, data = {}, options = {}) => {
        held.ensure();
        declared(type, data);
        held.queue({ op: "emit", event: emitted(type, json(data), options, who) }, who);
      },
      schedule: (action, input, when) => {
        held.ensure();
        const op = scheduling(job, numbering, action, input, when);
        held.queue(op, who);
        return op.timer;
      },
      unschedule: (timer) => held.queue({ op: "unschedule", timer }, who),
      call: <R>(action: string, input?: unknown): Promise<R> => {
        let asked: Asked;
        let admission: void | Promise<void>;
        let n = 0;
        try {
          held.ensure();
          asked = atomicOf(action, input);
          // Permission reads see the effects of earlier calls on this scope.
          const before = turn;
          admission = admit(
            asked,
            who.actor,
            (as) =>
              reading(
                (op) => before.then(() => held.run(op, { ...who, actor: as, outside: true })),
                job,
                as,
              ),
          );
          // Numbered once admitted, or before waiting on an asynchronous rule (see `admit`).
          if (asked.text !== undefined && numbering) {
            n = job.next(sameCall(numbering, asked.text));
          }
        } catch (error) {
          return Promise.reject(error);
        }
        const result = Promise.all([turn, admission]).then(() =>
          atomic<R>(job, held, asked, who, numbering, n)
        );
        turn = Promise.allSettled([turn, result]);
        return result;
      },
    };
  };

  /**
   * An atomic Action a transaction may call, checked before anything of it runs.
   * Its allow is checked on its turn, over reads in the transaction.
   */
  const atomicOf = (name: string, input: unknown): Asked => {
    const def = registry.actions[name];
    if (!def) throw unknown("action", name, Object.keys(registry.actions));
    if (!def.atomic && !def.transaction) {
      throw invalid(
        `"${name}" isn't atomic: a transaction calls only Actions declared \`atomic: true\` or \`transaction: true\`. ` +
          "Call it once the transaction has committed, or have it hear an event the transaction emits.",
      );
    }
    const normalized = json(actionInput(def, input));
    inputs[name]?.(normalized);
    refuseBlobKeys(normalized);
    return {
      name,
      def,
      input: normalized,
      ...(def.record === false ? {} : { text: callText(name, normalized) }),
    };
  };

  /**
   * Runs an atomic Action in a held transaction (`tx.call`), as `who`'s
   * actor, with a context bound to it (see `joined`). A recorded one's
   * `action.started` and `action.completed` go in the transaction, so they
   * commit with its writes, or not at all; its retry check is asked there.
   * Its failure ends the transaction, which rolls back, and is on record
   * apart, as a nested call's is: with all it used, and what the Actions
   * that rolled back with it did.
   */
  const atomic = async <R>(
    job: Reach,
    held: Held,
    { name, def, input, text }: Asked,
    who: Who,
    numbering: string | undefined,
    n: number,
    own?: { given?: Attempt },
  ): Promise<R> => {
    const { actor } = who;
    // Closed before its turn came (a call before it failed): it never ran.
    held.ensure();
    const run = (its: Who, count?: string) => {
      const ctx = joined(job, held, { ...its, action: name }, count, own?.given?.scheduled);
      return runAction<R>(
        registry,
        name,
        ctx,
        input,
        (actor, action) => held.run({ op: "elevate" }, { ...its, actor, action }),
      );
    };
    if (def.record === false) {
      const its: Who = { ...who, action: name };
      return await held.join(async () => {
        // Its calls are its caller's, under the caller's name (a Processor's, a branch's).
        const result = await run(its, numbering);
        if (own) await held.commit();
        return result;
      });
    }
    const inputHash = await fingerprintOf(text ?? callText(name, input));
    const id = own?.given?.id ??
      (numbering ? callId(numbering, name, n, inputHash) : crypto.randomUUID());
    let attempt = own?.given?.attempt ?? 1;
    let after = own?.given?.after;
    if (!own?.given && who.cause && job.retry) {
      const prior = await held.run({ op: "outcome", call: id }, who) as Outcome;
      if (prior.completed) {
        if (own) await held.commit();
        return prior.result as R;
      }
      attempt = prior.attempts + 1;
      if (prior.attempts) after = prior.lost ? "lost" : "failed";
    }
    // Its own: what it writes answers to its call.
    const its: Who = { cause: id, ...(actor ? { actor } : {}) };
    const hidden = def.private ?? [];
    const marks: Op[] = [{
      op: "emit",
      event: {
        id,
        type: "action.started",
        data: {
          action: name,
          input: unprivate(input ?? null, hidden),
          inputHash,
          startedAt: new Date().toISOString(),
          attempt,
        },
        cause: who.cause,
      },
    }];
    if (after) {
      marks.push({
        op: "emit",
        event: {
          id: `${id}:retry:${attempt}`,
          type: "action.retried",
          data: { action: name, attempt, after },
          cause: id,
        },
      });
    }
    const begun = performance.now();
    const elapsed = () => Math.round((performance.now() - begun) * 100) / 100;
    const outer = job;
    const used: UsageEntry[] = [];
    job = { ...job, use: (entry) => void used.push(entry) };
    job.frame("action", { type: "started", id, action: name, attempt });
    try {
      for (const mark of marks) held.queue(mark, its);
      const result = await run(its, id);
      const whole = json(result) ?? null;
      refuseBlobKeys(whole);
      const logged = unprivate(whole, hidden);
      const apart = logged !== whole && JSON.stringify(logged) !== JSON.stringify(whole);
      held.queue({
        op: "emit",
        event: ended(id, "action.completed", {
          action: name,
          result: logged,
          ms: elapsed(),
          attempt,
          ...(apart ? { private: true } : {}),
        }, [...used]),
      }, its);
      held.carry(used.splice(0));
      if (apart) {
        held.queue({
          op: "insert",
          collection: RESULTS,
          docs: [{ _id: id, result: whole }],
          ifAbsent: true,
        }, its);
      }
      if (own) await held.commit();
      return result;
    } catch (error) {
      await held.abort();
      const failed: Op = {
        op: "emit",
        event: ended(
          id,
          "action.failed",
          { action: name, error: failure(error), ms: elapsed(), attempt },
          [...held.dropped(), ...used],
        ),
      };
      await outer.send({ ops: [...marks, failed], cause: id, ...(actor ? { actor } : {}) })
        .catch(() => {});
      throw error;
    }
  };

  /**
   * An atomic Action's context in the transaction it was called into: its
   * reads see the transaction's writes and its writes are the transaction's,
   * its own `transaction` joins it (flattened), and it calls only atomic
   * Actions, in it too. What can't be rolled back, or waits on the world,
   * throws: streams, `fetch`, workers, cancelling. Ending browsers waits for
   * the commit.
   */
  const joined = (
    job: Reach,
    held: Held,
    who: Who,
    numbering: string | undefined,
    scheduled?: Scheduled,
  ): Context => {
    const { actor } = who;
    const record: Recorder = (name, doc, origin) => {
      if (!records[name]) throw invalid(`"${name}" is not a records collection`);
      const { _id, ...fields } = json(doc);
      records[name](fields);
      const id = typeof _id === "string" ? _id : crypto.randomUUID();
      held.queue({ op: "insert", collection: name, docs: [{ ...fields, _id: id }] }, {
        ...who,
        ...origin,
      });
      return id;
    };
    job = { ...job, record };
    const tx = scoped(job, held, who, numbering);
    const run: Run = (op, options) => held.run(op, who, options);
    // Reads as someone else, in the transaction, for an unrecorded Action a read calls (`ctx.as`).
    const runAs: RunAs = (as, action = who.action) => (op, options) =>
      held.run(op, { ...who, actor: as, action }, options);
    const refused = (what: string) => () => {
      throw invalid(
        `${what} isn't for an atomic Action: it does only what commits with its transaction`,
      );
    };
    const where = whereOf(actor);
    const ctx: Context = {
      db: tx.db,
      graph: { ...tx.graph, edges: (query) => run({ op: "edges", query }) as Promise<Edge[]> },
      emit: async (type, data, options) => tx.emit(type, data, options),
      transaction: (work) => held.join(() => work(tx)),
      stream: refused("ctx.stream"),
      call: (action, input) => tx.call(action, input),
      branch: (key) =>
        joined(job, held, who, `${numbering ?? crypto.randomUUID()}/${key}`, scheduled),
      ...(actor ? { actor } : {}),
      ...(where !== undefined ? { in: where } : {}),
      as: (other) => {
        const as = acting(actor, other);
        return joined(job, held, { ...who, ...(as ? { actor: as } : {}) }, numbering, scheduled);
      },
      schedule: async (action, input, when) => tx.schedule(action, input, when),
      unschedule: async (timer) => Number(await run({ op: "unschedule", timer })) > 0,
      cancel: refused("ctx.cancel"),
      // Browsers end once what ended who they were commits; none, if it rolls back.
      disconnect: (other) => {
        held.after(() => job.send({ ops: [ending(other)], ...who }));
        return Promise.resolve(0);
      },
      render: presenter(registry.views, () => reading(run, job, actor, runAs)),
      kept: (_key, work) => work(ctx),
      record: (name, doc) => job.record(name, doc),
      use: (use) => job.use(entryOf(use, actor)),
      metrics,
      fetch: refused("ctx.fetch"),
      ...(options.testMode ? { testMode: true } : {}),
      resources: registry.resources,
      adapters: registry.adapters,
      describe: () => described(registry),
      workers: { dispatch: refused("ctx.workers"), call: refused("ctx.workers") },
      ...(scheduled ? { scheduled } : {}),
      retry: job.retry,
      signal: job.signal,
    };
    return ctx;
  };

  /**
   * What feature code reaches. `cause` is what its writes answer to; nested
   * calls and timers are named under `numbering`, its caller (see
   * call-ids.ts): the cause, unless a branch or a Processor's delivery names
   * its own.
   */
  const context = (
    job: Reach,
    cause?: string,
    event?: Event,
    scheduled?: Scheduled,
    numbering = cause,
    actor?: Actor,
    /** The unrecorded Action whose code this is, running in its caller's job. */
    action?: string,
  ): Context => {
    const run: Run = (op) =>
      job.send({ ops: [op], cause, ...(actor ? { actor } : {}), ...(action ? { action } : {}) });
    // Reads as someone else, for an unrecorded Action a read calls (`ctx.as`).
    const runAs: RunAs = (as, callee = action) => (op) =>
      job.send({
        ops: [op],
        cause,
        ...(as ? { actor: as } : {}),
        ...(callee ? { action: callee } : {}),
      });
    const record: Recorder = (name, doc, origin) =>
      job.record(name, doc, { cause, ...(origin ?? { actor, action }) });
    const keeps: Keeps = { record, use: job.use };
    const ctx: Context = {
      db: { collection: (name) => collection(name, run, querying(run, keeps, actor, runAs)) },
      graph: {
        link: (from, type, to, data) =>
          run({ op: "link", edge: { from, type, to, data } }).then(() => {}),
        unlink: (from, type, to) => run({ op: "unlink", edge: { from, type, to } }).then(() => {}),
        edges: (query) => run({ op: "edges", query }) as Promise<Edge[]>,
      },
      emit: async (type, data = {}, options = {}) => {
        declared(type, data);
        await run({ op: "emit", event: emitted(type, data, options, { cause, actor }) });
      },
      transaction: (work) => transaction(job, work, cause, numbering, actor, action),
      stream: (channel) => ({ write: (data) => job.frame(channel, json(data)) }),
      call: (action, input) => call(job, action, input, cause, undefined, numbering, actor),
      branch: (key) =>
        context(
          job,
          cause,
          event,
          scheduled,
          `${numbering ?? crypto.randomUUID()}/${key}`,
          actor,
          action,
        ),
      ...(actor ? { actor } : {}),
      ...(whereOf(actor) !== undefined ? { in: whereOf(actor) } : {}),
      as: (other) => context(job, cause, event, scheduled, numbering, acting(actor, other), action),
      schedule: async (action, input, when) => {
        const op = scheduling(job, numbering, action, input, when);
        await run(op);
        return op.timer;
      },
      unschedule: async (timer) => Number(await run({ op: "unschedule", timer })) > 0,
      cancel: async (target) => Boolean(await run({ op: "cancel", ...target } as Op)),
      disconnect: async (actor) => Number(await run(ending(actor))),
      render: presenter(registry.views, () => reading(run, keeps, actor, runAs)),
      // Kept only in the owner, for its rules: here it's worked out each time.
      kept: (_key, work) => work(ctx),
      record: (name, doc) => record(name, doc),
      use: (use) => job.use(entryOf(use, actor)),
      metrics,
      fetch: outside,
      ...(options.testMode ? { testMode: true } : {}),
      resources: registry.resources,
      adapters: registry.adapters,
      describe: () => described(registry),
      workers: working(job),
      event,
      ...(scheduled ? { scheduled } : {}),
      retry: job.retry,
      signal: job.signal,
    };
    return ctx;
  };

  /** A job's workers: work sent on through the owner, stopped when the job is. */
  const working = (job: Reach): Context["workers"] => {
    const dispatch: Context["workers"]["dispatch"] = async (kind, id, workload, input, options) => {
      const signal = options?.signal ? AbortSignal.any([job.signal, options.signal]) : job.signal;
      const call = await job.dispatch({ kind, id, workload }, json(input ?? null), signal);
      // The owner says first whether the worker took it, then its output follows.
      const said = await call.metadata as { error?: Failure };
      if (said.error) {
        await call.output.cancel().catch(() => {});
        throw raise(said.error);
      }
      return { output: call.output, done: call.completed };
    };
    return {
      dispatch,
      call: async (kind, id, workload, input, options) => {
        const { output, done } = await dispatch(kind, id, workload, input, options);
        const value = await decode(output);
        await done;
        return value as never;
      },
    };
  };

  /**
   * A timer, checked here: its Action and input. Its id is the caller's, or
   * comes from the call setting it and its place among that call's timers, so
   * a retried call sets the same timers again rather than more of them.
   */
  const scheduling = (
    job: Reach,
    cause: string | undefined,
    action: string,
    input: unknown,
    when: ScheduleOptions,
  ): Extract<TimerOp, { op: "schedule" }> => {
    if (!registry.actions[action]) throw unknown("action", action, Object.keys(registry.actions));
    const normalized = json(actionInput(registry.actions[action], input));
    inputs[action]?.(normalized);
    const { id, ...rest } = json(when ?? {}) as ScheduleOptions;
    const timer = id ?? (cause ? `${cause}:timer.${job.next(`${cause}:timer`)}` : undefined);
    return {
      op: "schedule",
      timer: timer ?? crypto.randomUUID(),
      call: action,
      ...(normalized === undefined ? {} : { input: normalized }),
      when: rest,
    };
  };

  /**
   * Runs an action, recorded as `action.started` and then `action.completed` or
   * `action.failed`. Everything the action writes has `action.started` as its
   * cause. `started` costs no commit of its own: every write carries it until
   * one commits (the store keeps the first copy), so it lands in the action's
   * earliest commit, ahead of all its effects. With no writes, it commits with
   * the completion. The events carry the call's own start time and duration,
   * and the last one what it used: its own code, and the unrecorded Actions
   * it called, however it ended. A recorded one it called has an event of its
   * own for that.
   */
  const call = async <R>(
    job: Reach,
    name: string,
    input?: unknown,
    parent?: string,
    given?: Attempt,
    numbering = parent,
    actor?: Actor,
  ): Promise<R> => {
    const action = registry.actions[name];
    if (!action) throw unknown("action", name, Object.keys(registry.actions));
    const normalized = json(actionInput(action, input));
    inputs[name]?.(normalized);
    // An Action's input may hold no `$blob` key (see blobs.ts), as the owner checks outside calls'.
    refuseBlobKeys(normalized);
    // Code acting for someone calls what lets them, as they would from outside (an agent, for
    // whom it works for too); what has no `allow` is internal, code's to call. Going on where
    // they couldn't is a grant of the system's (`ctx.as`), on record as one.
    const asked: Asked = {
      name,
      def: action,
      input: normalized,
      ...(action.record === false ? {} : { text: callText(name, normalized) }),
    };
    const who: Who = { cause: parent, actor };
    const held = action.transaction ? holding(job, who) : undefined;
    const admission = admit(
      asked,
      actor,
      (as) =>
        reading(
          (op) =>
            held
              ? held.run(op, { ...who, actor: as, outside: true })
              : job.send({ ops: [op], actor: as, outside: true }),
          job,
          as,
        ),
    );
    // Its number among the caller's identical calls: taken once a synchronous rule lets it
    // through, or before waiting on an asynchronous one, so calls made at once number in the
    // order made. A synchronous refusal takes none (see `admit`).
    const n = !given && numbering && asked.text !== undefined
      ? job.next(sameCall(numbering, asked.text))
      : 0;
    if (held) {
      try {
        if (admission) await admission;
        return await atomic(
          job,
          held,
          asked,
          who,
          numbering,
          n,
          { given },
        );
      } catch (error) {
        await held.abort();
        throw error;
      }
    }
    if (admission) await admission;
    const checkGrant = (actor: Actor, action: string) =>
      job.send({ ops: [{ op: "elevate" }], actor, action });
    if (action.record === false) {
      // Its calls are its caller's, under the caller's name (a Processor's, a branch's).
      const ctx = context(job, parent, undefined, given?.scheduled, numbering, actor, name);
      return await runAction<R>(registry, name, ctx, normalized, checkGrant);
    }

    // A nested call's id names its caller, what it calls, its number among the caller's
    // identical calls and its input (see call-ids.ts): a retry finds it again wherever it's
    // made, and changed code makes a new call. It hashes the whole input, private fields
    // too, though the log never holds them.
    const inputHash = await fingerprintOf(asked.text ?? callText(name, normalized));
    const hidden = action.private ?? [];
    let { id, attempt, after } = given ?? {
      id: numbering ? callId(numbering, name, n, inputHash) : crypto.randomUUID(),
      attempt: 1,
      after: undefined,
    };
    if (!given && parent && job.retry) {
      // Asked as whom it works for: in someone's job, an op that names nobody is refused.
      const prior = await job.send({
        ops: [{ op: "outcome", call: id }],
        ...(actor ? { actor } : {}),
      }) as Outcome;
      if (prior.completed) return prior.result as R;
      attempt = prior.attempts + 1;
      if (prior.attempts) after = prior.lost ? "lost" : "failed";
    }
    // Stopped before it began: nothing that costs or reaches anyone starts after a stop.
    if (job.stopped()) throw cancelled();

    const begun = performance.now();
    // Marks the call's start (once per call) and, on a retry, this attempt.
    const marks: Op[] = [{
      op: "emit",
      event: {
        id,
        type: "action.started",
        data: {
          action: name,
          input: unprivate(normalized ?? null, hidden),
          inputHash,
          startedAt: new Date().toISOString(),
          attempt,
        },
        cause: parent,
      },
    }];
    if (after) {
      marks.push({
        op: "emit",
        event: {
          id: `${id}:retry:${attempt}`,
          type: "action.retried",
          data: { action: name, attempt, after },
          cause: id,
        },
      });
    }
    let pending = true;
    // Held transactions that already carry `started` in their first request.
    const carrying = new Set<string>();
    const used: UsageEntry[] = [];
    // What code left running says once the call has ended is its caller's.
    let over = false;
    const reach: Reach = {
      ...job,
      use: (entry) => over ? job.use(entry) : void used.push(entry),
      async send(request) {
        const tx = "tx" in request ? request.tx : undefined;
        const end = "end" in request ? request.end : undefined;
        // A cancel stops other work, a disconnect ends browsers: neither writes this call's.
        const writes = tx !== undefined ||
          request.ops.some((op) => !isRead(op) && op.op !== "cancel" && op.op !== "disconnect");
        const carry = pending && writes && (tx === undefined || !carrying.has(tx));
        if (carry && tx !== undefined) carrying.add(tx);
        try {
          const value = await job.send(
            carry ? { ...request, ops: [...marks, ...request.ops] } : request,
          );
          // Committed: a single write at once; a held transaction when it commits.
          if (tx === undefined ? carry : end === "commit" && carrying.has(tx)) pending = false;
          return value;
        } finally {
          if (tx !== undefined && end) carrying.delete(tx);
        }
      },
    };
    const elapsed = () => Math.round((performance.now() - begun) * 100) / 100;
    const finish = (
      type: "action.completed" | "action.failed",
      data: Record<string, unknown> & { attempt: number },
      more: Op[] = [],
    ) => {
      over = true;
      return reach.send({
        ops: [{ op: "emit", event: ended(id, type, data, used) }, ...more],
        cause: id,
        action: name,
        ...(actor ? { actor } : {}),
      });
    };

    job.frame("action", { type: "started", id, action: name, attempt });
    try {
      const ctx = context(reach, id, undefined, given?.scheduled, id, actor, name);
      // The call starts as its caller even when its first write is made as the grant.
      if (action.as) {
        await job.send({ ops: marks, cause: id, actor });
        pending = false;
      }
      const result = await runAction<R>(registry, name, ctx, normalized, checkGrant);
      // What it answers goes on record: one the owner would refuse fails the call, on record.
      const whole = json(result) ?? null;
      refuseBlobKeys(whole);
      // A result with private fields is logged without them, and kept whole apart
      // in the same commit, so a retry answers with all of it.
      const logged = unprivate(whole, hidden);
      const apart = logged !== whole && JSON.stringify(logged) !== JSON.stringify(whole);
      await finish(
        "action.completed",
        {
          action: name,
          result: logged,
          ms: elapsed(),
          attempt,
          ...(apart ? { private: true } : {}),
        },
        apart
          ? [{
            op: "insert",
            collection: RESULTS,
            docs: [{ _id: id, result: whole }],
            ifAbsent: true,
          }]
          : [],
      );
      return result;
    } catch (error) {
      const why = job.stopped() ? cancelled() : error;
      await finish("action.failed", { action: name, error: failure(why), ms: elapsed(), attempt })
        .catch(() => {});
      throw why;
    }
  };

  const reading = (
    run: Run,
    keeps: Keeps,
    actor?: Actor,
    runAs?: RunAs,
  ): ReadContext => readingOver(registry, run, keeps, metrics, outside, actor, undefined, runAs);
  const querying = (run: Run, keeps: Keeps, actor?: Actor, runAs?: RunAs): Query =>
    queryingOver(registry, run, keeps, metrics, outside, actor, runAs);
  /**
   * How a job's read reads as someone else, for an unrecorded Action it calls that acts as them
   * (`ctx.as`): as trusted code does, not as the caller's own read.
   */
  const readingAs = (job: Reach): RunAs => (actor, action) => (op) =>
    job.send({ ops: [op], actor, action });

  const execute = (job: Reach, request: Job): unknown => {
    switch (request.kind) {
      case "call":
        return call(
          job,
          request.action,
          request.input,
          undefined,
          {
            id: request.id,
            attempt: request.attempt,
            after: request.after,
            scheduled: request.scheduled,
          },
          undefined,
          request.actor,
        );
      case "process": {
        const processor = registry.processors[request.processor];
        if (!processor) throw invalid(`Unknown processor "${request.processor}"`);
        // A Processor runs as the actor of the event it handles, or as its own grant (`as`).
        // Its writes answer to the event; its calls and timers are named apart from other
        // Processors'.
        return processor.run(
          context(
            job,
            request.event.id,
            request.event,
            undefined,
            deliveryCaller(request.event.id, request.processor),
            deliveryActor(processor, request.event),
          ),
          request.event,
        );
      }
      case "query":
        // What a query reads goes out to its caller: private fields stay in.
        return querying(
          (op) =>
            job.send({
              ops: [op],
              ...(request.actor ? { actor: request.actor, outside: true } : {}),
            }),
          job,
          request.actor,
          readingAs(job),
        )(
          request.collection,
          request.query,
          request.params,
        );
      case "render":
        return presenter(
          registry.views,
          () =>
            reading(
              (op) =>
                job.send({
                  ops: [op],
                  ...(request.actor ? { actor: request.actor, outside: true } : {}),
                }),
              job,
              request.actor,
              readingAs(job),
            ),
        )(request.view, request.item, {
          ...(request.viewer ? { viewer: request.viewer } : {}),
          ...(request.hints ? { hints: request.hints } : {}),
        });
    }
  };

  // One attempt per process: reconnects keep it, so Oxian can fence a replaced process.
  const attempt = { attemptId: crypto.randomUUID(), epoch: Date.now() };
  const remote = options.transport.type !== "in-process";
  const workerId = options.id ?? `executor-${crypto.randomUUID()}`;
  // The jobs it's running, by the name it gave each: what stops one.
  const running = new Map<string, AbortController>();

  const worker = createWorker({
    // Over a remote transport, or wherever the owner admits others, it shows the key.
    ...(remote || options.key
      ? {
        activate: ({ workerId }: { workerId: string }) => ({ identity: { workerId, ...attempt } }),
        register: () => ({
          credential: { kind: "registration" as const, capability: options.key ?? "" },
          expiresAtMs: Date.now() + 60_000,
        }),
      }
      : {}),
    id: workerId,
    transport: options.transport,
    capacity: options.capacity ?? 256,
    // A call may last as long as work sent on to a worker does; a storage op says its own deadline.
    hostCalls: { maxConcurrent: 1_024, timeoutMs: WORK_MS },
    workloads: {
      [STOP]: async ({ input }) => {
        running.get(await decode<string>(input))?.abort(cancelled());
      },
      [RUN]: async ({ input, callHost, signal }) => {
        const request = await decode<Job>(input);
        const name = crypto.randomUUID();
        const stop = new AbortController();
        running.set(name, stop);
        const out = output();
        const counters = new Map<string, number>();
        // Records wait for the job's next write that commits on its own, and go
        // first in it; if it fails they wait again (an id kept twice is kept
        // once). What's left goes when the job ends.
        const pending: Sent[] = [];
        // So does what it used outside any recorded Action, on an event of its own: named as it's
        // made up, so one sent twice (its answer lost) is there once.
        const used: UsageEntry[] = [];
        let waiting: Op[] = [];
        const using = (): Op[] => {
          if (used.length) {
            waiting.push({
              op: "emit",
              event: {
                id: crypto.randomUUID(),
                type: JOB_USED,
                data: workOf(request),
                ...(request.kind === "process" ? { cause: request.event.id } : {}),
                usage: used.splice(0),
              },
            });
          }
          const ops = waiting;
          waiting = [];
          return ops;
        };
        const timed = async (body: OpRequest) => {
          const started = performance.now();
          try {
            return await reply(callHost, body);
          } finally {
            roundTrips.record(performance.now() - started, {
              kind: "tx" in body ? "transaction" : body.ops.every(isRead) ? "read" : "write",
            });
          }
        };
        const send = async (body: OpRequest) => {
          if (stop.signal.aborted && !isEnding(body)) throw cancelled();
          if (
            (!pending.length && !used.length && !waiting.length) || "tx" in body ||
            body.ops.every((op) => isRead(op) || ALONE.has(op.op))
          ) return timed(body);
          const carried = pending.splice(0);
          const uses = using();
          const whole: OpRequest = { ...body, ops: [...uses, ...body.ops] };
          try {
            const runs = byWho(carried);
            const last = runs.at(-1);
            const rides = last && alike(last.who, body) ? runs.pop()!.ops : [];
            for (const { ops, who } of runs) await timed({ ops, ...who });
            return await timed({ ...whole, ops: [...rides, ...whole.ops] });
          } catch (error) {
            // If a refused record kept the failure receipt from committing, write the receipt
            // on its own. Other actors' records may still be accepted under their own authority.
            if (body.ops.some((op) => op.op === "emit" && op.event.type === "action.failed")) {
              for (const { ops, who } of byWho(carried)) {
                await timed({ ops, ...who }).catch(() => {});
              }
              return timed(whole);
            }
            // Stable ids make replay of an already delivered group idempotent.
            pending.unshift(...carried);
            waiting.unshift(...uses);
            throw error;
          }
        };
        const own = request.kind === "process"
          ? deliveryActor(registry.processors[request.processor] ?? {}, request.event)
          : request.actor;
        const flush = async () => {
          let first: unknown;
          const uses = using().map((op): Sent => ({ op, who: { actor: own } }));
          for (const { ops, who } of byWho([...pending.splice(0), ...uses])) {
            try {
              await timed({ ops, ...who });
            } catch (error) {
              first ??= error;
            }
          }
          if (first !== undefined) throw first;
        };
        const job: Reach = {
          send,
          dispatch: (to, input, signal) =>
            callHost({ workload: DISPATCH, metadata: to, body: encode(input), signal }),
          record(collection, doc, who = { actor: own }) {
            const check = records[collection];
            if (!check) throw invalid(`"${collection}" is not a records collection`);
            const { _id, ...fields } = json(doc);
            check(fields);
            const id = typeof _id === "string" ? _id : crypto.randomUUID();
            const entry = { _id: id, ...fields };
            const last = pending.at(-1);
            if (
              last?.op.op === "insert" && last.op.collection === collection && alike(last.who, who)
            ) {
              last.op.docs.push(entry);
            } else {
              pending.push({ op: { op: "insert", collection, docs: [entry] }, who });
            }
            return id;
          },
          use: (entry) => void used.push(entry),
          frame: (channel, data) => out.write({ frame: { channel, data } }),
          signal: AbortSignal.any([signal, stop.signal]),
          stopped: () => stop.signal.aborted,
          retry: request.kind === "call"
            ? request.attempt > 1
            : request.kind === "process" && request.retry,
          next(cause) {
            const n = (counters.get(cause) ?? 0) + 1;
            counters.set(cause, n);
            return n;
          },
        };
        Promise.resolve().then(() => execute(job, request)).then(
          async (result) => {
            await flush();
            out.end({ result: json(result) });
          },
          async (error) => {
            await flush().catch(() => {});
            out.end({ error: failure(error) });
          },
        ).catch((error) => out.end({ error: failure(error) })).finally(() => running.delete(name));
        return { metadata: { worker: workerId, job: name } satisfies Running, body: out.readable };
      },
    },
  });

  return { ready: worker.ready.then(() => {}), stop: () => worker.stop().then(() => {}) };
}
