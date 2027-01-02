/**
 * Indexes on a field that holds a list (`indexes: [["in", "at"]]`, `in` a
 * list of strings), which keep an entry for each of its values, as MongoDB's
 * multikey indexes do. Here is how a read uses one, the same in every store:
 * which index, what it looks up there, and what it still asks of each
 * document. Each store keeps the entries its own way (stores/sql/shared/lists.ts,
 * memory.ts).
 *
 * An entry holds what the index's fields do, one value of the list in the
 * list's place. So a read that keeps the list to some values goes through
 * those values' entries alone, and when what follows them in the index is what it
 * sorts by, it stops as its page is full.
 */
import type { Filter, FindOptions, IndexSpec, ScalarType } from "./store.ts";

type Scalar = string | number | boolean;

/** What a filter asks, as conditions that must all hold, each on one field or a `$or` or `$nor`. */
type Clause = [key: string, condition: unknown];

/** How a read goes through an index that holds a list. */
export type ListRead<I extends IndexSpec = IndexSpec> = {
  index: I;
  /** What the index's first fields are, one of these each; the rest of them come in order. */
  keys: Scalar[][];
  /** Conditions an entry answers by itself, on the index's scalar fields. */
  entry: Filter;
  /** What only the document answers; none when it's empty. */
  rest: Filter;
  /** Whether each value's entries come in the order the read sorts by. */
  sorted: boolean;
};

const operators = (condition: unknown): condition is Record<string, unknown> =>
  condition !== null && typeof condition === "object" && !Array.isArray(condition) &&
  Object.keys(condition).some((key) => key.startsWith("$"));

/** A filter's conditions one by one: `$and`s undone, and a field's operators apart. */
const clauses = (filter: Filter): Clause[] =>
  Object.entries(filter).flatMap(([key, condition]): Clause[] =>
    key === "$and"
      ? (condition as Filter[]).flatMap(clauses)
      // A pattern and its options are one.
      : operators(condition) && !("$regex" in condition)
      ? Object.entries(condition).map(([op, arg]) => [key, { [op]: arg }])
      : [[key, condition]]
  );

const joined = (all: Clause[]): Filter =>
  all.length ? { $and: all.map(([key, condition]) => ({ [key]: condition })) } : {};

const fits = (type: ScalarType, value: unknown): value is Scalar =>
  (typeof value as string) === type;

/** The values of `type` a condition equals one of, when that's what it asks. */
function equal(condition: unknown, type: ScalarType): Scalar[] | undefined {
  const { $eq = condition, $in = [$eq] } = (operators(condition) ? condition : {}) as {
    $eq?: unknown;
    $in?: unknown;
  };
  return Array.isArray($in) && $in.every((value) => fits(type, value))
    ? [...new Set($in as Scalar[])]
    : undefined;
}

/** The fewest values one of these keeps `field` to, in each branch of a `$or` too, and which does. */
function kept(
  all: Clause[],
  field: string,
  type: ScalarType,
): { values: Scalar[]; by: Clause } | undefined {
  let best: { values: Scalar[]; by: Clause } | undefined;
  for (const clause of all) {
    const [key, condition] = clause;
    const values = key === field
      ? equal(condition, type)
      : key === "$or"
      ? (condition as Filter[]).reduce<Scalar[] | undefined>((found, branch) => {
        const more = found && kept(clauses(branch), field, type)?.values;
        return more && [...new Set([...found, ...more])];
      }, [])
      : undefined;
    if (values && (!best || values.length < best.values.length)) best = { values, by: clause };
  }
  return best;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Conditions an entry answers as the document would, of values its column holds. */
const ANSWERED = new Set(["$eq", "$ne", "$in", "$nin", "$gt", "$gte", "$lt", "$lte"]);
const answers = ([, condition]: Clause, type: ScalarType) => {
  const [op, arg] = operators(condition) ? Object.entries(condition)[0] : ["$eq", condition];
  return ANSWERED.has(op) && [arg].flat().every((value) => fits(type, value)) &&
    (op === "$in" || op === "$nin" || !Array.isArray(arg)) &&
    !(type === "boolean" && /^\$[gl]t/.test(op));
};

/**
 * What of an index a read could use: none, or how it reads there, and how
 * much it narrows (`weight`: its fields that are kept to some values, a yes
 * or no aside, which halves things at best).
 */
function reach<I extends IndexSpec>(
  index: I,
  all: Clause[],
  sort: FindOptions["sort"] = {},
): (ListRead<I> & { weight: number }) | undefined {
  const held = Object.entries(index.where?.filter ?? {});
  const has = ([key, condition]: Clause) =>
    held.some(([field, is]) => field === key && same(is, condition));
  if (!held.every(([field, is]) => all.some(([key, c]) => key === field && same(is, c)))) return;
  const keys: Scalar[][] = [];
  const used = new Set<Clause>();
  let weight = 0;
  let single = true;
  let list = false;
  for (const field of index.fields) {
    const found = kept(all, field.path, field.type);
    if (!found) break;
    keys.push(found.values);
    // A `$or` still asks more than the values it names.
    if (found.by[0] === field.path) used.add(found.by);
    if (field.type !== "boolean") weight++;
    if (field.list) list = true;
    else if (found.values.length !== 1) single = false;
  }
  if (!keys.length || index.fields.some((field) => field.list) !== list) return;
  const order = Object.entries(sort);
  const after = index.fields.slice(keys.length, keys.length + order.length);
  const scalars = new Map(
    index.fields.flatMap(({ path, type, list }) => list ? [] : [[path, type] as const]),
  );
  const left = all.filter((clause) => !used.has(clause) && !has(clause));
  const answered = left.filter((clause) =>
    scalars.has(clause[0]) && answers(clause, scalars.get(clause[0])!)
  );
  return {
    index,
    keys,
    weight,
    entry: joined(answered),
    rest: joined(left.filter((clause) => !answered.includes(clause))),
    sorted: single && order.length > 0 && after.length === order.length &&
      order.every(([path, way], i) => after[i].path === path && way === order[0][1]),
  };
}

/**
 * How a read goes through one of a collection's indexes that hold a list,
 * when that's the best way to what it finds: it keeps the list, and the
 * fields before it, to some values, and none of the collection's other
 * indexes, nor `_id`, narrows it as much.
 */
export function listRead<I extends IndexSpec>(
  lists: I[],
  others: IndexSpec[],
  filter: Filter = {},
  sort?: FindOptions["sort"],
): ListRead<I> | undefined {
  if (!lists.length) return;
  const all = clauses(filter);
  if (kept(all, "_id", "string")) return;
  const best = (specs: IndexSpec[]) =>
    specs.flatMap((spec) => reach(spec, all, sort) ?? []).sort((a, b) =>
      b.weight - a.weight || Number(b.sorted) - Number(a.sorted)
    )[0];
  const found = best(lists) as (ListRead<I> & { weight: number }) | undefined;
  if (!found?.weight) return;
  const rival = best(others);
  return !rival || found.weight > rival.weight ||
      (found.weight === rival.weight && found.sorted && !rival.sorted)
    ? found
    : undefined;
}
