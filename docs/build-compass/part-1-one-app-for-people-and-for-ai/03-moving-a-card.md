---
title: "Chapter 3: Moving a card: an Action, a rule, a Processor"
description: "Moving a card is more than a save: an Action that places it among its neighbours in one transaction, a rule at the data that lets only that Action move a card and keeps every card in one of its board's columns, and a Processor that counts what's done, however a card moved."
section: Build Compass
order: 30
status: stable
---

# Chapter 3: Moving a card: an Action, a rule, a Processor

> Part 1 · Code: `chapter-3` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [Actions](../../reference.md#actions),
> [a grant and a transaction](../../reference.md#a-grant-and-a-transaction-for-the-whole-action),
> [Processors](../../reference.md#processors), [rules](../../reference.md#rules-guard-and-labels),
> [an Action's input from its type](../../guides/the-compiler.md#an-actions-input-from-its-type)

## The pain

Moving a card isn't a save. It means finding where its neighbours are, picking a place between them,
sometimes renumbering a crowded column, and checking that the column is one the board has. If each
caller does that itself (the page, North's tool, a script), two of them will do it differently. Two
moves at the same moment can land in the same place.

And then the team wants to know how much is done. A count kept inside the page's move code misses
every card that reached Done some other way.

## The problem

You want the move written once, and called by everyone. You want what must always be true of a card
(it's on a board in its own space, in one of that board's columns) kept for every writer, plain
saves included. And you want what follows a move, such as counting what's done, to run after the
move is committed, whichever way the card moved.

## The request

```text
Read node_modules/pairz/AGENTS.md, reference.md (Actions; "A grant and a transaction for the whole
Action"; Processors; "Rules: guard and labels") and the-compiler.md ("An Action's input from its
type"). In the board feature, add `card.move` (`@pairz/work`'s input: `card`, `column`,
`before|after|at`; `transaction: true`; midpoint ordering in `lib/order.ts`); a `byCollection`
guard whose card rule, in `lib/guards/card.ts`, lets only `card.move` change a card's column and
order, and keeps every card on a board in its own space, in one of that board's columns; and a
`tally` collection a Processor keeps: done cards per board. Test the moves, the refusals in words
and at the data, and the tally.
```

This chapter has three of Pairz's primitives at work. An **Action** is something a caller can do, by
name, on the record. A **rule** (a `guard`) is a filter the runtime applies to every read and write
of a collection. A **Processor** is code that runs after a commit, when the events it names happen.

## The solution

Nine files change: `git diff chapter-2 chapter-3`. Seven are in `features/board/`; the others are
the generated `pairz-env.d.ts` and the chapter's test.

### Moving, as an Action

`features/board/actions/card.move.ts`:

<!-- deno-fmt-ignore -->

```ts
import { defineAction, failure } from "pairz";
import { byOrder, indexOf, orderAt, type Place } from "../lib/order.ts";

/**
 * Moving a card is more than a save: it reads where its neighbours are, takes the midpoint of
 * their orders (numbering the column afresh when there's no room), and checks the column is one
 * its board has. All of it in one transaction, so two moves at once can't take one place.
 */
export default defineAction({
  description: "Moves a card: to a column, before or after another card, or to its top or bottom",
  transaction: true,
  run: async (
    ctx,
    input: {
      /** The card to move. */
      card: string;
      /** Its new column's id: its own unless given, or that of the card it goes beside. */
      column?: string;
      /** The card it goes just before. */
      before?: string;
      /** The card it goes just after. */
      after?: string;
      /** The top or the bottom of the column: the bottom, unless a place is given. */
      at?: "top" | "bottom";
    },
  ) => {
    if ([input.before, input.after, input.at].filter((p) => p !== undefined).length > 1) {
      throw failure("invalid", "Say one place: before a card, after one, or the top or bottom.", {
        public: true,
      });
    }
    const beside = input.before ?? input.after;
    const place: Place | undefined =
      input.before !== undefined
        ? { before: input.before }
        : input.after !== undefined
          ? { after: input.after }
          : input.at && { at: input.at };

    // Read as the caller: a card or a board they don't reach isn't there for them.
    const cards = ctx.db.collection("card");
    const card = await cards.findOne({ _id: input.card });
    if (!card)
      throw failure("not_found", `No card ${input.card} here.`, {
        public: true,
        detail: { field: "card" },
      });
    const board = await ctx.db.collection("board").findOne({ _id: card.board });
    if (!board)
      throw failure("not_found", "Its board was just deleted.", {
        public: true,
        detail: { field: "card" },
      });
    const neighbour = beside === undefined ? null : await cards.findOne({ _id: beside });
    if (beside !== undefined && (beside === card._id || neighbour?.board !== board._id)) {
      throw failure("invalid", `No other card ${beside} on “${board.name}”.`, { public: true });
    }
    if (input.column && neighbour && input.column !== neighbour.column) {
      throw failure("invalid", "That card is in another column.", {
        public: true,
        detail: { field: "column" },
      });
    }
    const column = neighbour?.column ?? input.column ?? card.column;
    if (!board.columns.some((c) => c.id === column)) {
      throw failure("invalid", `“${board.name}” has no column “${column}”.`, {
        public: true,
        detail: { field: "column" },
      });
    }

    const others = byOrder(await cards.find({ board: board._id, column }).toArray()).filter(
      (c) => c._id !== card._id,
    );
    const { order, renumbered } = orderAt(others, indexOf(others, place));
    await cards.updateOne({ _id: card._id }, { $set: { column, order } });
    for (const [id, fresh] of Object.entries(renumbered)) {
      await cards.updateOne({ _id: id }, { $set: { order: fresh } });
    }
    return { card: card._id, column, order };
  },
});
```

- **It's more than a save.** It reads the neighbours, takes a place between them, renumbers the
  column when there's no room left, and checks the column. That's why it's an Action, and why
  there's no `card.create` or `card.update`: those are plain saves, as in chapter 2.
- **The input is a typed parameter.** `pairz gen` writes its schema from the type, and each field's
  comment becomes its description. A model reads those when the move is its tool, in chapter 5.
- **`transaction: true`.** The reads and the writes commit together, or nothing does. Two moves at
  once can't take one place.
- **It reads as the caller.** A card or a board the caller doesn't reach isn't there for them: it's
  `not_found`, with no `if` about who's asking. The rules decide.
- **Refusals are public failures.** `failure(code, message, { public: true })` is a failure whose
  words reach the caller: a person, a script, a model. Any other error says only that something
  failed. A refusal about one field says so in its `detail` (`{ field: "column" }`), so a form can
  place it.
- **No `allow`, and no grant.** The feature's `defaults: { allow: people }` covers it, and the move
  stays within the caller's reach.

`features/board/lib/order.ts` is `@pairz/work`'s ordering, with the same names: `STEP`, `byOrder`,
`indexOf`, `orderAt` and the `Place` type. Each card has an `order`, lowest first. A new place takes
the midpoint of its neighbours' orders:

```ts
/** The order between two neighbours' (`above`, `below`; either missing at an end), if one fits. */
function between(above?: number, below?: number): number | undefined {
  if (above === undefined && below === undefined) return STEP;
  if (above === undefined) return below! - STEP;
  if (below === undefined) return above + STEP;
  const mid = above + (below - above) / 2;
  return below - above > NARROWEST && mid > above && mid < below ? mid : undefined;
}
```

When two neighbours are too close for a midpoint, `orderAt` numbers the column afresh, `STEP` (1024)
apart, and returns only the cards whose order changes. Ties sort by `_id`, so every reader sees the
same order.

### The card's rule, at the data

`features/board/lib/guards/card.ts`:

```ts
import { failure, type Guard } from "pairz";

/**
 * Two rules for a card, at the data, whoever writes it: a page, a script, an agent's tool, an
 * Action.
 *
 * - **It moves only through `card.move`**, which keeps its column's order: a plain save from
 *   outside (REST, a page) that changes its `column` or `order` is refused. Its other fields, its
 *   title, description and owner, are plain saves.
 * - **It stays on a board in its own space, in one of that board's columns.** The filter is what an
 *   insert, or what an update leaves, must match, so a card made in a column its board doesn't
 *   have, or put on a board in another space, is refused too.
 *
 * Reads and deletes are left to the spaces rule.
 */
const card: Guard = async (_actor, { access, write, changed, direct }, ctx) => {
  if (access !== "write" || write === "delete") return undefined;
  if (direct && changed?.some((field) => field === "column" || field === "order")) {
    throw failure("forbidden", "A card moves through card.move.", { public: true });
  }
  // The boards the writer reaches: a card they may write is on one of them.
  const boards = await ctx.db.collection("board").find({}).toArray();
  // None: there's no card they may write.
  if (!boards.length) return { board: { $in: [] } };
  return {
    $or: boards.map((b) => ({
      board: b._id,
      in: b.in,
      column: { $in: b.columns.map((c) => c.id) },
    })),
  };
};

export default card;
```

A guard is asked about each operation: which collection, a read or a write, which kind of write, the
fields an update changes (`changed`), and whether the write comes from outside (`direct`: REST, the
browser's socket, a screen's handler). It may refuse, in words, or return a filter: reads reach only
what matches it; an insert, and what an update leaves, must match it. This one has two rules:

- **Only `card.move` moves a card.** A plain save from outside that changes a card's `column` or
  `order` is refused: "A card moves through card.move." Everything else about a card, its title, its
  description, its owner, stays a plain save, so the web's card dialog (chapter 4) can edit it.
- **A card stays on a board in its own space, in one of that board's columns.** That's the filter,
  and it holds for every writer, `card.move` included: a card made in a column the board doesn't
  have, or on a board in another space, is refused.

So the Action does what's more than a save, placing a card among its neighbours, and the rule makes
sure nobody goes around it.

The filter reads the boards the writer reaches on each card write, not on reads or deletes. At a
team's scale that's cheap.

### The tally, kept by a Processor

`features/board/collections/tally.ts`:

```ts
import { defineCollection } from "pairz";

/** A board's tally (its `_id` is the board's): how many of its cards have reached Done. */
export interface Tally {
  /** Its board's space. */
  in: string;
  /** @integer */
  done: number;
}

export default defineCollection<Tally>({});
```

`features/board/processors/tally.ts`, reference.md's Processor (`processors/tally.ts`), for cards:

```ts
import type { ProcessorDef } from "pairz";
import type { Card } from "../contract.ts";

/**
 * Once a card reaches the Done column (`done`), its board's tally counts it: after the commit
 * that moved it, by whichever way it moved, retried until it's done. Reordering within Done, or
 * editing a done card, changes no column, so it doesn't count again.
 */
export default {
  on: "card.updated",
  where: { changed: "column", "doc.column": "done" },
  run: async (ctx, event) => {
    const card = event.data.doc as Card;
    await ctx.db
      .collection("tally")
      .updateOne(
        { _id: card.board },
        { $inc: { done: 1 }, $setOnInsert: { in: card.in } },
        { upsert: true },
      );
  },
} satisfies ProcessorDef;
```

- **It hears the event, not the Action.** Every update of a card records `card.updated`, with the
  fields whose value changed in `changed`. So a card moved by `card.move`, by a plain save, and
  later by North's tool or a script, is counted the same way.
- **`where` filters before it runs.** Only an update that changed `column`, to `done`, wakes it.
  Reordering within Done, or editing a done card's title, changes no column.
- **It runs after the commit, as the event's actor.** The tally's write is on the record as Ana's,
  caused by her move.
- **At least once.** A Processor is retried until it succeeds. A retry after its `$inc` committed
  would count twice. That's reference.md's pattern, and the challenge below makes it exact.

`features/board/feature.ts` now holds both rules:

```ts
import { byCollection, failure, type Feature, people } from "pairz";
import card from "./lib/guards/card.ts";

/** Boards and their cards, in spaces: people, and the agents and keys working for them. */
export default {
  requires: ["spaces"],
  defaults: { allow: people },
  guard: byCollection({
    card,
    // The tally changes only as its Processor counts: nobody writes it from outside.
    tally: (_actor, { access, direct }) => {
      if (direct && access === "write") {
        throw failure("forbidden", "A board's tally counts itself.", { public: true });
      }
      return undefined;
    },
  }),
} satisfies Partial<Feature>;
```

`byCollection` makes one guard of a rule per collection, and says nothing about any other. A
`direct` write is one from outside: REST, the browser's socket, a screen's handler. The tally
refuses those, in words, so the only way it changes is its Processor. `resources/shared.ts` adds
`tally`, so the members of a board's space read its tally.

### The test

`tests/03-move.test.ts` starts with Launch: a board, and cards A, B and C in To do. The first test
moves, tries a wrong column through the Action, then tries to go around it, twice:

```ts
const move = (input: Record<string, string>) => runtime.call("card.move", input, { actor: ana });
await move({ card: cards.C, before: cards.A });
await move({ card: cards.A, column: "doing" });
assert.deepEqual(await columns(), { todo: ["C", "B"], doing: ["A"], done: [] });

// The Action says what's wrong, to any caller: here, a script over REST.
const unknown = await rest(ana, "POST", "actions/card.move", { card: cards.B, column: "nope" });
assert.equal(unknown.status, 400);
assert.equal(unknown.body.error.message, "“Launch” has no column “nope”.");

// A plain save doesn't move a card, even to a column its board has: only card.move does.
const direct = await rest(ana, "PATCH", `collections/card/${cards.B}`, {
  $set: { column: "done" },
});
assert.equal(direct.status, 403);
assert.equal(direct.body.error.message, "A card moves through card.move.");
// Nor makes one in a column its board doesn't have: the rule keeps it in one of them.
const stray = { in: space, board, column: "nope", order: 4096, title: "D" };
assert.equal((await rest(ana, "POST", "collections/card", stray)).status, 403);
assert.deepEqual(await columns(), { todo: ["C", "B"], doing: ["A"], done: [] });
```

The second moves two cards into Done, then reorders within Done and edits a done card, and checks
that the tally says 2. It ends with a forged write to the tally, refused in the guard's words.

### What Pairz guarantees

- **One Action, every caller.** `card.move` runs with the same checks and words from `runtime.call`,
  from REST (`POST /api/actions/card.move`), and later from the web and North's tool.
- **A transaction.** The move's reads and writes commit together, or nothing does.
- **The rule at the data holds for every writer.** No plain save moves a card, and no caller, the
  Action included, can put one where the filter wouldn't.
- **The Processor runs after the commit, at least once, in order,** for every way a card moved. Its
  writes are on the record, caused by the move.
- **Only public failures' words reach outside callers.** The Action's 400, the move rule's 403 and
  the tally's 403 carry their own words; the filter's 403 carries the runtime's.

## Review it

1. **An Action only for what's more than a save** (AGENTS.md: "An Action is for business logic").
   `card.move` reads neighbours, computes an order, renumbers and checks the column. There's no
   `card.create` or `card.update`.
2. **Writes that must agree are one transaction** (AGENTS.md: "Writes that must agree use
   `transaction: true`"): `transaction: true` on the Action, not a transaction per write.
3. **Refusals are thrown public failures, with `detail.field` when about one field** (AGENTS.md:
   "Errors for callers are `failure(code, message, { public: true })`"; "Validation errors come from
   where the write is checked"). Never a returned `{ ok: false }`.
4. **Rules live in the guard, not in the Action** (AGENTS.md: "Rules at the data, `shared` first":
   `byCollection`, the larger rule in `lib/guards/<collection>.ts`, and "Don't filter by who's
   asking inside an Action"). The tally, which only its Processor writes, refuses `direct` writes
   (AGENTS.md: "Never a second, looser path").
5. **What follows a commit is a Processor** (AGENTS.md: "A Processor, for what follows a commit").
   The tally isn't counted inside `card.move`, so a move by any path counts.
6. **Names match the reference and the `.d.ts`, not memory:** `defineAction`, `failure`,
   `byCollection`, `Guard`, `ProcessorDef`, and the `card.updated` event's `doc` and `changed`.

## Check it works

```sh
npm run check
```

```text
✔ Ana writes in her Personal space; North answers, for her, on the record (105.314709ms)
✔ Ana adds a card to Launch's board; only those in Launch see it (81.757084ms)
✔ a card keeps to its schema, and lands only where its writer reaches (30.280166ms)
✔ moves keep the order; a plain save can't move a card, nor put one off its board (87.98725ms)
✔ a card reaching Done counts once on its board's tally (34.085041ms)
✔ each feature imports another only through its contract, and requires it (1.619917ms)
✔ board describes itself without problems (1.471375ms)
✔ compass describes itself without problems (0.067375ms)
ℹ tests 8
ℹ pass 8
ℹ fail 0
```

`board describes itself without problems` now covers the Action, the Processor and the guard.

A test is only worth what it would catch. Take the card rule out of the guard and run the tests
again: the first move test fails (`actual: 200, expected: 403`). It checks the rule, not something
beside it. Ask your agent for the same proof when it writes a rule.

If `npm run check` says `…/board/mod.ts is stale or missing`, run `npm run build`. A JSDoc comment
on an Action's input is part of its schema, so editing one is a change the compiler must write.

The same requests a script would send, as Ana, through the kit's `rest` (ids shortened to `<id>`):

```text
$ POST actions/space.create  {"name":"Launch"}
$ POST collections/board  {"in":"<id>","name":"Launch","columns":[{"id":"todo","name":"To do"},{"id":"doing","name":"Doing"},{"id":"done","name":"Done"}]}
$ POST collections/card  {"in":"<id>","board":"<id>","column":"todo","order":1024,"title":"A"}
$ POST collections/card  {"in":"<id>","board":"<id>","column":"todo","order":2048,"title":"C"}
$ POST actions/card.move  {"card":"<id>","before":"<id>"}
{"card":"<id>","column":"todo","order":0}
$ POST actions/card.move  {"card":"<id>","column":"nope"}
{"error":{"code":"invalid","message":"“Launch” has no column “nope”.","detail":{"field":"column"}}}
$ PATCH collections/card/<id>  {"$set":{"column":"done"}}
{"error":{"code":"forbidden","message":"A card moves through card.move."}}
$ POST collections/card  {"in":"<id>","board":"<id>","column":"nope","order":4096,"title":"D"}
{"error":{"code":"forbidden","message":"That \"card\" document would be out of your reach."}}
$ POST actions/card.move  {"card":"<id>","column":"done"}
{"card":"<id>","column":"done","order":1024}
$ GET collections/tally/<id>
{"_id":"<id>","in":"<id>","done":1}
$ PATCH collections/tally/<id>  {"$set":{"done":99}}
{"error":{"code":"forbidden","message":"A board's tally counts itself."}}
$ GET queries/card.onBoard
todo 0 C
done 1024 A
```

C went before A, at order 0: with nothing above it, a card takes the top card's order minus `STEP`.
The plain save that tries to move A is refused in the rule's words. The card made in a column that
doesn't exist is refused in the runtime's, "out of your reach": the filter can't say which part of
it the write broke. The Action says it in its own.

## What this unlocks

- **One move for every caller.** The web's Move menu (chapter 4), North's `move_card` tool (chapter
  5) and a script (chapter 6) all call `card.move`.
- **A count nobody has to remember.** The tally counts moves from all of them, with no line in any.
- **A board that can't be bent out of shape.** No new way in can move a card around `card.move`, or
  put one in a column that doesn't exist.

## Your challenge

Make the tally exact. Ask your agent to keep the ids of a board's done cards in the tally
(`$addToSet`) and count those, so a retried delivery can't count a card twice. Review the diff: does
the Processor still wake only when `column` changes? Did the test change, or only the Processor and
the collection?

Next, the board on the web.
