---
title: "plugins"
description: "Plugins: skills, agents, integrations, workflows and routines that go together, installed in a space in one step, and what using them costs."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# plugins

Plugins: skills, agents, integrations, workflows and routines that go together, installed in a space
in one step, and what using them costs.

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
  said before anything is made, and an install that fails leaves nothing.
- **`plugin.update`** brings one to the version the app offers now: what nobody changed is replaced,
  what someone did stays, with the plugin's own beside it to take; and one that reaches or charges
  more than what was agreed to waits for a yes to that version.
- **`plugin.remove`** takes away what it added, prices first. Workflows, cards, documents and chats
  stay, and an agent or a skill someone changed.
- **For several spaces, or the whole org** (`plugin.install` in `*`, by its owners and admins): one
  install, with one workflow where each space has its own cards, and routines that run in each. Who
  has it changes with `seen.set` (`plugin.seen`), and what it brought goes with it.
- **What a new org starts with:** as it first opens, by itself, the plugin of the partner whose link
  brought it (`@pairz/directory`), when the app offers it and it's approved for them (and the app's
  beside it, when the partner's is only for a space, so every other has someone to answer), else the
  app's (`pluginDefaults: { org: "reviews" }`), else none. Orgs from before get none by themselves.
  An app whose own agents become a plugin names `plugin.adopt` in its `upgrades`, and they have it
  as they are.
- **From outside,** where the app turns it on (`pluginImports: {}`): `plugin.import` brings a plugin
  written for Claude Code or Codex, or a skill, from a public repository on GitHub, or a server from
  the MCP registry, to one space. It waits for the org's owners and admins, who read it whole
  (`plugin.imported`) and say yes to that exact copy, naming the tools it may use
  (`plugin.approve`), or no (`plugin.refuse`). Then it's installed like any other: with no prices,
  workflows or routines, its agents held to less for good. A newer version, found each day or by
  `plugin.check`, waits the same way.
- **`plugin.list`, `plugin.get`** say what a space may have: what each adds, reaches and charges,
  and where it stands there.
- **The record** (`pluginInstall`) keeps who has it, the version and each part's id, and only these
  Actions write it.

What a plugin may bring follows what the app has: agents with `@pairz/team`, workflows with
`@pairz/work`, skills, routines and integrations with Pairz's. One that needs what isn't there says
so, and isn't installed.

Its front end is `pluginsWeb` (`@pairz/plugins/web`).

```ts
features: [models, chat, ...access, skills, routines, team, workflows, plugins, app];
```

## What it keeps

It keeps 4 collections, 1 of them on the record.

| Collection      | Kept as   | Fields                                                                                                                                                                       |
| --------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pluginCopy`    | documents | `at`, `files`, `import`                                                                                                                                                      |
| `pluginImport`  | documents | `approved`, `at`, `by`, `checked`, `gone`, `plugin`, `problem`, `refused`, `space`, `title`, `waiting`                                                                       |
| `pluginInstall` | documents | `agreed`, `at`, `by`, `digest`, `found`, `hashes`, `in`, `installed`, `parts`, `plugin`, `said`, `state`, `title`, `updated`, `version`; private: `agreed`, `hashes`, `said` |
| `pluginStart`   | documents | `at`, `before`, `done`, `partner`, `plugin`, `scope`, `space`, `team`                                                                                                        |

The access rules cover `pluginInstall`: each document is in a space, and only those who reach the
space reach it.

Its named queries read for callers, as the rules let them:

| Query              | Who outside runs it                            |
| ------------------ | ---------------------------------------------- |
| `pluginStart.mine` | people, agents for a person, keys and routines |

## What it lets callers do

Of its 22 Actions, people may call 14; agents may call 5; contacts and someone signed out may call
none.

| Action            | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                                             |
| ----------------- | ------ | ----- | ------- | ------ | --- | ------- | -------------------------------------------------------------------------------------------------------- |
| `plugin.approve`  | yes    | no    | no      | no     | no  | no      | Approves a plugin brought from outside, the exact copy that was read.                                    |
| `plugin.check`    | yes    | no    | no      | no     | no  | no      | Looks for a newer version of a plugin brought from outside.                                              |
| `plugin.get`      | yes    | yes   | no      | no     | yes | yes     | Shows what a plugin adds, reaches and charges, and where it stands in a space.                           |
| `plugin.import`   | yes    | no    | no      | no     | no  | no      | Brings a plugin, a skill or an MCP server from outside to a space, to be approved.                       |
| `plugin.imported` | yes    | yes   | no      | no     | yes | yes     | Shows a plugin brought from outside whole, to be read before it's approved.                              |
| `plugin.imports`  | yes    | yes   | no      | no     | yes | yes     | Lists the plugins brought from outside, and those that wait for a yes.                                   |
| `plugin.install`  | yes    | no    | no      | no     | no  | no      | Installs a plugin for a space, several or all: its skills, agents, integrations, workflows and routines. |
| `plugin.list`     | yes    | yes   | no      | no     | yes | yes     | Lists the plugins a space may have, and where each stands there.                                         |
| `plugin.refuse`   | yes    | no    | no      | no     | no  | no      | Refuses what waits of a plugin brought from outside, or forgets the plugin.                              |
| `plugin.remove`   | yes    | no    | no      | no     | no  | no      | Takes a plugin out of a space: what it added goes; workflows, cards, documents and chats stay.           |
| `plugin.search`   | yes    | no    | no      | no     | no  | no      | Finds MCP servers in the registry, to bring one to a space.                                              |
| `plugin.started`  | yes    | yes   | no      | no     | yes | yes     | Shows what the org started with, and what the asker could add where they are.                            |
| `plugin.tools`    | yes    | no    | no      | no     | no  | no      | Shows the tools a server of a plugin from outside offers, to name those let.                             |
| `plugin.update`   | yes    | no    | no      | no     | no  | no      | Brings an installed plugin to the version offered now, keeping what people changed.                      |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `plugin.adopt`, `plugin.before`, `plugin.change`, `plugin.renew`,
`plugin.seen`, `plugin.start`, `plugin.upgradeSeen` and `plugin.upgradeWorkflows`: its features, its
schedules and the system.

| Action the app calls      | What it does                                                                |
| ------------------------- | --------------------------------------------------------------------------- |
| `plugin.adopt`            | Gives an org from before the app's default plugin, as the org is.           |
| `plugin.before`           | Marks an org from before plugins: it starts with none by itself.            |
| `plugin.change`           | Installs, updates or removes a plugin: all of it, or nothing.               |
| `plugin.renew`            | Looks for newer versions of the plugins brought from outside.               |
| `plugin.seen`             | Changes which spaces have a plugin, and what it brought with it.            |
| `plugin.start`            | Installs the plugin a new org starts with: a partner's, or the app's.       |
| `plugin.upgradeSeen`      | Makes what each space had of the org's plugins that space's own install.    |
| `plugin.upgradeWorkflows` | Keeps what plugins made as nobody's change, once workflows have their name. |

What each Action takes (`features.json` has each whole schema):

| Action                    | Required                | Optional                                                                                   |
| ------------------------- | ----------------------- | ------------------------------------------------------------------------------------------ |
| `plugin.adopt`            | nothing                 |                                                                                            |
| `plugin.approve`          | `digest`, `import`      | `agents`, `integrations`                                                                   |
| `plugin.before`           | nothing                 |                                                                                            |
| `plugin.change`           | `work`                  | `answers`, `confirm`, `discard`, `install`, `list`, `plugin`, `running`, `take`, `without` |
| `plugin.check`            | `import`                |                                                                                            |
| `plugin.get`              | `plugin`, `space`       |                                                                                            |
| `plugin.import`           | `address`, `space`      |                                                                                            |
| `plugin.imported`         | `import`                |                                                                                            |
| `plugin.imports`          |                         | `space`                                                                                    |
| `plugin.install`          | `plugin`, `space`       | `answers`, `running`                                                                       |
| `plugin.list`             | `space`                 |                                                                                            |
| `plugin.refuse`           | `import`                |                                                                                            |
| `plugin.remove`           | `plugin`, `space`       | `discard`                                                                                  |
| `plugin.renew`            | nothing                 |                                                                                            |
| `plugin.search`           | `space`, `words`        |                                                                                            |
| `plugin.seen`             | `id`, `in`              |                                                                                            |
| `plugin.start`            | nothing                 |                                                                                            |
| `plugin.started`          |                         | `in`                                                                                       |
| `plugin.tools`            | `import`, `integration` |                                                                                            |
| `plugin.update`           | `plugin`, `space`       | `confirm`, `take`                                                                          |
| `plugin.upgradeSeen`      | nothing                 |                                                                                            |
| `plugin.upgradeWorkflows` | nothing                 |                                                                                            |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views of its own: its front ends show it, [`plugins-web`](plugins-web.md).

- **What it adds to resources:** `usageNames` (`plugin`), `workflowUses` (`prices`).

## What it needs

Nothing to set. It reads `directory`, `pluginDefaults`, `pluginImports`, `plugins` and
`routineEvents`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`spaces`](spaces.md): add them too.

It ships in a package of its own, `@pairz/plugins@1.0.0-rc.134`, for `pairz` `1.0.0-rc.134`: install
it beside `pairz`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `plugin.start` runs on `space.created`.
- `plugin.renew` calls `plugin.renew`, every 1h. Looks for newer versions of the plugins brought
  from outside.
- `plugin.start` calls `plugin.start`, once, when the runtime first starts with it. Installs the
  plugin a new org starts with: a partner's, or the app's.

## Listing

It keeps every listing rule.
