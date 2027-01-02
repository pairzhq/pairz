/**
 * A workflow's columns: the ones a new workflow starts with, the ids new ones
 * take (from their names: `qa`, `qa-2`), finding one as people and agents
 * name it ("in review", `review`), and the stage of work a new one starts
 * with when nobody says it, from its name. Pure.
 */
import type { Column, Stage } from "../contract.ts";
import { invalid } from "./errors.ts";

/** What a new workflow starts with: the team's usual flow. */
export const DEFAULT_COLUMNS: readonly Column[] = [
  { id: "backlog", name: "Backlog", stage: "backlog" },
  { id: "todo", name: "To do", stage: "todo" },
  { id: "doing", name: "Doing", stage: "doing" },
  { id: "blocked", name: "Blocked", stage: "blocked" },
  { id: "review", name: "In review", stage: "review" },
  { id: "done", name: "Done", stage: "done" },
];

/** At most this many columns in a workflow. */
export const MOST_COLUMNS = 20;

/** Text as it's matched: any case, any accents, spaces and dashes alike. */
export const fold = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[\s_-]+/g, " ")
    .trim();

/**
 * An id from a name, free among `taken`: `qa`, then `qa-2`; from `otherwise` when the name has
 * nothing to make one of ("✨").
 */
export function idFrom(name: string, taken: Iterable<string>, otherwise: string): string {
  const used = new Set(taken);
  const base = fold(name).replace(/[^a-z0-9 ]+/g, "").trim().replace(/ +/g, "-").slice(0, 24) ||
    otherwise;
  for (let n = 1;; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!used.has(id)) return id;
  }
}

/** A new column's id. */
export const columnId = (name: string, taken: Iterable<string>) => idFrom(name, taken, "column");

/** The column `named` is: by its id, or its name in any case. */
export const columnOf = (columns: readonly Column[], named: string): Column | undefined =>
  columns.find((c) => c.id === named) ??
    columns.find((c) => fold(c.name) === fold(named)) ??
    columns.find((c) => fold(c.id) === fold(named));

/** What names say of a stage, in English and Portuguese, as `fold` writes them: the first that fits. */
const SAID: readonly [Stage, RegExp][] = [
  ["todo", /\b(not started|nao iniciad[oa]s?|a fazer)\b/],
  [
    "done",
    /\b(done|shipped|completed?|closed|finished|live|feit[oa]s?|concluid[oa]s?|pront[oa]s?)\b/,
  ],
  ["blocked", /\b(blocked|stuck|waiting|hold|paused|bloquead[oa]s?|aguardando|pausad[oa]s?)\b/],
  ["review", /\b(review|reviewing|qa|testing|test|verify|approval|revisao|testes?|aprovacao)\b/],
  ["doing", /\b(doing|progress|active|started|working|wip|fazendo|andamento)\b/],
  ["backlog", /\b(backlog|later|ideas?|someday|icebox|inbox|ideias?)\b/],
];

/** The stage a column stands for when nobody has said, from the first of `names` that tells: To do, else. */
export function stageFrom(...names: string[]): Stage {
  for (const name of names.map(fold)) {
    const stage = SAID.find(([, says]) => says.test(name))?.[0];
    if (stage) return stage;
  }
  return "todo";
}

/** The name of a column, a field or an option as it's kept: trimmed, there, and its own. */
export function named(name: string, others: { name: string }[], what: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw invalid(`Each ${what} needs a name.`);
  if (others.some((o) => fold(o.name) === fold(trimmed))) {
    throw invalid(`There's already ${what === "option" ? "an" : "a"} ${what} called “${trimmed}”.`);
  }
  return trimmed;
}

/** What changing a workflow's columns does: those it keeps, adds and removes. */
export type ColumnChange = { columns: Column[]; added: Column[]; removed: Column[] };

/**
 * A workflow's columns as given (`[{ id?, name, stage? }]`, in their new order; a
 * new workflow had none): known ids are kept (renamed, moved), with the stage
 * they have; the rest are new and get ids, and the stage their names suggest.
 * A stage that's given wins. Those left out are removed. Throws, in words, on
 * what can't be: no columns, too many, an empty name, or two with one name.
 */
export function changeColumns(
  was: readonly Column[],
  given: { id?: string; name: string; stage?: Stage }[],
): ColumnChange {
  if (!given.length) throw invalid("A workflow needs at least one column.");
  if (given.length > MOST_COLUMNS) throw invalid(`A workflow has at most ${MOST_COLUMNS} columns.`);
  const known = new Map(was.map((c) => [c.id, c]));
  const columns: Column[] = [];
  const added: Column[] = [];
  for (const { id, name, stage } of given) {
    const trimmed = named(name, columns, "column");
    const kept = id && !columns.some((c) => c.id === id) ? known.get(id) : undefined;
    if (kept) {
      columns.push({ id: kept.id, name: trimmed, stage: stage ?? kept.stage });
      continue;
    }
    const column = {
      id: columnId(trimmed, [...known.keys(), ...columns.map((c) => c.id)]),
      name: trimmed,
      stage: stage ?? stageFrom(trimmed),
    };
    columns.push(column);
    added.push(column);
  }
  const removed = was.filter((c) => !columns.some((kept) => kept.id === c.id));
  return { columns, added, removed };
}
