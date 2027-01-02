/**
 * A plugin's numbers in words: what it brings, counted (`2 agents and 1
 * workflow`), and what it charges, a formula read as people would say it
 * (`$5.00 + Pages × $0.40`). Pure, so tested.
 */
import { formatList, formatNumber } from "pairz/web/words";
import { ORG } from "pairz/features/spaces/contract";
import type { Charge, Formula, Listed, PluginPart, Shown } from "../../contract.ts";
import { say } from "./words.ts";

const KINDS = ["agents", "uses", "skills", "workflows", "routines", "integrations"] as const;

/** What it brings, counted: `2 agents, 1 skill and 1 workflow`. */
export const counted = (adds: Listed["adds"]): string =>
  formatList(KINDS.flatMap((kind) => adds[kind] ? [say(kind, { count: adds[kind] })] : []));

const money = (amount: number): string =>
  formatNumber(amount, { style: "currency", currency: "USD", maximumFractionDigits: 4 });

/** What a formula's field is called: a workflow's field by its name. */
function readSaid(path: string, workflows: Shown["adds"]["workflows"]): string {
  if (path === "$price" || path === "$use.price") return say("usual");
  const key = path.split(".").at(-1)!;
  if (!path.startsWith("$doc.fields.")) return key;
  return workflows.flatMap((workflow) => workflow.fields).find((field) => field.id === key)?.name ??
    key;
}

/** A formula, said. A number is money where it's added, and a plain one where it multiplies money. */
export function formulaSaid(formula: Formula, workflows: Shown["adds"]["workflows"]): string {
  if (typeof formula === "number") return money(formula);
  if (typeof formula === "string") return readSaid(formula, workflows);
  const [op, terms] = Object.entries(formula)[0] as [string, Formula[]];
  if (op === "$add") return terms.map((term) => formulaSaid(term, workflows)).join(" + ");
  const usual = terms.some((term) => term === "$price" || term === "$use.price");
  return terms.map((term) =>
    typeof term === "number" && usual
      ? formatNumber(term, { style: "percent", maximumFractionDigits: 2 })
      : typeof term === "object" && "$add" in term
      ? `(${formulaSaid(term, workflows)})`
      : formulaSaid(term, workflows)
  ).join(" × ");
}

/** What one price takes: `$5.00 for each one, at most $20.00`. */
export function chargeSaid(
  { price, max, per }: Charge,
  workflows: Shown["adds"]["workflows"],
): string {
  if (price === 0) return say("free");
  const amount = price === undefined ? say("follows") : say(
    per === "use" ? "perUse" : per === "once" ? "perOnce" : "perEvent",
    { price: formulaSaid(price, workflows) },
  );
  return max === undefined ? amount : `${amount}, ${say("atMost", { max: money(max) })}`;
}

/**
 * Where a plugin's screen is about: a space with an install of its own, the
 * whole org, or a space's part of what the whole org has.
 */
export type Where = "space" | "org" | "part";

export const whereOf = (space: string, { everywhere }: Pick<Listed, "everywhere">): Where =>
  space === ORG ? "org" : everywhere ? "part" : "space";

/** What installing it and taking it away are called there, and who does. */
export const actsSaid = (where: Where, name: string) =>
  ({
    space: () => ({
      install: say("install"),
      installTitle: say("confirmTitle", { name }),
      managers: say("managersInstall"),
      remove: say("remove"),
      removeTitle: say("removeTitle", { name }),
      removeNote: say("removeNote"),
    }),
    org: () => ({
      install: say("install"),
      installTitle: say("confirmTitleOrg", { name }),
      managers: say("managersOrg"),
      remove: say("remove"),
      removeTitle: say("removeTitleOrg", { name }),
      removeNote: say("removeNoteOrg"),
    }),
    part: () => ({
      install: say("turnOnHere"),
      installTitle: say("confirmTitleOn", { name }),
      managers: say("managersTurnOn"),
      remove: say("turnOff"),
      removeTitle: say("removeTitleOn", { name }),
      removeNote: say("removeNoteOn"),
    }),
  })[where]();

/** What one of a kind is called. */
export const kindSaid = (kind: PluginPart): string =>
  ({
    agents: say("kindAgent"),
    uses: say("kindAgent"),
    skills: say("kindSkill"),
    workflows: say("kindWorkflow"),
    routines: say("kindRoutine"),
    integrations: say("kindIntegration"),
    prices: say("charges"),
  })[kind];

/** What a part's field is called; a file, by its path. */
export function fieldSaid(what: string): string {
  const known: Record<string, string> = {
    name: say("fieldName"),
    description: say("fieldDescription"),
    instructions: say("fieldInstructions"),
    tools: say("fieldTools"),
    schedule: say("fieldSchedule"),
    text: say("fieldText"),
    url: say("fieldUrl"),
  };
  return Object.hasOwn(known, what) ? known[what] : what;
}
