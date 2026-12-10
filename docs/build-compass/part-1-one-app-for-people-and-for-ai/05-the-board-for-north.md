---
title: "Chapter 5: The board for North"
description: "North gets the board's six tools, by @pairz/work's names: reads that show the model a board as text, plain saves as North for Ana, and move_card as the card.move Action. Every refusal reaches the model in words, and North can't work where Ana doesn't reach."
section: Build Compass
order: 50
status: stable
---

# Chapter 5: The board for North

> Part 1 · Code: `chapter-5` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [who, for whom, where](../../reference.md#who-for-whom-where),
> [contexts](../../reference.md#contexts), [chat](../../reference/features/chat.md)

## The pain

The quick way to give an agent your data is a tool that runs queries for it. The tool runs as the
app, so it reaches everything, and its checks are whatever someone copied from the endpoints. What
it hands back is raw JSON that the model has to make sense of. And when it fails, the model gets a
stack trace, or nothing.

## The problem

You want North to use the board the way Ana does: the same collections, the same `card.move`, the
same rule, on the record as North working for Ana. What North reads should be text written for a
model, with the ids it acts on. And a refusal should tell the model what went wrong, in words it can
act on.

## The request

```text
Read node_modules/pairz/AGENTS.md ("Rules: do this, not that" on tools, Views and where an agent
works), the-compiler.md ("A feature, end to end"), reference.md ("Who, for whom, where"; "Contexts") and the chat
feature page. Give the board feature @pairz/work's six tools: list_boards and read_board, which
only say which board; create_board, create_card and update_card as plain saves through ctx.db
where the chat is (or an `in` its work reaches, checked with workIn); and move_card as
{ action: "card.move" }. A tool:<name> View for each, a text View of a board, and the six in
North's tools.
```

A **tool** is something an agent can call: a name, a description and an input schema the model
reads, and code that runs when it calls. A tool's `tool:<name>` View is what the model reads back.

## The solution

Fourteen files change: `git diff chapter-4 chapter-5`.

### Six tools

`features/board/resources/tools.ts` fills chat's `tools` resource. Each tool works in its chat's
space, or another space named by `in`:

```ts
/** Every tool works in its chat's space, or another its work reaches, named by id. */
const IN = {
  type: "string",
  description: "Another space you can work in, by its id; without it, this chat's space.",
} as const;
```

A read only says which board. The reading is the View's:

```ts
read_board: tool({
  description:
    "Read a board (by its name or id; without one, the space's first): its columns, " +
    "and each column's cards in order, with their ids. Read it before you change it.",
  input: {
    type: "object",
    properties: { board: { type: "string", description: "Its name or id." }, in: IN },
  },
  run: async (input, ctx) => {
    const board = await boardIn(ctx, await spaceFor(ctx, input.in, "read"), input.board);
    return { board: board._id };
  },
}),
```

A save writes the collection with `ctx.db`, as North for Ana:

```ts
// A plain save: a card at the bottom of its column.
create_card: tool({
  description:
    "Add a card to a board: one real outcome, at the bottom of a column (the first, " +
    "unless named). Say in its description what done looks like.",
  input: {
    type: "object",
    properties: {
      title: { type: "string", minLength: 1 },
      description: { type: "string", description: "What done looks like; what blocks it." },
      board: { type: "string", description: "Its name or id; without it, the space's first." },
      column: { type: "string", description: "Its name or id; without it, the first." },
      in: IN,
    },
    required: ["title"],
  },
  run: async (input, ctx) => {
    const board = await boardIn(ctx, await spaceFor(ctx, input.in, "write"), input.board);
    const column = columnOn(board, input.column);
    const cards = ctx.db.collection("card");
    const others = byOrder(await cards.find({ board: board._id, column: column.id }).toArray());
    const { insertedId } = await cards.insertOne({
      in: board.in,
      board: board._id,
      column: column.id,
      order: orderAt(others, others.length).order,
      title: input.title,
      ...(input.description ? { description: input.description } : {}),
    });
    return { card: insertedId, board: board._id };
  },
}),
```

And a move is the Action:

```ts
// An Action, as a tool: its description and input are card.move's.
move_card: { action: "card.move" },
```

- **The names are `@pairz/work`'s.** `list_boards`, `read_board`, `create_board`, `create_card`,
  `update_card` and `move_card`. When chapter 20 swaps in Pairz's board, every agent's list of tools
  still holds.
- **Saves are plain saves.** `create_board`, `create_card` and `update_card` write with `ctx.db`,
  under the rules and the schema, as the agent for its person.
- **`update_card` names its fields.** It sets only the title, description and owner it was given,
  never a card's column or order, which are `card.move`'s:

  ```ts
  run: async ({ card, title, description, assignee, in: named }, ctx) => {
    const space = await spaceFor(ctx, named, "write");
    const cards = ctx.db.collection("card");
    const found = await cards.findOne({ _id: card, in: space });
    if (!found) throw refusal("not_found", `No card ${card} here: read_board lists their ids.`);
    // The fields it names, those given: never its column or order, which are card.move's.
    const given = Object.entries({ title, description, assignee }).filter(([, v]) => v != null);
    if (given.length) {
      await cards.updateOne({ _id: card }, { $set: Object.fromEntries(given) });
    }
    return { card, board: found.board };
  },
  ```

- **A tool's input is closed.** Pairz refuses a call that passes a field its input doesn't name,
  before the tool runs. So a model can't hand `update_card` a `column`: the whole call is refused,
  and the model reads why.
- **`move_card` is `card.move`.** The model is offered the Action's description and input, whose
  field comments become its descriptions, and the call runs the Action as North. Its schema isn't
  written twice.
- **Each returns ids.** `{ board }` or `{ card, board }`, never prose. The View turns them into what
  the model reads.

`card.move` changes by one word in this chapter: its result also names `board`, so `move_card`'s
View can show the board.

### Where a tool works

`features/board/lib/tools.ts` holds what the tools share:

```ts
/** A refusal for the model: public, so its words reach it, and it can act on them. */
export const refusal = (code: "invalid" | "not_found" | "forbidden", words: string) =>
  failure(code, words, { public: true });
```

```ts
/** Where a tool works: the space its call names (`in`), else its chat's; refused in words. */
export async function spaceFor(ctx: ToolContext, named: unknown, verb: WorkVerb): Promise<string> {
  const where = await workIn(ctx, named, verb);
  if (typeof where === "string") throw refusal("forbidden", where);
  return where.in;
}
```

- **`workIn` decides where.** It's chat's: the chat's space, or the `in` the model named if North's
  work reaches it. When it doesn't, `workIn` answers in words written for a model, and the tool
  throws them as a public failure.
- **Boards and columns by id or by name.** `boardIn` and `columnOn` match either, in any case. When
  nothing matches, the refusal lists what's there:
  `“Launch” has no column “later”. Its columns: To
  do [todo], Doing [doing], Done [done].`
- **Nothing catches.** A refusal fails the call, and the model reads `Error:` and the words. That
  includes a write that needs the person's approval (`needs_approval`): AGENTS.md says to let it
  through to the turn, which asks the person.

`feature.ts` now says `requires: ["spaces", "chat"]`. The board imports chat's contract (`tool`,
`workIn`), and its tools are chat's resource, so it says so; `tests/boundaries.test.ts` holds it to
that.

### What North reads

`features/board/views/board.ts` is the board as text for a model:

```ts
import type { ViewContext } from "pairz";
import type { Card } from "../contract.ts";

/**
 * `board`: a board as a model reads it, with the ids it acts on: each column (its id, for
 * move_card), and its cards in order. Read as the viewer: what they don't reach isn't there.
 */
export default function board(item: { _id: string }, ctx: ViewContext): string {
  const found = ctx.db.collection("board").findOne({ _id: item._id });
  const cards =
    ctx.db.collection("card").query<(Card & { _id: string })[]>("onBoard", { board: item._id })
      .value ?? [];
  if (found.status === "ready" && !found.value) return `No board ${item._id} here.`;
  const it = found.value;
  if (!it) return "";
  const columns = it.columns.map((column) => {
    const here = cards.filter((c) => c.column === column.id);
    const lines = here.map((c) => `- [${c._id}] ${c.title}${c.assignee ? ` (${c.assignee})` : ""}`);
    return [`## ${column.name} [${column.id}]`, ...(lines.length ? lines : ["(empty)"])].join("\n");
  });
  return [`Board “${it.name}” [${it._id}]`, ...columns].join("\n\n");
}
```

`features/board/views/tool/read_board.ts` is the-compiler.md's tool View ("A feature, end to end"):

```ts
import type { ViewContext } from "pairz";

/**
 * What the model reads after a board's tool: the board as it is now. A failed call's output is
 * its error's words: passed on as they are.
 */
export default (call: { output: string }, ctx: ViewContext) =>
  call.output.startsWith("Error:")
    ? call.output
    : ctx.show("board", { _id: (JSON.parse(call.output) as { board: string }).board });
```

`create_board`, `create_card`, `update_card` and `move_card` show the same View, each in one line:
`export { default } from "./read_board.ts";`. `list_boards` has its own, the space's boards with
their ids and columns. So after every change, North reads the board as it is now. This is what it
reads after `create_card`:

```text
Board “Launch” [fdeb7074-…]

## To do [todo]
- [ce03badc-…] Write the launch post

## Doing [doing]
(empty)

## Done [done]
(empty)
```

The record and the model see different things, each the right one. The record keeps what the tool
returned (`{"board":"…"}`). The model reads the View's text.

### North

`features/compass/resources/agents.ts` gives North the six, by name, and one line of production
Compass's instructions:

```ts
/** What North works with: the board's tools, by name (the board feature offers them). */
const BOARD = [
  "list_boards",
  "read_board",
  "create_board",
  "create_card",
  "update_card",
  "move_card",
];
```

```text
3. Anything longer than one step goes on the space's board, with "done when" in its description.
   Read the board before you change it, and move a card when its work moves.
```

### The test

`tests/05-north-board.test.ts` scripts North over two turns. The script is the test's own list of
moves, and it grows once the test knows the card's id, as a model learns it by reading:

```ts
// The record: the card is North's work, for Ana, in Launch.
const created = (await store.events(0)).find((e) => e.type === "card.created");
assert.equal(created?.actor?.kind, "agent");
assert.equal(created?.actor?.id, "north");
assert.equal(personOf(created?.actor), "ana");
assert.equal(created?.actor?.in, launch);
const card = created!.data._id as string;

// What North read after its call: the board as its tool View shows it, with the ids it acts on.
const board1 = [
  `Board “Launch” [${board}]`,
  `## To do [todo]\n- [${card}] Write the launch post`,
  "## Doing [doing]\n(empty)",
  "## Done [done]\n(empty)",
].join("\n\n");
assert.equal(north.sent[1].messages.at(-1)?.text, board1);

// "Start it.": North moves the card by the id it read, through the Action, as Ana's agent.
script.push({ tool: "move_card", input: { card, column: "doing" } }, "Started.");
await runtime.call("chat.send", { thread, text: "Start it." }, { actor: here });
await runtime.idle();
const moved = (await store.events(0)).find(
  (e) => e.type === "action.started" && e.data.action === "card.move",
);
assert.equal(moved?.actor?.id, "north");
assert.equal(personOf(moved?.actor), "ana");
```

The second test asks North, from Ana's Personal space, to add a card in Bruno's. North reads
`Error:` and the words, and no card is made.

The third asks North to mark a card done, and North, scripted, tries the edit tool with a column and
an order:

```ts
// Asked to finish it, North tries the edit tool with a column and an order: refused whole.
script.push(
  { tool: "update_card", input: { card, title: "Launch post", column: "done", order: 1 } },
  "Done.",
);
await runtime.call("chat.send", { in: launch, text: "Mark it done." }, { actor: here });
await runtime.idle();
assert.match(
  north.sent[3].messages.at(-1)?.text ?? "",
  /^Error: update_card input: field "column" is not allowed; the allowed fields are .+ \(#\/column\)$/,
);
```

The whole call is refused: the card keeps its title and its column, and the tally counts nothing.
Moving a card is `move_card`'s, which is `card.move`.

### What Pairz guarantees

- **An agent writes as itself, for its person, where its chat is.** The card's `card.created` names
  `{ kind: "agent", id: "north", for: ana, in: launch }`. No line of the tool says so.
- **An agent reaches what its person reaches, within where it works.** From Ana's Personal space,
  North reaches every space she does, and no further. Asked to write in Bruno's Personal space,
  `workIn` refuses before any write. Had a tool skipped `workIn`, the rules would still refuse the
  write.
- **The same Action and the same rule, for the model.** `move_card` is `card.move`, with its checks
  and its words. The card rule holds for the tools' plain saves too.
- **What the model reads is a View.** Chat shows the model `tool:<name>` for each call's result.
- **An MCP server won't start with a tool that has no View.** Chapter 6 relies on that.

## Review it

1. **A tool that's an Action is `{ action }`, not a second schema** (AGENTS.md: "A tool can be an
   Action, by name"): `move_card`.
2. **A tool that only saves writes the collection, and names what it changes** (the same rule: "A
   tool's input takes only the fields it names"; and "Don't write an Action that only saves what
   it's given"). `create_card` and `update_card` use `ctx.db`; `update_card` sets its named fields,
   never a column or an order.
3. **Each tool has a `tool:<name>` View, short text with ids** (AGENTS.md: "A View for whatever
   anyone reads, a model included"). A failed call's words are passed on, not thrown again.
4. **Where is `workIn`, never a space taken from somewhere else** (AGENTS.md: "Who acts… Where:
   `ctx.in`. A tool works where its chat is"; reference: "Tools that take a space (`in`) work there:
   check it with `workIn`").
5. **Refusals for a model are public failures, and nothing catches them** (AGENTS.md: "Errors for
   callers are `failure(code, message, { public: true })`"; "don't catch it, let it through to the
   turn").
6. **A feature imports another only through its contract, and requires it** (AGENTS.md: "Features
   reach each other only through the runtime"). `tool` and `workIn` come from
   `pairz/features/chat/contract`, and `requires` lists `chat`. Names match the reference and the
   `.d.ts`, not memory: `tool`, `workIn`, `ToolContext`, `WorkVerb`.

## Check it works

```sh
npm run check
```

The two new tests, and the totals:

```text
✔ North adds a card and starts it, for Ana, reading the board after each (163.127458ms)
✔ North can't work in a space Ana doesn't reach (48.261667ms)
✔ update_card changes a card's words, never where it is: that's card.move's (56.187375ms)
ℹ tests 14
ℹ pass 14
ℹ fail 0
```

What a model reads when a tool is refused, in four cases: a space Ana doesn't reach, a card that
isn't there, a column the board doesn't have, and a field the tool doesn't take:

```text
Error: You can't change anything in the space "personal:bruno" from this conversation. From your person's Personal space you reach every space they do; from any other, only that space and what it draws on. To have work done elsewhere, send it to whoever answers there (send_message's space or thread).
Error: No card nope here.
Error: “Launch” has no column “later”. Its columns: To do [todo], Doing [doing], Done [done].
Error: update_card input: field "column" is not allowed; the allowed fields are card, title, description, assignee, in (#/column)
```

Each says what's wrong and what to do instead, so the model can try again.

Then a run, offline (`PORT=8905 npm start`, Ana signed in by name, ids shortened). Without a key,
Pairz's offline model calls a tool, with no input, when the message names it:

```text
$ POST /api/actions/space.personal  {}
$ POST /api/collections/board  {"in":"personal:ana","name":"Launch","columns":[…]}
$ POST /api/collections/card  {"in":"personal:ana","board":"<id>","column":"todo","order":1024,"title":"Write the launch post"}
$ POST /api/actions/chat.send  {"in":"personal:ana","text":"North, read board please."}
$ GET /api/queries/message.history
ana: North, read board please.
north:
  ↳ read_board({}) →
    {"board":"<id>"}
north: The tool says: Board “Launch” [<id>]

## To do [todo]
- [<id>] Write the launch post
…
```

The run calls `space.personal` first: a person's Personal space exists once it's first asked for,
and the page's `start` asks. Offline, only `list_boards` and `read_board` work in a real chat, since
the other tools need input. With a key, try "Put the launch post on the board, then start it." in
the browser, and watch the Board tab follow.

## What this unlocks

- **North works the board under Ana's rules.** It adds, edits and moves cards as North for Ana, and
  the record says so.
- **One Action for people and agents.** The Move menu and `move_card` are the same `card.move`.
- **Tools ready for outside assistants.** Every tool has a View, which chapter 6's MCP server needs.

## Your challenge

Give North `delete_card`. Ask your agent for it, then review: is it a plain `deleteOne` through
`ctx.db`, in the space `spaceFor` gives? Does it have a `tool:delete_card` View? Is it in North's
`tools`? And what does North read when the card isn't there?

Next, every way in, on one record.
