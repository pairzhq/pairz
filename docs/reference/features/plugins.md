---
title: "plugins"
description: "Plugins: skills, agents, integrations, boards and routines that go together, installed in a space in one step, and what using them costs."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# plugins

Plugins: skills, agents, integrations, boards and routines that go together, installed in a space in
one step, and what using them costs.

```ts
import { plugins } from "@pairz/plugins";
```

## How it works

A plugin is a folder of text (`plugin.json`, `skills/`, `agents/`), so making one takes no code, and
an app writes none for any one of them.

- **The app offers them,** as plain data on the server, in its `plugins` resource, each by its name:
  `plugins: { reviews: await readPlugin(new URL("./plugins/reviews/", import.meta.url)) }`
  (`@pairz/plugins/folder`, or `pluginOf` for files kept elsewhere).
- **`plugin.install`** (those who manage the space) makes each part as that person would by hand,
  with the same Actions, so a plugin never does more than they could. Everything wrong with one is
  said before anything is made; an install that stops goes on when it's run again.
- **For the whole org** (`plugin.install` in `*`, by its owners and admins): the app's agents it
  uses work in every space and join new ones, the one it says to talk to first answering their new
  chats.
- **What a new org starts with:** as it first opens, by itself, the plugin of the partner whose link
  brought it (`@pairz/directory`), when the app offers it and it's approved for them, else the app's
  (`pluginDefaults: { org: "reviews" }`), else none. Orgs from before get none by themselves. An app
  whose own agents become a plugin names `plugin.adopt` in its `upgrades`, and they have it as they
  are.
- **`plugin.list`, `plugin.get`** say what a space may have: what each adds, reaches and charges,
  and where it stands there.
- **The record** (`pluginInstall`) keeps the version and each part's id, in its space.

What a plugin may bring follows what the app has: agents with `@pairz/team`, boards with
`@pairz/work`, skills, routines and integrations with Pairz's. One that needs what isn't there says
so, and isn't installed.

Its front end is `pluginsWeb` (`@pairz/plugins/web`).

```ts
features: [models, chat, ...access, skills, routines, team, boards, plugins, app];
```

## What it keeps

It keeps 2 collections, 1 of them on the record.

| Collection      | Kept as   | Fields                                                                                                                                                    |
| --------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pluginInstall` | documents | `at`, `by`, `digest`, `found`, `hashes`, `installed`, `parts`, `plugin`, `problem`, `rev`, `scope`, `space`, `state`, `team`, `title`, `tried`, `version` |
| `pluginStart`   | documents | `at`, `before`, `done`, `partner`, `plugin`, `scope`, `space`                                                                                             |

The access rules cover `pluginInstall`: each document is in a space, and only those who reach the
space reach it.

Its named queries read for callers, as the rules let them:

| Query              | Who outside runs it                            |
| ------------------ | ---------------------------------------------- |
| `pluginStart.mine` | people, agents for a person, keys and routines |

## What it lets callers do

Of its 8 Actions, people may call 4; agents may call 3; contacts and someone signed out may call
none.

| Action           | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                         |
| ---------------- | ------ | ----- | ------- | ------ | --- | ------- | ------------------------------------------------------------------------------------ |
| `plugin.get`     | yes    | yes   | no      | no     | yes | yes     | Shows what a plugin adds, reaches and charges, and where it stands in a space.       |
| `plugin.install` | yes    | no    | no      | no     | no  | no      | Installs a plugin in a space: its skills, agents, integrations, boards and routines. |
| `plugin.list`    | yes    | yes   | no      | no     | yes | yes     | Lists the plugins a space may have, and where each stands there.                     |
| `plugin.started` | yes    | yes   | no      | no     | yes | yes     | Shows what the org started with, and what the asker could add where they are.        |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `plugin.adopt`, `plugin.before`, `plugin.start` and `plugin.team`: its
features, its schedules and the system.

| Action the app calls | What it does                                                          |
| -------------------- | --------------------------------------------------------------------- |
| `plugin.adopt`       | Gives an org from before the app's default plugin, as the org is.     |
| `plugin.before`      | Marks an org from before plugins: it starts with none by itself.      |
| `plugin.start`       | Installs the plugin a new org starts with: a partner's, or the app's. |
| `plugin.team`        | Takes an agent a plugin brought off the org's team, or puts it back.  |

What each Action takes (`features.json` has each whole schema):

| Action           | Required          | Optional             |
| ---------------- | ----------------- | -------------------- |
| `plugin.adopt`   | nothing           |                      |
| `plugin.before`  | nothing           |                      |
| `plugin.get`     | `plugin`, `space` |                      |
| `plugin.install` | `plugin`, `space` | `answers`, `running` |
| `plugin.list`    | `space`           |                      |
| `plugin.start`   | nothing           |                      |
| `plugin.started` |                   | `in`                 |
| `plugin.team`    | `agent`, `off`    |                      |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views of its own: its front ends show it, [`plugins-web`](plugins-web.md).

- **What it adds to resources:** `orgTeams` (`plugins`).

## What it needs

Nothing to set. It reads `directory`, `pluginDefaults`, `plugins` and `routineEvents`, resource
kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`spaces`](spaces.md): add them too.

It ships in a package of its own, `@pairz/plugins@1.0.0-rc.119`, for `pairz` `1.0.0-rc.119`: install
it beside `pairz`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `plugin.start` runs on `space.created`.
- `plugin.start` calls `plugin.start`, once, when the runtime first starts with it. Installs the
  plugin a new org starts with: a partner's, or the app's.

## Listing

It keeps every listing rule.
