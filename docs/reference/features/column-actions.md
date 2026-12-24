---
title: "column-actions"
description: "Column actions: what happens when a card enters a board's column."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# column-actions

Column actions: what happens when a card enters a board's column.

```ts
import { columnActions } from "@pairz/work";
```

## How it works

A card moved to "Checking" asks an agent to look at it; one that reaches "Done" calls a tool, or
runs another routine.

Each action is a routine (Pairz's `routines`) of the board's space, that starts when a card is made
in the column or moved there: what it does, where it posts, who it runs as, its runs, "Run now" and
its limits are routines' own. Moving a card within its column, or changing it there, starts nothing.
A column may have several, and those who may write in the space set them up. This feature is what
ties the two:

- **The events that start them:** a card added, a card changed (`routineEvents`).
- **What uses a board** (`boardUses`): each routine that starts at one of its columns, or that names
  one of its fields, so taking one off asks first and says which; and which columns start work, so
  an agent that reads the board knows.
- **A column that's gone:** its board deleted or archived, or the column taken off anyway, its
  routines pause and say why (the Processor `column.gone`), and turning one on again is refused
  (`routineChecks`) until it's back or the routine starts on something else.

Its front end is `columnActionsWeb` (`@pairz/work/web`): "When a card enters" in each column's menu.

```ts
features: [models, chat, ...access, routines, boards, columnActions];
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

It has no Views of its own: its front ends show it, [`column-actions-web`](column-actions-web.md).

- **What it adds to resources:** `boardUses` (`routines`), `routineChecks` (`column`),
  `routineEvents` (`card.created`, `card.updated`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`boards`](boards.md) and [`routines`](routines.md): add them too.

It ships in a package of its own, `@pairz/work@1.0.0-rc.119`, for `pairz` `1.0.0-rc.119`: install it
beside `pairz`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `column.gone` runs on `board.deleted` or `board.updated`.

## Listing

It keeps every listing rule.
