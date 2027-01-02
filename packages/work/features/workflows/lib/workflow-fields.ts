/**
 * A workflow's own fields: the ones it has (`onWorkflow`), what changing them does
 * (added, renamed, reordered, retyped, removed, brought back), what fits
 * each type, and a card's values, checked against them and said in words.
 * Nothing here is ever lost: a field or an option taken off is kept as
 * `removed`, and cards keep their values. Pure.
 */
import type {
  Card,
  FieldOption,
  FieldType,
  FieldValue,
  Workflow,
  WorkflowField,
} from "../contract.ts";
import { fold, idFrom, named } from "./columns.ts";
import { isDay } from "./dates.ts";
import { invalid } from "./errors.ts";

/** What each type is, as an agent reads it and a refusal says it. */
export const TYPES: Record<FieldType, string> = {
  text: "text",
  number: "a number",
  date: "a date",
  choice: "one of its options",
  checkbox: "a checkbox (true or false)",
  link: "a web link",
  card: "a card, or several",
};

/** The longest text or link a field holds. */
export const LONGEST_VALUE = 2000;

type Fielded = { fields?: WorkflowField[] };

/** Those not taken off: a workflow's fields, a choice's options. */
export const kept = <T extends { removed?: true }>(all: readonly T[] | undefined): T[] =>
  (all ?? []).filter((one) => !one.removed);

/** The fields a workflow has, in order: none on one from before there were any. */
export const onWorkflow = (workflow: Fielded): WorkflowField[] => kept(workflow.fields);

/** The field `named` is: by its id, or its name in any case. */
export const fieldOf = (
  fields: readonly WorkflowField[],
  named: string,
): WorkflowField | undefined =>
  fields.find((f) => f.id === named) ?? fields.find((f) => fold(f.name) === fold(named));

/** A field as it's given: a known id keeps its field, and what's left out stays as it was. */
export type GivenField = {
  id?: string;
  name: string;
  type?: FieldType;
  required?: boolean;
  options?: { id?: string; name: string }[];
  /** A card field's: whether it points to several, and the only workflow it does (null: any). */
  many?: boolean;
  workflow?: string | null;
};

/**
 * What was there before that one of `given` is: by its id, or, with none, by its name: one that's
 * there or was taken off (if it `suits`), and that no other given one names by its id.
 */
const known = <T extends { id: string; name: string; removed?: true }>(
  was: readonly T[],
  now: readonly T[],
  one: { id?: string; name: string },
  given: readonly { id?: string }[],
  suits: (was: T) => boolean = () => true,
): T | undefined =>
  was.filter((w) => !now.some((n) => n.id === w.id)).find((w) =>
    one.id
      ? w.id === one.id
      : fold(w.name) === fold(one.name) && !given.some((g) => g.id === w.id) && suits(w)
  );

/** A choice's options as given, in their new order, then those taken off, now or before. */
function changeOptions(
  was: readonly FieldOption[],
  given: readonly { id?: string; name: string }[],
): FieldOption[] {
  const options: FieldOption[] = [];
  for (const one of given) {
    const name = named(one.name, options, "option");
    const id = known(was, options, one, given)?.id ??
      idFrom(name, [...was, ...options].map((o) => o.id), "option");
    options.push({ id, name });
  }
  return [...options, ...takenOff(was, options)];
}

/** Those of `was` that aren't among `now`, marked as taken off. */
const takenOff = <T extends { id: string; removed?: true }>(was: readonly T[], now: readonly T[]) =>
  was.filter((w) => !now.some((n) => n.id === w.id))
    .map((w): T => ({ ...w, removed: true }));

/** What changing a workflow's fields does. `retyped`: those that hold something else now. */
export type FieldsChange = {
  /** As the workflow keeps them: those it has, in order, then the ones taken off. */
  fields: WorkflowField[];
  removed: WorkflowField[];
  retyped: { was: WorkflowField; now: WorkflowField }[];
};

/**
 * A workflow's fields as given, in their new order: known ids are kept
 * (renamed, moved, retyped), those left out are taken off, and the rest are
 * new, each with an id from its name. One with no id is the field of that
 * name, one taken off included (it's back, with its cards' values), unless
 * that one held another type. Throws, in words, on what can't be.
 */
export function changeFields(
  was: readonly WorkflowField[],
  given: readonly GivenField[],
): FieldsChange {
  const fields: WorkflowField[] = [];
  const retyped: FieldsChange["retyped"] = [];
  for (const one of given) {
    const name = named(one.name, fields, "field");
    // One taken off that held something else is left there: this is a new one.
    const before = known(
      was,
      fields,
      one,
      given,
      (w) => !w.removed || !one.type || w.type === one.type,
    );
    const type = one.type ?? before?.type;
    if (!type) {
      throw invalid(`Say what “${name}” holds: ${Object.keys(TYPES).join(", ")}.`);
    }
    const required = one.required ?? before?.required;
    const now: WorkflowField = {
      // `constructor` is on every object already: a filter's path there would find it.
      id: before?.id ??
        idFrom(name, ["constructor", ...[...was, ...fields].map((f) => f.id)], "field"),
      name,
      type,
      ...(required ? { required: true } : {}),
    };
    if (type === "choice") {
      const had = before?.options ?? [];
      now.options = one.options ? changeOptions(had, one.options) : had;
      if (!kept(now.options).length) throw invalid(`“${name}” is a choice: give its options.`);
    } else if (one.options?.length) {
      throw invalid(`“${name}” holds ${TYPES[type]}: only a choice has options.`);
    }
    if (type === "card") {
      const workflow = one.workflow === undefined ? before?.workflow : one.workflow;
      if (one.many ?? before?.many) now.many = true;
      if (workflow) now.workflow = workflow;
    }
    fields.push(now);
    if (before && before.type !== type) retyped.push({ was: before, now });
  }
  const removed = kept(was).filter((w) => !fields.some((f) => f.id === w.id));
  return { fields: [...fields, ...takenOff(was, fields)], removed, retyped };
}

/** Whether text is a web link: http or https, whole, with no spaces. */
export function isLink(text: string): boolean {
  if (/\s/.test(text) || !URL.canParse(text)) return false;
  return /^https?:$/.test(new URL(text).protocol);
}

/**
 * A value as a field keeps it, or a refusal that says what it holds. An
 * option taken off is still fine on a card that has it (`was`).
 */
export function checked(field: WorkflowField, value: FieldValue, was?: FieldValue): FieldValue {
  const no = (why: string) => invalid(`“${field.name}” holds ${why}.`);
  const shown = `“${String(value).slice(0, 80)}”`;
  if (typeof value === "string" && value.length > LONGEST_VALUE) {
    throw no(`at most ${LONGEST_VALUE} characters`);
  }
  switch (field.type) {
    case "text":
      if (typeof value !== "string") throw no(`text, not ${shown}`);
      return value.trim();
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw no(`a number, and ${shown} isn't one`);
      }
      return value;
    case "date":
      if (typeof value !== "string" || !isDay(value)) {
        throw no(`a date, as YYYY-MM-DD, and ${shown} isn't one`);
      }
      return value;
    case "choice":
      if (value === was || kept(field.options).some((o) => o.id === value)) return value;
      throw no(`one of ${kept(field.options).map((o) => o.name).join(", ")}, not ${shown}`);
    case "checkbox":
      if (typeof value !== "boolean") throw no(`true or false, not ${shown}`);
      return value;
    case "link":
      if (typeof value !== "string" || !isLink(value.trim())) {
        throw no(`a web link that starts with https:// or http://, and ${shown} isn't one`);
      }
      return value.trim();
    // What it points to is never on the card: its links are (lib/links.ts).
    case "card":
      throw no(`a card, and ${shown} isn't one`);
  }
}

/** Whether a value a card holds still fits a field that holds something else now. */
export function fits({ was, now }: FieldsChange["retyped"][number], value: FieldValue): boolean {
  // A choice's value is an option's id, which says nothing anywhere else.
  if (was.type === "choice") return false;
  try {
    checked(now, value);
    return true;
  } catch {
    return false;
  }
}

/** Whether a value counts as given: something, and for a checkbox, ticked. */
const filled = (value: FieldValue | undefined) => value !== undefined && value !== false;

/** The fields a card still needs to leave its workflow's first column; `linked`: those that point to a card. */
export const missing = (
  workflow: Fielded,
  card: Pick<Card, "fields">,
  linked: string[] = [],
): WorkflowField[] =>
  onWorkflow(workflow).filter((f) =>
    f.required && (f.type === "card" ? !linked.includes(f.id) : !filled(card.fields?.[f.id]))
  );

/** Refuses a card that would leave its workflow's first column without what it requires, naming it. */
export function leaves(
  workflow: Pick<Workflow, "columns" | "fields">,
  card: Pick<Card, "title" | "fields">,
  linked?: string[],
): void {
  const needs = missing(workflow, card, linked).map((f) => `“${f.name}”`);
  if (!needs.length) return;
  throw invalid(
    `“${card.title}” needs ${needs.join(", ")} filled in before it leaves ${
      workflow.columns[0].name
    }.`,
  );
}

/** A card's own fields as an Action takes them, by id: null, or nothing, clears one. */
export type GivenValues = Record<string, FieldValue | null>;

/** Those values as they're saved: what's set and what's cleared, each checked against its field. */
export function changeValues(
  workflow: Fielded & { name: string },
  given: GivenValues,
  was: Card["fields"] = {},
): { set: Record<string, FieldValue>; clear: string[] } {
  const set: Record<string, FieldValue> = {};
  const clear: string[] = [];
  for (const [id, value] of Object.entries(given)) {
    const field = onWorkflow(workflow).find((f) => f.id === id);
    if (!field) throw invalid(`“${workflow.name}” has no field “${id}”.`);
    if (value === null || (typeof value === "string" && !value.trim())) clear.push(id);
    else set[id] = checked(field, value, was[id]);
  }
  return { set, clear };
}

/** An option as a card shows it, with whether it's still offered. */
export const optionOf = (field: WorkflowField, value: FieldValue): FieldOption =>
  field.options?.find((o) => o.id === value) ?? { id: String(value), name: String(value) };

/** A card's value as an agent reads it. */
export function valueSaid(field: WorkflowField, value: FieldValue): string {
  if (field.type === "checkbox") return value ? "yes" : "no";
  if (field.type !== "choice") return String(value);
  const option = optionOf(field, value);
  return `${option.name}${option.removed ? " (an old choice)" : ""}`;
}

/** A field as an agent reads it: `Size (choice: Small, Medium; required)`. */
export const fieldSaid = (field: WorkflowField): string =>
  `${field.name} (${field.many ? "cards" : field.type}${
    field.type === "choice" ? `: ${kept(field.options).map((o) => o.name).join(", ")}` : ""
  }${field.required ? "; required" : ""})`;
