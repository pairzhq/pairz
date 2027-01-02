/**
 * Reshapes (`Feature.reshapes`): how the documents older releases stored
 * become what this one reads, when only their shape changed (a field that
 * holds a list now, a collection's name). The owner makes each one this store
 * hasn't, in order, as it starts: after it claims the store and before its
 * upgrades (upgrades.ts), so neither code nor a schema ever meets the old shape.
 *
 * It isn't something anyone did, so nothing records it: no event, no
 * Processor hears of it, and a document's history stays as it was written. It
 * goes a page at a time, each its own commit that says how far it got
 * (`after`), so it's never held whole, no call's time bounds it, and an owner
 * stopped halfway goes on from there as it next starts. A new store (nothing
 * on its record) has nothing to reshape: they're recorded done.
 *
 * `back` undoes one, for going back to the release before (`unshape`): with
 * the app stopped, before the older release starts.
 */
import { UPGRADES } from "./upgrades.ts";
import type { Doc, Filter, Store, Transaction } from "./store.ts";

/** One collection's documents, made what this release reads. */
export type Reshape = {
  collection: string;
  /** The collection they move to, when its name changed: each goes as it's made, its `_id` the same. */
  to?: string;
  /** Those it concerns, when not all. */
  where?: Filter;
  /**
   * The document as it's stored now; undefined: it stays as it is. It only looks at the one
   * it's given, and answers the same for it again: given what it made, undefined.
   */
  doc(doc: Doc): Doc | undefined;
  /** The document as the release before stored it, for going back (`unshape`). */
  back?(doc: Doc): Doc | undefined;
};

/** How many documents a page reads and writes at once. */
const PAGE = 1_000;
/**
 * How many ids it finds at once. Finding them goes through the whole collection, and a page then
 * reads its own by key: found a page at a time, a collection ten times as large would take a
 * hundred times as long.
 */
const AHEAD = 100_000;

/** What the store keeps of one: how far it got (`after`), and when it was done (`at`). */
type Progress = { _id: string; at?: string; after?: string };

/**
 * Walks a collection's documents by id, a page at a time, each its own commit, writing what `make`
 * answers (undefined: it stays as it is). Nothing records it. Answers how many changed.
 */
export async function walk(
  store: Store,
  epoch: number,
  shape: { from: string; to?: string; where?: Filter; make(doc: Doc): Doc | undefined },
  /** Where it goes on from, and what each page's commit keeps of how far it got: nothing, it's done. */
  { after = "", kept }: { after?: string; kept?: (tx: Transaction, after?: string) => unknown } =
    {},
): Promise<number> {
  const { from, to = from, where, make } = shape;
  let changed = 0;
  for (;;) {
    const ids = (await store.aggregate(from, {
      match: where ? { $and: [where, { _id: { $gt: after } }] } : { _id: { $gt: after } },
      group: { key: { expr: "$_id" }, fields: [] },
      sort: { _id: 1 },
      limit: AHEAD,
    })).map((doc) => doc._id);
    if (!ids.length && kept) await store.transaction(epoch, async (tx) => void await kept(tx));
    for (let at = 0; at < ids.length; at += PAGE) {
      const some = ids.slice(at, at + PAGE);
      const page = await store.find(from, { _id: { $in: some } }, { sort: { _id: 1 } });
      const made = page.flatMap((doc) => {
        const now = make(doc) ?? (from === to ? undefined : doc);
        return now ? [{ ...now, _id: doc._id }] : [];
      });
      after = some.at(-1)!;
      if (!made.length && !kept) continue;
      await store.transaction(epoch, async (tx) => {
        if (from !== to) {
          await tx.insert(to, made, { ifAbsent: true });
          await tx.delete(from, { _id: { $in: made.map((doc) => doc._id) } }, { many: true });
        } else if (made.length) await tx.rewrite(to, made);
        await kept?.(tx, ids.length < AHEAD && at + PAGE >= ids.length ? undefined : after);
      });
      changed += made.length;
    }
    if (ids.length < AHEAD) return changed;
  }
}

/**
 * Makes each reshape this store hasn't, in order, and answers how many
 * documents each changed. In a store with nothing on its record, none:
 * they're recorded done. `started` is told when there are some to make.
 */
export async function reshape(
  store: Store,
  epoch: number,
  reshapes: Record<string, Reshape>,
  started?: () => void,
): Promise<Record<string, number>> {
  const names = Object.keys(reshapes);
  if (!names.length) return {};
  const known = new Map(
    (await store.find(UPGRADES, { _id: { $in: names } })).map((doc) => [doc._id, doc as Progress]),
  );
  const pending = names.filter((name) => !known.get(name)?.at);
  if (!pending.length) return {};
  const at = new Date().toISOString();
  if (!(await store.events(0, 1)).length) {
    await store.transaction(epoch, async (tx) => {
      await tx.insert(UPGRADES, pending.map((name) => ({ _id: name, at })), { ifAbsent: true });
    });
    return {};
  }
  started?.();
  const done: Record<string, number> = {};
  for (const name of pending) {
    const { collection, to = collection, where, doc } = reshapes[name];
    done[name] = await walk(store, epoch, { from: collection, to, where, make: doc }, {
      after: known.get(name)?.after,
      kept: (tx, after) =>
        tx.replace(
          UPGRADES,
          { _id: name },
          after === undefined ? { at: new Date().toISOString() } : { after },
          { upsert: true },
        ),
    });
  }
  return done;
}

/**
 * Undoes reshapes, the last first, for the release before this one to start
 * on the store again: each document as `back` makes it, and the reshape
 * forgotten, so it's made again when this release comes back. With the app
 * stopped. Answers how many documents each changed.
 */
export async function unshape(
  store: Store,
  epoch: number,
  reshapes: Record<string, Reshape>,
): Promise<Record<string, number>> {
  const undone: Record<string, number> = {};
  for (
    const [name, { collection, to = collection, where, back }] of Object.entries(reshapes).reverse()
  ) {
    if (!(await store.findOne(UPGRADES, { _id: name }))) continue;
    if (!back) throw new Error(`Reshape "${name}" can't be undone: it has no \`back\`.`);
    // What it's told apart by may be what it changed: every document is looked at.
    undone[name] = await walk(store, epoch, {
      from: to,
      to: collection,
      make: back,
      ...(where && to !== collection ? { where } : {}),
    });
    await store.transaction(epoch, async (tx) => {
      await tx.delete(UPGRADES, { _id: name });
    });
  }
  return undone;
}
