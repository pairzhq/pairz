/**
 * What choosing tiers shares: who runs the org, each level's choice as it's
 * kept, the org's templates, a fallback a plan runs, a new name from a title.
 */
import { type Context, invalid, type Resources } from "pairz";
import { must, ORG } from "pairz/features/spaces/contract";
import { type ModelRef, plansInOrder } from "pairz/features/models/contract";
import type { ModelChoice } from "../collections/modelChoice.ts";
import { harnessesOf } from "./plans.ts";
import { primaryOf, type Template } from "./tiers.ts";

/** Throws unless the caller runs the org. */
export const runsOrg = (ctx: Context, what: string) =>
  must(ctx, "manage", ORG, `Only the org's owners and admins ${what}.`);

/** Whether the caller runs the org, without throwing. */
export const running = (ctx: Context) => runsOrg(ctx, "do that").then(() => true, () => false);

export const choices = (ctx: Context) => ctx.as().db.collection<ModelChoice>("modelChoice");
export const templates = (ctx: Context) => ctx.as().db.collection<Template>("tierTemplate");

/** Keeps a level's choice, or deletes it once it holds nothing (no tier, nor what members use). */
export async function keep(ctx: Context, had: ModelChoice | null, next: ModelChoice) {
  if (!next.tier && !next.cap && !next.fixed && !next.plansFirst) {
    if (had) await choices(ctx).deleteOne({ _id: next._id });
    return;
  }
  await choices(ctx).replaceOne({ _id: next._id }, next, { upsert: true });
}

/** A level's choice as it's kept now: a person's old order of their plans goes. */
export async function choiceOf(ctx: Context, id: string): Promise<ModelChoice | null> {
  const found = await choices(ctx).findOne({ _id: id });
  if (!found) return null;
  const { harnesses: _, ...kept } = found as ModelChoice & { harnesses?: unknown };
  return kept;
}

/** Sets or clears one level's tier, keeping what else it holds (the org's cap). */
export async function setTier(
  ctx: Context,
  id: string,
  tier: string | null,
  more: Partial<ModelChoice>,
) {
  const before = await choiceOf(ctx, id);
  const next = { ...before, ...more, _id: id, at: new Date().toISOString() } as ModelChoice;
  if (tier) next.tier = tier;
  else delete next.tier;
  await keep(ctx, before, next);
}

/**
 * Throws unless a plan of the app's runs `fallback` (a tier's fallbacks run
 * on members' plans only), at the settings it's given. An app without plans
 * never runs one: nothing to check.
 */
export async function checkFallback(
  ctx: { resources: Resources; call<R>(action: string, input?: unknown): Promise<R> },
  fallback: ModelRef,
): Promise<void> {
  const harnesses = plansInOrder(harnessesOf(ctx));
  if (!harnesses.length) return;
  await ctx.call("models.check", {
    model: { model: [], harnesses, planFallbacks: [fallback] },
    port: "llm",
  }).catch((error) => {
    const named = primaryOf(ctx, fallback)?.id ?? JSON.stringify(fallback);
    throw invalid(
      /No model chosen/.test((error as Error).message)
        ? `No plan of the app's runs ${named}: a tier's fallbacks run on members' plans only.`
        : (error as Error).message,
    );
  });
}

/** A name for a new tier from its title: `balanced`, `balanced-2`. */
export function nameFor(title: string, taken: (name: string) => boolean): string {
  const base = title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "tier";
  for (let n = 1;; n++) {
    const name = n === 1 ? base : `${base}-${n}`;
    if (!taken(name)) return name;
  }
}
