/** What the app offers (its `plugins` resource), and who may install it where. */
import { type Context, failure, forbidden, type Resources } from "pairz";
import { may, must, ORG } from "pairz/features/spaces/contract";
import type { Plugins } from "../contract.ts";
import type { Plugin } from "./plugin.ts";

/** What isn't there, or isn't the caller's to see: the two read the same. */
export const notThere = (message: string) => failure("not_found", message, { public: true });

/** Those that may be installed in a space, or for the whole org (`org`). */
export const pluginsOf = (
  ctx: { resources: Resources },
  where: "space" | "org" = "space",
): Plugin[] =>
  Object.values((ctx.resources.plugins ?? {}) as Plugins).filter((one) => one !== null)
    .filter(({ manifest }) => manifest.where?.includes(where));

export function offered(
  ctx: { resources: Resources },
  name: string,
  where: "space" | "org" = "space",
): Plugin {
  const found = pluginsOf(ctx, where).find(({ manifest }) => manifest.name === name);
  if (!found) {
    throw notThere(
      `No plugin called "${name}" to install ${
        where === "org" ? "for the whole org" : "in a space"
      }.`,
    );
  }
  return found;
}

/** Throws unless the caller may install in a space: they manage it, and it's in use; in the org (`*`): they run it. */
export async function mayInstall(ctx: Context, space: string): Promise<void> {
  if (space === ORG) {
    return await must(
      ctx,
      "manage",
      ORG,
      "Only the org's owners and admins install for all of it.",
    );
  }
  if (!await may(ctx, "read", space)) throw notThere("No such space here.");
  if (!await may(ctx, "manage", space)) {
    throw forbidden("Only those who manage this space install plugins in it.");
  }
  if (!await may(ctx, "write", space)) {
    throw forbidden("This space is archived: bring it back to install plugins in it.");
  }
}
