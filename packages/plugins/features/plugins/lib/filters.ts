/**
 * A plugin's filters over events (a routine's `schedule.where`, a price's
 * `where` and `use`), looked at before they're saved: whether they use only
 * what the stores' filters have, and what they say about the plugin's own
 * workflows: which one they're tied to, and the columns and fields they name.
 */
import { checkFilter } from "pairz";
import type { WorkflowSaid } from "./manifest.ts";
import { idsOf } from "./ids.ts";
import { filled, type Names } from "./names.ts";

export type Filter = Record<string, unknown>;
type Tell = (at: string, message: string) => void;

const object = (value: unknown): value is Filter =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Each condition a filter has, with its path; inside `$or` and `$nor` too, unless only what `always` holds. */
function conditions(filter: unknown, always = false): [path: string, condition: unknown][] {
  if (!object(filter)) return [];
  return Object.entries(filter).flatMap(([key, value]): [string, unknown][] => {
    if (key === "$and" || (!always && (key === "$or" || key === "$nor"))) {
      return Array.isArray(value) ? value.flatMap((one) => conditions(one, always)) : [];
    }
    return key.startsWith("$") ? [] : [[key, value]];
  });
}

/** The values a condition names: itself, its `$eq`, `$ne`, or those of its `$in`, `$nin`. */
const valuesOf = (condition: unknown): unknown[] =>
  object(condition)
    ? ["$eq", "$ne", "$in", "$nin"].flatMap((op) => condition[op] ?? [])
    : [condition];

/** The values a field has to be one of for a filter to match, or none if it needn't be any. */
export function heldTo(filter: unknown, field: string): unknown[] {
  const condition = conditions(filter, true).find(([path]) => path === field)?.[1];
  if (condition === undefined) return [];
  if (!object(condition)) return [condition];
  return [condition.$eq ?? condition.$in ?? []].flat();
}

/** The plugin's workflows a filter is held to (`"doc.workflow": "{{workflow.jobs}}"`), by key. */
export function workflowsHeld(filter: unknown): string[] {
  const keys = heldTo(filter, "doc.workflow").map((value) =>
    /^\{\{\s*workflow\.(.+?)\s*\}\}$/.exec(String(value))?.[1]
  );
  return keys.every((key) => key !== undefined) ? keys as string[] : [];
}

/** The field of a card's own a path reads, if it's one: `doc.fields.pages` reads `pages`. */
export const fieldIn = (path: string): string | undefined =>
  /^\$?doc\.fields\.([^.]+)/.exec(path)?.[1];

/** The columns and the fields of a card's own a filter names, by id, each once. */
export const columnsHeld = (filter: unknown): string[] => [
  ...new Set(
    conditions(filter).filter(([path]) => path === "doc.column")
      .flatMap(([, condition]) => valuesOf(condition)).map(String),
  ),
];
export const fieldsHeld = (filter: unknown): string[] => [
  ...new Set(conditions(filter).flatMap(([path]) => fieldIn(path) ?? [])),
];

/** Tells what a filter can't do or names wrongly. `names`: any that fill its braces. */
export function lookAt(filter: unknown, workflows: WorkflowSaid[], names: Names, tell: Tell): void {
  if (filter === undefined) return;
  try {
    checkFilter(filled(filter, names) as Filter);
  } catch (error) {
    const { code, message } = error as { code?: string; message: string };
    const list = "it isn't a filter: `$and`, `$or`, `$nor`, `$in` and `$nin` each take a list";
    return tell("", code === "invalid" ? message : list);
  }
  const held = workflowsHeld(filter);
  const workflow = held.length === 1 ? workflows.find((b) => b.key === held[0]) : undefined;
  if (!workflow) return;
  const columns = idsOf(workflow.columns ?? [], "column");
  const fields = idsOf((workflow.fields ?? []).map((f) => f.name), "field");
  for (const [path, condition] of conditions(filter)) {
    if (path === "doc.column") {
      for (const value of valuesOf(condition).filter((v) => !columns.includes(v as string))) {
        tell(
          '["doc.column"]',
          `the workflow "${workflow.key}" has no column ${JSON.stringify(value)}: ` +
            `it has ${columns.join(", ")}`,
        );
      }
    }
    const field = fieldIn(path);
    if (field && !fields.includes(field)) {
      tell(
        `[${JSON.stringify(path)}]`,
        `the workflow "${workflow.key}" has no field "${field}"${
          fields.length ? `: it has ${fields.join(", ")}` : ""
        }`,
      );
    }
  }
}
