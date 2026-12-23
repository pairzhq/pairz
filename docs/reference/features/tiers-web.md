---
title: "tiers-web"
description: "Tiers' web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# tiers-web

Tiers' web front end, for the browser.

```ts
import { tiersWeb } from "@pairz/team/web";
```

## How it works

- **The org page's Agents section** (the web shell's `orgSettings`, at `/org?tab=models`): the tiers
  as cards, each with what a typical message comes to and each kind of work's model; making one the
  default, customizing one (each kind's models, in the order they're tried, any of them first),
  making new ones, putting them in order, taking them away, what members can use; and the org's team
  under them.
- **Beside the send button** (chat's `composerControls`): the tier a chat runs on, to switch it
  there, or on home the person's default.
- **On a space's Members tab** (spaces' `spaceAgents`): the tier new chats there start on, for its
  managers to change, and on each agent its model there and its kind of work.
- **For a new org** (`tiers.setup`, a step of chat's `welcome` for its owners and admins): the tiers
  as one short choice.
- **For team's front end** (`agentKinds`): where to read the kinds of work, so making an agent asks
  for its kind instead of a model.
- **For computers' front end** (`planList`): the plans Your AI shows, from `modelChoice.harnesses`,
  in the plans' order.

Models are chosen with team's picker (`model.pick`, with `plans`: each model saying how it's paid
for). Add it beside them:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, teamWeb, tiersWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `tiers.agent`, `tiers.composer`, `tiers.org`, `tiers.setup`, `tiers.space`.
- **What it adds to resources:** `agentKinds` (`query`), `composerControls` (`tiers`), `orgSettings`
  (`models`), `planList` (`query`), `spaceAgents` (`tiers`), `welcome` (`tiers`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`tiers`](tiers.md), [`web-shell`](web-shell.md),
[`spaces-web`](spaces-web.md) and [`team-web`](team-web.md): add them too.

It ships in a package of its own, `@pairz/team@1.0.0-rc.119`, for `pairz` `1.0.0-rc.119`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
