---
title: "skills"
description: "Skills: know-how an agent reads only when it needs it."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# skills

Skills: know-how an agent reads only when it needs it.

```ts
import { skills } from "pairz/features/skills";
```

## How it works

A skill is what a SKILL.md says: a name, when it's for, then instructions, with files it may read
besides (references, templates, scripts).

- **From code**, the `skills` resource, plain objects:
  `skills: { planning: { description, instructions, files?: { "templates.md": "…" } } }`. The
  feature ships one, opt-in: `planning` (`resources: { skills: { planning } }`).
- **Made by people** (`skill`), each kept once, with a list of the spaces that see it: one, several,
  or all of them (`skill.create` takes the place it's for, and `seen.set` changes the list). Who
  manages those spaces makes, changes and deletes it (`skill.update`, `skill.delete`): for one all
  spaces see, the org's owners and admins. Everyone there, and their agents, use it; guests, one all
  spaces see only when it's marked for them. Someone from outside never reads one, nor does an agent
  answering them. A name is used once in a space.
- **What agents see:** each turn's system text lists the name and purpose of each skill the agent
  has in that conversation (the app's, and those everyone there sees, by name, so the prompt cache
  holds until one changes), and `read_skill { name, file? }` reads one when a task calls for it. An
  agent definition may name the skills it gets (`skills: ["planning"]`); without it, all of them.

Built on chat's extension points (a `context` and a tool it offers), so chat pays nothing without
it.

```ts
features: [models, chat, ...access, skills, app];
```

## What it keeps

It keeps 2 collections, each on the record: every change to one is an event.

| Collection  | Kept as   | Fields                                                              |
| ----------- | --------- | ------------------------------------------------------------------- |
| `skill`     | documents | `at`, `by`, `description`, `files`, `in`, `name`, `size`, `updated` |
| `skillFile` | documents | `in`, `path`, `skill`, `text`                                       |

The access rules cover `skill` and `skillFile`: each document is in a space, and only those who
reach the space reach it.

Its named queries read for callers, as the rules let them:

| Query         | Who outside runs it                            |
| ------------- | ---------------------------------------------- |
| `skill.files` | people, agents for a person, keys and routines |
| `skill.list`  | people, agents for a person, keys and routines |
| `skill.read`  | people, agents for a person, keys and routines |

## What it lets callers do

Of its 4 Actions, people and agents may call 3; contacts and someone signed out may call none.

| Action         | Person | Agent | Contact | Anyone | Key | What it does                                                             |
| -------------- | ------ | ----- | ------- | ------ | --- | ------------------------------------------------------------------------ |
| `skill.create` | yes    | yes   | no      | no     | yes | Makes a skill in a space: know-how its agents read when a task needs it. |
| `skill.delete` | yes    | yes   | no      | no     | yes | Deletes a skill, with its files.                                         |
| `skill.update` | yes    | yes   | no      | no     | yes | Changes a skill: its name, when it's for, its instructions, its files.   |

An agent works for a person, and calls what both may. A key calls only what its scope names.

Only the app's own code calls `skill.seen`: its features, its schedules and the system.

| Action the app calls | What it does                                             |
| -------------------- | -------------------------------------------------------- |
| `skill.seen`         | Changes which spaces see a skill, and its files with it. |

What each Action takes (`features.json` has each whole schema):

| Action         | Required                                    | Optional                                       |
| -------------- | ------------------------------------------- | ---------------------------------------------- |
| `skill.create` | `description`, `in`, `instructions`, `name` | `files`                                        |
| `skill.delete` | `skill`                                     |                                                |
| `skill.seen`   | `id`, `in`                                  |                                                |
| `skill.update` | `skill`                                     | `description`, `files`, `instructions`, `name` |

Agents act through its tool, as whoever they work for:

| Tool         | What it does                                                                                                                 | Calls | Offered to                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------------- |
| `read_skill` | Read one of your skills (listed under Skills in your instructions): what to do, step by step, for the kind of task it's for. |       | every agent, where its `offer` says |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It also adds rules every read and write keeps to (`guard`).

## Where it shows

Its Views show to the model.

- **To the model:** `context:skills`, `context:skillsGuide`.
- **Agents' tools:** `read_skill`.
- **Front ends:** [`skills-web`](skills-web.md).
- **What it adds to resources:** `context` (`skills`, `skillsGuide`).

## What it needs

Nothing to set. It reads `skills`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md): add it too.

It ships with `pairz@1.0.0-rc.136`.

## Listing

It keeps every listing rule.
