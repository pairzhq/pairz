/**
 * Actors stored before actors kept their facts (1.0.0-rc.100 and older), made
 * as actors are now (see actor.ts), as the owner starts: after it claims its
 * store, before any Processor or timer runs as one. Each start looks at what
 * was written since the last. It rewrites the record in place, for good: an
 * owner of before, rolled back to, reads actors made so wrongly.
 *
 * Before, an actor carried who acted before it whole (`via`, each step with
 * its own), and whom it worked for whole (`for`, past included), and every
 * rule found what it needed by walking them, each its own way and only so
 * far. Work that set off more work, round after round, doubled them, and the
 * record kept every one. Now an actor keeps who it came via and whom it works
 * for as they are, and the facts the rules read, worked out as it's made;
 * nothing reads a past. So each stored actor is made again from its own
 * steps, oldest first, as `acting` makes one: what it keeps of them is
 * bounded, and its facts are those its whole chain gives. Within the steps
 * the old rules read (`onBehalf` 5, `principalOf` 4), they answer as those
 * did; past them, the old rules missed what was further back, and these
 * don't (work done for someone deeper than 5 steps was taken for a person's
 * own, and now isn't). A chain 1.0.0-rc.100 cut short (8 steps of `via`, 6
 * of `for`'s) is made from what's left, which reaches past what those rules
 * read.
 *
 * Where actors are stored and come back:
 *
 * - **The record:** each event's `actor`. A Processor's delivery runs as it
 *   (unfinished deliveries after a restart, and every event for a Processor
 *   new to the app, which starts at the log's first), and a
 *   `processor.failed` event's `data.actor` is whom the failed delivery was
 *   for. Rewritten by the store (`Store.migrateActors`), a batch at a time: a
 *   log is long, and its largest actors were megabytes.
 * - **Timers** (`sys.timers`): a timer runs as the actor that set it.
 *
 * The runtime keeps an actor whole nowhere else: what a feature keeps of one
 * is its own to keep (ids, as Pairz's own features keep them), and browsers'
 * sessions live in memory, signed in again after a restart.
 *
 * Until an actor is migrated (`unmigrated`), the rules never take it for a
 * person's own work nor for nobody's: see actor.ts.
 */
import { behalfOf, kept, own, unmigrated } from "./actor.ts";
import { TIMERS } from "./schedules.ts";
import type { Actor, Store } from "./store.ts";

/** An object, as an actor's fields that hold one are read. */
const objectOf = (value: unknown): Actor | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Actor : undefined;

/**
 * `actor` made again as `acting` makes actors, from its oldest step: who it
 * came via and whom it works for kept as they are, and the facts their whole
 * chain gives. Undefined when it already is (`unmigrated` says which).
 */
export function migrated(actor: Actor): Actor | undefined {
  return unmigrated(actor) ? made(actor) : undefined;
}

/**
 * An actor made again from its own steps, as acting would have made it; one
 * made so, as it is. It looks as far along `for` as `unmigrated` does, so
 * what it makes never is.
 */
function made(actor: Actor): Actor {
  if (!unmigrated(actor)) return actor;
  const whom = objectOf(actor.for);
  const it: Actor = {
    ...own(actor),
    ...(whom ? { for: kept(made(whom)) } : "for" in actor ? { for: actor.for } : {}),
  };
  const before = objectOf(actor.via);
  if (!before) return it;
  // Made since, and only whom it works for wasn't: who it came via stays as it was kept.
  if ("behalf" in actor) return { ...it, via: before, behalf: actor.behalf };
  const from = made(before);
  return { ...it, via: kept(from), behalf: behalfOf(from) ?? null };
}

/** How many actors a page of timers rewrites at once. */
const PAGE = 200;

/**
 * Makes the store's actors of before as actors are now: the record's (by the
 * store, where it can) and the timers'. Run by the owner each time it claims
 * the store (`epoch`), before it resumes anything: the store looks only at
 * what was written since it last did (an owner of before, rolled back to,
 * may have written more). Answers how many it rewrote, how many it couldn't
 * (left as they were: they stay refused, `unmigrated`), and whether the
 * store left the record as it was (it can't rewrite it).
 */
export async function migrateActors(
  store: Store,
  epoch: number,
): Promise<{ events: number; timers: number; failed: number; unsupported: boolean }> {
  let failed = 0;
  // One actor that can't be made again never stops the owner from starting: it stays as it was.
  const rewrite = (actor: Actor) => {
    try {
      return migrated(actor);
    } catch {
      failed++;
      return undefined;
    }
  };
  const events = store.migrateActors ? await store.migrateActors(epoch, rewrite) : 0;
  let timers = 0;
  // A timer set before: one that came via someone without saying who works on their behalf, or
  // works for one (as `unmigrated` reads them; `migrated` says which are).
  const stale = {
    $or: [
      { "actor.via": { $exists: true }, "actor.behalf": { $exists: false } },
      { "actor.for.via": { $exists: true } },
      { "actor.for.for": { $exists: true } },
    ],
  };
  for (let after = "";;) {
    const page = await store.find(TIMERS, { ...stale, _id: { $gt: after } }, {
      sort: { _id: 1 },
      limit: PAGE,
      projection: { actor: 1 },
    });
    if (!page.length) break;
    const changes = page.flatMap((timer) => {
      const actor = objectOf(timer.actor);
      const now = actor && rewrite(actor);
      return now ? [{ _id: timer._id, actor: now }] : [];
    });
    if (changes.length) {
      await store.transaction(epoch, async (tx) => {
        for (const { _id, actor } of changes) {
          await tx.update(TIMERS, { _id }, { $set: { actor } });
        }
      });
      timers += changes.length;
    }
    after = page.at(-1)!._id;
  }
  return { events, timers, failed, unsupported: !store.migrateActors };
}
