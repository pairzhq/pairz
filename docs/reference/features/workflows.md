---
title: "workflows"
description: "Workflows: columns that cards go through, in a space, for people and agents, the team's operational source of truth."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# workflows

Workflows: columns that cards go through, in a space, for people and agents, the team's operational
source of truth.

```ts
import { workflows } from "@pairz/work";
```

## How it works

Workflows: columns that cards go through, in a space, for people and agents, the team's operational
source of truth: one real outcome per card, with its owner, what done looks like, an honest column,
and any blocker. The workflow is what's saved; its board is how people look at its cards.

- **Workflows** (`workflow`) say who sees them (one space, several, or all: the spaces feature's
  list), with their columns in order (a new one starts with Backlog, To do, Doing, Blocked, In
  review and Done), each under a name of its own and standing for one of six stages of work
  (`STAGES`), so what's under way is known whatever a column is called; **cards** (`card`) are in a
  workflow, in a column, at an order there. A workflow may have fields of its own (text, a number, a
  date, a choice, a checkbox, a link, other cards), which its cards hold values for: a price, a page
  count, the site to look at, the epic it's part of. One marked required is needed to leave the
  first column. One taken off leaves its values on the cards, and shows them again once it's back.
  The spaces feature's rules keep every read and write to what the actor reaches.
- **In several spaces**, a workflow is one process: its columns, fields and what they start are the
  same for all, and whoever may write in every one of them sets it up. Each card is for a space of
  those, several, or all (`own`), and a space sees its own; the spaces the workflow says (`watch`)
  see every card. A space that comes off the list no longer sees it; its cards stay as they were,
  and show again once it's back.
- **A card points to others** (a field of type `card`) wherever they are, and each says what points
  to it. Whoever can't see the other end reads that there's a card they can't see, and nothing more
  (`card.links`).
- **People** use the Actions: `workflow.create`, `workflow.update` (its name, description and
  columns: added, renamed, reordered, removed when empty or with their cards moved elsewhere; its
  fields, and who sees every card), `workflow.delete` (with its cards), `card.create`, `card.update`
  (`null` clears a field), `card.move` (to a column, before or after a card, or at its top or
  bottom; unless given, the top of a finished column and the bottom of any other) and `card.delete`;
  and `seen.set` for who sees either. What several documents must agree on commits together. Nothing
  outside writes either directly (the REST API, a browser's socket): only these Actions keep a
  workflow's columns and its cards' order agreeing.
- **Agents** get tools wherever their conversation is in a space: `list_workflows`, `read_workflow`,
  `create_workflow`, `update_workflow`, `create_card`, `update_card`, `move_card`, naming people,
  agents and fields as people do. Each turn they know that space's workflows, what each is for, and
  its cards under way or blocked (the `workflows` context), so long work keeps to its goal however
  much is said since.
- **Other features** may use a workflow's columns and fields (a routine that starts when a card
  enters one): each says so in `workflowUses`, so taking one off asks first, and sets it in the
  workflow's Setup on the web, by `workflowColumnItems` (both in the contract).

Its front end is `workflowsWeb` (`@pairz/work/web`).

```ts
features: [models, chat, ...access, workflows];
```

## What it keeps

It keeps 3 collections, 2 of them on the record.

| Collection | Kept as   | Fields                                                                                                                                        |
| ---------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `card`     | documents | `assignee`, `at`, `by`, `column`, `description`, `due`, `fields`, `in`, `labels`, `order`, `own`, `title`, `updated`, `updatedBy`, `workflow` |
| `cardLink` | documents | `at`, `field`, `from`, `n`, `to`, `workflow`                                                                                                  |
| `workflow` | documents | `archived`, `at`, `by`, `columns`, `description`, `fields`, `in`, `name`, `updated`, `updatedBy`, `watch`, `watching`                         |

The access rules cover `card` and `workflow`: each document is in a space, and only those who reach
the space reach it.

Its named queries read for callers, as the rules let them:

| Query             | Who outside runs it                            |
| ----------------- | ---------------------------------------------- |
| `card.find`       | people, agents for a person, keys and routines |
| `card.links`      | people, agents for a person, keys and routines |
| `card.pointing`   | people, agents for a person, keys and routines |
| `workflow.rights` | people, agents for a person, keys and routines |
| `workflow.spaces` | people, agents for a person, keys and routines |

## What it lets callers do

Of its 17 Actions, people and agents may call 7; contacts and someone signed out may call none.

| Action            | Person | Agent | Contact | Anyone | Key | What it does                                                                                                                                          |
| ----------------- | ------ | ----- | ------- | ------ | --- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `card.create`     | yes    | yes   | no      | no     | yes | Adds a card to a workflow: a title, and maybe the spaces it's for, its column, description, assignee, labels, due date and the workflow's own fields. |
| `card.delete`     | yes    | yes   | no      | no     | yes | Deletes a card.                                                                                                                                       |
| `card.move`       | yes    | yes   | no      | no     | yes | Moves a card: to a column, before or after another card, or to its top or bottom.                                                                     |
| `card.update`     | yes    | yes   | no      | no     | yes | Changes a card: its title, description, assignee, labels, due date or its workflow's own fields (null clears).                                        |
| `workflow.create` | yes    | yes   | no      | no     | yes | Makes a workflow in a space, with the usual columns unless given its own, and maybe fields of its own.                                                |
| `workflow.delete` | yes    | yes   | no      | no     | yes | Deletes a workflow, with its cards.                                                                                                                   |
| `workflow.update` | yes    | yes   | no      | no     | yes | Changes a workflow: its name, description, columns, its cards' own fields, who sees every card, or whether it's archived.                             |

An agent works for a person, and calls what both may. A key calls only what its scope names.

Only the app's own code calls `board.upgradeStages`, `card.follow`, `card.gone`, `card.link`,
`card.linked`, `card.place`, `card.seen`, `workflow.renamed`, `workflow.seen` and `workflow.spaces`:
its features, its schedules and the system.

| Action the app calls  | What it does                                                                     |
| --------------------- | -------------------------------------------------------------------------------- |
| `board.upgradeStages` | Says the stage of work each column from before stands for.                       |
| `card.follow`         | Takes a workflow's cards along as its columns and fields change.                 |
| `card.gone`           | Takes away what goes with a deleted card or workflow.                            |
| `card.link`           | Points a card to others.                                                         |
| `card.linked`         | Reads what cards point to, and what points to one.                               |
| `card.place`          | Finds a card's place in a column.                                                |
| `card.seen`           | Says whose a card is, and so who sees it.                                        |
| `workflow.renamed`    | Says a document as workflows are called now, or were before they had their name. |
| `workflow.seen`       | Says who sees a workflow.                                                        |
| `workflow.spaces`     | Names the spaces that see workflows, to who sees their every card.               |

What each Action takes (`features.json` has each whole schema):

| Action                | Required                            | Optional                                                                           |
| --------------------- | ----------------------------------- | ---------------------------------------------------------------------------------- |
| `board.upgradeStages` | nothing                             |                                                                                    |
| `card.create`         | `title`, `workflow`                 | `assignee`, `at`, `column`, `description`, `due`, `fields`, `in`, `labels`         |
| `card.delete`         | `card`                              |                                                                                    |
| `card.follow`         | `by`, `retyped`, `was`, `workflow`  | `into`                                                                             |
| `card.gone`           |                                     | `card`, `workflow`                                                                 |
| `card.link`           | `card`, `links`, `seen`, `workflow` |                                                                                    |
| `card.linked`         | `cards`                             | `latest`                                                                           |
| `card.move`           | `card`                              | `after`, `at`, `before`, `column`                                                  |
| `card.place`          | `column`, `workflow`                | `after`, `at`, `before`, `card`                                                    |
| `card.seen`           | `id`, `in`                          |                                                                                    |
| `card.update`         | `card`                              | `assignee`, `description`, `due`, `fields`, `labels`, `title`                      |
| `workflow.create`     | `in`, `name`                        | `columns`, `description`, `fields`                                                 |
| `workflow.delete`     | `workflow`                          |                                                                                    |
| `workflow.renamed`    | `collection`, `doc`                 | `back`                                                                             |
| `workflow.seen`       | `id`, `in`                          |                                                                                    |
| `workflow.spaces`     | `workflows`                         |                                                                                    |
| `workflow.update`     | `workflow`                          | `archived`, `columns`, `confirm`, `description`, `fields`, `into`, `name`, `watch` |

Agents act through its 7 tools, as whoever they work for:

| Tool              | What it does                                                                                                                                                                                                                                                                          | Calls             | Offered to                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ----------------------------------- |
| `create_card`     | Add a card to a workflow in this space (its first, unless you name one): one real outcome, with its owner, what done looks like and any blocker in its description, and an honest column (the first, unless you say).                                                                 | `card.create`     | every agent, where its `offer` says |
| `create_workflow` | Make a workflow in this space: columns that cards go through, shown as a board, for work that takes more than one step.                                                                                                                                                               | `workflow.create` | every agent, where its `offer` says |
| `list_workflows`  | List this space's workflows (columns that cards go through, shown as a board): each one's name, link, who else sees it, and how many of this space's cards are in each column (50+: that many, and older ones). read_workflow reads one.                                              |                   | every agent, where its `offer` says |
| `move_card`       | Move a card in this space to a column of its workflow when its state changes, not later.                                                                                                                                                                                              | `card.move`       | every agent, where its `offer` says |
| `read_workflow`   | Read a workflow in this space (its first, unless you name one): its own fields; its columns in order, with their cards, each with its id, title, owner, labels, due date, fields and a line of its description; and which columns start work when a card enters them.                 |                   | every agent, where its `offer` says |
| `update_card`     | Change a card in this space: its title, description, assignee, labels, due date, the workflow's own fields, or the spaces it's for.                                                                                                                                                   | `card.update`     | every agent, where its `offer` says |
| `update_workflow` | Set up a workflow of this space (its first, unless you name one): its name, what it's for, its columns and its cards' own fields (add, rename, change, move, take off, bring back: what you don't name stays as it is), who sees it and who sees every card; or archive or delete it. | `workflow.update` | every agent, where its `offer` says |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It also adds rules every read and write keeps to (`guard`).

## Where it shows

Its Views show to the model.

- **To the model:** `context:workflows`, `tool:create_card`, `tool:create_workflow`,
  `tool:list_workflows`, `tool:move_card`, `tool:read_workflow`, `tool:update_card`,
  `tool:update_workflow`.
- **Agents' tools:** `create_card`, `create_workflow`, `list_workflows`, `move_card`,
  `read_workflow`, `update_card`, `update_workflow`.
- **Front ends:** [`workflows-web`](workflows-web.md).
- **What it adds to resources:** `context` (`workflows`).

## What it needs

Nothing to set. It reads `workflowUses`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`spaces`](spaces.md): add them too.

It ships in a package of its own, `@pairz/work@1.0.0-rc.136`, for `pairz` `1.0.0-rc.136`: install it
beside `pairz`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `workflow.watched` runs on `workflow.updated`.
- It emits `workflow.shown`. Who sees a workflow changed.

## Listing

It keeps every listing rule.
