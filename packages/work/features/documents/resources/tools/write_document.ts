/** `write_document`, for agents: a new document, or one replaced whole. */
import { tool, workIn } from "pairz/features/chat/contract";
import type { Document } from "../../collections/document.ts";
import {
  answer,
  author,
  change,
  ELSEWHERE,
  fold,
  type In,
  inSpace,
  link,
} from "../../lib/tools.ts";
import { create } from "../../lib/write.ts";

export default tool({
  code: true,
  offer: inSpace,
  description: "Make a new document in this space (title and text), or, naming one with " +
    "document, replace its whole text (and title, if given). To change part of one, prefer " +
    "edit_document or append_document: they keep what others wrote. Markdown." + ELSEWHERE,
  // Limits written out: TITLE and 4 × LIMIT (tests/documents/limits.test.ts keeps them alike).
  run: async ({ title, text, document, in: there }: {
    in?: In;
    /**
     * Its title.
     * @maxLength 200
     */
    title?: string;
    /**
     * Its whole text, in Markdown.
     * @maxLength 409600
     */
    text: string;
    /** An existing document to replace (its title or id). Leave out to make one. */
    document?: string;
  }, ctx) => {
    if (document) {
      return await change(
        ctx,
        document,
        () => ({ title: title?.trim() || undefined, text }),
        "write",
        there,
      );
    }
    const where = await workIn(ctx, there, "write");
    if (typeof where === "string") return where;
    const space = where.in;
    const name = title?.trim();
    if (!name) return "A new document needs a title.";
    return await ctx.transaction(async (tx) => {
      const taken = (await tx.db.collection<Document>("document").find({ in: space }))
        .find((d) => fold(d.title) === fold(name));
      if (taken) {
        return `There's a document called that here already: ${link(taken)} (id ` +
          `${taken._id}, version ${taken.version}). Read it, then change it with ` +
          "edit_document or append_document, or replace it whole with write_document and " +
          "document; or give the new one another title.";
      }
      return answer(await create(tx, space, name, text, author(ctx)), true);
    });
  },
});
