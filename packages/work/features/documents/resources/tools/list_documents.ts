/** `list_documents`, for agents: this space's documents, latest saved first. */
import { namesFor } from "pairz/features/spaces/contract";
import { tool, workIn } from "pairz/features/chat/contract";
import type { Document } from "../../collections/document.ts";
import { excerptOf, kb } from "../../lib/text.ts";
import { ELSEWHERE, type In, inSpace, link, when } from "../../lib/tools.ts";
import { agentNamer, nameOf, peopleOf } from "../../lib/who.ts";

export default tool({
  code: true,
  annotations: { readOnly: true },
  offer: inSpace,
  description: "List this space's documents, latest saved first: each one's title (a link to " +
    "it), version, size, who saved it last and when, and how it opens. Read one with " +
    "read_document before you change it." + ELSEWHERE,
  run: async ({ in: there }: { in?: In }, ctx) => {
    const where = await workIn(ctx, there);
    if (typeof where === "string") return where;
    const space = where.in;
    const docs = await ctx.db.collection<Document>("document").find({ in: space }, {
      sort: { savedAt: -1 },
    });
    if (!docs.length) return "No documents here yet. write_document makes one.";
    const name = agentNamer(ctx);
    const names = await namesFor(ctx, peopleOf(docs.map((d) => d.savedBy)));
    return `Documents here (${docs.length}), latest saved first:\n` + docs.map((d) => {
      const opens = excerptOf(d.text, d.title, 160);
      return [
        `- ${link(d)} · id ${d._id} · version ${d.version} · ${kb(d.size)} · saved by ` +
        `${nameOf(d.savedBy, name, names)} ${when(d.savedAt)}`,
        ...(opens ? [`  opens: ${opens}`] : []),
      ].join("\n");
    }).join("\n");
  },
});
