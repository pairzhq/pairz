---
title: "computers-terminal"
description: "Computers' terminal front end: `/computers` and `/computer`."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# computers-terminal

Computers' terminal front end: `/computers` and `/computer`.

```ts
import { computersTerminal } from "pairz/features/computers/terminal";
```

## How it works

What agents wait on you for at a computer is asked as chat asks everything: chat's terminal shows it
above where you type, and `/approve` answers it. Add it beside `computers` where the terminal draws.

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `commands` (`/computer`, `/computers`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`computers`](computers.md) and
[`terminal-shell`](terminal-shell.md): add them too.

It ships with `pairz@1.0.0-rc.118`.

## Listing

It keeps every listing rule.
