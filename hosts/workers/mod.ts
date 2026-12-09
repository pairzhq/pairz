/**
 * Pairz on Cloudflare Workers (`pairz/workers`): each unit's owner in a
 * Durable Object of its own, the Worker in front sending each request to
 * its unit's object, by the same `UnitOf` a `runtimes` pool goes by.
 *
 * ```ts
 * import { atPath } from "pairz";
 * import { unitObject, unitWorker } from "pairz/workers";
 * import { durableStore } from "pairz/stores/durable";
 * import { r2Blobs } from "pairz/blobs/r2";
 *
 * export const Units = unitObject<Env>(async ({ storage, env, secret }) => ({
 *   store: await durableStore(storage),
 *   blobs: r2Blobs(env.BLOBS),
 *   features: features({ links: { origin: env.ORIGIN, secret } }),
 * }));
 * export default unitWorker<Env>({ binding: "UNITS", unitOf: atPath("/s") });
 * ```
 *
 * - **The Worker** (`unitWorker`) finds the unit (`toUnit`: none is a 404)
 *   and hands the request, sockets included, to the object named by its id
 *   (`idFromName`), saying the unit, the base the request came under, and
 *   the client's address (`cf-connecting-ip`), in headers of its own that it
 *   sets on every request, whatever the client sent.
 * - **The object** (`unitObject`) runs the unit's runtime, made by `open`
 *   on its first request or alarm, with what it keeps in its storage: which
 *   unit it is, and a secret of its own (`secret`: for `links`). It takes
 *   the edge's forwarding headers off, as a listener would, the address
 *   they said kept as the request's (`setClientAddress`), and the base set
 *   (`setUnit`). No other process opens its storage (`fenceCheck: false`),
 *   and it never holds requests while the runtime starts
 *   (`blockConcurrencyWhile`, under which the store's first transaction
 *   would wait for it to end): they wait for the runtime instead.
 * - **Time** (`alarmClock`): the runtime's timers on `setTimeout` while the
 *   object is in memory, and its one alarm at the soonest, so an object
 *   evicted meanwhile starts again in time; while work is pending, an alarm
 *   a few seconds ahead too, so the object stays up until it's done.
 *
 * Sockets are accepted by the object and keep it in memory while they're
 * open: they don't hibernate (a browser's session lives in the runtime).
 * Durable Object classes must be classes, so `unitObject` makes one.
 */
import {
  type Clock,
  createRuntime,
  type Runtime,
  setClientAddress,
  setUnit,
  toUnit,
  type UnitOf,
} from "../../runtime/mod.ts";

/**
 * A Durable Object's storage (`ctx.storage`): what the object uses (its
 * key-values and its alarm), and what `durableStore` from
 * `pairz/stores/durable` does (its SQL and its transactions).
 */
export type DurableStorage = {
  sql: {
    exec(query: string, ...bindings: unknown[]): {
      toArray(): Record<string, unknown>[];
      one(): Record<string, unknown>;
    };
  };
  transaction<T>(closure: () => Promise<T>): Promise<T>;
  get<T = unknown>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  getAlarm(): Promise<number | null>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
};

/** A Durable Object's state, as workerd gives the class (`ctx`). */
export type DurableState<S extends DurableStorage = DurableStorage> = { storage: S };

/** A Durable Object namespace's binding, as the Worker uses it. */
export type DurableNamespace = {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
};

/** What a unit's runtime is made of: `createRuntime`'s options, but what the object sets. */
export type UnitApp = Omit<Parameters<typeof createRuntime>[0], "clock" | "fenceCheck">;

/** What `open` is given: the unit, the Worker's env, the object's storage, and its secret. */
export type UnitOpening<Env, S> = { id: string; env: Env; storage: S; secret: string };

/** Headers the Worker says the unit, its base and the client's address in. */
const UNIT = "x-pairz-unit";
const BASE = "x-pairz-unit-base";
const ADDRESS = "x-pairz-unit-address";
const OURS = [UNIT, BASE, ADDRESS];
/** What the edge adds to say it forwarded a request: the address is the request's own here. */
const FORWARDING =
  /^(?:forwarded|via|x-forwarded-.+|x-real-ip|true-client-ip|cf-connecting-ip|cf-connecting-ipv6|cf-ray)$/;

/** Where the object keeps which unit it is, and its secret. */
const KEPT_UNIT = "pairz:unit";
const KEPT_SECRET = "pairz:secret";

/** While work is pending, the alarm this far ahead keeps the object up. */
const KEEP_MS = 5_000;

/** The Worker: every request to its unit's object, by `unitOf` (none: 404). */
export function unitWorker<Env>(options: {
  /** The Durable Object namespace's binding, in `env` (`wrangler.jsonc`'s `durable_objects`). */
  binding: string;
  /** Which unit a request is for: one way, or several tried in order (as `runtimes` takes it). */
  unitOf: UnitOf | readonly UnitOf[];
}): { fetch(request: Request, env: Env): Promise<Response> } {
  return {
    fetch: (request, env) =>
      toUnit(request, options.unitOf, async (unit) => {
        const units = (env as Record<string, DurableNamespace | undefined>)[options.binding];
        if (!units) throw new Error(`unitWorker: env has no "${options.binding}" binding`);
        const headers = new Headers(request.headers);
        headers.set(UNIT, unit.id);
        headers.set(BASE, unit.base);
        const address = request.headers.get("cf-connecting-ip");
        if (address) headers.set(ADDRESS, address);
        else headers.delete(ADDRESS);
        return await units.get(units.idFromName(unit.id)).fetch(new Request(request, { headers }));
      }),
  };
}

/** A secret of 32 random bytes, in hex. */
const newSecret = () =>
  [...crypto.getRandomValues(new Uint8Array(32))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");

/**
 * The runtime's timers on a Durable Object: `setTimeout` while it's in
 * memory, and its alarm at the soonest wake, or `KEEP_MS` ahead while
 * `busy()` (work pending), whichever comes first. `arm()` sets it again.
 */
export function alarmClock(
  storage: Pick<DurableStorage, "setAlarm" | "deleteAlarm">,
  busy: () => boolean = () => false,
): Clock & { arm(): void } {
  const pending = new Map<number, number>();
  let next = 0;
  let armed: number | undefined;
  const arm = () => {
    const now = Date.now();
    const soonest = pending.size ? Math.min(...pending.values()) : undefined;
    const keep = busy() ? now + KEEP_MS : undefined;
    const at = soonest === undefined
      ? keep
      : keep === undefined
      ? soonest
      : Math.min(soonest, keep);
    // Busy, with an alarm already due before both: it'll do (a busy object sets it once, not per request).
    const due = armed !== undefined && armed > now && armed <= (at ?? Infinity);
    if (at === armed || (keep !== undefined && due)) return;
    armed = at;
    void (at === undefined ? storage.deleteAlarm() : storage.setAlarm(at)).catch(() => {});
  };
  return {
    now: () => Date.now(),
    wake(at, fire) {
      const id = ++next;
      // Long waits wake early and are armed again by the runtime, as systemClock's do.
      const timer = setTimeout(() => {
        pending.delete(id);
        fire();
        arm();
      }, Math.min(Math.max(0, at - Date.now()), 3_600_000));
      // Elsewhere (a test on Node), a timer doesn't keep the process alive: the alarm wakes the object.
      (timer as { unref?: () => void }).unref?.();
      pending.set(id, at);
      arm();
      return () => {
        clearTimeout(timer);
        pending.delete(id);
        arm();
      };
    },
    arm,
  };
}

/** A Durable Object class, as `unitObject` makes it. */
export type UnitObjectClass<Env, S extends DurableStorage> = new (
  state: DurableState<S>,
  env: Env,
) => {
  fetch(request: Request): Promise<Response>;
  alarm(): Promise<void>;
  /** Closes the unit's runtime, if it started: for tests (workerd never ends an object so). */
  close(): Promise<void>;
};

/**
 * The Durable Object class whose instances are units' owners: each runs its
 * unit's runtime, as `open` makes it (its store, features, blobs: everything
 * but the clock, which is the object's alarm).
 */
export function unitObject<Env, S extends DurableStorage = DurableStorage>(
  open: (unit: UnitOpening<Env, S>) => UnitApp | Promise<UnitApp>,
): UnitObjectClass<Env, S> {
  return class UnitObject {
    #state: DurableState<S>;
    #env: Env;
    /** The runtime as it's being made; and once made. */
    #runtime: Promise<Runtime> | undefined;
    #started: Runtime | undefined;
    /** Which unit it is, once its runtime started. */
    #id: string | undefined;
    #clock: ReturnType<typeof alarmClock>;

    constructor(state: DurableState<S>, env: Env) {
      this.#state = state;
      this.#env = env;
      // Busy: deliveries and timers' occurrences not yet done.
      this.#clock = alarmClock(state.storage, () => (this.#started?.stats().pending ?? 0) > 0);
    }

    /** The unit's runtime, made on the first request or alarm; made again if making it failed. */
    #start(said?: string): Promise<Runtime> {
      if (this.#runtime) return this.#runtime;
      const made = (async () => {
        const storage = this.#state.storage;
        const kept = await storage.get<string>(KEPT_UNIT);
        const id = said ?? kept;
        if (!id) throw new Error("pairz/workers: this object was never reached through unitWorker");
        if (id !== kept) await storage.put(KEPT_UNIT, id);
        this.#id = id;
        let secret = await storage.get<string>(KEPT_SECRET);
        if (!secret) await storage.put(KEPT_SECRET, secret = newSecret());
        const app = await open({ id, env: this.#env, storage, secret });
        const runtime = await createRuntime({ ...app, clock: this.#clock, fenceCheck: false });
        this.#started = runtime;
        return runtime;
      })();
      made.catch(() => {
        if (this.#runtime === made) this.#runtime = undefined;
      });
      return this.#runtime = made;
    }

    async fetch(request: Request): Promise<Response> {
      const runtime = await this.#start(request.headers.get(UNIT) ?? undefined);
      const base = request.headers.get(BASE) ?? "/";
      const address = request.headers.get(ADDRESS);
      const headers = new Headers();
      for (const [name, value] of request.headers) {
        if (!OURS.includes(name) && !FORWARDING.test(name)) headers.append(name, value);
      }
      const inner = setUnit(new Request(request, { headers }), { id: this.#id!, base });
      if (address) setClientAddress(inner, address);
      try {
        return await runtime.fetch(inner);
      } finally {
        this.#clock.arm();
      }
    }

    /** The alarm: the runtime, started again if the object was evicted, fires what's due, and finishes. */
    async alarm(): Promise<void> {
      const runtime = await this.#start();
      await runtime.wake();
      await runtime.idle();
      this.#clock.arm();
    }

    async close(): Promise<void> {
      const runtime = await this.#runtime?.catch(() => undefined);
      this.#runtime = undefined;
      this.#started = undefined;
      await runtime?.close();
    }
  };
}
