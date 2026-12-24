/**
 * Routines that start at a board's columns, read from their schedules' own
 * filters, whoever made them (this feature's form, a plugin, `routine.create`):
 * which boards and columns each is held to, and which of a board's fields it
 * names. Pure.
 */
import type { Routine, Schedule } from "pairz/features/routines/contract";

type Filter = Record<string, unknown>;

/** When a card enters a column, as `routine.create` takes it. */
export type Entering = Extract<Schedule, { kind: "event" }>;

/** A card made in a column of a board, or moved there; not one that only changes in it. */
export const entering = (board: string, column: string): Entering => ({
  kind: "event",
  on: ["card.created", "card.updated"],
  where: {
    "doc.board": board,
    "doc.column": column,
    $or: [{ changed: { $exists: false } }, { changed: "column" }],
  },
});

const objectOf = (value: unknown): Filter | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Filter
    : undefined;

/** What a filter holds a field to (`"a"`, `{ $eq }`, `{ $in }`), in it or in its `$and`; none, anything. */
function heldTo(where: Filter | undefined, path: string): string[] | undefined {
  if (!where) return undefined;
  if (Object.hasOwn(where, path)) {
    const condition = objectOf(where[path]);
    const values = condition ? condition.$eq ?? condition.$in : where[path];
    if (values !== undefined) return [values].flat().filter((v) => typeof v === "string");
  }
  for (const each of Array.isArray(where.$and) ? where.$and : []) {
    const held = heldTo(objectOf(each), path);
    if (held) return held;
  }
  return undefined;
}

/** What starts a routine, if it's a card: the boards and columns it's held to; none, any. */
export function cardsOf(
  { schedule }: Pick<Routine, "schedule">,
): { boards?: string[]; columns?: string[] } | undefined {
  if (schedule.kind !== "event" || !schedule.on.some((type) => type.startsWith("card."))) {
    return undefined;
  }
  return {
    boards: heldTo(schedule.where, "doc.board"),
    columns: heldTo(schedule.where, "doc.column"),
  };
}

/** Whether a routine starts on cards of this board. */
export const onBoard = (routine: Pick<Routine, "schedule">, board: string): boolean => {
  const cards = cardsOf(routine);
  return !!cards && (cards.boards?.includes(board) ?? true);
};

/** The columns a routine starts at, by id: none, for one that's not about a column. */
export const columnsOf = (routine: Pick<Routine, "schedule">): string[] =>
  cardsOf(routine)?.columns ?? [];

/** The board's fields a routine names, by id: in its filter, and in what's filled in. */
export function fieldsOf(routine: Routine): string[] {
  const where = routine.schedule.kind === "event" ? routine.schedule.where : undefined;
  const said = JSON.stringify([routine.text, routine.tool, routine.chatName]);
  return [
    ...new Set([
      ...[...JSON.stringify(where ?? {}).matchAll(/"doc\.fields\.([\w-]+)/g)].map((m) => m[1]),
      ...[...said.matchAll(/\{(?:card|doc)\.fields\.([\w-]+)/g)].map((m) => m[1]),
      ...(/^doc\.fields\.([\w-]+)/.exec(routine.key ?? "")?.slice(1) ?? []),
    ]),
  ];
}
