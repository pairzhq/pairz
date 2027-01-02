---
title: "column-actions-web"
description: "Column actions' web front end: \"When a card enters\", under each column in a workflow's Setup (workflows' `workflowColumnItems`), and a mark on a column that has an action, which leads there."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# column-actions-web

Column actions' web front end: "When a card enters", under each column in a workflow's Setup
(workflows' `workflowColumnItems`), and a mark on a column that has an action, which leads there.

```ts
import { columnActionsWeb } from "@pairz/work/web";
```

## How it works

There, what the column does: each action with whether it's on, how its last run went, its page with
its runs, and "Run now" about a card they pick; and a new one, set up in routines' own form, which
offers the card's parts and the workflow's fields to fill in.

```ts
await web({
  features: [webShell, chatWeb, spacesWeb, routinesWeb, workflowsWeb, columnActionsWeb],
  root,
});
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show elsewhere.

- **Elsewhere:** `column.actions`, `column.run`.
- **What it adds to resources:** `workflowColumnItems` (`actions`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`column-actions`](column-actions.md),
[`workflows-web`](workflows-web.md) and [`routines-web`](routines-web.md): add them too.

It ships in a package of its own, `@pairz/work@1.0.0-rc.137`, for `pairz` `1.0.0-rc.137`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
