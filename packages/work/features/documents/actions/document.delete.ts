/**
 * `document.delete`: a document gone, with every version of it and who had
 * it open, by someone who may write in every space that sees it (the rules
 * say). In one commit.
 */
import { defineAction, people } from "pairz";
import { changing, fail } from "../lib/write.ts";

export default defineAction({
  description: "Deletes a document and its history",
  allow: people,
  run: async (ctx, input: {
    /** @minLength 1 */
    document: string;
  }) => {
    return await changing(ctx, input.document, async (tx, doc) => {
      // What's part of it first: it's reached through it.
      const { deletedCount } = await tx.db.collection("documentVersion").deleteMany({
        document: doc._id,
      });
      await tx.db.collection("documentPresence").deleteMany({ document: doc._id });
      const gone = await tx.db.collection("document").deleteOne({ _id: doc._id });
      if (!gone.deletedCount) {
        throw fail(
          doc.in.includes("*")
            ? "All spaces see this document: only the org's owners and admins delete it."
            : doc.in.length > 1
            ? "Only someone who may write in every space that sees this document deletes it."
            : "You can read this document but not delete it: an editor or a manager of its space can.",
          "forbidden",
        );
      }
      return { deleted: true, title: doc.title, versions: deletedCount };
    });
  },
});
