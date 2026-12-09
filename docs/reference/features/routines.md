---
title: "routines"
description: "Routines: a message sent to an agent on a schedule, in a space (\"every weekday at 9:00, ask @researcher for the news on X\")."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# routines

Routines: a message sent to an agent on a schedule, in a space ("every weekday at 9:00, ask
@researcher for the news on X").

```ts
import { routines } from "pairz/features/agents";
```

## How it works

- **A routine** (`routine`) says what to send, to which agent answering there, when (every day,
  weekdays or some days at a time, every few hours, once, or a cron expression, each in a timezone),
  and where it posts: always the same chat (the one it was made from, or its first run's), or a new
  chat each run, to open later, named by `chatName` (`{date}`, `{time}`, `{run}`, `{name}`). Its
  messages say they're its.
- **It runs as whoever made it,** reaching only what they reach: its timer (the runtime's,
  `routine:<id>`) is always set as its maker, whoever changes it, and time runs it as whoever set
  it. Each run calls `chat.send` and records the chat it posted in, when, and how it went
  (`routineRun`). A maker who has left the space can't send there: the run fails as forbidden, and
  says so; a manager may take it over.
- **Nobody watching:** a run's work carries the routine as its `origin`, on the actor (chat's
  shared/origin.ts), so what needs a yes can be allowed for this routine alone (computers do, on its
  page through `routinePanels`). Changing what it does makes a new version (`rev`): that yes ends.
- **Actions:** `routine.create` (those who may write in the space), `routine.update`,
  `routine.pause`, `routine.resume`, `routine.delete` and `routine.run` (now), by its maker or a
  manager there; queries for a space's routines and a routine's runs.
- **From a conversation:** agents have `schedule_routine`, `list_routines` and `cancel_routine`
  where the person they work for may make routines, so "remind me every Monday…" works from chat,
  and posts back there unless each run should be its own chat. In such a chat, `name_chat` lets the
  agent name it for what it found.

```ts
features: [models, chat, ...access, routines, app];
```

## What it keeps

It keeps 2 collections, each on the record: every change to one is an event.

| Collection   | Kept as   | Fields                                                                                                                                           |
| ------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `routine`    | documents | `in`, `name`, `text`, `agent`, `schedule`, `post`, `thread`, `chatName`, `paused`, `by`, `rev`, `at`, `updated`, `next`, `since`, `last`, `runs` |
| `routineRun` | documents | `routine`, `in`, `at`, `due`, `outcome`, `thread`, `message`, `error`, `note`, `by`                                                              |

The access rules cover `routine` and `routineRun`: each document is in a space, and only those who
reach the space reach it.

Its named queries read for callers, as the rules let them:

| Query          | Who outside runs it                            |
| -------------- | ---------------------------------------------- |
| `routine.list` | people, agents for a person, keys and routines |
| `routine.runs` | people, agents for a person, keys and routines |

## What it lets callers do

Of its 8 Actions, people and agents may call 6; contacts and someone signed out may call none.

| Action           | Person | Agent | Contact | Anyone | Key | What it does                                                             |
| ---------------- | ------ | ----- | ------- | ------ | --- | ------------------------------------------------------------------------ |
| `routine.create` | yes    | yes   | no      | no     | yes | Makes a routine: a message sent to an agent on a schedule, in a space.   |
| `routine.delete` | yes    | yes   | no      | no     | yes | Deletes a routine; the chats it posted in stay.                          |
| `routine.pause`  | yes    | yes   | no      | no     | yes | Pauses a routine: it doesn't run until it's resumed.                     |
| `routine.resume` | yes    | yes   | no      | no     | yes | Resumes a paused routine: it runs on its schedule again, from now.       |
| `routine.run`    | yes    | yes   | no      | no     | yes | Runs a routine now: its message goes to its agent at once.               |
| `routine.update` | yes    | yes   | no      | no     | yes | Changes a routine: its name, message, agent, schedule or where it posts. |

An agent works for a person, and calls what both may. A key calls only what its scope names.

Only the app's own code calls `routine.fire` and `routine.origin`: its features, its schedules and
the system.

| Action the app calls | What it does                                        |
| -------------------- | --------------------------------------------------- |
| `routine.fire`       | Runs a routine when its time comes (time calls it). |
| `routine.origin`     | A routine, as what sets work going.                 |

What each Action takes (`features.json` has each whole schema):

| Action           | Required                          | Optional                                                         |
| ---------------- | --------------------------------- | ---------------------------------------------------------------- |
| `routine.create` | `in`, `text`, `agent`, `schedule` | `name`, `post`, `chatName`, `thread`, `paused`                   |
| `routine.delete` | `routine`                         |                                                                  |
| `routine.fire`   | `routine`                         |                                                                  |
| `routine.origin` | `id`                              |                                                                  |
| `routine.pause`  | `routine`                         |                                                                  |
| `routine.resume` | `routine`                         |                                                                  |
| `routine.run`    | `routine`                         |                                                                  |
| `routine.update` | `routine`                         | `name`, `text`, `agent`, `schedule`, `post`, `chatName`, `adopt` |

Agents act through its 4 tools, as whoever they work for:

| Tool               | What it does                                                                                                                                                                                                                                                                                    | Calls            | Offered to                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------- |
| `cancel_routine`   | Delete one of this space's routines, by its [id] (from list_routines) or its name.                                                                                                                                                                                                              | `routine.delete` | every agent, where its `offer` says |
| `list_routines`    | The routines in this space: what each sends, to whom, when it runs next.                                                                                                                                                                                                                        |                  | every agent, where its `offer` says |
| `name_chat`        | Name this chat for what you found, once you have: people pick a run from a list by its name ("Nov 2 · Competitor cut 8%, we hold").                                                                                                                                                             |                  | every agent, where its `offer` says |
| `schedule_routine` | Make a routine: a message sent to an agent on a schedule, here, as the person you work for ("every weekday at 9:00, ask @researcher for the news on X", "remind me every Monday to send the report"). text is what's sent each time, written as the person would ask it; agent defaults to you. | `routine.create` | every agent, where its `offer` says |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It also adds rules every read and write keeps to (`guard`).

## Where it shows

It shows to the model through its tools.

- **Agents' tools:** `cancel_routine`, `list_routines`, `name_chat`, `schedule_routine`.
- **Front ends:** [`routines-web`](routines-web.md).
- **What it adds to resources:** `origins` (`routine`).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`spaces`](spaces.md): add them too.

It ships with `pairz@1.0.0-rc.96`.

## Listing

It keeps every listing rule.
