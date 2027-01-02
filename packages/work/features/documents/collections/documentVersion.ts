/**
 * Every save of a document, as it was then: its `version`, title and text,
 * who saved it and when (an agent, for whom), how (`kind`: made, saved,
 * renamed, restored from an older one, or an agent's write, append or edit;
 * `merged` when it was saved over someone else's changes, line by line), and
 * what changed (`added` and `removed` lines). It's part of the document, so
 * it's read and written as the document is; its `_id` is
 * `<document>:<version>`, so a version is had once. A long text is stored
 * once by its content (the runtime's blobs), so a version that keeps it
 * costs little.
 *
 * Its query `history` (`{ document }`) lists them newest first, without
 * their text: what a document's History shows.
 */
import { defineCollection, people } from "pairz";

import type { Without } from "../lib/text.ts";

export { versionId } from "../lib/text.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface VersionFields {
  document: string;
  // Where the document is (spaces' `placeOf`): the one space that sees it, or itself.
  in: string;
  /**
   * @integer
   * @minimum 1
   */
  version: number;
  title: string;
  text: string;
  // Who saved it: `person:ana`, `agent:north`; for an agent, the person it worked for.
  by: string;
  for?: string;
  at: string;
  kind: "create" | "save" | "rename" | "restore" | "write" | "append" | "edit";
  // Saved over others' changes since `base`, the version it started from, merged by line.
  merged?: boolean;
  /** @integer */
  base?: number;
  // Restored: the version it brought back.
  /** @integer */
  from?: number;
  // Lines added and removed since the version before.
  /** @integer */
  added: number;
  /** @integer */
  removed: number;
  // The title before, when this one changed it.
  renamed?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type DocumentVersion = VersionFields & { _id: string };

/** A version as History lists it: without its text. */
export type Saved = Without<DocumentVersion, "text">;

export default defineCollection<VersionFields>({
  indexes: [["document", "version"], ["in"]],
  queries: {
    history: {
      description: "A document's versions, newest first, without their text",
      allow: people,
      run: async (versions, params: { document: string; limit?: number }) => {
        if (typeof params?.document !== "string") return [];
        const found = await versions.find(
          { document: params.document },
          { sort: { version: -1 }, ...(params.limit ? { limit: Number(params.limit) } : {}) },
        );
        return found.map(({ text: _, ...v }) => v as Saved);
      },
    },
  },
});
