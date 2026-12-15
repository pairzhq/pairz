---
title: "memory-extraction"
description: "Memories that arrive on their own: the extractor model reads every few messages, and what a conversation said before going quiet."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# memory-extraction

Memories that arrive on their own: the extractor model reads every few messages, and what a
conversation said before going quiet.

Its settings are on [`memory`](memory.md)'s resource: `resources.memory.extractor` (the model,
required), `every` (8 shared messages) and `quiet` (10 minutes, in ms).

```ts
import { memoryExtraction } from "pairz/features/memory-extraction";
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Only the app's own code calls its 1 Action, `memory.extract`: its features, its schedules and the
system. Nobody outside does.

| Action the app calls | What it does                                                    |
| -------------------- | --------------------------------------------------------------- |
| `memory.extract`     | Reads what a quiet conversation said since its last extraction. |

What each Action takes (`features.json` has each whole schema):

| Action           | Required | Optional |
| ---------------- | -------- | -------- |
| `memory.extract` | `thread` |          |

## Where it shows

It has no Views: it shows nowhere on its own.

## What it needs

You set it in `resources.memory`.

| Setting  | Type | Required | What it is                                             |
| -------- | ---- | -------- | ------------------------------------------------------ |
| `memory` |      | no       | off until the memory resource has its extractor model. |

## What it requires

The runtime doesn't start without [`memory`](memory.md) and [`models`](models.md): add them too.

It ships with `pairz@1.0.0-rc.100`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `memory.extract` runs on `message.created`.

## Listing

It keeps every listing rule.
