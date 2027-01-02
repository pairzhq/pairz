/**
 * Runtimes by id, each opened on its first use and closed once it's idle:
 * what an app serving many runtimes behind one address keeps (a directory's
 * orgs, see `@pairz/directory`). The app says how to open one
 * (`open(id)`: its store, its features; undefined when there's no such one),
 * and the pool does the rest:
 *
 * - `get(id)` opens it the first time, and hands the same one after (a
 *   failed opening is tried again on the next `get`);
 * - one with no browsers and nothing pending for `idleMs` since its last
 *   `get` (30 minutes unless said) closes, and opens again on its next use;
 * - `close(id)` closes one now (staff moving its rows), and `close()` all of
 *   them, for good. A `get` while one closes opens it again only once it has
 *   closed: two runtimes of one id never run at once, so its store has one
 *   writer;
 * - one that lost its store (`runtime.lost`: another process opened it) has
 *   stopped by itself, and stays, answering 503: `get` hands it as it is,
 *   and never counts as its use, so the sweep forgets it `idleMs` after it
 *   was lost, and the next `get` opens it again.
 *
 * A lost one isn't opened again at once because the process that took it
 * is most likely the one that should have it: a newer deploy's, as a
 * handover meant. Taking it straight back would fence that one, whose pool
 * would take it back in turn: two processes trading the org on every
 * request, each cutting the other's work, for as long as both are up. Kept
 * lost a while, requests that reach this process get a 503 and are sent
 * again (a webhook's provider, a browser reconnecting), and reach the owner
 * when they land on its process; the org trades hands at most once every
 * `idleMs`, and it's served here again if the other process went away (an
 * extra instance scaled down). Nothing exits the process: the other orgs it
 * serves are still its own. A host that runs one process for every org (one
 * instance, `max instances` 1 on Cloud Run) knows a loss means a second
 * process is up, and may stop this one in `open`:
 * `runtime.lost.then(() => process.exit(1))`.
 *
 * `fetch(request)` is the pool as the app's fetch handler: the unit the
 * request is for (`unitOf`, ways tried in order, see units.ts) gets it,
 * untouched, sockets included, with the base it came under; no unit, or one
 * `open` says isn't, is a 404. `fetch(request, unit)` sends it to a unit the
 * caller found itself (a directory, after its own checks). A way that throws
 * a `failure` is answered by its code (a suspended org's 403).
 *
 * Nobody looks at a blank tab while one opens: a page a browser navigates to
 * waits 2 seconds, then says it's opening and asks again by itself
 * (`opening`, a 503). It says why when it's the new release making what an
 * older one stored its own, which `open` passes on (`upgrading`). Anything
 * else, a call or a socket, waits for it.
 *
 * ```ts
 * const units = runtimes(
 *   async (id, upgrading) =>
 *     await createRuntime({
 *       store: await sqliteStore({ path: `.data/${id}.sqlite` }),
 *       features,
 *       upgrading,
 *     }),
 *   { unitOf: atPath("/s") },
 * );
 * Deno.serve(units.fetch);
 * ```
 */
import { refused } from "./fetch.ts";
import { navigating, openingPage } from "./opening.ts";
import type { Runtime } from "./runtime.ts";
import type { Actor } from "./store.ts";
import { findUnit, pooled, setUnit, type Unit, unitFrom, type UnitOf } from "./units.ts";

/** Runtimes by id, opened when first used and closed when idle. */
export type Runtimes = {
  /** The runtime of `id`, opened if it isn't; undefined when `open` says there's none. */
  get(id: string): Promise<Runtime | undefined>;
  /** The runtime of `id` if it's open now: never opens it (or counts as its use). */
  peek(id: string): Runtime | undefined;
  /**
   * Opens `id`, for a request about to ask it something. To a browser navigating, answers the page
   * that says it's opening (and asks again by itself) when that takes over 2 seconds; `name` says
   * what its reader may know it as. Nothing for anyone else, who waits, and once it's open.
   */
  opening(
    request: Request,
    id: string,
    name?: () => string | undefined | Promise<string | undefined>,
  ): Promise<Response | undefined>;
  /** Every runtime open now, by id. */
  entries(): [string, Runtime][];
  /**
   * Closes the runtime of `id` (each giving its running work `drain` ms, see
   * `Runtime.close`); without an id, every one, and the pool opens no more.
   */
  close(id?: string, options?: { drain?: number }): Promise<void>;
  /**
   * Answers a request with its unit's runtime, opened if it isn't: the unit
   * given, else the first `unitOf` finds. A 404 when there's none.
   */
  fetch(request: Request, unit?: Unit | string): Promise<Response>;
  /**
   * Ends an actor in every unit open now (`Runtime.disconnect`): their
   * sockets, tickets and streams, as at their sign-out from the app.
   */
  disconnect(actor: Actor): void;
};

/** How long a runtime nobody uses stays open, unless said: 30 minutes. */
const IDLE_MS = 30 * 60_000;
/** How long a page waits for one to open before it says so. */
const PAGE_MS = 2_000;

export function runtimes(
  open: (id: string, upgrading: () => void) => Promise<Runtime | undefined>,
  options: {
    idleMs?: number;
    /** Which unit a request is for: one way, or several tried in order (see units.ts). */
    unitOf?: UnitOf | readonly UnitOf[];
  } = {},
): Runtimes {
  const idleMs = options.idleMs ?? IDLE_MS;
  const ways = options.unitOf ?? [];
  if (!(typeof idleMs === "number" && idleMs > 0)) {
    throw new Error("runtimes: idleMs is a number of milliseconds over 0");
  }
  /** Each one opening or open, by id. */
  const cells = new Map<string, Promise<Runtime | undefined>>();
  /** Each one open now, and when it was last used (lost: when it was lost). */
  const live = new Map<string, { runtime: Runtime; last: number; lost?: true }>();
  /** Each one opening now that's being made what this release reads (`upgrading`). */
  const upgrading = new Set<string>();
  /** Each one closing, by id: a `get` waits for it before opening another. */
  const closing = new Map<string, Promise<void>>();
  let stopped = false;

  const closeOne = (id: string, drain?: { drain?: number }): Promise<void> => {
    const cell = cells.get(id);
    if (!cell) return closing.get(id) ?? Promise.resolve();
    cells.delete(id);
    // Closing, it's no longer anyone's to use.
    live.delete(id);
    const done = (async () => {
      const runtime = await cell.catch(() => undefined);
      await runtime?.close(drain).catch(() => {});
    })();
    closing.set(id, done);
    return done.finally(() => {
      if (closing.get(id) === done) closing.delete(id);
    });
  };

  // Closes what's idle: unused for `idleMs`, no browsers, nothing pending; or lost that long
  // ago. It never keeps the process alive by itself.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [id, { runtime, last, lost }] of live) {
      if (now - last <= idleMs) continue;
      const { browsers, pending } = runtime.stats();
      if (lost || (browsers === 0 && pending === 0)) void closeOne(id);
    }
  }, Math.max(10, Math.min(idleMs, 60_000)));
  (sweep as { unref?: () => void }).unref?.();

  const pool: Runtimes = {
    get(id) {
      if (stopped) return Promise.reject(new Error("runtimes: closed"));
      const kept = live.get(id);
      if (kept && !kept.lost) kept.last = Date.now();
      let cell = cells.get(id);
      if (!cell) {
        const made: Promise<Runtime | undefined> = (closing.get(id) ?? Promise.resolve())
          .then(() => open(id, () => void upgrading.add(id)))
          .finally(() => upgrading.delete(id))
          .then((runtime) => {
            // Closed while it opened: `close` closes it once it's here.
            if (cells.get(id) !== made) return runtime;
            if (runtime) {
              pooled.add(runtime.fetch);
              live.set(id, { runtime, last: Date.now() });
              // Lost, it's forgotten `idleMs` from now, however much it's asked for meanwhile.
              void runtime.lost.then(() => {
                const entry = live.get(id);
                if (entry?.runtime !== runtime) return;
                entry.lost = true;
                entry.last = Date.now();
              });
            } else cells.delete(id);
            return runtime;
          });
        cell = made;
        cells.set(id, cell);
        cell.catch(() => {
          if (cells.get(id) === made) cells.delete(id);
        });
      }
      return cell;
    },
    async opening(request, id, name) {
      if (!navigating(request) || live.has(id)) return undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<true>((resolve) => {
        timer = setTimeout(() => resolve(true), PAGE_MS);
      });
      // One that fails to open says so to what asks for it next.
      const waited = await Promise.race([pool.get(id).then(() => {}, () => {}), late]);
      clearTimeout(timer);
      if (!waited) return undefined;
      return openingPage(request, { name: await name?.(), upgrading: upgrading.has(id) });
    },
    peek: (id) => live.get(id)?.runtime,
    entries: () => [...live].map(([id, { runtime }]) => [id, runtime]),
    async close(id, drain) {
      if (id !== undefined) return await closeOne(id, drain);
      stopped = true;
      clearInterval(sweep);
      await Promise.all([...cells.keys()].map((one) => closeOne(one, drain)));
      await Promise.all([...closing.values()]);
    },
    disconnect(actor) {
      for (const { runtime } of live.values()) runtime.disconnect(actor);
    },
    fetch: (request, given) =>
      toUnit(request, given ?? ways, async (unit) => {
        const wait = await pool.opening(request, unit.id);
        if (wait) return wait;
        const runtime = await pool.get(unit.id);
        return runtime ? await runtime.fetch(setUnit(request, unit)) : undefined;
      }),
  };
  return pool;
}

/**
 * A router's work, whatever runs the units: the unit `unitOf` finds for
 * the request (or the unit given), and `send`'s answer for it. A 404 when
 * there's no unit, or `send` says there's none (undefined); what a way or
 * `send` throws, by its code (`failure`'s: a 403, a 404…; else a 500).
 * `runtimes(…).fetch` is it, with the pool's runtimes; `unitWorker` from
 * `pairz/workers`, with Durable Objects.
 */
export async function toUnit(
  request: Request,
  unitOf: Unit | string | UnitOf | readonly UnitOf[],
  send: (unit: Unit) => Promise<Response | undefined>,
): Promise<Response> {
  try {
    const unit = typeof unitOf === "function" || Array.isArray(unitOf)
      ? await findUnit(request, unitOf as UnitOf | readonly UnitOf[])
      : unitFrom(unitOf as Unit | string);
    const answer = unit && await send(unit);
    return answer ?? refused({ code: "not_found" }, "Not found");
  } catch (error) {
    return refused(error, "Couldn't reach it");
  }
}
