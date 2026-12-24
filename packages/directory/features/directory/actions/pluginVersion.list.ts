/**
 * `pluginVersion.list` `{}`: the plugin versions staff approved to set
 * prices, newest first, those taken back too. Platform staff, for the console
 * (see lib/staff.ts); trusted code too.
 */
import { defineAction } from "pairz";
import type { PluginVersion } from "../collections/pluginVersion.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "The plugin versions approved to set prices, newest first",
  record: false,
  allow: atDirectory,
  run: async (ctx, _input: Record<string, never>) => {
    await staffCaller(ctx);
    const versions = await ctx.db.collection<PluginVersion>("pluginVersion").find({}, {
      sort: { at: -1 },
      limit: 200,
    });
    return {
      versions: versions.map(({ _id, plugin, version, by, at, withdrawn, withdrawnBy }) => ({
        hash: _id,
        plugin,
        version,
        by,
        at,
        ...(withdrawn ? { withdrawn, withdrawnBy } : {}),
      })),
    };
  },
});
