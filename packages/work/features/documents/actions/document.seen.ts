/**
 * `document.seen`: who sees a document, as `seen.set` has checked it, which calls it (nobody from
 * outside). Its versions say where it is (spaces' `placeOf`): when that changes, one space's become
 * several spaces' or back, each says so, a page at a time, each page's next asked for in its own
 * commit, so one with many is never held whole and a stop in the middle goes on from there. Until
 * a version does, nobody new reads it.
 */
import { defineAction } from "pairz";
import type { Document } from "../collections/document.ts";
import { placeIn } from "../lib/write.ts";

/** How many versions a commit rewrites. */
const PAGE = 200;

export default defineAction({
  description: "Shows a document to other spaces, its history with it (spaces' seen.set calls it)",
  // Its caller may take their own space off, and no other: `seen.set` has said so.
  as: "documents",
  atomic: true,
  run: async (ctx, { id, in: list }: {
    /** @minLength 1 */
    id: string;
    // The spaces that see it from now on; none, going on with its versions.
    in?: string[];
  }) => {
    await ctx.transaction(async (tx) => {
      const docs = tx.db.collection<Document>("document");
      if (list) await docs.updateOne({ _id: id }, { $set: { in: list } });
      const doc = await docs.findOne({ _id: id });
      if (!doc) return;
      const place = placeIn(doc);
      const versions = tx.db.collection("documentVersion");
      const behind = await versions.find({ document: id, in: { $ne: place } }, {
        sort: { version: -1 },
        limit: PAGE,
        projection: { _id: 1 },
      });
      if (!behind.length) return;
      await versions.updateMany({ _id: { $in: behind.map((one) => one._id) } }, {
        $set: { in: place },
      });
      if (behind.length === PAGE) {
        tx.schedule("document.seen", { id }, { at: Date.now(), id: `document.seen:${id}` });
      }
    });
    return null;
  },
});
