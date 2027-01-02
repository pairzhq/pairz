/**
 * `document.create`: a new document in a space the person may write in, or
 * for all of them (`in: "*"`), by who runs the org: its first version, a title ("Untitled" until they name it)
 * and, if they start from something, its text.
 */
import { defineAction, people } from "pairz";
import { keyOf, UNTITLED } from "../lib/text.ts";
import { create } from "../lib/write.ts";

/** @minLength 1 */
type Space = string;

export default defineAction({
  description: "Makes a document in a space",
  allow: people,
  run: async (ctx, input: {
    // Where: a space's id, `*`, a channel several spaces see; or the list of who sees it.
    in: Space | Space[];
    // At most TITLE characters (tests/documents/limits.test.ts).
    /** @maxLength 200 */
    title?: string;
    // At most 4 × LIMIT characters: LIMIT is in bytes (tests/documents/limits.test.ts).
    /** @maxLength 409600 */
    text?: string;
  }) => {
    const title = input.title?.trim() || UNTITLED;
    return await create(ctx, input.in, title, input.text ?? "", { by: keyOf(ctx.actor!) });
  },
});
