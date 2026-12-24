/**
 * The files of a plugin brought from outside, one document for each copy
 * (`_id`: its import's, then the hash of its files), as they were when it was
 * brought: what's read before it's approved is what's installed, whatever its
 * source says by then. Read and written by the plugins' Actions alone.
 */
import { defineCollection } from "pairz";

interface CopyFields {
  import: string;
  // A list, since a path may be anything a field's name can't.
  files: { path: string; text: string }[];
  at: string;
}

export type CopyDoc = CopyFields & { _id: string };

export default defineCollection<CopyFields>({ events: false, indexes: [["import"]] });
