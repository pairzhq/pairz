/**
 * Cards as others show them: what a card points to and what points to it,
 * each read as whoever asks. What they don't see, or whose workflow they don't,
 * is only that it's there: never which, nor what it's called.
 */
import type { ReadContext } from "pairz";
import type {
  Card,
  Link,
  LinkedCard,
  Links,
  NamedSpace,
  Pointing,
  Workflow,
} from "../contract.ts";
import type { CardLink } from "../collections/cardLink.ts";
import { onWorkflow } from "./workflow-fields.ts";

/** How many of what points to a card are read, unless more are asked for. */
export const LATEST_LINKS = 50;

type Reads = Pick<ReadContext, "db" | "call">;

/** These cards as links show them, by their ids: those the asker sees, in a workflow they see. */
export async function shownAs(ctx: Reads, cards: Card[]): Promise<Map<string, LinkedCard>> {
  const on = new Map(
    (await workflowsOf(ctx, cards.map((card) => card.workflow))).map((w) => [w._id, w]),
  );
  const watched = [...on.values()].filter((w) => w.watch?.length).map((w) => w._id);
  const spaces = watched.length
    ? await ctx.call<Record<string, NamedSpace[]>>("workflow.spaces", { workflows: watched })
    : {};
  return new Map(cards.flatMap((card): [string, LinkedCard][] => {
    const workflow = on.get(card.workflow);
    const column = workflow?.columns.find((c) => c.id === card.column) ?? workflow?.columns[0];
    if (!workflow || !column) return [];
    return [[card._id, {
      _id: card._id,
      title: card.title,
      own: card.own,
      workflow: {
        _id: workflow._id,
        name: workflow.name,
        ...(spaces[workflow._id] ? { spaces: spaces[workflow._id] } : {}),
      },
      column: { name: column.name, stage: column.stage },
    }]];
  }));
}

const workflowsOf = async (ctx: Reads, ids: string[]): Promise<Workflow[]> =>
  ids.length
    ? await ctx.db.collection<Workflow>("workflow").find({ _id: { $in: [...new Set(ids)] } })
    : [];

/** A link, and the card at its other end, when its reader sees it. */
const link = (row: CardLink, card?: LinkedCard): Link => ({
  _id: row._id,
  ...(card ? { card } : {}),
});

/** What each of these cards points to, by its id: of those the asker sees, and only as far. */
export async function pointingOf(
  ctx: Reads,
  asked: string[],
): Promise<Pointing> {
  const cards = ctx.db.collection<Card>("card");
  const ids = async (all: string[]) =>
    all.length ? await cards.find({ _id: { $in: [...new Set(all)] } }) : [];
  const these = await ids(asked);
  if (!these.length) return {};
  const { to } = await ctx.call<{ to: CardLink[] }>("card.linked", {
    cards: these.map((card) => card._id),
  });
  const seen = await shownAs(ctx, await ids(to.map((row) => row.to)));
  const all: Pointing = {};
  for (const row of to) {
    (all[row.from] ??= []).push({ ...link(row, seen.get(row.to)), field: row.field });
  }
  return all;
}

/** A card's links, both ways, for one its asker sees: none, otherwise. */
export async function linksOf(
  ctx: Reads,
  card: string,
  latest = LATEST_LINKS,
): Promise<Links> {
  const cards = ctx.db.collection<Card>("card");
  if (!await cards.findOne({ _id: card })) return { to: [], from: [] };
  const rows = await ctx.call<{ to: CardLink[]; from: CardLink[] }>("card.linked", {
    cards: [card],
    latest: latest + 1,
  });
  const from = rows.from.slice(0, latest);
  const ids = [...new Set([...rows.to.map((r) => r.to), ...from.map((r) => r.from)])];
  const seen = await shownAs(ctx, ids.length ? await cards.find({ _id: { $in: ids } }) : []);
  // The field each does so by, as its own workflow calls it: theirs to know with the card.
  const on = await workflowsOf(
    ctx,
    from.flatMap((r) => seen.has(r.from) ? [r.workflow] : []),
  );
  return {
    to: rows.to.map((row) => ({ ...link(row, seen.get(row.to)), field: row.field })),
    from: from.map((row) => {
      const field = seen.has(row.from)
        ? onWorkflow(on.find((w) => w._id === row.workflow) ?? {}).find((f) => f.id === row.field)
        : undefined;
      return { ...link(row, seen.get(row.from)), ...(field ? { field: field.name } : {}) };
    }),
    ...(rows.from.length > latest ? { more: true as const } : {}),
  };
}
