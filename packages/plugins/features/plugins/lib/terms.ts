/**
 * What someone says yes to as they install a plugin: what its agents and
 * routines reach, and what it charges. Kept on the record, so another
 * version is held against it: one that reaches more, or that people may pay
 * more for, asks again, saying what.
 */
import type { Asks, Charge, Terms } from "../contract.ts";
import { agrees } from "./differ.ts";
import { fieldsOf } from "./formula.ts";
import type { Manifest, PriceSaid } from "./manifest.ts";
import type { Plugin } from "./plugin.ts";
import { hashOf } from "./record.ts";

/** Whether a rule sets a price: one with only a cost charges nobody. */
const charging = (rule: PriceSaid) => rule.price !== undefined;

const chargeOf = (rule: PriceSaid): Charge => ({
  name: rule.name,
  title: rule.title ?? rule.name,
  ...(fieldsOf(rule.price).some((field) => /^\$(cost|use\.cost)$/.test(field))
    ? {}
    : { price: rule.price }),
  ...(rule.max !== undefined ? { max: rule.max } : {}),
  per: rule.use ? "use" : rule.once ? "once" : "event",
});

/** What it takes from the credits. */
export const chargesOf = ({ prices = [] }: Manifest): Charge[] =>
  prices.filter(charging).map(chargeOf);

const each = (names: string[]) => [...new Set(names)].sort();

/** The tools its agents and routines use. */
export const toolsUsed = ({ manifest, agents }: Plugin): string[] =>
  each([
    ...(manifest.agents ?? []).flatMap((key) =>
      Object.hasOwn(agents, key) ? agents[key].tools ?? [] : []
    ),
    ...(manifest.routines ?? []).flatMap(({ tool }) => tool ? [tool.name] : []),
  ]);

export async function termsOf(plugin: Plugin): Promise<Terms> {
  const { integrations = [], uses = [], routines = [], prices = [] } = plugin.manifest;
  return {
    tools: toolsUsed(plugin),
    agents: each(uses),
    integrations: integrations.map(({ name, url, tools, mode }) => ({
      name,
      url,
      tools,
      ...(mode && mode !== "each" ? { mode } : {}),
    })),
    events: each(
      routines.flatMap(({ schedule }) => [schedule.on ?? []].flat() as string[]),
    ),
    starts: await Promise.all(
      routines.map(async ({ name, schedule }) => ({ name, when: await hashOf(schedule) })),
    ),
    charges: await Promise.all(
      prices.filter(charging).map(async (rule) => {
        const { on, where, use, once, type, price, max } = rule;
        // A plain number is compared as one, so a lower price asks nothing.
        const formula = typeof price === "number" ? null : price;
        return {
          ...chargeOf(rule),
          rule: await hashOf({ on, where, use, once, type, formula, max }),
        };
      }),
    ),
  };
}

/** What `now` reaches or charges past what was agreed; none when there's nothing to ask. */
export function asksOf(agreed: Terms, now: Terms): Asks | undefined {
  const more = (had: string[], has: string[]) => has.filter((one) => !had.includes(one));
  const integrations = now.integrations.flatMap(({ name, url, tools, mode }) => {
    const before = agreed.integrations.find((one) => one.url === url);
    // One account for everyone, where each person had their own, reaches more with every tool.
    const added = mode && mode !== before?.mode ? tools : more(before?.tools ?? [], tools);
    return added.length || !before ? [{ name, url, tools: added, ...(mode ? { mode } : {}) }] : [];
  });
  // One that's on would run more often, or on more than it did; a new one arrives paused.
  const starts = now.starts.filter((one) =>
    agreed.starts.some((had) => had.name === one.name && had.when !== one.when)
  ).map(({ name }) => name);

  const bare = ({ rule: _, ...charge }: Terms["charges"][number]): Charge => charge;
  const kept = now.charges.filter((one) => agreed.charges.some((had) => had.name === one.name));
  const order = agreed.charges.filter((had) => kept.some((one) => one.name === had.name));
  const charges = now.charges.flatMap((one) => {
    const before = agreed.charges.find((had) => had.name === one.name);
    if (!before) return [{ now: bare(one) }];
    // The first that fits sets the price: among those kept, one moved may fit what it didn't.
    const moved = kept.indexOf(one) !== order.indexOf(before);
    const raised = typeof one.price === "number" && typeof before.price === "number"
      ? one.price > before.price
      : !agrees(one.price, before.price);
    return raised || moved || one.rule !== before.rule
      ? [{ now: bare(one), before: bare(before) }]
      : [];
  });
  // One that priced its agents' work and is gone leaves it at the usual price.
  const usual = agreed.charges
    .filter((had) => had.per === "use" && !now.charges.some((one) => one.name === had.name))
    .map(bare);

  const asks = {
    tools: more(agreed.tools, now.tools),
    agents: more(agreed.agents, now.agents),
    integrations,
    events: more(agreed.events, now.events),
    starts,
    charges,
    usual,
  };
  return Object.values(asks).some((list) => list.length) ? asks : undefined;
}

/** What a version asks, a line each, as a refusal says it. */
export function asksSaid(asks: Asks): string {
  const priced = ({ title, price }: Charge) =>
    `${title}${price === undefined ? "" : `: ${JSON.stringify(price)}`}`;
  return [
    ...asks.tools.map((tool) => `it uses the tool ${tool}`),
    ...asks.agents.map((agent) => `it brings the agent ${agent}`),
    ...asks.integrations.map(({ url, tools }) =>
      `it reaches ${url}${tools.length ? ` (${tools.join(", ")})` : ""}`
    ),
    ...asks.events.map((event) => `${event} starts a routine of its`),
    ...asks.starts.map((name) => `its routine “${name}” starts at other times, or on other things`),
    ...asks.charges.map(({ now, before }) =>
      `${before ? "it changes a price" : "it has a new price"}: ${priced(now)}`
    ),
    ...asks.usual.map(({ title }) =>
      `it has no price of its own any more, but the usual: ${title}`
    ),
  ].map((line) => `- ${line}`).join("\n");
}
