/**
 * `workflow.renamed`: a document another feature keeps, with what it says of
 * workflows said as this release does, or, with `back`, as the one before
 * did, when they went by `board` (lib/renamed.ts). For a feature that keeps
 * something worked out from such a document, as plugins do a hash of what
 * they made: it brings that up to date as its own upgrade. Changes nothing.
 */
import { defineAction } from "pairz";
import { saidAs } from "../lib/renamed.ts";

export default defineAction({
  description: "Says a document as workflows are called now, or were before they had their name",
  record: false,
  // No `allow`: only code calls it.
  run: (_ctx, { collection, doc, back }: {
    collection: string;
    doc: Record<string, unknown>;
    back?: boolean;
  }) => saidAs(collection, doc, back),
});
