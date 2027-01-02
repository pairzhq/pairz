/**
 * What workflows are called, in what's stored: up to rc.134 they went by
 * their view's name, `board`. Each collection that says it, this feature's
 * and others', is made to say it as it is now as a store first opens with
 * this release (`reshapes`, in feature.ts), and back for going back to the
 * one before.
 *
 * Only what's a name changes: a tool an agent lists, an event a routine
 * starts on, a card's field in a filter, a part filled in (`{card.board}`). A
 * workflow and a card also say who sees them as a list now, where they said
 * the one space they were in; back, a list keeps its first space.
 * What people and agents wrote stays as they wrote it, and so does the
 * record: old events keep their names, and a past call its own. Pure.
 */
import type { Doc, Reshape } from "pairz";

type Json = Record<string, unknown>;

/** The names with it in them: tools, Actions and events. */
const NAMES = [
  "list_boards",
  "read_board",
  "create_board",
  "update_board",
  "board.create",
  "board.update",
  "board.delete",
  "board.created",
  "board.updated",
  "board.deleted",
];
/** What a developer's key may use besides: the collection, and Views. */
const USED = [
  "board",
  "board.inline",
  "board.cards",
  "board.step",
  "boards.tab",
  "boards.palette",
];

/** One way or the other: what each name becomes. */
type Way = {
  from: "board" | "workflow";
  to: "board" | "workflow";
  names: Record<string, string>;
  used: Record<string, string>;
};

const wayOf = (from: Way["from"], to: Way["to"]): Way => {
  const each = (all: string[]) =>
    Object.fromEntries(
      all.map((name) => [name.replace("board", from), name.replace("board", to)]),
    );
  return { from, to, names: each(NAMES), used: each([...NAMES, ...USED]) };
};
const NOW = wayOf("board", "workflow");
const BEFORE = wayOf("workflow", "board");

const object = (value: unknown): value is Json =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** A value with each text and each key that's one of `names` as it's called there, however deep. */
function deep<T>(value: T, names: Record<string, string>): T {
  const called = (text: string) => Object.hasOwn(names, text) ? names[text] : text;
  if (typeof value === "string") return called(value) as T;
  if (Array.isArray(value)) return value.map((one) => deep(one, names)) as T;
  if (!object(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, one]) => [called(key), deep(one, names)]),
  ) as T;
}

/** What only some hold, when it's there. */
const field = <T>(doc: Json, name: string, make: (value: T) => unknown): Json =>
  doc[name] === undefined ? {} : { [name]: make(doc[name] as T) };

/** Whether events are cards': only there is `doc.board` a card's. */
const cards = (on: unknown) => [on ?? []].flat().some((type) => String(type).startsWith("card."));

/** What starts on events, or is charged for them, and which of them (`on`, `where`, `once`). */
const onEvents = <T extends Json>(one: T, { from, to, names }: Way): T =>
  deep(one, cards(one.on) ? { ...names, [`doc.${from}`]: `doc.${to}` } : names);

/** The tools that take a workflow. */
const TAKES = /^(read_board|update_board|read_workflow|update_workflow|(create|update|move)_card)$/;

/** A tool's call: the tool, and the workflow it's given; one through `call_tool`, the one it makes. */
function call<T extends Json>(one: T, way: Way): T {
  const name = String(one.name);
  const input = one.input;
  if (!object(input)) return deep({ ...one }, way.names);
  if (name === "call_tool") {
    const { name: tool, input: given } = call({ name: input.name, input: input.arguments }, way);
    return { ...one, input: { ...input, name: tool, ...(given ? { arguments: given } : {}) } };
  }
  return {
    ...one,
    name: way.names[name] ?? name,
    input: TAKES.test(name)
      ? Object.fromEntries(Object.entries(input).map((e) => e[0] === way.from ? [way.to, e[1]] : e))
      : input,
  };
}

/** The parts of a card, or of a workflow, a text has filled in: `{card.board}`, `{board.name}`. */
const parts = (text: string, on: unknown, { from, to }: Way): string =>
  text.replaceAll(`{${from}.`, `{${to}.`)
    .replace(
      /\{(card|doc)\.(board|workflow)(?=[.}])/g,
      (written, name, path) =>
        path === from && (name === "card" || cards(on)) ? `{${name}.${to}` : written,
    );

/** The same, in every text of a tool's input. */
function partsIn(value: unknown, on: unknown, way: Way): unknown {
  if (typeof value === "string") return parts(value, on, way);
  if (Array.isArray(value)) return value.map((one) => partsIn(one, on, way));
  if (!object(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, one]) => [key, partsIn(one, on, way)]),
  );
}

/** What other features keep that says it: which of their documents, and what of each as `way` calls it. */
type Says = { where?: Reshape["where"]; as(doc: Json, way: Way): Json };

/** What was asked, and what was let: whether to take off a field that's in use. */
const asked: Says = {
  where: { work: "board" },
  as: ({ work, on }, { from, to }) =>
    work === from ? { work: to, on: String(on).replace(`${from}:`, `${to}:`) } : {},
};

const SAYS: Record<string, Says> = {
  // When it starts, and what it does then.
  routine: {
    as: (doc, way) => {
      const on = (doc.schedule as Json | undefined)?.on;
      return {
        ...field<Json>(doc, "schedule", (schedule) => onEvents(schedule, way)),
        ...field<string>(doc, "text", (text) => parts(text, on, way)),
        ...field<string>(doc, "chatName", (name) => parts(name, on, way)),
        ...field<Json>(doc, "tool", (tool) => partsIn(call(tool, way), on, way)),
      };
    },
  },
  // A run whose tool waits for a yes makes that call again.
  routineRun: {
    where: { outcome: "waiting" },
    as: (doc, way) =>
      doc.outcome === "waiting" ? field<Json>(doc, "call", (one) => call(one, way)) : {},
  },
  // An agent's step that waits for an answer makes the calls that asked again. Any other is the
  // past.
  message: {
    where: { "awaits.0": { $exists: true } },
    as: (doc, way) =>
      (doc.awaits as unknown[] | undefined)?.length
        ? field<Json[]>(doc, "toolCalls", (all) => all.map((one) => call(one, way)))
        : {},
  },
  approval: asked,
  grant: asked,
  agent: { as: (doc, { names }) => field(doc, "tools", (tools) => deep(tools, names)) },
  priceRule: { as: onEvents },
  // What a developer's key may use, by name: each of its lists.
  api_key: {
    as: (doc, { used }) =>
      field<Json>(
        doc,
        "scope",
        (scope) =>
          Object.fromEntries(Object.entries(scope).map(([use, list]) => [use, deep(list, used)])),
      ),
  },
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A document of `collection` with what it says of workflows said the other way; itself, if nothing. */
function renamed<T extends Json>(collection: string, doc: T, way: Way): T {
  const now = { ...doc, ...SAYS[collection]?.as(doc, way) };
  return same(now, doc) ? doc : now;
}

/** `doc`, another feature's, as this release says it; with `back`, as the one before did. */
export const saidAs = <T extends Json>(collection: string, doc: T, back = false): T =>
  renamed(collection, doc, back ? BEFORE : NOW);

/** A workflow as rc.134 had it: in one space, and a card's links to others off it. */
const aBoard = ({ watch: _, watching: __, ...workflow }: Doc): Doc => ({
  ...workflow,
  in: [workflow.in].flat()[0],
  ...(Array.isArray(workflow.fields)
    ? {
      fields: workflow.fields.map((field) =>
        field.type === "card" ? { ...field, removed: true } : field
      ),
    }
    : {}),
});

/** How everything stored that says `board` comes to say `workflow`, and back. */
export const reshapes: Record<string, Reshape> = {
  "board.workflow": {
    collection: "board",
    to: "workflow",
    doc: (workflow) =>
      typeof workflow.in === "string" ? { ...workflow, in: [workflow.in] } : undefined,
    back: (workflow) => Array.isArray(workflow.in) ? aBoard(workflow) : undefined,
  },
  "card.workflow": {
    collection: "card",
    doc: ({ board, ...card }) =>
      board === undefined
        ? undefined
        : { ...card, workflow: board, in: [card.in], own: [card.in] },
    back: ({ workflow, own, ...card }) =>
      workflow === undefined
        ? undefined
        : { ...card, board: workflow, in: (own as string[])[0] },
  },
  ...Object.fromEntries(
    Object.entries(SAYS).map(([collection, { where }]): [string, Reshape] => {
      const as = (way: Way) => (doc: Doc) => {
        const now = renamed(collection, doc, way);
        return now === doc ? undefined : now;
      };
      return [`${collection}.workflow`, {
        collection,
        ...(where ? { where } : {}),
        doc: as(NOW),
        back: as(BEFORE),
      }];
    }),
  ),
};
