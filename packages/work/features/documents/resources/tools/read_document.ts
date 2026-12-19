/**
 * `read_document`, for agents: a document of this space, by its title or id;
 * an old version too.
 */
import { namesFor } from "pairz/features/spaces/contract";
import { tool, workIn } from "pairz/features/chat/contract";
import { type DocumentVersion, versionId } from "../../collections/documentVersion.ts";
import { kb } from "../../lib/text.ts";
import { ELSEWHERE, type In, inSpace, link, named, when } from "../../lib/tools.ts";
import { agentNamer, nameOf, peopleOf } from "../../lib/who.ts";

export default tool({
  code: true,
  annotations: { readOnly: true },
  offer: inSpace,
  description: "Read a document of this space, by its title or id: its text (Markdown), with " +
    "its version and who saved it. With version, an older one, as it was then." + ELSEWHERE,
  run: async ({ document, version, in: there }: {
    /**
     * Its title or id.
     * @minLength 1
     */
    document: string;
    /**
     * An older version (default: now).
     * @integer
     * @minimum 1
     */
    version?: number;
    in?: In;
  }, ctx) => {
    const where = await workIn(ctx, there);
    if (typeof where === "string") return where;
    const space = where.in;
    const doc = await named(ctx.db, space, document);
    if (typeof doc === "string") return doc;
    const name = agentNamer(ctx);
    const old = version && version !== doc.version
      ? await ctx.db.collection<DocumentVersion>("documentVersion").findOne({
        _id: versionId(doc._id, version),
      })
      : undefined;
    if (version && version !== doc.version && !old) {
      return `${link(doc)} has no version ${version}: it's at version ${doc.version}.`;
    }
    const shown = old
      ? { title: old.title, text: old.text, by: old.by, at: old.at }
      : { title: doc.title, text: doc.text, by: doc.savedBy, at: doc.savedAt };
    const names = await namesFor(ctx, peopleOf([shown.by]));
    const head = old
      ? `${link({ ...doc, title: shown.title })} · version ${version} of ${doc.version}, an old ` +
        `one (read it without version for now) · saved by ${nameOf(shown.by, name, names)} ` +
        when(shown.at)
      : `${link(doc)} · version ${doc.version} · ${kb(doc.size)} · saved by ` +
        `${nameOf(shown.by, name, names)} ${when(shown.at)}`;
    return `${head}\n\n${shown.text.trim() ? shown.text : "(It's empty.)"}`;
  },
});
