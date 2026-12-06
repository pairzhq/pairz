---
title: "Chapter 2: The board's data, and who sees it"
description: "The board's data: boards and cards typed in TypeScript, saved directly, and one rule at the data that filters every read and checks every write, whoever calls. Ana adds a card; Bruno, outside the space, doesn't see it."
section: Build Compass
order: 20
status: stable
---

# Chapter 2: The board's data, and who sees it

> Part 1 · Code: `chapter-2` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [a collection from its type](../../guides/the-compiler.md#a-collection-from-its-type),
> [collections](../../reference.md#collections), [rules](../../reference.md#rules-guard-and-labels),
> [who may call](../../reference.md#who-may-call-allow), [spaces](../../reference/plugins/spaces.md)

## The pain

Plans made in a chat scroll away. "Who's writing the launch post? Is it done?" means scrolling back
and hoping. Work that takes more than one message needs a place where its state is: a board, with
cards in columns.

And a team's board is the team's business. Bruno isn't on Launch, so he shouldn't see Launch's
cards. The usual fix is a check in every endpoint that reads cards. In an app an agent writes and
keeps changing, each new endpoint is one more place to forget it. In Compass, agents will read and
write cards themselves.

## The problem

You want the rule said once, where the data is, so it holds for every caller: the page, North, a
script, an assistant outside. Reads should come back already filtered, and writes should be checked.
You want every write held to the card's shape, with a refusal a form can show under the right field.
And you want none of it written again for each way in.

## The request

```text
Read node_modules/pairz/AGENTS.md, the-compiler.md ("A collection from its type"), reference.md
(Collections; "Rules: guard and labels"; "Who may call: allow") and the spaces plugin page. Add a
`board` plugin: `board` and `card` collections typed with `defineCollection<T>` (a subset of
`@pairz/work/contract`'s shapes, as `type` aliases in `contract.ts`), each with a named query,
shared in spaces, callable by people. Plain saves only: no Actions. Test over REST that Ana adds a card,
Bruno outside the space doesn't see it, an untitled card is refused by field, and a card in a
space Ana doesn't reach is refused.
```

The board is the one plugin of Compass you build by hand. Pairz has its own, in `@pairz/work`, and
chapter 20 swaps it in. Its shapes are the model here, so your board and Pairz's agree.

## The solution

Ten files change: `git diff chapter-1 chapter-2`. Five are the new `plugins/board/`.

### The shapes, in the contract

`plugins/board/contract.ts` holds the shapes other plugins may import:

```ts
/**
 * The board plugin's contract: the shapes of its documents, for plugins built on it. A `board`
 * and its `card`s both live `in` a space; the rest is reached by name, through the runtime.
 */

/** A column of a board: its id, kept when it's renamed, and its name. */
export type Column = {
  /** @minLength 1 */
  id: string;
  /** @minLength 1 */
  name: string;
};

/** A board in a space, with its columns, left to right. */
export type Board = {
  /** The space it's in. */
  in: string;
  /** @minLength 1 */
  name: string;
  description?: string;
  /** @minItems 1 */
  columns: Column[];
};

/** One real outcome on a board: in one of its columns, at an order there (lowest first). */
export type Card = {
  /** Its board's space. */
  in: string;
  /** Its board's id. */
  board: string;
  /** Its column's id. */
  column: string;
  /** Where it sits in its column: lowest first. */
  order: number;
  /** @minLength 1 */
  title: string;
  /** What it is, how we'll know it's done, what blocks it (Markdown). */
  description?: string;
  /**
   * Who owns it: `person:<id>` or `agent:<name>`.
   * @pattern ^(person|agent):.+$
   */
  assignee?: string;
};
```

- **No `_id`.** The runtime gives each document one.
- **`type`, not `interface`.** Chapter 4's card form, `RecordDialog`, takes a shape that fits
  `Record<string, unknown>`, and an `interface` doesn't. `@pairz/work`'s shapes are `type`s too.
- **No `by`, `at` or `updated`.** `@pairz/work`'s card has them; this one doesn't. The record
  already says who wrote what, and when. A plain save can't set "who made it" honestly, since the
  writer could put any name there: AGENTS.md keeps fields the server sets for an Action.
- **Constraints are JSDoc tags.** `@minLength 1`, `@minItems 1` and `@pattern` become the generated
  schema's rules. A field's comment becomes its description, which a model reads with the schema.

### Two collections, each with a query

`plugins/board/collections/card.ts`:

```ts
import { defineCollection } from "pairz";
import type { Card } from "../contract.ts";

export default defineCollection<Card>({
  indexes: [["board", "column"], ["in"]],
  queries: {
    /** A board's cards, lowest order first: each column shows its own in that order. */
    onBoard: {
      description: "A board's cards, in their order",
      input: {
        type: "object",
        properties: { board: { type: "string" } },
        required: ["board"],
        additionalProperties: false,
      },
      run: (cards, params: { board: string }) =>
        cards.find({ board: params.board }).sort({ order: 1 }).toArray(),
    },
  },
});
```

`collections/board.ts` is the same shape: `defineCollection<Board>`, an index on `in`, and the query
`board.inSpace`, the boards in a space by name.

- **The schema comes from the type.** `pairz gen` writes the collection's JSON Schema from `Card`,
  and the generated `pairz-env.d.ts` types `ctx.db.collection("card")` as `Card & { _id: string }`.
- **The query's `input` is written by hand.** The compiler writes schemas for collections and Action
  inputs, not for a query's parameters. Without `input`, a caller outside could send an operator
  object as `board` instead of an id.
- **The query doesn't filter by who's asking.** It asks for a board's cards. The rule below decides
  which of them the reader gets.

### One rule, at the data

`plugins/board/resources/shared.ts`:

```ts
/** The rule, at the data: a board and its cards live in a space (`in`), and its members reach them. */
export default { board: {}, card: {} };
```

That line is the whole access rule. The spaces plugin reads the `shared` resource: each named
collection's documents live `in` a space, and that space's members reach them. The runtime filters
every read by what the reader reaches, and checks that every write lands within the writer's reach,
whichever way the call came in.

### Who may call

`plugins/board/plugin.ts`:

```ts
import { people, type Plugin } from "pairz";

/** Boards and their cards, in spaces: people, and the agents and keys working for them. */
export default { requires: ["spaces"], defaults: { allow: people } } satisfies Partial<Plugin>;
```

- **`requires: ["spaces"]`:** the rule is the spaces plugin's, so the board needs it.
- **`defaults: { allow: people }`** says once who may call the plugin's queries, and later its
  Actions: a person, a key of theirs, or an agent working for a person. Which documents they then
  reach is the rule's business, not `allow`'s.

`app.ts` lists `board` after `devSignIn`, before `compass`, and `tests/describe.test.ts` lists it
beside `compass`.

### Saves from outside, in a test

This chapter is about plain saves from outside: a page or a script writing a card. So the test makes
them the way those do, over REST. `tests/kit.ts` gets one more helper:

```ts
/**
 * A request to the REST API as `actor`, as their page or a script of theirs sends it (`path`
 * under `/api/`), answered without a port: its status, and its JSON.
 */
async function rest(actor: Actor, method: string, path: string, body?: unknown) {
  const request = new Request(`http://localhost/api/${path}`, {
    method,
    headers: { [TEST_ACTOR]: JSON.stringify(actor), "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = await runtime.fetch(request);
  return { status: response.status, body: await response.json() };
}
```

`runtime.fetch` answers HTTP with no port. On the web, a sign-in cookie says who a request is. In a
test, `testWho` from `pairz/testing` believes the `TEST_ACTOR` header instead, so the kit adds it to
the plugins. It's for tests alone: in an app, it would let anyone be anyone.

`tests/02-board.test.ts` has two tests. The first checks who sees a card:

```ts
// Plain saves, over REST, as Ana: a board in Launch, then a card on it.
const made = await rest(ana, "POST", "collections/board", {
  in: launch,
  name: "Launch",
  columns: COLUMNS,
});
assert.equal(made.status, 201);
const board = made.body.insertedId;
const card = { in: launch, board, column: "todo", order: 1024, title: "Write the launch post" };
assert.equal((await rest(ana, "POST", "collections/card", card)).status, 201);

// The record: the card is Ana's.
const created = (await store.events(0)).find((e) => e.type === "card.created");
assert.equal(created?.actor?.id, "ana");

// Who sees it: whoever reaches Launch. Bruno isn't in it, until he is.
const titles = async (actor: Actor) =>
  (await runtime.query<Card[]>("card.onBoard", { board }, { actor })).map((c) => c.title);
assert.deepEqual(await titles(ana), ["Write the launch post"]);
assert.deepEqual(await titles(bruno), []);
assert.deepEqual((await rest(bruno, "GET", "collections/card")).body, []);
// Seated by the app's own code, as the kit seats editors: a manager invites people by email.
await runtime.call("member.set", {
  space: launch,
  member: { kind: "person", id: "bruno" },
  role: "viewer",
});
assert.deepEqual(await titles(bruno), ["Write the launch post"]);
```

The second checks what a write may not do:

```ts
// The schema: a card needs a title, and the refusal names the field.
const untitled = await rest(ana, "POST", "collections/card", { ...card, title: "" });
assert.equal(untitled.status, 400);
assert.equal(untitled.body.error.code, "invalid");
assert.equal(untitled.body.error.detail.field, "title");

// The rule: Ana can't put a card where she doesn't reach (Bruno's Personal space)…
const elsewhere = await rest(ana, "POST", "collections/card", {
  ...card,
  in: bruno.in,
  title: "Plan Bruno's week",
});
assert.equal(elsewhere.status, 403);
// …nor Bruno one in Launch, which he doesn't reach.
const outsider = await rest(bruno, "POST", "collections/card", { ...card, title: "Hi" });
assert.equal(outsider.status, 403);
```

### What Pairz guarantees

- **Reads come back filtered, and writes are checked, for every caller.** Bruno's `card.onBoard` and
  his `GET /api/collections/card` both return `[]`, with no filtering code anywhere. Once he's a
  member of Launch, he reads the card.
- **The schema holds for every write.** A missing or empty title is refused as `invalid`, with
  `detail.field: "title"`, so a form can show it under its field.
- **A write lands only within its writer's reach.** Anything else is a 403.
- **Every plain save is on the record as its writer's.** `card.created` names Ana.

## Review it

1. **No Action that only saves** (AGENTS.md: "Plain saves are collection writes": "Don't write an
   Action that only saves what it's given"). The diff has collections, a rule and queries, and no
   `actions/` folder.
2. **The rule is at the data, `shared` first** (AGENTS.md: "Rules at the data, `shared` first").
   It's `resources/shared.ts`. Nothing anywhere filters by who's asking.
3. **Who may call is said once** (AGENTS.md: "Say who may call a plugin's Actions and queries
   once"): `defaults: { allow: people }` in `plugin.ts`, not an `allow` on each query.
4. **The collections come from their types** (AGENTS.md: "A collection's schema from its type").
   `defineCollection<T>`, no `_id` in the type, constraints as JSDoc tags. Only the queries' `input`
   is written by hand.
5. **Other plugins can import only `contract.ts`** (AGENTS.md: "Plugins reach each other only
   through the runtime"). The shapes live there; `tests/boundaries.test.ts` checks it.
6. **Names match the reference and the `.d.ts`, not memory:** `defineCollection`, a query's
   `{ description, input, run }`, `testWho` and `TEST_ACTOR` from `pairz/testing`, and the REST
   paths `/api/collections/<name>` and `/api/queries/<collection>.<query>`.

## Check it works

```sh
npm run check
```

```text
✔ Ana writes in her Personal space; North answers, for her, on the record (93.647625ms)
✔ Ana adds a card to Launch's board; only those in Launch see it (81.735333ms)
✔ a card keeps to its schema, and lands only where its writer reaches (24.096917ms)
✔ each plugin imports another only through its contract, and requires it (1.321333ms)
✔ board describes itself without problems (1.318709ms)
✔ compass describes itself without problems (0.071208ms)
ℹ tests 6
ℹ pass 6
ℹ fail 0
```

Then a run. Start the server (`PORT=8902 npm start`), sign in Ana and Bruno by name
(`POST /signin/dev`), and send each one's requests with their session cookie:

```text
$ POST /api/actions/space.create {"name":"Launch"}   (Ana)
{"space":"9d65970b-6485-49c7-b62c-4ef45b9c2265"}
$ POST /api/collections/board   (Ana)
{"acknowledged":true,"insertedId":"e49e007c-8203-4d86-88c1-98416ea6c969"}
$ POST /api/collections/card   (Ana)
{"acknowledged":true,"insertedId":"ca8e365b-60bd-487d-8396-1763132b796c"}
$ POST /api/collections/card, no title   (Ana)
{"error":{"code":"invalid","message":"collection \"card\": False boolean schema. (#/title)","detail":{"field":"title"}}}
$ GET /api/queries/card.onBoard   (Ana)
[{"in":"9d65970b-…","board":"e49e007c-…","column":"todo","order":1024,"title":"Write the launch post","_id":"ca8e365b-…"}]
$ GET /api/queries/card.onBoard   (Bruno)
[]
$ POST /api/collections/card into Launch   (Bruno)
{"error":{"code":"forbidden","message":"That \"card\" document would be out of your reach."}}
```

<!-- rc.88: if the schema's words for a failed `minLength` or `pattern` improve, re-run and replace the output above and drop the next paragraph. -->

Look at `detail.field`, not the message. For a failed `minLength` or `pattern`, the schema checker
says "False boolean schema.", which helps nobody. `detail.field` is right every time, and AGENTS.md
has a form say each field's refusal its own way, by `detail.field` ("Validation errors come from
where the write is checked").

## What this unlocks

- **One rule for every way in.** Chapters 4 to 6 add the web, North's tools, a script and an
  assistant outside. None of them adds a filter.
- **Errors a form can place.** Every write the schema refuses names its field.
- **Shapes that match Pairz's.** They're a subset of `@pairz/work`'s, so chapter 20 can swap Pairz's
  board in for yours.

## Your challenge

A card's `assignee` must be `person:<id>` or `agent:<name>`. Ask your agent for a test that a card
with `assignee: "bruno"` is refused, naming `assignee` as its field, and that `person:bruno` is
accepted. Then review: did it add a check of its own anywhere, or let the schema do it?

Next, moving a card, which is more than a save.
