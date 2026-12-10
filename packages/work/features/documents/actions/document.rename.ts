/**
 * `document.rename`: a document's new title, as its next version (its text
 * as it is), by someone who may change it (the rules say).
 */
import { defineAction, people } from "pairz";
import { keyOf } from "../lib/text.ts";
import { commit, fail, load, plainly } from "../lib/write.ts";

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
    return await ctx.transaction(async (tx) => {
      const doc = await load(tx.db, input.document);
      return await commit(tx, doc, { title, text: doc.text, kind: "rename" }, {
        by: keyOf(ctx.actor!),
      });
    }).catch((error) => {
      throw plainly(error);
    });
  },
});
