/**
 * A price rule's formulas (see prices.ts): a number, a field's number
 * (`$doc.fields.pages`), or a sum or a product of those. Apart from
 * aggregate.ts's expressions, which every store also runs as SQL: these run
 * nowhere but here, and any term that isn't a price's (missing, text,
 * negative, not finite) leaves the whole without one, never guessed at.
 */

/** What a rule charges, or says it cost (USD). */
export type Formula = number | string | { $add: Formula[] } | { $multiply: Formula[] };

/** USD to a millionth of a cent, as every price is kept (`round` in the usage feature). */
const round = (usd: number) => Math.round(usd * 1e8) / 1e8;

const amount = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;

function total(formula: unknown, read: (path: string) => unknown): number | undefined {
  if (typeof formula === "string") {
    return formula.startsWith("$") ? amount(read(formula.slice(1))) : undefined;
  }
  if (!formula || typeof formula !== "object") return amount(formula);
  const [[op, terms] = [], ...more] = Object.entries(formula);
  if (more.length || !Array.isArray(terms) || !terms.length) return undefined;
  if (op !== "$add" && op !== "$multiply") return undefined;
  let sum = op === "$add" ? 0 : 1;
  for (const term of terms) {
    const each = total(term, read);
    if (each === undefined) return undefined;
    sum = op === "$add" ? sum + each : sum * each;
  }
  return amount(sum);
}

/** What a formula comes to, its fields read by `read`; none when it can't be worked out. */
export function worth(formula: unknown, read: (path: string) => unknown): number | undefined {
  const usd = total(formula, read);
  return usd === undefined ? undefined : amount(round(usd));
}

/** The fields a formula reads, without their `$`. */
export const fieldsIn = (formula: unknown): string[] =>
  typeof formula === "string"
    ? [formula.replace(/^\$/, "")]
    : formula && typeof formula === "object"
    ? Object.values(formula).flat().flatMap(fieldsIn)
    : [];
