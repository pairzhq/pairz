/**
 * A price's formula, looked at before it's saved: a number, a field that's
 * there and holds a number, or a sum or product of those. `$cost` and
 * `$price` are what the entry has before the rule and `$use.…` the entry
 * itself, for a rule that prices entries (`use`); `$doc.…` is the document
 * the event is about.
 */
import type { App } from "./app.ts";
import type { Formula, PriceSaid, WorkflowSaid } from "./manifest.ts";
import { workflowsHeld } from "./filters.ts";
import { idsOf } from "./ids.ts";

type Schema = { type?: unknown; properties?: Record<string, Schema> };

const NUMERIC = ["number", "integer"];

/** What's wrong with reading a field, if anything. */
function unreadable(
  path: string,
  rule: PriceSaid,
  workflows: WorkflowSaid[],
  app: App,
): string | undefined {
  const [root, ...rest] = path.split(".");
  if (path === "cost" || path === "price" || root === "use") {
    if (!rule.use) return "only a rule with `use` reads what an entry has";
    if (
      root !== "use" || path === "use.cost" || path === "use.price" ||
      (rest[0] === "quantities" && rest.length === 2)
    ) return undefined;
    return "of an entry, a rule reads its quantities, cost and price";
  }
  if (root !== "doc") return "a rule reads `$doc`, `$use`, `$cost` and `$price`";
  if (rest[0] === "fields") {
    const workflow = workflows.find((b) => b.key === workflowsHeld(rule.where)[0]);
    const fields = workflow?.fields ?? [];
    const field = fields[idsOf(fields.map((f) => f.name), "field").indexOf(rest[1])];
    if (!field) return `the workflow has no field "${rest[1]}"`;
    return field.type === "number" ? undefined : `"${field.name}" is a ${field.type}, not a number`;
  }
  const fits = [rule.on ?? []].flat().every((type) => {
    const document = app.collections[type.slice(0, type.lastIndexOf("."))]?.schema as Schema;
    const found = rest.reduce<Schema | undefined>((at, key) => at?.properties?.[key], document);
    return [found?.type].flat().some((one) => NUMERIC.includes(one as string));
  });
  return fits && rule.on ? undefined : "it isn't a number those events have";
}

/** Tells what a formula gets wrong, each with where in it. */
export function lookOver(
  formula: unknown,
  rule: PriceSaid,
  workflows: WorkflowSaid[],
  app: App,
  tell: (at: string, message: string) => void,
  at = "",
): void {
  if (typeof formula === "number") {
    if (!Number.isFinite(formula) || formula < 0) tell(at, "a price is 0 or more");
    return;
  }
  if (typeof formula === "string") {
    const why = formula.startsWith("$")
      ? unreadable(formula.slice(1), rule, workflows, app)
      : "a field starts with $";
    if (why) tell(at, `${JSON.stringify(formula)}: ${why}`);
    return;
  }
  const [[op, terms] = [], ...more] = formula && typeof formula === "object"
    ? Object.entries(formula)
    : [];
  if ((op !== "$add" && op !== "$multiply") || more.length || !Array.isArray(terms)) {
    return tell(at, "it's a number, a field, or a list of those in one $add or $multiply");
  }
  if (!terms.length) tell(at, `${op} needs something to work on`);
  terms.forEach((term, i) => lookOver(term, rule, workflows, app, tell, `${at}.${op}[${i}]`));
}

/** The fields a formula reads: `$doc.fields.pages`. */
export const fieldsOf = (formula: Formula | undefined): string[] =>
  typeof formula === "string"
    ? [formula]
    : formula && typeof formula === "object"
    ? Object.values(formula).flat().flatMap((term) => fieldsOf(term as Formula))
    : [];
