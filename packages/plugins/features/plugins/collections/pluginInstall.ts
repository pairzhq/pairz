/**
 * Plugins installed, one record for each and where it is (`space`: a space's
 * id, or `*`, the whole org, with `scope: "org"`): which version, each
 * part's id by the plugin's name for it, and a hash of each as it was
 * installed, which tells a part someone changed since. It's its space's:
 * everyone there reads it, and those who manage the space change it, by
 * `plugin.install`. The whole org's say which of the app's agents join its
 * new spaces (`team`, which spaces reads: its `orgTeams` resource), and which
 * of them the org took off.
 */
import { defineCollection, type Infer } from "pairz";
import type { SCOPE, STATE } from "../lib/state.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had. Code
// reads a record as the contract's `Install`.
interface InstallFields {
  // The plugin's name and what people call it, its version, and a hash of all its files: an exact
  // version, whatever it says it is.
  plugin: string;
  title: string;
  version: string;
  digest: string;
  scope: Infer<typeof SCOPE>;
  space: string;
  // Who installed it: `person:ana`.
  by: string;
  state: Infer<typeof STATE>;
  // Why it stopped, while it's `installing`; empty once it went on.
  problem?: string;
  // By kind (`agents`), then by the plugin's name for each: its id, and its hash as installed.
  parts: Record<string, unknown>;
  hashes: Record<string, unknown>;
  // Those that were there before the plugin, which removing it leaves.
  found?: Record<string, unknown>;
  // The whole org's: the agents it brings to every space, `{ agent, off? }`, in order.
  team?: { agent: string; off?: boolean; [field: string]: unknown }[];
  // Those about to be made, by whom and since when, until their ids are kept.
  tried: Record<string, unknown>;
  // How many times it changed: a change is made only from what the record says now.
  /** @integer */
  rev: number;
  at: string;
  installed?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<InstallFields>({ indexes: [["space"]] });
