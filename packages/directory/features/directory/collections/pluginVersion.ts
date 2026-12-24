/**
 * Plugin versions staff approved to set prices, each by the hash of its
 * content (`_id`): a rule in one decides what customers pay, so staff approve
 * exactly what they read, and a plugin whose content changed, even under the
 * same version, is another that nobody approved. An approval taken back stays
 * here, with who took it back.
 */
import { defineCollection } from "pairz";
import type { ExactPlugin } from "../lib/plugins.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface PluginVersionFields {
  plugin: string;
  version: string;
  // The staff member who approved it, and when.
  by: string;
  at: string;
  // Who took the approval back, and when; none: it stands.
  withdrawnBy?: string;
  withdrawn?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type PluginVersion = PluginVersionFields & { _id: string };

export default defineCollection<PluginVersionFields>({
  indexes: [["plugin"]],
  queries: {
    /**
     * Whether an exact version is approved now, to set prices. The system's:
     * orgs ask through their `directory` resource.
     */
    approved: {
      description: "Whether an exact version of a plugin is approved, to set prices",
      run: async (versions, { plugin, version, hash }: ExactPlugin) =>
        !!await versions.findOne({
          _id: hash,
          plugin,
          version,
          withdrawn: { $exists: false },
        }),
    },
  },
});
