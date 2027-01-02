/**
 * Workflows (`workflow.create`), with the columns and fields the plugin says. They
 * hold people's work, so they outlast the plugin: another version adds the
 * columns, fields and options it brings and takes none away, and one left by
 * an install that was removed is used again by the next.
 */
import type { Context } from "pairz";
import type { Seen } from "pairz/features/spaces/contract";
import type { WorkflowSaid } from "../manifest.ts";
import { idsOf } from "../ids.ts";
import { allHave } from "../record.ts";
import { only, type Part, type PartKind, type Place } from "./kind.ts";

type Workflow = {
  in: Seen;
  name: string;
  description?: string;
  columns: { id: string; name: string }[];
  fields?: {
    id: string;
    name: string;
    type: string;
    removed?: true;
    options?: { id: string; name: string; removed?: true }[];
  }[];
  archived?: string;
};
type Its = Part & { said: WorkflowSaid };

const input = ({ said: { key: _, columns, fields, ...said } }: Its, place: Place) => ({
  ...said,
  in: place.in,
  columns: columns.map((name) => ({ name })),
  ...(fields?.length ? { fields } : {}),
});

/** A column, a field: its id, and how `workflow.update` takes it. */
type Entry = { id: string; given: Record<string, unknown> };

/** `there`, with each of `news` put after what the plugin says before it. */
function added(there: Entry[], said: string[], news: Entry[]): Entry[] {
  const all = [...there];
  for (const one of news) {
    const before = said.slice(0, said.indexOf(one.id)).reverse()
      .find((id) => all.some((a) => a.id === id));
    all.splice(before ? all.findIndex((a) => a.id === before) + 1 : 0, 0, one);
  }
  return all;
}

/** Those the plugin says by the ids their names make: `{ "to-do": "To do" }`. */
const byId = <T>(ids: string[], all: readonly T[]) =>
  new Map(all.map((one, i) => [ids[i], one] as const));
const columnsSaid = ({ columns }: WorkflowSaid) => byId(idsOf(columns, "column"), columns);
const fieldsSaid = ({ fields = [] }: WorkflowSaid) =>
  byId(idsOf(fields.map((f) => f.name), "field"), fields);

/**
 * What a workflow takes to have what this version brings: the columns, fields
 * and options the version before didn't have. One that did and isn't there
 * any more was taken off by its people, and stays off.
 */
function brought(workflow: Workflow, said: WorkflowSaid, before: WorkflowSaid) {
  const news = <T>(now: Map<string, T>, was: Map<string, T>, there: Entry[]) =>
    [...now].filter(([id]) => !was.has(id) && !there.some((one) => one.id === id));

  const columns = workflow.columns.map(({ id, name }) => ({ id, given: { id, name } }));
  const cols = columnsSaid(said);
  const newColumns = news(cols, columnsSaid(before), columns)
    .map(([id, name]) => ({ id, given: { name } }));

  const [now, was] = [fieldsSaid(said), fieldsSaid(before)];
  const fields = (workflow.fields ?? []).filter((field) => !field.removed)
    .map(({ id, name, options }) => {
      const [mine, past] = [now.get(id), was.get(id)];
      const kept = (options ?? []).filter((one) => !one.removed);
      const more = past
        ? (mine?.options ?? []).filter((one) =>
          !past.options?.includes(one) && !kept.some((k) => k.name === one)
        )
        : [];
      return {
        id,
        given: {
          id,
          name,
          ...(mine && past && mine.type !== past.type ? { type: mine.type } : {}),
          ...(more.length ? { options: [...kept, ...more.map((one) => ({ name: one }))] } : {}),
        },
      };
    });
  const newFields = news(now, was, fields).map(([id, { options, ...field }]) => ({
    id,
    given: { ...field, ...(options ? { options: options.map((name) => ({ name })) } : {}) },
  }));
  const changed = fields.some(({ given }) => "type" in given || "options" in given);
  const all = (entries: Entry[]) => entries.map(({ given }) => given);
  return {
    ...(newColumns.length ? { columns: all(added(columns, [...cols.keys()], newColumns)) } : {}),
    ...(newFields.length || changed
      ? { fields: all(added(fields, [...now.keys()], newFields)) }
      : {}),
  };
}

const workflowOf = (ctx: Context, id: string) =>
  ctx.db.collection<Workflow>("workflow").findOne({ _id: id }) as Promise<Workflow | null>;

/** A name given twice, as a workflow tells its columns and fields apart. */
const twice = (names: string[]): string | undefined => {
  const plain = names.map((name) => idsOf([name], "column")[0]);
  return names.find((_, i) => plain.indexOf(plain[i]) !== i);
};

export const workflows: PartKind<Its> = {
  kind: "workflows",
  of: "workflow",
  on: (app) => !!app.actions["workflow.create"],
  parts: ({ manifest }) =>
    (manifest.workflows ?? []).map((said, i) => ({
      key: said.key,
      title: said.name,
      at: `plugin.json: workflows[${i}]`,
      said,
    })),
  action: "workflow.create",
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
  lasting: {
    async add(ctx, id, { said }, before) {
      const workflow = await workflowOf(ctx, id);
      const more = workflow ? brought(workflow, said, before as WorkflowSaid) : {};
      if (Object.keys(more).length) await ctx.call("workflow.update", { workflow: id, ...more });
    },
    async again(ctx, id, list) {
      const workflow = await workflowOf(ctx, id);
      if (!workflow || !allHave(list, workflow.in)) return false;
      if (workflow.archived) await ctx.call("workflow.update", { workflow: id, archived: false });
      return true;
    },
  },
  create: async (ctx, part, place) => ({
    id: (await ctx.call<{ workflow: string }>("workflow.create", input(part, place))).workflow,
  }),
  read: async (ctx, id) =>
    only(await workflowOf(ctx, id), ["name", "description", "columns", "fields"]),
  would: ({ said }) => ({ name: said.name, description: said.description ?? "" }),
  update: (ctx, id, { said: { name, description = null } }) =>
    ctx.call("workflow.update", { workflow: id, name, description }),
};
