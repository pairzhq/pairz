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

With the access feature, an agent belongs to the space it was made in (`in`): only that space's
managers change it, and it's read wherever it's a member; adding it to a space is the spaces
feature's (`member.set`, by a manager who has met it). Without it, every agent is everyone's.

The org's team (with the access feature): the app's default agents, then those the org made for
itself (`in: "*"`), which work in every space. Its owners and admins change the app's ones (the
org's version of each), take them off the team (`agent.delete`) and back (`agent.restore`), or back
to the app's (`agent.reset`). An agent proposes one (`propose_agent`, the tool an app gives agents
it lets): its person sees it and says yes or no.

```ts
features: [models, chat, ...access, team, app];
```

## What it keeps

It keeps 1 collection, on the record: every change to it is an event.

| Collection | Kept as   | Fields                                                                                                                                |
| ---------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `agent`    | documents | `at`, `by`, `description`, `effort`, `icon`, `in`, `instructions`, `integrations`, `like`, `model`, `name`, `off`, `outside`, `tools` |

The access rules cover `agent`: each document is in a space, and only those who reach the space
reach it.

Its named queries read for callers, as the rules let them:

| Query           | Who outside runs it                            |
| --------------- | ---------------------------------------------- |
| `agent.known`   | people, agents for a person, keys and routines |
| `agent.options` | people, agents for a person, keys and routines |
| `agent.team`    | people, agents for a person, keys and routines |

## What it lets callers do

Of its 9 Actions, people may call 8; agents may call 3; contacts and someone signed out may call
none.

| Action          | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                                                     |
| --------------- | ------ | ----- | ------- | ------ | --- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| `agent.brought` | yes    | yes   | no      | no     | yes | yes     | The app's agents on the org's team, and those it took off.                                                       |
| `agent.create`  | yes    | no    | no      | no     | no  | no      | Makes an agent, where you say; it's called by a name made from what it's shown as.                               |
| `agent.delete`  | yes    | no    | no      | no     | no  | no      | Removes an agent people made from everywhere it works, or takes one of the app's off the org's team.             |
| `agent.draft`   | yes    | yes   | no      | no     | yes | yes     | Writes instructions for an agent from its name and what it should do.                                            |
| `agent.reset`   | yes    | no    | no      | no     | no  | no      | Drops the org's changes to one of the app's agents: back to the app's, on the team.                              |
| `agent.restore` | yes    | no    | no      | no     | no  | no      | Puts one of the app's agents the org took off its team back on it.                                               |
| `agent.sketch`  | yes    | yes   | no      | no     | yes | yes     | Drafts a whole agent from what it should do.                                                                     |
| `agent.update`  | yes    | no    | no      | no     | no  | no      | Changes an agent people made, or the org's version of one of the app's: what it's shown as, does, is told, uses. |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `agent.define`: its features, its schedules and the system.

| Action the app calls | What it does                                                 |
| -------------------- | ------------------------------------------------------------ |
| `agent.define`       | What agents people made are, by name: those the asker meets. |

What each Action takes (`features.json` has each whole schema):

| Action          | Required              | Optional                                                                                                           |
| --------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `agent.brought` | nothing               |                                                                                                                    |
| `agent.create`  | `name`                | `description`, `effort`, `from`, `icon`, `in`, `instructions`, `integrations`, `like`, `model`, `outside`, `tools` |
| `agent.define`  | `names`               |                                                                                                                    |
| `agent.delete`  | `agent`               |                                                                                                                    |
| `agent.draft`   | `description`, `name` | `model`                                                                                                            |
| `agent.reset`   | `agent`               |                                                                                                                    |
| `agent.restore` | `agent`               |                                                                                                                    |
| `agent.sketch`  | `asked`               | `kinds`                                                                                                            |
| `agent.update`  | `agent`               | `description`, `effort`, `icon`, `instructions`, `integrations`, `like`, `model`, `name`, `tools`                  |

Agents act through its tool, as whoever they work for:

| Tool            | What it does                                                                                                                                       | Calls          | Offered to          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| `propose_agent` | Propose a new agent for a job that keeps coming back, for the person you work for to approve (they see it and answer Allow or No; the turn waits). | `agent.create` | agents that list it |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It shows to the model through its tools.

- **Agents' tools:** `propose_agent`.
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

It ships in a package of its own, `@pairz/team@1.0.0-rc.119`, for `pairz` `1.0.0-rc.119`: install it
beside `pairz`.

## Listing

It keeps every listing rule.
