/**
 * A plugin's numbers in words: what it brings, counted (`2 agents and 1
 * board`), and what it charges, a formula read as people would say it
 * (`$5.00 + Pages × $0.40`). Pure, so tested.
 */
import { formatList, formatNumber } from "pairz/web/words";
import type { Charge, Formula, Listed, Shown } from "../../contract.ts";
import { say } from "./words.ts";

const KINDS = ["agents", "uses", "skills", "boards", "routines", "integrations"] as const;

/** What it brings, counted: `2 agents, 1 skill and 1 board`. */
export const counted = (adds: Listed["adds"]): string =>
  formatList(KINDS.flatMap((kind) => adds[kind] ? [say(kind, { count: adds[kind] })] : []));

const money = (amount: number): string =>
  formatNumber(amount, { style: "currency", currency: "USD", maximumFractionDigits: 4 });

/** What a formula's field is called: a board's field by its name. */
function fieldSaid(path: string, boards: Shown["adds"]["boards"]): string {
  if (path === "$price" || path === "$use.price") return say("usual");
  const key = path.split(".").at(-1)!;
  if (!path.startsWith("$doc.fields.")) return key;
  return boards.flatMap((board) => board.fields).find((field) => field.id === key)?.name ?? key;
}

/** A formula, said. A number is money where it's added, and a plain one where it multiplies money. */
export function formulaSaid(formula: Formula, boards: Shown["adds"]["boards"]): string {
  if (typeof formula === "number") return money(formula);
  if (typeof formula === "string") return fieldSaid(formula, boards);
  const [op, terms] = Object.entries(formula)[0] as [string, Formula[]];
  if (op === "$add") return terms.map((term) => formulaSaid(term, boards)).join(" + ");
  const usual = terms.some((term) => term === "$price" || term === "$use.price");
  return terms.map((term) =>
    typeof term === "number" && usual
      ? formatNumber(term, { style: "percent", maximumFractionDigits: 2 })
      : typeof term === "object" && "$add" in term
      ? `(${formulaSaid(term, boards)})`
      : formulaSaid(term, boards)
  ).join(" × ");
}

/** What one price takes: `$5.00 for each one, at most $20.00`. */
export function chargeSaid({ price, max, per }: Charge, boards: Shown["adds"]["boards"]): string {
  if (price === 0) return say("free");
  const amount = price === undefined ? say("follows") : say(
    per === "use" ? "perUse" : per === "once" ? "perOnce" : "perEvent",
    { price: formulaSaid(price, boards) },
  );
  return max === undefined ? amount : `${amount}, ${say("atMost", { max: money(max) })}`;
}
