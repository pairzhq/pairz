/**
 * `plugin.change`: installs a plugin, brings it to the version offered or
 * takes it away, in one transaction: all of it is done or nothing, and two at
 * once are one after the other. Code calls it (`plugin.install`, `update`,
 * `remove`, and what a new org starts with), once who may and what's wrong
 * with the plugin, which takes longer, were asked.
 */
import { defineAction } from "pairz";
import type { PluginPart } from "../contract.ts";
import { installing } from "../lib/install.ts";
import { notThere, offered } from "../lib/offered.ts";
import { installsOf } from "../lib/record.ts";
import { removing } from "../lib/remove.ts";
import { updating } from "../lib/update.ts";

export default defineAction({
  description: "Installs, updates or removes a plugin: all of it, or nothing",
  transaction: true,
  // No `allow`: only code calls it.
  run: async (ctx, { work, plugin, list, install = "", ...how }: {
    work: "install" | "update" | "remove";
    plugin?: string;
    // The spaces it's installed for; of one that is, its record's id.
    list?: string[];
    install?: string;
    running?: boolean;
    answers?: boolean;
    without?: PluginPart[];
    confirm?: string;
    take?: string[];
    discard?: string[];
  }) => {
    if (work === "remove") return await removing(ctx, install, how);
    if (work === "install") {
      return await installing(ctx, await offered(ctx, plugin!, list!), list!, how);
    }
    const record = await installsOf(ctx).findOne({ _id: install });
    if (!record) throw notThere("That plugin isn't installed here.");
    return await updating(ctx, await offered(ctx, record.plugin, record.in), install, how);
  },
});
