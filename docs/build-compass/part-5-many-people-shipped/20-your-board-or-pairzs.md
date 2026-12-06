---
title: "Chapter 20: Your board, or Pairz's"
description: "One setting swaps Compass's own board for Pairz's. The same scenario leaves the same record on both, because the board kept @pairz/work's names. The one difference is the point: Pairz's boards make every write an Action, so a script's plain save is refused."
section: Build Compass
order: 200
status: stable
---

# Chapter 20: Your board, or Pairz's

> Part 5 · Code: `chapter-20` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [boards](../../reference/plugins/boards.md),
> [boards on the web](../../reference/plugins/boards-web.md)

## The pain

You built the board by hand, in chapters 2 to 5, and Pairz has one too. Usually, swapping one
component for another means rewriting everything that touched it: the screens, the agent's tools,
the scripts. And two implementations of "the same thing" rarely behave the same, in ways nobody
wrote down.

## The problem

You want one setting to run Pairz's board in place of Compass's, with nothing else changed: the
agents, their tools, the charter, the scripts and the key's scope. You want one test to run the same
scenario on both, and to show, on purpose, where they differ.

## The request

```text
Read node_modules/pairz/AGENTS.md and the boards and boards-web plugin pages
(node_modules/@pairz/work). Let the app run Pairz's boards in place of Compass's own, with a
setting (`COMPASS_BOARDS=pairz` on the server), the browser's front end following. Test chapters
5 and 6's scenario on both boards, and show where they differ.
```

## The solution

Six files change: `git diff chapter-19 chapter-20`.

### One setting

`app.ts` gains `Settings.boards`:

```ts
/**
 * Whose board: Compass's own (plugins/board, the default), or Pairz's (`@pairz/work`'s
 * `boards`), the same collections, tools and `card.move`, where every write is an Action.
 */
boards?: "compass" | "pairz";
```

and `plugins()` lists one board or the other, where the board was:

```ts
settings.boards === "pairz" ? pairzBoards : board,
```

That one line is the swap. The two boards have the same collections, `board` and `card`. They have
the same six tools, because chapter 5 took `@pairz/work`'s names, and the same `card.move` with the
same input, because chapter 3 did. So the agents, the charter, the scripts and the key's scope don't
change.

`front.ts` becomes `frontOf(boards)`: the same list, with Compass's board Views and tab, or
`boardsWeb`. `front` stays `frontOf("compass")`, so older tests that import it don't change. The
page can't hand the browser a server setting, so there are two entries, `browser.tsx` and a new
four-line `browser-pairz.tsx`, and `server.ts` bundles the one `COMPASS_BOARDS` asks for.

### No public roadmap with Pairz's boards

<!-- rc.88: once @pairz/work's board tools have `tool:<name>` Views, drop `mcp: { roadmap: null }` and this section, and keep the roadmap on both boards. -->

With Pairz's boards, the settings plugin removes chapter 6's public roadmap:

```ts
// Pairz's boards give their tools no `tool:<name>` View, without which an MCP server doesn't
// start: with them, there's no public roadmap.
...(settings.boards === "pairz" ? { mcp: { roadmap: null } } : {}),
```

`@pairz/work`'s board tools have no `tool:<name>` Views yet, and an MCP server that offers a tool
without its View doesn't start. Without the line, the runtime refuses to start, and says why:
`mcp: mcp.roadmap offers "list_boards" without its tool:list_boards View: what a model outside reads
of it`.
Pairz checked it at start, rather than letting an outside model read raw output later.

### The test

`tests/20-swap.test.ts` runs one scenario on whichever board it's given. North makes a board and a
card, then starts it. Ana's key finishes it over REST, through `card.move`. Last, a script adds a
card with a plain save:

```ts
// A script's plain save: a card added straight to the collection.
const saved = await rest(here, "POST", "collections/card", {
  in: launch,
  board,
  column: "todo",
  order: 2048,
  title: "Write the changelog",
  ...(boards === "pairz" ? { at: new Date().toISOString() } : {}),
});
```

The scenario runs with `links`, as the server has them, so the MCP plugin is loaded, and the roadmap
check above is part of what's tested. Then the two tests:

```ts
test("on Compass's board: North, the key and a script's plain save, each on the record", async () => {
  const { life, saved } = await scenario("compass");
  assert.deepEqual(life, RECORD);
  assert.equal(saved.status, 201);
});

test("on Pairz's board: the same record, but every write is an Action: the plain save is refused", async () => {
  const { life, saved } = await scenario("pairz");
  assert.deepEqual(life, RECORD);
  assert.equal(saved.status, 403);
  assert.equal(saved.body.error.message, "Boards and cards change through their Actions.");
});
```

### The same record

The scenario leaves the same record on both boards:

```text
card.created by north for ana
action.started by north for ana
card.updated by north for ana
action.started by ana's key
card.updated by ana's key
```

North added the card and started it, for Ana; her key finished it. On Pairz's board, North's
`create_card` calls its `card.create` Action, which the test's filter leaves out, so the record
reads the same.

### The difference, on purpose

One thing differs: the script's plain save.

- **Compass's board takes it** (201). Its rule is at the data: a card stays on a board in its own
  space, in one of that board's columns (chapter 3). A save that's only a save is a plain save, as
  AGENTS.md has it: "plain saves write the collection; Actions hold business logic".
- **Pairz's board refuses it** (403, "Boards and cards change through their Actions."). Its guard
  refuses every direct write to boards and cards, so every change is an Action, North's tools
  included.

That's the trade the course made in chapters 2 to 4, now visible. Compass's board follows AGENTS.md,
and keeps the board right with a rule every writer meets. Pairz's board keeps columns and order
right by allowing nothing but its Actions, and pays for it with an Action for every save. Its web
front end also has CSS of its own, and drags cards between columns, which Compass's can't without
CSS. Neither is wrong; now you can see what each costs, and choose.

Pairz's card schema also asks for `at`, when the card was made; Compass's doesn't, since the record
holds it. And Pairz's boards start with six columns, from Backlog to Done; Compass's with three.
`todo`, `doing` and `done` are ids on both.

### What Pairz guarantees

- **Plugins reach each other by name.** Swapping the board changed no agent, tool list, charter,
  script or test but this chapter's; the runtime checks at start that what's named exists.
- **One record format.** The same events, actors and causes, whichever plugin wrote them.
- **An MCP server checks its tools' Views at start,** so a swap that would leave a tool unreadable
  fails loudly. Here, the app leaves the server out instead.

## Review it

1. **One setting, read by the host** (AGENTS.md: "Settings are resources, not code"). `boards`
   chooses the plugin in `app.ts`; the server reads the environment.
2. **Same names, same contract** (AGENTS.md: "Plugins reach each other only through the runtime, by
   name"). Nothing that called the board changed.
3. **Every tool an MCP server offers has its View** (AGENTS.md: "An MCP server that offers a tool
   without its View doesn't start"). Hence `mcp: { roadmap: null }` with Pairz's boards.
4. **No older test edited.** `front` keeps its name and meaning.
5. **The difference is tested, not hidden.** The plain save's 201 and 403 are both assertions. Names
   match the reference and the `.d.ts`, not memory: `boards` and `boardsWeb` from `@pairz/work`.

## Check it works

```sh
npm run check
```

The two new tests, and the totals:

```text
✔ on Compass's board: North, the key and a script's plain save, each on the record (391.157958ms)
✔ on Pairz's board: the same record, but every write is an Action: the plain save is refused (201.086417ms)
ℹ tests 37
ℹ pass 35
ℹ fail 0
ℹ skipped 2
```

The skipped two are chapter 15's computer, until the next release, and chapter 19's PostgreSQL,
until `PAIRZ_TEST_POSTGRES_URL` is set.

In the browser, with `COMPASS_BOARDS=pairz npm run dev`, a space's Board tab is Pairz's:

```text
tab: Personal | … | Channels | Board | Documents | Computer | Routines | Settings
board: … | My board | Add a description: what this board is for | Owner | 0 cards | New card | Backlog | 0 | Add a card
```

It has a filter, an Owner, New card, and columns from Backlog to Done, between which cards drag.
Compare chapter 4's board, with its Move menu.

## What this unlocks

- **A choice, made with your eyes open.** Your own plugin where it's the product, Pairz's where it
  isn't, and a test that shows the difference.
- **Contracts that outlive their code.** Because the board kept Pairz's names, nothing else noticed
  the swap.
- **The track, done.** Compass is a product: people and agents on one record, many orgs, paid for,
  shipped.

## Your challenge

Pick the board you'd ship. If it's Compass's, ask your agent for drag between columns, and review
how it does it without CSS: does it reach for a stylesheet, or tell you the toolkit has no piece for
it? If it's Pairz's, ask for a public roadmap anyway: what would `tool:list_boards` and
`tool:read_board` Views of Compass's own need to say?

That's the track. You started with one agent in a terminal, and you have a workspace where people
and agents share the work, on one record, under one set of rules, however they come in.
