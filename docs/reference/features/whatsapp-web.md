---
title: "whatsapp-web"
description: "WhatsApp's web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# whatsapp-web

WhatsApp's web front end, for the browser.

```ts
import { whatsappWeb } from "pairz/features/interfaces/web";
```

## How it works

WhatsApp's web front end, for the browser: a space's WhatsApp tab (spaces' `spaceTabs`): its number
(connecting one, by those who manage the space; its webhook; replacing its token; disconnecting it),
and your phone: linking it with a code you send from WhatsApp, and where your messages go; and, in
the command palette, getting there from a space. Add it beside the web shell and spaces' front end:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, whatsappWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `whatsapp.palette`, `whatsapp.space`.
- **What it adds to resources:** `palette` (`whatsapp`), `spaceTabs` (`whatsapp`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`whatsapp`](whatsapp.md) and [`web-shell`](web-shell.md): add
them too.

It ships with `pairz@1.0.0-rc.95`.

## Listing

It keeps every listing rule.
