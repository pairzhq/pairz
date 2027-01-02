/**
 * Plugins installed, one record each: who has it (`in`: a space, several or
 * all of them), which version, each part's id by the plugin's name for it, a
 * hash of each as the plugin wrote it, which tells a part someone changed
 * since, and what whoever installed it said yes to. Everyone who sees it
 * reads it, and those who manage every space that does change it, by
 * `plugin.install`, `plugin.update`, `seen.set` and `plugin.remove`, which
 * leaves it saying what stays. But its hashes, which only these Actions
 * read: a hash of a price that says what it costs the business tells it to
 * whoever tries enough of them.
 */
import { defineCollection, type Infer } from "pairz";
import type { STATE } from "../lib/state.ts";

// Code reads a record as the contract's `Install`.
interface InstallFields {
  // Who has it, and so sees it: spaces' list.
  in: string[];
  // The plugin's name and what people call it, its version, and a hash of all its files: an exact
  // version, whatever it says it is.
  plugin: string;
  title: string;
  version: string;
  digest: string;
  // Who installed it: `person:ana`.
  by: string;
  state: Infer<typeof STATE>;
  // By kind (`agents`), then by the plugin's name for each: its id, its hash as the plugin wrote
  // it, and what it was written from.
  parts: Record<string, unknown>;
  hashes: Record<string, unknown>;
  said: Record<string, unknown>;
  // What it reaches and charges, as someone last said yes to.
  agreed: Record<string, unknown>;
  // Those that were there before the plugin, which removing it leaves; an agent it brought to more
  // spaces, the list it had.
  found: Record<string, unknown>;
  at: string;
  installed?: string;
  updated?: string;
}

export default defineCollection<InstallFields>({
  indexes: [["in"]],
  private: ["agreed", "hashes", "said"],
});
