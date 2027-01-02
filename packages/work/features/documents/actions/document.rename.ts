/**
 * `document.rename`: a document's new title, as its next version (its text
 * as it is), by someone who may change it (the rules say).
 */
import { defineAction, people } from "pairz";
import { keyOf } from "../lib/text.ts";
import { changing, commit, fail } from "../lib/write.ts";

export default defineAction({
  description: "Renames a document",
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    document: string;
    // At most TITLE characters (tests/documents/limits.test.ts).
    /** @maxLength 200 */
    title: string;
  }) => {
    const title = input.title.trim();
    if (!title) throw fail("A document needs a title.", "invalid");
    return await changing(
      ctx,
      input.document,
      (tx, doc) =>
        commit(tx, doc, { title, text: doc.text, kind: "rename" }, { by: keyOf(ctx.actor!) }),
    );
  },
});
