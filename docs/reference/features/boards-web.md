---
title: "boards-web"
description: "Boards' web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# boards-web

Boards' web front end, for the browser.

```ts
import { boardsWeb } from "@pairz/work/web";
```

## How it works

- **A space's Board tab** (spaces' `spaceTabs`): its boards; with one, the board itself; with none,
  what a board is for and one made in a click. Beside a chat (the side panel), the same, compact:
  columns stacked.
- **A board's page** (`/board/<id>`, kind `board`; `?card=` opens a card): its name renamed in
  place, what it's for, its fields (set in a sheet, from its menu), filters (owner, label, field,
  words), "New card", and its columns side by side, cards dragged within and across them by pointer
  (touch too) or moved by keyboard, a quick add at each column's foot, columns added, renamed, moved
  and removed, each column's menu taking what other features add (`boardColumnItems`).
- **A card's details:** a dialog (a sheet on a phone): its title, column, owner, labels, due date,
  the board's own fields and Markdown description, deleting it.
- **The command palette** (the web shell's `palette`): a board to go to, a new card on the one open,
  a new board.
- **In a conversation** (chat's `toolViews`): an agent's call to a board's tool, as what it changed,
  linking to the board.

The empty tab's line about agents is the app's: `boardsText: { agentHint: "…" }` (a resource).

```ts
await web({ features: [webShell, chatWeb, spacesWeb, boardsWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `board`, `board.cards`, `board.inline`, `board.step`, `boards.palette`,
  `boards.tab`.
- **What it adds to resources:** `palette` (`boards`), `spaceTabs` (`board`), `toolViews`
  (`create_board`, `create_card`, `list_boards`, `move_card`, `read_board`, `update_board`,
  `update_card`).

## What it needs

Nothing to set. It reads `boardColumnItems` and `boardsText`, resource kinds the app and other
features fill.

## What it requires

The runtime doesn't start without [`boards`](boards.md) and [`web-shell`](web-shell.md): add them
too.

It ships in a package of its own, `@pairz/work@1.0.0-rc.132`, for `pairz` `1.0.0-rc.132`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
