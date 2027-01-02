/** `list_documents`, for agents: this space's documents, latest saved first: the last of them, or more. */
import { listedFrom, namesFor } from "pairz/features/spaces/contract";
import { tool, workIn } from "pairz/features/chat/contract";
import type { Document } from "../../collections/document.ts";
import { excerptOf, kb } from "../../lib/text.ts";
import { ELSEWHERE, type In, inSpace, link, when } from "../../lib/tools.ts";
import { agentNamer, nameOf, peopleOf } from "../../lib/who.ts";

/** How many it lists, unless asked for more. */
export const LATEST = 50;

export default tool({
  code: true,
  annotations: { readOnly: true },
  offer: inSpace,
  description: "List this space's documents, latest saved first: each one's title (a link to " +
    "it), version, size, who saved it last and when, and how it opens. Read one with " +
    "read_document before you change it. Only the latest 50, unless you say how many." + ELSEWHERE,
  run: async ({ latest = LATEST, in: there }: {
    /**
     * How many of them, the latest (50).
     * @integer
     * @minimum 1
     */
    latest?: number;
    in?: In;
  }, ctx) => {
    const where = await workIn(ctx, there);
    if (typeof where === "string") return where;
    // One more than it lists says whether there are older ones.
    const found = await ctx.db.collection<Document>("document").find(listedFrom(where.in, ctx), {
      sort: { savedAt: -1 },
      limit: latest + 1,
    });
    const docs = found.slice(0, latest);
    const older = found.length > latest;
    if (!docs.length) return "No documents here yet. write_document makes one.";
    const name = agentNamer(ctx);
    const names = await namesFor(ctx, peopleOf(docs.map((d) => d.savedBy)));
    return `Documents here (${docs.length}${older ? "+" : ""}), latest saved first:\n` +
      docs.map((d) => {
        const opens = excerptOf(d.text, d.title, 160);
        return [
          `- ${link(d)} · id ${d._id} · version ${d.version} · ${kb(d.size)} · saved by ` +
          `${nameOf(d.savedBy, name, names)} ${when(d.savedAt)}`,
          ...(opens ? [`  opens: ${opens}`] : []),
        ].join("\n");
      }).join("\n") +
      (older ? `\nThere are older ones: to list them, give latest: ${latest * 2}.` : "");
  },
});
