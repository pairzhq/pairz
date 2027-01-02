/** `list_workflows`, for agents: the workflows seen here, with how many cards each column holds. */
import { tool, workIn } from "pairz/features/chat/contract";
import type { Workflow } from "../../contract.ts";
import { countSaid } from "../../lib/cards.ts";
import { named } from "../../lib/said.ts";
import {
  cardsOn,
  ELSEWHERE,
  gist,
  hereSaid,
  type In,
  inSpace,
  seenSaid,
  workflowsOf,
} from "../../lib/tools.ts";

export default tool({
  code: true,
  annotations: { readOnly: true },
  offer: inSpace,
  description:
    "List the workflows in this conversation's space (a workflow is columns that cards go " +
    "through; its board shows them): each one's name, link, who else sees it, and how many of this space's cards are in each column (50+: that many and older ones). Read one with read_workflow." +
    ELSEWHERE,
  run: async (input: { in?: In }, ctx) => {
    const where = await workIn(ctx, input.in, "read");
    if (typeof where === "string") return where;
    const space = where.in;
    const workflows = await workflowsOf(ctx, space);
    const here = await hereSaid(ctx, space);
    if (!workflows.length) return `No workflows in ${here} yet. Make one with create_workflow.`;
    const whose = await seenSaid(ctx, space, workflows.map((w) => w.in), workflows);
    const line = async (w: Workflow) => {
      const { cards, older } = await cardsOn(ctx, space, w);
      const columns = w.columns.flatMap((c) => {
        const n = cards.filter((card) => card.column === c.id).length;
        return n ? [`${c.name} ${countSaid(n, older.includes(c.id))}`] : [];
      });
      const total = countSaid(cards.length, older.length > 0);
      return `- ${named(w)}: ` +
        (cards.length
          ? `${total} card${total === "1" ? "" : "s"} (${columns.join(", ")})`
          : "no cards yet") +
        (whose[workflows.indexOf(w)] ? `; seen by ${whose[workflows.indexOf(w)]}` : "") +
        (w.description ? `. ${gist(w.description, 120)}` : "");
    };
    const active = workflows.filter((w) => !w.archived);
    const archived = workflows.filter((w) => w.archived);
    return [
      `${active.length} workflow${active.length === 1 ? "" : "s"} in ${here}:`,
      ...await Promise.all(active.map(line)),
      ...(archived.length ? ["Archived:", ...await Promise.all(archived.map(line))] : []),
    ].join("\n");
  },
});
