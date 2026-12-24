/**
 * What was used, moved from the ledger's documents onto events, once per
 * store. Until 1.0.0-rc.119 each use was a document of the `usage`
 * collection, which the usage feature appended to; now it's an entry on the
 * event of the work that used it (`Event.usage`, see use.ts), and the
 * collection reads those. So each document becomes an event of its own,
 * `usage.moved`, with the date it had, and the documents go: nothing ever
 * reads both.
 *
 * It runs as the owner starts, after it claims its store and before anything
 * reads or hears events. All of it is one transaction: the documents read by
 * id, some at a time so memory holds only those, each written as an event,
 * what's written added up by day against what the store says it had, and only
 * then the documents and the totals made from them (`usageRollup`,
 * `usageClosed`: the next `usage.close` makes them again) deleted. A day that
 * differs undoes it all, and the owner doesn't start: the error names the
 * day, and every document is still there.
 *
 * **How amounts are compared.** The store adds up the documents, and this
 * adds up the entries it wrote, so neither what was read nor what was made of
 * it is taken on trust. Both add doubles, in another order, so their last
 * digits may differ: by no more than one rounding for each number added
 * (`n × 2^-52 × the sum of their sizes`). Any difference over that isn't
 * rounding, and is refused. For a day of 10,000 uses that come to $100 that is
 * two ten-billionths of a dollar, less than the smallest amount the ledger kept
 * (a millionth of a cent). How many there are is compared exactly.
 *
 * Old dates come after newer events in the log, whose order (`seq`) goes on
 * from its end. No Processor is given a moved event (see the owner's
 * `wants`), and those that had heard the whole log are said to have heard
 * these too, so nobody reads them back. A store with nothing to move pays for
 * one lookup. An older release rolled back to writes documents again: the
 * next start moves those, and only those.
 */
import { plan } from "./aggregate.ts";
import { failure } from "./errors.ts";
import type { Doc, Emitted, Store, Transaction, UsageEntry } from "./store.ts";
import { usageId } from "./usage-rows.ts";
import { MOVED } from "./use.ts";

/** The collection uses were documents of, and those of the totals made from them. */
const LEDGER = "usage";
const TOTALS = ["usageRollup", "usageClosed"];

/** How many documents are read, and written as events, at a time. */
const BATCH = 1_000;

/** What a day comes to; `sizes`, the amounts' without their signs, for what rounding can do. */
type Day = { uses: number; cost: number; price: number; sizes: number };

/** The id of the event a document becomes. */
const movedId = (id: string) => `usage:${id}`;

const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : 0;

/**
 * A document as the entry it becomes. One from before every use had a price
 * was charged its cost: said so now (`atCost`), rather than worked out by
 * whoever reads it. What an adjustment corrected is named as entries are.
 */
function entryOf(doc: Doc): { entry: UsageEntry; atCost: boolean } {
  const { _id: _, meter, adjusts, kind, ...rest } = doc;
  const rated = rest.rated as { price?: unknown } | undefined;
  const atCost = rest.price === undefined && kind !== "adjustment" && !rated?.price &&
    rest.cost !== undefined;
  return {
    entry: {
      ...rest,
      type: meter,
      ...(atCost ? { price: rest.cost, rated: { ...rated, price: "cost" } } : {}),
      ...(typeof adjusts === "string" ? { corrects: usageId(movedId(adjusts), 0) } : {}),
      ...(kind !== undefined && kind !== "adjustment" ? { kind } : {}),
    } as UsageEntry,
    atCost,
  };
}

const byTime = (a: Record<string, unknown>, b: Record<string, unknown>) => {
  const [x, y] = [String(a.at), String(b.at)];
  return x < y ? -1 : x > y ? 1 : 0;
};

/** The ledger's documents by id, the oldest use first. */
async function inOrder(tx: Transaction): Promise<string[]> {
  const uses = await tx.aggregate(
    LEDGER,
    plan([{ $group: { _id: { id: "$_id", at: "$at" } } }]),
  ) as unknown as { _id: { id: string; at?: unknown } }[];
  return uses.map(({ _id }) => _id).sort(byTime).map(({ id }) => id);
}

/** What the store says each day of the ledger comes to. */
async function daysOf(tx: Transaction): Promise<Map<string, Omit<Day, "sizes">>> {
  const days = await tx.aggregate(
    LEDGER,
    plan([{
      $group: {
        _id: { $substr: ["$at", 0, 10] },
        uses: { $count: {} },
        cost: { $sum: "$cost" },
        price: { $sum: "$price" },
      },
    }]),
  ) as unknown as (Omit<Day, "sizes"> & { _id: string })[];
  return new Map(days.map(({ _id, uses, cost, price }) => [_id, { uses, cost, price }]));
}

/** Refuses a day that isn't what it was, whichever side has it. */
function compare(had: Map<string, Omit<Day, "sizes">>, has: Map<string, Day>) {
  const none: Day = { uses: 0, cost: 0, price: 0, sizes: 0 };
  for (const day of [...new Set([...had.keys(), ...has.keys()])].sort()) {
    const [before, after] = [had.get(day) ?? none, has.get(day) ?? none];
    const rounding = after.uses * 2 ** -52 * after.sizes;
    if (
      before.uses === after.uses &&
      Math.abs(before.cost - after.cost) <= rounding &&
      Math.abs(before.price - after.price) <= rounding
    ) continue;
    const said = ({ uses, cost, price }: Omit<Day, "sizes">) =>
      `${uses} uses, cost ${cost}, price ${price}`;
    throw failure(
      "usage_mismatch",
      `Moving what was used onto events: ${day} doesn't add up to what it was ` +
        `(${said(before)}; moved, ${said(after)}). Nothing was changed, and the app doesn't start.`,
    );
  }
}

/** Moves the ledger's documents onto events, and answers how many there were. */
export async function moveUsage(store: Store, epoch: number): Promise<number> {
  if (!await store.findOne(LEDGER)) return 0;
  const started = performance.now();
  const { result: { moved, first, last } } = await store.transaction(epoch, async (tx) => {
    const ids = await inOrder(tx);
    const has = new Map<string, Day>();
    let [first, last] = [0, 0];
    for (let i = 0; i < ids.length; i += BATCH) {
      const docs = await tx.find(LEDGER, { _id: { $in: ids.slice(i, i + BATCH) } });
      const events = docs.sort(byTime).map((doc): Emitted => {
        const { entry, atCost } = entryOf(doc);
        const day = String(entry.at).slice(0, 10);
        const sum = has.get(day) ?? { uses: 0, cost: 0, price: 0, sizes: 0 };
        const cost = number(entry.cost);
        // The store has no price to add up for one charged at its cost.
        const price = atCost ? 0 : number(entry.price);
        sum.uses++;
        sum.cost += cost;
        sum.price += price;
        sum.sizes += Math.abs(cost) + Math.abs(price);
        has.set(day, sum);
        return { id: movedId(doc._id), type: MOVED, data: {}, usage: [entry], at: entry.at };
      });
      const added = await tx.append(events);
      first ||= added[0]?.seq ?? 0;
      last = added.at(-1)?.seq ?? last;
    }
    compare(await daysOf(tx), has);
    for (const collection of [LEDGER, ...TOTALS]) await tx.clear(collection);
    return { moved: ids.length, first, last };
  });
  if (last) await heard(store, epoch, first, last);
  console.info(
    `pairz: moved ${moved} uses onto events in ${Math.round(performance.now() - started)} ms.`,
  );
  return moved;
}

/**
 * Processors that had finished with the log up to the moved events have
 * finished with those too: no start reads them back to find nobody wants
 * them. Should this not happen (a crash in between), one does, once.
 */
async function heard(store: Store, epoch: number, first: number, last: number) {
  const done = Object.entries(await store.positions()).filter(([, seq]) => seq === first - 1);
  if (!done.length) return;
  await store.transaction(epoch, () => Promise.resolve(), {
    positions: Object.fromEntries(done.map(([name]) => [name, last])),
  });
}
