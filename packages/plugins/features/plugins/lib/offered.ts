/** What the app offers (its `plugins` resource), and who may install it where. */
import { type Context, failure, forbidden, type Resources } from "pairz";
import { may } from "pairz/features/spaces/contract";
import type { Plugins } from "../contract.ts";
import type { Plugin } from "./plugin.ts";

/** What isn't there, or isn't the caller's to see: the two read the same. */
export const notThere = (message: string) => failure("not_found", message, { public: true });

export const pluginsOf = (ctx: { resources: Resources }): Plugin[] =>
  Object.values((ctx.resources.plugins ?? {}) as Plugins).filter((one) => one !== null)
    .filter(({ manifest }) => manifest.where?.includes("space"));

export function offered(ctx: { resources: Resources }, name: string): Plugin {
  const found = pluginsOf(ctx).find(({ manifest }) => manifest.name === name);
  if (!found) throw notThere(`No plugin called "${name}" to install in a space.`);
  return found;
}

/** Throws unless the caller may install in a space: they manage it, and it's in use. */
export async function mayInstall(ctx: Context, space: string): Promise<void> {
  if (!await may(ctx, "read", space)) throw notThere("No such space here.");
  if (!await may(ctx, "manage", space)) {
    throw forbidden("Only those who manage this space install plugins in it.");
  }
  if (!await may(ctx, "write", space)) {
    throw forbidden("This space is archived: bring it back to install plugins in it.");
  }
}
