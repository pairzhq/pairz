---
title: "skills-web"
description: "Skills' web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# skills-web

Skills' web front end, for the browser.

```ts
import { skillsWeb } from "pairz/features/skills/web";
```

## How it works

Skills' web front end, for the browser: a space's Skills, in its Plugins (spaces' `spaceTabs`: its
own skills and the app's, each opening its page; those who manage it write one from a SKILL.md or
field by field), a skill's page (`/skill/<id>`: what it says, its files as tabs, changed in place
and deleted by its managers), the command palette's (the web shell's `palette`: the tab, a skill to
read, a new one, and what to do with the one open), and an agent reading one, in a conversation
(chat's `toolViews`). Add it beside the web shell:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, skillsWeb], root });
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `skill`, `skill.new`, `skill.palette`, `skill.step`, `skills`.
- **What it adds to resources:** `palette` (`skills`), `spaceTabs` (`skills`), `toolViews`
  (`read_skill`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`skills`](skills.md) and [`web-shell`](web-shell.md): add them
too.

It ships with `pairz@1.0.0-rc.121`.

## Listing

It keeps every listing rule.
