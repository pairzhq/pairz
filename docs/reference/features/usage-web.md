---
title: "usage-web"
description: "Usage's web front end: where the app serves many orgs, the org page's Usage section (the web shell's `orgSettings`)."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# usage-web

Usage's web front end: where the app serves many orgs, the org page's Usage section (the web shell's
`orgSettings`).

```ts
import { usageWeb } from "pairz/features/billing/web";
```

## How it works

Usage's web front end: where the app serves many orgs, the org page's Usage section (the web shell's
`orgSettings`): what was spent in the billing month, against the budget and the credits left
(`billing.state`, when the credits feature is there) and the same point of the month before; day by
day and ranked by kind, space, person, agent or model; and what was done (turns, computers'
sessions, apps' days). Its owners, admins and finance see everyone's (`usage.org`,
`usage.activity`); anyone else, their own; platform staff, what it cost and the margin too. Add it
beside the web shell, where the browser draws.

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `usage.org`.
- **What it adds to resources:** `orgSettings` (`usage`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`usage`](usage.md) and [`web-shell`](web-shell.md): add them too.

It ships with `pairz@1.0.0-rc.97`.

## Listing

It keeps every listing rule.
