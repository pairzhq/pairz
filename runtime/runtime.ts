/**
 * A runtime is one owner and its executors, composed with Oxian. By default
 * they share this process over Oxian's in-process transport. The same owner
 * and executors run in separate processes over its WebSocket transport. It
 * answers HTTP as a fetch handler (`runtime.fetch`, see fetch.ts): features'
 * routes, `POST /connect` and its socket, `/oxian`.
 */
import { createExecutor } from "./executor.ts";
import { createOwner, type Owner, type Transport } from "./owner.ts";
import type { Blobs } from "./blobs.ts";
import type { BrowserLimits } from "./browsers.ts";
import type { Features } from "./define.ts";
import type { Store } from "./store.ts";
import type { Metrics } from "./metrics.ts";
import type { Clock } from "./schedules.ts";

export type Runtime = Owner;

export async function createRuntime(
  options: {
    store: Store;
    features: Features;
    /** Executors in this process (default 1). */
    executors?: number;
    /** More ways for executors to connect, for example Oxian's WebSocket transport. */
    transports?: Transport[];
    /** The key remote executors must present (a new one each start, unless said). */
    key?: string;
    /** Where large values live; by default, in the store itself. */
    blobs?: Blobs;
    /** Strings over this many bytes become blobs (default 16 KiB). */
    blobThreshold?: number;
    /** The owner's read cache size, or false to read the store every time. */
    cache?: { documents?: number; queries?: number } | false;
    /** Where the owner and these executors record metrics (`createMetrics`). */
    metrics?: Metrics;
    /** What timers run on: the system's by default, `manualClock` in tests. */
    clock?: Clock;
    /** What feature code (`ctx.fetch`) calls outside services with: the platform's, or a test's fake. */
    fetch?: typeof fetch;
    /**
     * How much browsers may hold, past the defaults (see browsers.ts): each
     * actor's sockets and tickets a minute, contacts' together, and a
     * `contactsPool()` shared with other runtimes on the same listener.
     */
    browsers?: BrowserLimits;
    /**
     * What's told of what looks wrong at startup (a schema that names no
     * fields…): each message, once a process, on the console by default;
     * `false` tells nothing.
     */
    warn?: ((message: string) => void) | false;
    /**
     * How often, in ms, an owner that hasn't committed lately makes sure it
     * still holds its store (5 000 by default), so an idle one finds out
     * another took it over (`runtime.lost`); `false` never checks, for a
     * store no other process can open.
     */
    fenceCheck?: number | false;
    /**
     * How long the record keeps what Actions' calls were given and
     * answered, for those that don't say (`ActionDef.retain`): a duration
     * ("30d", "12h", "90m") or ms, an hour at least. Without it, for good.
     * Past it, `input` and `result` go from their events, which stay.
     */
    retain?: string | number;
    /**
     * How often, in ms, the owner drops what's past `retain` (an hour by
     * default), on the `clock`: at start, then so often, a batch at a time.
     */
    retainSweep?: number;
    /**
     * Test mode, for a server an app's end-to-end tests drive on this
     * machine: it answers this machine's requests alone (anything else is
     * refused, 403), and lifts what keeps one person from asking too much:
     * tickets a minute (`browsers.tickets`), browsers at once
     * (`browsers.sockets`), and what features count (`ctx.testMode`: sign-in's
     * tries). It doesn't start where the app's `links` origin is public, and
     * `listen` and `serve` serve it on a loopback address only. It trusts
     * loopback: a proxy or a forwarder on this machine makes whoever it
     * passes on this machine's, so it's never for a machine that has one
     * passing outside traffic to the app.
     */
    testMode?: boolean;
    /**
     * Told when opening it will take longer: what an older release stored is
     * being made what this one reads (`reshapes`, `upgrades`). `runtimes`
     * and `serve` give one to what opens it, and say so on the page people wait at.
     */
    upgrading?: () => void;
  },
): Promise<Runtime> {
  const transport = {
    type: "in-process",
    config: { topic: `pairz.${crypto.randomUUID()}` },
  } as const;
  // Browsers and features' workers may connect to its socket, so everyone shows something: these
  // executors, the key.
  const key = options.key ?? crypto.randomUUID();
  const owner = await createOwner({
    store: options.store,
    features: options.features,
    transports: [transport, ...options.transports ?? []],
    key,
    ...(options.browsers ? { browsers: options.browsers } : {}),
    blobs: options.blobs,
    blobThreshold: options.blobThreshold,
    cache: options.cache,
    metrics: options.metrics,
    clock: options.clock,
    fetch: options.fetch,
    ...(options.warn !== undefined ? { warn: options.warn } : {}),
    ...(options.fenceCheck !== undefined ? { fenceCheck: options.fenceCheck } : {}),
    ...(options.retain !== undefined ? { retain: options.retain } : {}),
    ...(options.retainSweep !== undefined ? { retainSweep: options.retainSweep } : {}),
    ...(options.testMode ? { testMode: true } : {}),
    upgrading: options.upgrading,
  });
  const executors = Array.from(
    { length: options.executors ?? 1 },
    (_, i) =>
      createExecutor({
        features: options.features,
        transport,
        id: `executor-${i}`,
        metrics: options.metrics,
        fetch: options.fetch,
        key,
        ...(options.testMode ? { testMode: true } : {}),
      }),
  );
  await Promise.all(executors.map((executor) => executor.ready));
  let stopping: Promise<unknown> | undefined;
  const stop = () => stopping ??= Promise.all(executors.map((executor) => executor.stop()));
  // Lost, the owner stops by itself: so do these, at once (there's nothing left to run).
  void owner.lost.then(stop);
  return {
    ...owner,
    async close(options) {
      // The executors stop even when the owner's close fails (a fenced owner's last save):
      // left running, they'd keep the process alive.
      try {
        await owner.close(options);
      } finally {
        await stop();
      }
    },
  };
}
