---
title: "routines-web"
description: "Routines' web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# routines-web

Routines' web front end, for the browser.

```ts
import { routinesWeb } from "pairz/features/agents/web";
```

## How it works

Routines' web front end, for the browser: a space's Routines tab (spaces' `spaceTabs`: each routine
who it asks, when it runs next and how its last run went; "Run now", pausing and resuming from its
row; a new one with a friendly schedule picker, from scratch or an example), a routine's page
(`/routine/<id>`: what it does, its next runs, its runs with their chats; changed in place, taken
over when its maker left), the command palette's (the web shell's `palette`), and a routine an agent
made from a conversation (chat's `toolViews` for `schedule_routine`). Add it beside the web shell:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, routinesWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `routine`, `routine.new`, `routine.palette`, `routine.step`, `routines`.
- **What it adds to resources:** `palette` (`routines`), `spaceTabs` (`routines`), `toolViews`
  (`schedule_routine`).

## What it needs

Nothing to set. It reads `routinePanels`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`routines`](routines.md) and [`web-shell`](web-shell.md): add
them too.

It ships with `pairz@1.0.0-rc.95`.

## Listing

It keeps every listing rule.
