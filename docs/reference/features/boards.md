---
title: "boards"
description: "Boards: kanban boards in a space, for people and agents, the team's operational source of truth: one real outcome per card, with its owner, what done looks like, an honest column, and any blocker."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# boards

Boards: kanban boards in a space, for people and agents, the team's operational source of truth: one
real outcome per card, with its owner, what done looks like, an honest column, and any blocker.

```ts
import { boards } from "@pairz/work";
```

## How it works

- **Boards** (`board`) live in a space, with their columns in order (a new one starts with Backlog,
  To do, Doing, Blocked, In review and Done), each under a name of its own and standing for one of
  six stages of work (`STAGES`), so what's under way is known whatever a column is called; **cards**
  (`card`) are on a board, in a column, at an order there. A board may have fields of its own (text,
  a number, a date, a choice, a checkbox, a link), which its cards hold values for: a price, a page
  count, the site to look at. One marked required is needed to leave the first column. One taken off
  leaves its values on the cards, and shows them again once it's back. Both are shared in spaces, so
  the spaces feature's rules keep every read and write to what the actor reaches: everyone there
  reads them, its editors change them.
- **People** use the Actions: `board.create`, `board.update` (its name, description and columns:
  added, renamed, reordered, removed when empty or with their cards moved elsewhere; and its
  fields), `board.delete` (with its cards), `card.create`, `card.update` (`null` clears a field),
  `card.move` (to a column, before or after a card, or at its top or bottom; unless given, the top
  of a finished column and the bottom of any other) and `card.delete`. What several documents must
  agree on commits together. Nothing outside writes either directly (the REST API, a browser's
  socket): only these Actions keep a board's columns and its cards' order agreeing.
- **Agents** get tools wherever their conversation is in a space: `list_boards`, `read_board`,
  `create_board`, `update_board`, `create_card`, `update_card`, `move_card`, naming people, agents
  and fields as people do. Each turn they know that space's boards, what each is for, and its cards
  under way or blocked (the `boards` context), so long work keeps to its goal however much is said
  since.
- **Other features** may use a board's columns and fields (a routine that starts when a card enters
  one): each says so in `boardUses`, so taking one off asks first, and adds its settings to a
  column's menu on the web in `boardColumnItems` (both in the contract).

Its front end is `boardsWeb` (`@pairz/work/web`).

```ts
features: [models, chat, ...access, boards];
```

## What it keeps

It keeps 2 collections, each on the record: every change to one is an event.

| Collection | Kept as   | Fields                                                                                                                              |
| ---------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `board`    | documents | `archived`, `at`, `by`, `columns`, `description`, `fields`, `in`, `name`, `updated`, `updatedBy`                                    |
| `card`     | documents | `assignee`, `at`, `board`, `by`, `column`, `description`, `due`, `fields`, `in`, `labels`, `order`, `title`, `updated`, `updatedBy` |

The access rules cover `board` and `card`: each document is in a space, and only those who reach the
space reach it.

## What it lets callers do

Of its 9 Actions, people and agents may call 7; contacts and someone signed out may call none.

| Action         | Person | Agent | Contact | Anyone | Key | What it does                                                                                                               |
| -------------- | ------ | ----- | ------- | ------ | --- | -------------------------------------------------------------------------------------------------------------------------- |
| `board.create` | yes    | yes   | no      | no     | yes | Makes a board in a space, with the usual columns unless given its own, and maybe fields of its own.                        |
| `board.delete` | yes    | yes   | no      | no     | yes | Deletes a board, with its cards.                                                                                           |
| `board.update` | yes    | yes   | no      | no     | yes | Changes a board: its name, description, columns, its cards' own fields, or whether it's archived.                          |
| `card.create`  | yes    | yes   | no      | no     | yes | Adds a card to a board: a title, and maybe its column, description, assignee, labels, due date and the board's own fields. |
| `card.delete`  | yes    | yes   | no      | no     | yes | Deletes a card.                                                                                                            |
| `card.move`    | yes    | yes   | no      | no     | yes | Moves a card: to a column, before or after another card, or to its top or bottom.                                          |
| `card.update`  | yes    | yes   | no      | no     | yes | Changes a card: its title, description, assignee, labels, due date or its board's own fields (null clears).                |

An agent works for a person, and calls what both may. A key calls only what its scope names.

Only the app's own code calls `board.upgradeDone` and `board.upgradeStages`: its features, its
schedules and the system.

| Action the app calls  | What it does                                                     |
| --------------------- | ---------------------------------------------------------------- |
| `board.upgradeDone`   | Puts the latest cards of each finished column from before first. |
| `board.upgradeStages` | Says the stage of work each column from before stands for.       |

What each Action takes (`features.json` has each whole schema):

| Action                | Required         | Optional                                                                  |
| --------------------- | ---------------- | ------------------------------------------------------------------------- |
| `board.create`        | `in`, `name`     | `columns`, `description`, `fields`                                        |
| `board.delete`        | `board`          |                                                                           |
| `board.update`        | `board`          | `archived`, `columns`, `confirm`, `description`, `fields`, `into`, `name` |
| `board.upgradeDone`   | nothing          |                                                                           |
| `board.upgradeStages` | nothing          |                                                                           |
| `card.create`         | `board`, `title` | `assignee`, `at`, `column`, `description`, `due`, `fields`, `labels`      |
| `card.delete`         | `card`           |                                                                           |
| `card.move`           | `card`           | `after`, `at`, `before`, `column`                                         |
| `card.update`         | `card`           | `assignee`, `description`, `due`, `fields`, `labels`, `title`             |

Agents act through its 7 tools, as whoever they work for:

| Tool           | What it does                                                                                                                                                                                                                                                                              | Calls          | Offered to                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------- |
| `create_board` | Make a board in this space, for work that takes more than one step.                                                                                                                                                                                                                       | `board.create` | every agent, where its `offer` says |
| `create_card`  | Add a card to a board in this space: one real outcome, with its owner (assignee), what done looks like and any blocker in its description, and an honest column.                                                                                                                          | `card.create`  | every agent, where its `offer` says |
| `list_boards`  | List the boards in this conversation's space: each one's name, link, and how many cards are in each column (50+: that many and older ones).                                                                                                                                               |                | every agent, where its `offer` says |
| `move_card`    | Move a card in this space (by its id from read_board, or its title) to a column of its board, by the column's name or id: when its state changes, not later.                                                                                                                              | `card.move`    | every agent, where its `offer` says |
| `read_board`   | Read a board in this space (by its name or id; without one, the space's first): its own fields, and its columns in order, with their cards, each with its id, title, owner, labels, due date, fields and a line of its description, and which columns start work when a card enters them. |                | every agent, where its `offer` says |
| `update_board` | Change a board in this space (its first unless you name one): its name, what it's for, or its cards' own fields: add one, rename it, change what it holds or its options, move it, take it off or bring it back.                                                                          | `board.update` | every agent, where its `offer` says |
| `update_card`  | Change a card in this space (by its id from read_board, or its title): its title, description, assignee, labels (the whole set), due date or the board's own fields.                                                                                                                      | `card.update`  | every agent, where its `offer` says |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It also adds rules every read and write keeps to (`guard`).

## Where it shows

Its Views show to the model.

- **To the model:** `context:boards`, `tool:create_board`, `tool:create_card`, `tool:list_boards`,
  `tool:move_card`, `tool:read_board`, `tool:update_board`, `tool:update_card`.
- **Agents' tools:** `create_board`, `create_card`, `list_boards`, `move_card`, `read_board`,
  `update_board`, `update_card`.
- **Front ends:** [`boards-web`](boards-web.md).
- **What it adds to resources:** `context` (`boards`).

## What it needs

Nothing to set. It reads `boardUses`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`spaces`](spaces.md): add them too.

It ships in a package of its own, `@pairz/work@1.0.0-rc.133`, for `pairz` `1.0.0-rc.133`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
