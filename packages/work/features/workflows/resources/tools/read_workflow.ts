/**
 * `read_workflow`, for agents: a workflow's own fields and its columns in order, with the cards seen
 * here, each with its id and what it holds, and what a card entering one starts; or one card whole,
 * with what it points to and what points to it. Of a finished column
 * it's the latest, the last finished on top, and older ones are read by asking for more.
 */
import { namesFor } from "pairz/features/spaces/contract";
import { tool, workIn } from "pairz/features/chat/contract";
import type { Card, Links, Pointing, Workflow, WorkflowField } from "../../contract.ts";
import { onWorkflow, valueSaid } from "../../lib/workflow-fields.ts";
import { countSaid, LATEST } from "../../lib/cards.ts";
import { dueSaid, todayOf } from "../../lib/dates.ts";
import { shownIn } from "../../lib/order.ts";
import { assigneeSaid, peopleIn, type Someone } from "../../lib/people.ts";
import { named } from "../../lib/said.ts";
import { inWords, usesOf } from "../../lib/uses.ts";
import {
  cardFound,
  cardsOn,
  type Ctx,
  ELSEWHERE,
  fieldsSaid,
  gist,
  type In,
  inSpace,
  linkSaid,
  linksOn,
  seenSaid,
  workflowNamed,
} from "../../lib/tools.ts";

/** A card as `read_workflow` lists it: id, title, owner, labels, due, fields, a line of its text. */
function cardLine(
  card: Card,
  fields: WorkflowField[],
  people: Someone[],
  today: string,
  done: boolean,
  names: Record<string, string>,
  /** What it points to, and whose it is, when that's not only this space's. */
  { to = [], whose = "", whole = false }: {
    to?: Links["to"];
    whose?: string;
    /** Its text in full. */
    whole?: boolean;
  } = {},
): string {
  const parts = [
    `- [${card._id}] ${card.title}`,
    assigneeSaid(card.assignee, people, names),
    ...(card.labels?.length ? [`labels: ${card.labels.join(", ")}`] : []),
    ...(card.due ? [dueSaid(card.due, today, done)] : []),
    ...(whose ? [`of ${whose}`] : []),
    ...fields.flatMap((f) => {
      if (f.type === "card") {
        const its = to.filter((link) => link.field === f.id);
        return its.length ? [`${f.name}: ${its.map((l) => linkSaid(l.card)).join(", ")}`] : [];
      }
      const value = card.fields?.[f.id];
      return value === undefined ? [] : [`${f.name}: ${gist(valueSaid(f, value))}`];
    }),
  ];
  const about = whole ? card.description?.trim() : gist(card.description);
  return parts.join(" · ") + (about ? whole ? `\n\n${about}` : `\n  ${about}` : "");
}

export default tool({
  code: true,
  annotations: { readOnly: true },
  offer: inSpace,
  description:
    "Read a workflow in this space, its board (by its name or id; without one, the space's " +
    "first): its own fields, and its columns in order, with their cards, each with its id, " +
    "title, owner, labels, due date, fields and a line of its description, and which columns " +
    "start work when a card enters them. A finished column has its latest on top. Read it before " +
    "you change it. With card, that card alone: all it says, and the cards it points to or that point to it." +
    ELSEWHERE,
  run: async ({ workflow: typed, card, latest = LATEST, in: there }: {
    in?: In;
    /** Its name or id. */
    workflow?: string;
    /**
     * How many of the latest cards of a finished column: 50, unless given.
     * @integer
     * @minimum 1
     */
    latest?: number;
    /** One card, by its id or title, whole: nothing else of the workflow. */
    card?: string;
  }, ctx) => {
    const where = await workIn(ctx, there, "read");
    if (typeof where === "string") return where;
    const space = where.in;
    if (card !== undefined) {
      const on = typed ? await workflowNamed(ctx, space, typed) : undefined;
      if (typeof on === "string") return on;
      const found = await cardFound(ctx, space, card, on);
      return typeof found === "string" ? found : await whole(ctx, space, found);
    }
    const workflow = await workflowNamed(ctx, space, typed);
    if (typeof workflow === "string") return workflow;
    const [{ cards, older }, uses, [seen]] = await Promise.all([
      cardsOn(ctx, space, workflow, latest),
      usesOf(ctx, workflow),
      seenSaid(ctx, space, [workflow.in], [workflow]),
    ]);
    const [people, pointing, whose] = await Promise.all([
      peopleIn(ctx, space, [...new Set(cards.flatMap((c) => c.in))]),
      onWorkflow(workflow).some((f) => f.type === "card")
        ? ctx.db.collection("card").query<Pointing>("pointing", { cards: cards.map((c) => c._id) })
        : {} as Pointing,
      seenSaid(ctx, space, cards.map((c) => c.own), [workflow]),
    ]);
    const more = new Map(
      cards.map((c, i) => [c._id, { to: pointing[c._id], whose: whose[i] }]),
    );
    // Cards' owners since gone from the space: by their names still.
    const gone = await namesFor(
      ctx,
      cards.flatMap((c) =>
        c.assignee?.startsWith("person:") && !people.some((p) => p.key === c.assignee)
          ? [c.assignee]
          : []
      ),
    );
    const today = todayOf();
    const fields = onWorkflow(workflow);
    const sections = workflow.columns.map((column) => {
      const here = shownIn(column, cards.filter((c) => c.column === column.id));
      const done = column.stage === "done";
      const starts = [...new Set(uses.filter((u) => u.starts && u.column === column.id))]
        .map((u) => u.name);
      return [
        `## ${column.name} (${countSaid(here.length, older.includes(column.id))})`,
        ...(starts.length ? [`A card that enters it starts ${inWords(starts)}.`] : []),
        ...(here.length
          ? here.map((c) => cardLine(c, fields, people, today, done, gone, more.get(c._id)))
          : ["(empty)"]),
        ...(older.includes(column.id)
          ? [`There are older ones below these: to read them, give latest: ${latest * 2}.`]
          : []),
      ].join("\n");
    });
    const total = countSaid(cards.length, older.length > 0);
    return [
      `Workflow ${named(workflow)}: ${workflow.columns.length} columns, ${total} card${
        total === "1" ? "" : "s"
      }${workflow.archived ? " (archived)" : ""}.`,
      ...(seen ? [`Seen by ${seen}; these are the cards seen here.`] : []),
      ...(workflow.description ? [`About: ${gist(workflow.description, 600)}`] : []),
      ...(fields.length ? [`Fields: ${fieldsSaid(fields)}`] : []),
      `Columns' ids: ${workflow.columns.map((c) => c.id).join(", ")}`,
      "",
      ...sections,
    ].join("\n");
  },
});

/** One card: all it says, what it points to, and what points to it. */
async function whole(
  ctx: Ctx,
  space: string,
  { card, workflow }: { card: Card; workflow: Workflow },
): Promise<string> {
  const column = workflow.columns.find((c) => c.id === card.column) ?? workflow.columns[0];
  const [{ to, from, more }, people, gone, [whose]] = await Promise.all([
    linksOn(ctx, card),
    peopleIn(ctx, space, card.in),
    namesFor(ctx, card.assignee?.startsWith("person:") ? [card.assignee] : []),
    seenSaid(ctx, space, [card.own], [workflow]),
  ]);
  const line = cardLine(
    card,
    onWorkflow(workflow),
    people,
    todayOf(),
    column.stage === "done",
    gone,
    { to, whose, whole: true },
  );
  return [
    `Card in ${column.name} — on ${named(workflow)}.`,
    line,
    ...(from.length
      ? [
        "",
        `Linked from${more ? " (the latest)" : ""}:`,
        ...from.map((l) => `- ${linkSaid(l.card)}${l.field ? `, as its ${l.field}` : ""}`),
      ]
      : []),
  ].join("\n");
}
