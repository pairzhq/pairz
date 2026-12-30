---
title: "team-web"
description: "Team's web front end, for the browser: making and changing agents."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# team-web

Team's web front end, for the browser: making and changing agents.

```ts
import { teamWeb } from "@pairz/team/web";
```

## How it works

Each agent has a page (`/agent/<id>`, kind `agent`): who it is, where it works among the person's
spaces, what it's told; changed in place and deleted by those who manage where it belongs, the app's
own read only (a manager starts a new one from it). Adding an agent to a space (`agent.add`: one the
person has met, or a new one made there, its instructions written for them if they like) is the
Agents tab of spaces' invite surface (spaces' `spaceInvite` resource, named here; Personal spaces
too). In the command palette (`agent.palette`): agents to go to, adding one, making one, making one
the default responder, and what to do with the one open. Chat's front end shows agents in chats;
spaces' adds them. Other front ends choose a model with the same picker (`model.pick`: item
`{ value }`, hints `{ action, input, look? }`, calling `action` with what's chosen). Add it beside
them:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, teamWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `agent`, `agent.add`, `agent.org`, `agent.palette`, `model.pick`.
- **What it adds to resources:** `palette` (`agents`), `spaceInvite` (`agents`).

## What it needs

Nothing to set. It reads `agentKinds` and `agentPanels`, resource kinds the app and other features
fill.

## What it requires

The runtime doesn't start without [`team`](team.md) and [`web-shell`](web-shell.md): add them too.

It ships in a package of its own, `@pairz/team@1.0.0-rc.126`, for `pairz` `1.0.0-rc.126`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
