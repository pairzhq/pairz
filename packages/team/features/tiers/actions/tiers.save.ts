/**
 * `tiers.save` `{ tier, title?, description?, kinds?, fallbacks?, from? }`: an
 * org's tier, by its owners and admins, in person: its version of one of the
 * app's, or a new one (`title`, its chains copied from `from`, else the tier
 * in force). `kinds`: chains by kind of work (a list of models, tried in
 * order; null: back to the app's there), each checked as an agent's model
 * is, and each given the `maxTokens` and `effort` of the chain it replaces,
 * where it takes it. `fallbacks`: the models tried on members' plans after
 * any chain (null: back to the app's), each one a plan of the app's runs;
 * one it had keeps its settings.
 *
 * Its input is written by hand: each kind's chain has at most 8 models
 * (`maxItems` on a `Record`'s values), which a type can't say.
 */
import { defineAction, inPerson, invalid } from "pairz";
import type { ModelRef } from "pairz/features/models/contract";
import { checkFallback, nameFor, runsOrg, templates } from "../lib/choices.ts";
import { orgTiersOf } from "../lib/shown.ts";
import { appTiersOf, entryOf, primaryOf, settled } from "../lib/tiers.ts";

export default defineAction({
  description: "Saves one of the org's tiers: its version of the app's, or a new one",
  input: {
    type: "object",
    properties: {
      tier: { type: "string" },
      title: { type: "string", minLength: 1, maxLength: 40 },
      description: { type: "string", maxLength: 200 },
      /** Chains by kind of work: models in order; null, back to the app's. */
      kinds: { type: "object", additionalProperties: { type: ["array", "null"], maxItems: 8 } },
      /** Models tried on members' plans after any chain, in order; null, back to the app's. */
      fallbacks: { type: ["array", "null"], maxItems: 8 },
      /** A new tier's chains, copied from this one. */
      from: { type: "string" },
    },
    additionalProperties: false,
  },
  allow: inPerson,
  run: async (ctx, input) => {
    await runsOrg(ctx, "change its tiers");
    const { tiers, kinds, templates: kept } = await orgTiersOf(ctx.as());
    const app = appTiersOf(ctx);
    const known = (name: string) =>
      !!tiers[name] || !!app[name] || kept.some((t) => t._id === name);
    // A new one: named from its title, its chains from another.
    const making = !input.tier || (!tiers[input.tier] && !app[input.tier]);
    if (making && !input.title) throw invalid("Give the new tier a name.");
    const name = input.tier && !known(input.tier)
      ? input.tier
      : making
      ? nameFor(input.title!, known)
      : input.tier!;
    const had = kept.find((t) => t._id === name);
    const source = input.from ? tiers[input.from] : undefined;
    if (input.from && !source) throw invalid(`There's no tier "${input.from}".`);
    const base = tiers[name] ?? source ?? Object.values(tiers)[0];
    const chains: Record<string, ModelRef> = making ? { ...base?.agents } : { ...had?.agents };
    for (const [kind, chain] of Object.entries(input.kinds ?? {})) {
      if (!kinds[kind]) throw invalid(`There's no kind of work "${kind}".`);
      if (chain === null) {
        delete chains[kind];
        continue;
      }
      const list = chain as ModelRef[];
      if (!list.length) throw invalid("A kind of work needs at least one model.");
      for (const model of list) await ctx.call("models.check", { model, port: "llm" });
      chains[kind] = await settled(ctx, list, entryOf(base, kind, kinds) ?? undefined);
    }
    let fallbacks = making ? base?.fallbacks : had?.fallbacks;
    if (input.fallbacks !== undefined) {
      // One it had keeps its settings (its effort); a new one is as given.
      const kept = new Map((tiers[name]?.fallbacks ?? []).map((f) => [primaryOf(ctx, f)?.id, f]));
      fallbacks = input.fallbacks === null
        ? undefined
        : (input.fallbacks as ModelRef[]).map((f) => typeof f === "string" ? kept.get(f) ?? f : f);
      for (const fallback of fallbacks ?? []) await checkFallback(ctx, fallback);
    }
    const order = making
      ? Math.max(0, ...Object.values(tiers).map((t) => t.order ?? 0)) + 1
      : had?.order;
    await templates(ctx).replaceOne({ _id: name }, {
      _id: name,
      ...(input.title ?? had?.title ? { title: input.title ?? had?.title } : {}),
      ...(input.description ?? had?.description
        ? { description: input.description ?? had?.description }
        : {}),
      ...(order !== undefined ? { order } : {}),
      ...(Object.keys(chains).length ? { agents: chains } : {}),
      ...(fallbacks ? { fallbacks } : {}),
      ...(making || had?.made ? { made: true } : {}),
      at: new Date().toISOString(),
    }, { upsert: true });
    return { tier: name };
  },
});
