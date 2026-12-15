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
  To do, Doing, Blocked, In review and Done); **cards** (`card`) are on a board, in a column, at an
  order there. Both are shared in spaces, so the spaces feature's rules keep every read and write to
  what the actor reaches: everyone there reads them, its editors change them.
- **People** use the Actions: `board.create`, `board.update` (its name, description and columns:
  added, renamed, reordered, removed when empty or with their cards moved elsewhere), `board.delete`
  (with its cards), `card.create`, `card.update` (`null` clears a field), `card.move` (to a column,
  before or after a card, or at its top or bottom) and `card.delete`. What several documents must
  agree on commits together. Nothing outside writes either directly (the REST API, a browser's
  socket): only these Actions keep a board's columns and its cards' order agreeing.
- **Agents** get tools wherever their conversation is in a space: `list_boards`, `read_board`,
  `create_board`, `create_card`, `update_card`, `move_card`, naming people and agents as people do.

Its front end is `boardsWeb` (`@pairz/work/web`).

```ts
features: [models, chat, ...access, boards];
```

## What it keeps

It keeps 2 collections, each on the record: every change to one is an event.

| Collection | Kept as   | Fields                                                                                                                    |
| ---------- | --------- | ------------------------------------------------------------------------------------------------------------------------- |
| `board`    | documents | `archived`, `at`, `by`, `columns`, `description`, `in`, `name`, `updated`, `updatedBy`                                    |
| `card`     | documents | `assignee`, `at`, `board`, `by`, `column`, `description`, `due`, `in`, `labels`, `order`, `title`, `updated`, `updatedBy` |

The access rules cover `board` and `card`: each document is in a space, and only those who reach the
space reach it.

## What it lets callers do

Of its 7 Actions, people and agents may call all 7; contacts and someone signed out may call none.

| Action         | Person | Agent | Contact | Anyone | Key | What it does                                                                                       |
| -------------- | ------ | ----- | ------- | ------ | --- | -------------------------------------------------------------------------------------------------- |
| `board.create` | yes    | yes   | no      | no     | yes | Makes a board in a space, with the usual columns unless given its own.                             |
| `board.delete` | yes    | yes   | no      | no     | yes | Deletes a board, with its cards.                                                                   |
| `board.update` | yes    | yes   | no      | no     | yes | Changes a board: its name, description, columns, or whether it's archived.                         |
| `card.create`  | yes    | yes   | no      | no     | yes | Adds a card to a board: a title, and maybe its column, description, assignee, labels and due date. |
| `card.delete`  | yes    | yes   | no      | no     | yes | Deletes a card.                                                                                    |
| `card.move`    | yes    | yes   | no      | no     | yes | Moves a card: to a column, before or after another card, or to its top or bottom.                  |
| `card.update`  | yes    | yes   | no      | no     | yes | Changes a card: its title, description, assignee, labels or due date (null clears).                |

An agent works for a person, and calls what both may. A key calls only what its scope names.

What each Action takes (`features.json` has each whole schema):

| Action         | Required         | Optional                                                   |
| -------------- | ---------------- | ---------------------------------------------------------- |
| `board.create` | `in`, `name`     | `columns`, `description`                                   |
| `board.delete` | `board`          |                                                            |
| `board.update` | `board`          | `archived`, `columns`, `description`, `into`, `name`       |
| `card.create`  | `board`, `title` | `assignee`, `at`, `column`, `description`, `due`, `labels` |
| `card.delete`  | `card`           |                                                            |
| `card.move`    | `card`           | `after`, `at`, `before`, `column`                          |
| `card.update`  | `card`           | `assignee`, `description`, `due`, `labels`, `title`        |

Agents act through its 6 tools, as whoever they work for:

| Tool           | What it does                                                                                                                                                                                            | Calls          | Offered to                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------- |
| `create_board` | Make a board in this space, for work that takes more than one step.                                                                                                                                     | `board.create` | every agent, where its `offer` says |
| `create_card`  | Add a card to a board in this space: one real outcome, with its owner (assignee), what done looks like and any blocker in its description, and an honest column.                                        | `card.create`  | every agent, where its `offer` says |
| `list_boards`  | List the boards in this conversation's space: each one's name, link, and how many cards are in each column.                                                                                             |                | every agent, where its `offer` says |
| `move_card`    | Move a card in this space (by its id from read_board, or its title) to a column of its board, by the column's name or id: when its state changes, not later.                                            | `card.move`    | every agent, where its `offer` says |
| `read_board`   | Read a board in this space (by its name or id; without one, the space's first): its columns in order, with their cards, each with its id, title, owner, labels, due date and a line of its description. |                | every agent, where its `offer` says |
| `update_card`  | Change a card in this space (by its id from read_board, or its title): its title, description, assignee, labels (the whole set) or due date.                                                            | `card.update`  | every agent, where its `offer` says |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It also adds rules every read and write keeps to (`guard`).

## Where it shows

Its Views show to the model.

- **To the model:** `tool:create_board`, `tool:create_card`, `tool:list_boards`, `tool:move_card`,
  `tool:read_board`, `tool:update_card`.
- **Agents' tools:** `create_board`, `create_card`, `list_boards`, `move_card`, `read_board`,
  `update_card`.
- **Front ends:** [`boards-web`](boards-web.md).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`spaces`](spaces.md): add them too.

It ships in a package of its own, `@pairz/work@1.0.0-rc.101`, for `pairz` `1.0.0-rc.101`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
