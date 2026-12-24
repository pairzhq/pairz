---
title: "routines"
description: "Routines: something done by itself in a space, on a schedule or when something happens there (\"every weekday at 9:00, ask @researcher for the news on X\"; \"when a card is done, ask @writer for a summary\")."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# routines

Routines: something done by itself in a space, on a schedule or when something happens there ("every
weekday at 9:00, ask @researcher for the news on X"; "when a card is done, ask @writer for a
summary").

```ts
import { routines } from "pairz/features/routines";
```

## How it works

- **A routine** (`routine`) does one thing: sends a message to an agent answering there (`text`,
  `agent`), calls a tool one of them has, with no agent (`tool`), or runs another routine
  (`routine`). It says when (every day, weekdays or some days at a time, every few hours, once, or a
  cron expression, each in a timezone; or on an event), and where it posts: always the same chat
  (the one it was made from, or its first run's), a new chat each run, to open later, named by
  `chatName` (`{date}`, `{time}`, `{run}`, `{name}`), or one chat for each document that starts it
  (`post: "card"`). Its messages say they're its.
- **On an event:** `{ kind: "event", on: "card.updated", where: {
  "doc.column": "done" } }`, the
  types the app names (`routineEvents`) and a filter on the event's data, as a Processor's. Only
  events of its own space start it, whoever caused them. What it says of the event's document is
  filled in (`{card.title}`, `{doc.fields.site}`), and an agent gets the whole document after it,
  marked as content. The run is the routine's and the event's: the same event never runs it twice.
- **Loops stop.** Work carries every routine that led to it, however far it goes: a routine never
  starts from its own work, five in a row is the most, and events start each one 200 times an hour
  at most (the `routines` resource's `runsPerHour`).
- **It runs as whoever made it,** reaching only what they reach: its timer (the runtime's,
  `routine:<id>`) is always set as its maker, whoever changes it, and time runs it as whoever set
  it. Each run calls `chat.send` and records the chat it posted in, when, and how it went
  (`routineRun`). A maker who has left the space can't send there: the run fails as forbidden, and
  says so; a manager may take it over.
- **Nobody watching:** a run's work carries the routine as its `origin`, on the actor (chat's
  lib/origin.ts), so what needs a yes can be allowed for this routine alone (computers do, on its
  page through `routinePanels`). Changing what it does makes a new version (`rev`): that yes ends. A
  tool it calls itself waits for a yes too, and its run goes on once it's given. Work an event
  started doesn't read its maker's Personal space.
- **Actions:** `routine.create` (those who may write in the space), `routine.update`,
  `routine.pause` (with why, when something else does), `routine.resume`, `routine.delete` and
  `routine.run` (now, about a document when events start it), by its maker or a manager there;
  `routine.tools`, those one may call; queries for a space's routines, a routine's runs, and the
  events that may start one.
- **From a conversation:** agents have `schedule_routine`, `list_routines` and `cancel_routine`
  where the person they work for may make routines, so "remind me every Monday…" works from chat,
  and posts back there unless each run should be its own chat. In such a chat, `name_chat` lets the
  agent name it for what it found.

```ts
features: [models, chat, ...access, routines, app];
// app: resources: { routineEvents: { "card.updated": { title: "A card changes" } } }
```

## What it keeps

It keeps 2 collections, each on the record: every change to one is an event.

| Collection   | Kept as   | Fields                                                                                                                                                                                               |
| ------------ | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `routine`    | documents | `agent`, `at`, `by`, `changedBy`, `chatName`, `in`, `key`, `last`, `name`, `next`, `paused`, `pausedFor`, `post`, `rev`, `routine`, `runs`, `schedule`, `since`, `text`, `thread`, `tool`, `updated` |
| `routineRun` | documents | `about`, `at`, `by`, `call`, `due`, `error`, `event`, `in`, `key`, `message`, `note`, `outcome`, `output`, `routine`, `started`, `thread`, `times`                                                   |

The access rules cover `routine` and `routineRun`: each document is in a space, and only those who
reach the space reach it.

Its named queries read for callers, as the rules let them:

| Query            | Who outside runs it                            |
| ---------------- | ---------------------------------------------- |
| `routine.list`   | people, agents for a person, keys and routines |
| `routine.runs`   | people, agents for a person, keys and routines |
| `routine.starts` | people, agents for a person, keys and routines |

## What it lets callers do

Of its 9 Actions, people and agents may call 7; contacts and someone signed out may call none.

| Action           | Person | Agent | Contact | Anyone | Key | What it does                                                                                                                     |
| ---------------- | ------ | ----- | ------- | ------ | --- | -------------------------------------------------------------------------------------------------------------------------------- |
| `routine.create` | yes    | yes   | no      | no     | yes | Makes a routine: a message to an agent, a tool or another routine, run in a space on a schedule or when something happens there. |
| `routine.delete` | yes    | yes   | no      | no     | yes | Deletes a routine; the chats it posted in stay.                                                                                  |
| `routine.pause`  | yes    | yes   | no      | no     | yes | Pauses a routine: it doesn't run until it's resumed.                                                                             |
| `routine.resume` | yes    | yes   | no      | no     | yes | Resumes a paused routine: it runs on its schedule again, from now.                                                               |
| `routine.run`    | yes    | yes   | no      | no     | yes | Runs a routine now, about a document when it's one that events start.                                                            |
| `routine.tools`  | yes    | yes   | no      | no     | yes | The tools a routine in a space can call with no agent.                                                                           |
| `routine.update` | yes    | yes   | no      | no     | yes | Changes a routine: its name, what it does, its schedule or what starts it, where it posts.                                       |

An agent works for a person, and calls what both may. A key calls only what its scope names.

Only the app's own code calls `routine.fire` and `routine.origin`: its features, its schedules and
the system.

| Action the app calls | What it does                                        |
| -------------------- | --------------------------------------------------- |
| `routine.fire`       | Runs a routine when its time comes (time calls it). |
| `routine.origin`     | A routine, as what sets work going.                 |

What each Action takes (`features.json` has each whole schema):

| Action           | Required         | Optional                                                                                  |
| ---------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| `routine.create` | `in`, `schedule` | `agent`, `chatName`, `key`, `name`, `paused`, `post`, `routine`, `text`, `thread`, `tool` |
| `routine.delete` | `routine`        |                                                                                           |
| `routine.fire`   | `routine`        |                                                                                           |
| `routine.origin` | `id`             |                                                                                           |
| `routine.pause`  | `routine`        | `why`                                                                                     |
| `routine.resume` | `routine`        |                                                                                           |
| `routine.run`    | `routine`        | `about`, `after`                                                                          |
| `routine.tools`  | `in`             | `event`                                                                                   |
| `routine.update` | `routine`        | `adopt`, `agent`, `chatName`, `key`, `name`, `post`, `runs`, `schedule`, `text`, `tool`   |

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

You set it in `resources.routines`.

| Setting                | Type     | Required | What it is |
| ---------------------- | -------- | -------- | ---------- |
| `routines.runsPerHour` | `number` | no       |            |

It also reads `routineChecks`, `routineEvents` and `shared`, resource kinds the app and other
features fill.

## What it requires

The runtime doesn't start without [`chat`](chat.md) and [`spaces`](spaces.md): add them too.

It ships with `pairz@1.0.0-rc.119`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `routine.answered` runs on `approval.answered`.
- `routine.start` runs on `routineEvents`.

## Listing

It keeps every listing rule.
