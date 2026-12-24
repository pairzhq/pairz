/**
 * What a tool says it used, read from the structured part of its answer, as
 * the integration declares it (`McpUsage`): an outside service's own meter
 * (pages audited, what it cost), which its words don't carry.
 *
 * The answer is an outside server's, so only numbers it could mean are read:
 * finite, not negative, at most `MOST`. Anything else (missing, text, an
 * overflow) is left out, never a zero: what was used is on the record without
 * it, and a price that needs it can't be worked out, which says so. A tool
 * reports, it never prices: nothing here reads a price, whatever it sends.
 */
import { invalid } from "../../../runtime/mod.ts";
import type { McpUsage } from "../contract.ts";

/** A use as a tool's answer says it (the runtime's `ctx.use` takes it). */
export type Used = {
  type: string;
  subject: string;
  quantities: Record<string, number>;
  tags: { integration: string };
  cost?: number;
  failed?: true;
};

/** The most a tool may say of anything: past it, it's a mistake or a lie. */
export const MOST = 1e9;

const NAME = /^[a-z][A-Za-z0-9_-]{0,39}$/;
/** Where a number is in the answer: its field, or the fields to it (`usage.pages`). */
const PATH = /^[A-Za-z0-9_-]{1,64}(\.[A-Za-z0-9_-]{1,64}){0,7}$/;

/** What an integration declares, checked: which tool, what kind of use, and where its numbers are. */
export function declared(usage: McpUsage[]): McpUsage[] {
  for (const { tool, type, quantities, cost } of usage) {
    const bad = (why: string) => invalid(`The usage of "${tool}": ${why}`);
    if (!NAME.test(type)) throw bad(`"${type}" isn't a name (a letter, then letters or digits)`);
    const units = Object.entries(quantities);
    if (units.length > 20) throw bad("at most 20 quantities");
    for (const [unit] of units) {
      if (!NAME.test(unit)) throw bad(`"${unit}" isn't a unit's name`);
    }
    for (const path of [...units.map(([, path]) => path), ...(cost === undefined ? [] : [cost])]) {
      if (!PATH.test(path)) throw bad(`"${path}" isn't a field of its answer`);
    }
  }
  return usage;
}

/** Whether two declarations say the same, however a store keeps their fields in order. */
export function sameUsage(a: McpUsage[] = [], b: McpUsage[] = []): boolean {
  const said = (usage: McpUsage[]) =>
    JSON.stringify(
      usage.map((u) => [u.tool, u.type, u.cost ?? null, Object.entries(u.quantities).sort()]),
    );
  return said(a) === said(b);
}

/** The number at `path` in an answer, if it's one that can be meant. */
function numberAt(answer: unknown, path: string): number | undefined {
  let at = answer;
  for (const key of path.split(".")) {
    if (at === null || typeof at !== "object" || !Object.hasOwn(at, key)) return undefined;
    at = (at as Record<string, unknown>)[key];
  }
  return typeof at === "number" && at >= 0 && at <= MOST ? at : undefined;
}

/**
 * What a call of `tool` used, by what its integration declares of it: an
 * entry for each kind, with the numbers its answer gives. A call that failed
 * saying none is kept as that.
 */
export function usageOf(
  integration: { name: string; usage?: McpUsage[] },
  tool: string,
  result: { structuredContent?: unknown; isError?: boolean },
): Used[] {
  return (integration.usage ?? []).filter((one) => one.tool === tool).map((one) => {
    const read = (path: string) => numberAt(result.structuredContent, path);
    const quantities = Object.fromEntries(
      Object.entries(one.quantities).flatMap(([unit, path]) => {
        const n = read(path);
        return n === undefined ? [] : [[unit, n]];
      }),
    );
    const cost = one.cost === undefined ? undefined : read(one.cost);
    const said = Object.keys(quantities).length > 0 || cost !== undefined;
    return {
      type: one.type,
      subject: tool,
      quantities,
      tags: { integration: integration.name },
      ...(cost !== undefined ? { cost } : {}),
      ...(result.isError && !said ? { failed: true as const } : {}),
    };
  });
}
