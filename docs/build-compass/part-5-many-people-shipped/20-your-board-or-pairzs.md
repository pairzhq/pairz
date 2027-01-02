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
> [workflows](../../reference/features/workflows.md),
> [workflows on the web](../../reference/features/workflows-web.md)
>
> Since rc.136 Pairz calls what's saved a **workflow**, and the board is its view: the feature is
> `workflows`, its collection `workflow`, its tools `list_workflows` and so on. This chapter is
> written for the release before, where they were named as Compass's board is, and its code pins
> that release. On a later one, name Compass's board the same way to swap it.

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
Read node_modules/pairz/AGENTS.md and the boards and boards-web feature pages
(node_modules/@pairz/work). Let the host run Pairz's boards in place of Compass's own
(`COMPASS_BOARDS=pairz` on the server), the browser's front end following; settings still never
change the feature list. Keep the public roadmap on both. Test chapters 5 and 6's scenario on
both boards, the roadmap read included, and show where they differ.
```

## The solution

Six files change: `git diff chapter-19 chapter-20`.

### The host chooses the board

Settings never change the feature list, so the board isn't a setting. `features()` takes it as a
second argument, Compass's own unless the host puts another in its place:

```ts
/**
 * Every feature an org runs, in order: each org's runtime, the terminal and the tests run this list
 * (signing in is where people sign in: `signIns`, with `signInSettings`). Settings change
 * resources, never the list: `pairz gen` reads it with none. The board is Compass's own, unless the
 * host puts another in its place, with its names (`@pairz/work`'s `boards`).
 */
export function features(settings: Settings = {}, board: Feature = compassBoard): Feature[] {
```

and lists `board` where the board was. The two boards have the same collections, `board` and `card`.
They have the same six tools, because chapter 5 took `@pairz/work`'s names (Pairz's has one more,
`update_board`), and the same `card.move` with the same input, because chapter 3 did. So the agents,
the charter, the scripts and the key's scope don't change.

- **The host passes it on.** `host/compass.ts` gains `board?: Feature` in its config and calls
  `features(config.settings, config.board)` for every org. `server.ts` reads `COMPASS_BOARDS=pairz`
  and passes `@pairz/work`'s `boards`. The test kit has a `board` option too.
- **The browser follows.** `front.ts` becomes `frontOf(board = boardWeb)`, and `front` stays
  `frontOf()`, so older tests that import it don't change. The page can't hand the browser a server
  setting, so there are two entries: `browser.tsx`, and a new `browser-pairz.tsx` with
  `frontOf(boardsWeb)`. The server bundles the one `COMPASS_BOARDS` asks for.

### The roadmap, on both boards

Chapter 6's public roadmap stays, unchanged: `features/compass/resources/mcp.ts` offers
`list_boards` and `read_board`, whichever board's they are. A public server lists only tools that
say they only read, and offers a tool only with its `tool:` View. Pairz's board tools do both, as
Compass's do, so the roadmap works on either board, and the test reads it on both.

### The test

`tests/20-swap.test.ts` runs one scenario on whichever board it's given, in Roadmap, the space the
public reads. North makes a board and a card, then starts it. Ana's key finishes it over REST,
through `card.move`. A script adds a card with a plain save:

```ts
// A script's plain save: a card added straight to the collection.
const saved = await rest(here, "POST", "collections/card", {
  in: launch,
  board: onBoard,
  column: "todo",
  order: 2048,
  title: "Write the changelog",
  ...(board === "pairz" ? { at: new Date().toISOString() } : {}),
});
```

and last, an outside assistant reads the roadmap over MCP. Then the two tests:

```ts
test("on Compass's board: North, the key and a script's plain save on the record; the public reads it", async () => {
  const { life, saved, roadmap } = await scenario("compass");
  assert.deepEqual(life, RECORD);
  assert.equal(saved.status, 201);
  assert.match(roadmap, /## Done \[done\]\n- \[.+\] Publish the roadmap/);
});

test("on Pairz's board: the same record and roadmap, but the plain save is refused: all is Actions", async () => {
  const { life, saved, roadmap } = await scenario("pairz");
  assert.deepEqual(life, RECORD);
  assert.equal(saved.status, 403);
  assert.equal(saved.body.error.message, "Boards and cards change through their Actions.");
  // Pairz's board says it its own way: the public reads it all the same.
  assert.match(roadmap, /## Done \(1\)\n- \[.+\] Publish the roadmap/);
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

- **Compass's board takes it** (201). Its rules are at the data (chapter 3): only `card.move` moves
  a card, and a card stays on a board in its own space, in one of its columns. Adding a card is only
  a save, so it's a plain save, as AGENTS.md has it: "plain saves write the collection; Actions hold
  business logic".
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

- **Features reach each other by name.** Swapping the board changed no agent, tool list, charter,
  script or test but this chapter's; the runtime checks at start that what's named exists.
- **One record format.** The same events, actors and causes, whichever feature wrote them.
- **An MCP server checks what it offers at start:** each tool's View, and, on a public server, that
  its tools only read. A swap that would break either fails loudly, before anyone calls.

## Review it

1. **The host chooses the feature; settings don't** (the-compiler.md: "Settings are resources, not
   code… never which features `app.ts` lists"). `features(settings, board)` takes the board as an
   argument; the server reads the environment.
2. **Same names, same contract** (AGENTS.md: "Features reach each other only through the runtime, by
   name"). Nothing that called the board changed.
3. **A public server offers only tools that read** (public-mcp-server.md). Both boards' read tools
   say so, and the test's MCP read on both boards checks it.
4. **No older test edited.** `front` keeps its name and meaning.
5. **The difference is tested, not hidden.** The plain save's 201 and 403 are both assertions. Names
   match the reference and the `.d.ts`, not memory: `boards` and `boardsWeb` from `@pairz/work`.

## Check it works

```sh
npm run check
```

The two new tests, and the totals:

```text
✔ on Compass's board: North, the key and a script's plain save on the record; the public reads it (384.120541ms)
✔ on Pairz's board: the same record and roadmap, but the plain save is refused: all is Actions (209.267375ms)
ℹ tests 38
ℹ pass 37
ℹ fail 0
ℹ skipped 1
```

The skipped one is chapter 19's PostgreSQL, until `PAIRZ_TEST_POSTGRES_URL` is set.

In the browser, with `COMPASS_BOARDS=pairz npm run dev`, a space's Board tab is Pairz's:

```text
tab: Personal | … | Channels | Board | Documents | Computer | Routines | Settings
board: … | My board | Add a description: what this board is for | Owner | 0 cards | New card | Backlog | 0 | Add a card
```

It has a filter, an Owner, New card, and columns from Backlog to Done, between which cards drag.
Compare chapter 4's board, with its Move menu.

The public roadmap reads the same card in Pairz's board's own words, over MCP:

```text
Board “Roadmap” (/board/88bb76a8156a): 6 columns, 1 card.

## Backlog (0)
(empty)
…
## Done (1)
- [295b30f68a9f] Publish the roadmap · unassigned
```

## What this unlocks

- **A choice, made with your eyes open.** Your own feature where it's the product, Pairz's where it
  isn't, and a test that shows the difference.
- **Contracts that outlive their code.** Because the board kept Pairz's names, nothing else noticed
  the swap.
- **The track, done.** Compass is a product: people and agents on one record, many orgs, paid for,
  shipped.

## Your challenge

Pick the board you'd ship. If it's Compass's, ask your agent for drag between columns, and review
how it does it without CSS: does it reach for a stylesheet, or tell you the toolkit has no piece for
it? If it's Pairz's, ask for chapter 6's `scripts/move.ts` to add a card too: which Action must it
call now, and what does the key's scope need?

That's the track. You started with one agent in a terminal, and you have a workspace where people
and agents share the work, on one record, under one set of rules, however they come in.
