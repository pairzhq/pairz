/**
 * Plugins brought from outside to a space, one record each (`_id`, as its
 * install's: `<plugin>@<space>`): the copy that's approved, which is what
 * `plugin.install` and `plugin.update` go by, and one that waits for a yes.
 * Each copy says exactly what it is: where from, at which commit or version,
 * a hash of its files, its license, what was left out, who brought it and who
 * approved it. Their files are `pluginCopy`'s. Read and written by the
 * plugins' Actions alone, as the system, for who may.
 */
import { defineCollection } from "pairz";

// Its fields' comments are `//`: a doc comment would be a description its schema never had. Code
// reads a record as the contract's `Import`.
interface ImportFields {
  plugin: string;
  title: string;
  space: string;
  // Who asked for it first, and when.
  by: string;
  at: string;
  approved?: Record<string, unknown>;
  waiting?: Record<string, unknown>;
  // When its source was last asked for something newer, and what's wrong with it since.
  checked?: string;
  problem?: string;
  // Its source took it down.
  gone?: string;
  // The version someone last said no to.
  refused?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ImportFields>({ events: false, indexes: [["space"]] });
