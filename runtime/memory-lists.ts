/**
 * Indexes that hold a list, in the memory store (see lists.ts): a collection's
 * documents by each value of the list, in the order of the index's other
 * fields. Only these are kept here: reading every document is quick enough
 * for the rest of what this store is for, and a page of a long list isn't.
 */
import type { ListRead } from "./lists.ts";
import { compare, compareBy, get, matches } from "./mongo.ts";
import type { Doc, Filter, FindOptions, IndexSpec } from "./store.ts";

/** A document under one value of its list; `gone` once it's stored otherwise. */
type Entry = { doc: Doc; place: number; gone?: true };

/** One value's entries: in order, but for the latest, which are put in place as it's next read. */
type Group = { sorted: Entry[]; late: Entry[]; gone: number };

/** So many late entries are put in one by one; more, sorted in together. */
const FEW = 32;

/** How many of `sorted`, from its start, this holds for. */
function boundary(sorted: Entry[], holds: (entry: Entry) => boolean): number {
  let [low, high] = [0, sorted.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (holds(sorted[middle])) low = middle + 1;
    else high = middle;
  }
  return low;
}

export type Entries = IndexSpec & {
  /** A document is stored so, at its place in its collection's order; none: it's gone. */
  put(id: string, doc: Doc | undefined, place: number): void;
  /** The documents a read through the index may find, whatever else it asks, in no order. */
  among(read: ListRead): Map<Doc, number>;
  /** A page of what a read finds there, when the index has the order it sorts by. */
  page(read: ListRead, filter: Filter, options: FindOptions): Doc[];
};

export function entriesOf(index: IndexSpec): Entries {
  const at = index.fields.findIndex((field) => field.list);
  const lead = index.fields.slice(0, at).map((field) => field.path);
  const rest = index.fields.slice(at + 1).map((field) => field.path);
  const order = compareBy(Object.fromEntries(rest.map((path) => [path, 1])));
  const before = (a: Entry, b: Entry) => order(a.doc, b.doc) || a.place - b.place;
  /** By the values that lead to one: those before the list, and the list's. */
  const groups = new Map<string, Group>();
  const byId = new Map<string, { entry: Entry; group: Group }[]>();

  const keysOf = (doc: Doc): string[] => {
    if (index.where && !matches(doc, index.where.filter)) return [];
    const list = get(doc, index.fields[at].path);
    const values = [list].flat().filter((value) =>
      (typeof value as string) === index.fields[at].type
    );
    return [...new Set(values)]
      .map((value) => JSON.stringify([...lead.map((path) => get(doc, path) ?? null), value]));
  };

  const tidy = (group: Group): Entry[] => {
    if (group.gone > group.sorted.length / 2 || group.late.length > FEW) {
      group.sorted = [...group.sorted, ...group.late].filter((e) => !e.gone).sort(before);
      group.gone = 0;
    } else {
      for (const entry of group.late) {
        if (entry.gone) group.gone--;
        else group.sorted.splice(boundary(group.sorted, (e) => before(e, entry) < 0), 0, entry);
      }
    }
    group.late = [];
    return group.sorted;
  };

  /** A read's groups, one for each of the values that lead to them. */
  const read = ({ keys }: ListRead): Entry[][] =>
    keys.slice(0, at + 1).reduce<unknown[][]>(
      (leads, values) => leads.flatMap((lead) => values.map((value) => [...lead, value])),
      [[]],
    ).flatMap((lead) => {
      const group = groups.get(JSON.stringify(lead));
      return group ? [tidy(group)] : [];
    });

  return {
    ...index,
    put(id, doc, place) {
      for (const { entry, group } of byId.get(id) ?? []) {
        entry.gone = true;
        // One that's written and never read lets go of what its documents were.
        if (++group.gone > FEW + (group.sorted.length + group.late.length) / 2) tidy(group);
      }
      byId.delete(id);
      const made = (doc ? keysOf(doc) : []).map((key) => {
        let group = groups.get(key);
        if (!group) groups.set(key, group = { sorted: [], late: [], gone: 0 });
        const entry: Entry = { doc: doc!, place };
        group.late.push(entry);
        return { entry, group };
      });
      if (made.length) byId.set(id, made);
    },
    among: (asked) =>
      new Map(
        read(asked).flatMap((entries) =>
          entries.flatMap((e) => e.gone ? [] : [[e.doc, e.place] as const])
        ),
      ),
    page(asked, filter, options) {
      const sort = compareBy(options.sort);
      const way = Object.values(options.sort!)[0];
      const wanted = (options.skip ?? 0) + options.limit!;
      if (!wanted) return [];
      // The fields between the list and the order are one value each: those stand together.
      const held = asked.keys.slice(at + 1).map(([value], i) => [rest[i], value] as const);
      const beside = ({ doc }: Entry) =>
        held.reduce((way, [path, value]) => way || compare(get(doc, path), value), 0);
      const found = new Map<Doc, number>();
      for (const entries of read(asked)) {
        const low = boundary(entries, (e) => beside(e) < 0);
        const high = boundary(entries, (e) => beside(e) <= 0);
        let last: Entry | undefined;
        let count = 0;
        for (let i = way === 1 ? low : high - 1; i >= low && i < high; i += way) {
          const entry = entries[i];
          // Past the page, those that tie with its last are still to be put in order.
          if (count >= wanted && sort(last!.doc, entry.doc)) break;
          if (entry.gone || !matches(entry.doc, filter)) continue;
          found.set(entry.doc, entry.place);
          last = entry;
          count++;
        }
      }
      return [...found].sort(([a, i], [b, j]) => sort(a, b) || i - j).slice(
        options.skip ?? 0,
        wanted,
      ).map(([doc]) => doc);
    },
  };
}
