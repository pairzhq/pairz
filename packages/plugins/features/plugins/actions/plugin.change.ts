/**
 * `plugin.change`: installs a plugin, brings it to the version offered or
 * takes it away, in one transaction: all of it is done or nothing, and two at
 * once are one after the other. Code calls it (`plugin.install`, `update`,
 * `remove`, and what a new org starts with), once who may and what's wrong
 * with the plugin, which takes longer, were asked.
 */
import { defineAction } from "pairz";
import { installing } from "../lib/install.ts";
import { offered } from "../lib/offered.ts";
import { removing } from "../lib/remove.ts";
import { updating } from "../lib/update.ts";

export default defineAction({
  description: "Installs, updates or removes a plugin: all of it, or nothing",
  transaction: true,
  // No `allow`: only code calls it.
  run: async (ctx, { work, plugin, space, ...how }: {
    work: "install" | "update" | "remove";
    plugin: string;
    space: string;
    running?: boolean;
    answers?: boolean;
    confirm?: string;
    take?: string[];
    discard?: string[];
  }) =>
    work === "remove"
      ? await removing(ctx, plugin, space, how)
      : await (work === "install" ? installing : updating)(
        ctx,
        await offered(ctx, plugin, space),
        space,
        how,
      ),
});
