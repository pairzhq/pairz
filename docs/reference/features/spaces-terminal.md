---
title: "spaces-terminal"
description: "Spaces' terminal front end."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# spaces-terminal

Spaces' terminal front end.

```ts
import { spacesTerminal } from "pairz/features/spaces/terminal";
```

## How it works

Spaces' terminal front end: how spaces look there, and its commands for spaces, members, agents,
invitations and requests to join (`/spaces`, `/space`, `/work`, `/invite`, `/remove`, `/agents`,
`/agent`, `/default`, `/invitations`, `/accept`, `/decline`, `/requests`, `/grant`, `/deny`). Add it
beside `spaces` where the terminal draws.

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show in the terminal.

- **In the terminal:** `terminal.spaces`.
- **What it adds to resources:** `commands` (`/accept`, `/agent`, `/agents`, `/decline`, `/default`,
  `/deny`, `/grant`, `/invitations`, `/invite`, `/remove`, `/requests`, `/space`, `/spaces`,
  `/work`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`spaces`](spaces.md) and [`terminal-shell`](terminal-shell.md):
add them too.

It ships with `pairz@1.0.0-rc.110`.

## Listing

It keeps every listing rule.
