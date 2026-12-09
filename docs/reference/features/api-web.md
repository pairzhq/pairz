---
title: "api-web"
description: "The developer API's web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# api-web

The developer API's web front end, for the browser.

```ts
import { apiWeb } from "pairz/features/interfaces/web";
```

## How it works

The developer API's web front end, for the browser: a space's API tab (spaces' `spaceTabs`), where a
person makes keys for their code there, picking what each may use from presets (the `apiPresets`
resource) or one by one, sees its secret once, follows when each was last used, reads each one's
reference and revokes it; with what to paste in a terminal to try it; the space's keys among its
members (spaces' `spaceMembers`), where its managers revoke them too; and, in the command palette, a
space's keys. Add it beside the web shell and spaces' front end:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, apiWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `api.keys`, `api.members`, `api.palette`.
- **What it adds to resources:** `apiPresets` (`chat`, `read`), `palette` (`api`), `spaceMembers`
  (`api`), `spaceTabs` (`api`).

## What it needs

Nothing to set. It reads `apiPresets`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`api`](api.md) and [`web-shell`](web-shell.md): add them too.

It ships with `pairz@1.0.0-rc.95`.

## Listing

It keeps every listing rule.
