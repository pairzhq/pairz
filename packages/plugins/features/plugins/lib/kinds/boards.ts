/** Boards (`board.create`), with the columns and fields the plugin says. */
import type { BoardSaid } from "../manifest.ts";
import { idsOf } from "../ids.ts";
import { madeSince, only, type Part, type PartKind, type Place } from "./kind.ts";

type Board = { name: string; description?: string; columns: unknown[]; fields?: unknown[] };
type Its = Part & { said: BoardSaid };

const input = ({ said: { key: _, fields, ...said } }: Its, { space }: Place) => ({
  ...said,
  in: space,
  ...(fields?.length ? { fields } : {}),
});

/** A name given twice, as a board tells its columns and fields apart. */
const twice = (names: string[]): string | undefined => {
  const plain = names.map((name) => idsOf([name], "column")[0]);
  return names.find((_, i) => plain.indexOf(plain[i]) !== i);
};

export const boards: PartKind<Its> = {
  kind: "boards",
  on: (app) => !!app.actions["board.create"],
  parts: ({ manifest }) =>
    (manifest.boards ?? []).map((said, i) => ({
      key: said.key,
      title: said.name,
      at: `plugin.json: boards[${i}]`,
      said,
    })),
  action: "board.create",
  input,
  check({ said: { columns, fields = [] } }, _place, _app, tell) {
    const column = twice(columns);
    if (column) tell(".columns", `two are called "${column}"`);
    const field = twice(fields.map((f) => f.name));
    if (field) tell(".fields", `two are called "${field}"`);
    fields.forEach(({ type, options }, i) => {
      if ((type === "choice") !== !!options) {
        tell(`.fields[${i}]`, "a choice has options, and only a choice");
      }
    });
  },
  async create(ctx, part, place, tried) {
    const name = part.said.name.trim();
    const made = tried && await madeSince(ctx, "board", place, name, tried);
    return {
      id: made ?? (await ctx.call<{ board: string }>("board.create", input(part, place))).board,
    };
  },
  read: async (ctx, id) =>
    only(await ctx.db.collection<Board>("board").findOne({ _id: id }), [
      "name",
      "description",
      "columns",
      "fields",
    ]),
  remove: (ctx, id) => ctx.call("board.delete", { board: id }),
};
