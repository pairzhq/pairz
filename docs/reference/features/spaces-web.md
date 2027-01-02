---
title: "spaces-web"
description: "Spaces' web front end."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# spaces-web

Spaces' web front end.

```ts
import { spacesWeb } from "pairz/features/spaces/web";
```

## How it works

In the sidebar, the org, then the spaces you reach, as a tree: each a link to its page, with what
other front ends show under it once unfolded (`spaceSidebar`: its latest chats), making a new one,
and those archived, apart and folded; over it, invitations to you, to join or decline (and on home,
through chat's `home` resource). A space's page (`/space/<id>`): its header, then the tabs front
ends add (`tabs`), of which this one adds Members (who's in it, by kind: people, agents as chat
shows them, spaces; inviting, and the invitations waiting; requests to join) and Settings (its name,
its default responder, archiving it, leaving it). Adding to a space is one surface (`space.invite`):
People, then the kinds other front ends add (`spaceInvite`: team's Agents). And the side panel
beside a chat (the web shell's `panel`): the chat's space, its tabs compact. A message refused for
naming agents that don't answer in its space (chat's `refusals`, `not_here`): who, and adding them
there to send it.

In the command palette (the web shell's `palette`): spaces to go to, what to do with the one you're
in, a new one, and invitations; and the space picker every "Move to…" opens (`space.pick`, a step's
View). The resource kinds are in contract.ts. Add it beside the web shell.

The org's page (`/org`) is the same page, of the whole org: its Overview (its spaces, and what front
ends show at a glance, `overview`), the tabs they give the org, Members (its people and their roles;
for its owners and admins, inviting by email, the invitations waiting, changing roles and taking
someone out, handing over the spaces only they managed) and Settings (About: its name, renamed by
its owners; your role; what its owners and admins can see). In an app that serves one org, the org
is the app. Its guests, who work only in the spaces they're invited to, have no page for it. Owners
and admins reach every space: the sidebar lists the ones they're in, and the Overview all of them.

On the rail, the sidebar folded (the web shell's), the org and the spaces in use are a face each
(`spaces.rail`), and invitations one mark (`invitations.rail`).

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `invitations`, `invitations.home`, `invitations.rail`, `members`, `org`,
  `org.about`, `org.overview`, `org.people`, `seen.spaces`, `space`, `space.invite`,
  `space.not-here`, `space.panel`, `space.pick`, `space.settings`, `spaces.palette`, `spaces.rail`,
  `web.spaces`.
- **What it adds to resources:** `home` (`invitations`), `moved` (`/computers`, `/connected-tools`,
  `/settings/computers`, `/settings/connected-tools`, `/settings/toolbox`), `names` (`people`),
  `overview` (`people`), `palette` (`spaces`), `panel` (`on`, `title`, `view`), `refusals`
  (`not_here`), `sidebar` (`invitations`, `spaces`), `tabs` (`about`, `general`, `members`,
  `overview`, `settings`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`spaces`](spaces.md) and [`web-shell`](web-shell.md): add them
too.

It ships with `pairz@1.0.0-rc.136`.

## Listing

It keeps every listing rule.
