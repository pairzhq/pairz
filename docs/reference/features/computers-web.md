---
title: "computers-web"
description: "Computers' web front end, for the browser."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# computers-web

Computers' web front end, for the browser.

```ts
import { computersWeb } from "pairz/features/computers/web";
```

## How it works

Computers' web front end, for the browser: a space's Computers tab (its computers: connecting one,
adding one of yours, which one agents use, who answers what they ask; then the terminal, jobs, files
and previews in the space's folder; and its environment, a section of it) and its Apps (what was
published from them, each with its addresses, logs and variables), on its page and in the panel
beside a chat; a computer's own page at `/computer/<id>`, for its owner; Your AI's plans (the
accounts feature's `accountSections`: a row per plan the app uses, saying what it pays for and how
it stands, and how it runs only where that matters, and the connect flow, which readies a computer,
installs and signs in each plan's CLI, and tests it; then a row to Your computers); the person's
computers' page, `/computers` (`computers`: each one's state, the plans it runs, its month and its
Terminal; `computer.yours`, the same as a section of an app's own page), with the palette's commands
to connect each, and a step for the app's welcome (`computer.plans.welcome`); a slot for what a
computer costs (`computer.cost`, filled by the app's cost display); in chats, what an agent asks to
do on one (the command, what a write will write, an app it would publish: chat's card for it, with
its answers, through chat's `askViews`) and their calls to computer tools, shown as commands and
output, files and changes, links. Add it beside the web shell and chat's and spaces' front ends:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, computersWeb], root });
```

It fills chat's `askViews` and `toolViews` resources, spaces' `spaceTabs`, routines' `routinePanels`
(what a routine may do on its own), accounts' `accountSections` (the plans) and the web shell's
`palette` (moving one of yours to another space, through spaces' picker, as each computer's menu
does; signing a plan in), and reads the spaces the person reaches (`space.reached`). A job that
serves a port gets a preview (`computer.preview`), opened in a tab, its link copied, for the space's
members or anyone with the link; published under a name (`computer.publish`), it's an app. A space's
environment: its variables and secrets, which its managers add, change and remove. What a computer
the app keeps costs, in a line, for other front ends to place (`computer.cost`: an hour awake, how
far credits go, this month so far).

Other front ends add to it through three resources: `computerKinds`, kinds of computer beyond
people's own machines (cloud computers: making one is a choice where people add a computer; their
state shows wherever they do; asleep, they wake), `jobActions`, what else a job that serves a port
can become (published as an app), and `envActions`, what else a space's environment reaches (its
apps, given it again).

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

Its Views show on the web.

- **On the web:** `computer`, `computer.apps`, `computer.ask`, `computer.cost`, `computer.palette`,
  `computer.plans`, `computer.plans.palette`, `computer.plans.welcome`, `computer.routine`,
  `computer.space`, `computer.step`, `computer.yours`, `computer.yours.link`, `computers`,
  `env.space`.
- **What it adds to resources:** `accountSections` (`plans`), `askViews` (`destroy`, `jobs`,
  `publish`, `terminal`, `writes`), `palette` (`computers`, `plans`), `routinePanels` (`computers`),
  `spaceTabs` (`apps`, `computer`, `env`), `toolViews` (`browser`, `edit_file`, `job_logs`,
  `list_files`, `list_jobs`, `read_file`, `save_file`, `send_file`, `start_job`, `stop_job`,
  `terminal`, `web_search`, `write_file`), `userMenu` (`computers`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`computers`](computers.md) and [`web-shell`](web-shell.md): add
them too.

It ships with `pairz@1.0.0-rc.122`.

## Listing

It keeps every listing rule.
