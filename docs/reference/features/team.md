---
title: "team"
description: "Team: agents people make, beside those the app declares in code."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# team

Team: agents people make, beside those the app declares in code.

```ts
import { team } from "@pairz/team";
```

## How it works

A person makes one (`agent.create`: a name to call it by, what it does, instructions they can have
written for them with `agent.draft`, a model, tools, an emoji), changes it (`agent.update`) or
removes it (`agent.delete`). Chat meets them through its `agentSources` resource (`agent.define`):
they work like any agent, where they work.

With the access feature, an agent says where it works (`in`: one space, several, or all of them,
guests' chats too), and who sees it there: only those who manage every space on its list change it,
and its list (`seen.set`). The app's default agents work everywhere until the org or a space says
otherwise; its owners and admins change them (the org's version of each), take them out of every
space (`agent.delete`), or have them as the app does again (`agent.reset`). Without it, every agent
is everyone's.

Agents do the same for their person, with the tools an app gives those it lets: who there is
(`list_agents`), a new one (`propose_agent`), changing one and where it works (`change_agent`); what
changes something is the person's to allow.

```ts
features: [models, chat, ...access, team, app];
```

## What it keeps

It keeps 1 collection, on the record: every change to it is an event.

| Collection | Kept as   | Fields                                                                                                                         |
| ---------- | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `agent`    | documents | `at`, `by`, `description`, `effort`, `icon`, `in`, `instructions`, `integrations`, `like`, `model`, `name`, `outside`, `tools` |

The access rules cover `agent`: each document is in a space, and only those who reach the space
reach it.

Its named queries read for callers, as the rules let them:

| Query           | Who outside runs it                            |
| --------------- | ---------------------------------------------- |
| `agent.known`   | people, agents for a person, keys and routines |
| `agent.options` | people, agents for a person, keys and routines |

## What it lets callers do

Of its 7 Actions, people may call 6; agents may call 2; contacts and someone signed out may call
none.

| Action         | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                                                     |
| -------------- | ------ | ----- | ------- | ------ | --- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| `agent.create` | yes    | no    | no      | no     | no  | no      | Makes an agent, where you say; it's called by a name made from what it's shown as.                               |
| `agent.delete` | yes    | no    | no      | no     | no  | no      | Removes an agent people made from everywhere it works, or takes one of the app's out of every space.             |
| `agent.draft`  | yes    | yes   | no      | no     | yes | yes     | Writes instructions for an agent from its name and what it should do.                                            |
| `agent.reset`  | yes    | no    | no      | no     | no  | no      | Drops the org's changes to one of the app's agents: back to the app's.                                           |
| `agent.sketch` | yes    | yes   | no      | no     | yes | yes     | Drafts a whole agent from what it should do.                                                                     |
| `agent.update` | yes    | no    | no      | no     | no  | no      | Changes an agent people made, or the org's version of one of the app's: what it's shown as, does, is told, uses. |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `agent.define`: its features, its schedules and the system.

| Action the app calls | What it does                                                 |
| -------------------- | ------------------------------------------------------------ |
| `agent.define`       | What agents people made are, by name: those the asker meets. |

What each Action takes (`features.json` has each whole schema):

| Action         | Required              | Optional                                                                                                           |
| -------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `agent.create` | `name`                | `description`, `effort`, `from`, `icon`, `in`, `instructions`, `integrations`, `like`, `model`, `outside`, `tools` |
| `agent.define` | `names`               |                                                                                                                    |
| `agent.delete` | `agent`               |                                                                                                                    |
| `agent.draft`  | `description`, `name` | `model`                                                                                                            |
| `agent.reset`  | `agent`               |                                                                                                                    |
| `agent.sketch` | `asked`               | `kinds`                                                                                                            |
| `agent.update` | `agent`               | `description`, `effort`, `icon`, `instructions`, `integrations`, `like`, `model`, `name`, `tools`                  |

Agents act through its 3 tools, as whoever they work for:

| Tool            | What it does                                                                                                                                                                                                                       | Calls          | Offered to          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| `change_agent`  | Change an agent for the person you work for, who sees what you'd change and answers Allow or No (the turn waits): what it's shown as, what it does, its instructions, tools or kind of work, the spaces it works in, or delete it. | `agent.update` | agents that list it |
| `list_agents`   | Every agent the person you work for has met: what each is called (@name), what it does, and the spaces it works in, with their ids.                                                                                                |                | agents that list it |
| `propose_agent` | Propose a new agent for a job that keeps coming back, for the person you work for to approve (they see it and answer Allow or No; the turn waits).                                                                                 | `agent.create` | agents that list it |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It shows to the model through its tools.

- **Agents' tools:** `change_agent`, `list_agents`, `propose_agent`.
- **Front ends:** [`team-web`](team-web.md).
- **What it adds to resources:** `agentSources` (`team`).

## What it needs

You set it in `resources.team`.

| Setting                  | Type     | Required | What it is                                                        |
| ------------------------ | -------- | -------- | ----------------------------------------------------------------- |
| `team.instructionsLimit` | `number` | no       | How long an agent's instructions may be, in characters (100,000). |

It also reads `agents`, `model`, `roster` and `tools`, resource kinds the app and other features
fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md): add it too.

It ships in a package of its own, `@pairz/team@1.0.0-rc.134`, for `pairz` `1.0.0-rc.134`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
