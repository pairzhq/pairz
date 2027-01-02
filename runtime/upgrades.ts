/**
 * Upgrades (`Feature.upgrades`): Actions that bring what older releases
 * stored to what this one reads. The owner runs each one this store hasn't
 * done, in order, to completion, as it starts: after it claims the store and
 * makes its actors as they are now (actor-migration.ts), and before any
 * Processor delivery, timer or request, so nothing reads or writes what's
 * half upgraded. What they commit reaches Processors and timers once they're
 * all done, from the store, as anything written before the start does.
 *
 * Each one done is a document in `sys.upgrades`, its id the Action's, so it
 * runs once per store. A new store (nothing on its record) has nothing an
 * older release wrote: its upgrades are recorded done without running. One
 * that fails stops the owner from opening: it runs again, as the same call,
 * when the owner next starts.
 *
 * One undone, for going back to the release before (`undoUpgrade`, by what puts its documents
 * back), runs again, as another call, when this release comes back.
 */
import type { Store } from "./store.ts";

/** Upgrades done, by Action: `{ _id, at }`; `{ _id, undone }`, one undone since. */
export const UPGRADES = "sys.upgrades";

/** An upgrade to run. Its call is the same each start, so one that completed answers from the record. */
export type Upgrade = { action: string; call: string };

/**
 * Of `upgrades`, those this store hasn't done, in order. In a store with
 * nothing on its record, none: they're recorded done.
 */
export async function pendingUpgrades(
  store: Store,
  epoch: number,
  upgrades: string[],
): Promise<Upgrade[]> {
  if (!upgrades.length) return [];
  const known = new Map(
    (await store.find(UPGRADES, { _id: { $in: upgrades } })).map((doc) => [doc._id, doc]),
  );
  const pending = upgrades.filter((name) => !known.get(name)?.at);
  if (!pending.length || (await store.events(0, 1)).length) {
    return pending.map((action) => {
      const undone = known.get(action)?.undone;
      return { action, call: `upgrade:${action}${undone ? `:${undone}` : ""}` };
    });
  }
  const at = new Date().toISOString();
  await store.transaction(epoch, async (tx) => {
    await tx.insert(UPGRADES, pending.map((name) => ({ _id: name, at })), { ifAbsent: true });
  });
  return [];
}

/** Says an upgrade is undone: its documents are as the release before kept them. */
export async function undoUpgrade(store: Store, epoch: number, action: string): Promise<void> {
  await store.transaction(epoch, async (tx) => {
    const undone = new Date().toISOString();
    await tx.replace(UPGRADES, { _id: action }, { undone }, { upsert: true });
  });
}

/** Why an owner didn't open: the upgrade that failed, and its error (its `cause`). */
export function upgradeFailed(action: string, error: unknown): Error {
  const said = error instanceof Error ? error.message : String(error);
  return Object.assign(
    new Error(
      `Upgrade "${action}" failed, so the owner didn't open: ${said}. Nothing else ran. ` +
        "It runs again as the owner next starts.",
      { cause: error },
    ),
    { code: "upgrade_failed" },
  );
}
