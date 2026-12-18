/**
 * Retention: how long the record keeps what Actions' calls were given and
 * answered. By default, for good. An Action may say (`ActionDef.retain`),
 * and an app may say for the Actions that don't (`createRuntime`'s
 * `retain`). Past it, the owner's sweep drops `input` from each call's
 * `action.started` and `result` from its `action.completed`, and marks each
 * `dropped: true`. The events stay, with every other field: the action,
 * the input's hash, when, how long, the attempt, an `action.failed`'s
 * error. No event goes and no `seq` moves. A result kept whole apart (an
 * Action's private fields, `sys.results`) goes with its event's.
 *
 * The sweep runs on the owner's clock, at start and every so often (hourly
 * by default), a batch at a time, each its own commit. A SQL store finds
 * what to drop by an index that holds only what's left to drop, so a sweep
 * never reads the whole log.
 *
 * Retries read a call's outcome from the record: a call retried past its
 * time answers that it completed, with no result. So `retain` is an hour at
 * least, and should be well over the time a retry can take.
 *
 * Limits: a large value (a blob, over 16 KiB) is stored once and shared,
 * with the document holding the same value, so dropping the event's
 * reference frees nothing and blobs stay. Calls of an Action no longer
 * declared keep what they recorded.
 */
import { invalid } from "./errors.ts";
import { duration } from "./schedules.ts";
import type { ActionDef } from "./define.ts";

/** The shortest `retain`: retries need a call's outcome for minutes, so an hour is safe. */
export const RETAIN_MIN = 3_600_000;
/** How often the owner sweeps, unless told (ms). */
export const SWEEP_MS = 3_600_000;
/** The most events a batch drops the payloads of: one commit each. */
export const SWEEP_BATCH = 500;

/** A `retain` in ms, checked: a duration ("30d", "12h", "90m") or ms, an hour at least. */
export function retention(value: unknown, what: string): number {
  const ms = duration(value);
  if (!(ms >= RETAIN_MIN && Number.isFinite(ms))) {
    throw invalid(
      `${what}: retain is a duration of an hour or more ("30d", "12h", "90m", or ms), ` +
        "well over the time a retry can take",
    );
  }
  return ms;
}

/**
 * Recorded Actions' names, by how long the record keeps their calls'
 * payloads (ms): an Action's own `retain`, else `fallback` (the app's). One
 * kept for good (`retain: false`, or neither said) is in none.
 */
export function retained(
  actions: Record<string, ActionDef>,
  fallback?: number,
): Map<number, string[]> {
  const groups = new Map<number, string[]>();
  for (const [name, def] of Object.entries(actions)) {
    if (def.record === false || def.retain === false) continue;
    const ms = def.retain === undefined ? fallback : retention(def.retain, `Action "${name}"`);
    if (ms === undefined) continue;
    groups.set(ms, [...groups.get(ms) ?? [], name]);
  }
  return groups;
}

/**
 * One sweep at `now`: each group's calls recorded before their time, a
 * batch at a time (`drop` commits one, and answers how many events it
 * dropped), until a batch comes back short or `signal` stops it. Answers
 * how many events it dropped in all.
 */
export async function sweep(
  groups: Map<number, string[]>,
  now: number,
  drop: (actions: string[], before: string, limit: number) => Promise<number>,
  options: { batch?: number; signal?: AbortSignal } = {},
): Promise<number> {
  const batch = options.batch ?? SWEEP_BATCH;
  let dropped = 0;
  for (const [ms, actions] of groups) {
    const before = new Date(now - ms).toISOString();
    for (;;) {
      if (options.signal?.aborted) return dropped;
      const n = await drop(actions, before, batch);
      dropped += n;
      if (n < batch) break;
    }
  }
  return dropped;
}
