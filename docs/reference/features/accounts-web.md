---
title: "accounts-web"
description: "Connected accounts' web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# accounts-web

Connected accounts' web front end, for the browser.

```ts
import { accountsWeb } from "pairz/features/access/web";
```

## How it works

Your AI (`/accounts`: the sections other front ends add, such as the person's plans; each provider
the app offers, connecting it in a dialog, or in place with the `accounts.connect` View, the
person's account there, reconnecting and disconnecting it; and the person's own API keys for model
providers: `accounts.keys`), and its entries in the command palette (going there, connecting,
reconnecting or disconnecting each provider). What a chat's agents run on is said over where you
type by the tiers' line (its price, on whose plan).

Other front ends add a section to the page, over the providers, with an `accountSections` resource:
`{ <key>: { view, order, plans? } }`, its View given item `{}` and hints `{ query, mode }`
(contract.ts's `AccountSection`). Computers' front end adds the person's plans (`plans:
true`:
ChatGPT is one of them, not a card of its own) and a row to their computers' page.

For the shell's account menu, it names its page in `userMenu` (the menu by the person's name, when
the shell has one). Add it beside the web shell and chat's front end:

```ts
await web({ features: [webShell, chatWeb, accountsWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `accounts`, `accounts.connect`, `accounts.keys`, `accounts.palette`.
- **What it adds to resources:** `palette` (`accounts`), `userMenu` (`accounts`).

## What it needs

Nothing to set. It reads `accountSections` and `agentKinds`, resource kinds the app and other
features fill.

## What it requires

The runtime doesn't start without [`accounts`](accounts.md) and [`web-shell`](web-shell.md): add
them too.

It ships with `pairz@1.0.0-rc.96`.

## Listing

It keeps every listing rule.
