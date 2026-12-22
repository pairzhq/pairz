---
title: "mcpClient-web"
description: "MCP client's web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# mcpClient-web

MCP client's web front end, for the browser.

```ts
import { mcpClientWeb } from "pairz/features/mcpClient/web";
```

## How it works

Connected tools, the person's page (`/connected-tools`, a tab of their Settings through the web
shell's `userMenu`): every app they connected, how each stands, its tools with a switch each,
connecting another (the catalog's, or one by its address, with a sign-in on the app's page or an API
key), signing in again, and disconnecting; and a space's Tools tab (spaces' `spaceTabs`): the apps
shared there, which everyone's agents in it use, and the person's own there, its managers sharing
one or stopping. Add it beside the web shell and spaces' front end:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, mcpClientWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show elsewhere.

- **Elsewhere:** `connected-tools`, `mcp.space`.
- **What it adds to resources:** `spaceTabs` (`tools`), `userMenu` (`connected-tools`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

It builds on no other feature.

It ships with `pairz@1.0.0-rc.113`.

## Listing

It keeps every listing rule.
