/**
 * `document.create`: a new document in a space the person may write in (the
 * rules say), its first version: a title ("Untitled" until they name it)
 * and, if they start from something, its text.
 */
import { defineAction, people } from "pairz";
import { keyOf, UNTITLED } from "../lib/text.ts";
import { create, plainly } from "../lib/write.ts";

export default defineAction({
  description: "Makes a document in a space",
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    in: string;
    // At most TITLE characters (tests/documents/limits.test.ts).
    /** @maxLength 200 */
    title?: string;
    // At most 4 × LIMIT characters: LIMIT is in bytes (tests/documents/limits.test.ts).
    /** @maxLength 409600 */
    text?: string;
  }) => {
    const title = input.title?.trim() || UNTITLED;
    return await ctx.transaction((tx) =>
      create(tx, input.in, title, input.text ?? "", { by: keyOf(ctx.actor!) })
    ).catch((error) => {
      throw plainly(error);
    });
  },
});
