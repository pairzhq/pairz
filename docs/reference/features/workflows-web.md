---
title: "workflows-web"
description: "Workflows' web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# workflows-web

Workflows' web front end, for the browser.

```ts
import { workflowsWeb } from "@pairz/work/web";
```

## How it works

- **The Workflows tab** of a space, and of the org (spaces' `tabs`): the workflows seen there, each
  with who else sees it; with one, its board; with none, what a workflow is for and one made in a
  click. Beside a chat (the side panel), the same, compact: columns stacked.
- **A workflow's page** (`/workflow/<id>`, kind `workflow`; `?in=` a space's own cards, else all its
  reader sees, each saying whose it is; `?card=` opens a card, `?setup=` its Setup, at a column; an
  address from before, `/board/<id>`, leads there): its name renamed in place, what it's for,
  filters (space, owner, label, field, words), "New card", and its columns side by side, cards
  dragged within and across them by pointer (touch too) or moved by keyboard, a quick add at each
  column's foot, columns added, renamed, moved and removed.
- **Setup**, on that page: the process in one place. Its columns, each with its stage and what other
  features set there (`workflowColumnItems`), its cards' fields, who sees it, who sees every card,
  and deleting it.
- **A card's details:** a dialog (a sheet on a phone): its title, column, whose it is, owner,
  labels, due date, the workflow's own fields (the cards it points to, found by title) and Markdown
  description, what points to it, deleting it.
- **The command palette** (the web shell's `palette`): a workflow to go to, a new card on the one
  open, a new workflow.
- **In a conversation** (chat's `toolViews`): an agent's call to a workflow's tool, as what it
  changed, linking to the workflow.

The empty tab's line about agents is the app's: `workflowsText: { agentHint: "…" }` (a resource).

```ts
await web({ features: [webShell, chatWeb, spacesWeb, workflowsWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `board`, `card.find`, `card.links`, `workflow`, `workflow.cards`,
  `workflow.inline`, `workflow.step`, `workflows.palette`, `workflows.tab`.
- **What it adds to resources:** `palette` (`workflows`), `tabs` (`workflows`), `toolViews`
  (`create_board`, `create_card`, `create_workflow`, `list_boards`, `list_workflows`, `move_card`,
  `read_board`, `read_workflow`, `update_board`, `update_card`, `update_workflow`).

## What it needs

Nothing to set. It reads `workflowColumnItems` and `workflowsText`, resource kinds the app and other
features fill.

## What it requires

The runtime doesn't start without [`workflows`](workflows.md) and [`web-shell`](web-shell.md): add
them too.

It ships in a package of its own, `@pairz/work@1.0.0-rc.134`, for `pairz` `1.0.0-rc.134`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
