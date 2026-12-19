---
title: "credits-web"
description: "Credits' web front end: the org page's Billing section (the web shell's `orgSettings`)."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# credits-web

Credits' web front end: the org page's Billing section (the web shell's `orgSettings`).

```ts
import { creditsWeb } from "@pairz/billing/web";
```

## How it works

Credits' web front end: the org page's Billing section (the web shell's `orgSettings`): what the org
has and how it'll be spent, adding credits and redeeming a gift code, its plan, its month's budget
and its history; for platform staff, setting all of that by hand. And a short note above where you
type (chat's `composerNotes`), so people know before they send that the org is out, or running low.
Add it beside the web shell, where the browser draws. As a team org starts (chat's `welcome`),
choosing its plan (`billing.setup`).

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `billing.composer`, `billing.org`, `billing.setup`.
- **What it adds to resources:** `composerNotes` (`billing`), `orgSettings` (`billing`), `welcome`
  (`plan`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`credits`](credits.md) and [`web-shell`](web-shell.md): add them
too.

It ships in a package of its own, `@pairz/billing@1.0.0-rc.111`, for `pairz` `1.0.0-rc.111`: install
it beside `pairz`.

## Listing

It keeps every listing rule.
