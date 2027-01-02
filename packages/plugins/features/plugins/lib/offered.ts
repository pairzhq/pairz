/** What the app offers (its `plugins` resource), and who may install it where. */
import { type Context, failure, forbidden, invalid, type Resources } from "pairz";
import {
  ALL,
  may,
  must,
  mustSee,
  only,
  ORG,
  type Seen,
  tidy,
  verbsAt,
} from "pairz/features/spaces/contract";
import type { Install, Plugins } from "../contract.ts";
import { brought } from "./outside/imports.ts";
import type { Plugin } from "./plugin.ts";
import { installAt } from "./record.ts";

/** What isn't there, or isn't the caller's to see: the two read the same. */
export const notThere = (message: string) => failure("not_found", message, { public: true });

/** What the app offers; those that may be installed in a space, or for the whole org, if said. */
export const pluginsOf = (ctx: { resources: Resources }, where?: "space" | "org"): Plugin[] =>
  Object.values((ctx.resources.plugins ?? {}) as Plugins).filter((one) => one !== null)
    .filter(({ manifest }) => !where || manifest.where?.includes(where));

/** A space, several or all of them (`*`), as an Action is given them: the list they make. */
export function listFrom(space: string | string[]): Seen {
  const list = tidy([space].flat());
  if (!list) throw invalid("Say which spaces it's for: at least one, or all of them.");
  return list;
}

/** The plugin offered by that name for these spaces, if there's one: the app's, or one brought to its space. */
export async function offeredTo(
  ctx: Context,
  name: string,
  list: Seen,
): Promise<Plugin | undefined> {
  const space = only(list);
  return pluginsOf(ctx).find(({ manifest }) => manifest.name === name) ??
    (space ? (await brought(ctx, space, name))[0] : undefined);
}

/** The same, or why not. */
export async function offered(ctx: Context, name: string, list: Seen): Promise<Plugin> {
  const found = await offeredTo(ctx, name, list);
  if (found) return found;
  throw notThere(
    `No plugin called "${name}" to install ${
      list.includes(ALL) ? "for the whole org" : "in a space"
    }.`,
  );
}

/** Whether the caller may change the plugins of these spaces. */
export async function changes(ctx: Context, list: Seen): Promise<boolean> {
  const can = await verbsAt(ctx, list);
  return can.has("manage") && can.has("write");
}

/** Throws unless the caller may change their plugins: they manage each, and it's in use; or, for all of them, they run the org. */
export async function mayChange(ctx: Context, list: Seen): Promise<void> {
  if (list.includes(ALL)) {
    return await must(ctx, "manage", ORG, "Only the org's owners and admins change its plugins.");
  }
  const space = only(list);
  if (!space) {
    return await mustSee(
      ctx,
      "manage",
      list,
      "Only those who manage every space that has it change a plugin.",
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

/** The install of a plugin in a space (`*`: for all of them), for who may change it. */
export async function changing(ctx: Context, plugin: string, space: string): Promise<Install> {
  const found = space === ORG || await may(ctx, "read", space)
    ? await installAt(ctx, plugin, space)
    : null;
  // Where there's none, whether they could is said all the same.
  await mayChange(ctx, found?.in ?? [space]);
  if (!found) throw notThere(`No plugin called "${plugin}" is installed here.`);
  return found;
}
