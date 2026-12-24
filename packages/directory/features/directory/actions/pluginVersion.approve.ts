/**
 * `pluginVersion.approve` `{ plugin, version, hash }`: approves an exact
 * version of a plugin to set prices. Platform staff, from the console (see
 * lib/staff.ts); trusted code too. Approved already, it stays as it was. A
 * version is one content: while one is approved, another by the same name and
 * version is refused, so an approval is never two things.
 */
import { defineAction, invalid } from "pairz";
import type { PluginVersion } from "../collections/pluginVersion.ts";
import type { ExactPlugin } from "../lib/plugins.ts";
import { atDirectory, staffCaller } from "../lib/staff.ts";

export default defineAction({
  description: "Approves an exact version of a plugin, by its content's hash, to set prices",
  allow: atDirectory,
  run: async (ctx, { plugin, version, hash }: ExactPlugin) => {
    const by = await staffCaller(ctx) ?? "system";
    await ctx.transaction(async (tx) => {
      const versions = tx.db.collection<PluginVersion>("pluginVersion");
      const same = await versions.findOne({ _id: hash });
      if (same && (same.plugin !== plugin || same.version !== version)) {
        throw invalid(`That content is ${same.plugin} ${same.version}`);
      }
      if (same && !same.withdrawn) return;
      const other = await versions.findOne({ plugin, version, withdrawn: { $exists: false } });
      if (other) {
        throw invalid(
          `${plugin} ${version} is approved with other content: take that approval back first`,
        );
      }
      await versions.replaceOne(
        { _id: hash },
        { _id: hash, plugin, version, by, at: new Date().toISOString() },
        { upsert: true },
      );
    });
    return { hash };
  },
});
