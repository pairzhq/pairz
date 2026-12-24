/** What the app offers (its `plugins` resource), and who may install it where. */
import { type Context, failure, forbidden, type Resources } from "pairz";
import { may, must, ORG } from "pairz/features/spaces/contract";
import type { Plugins } from "../contract.ts";
import { orgWide } from "./org.ts";
import { brought } from "./outside/imports.ts";
import type { Plugin } from "./plugin.ts";

/** What isn't there, or isn't the caller's to see: the two read the same. */
export const notThere = (message: string) => failure("not_found", message, { public: true });

/** What the app offers; those that may be installed in a space, or for the whole org, if said. */
export const pluginsOf = (ctx: { resources: Resources }, where?: "space" | "org"): Plugin[] =>
  Object.values((ctx.resources.plugins ?? {}) as Plugins).filter((one) => one !== null)
    .filter(({ manifest }) => !where || manifest.where?.includes(where));

/**
 * What a space may have: the plugins for a space, and those the whole org has
 * (`all`, by name), which it turns on; in `*`, those for the whole org.
 */
export const pluginsIn = (
  ctx: { resources: Resources },
  space: string,
  all: readonly string[],
): Plugin[] =>
  pluginsOf(ctx).filter(({ manifest: { name, where = [] } }) =>
    space === ORG ? where.includes("org") : where.includes("space") || all.includes(name)
  );

/** The plugin offered by that name, for a space or the whole org (`*`): the app's, or one brought to the space. */
export async function offered(ctx: Context, name: string, space: string): Promise<Plugin> {
  const all = space !== ORG && await orgWide(ctx, name) ? [name] : [];
  const found = pluginsIn(ctx, space, all).find(({ manifest }) => manifest.name === name) ??
    (await brought(ctx, space, name))[0];
  if (found) return found;
  throw notThere(
    `No plugin called "${name}" to install ${space === ORG ? "for the whole org" : "in a space"}.`,
  );
}

/** Whether the caller may change a space's plugins, or the org's (`*`). */
export const changes = async (ctx: Context, space: string): Promise<boolean> =>
  await may(ctx, "manage", space) && await may(ctx, "write", space);

/** Throws unless the caller may change a space's plugins: they manage it, and it's in use; in the org (`*`), they run it. */
export async function mayChange(ctx: Context, space: string): Promise<void> {
  if (space === ORG) {
    return await must(
      ctx,
      "manage",
      ORG,
      "Only the org's owners and admins change its plugins.",
    );
  }
  if (!await may(ctx, "read", space)) throw notThere("No such space here.");
  if (!await may(ctx, "manage", space)) {
    throw forbidden("Only those who manage this space change its plugins.");
  }
  if (!await may(ctx, "write", space)) {
    throw forbidden("This space is archived: bring it back to change its plugins.");
  }
}
