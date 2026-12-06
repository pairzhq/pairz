/**
 * `document.rename`: a document's new title, as its next version (its text
 * as it is), by someone who may change it (the rules say).
 */
import { defineAction, people } from "pairz";
import { keyOf, TITLE } from "../lib/text.ts";
import { commit, fail, load, plainly } from "../lib/write.ts";

export default defineAction({
  description: "Renames a document",
  input: {
    type: "object",
    properties: {
      document: { type: "string", minLength: 1 },
      title: { type: "string", maxLength: TITLE },
    },
    required: ["document", "title"],
    additionalProperties: false,
  },
  allow: people,
  run: async (ctx, input) => {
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
