---
title: "memory"
description: "Memory: what agents know across conversations."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# memory

Memory: what agents know across conversations.

```ts
import { memory } from "pairz/features/memory";
```

## How it works

- A memory is one self-contained statement about someone or something: a person ("Ana prefers venues
  with a garden"), the agent itself, one thread, or everyone. Memories are documents with a vector
  field, so recall is semantic when there is an embedder, and always matches words.
- Agents have how to use memory in their stable system text, as Pairz's own instructions: look
  (recall, and back through the conversation) before saying they don't know or don't have something.
  As a conversation begins, they're told the core memories about whoever is in it (the person they
  work for too, there or not: a chat one agent handed another); after that, each turn, the other
  memories most relevant to what it's about (the latest message, the two before it, its title), each
  saying when and where it was learned.
- Agents remember, recall and forget with tools offered to all of them. Remembering what they
  already know updates it instead of repeating it. With spaces (the access feature), a memory lives
  where it was learned: recall searches where the conversation is (in its person's own Personal
  space, which only they see, everywhere they can read), or another space it names (`in`), within
  what the conversation may draw on. Recall also opens where a memory was learned (`source`).
- With an extractor model (`memoryExtraction`, beside it), memories also arrive on their own: every
  few messages, and once a conversation has been quiet a while, it reads what was said since and
  writes down what's worth keeping.
- Memories move in from another app as they were (`memory.import`, the system's): in a space, with
  whom each is about, who wrote it and when.

Settings are the `memory` resource, which an app patches:

```ts
resources: { memory: { embedder: "openai/text-embedding-3-small", extractor: "openai/gpt-5.4-mini" } }
```

Works with the chat feature: it reads `message` and adds `context` entries and tools that chat gives
its agents.

## What it keeps

It keeps 2 collections, 1 of them on the record.

| Collection       | Kept as   | Fields                                                                                                                 |
| ---------------- | --------- | ---------------------------------------------------------------------------------------------------------------------- |
| `memory`         | documents | `about`, `at`, `by`, `core`, `forgotten`, `in`, `source`, `text`, `unembedded`, `updated`, `was`; vectors: `embedding` |
| `memoryProgress` | documents | `held`, `pending`                                                                                                      |

The access rules cover `memory`: each document is in a space, and only those who reach the space
reach it.

Its named queries read for callers, as the rules let them:

| Query             | Who outside runs it                            |
| ----------------- | ---------------------------------------------- |
| `memory.core`     | the app's code                                 |
| `memory.list`     | people, agents for a person, keys and routines |
| `memory.relevant` | the app's code                                 |

## What it lets callers do

Of its 2 Actions, people may call 1; agents, contacts and someone signed out may call none.

| Action        | Person | Agent | Contact | Anyone | Key | Routine | What it does                     |
| ------------- | ------ | ----- | ------- | ------ | --- | ------- | -------------------------------- |
| `memory.move` | yes    | no    | no      | no     | no  | no      | Moves a memory to another space. |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `memory.import`: its features, its schedules and the system.

| Action the app calls | What it does                                                   |
| -------------------- | -------------------------------------------------------------- |
| `memory.import`      | Brings in memories from another app, as they were, in a space. |

What each Action takes (`features.json` has each whole schema):

| Action          | Required       | Optional |
| --------------- | -------------- | -------- |
| `memory.import` | `memories`     | `in`     |
| `memory.move`   | `memory`, `to` |          |

Agents act through its 3 tools, as whoever they work for:

| Tool       | What it does                                                                                                                                                                                                                                                                                                                                                                                                                    | Calls | Offered to                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------------- |
| `forget`   | Forget a memory that is wrong or no longer wanted, by its [id].                                                                                                                                                                                                                                                                                                                                                                 |       | every agent, where its `offer` says |
| `recall`   | Search what you remember, by meaning and by words: about the people here, yourself, this conversation and everyone.                                                                                                                                                                                                                                                                                                             |       | every agent, where its `offer` says |
| `remember` | Remember something worth knowing in later conversations: one self-contained statement naming who it is about, and why it matters if that isn't obvious. about: the person it concerns, by name (by default, the person you're talking with), "me" for a note to yourself, "thread" for this conversation only, or "everyone". core: true for what you should always have in mind about them (who they are, strong preferences). |       | every agent, where its `offer` says |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It also adds rules every read and write keeps to (`guard`).

## Where it shows

Its Views show to the model.

- **To the model:** `context:memory`, `context:recall`, `context:remembered`, `llm.memory`.
- **Agents' tools:** `forget`, `recall`, `remember`.
- **Front ends:** [`memory-terminal`](memory-terminal.md) and [`memory-web`](memory-web.md).
- **What it adds to resources:** `context` (`memory`, `recall`, `remembered`).

## What it needs

You set it in `resources.memory`.

| Setting            | Type       | Required | What it is                                                                                                                                                              |
| ------------------ | ---------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `memory.embedder`  | `ModelRef` | no       | An embeddings model (`"provider/model"`, …), for semantic recall; without one, recall matches words.                                                                    |
| `memory.extractor` | `ModelRef` | no       | With `memoryExtraction`: a model (`"provider/model"`, …) that extracts memories from conversations on its own.                                                          |
| `memory.every`     | `number`   | no       | With `memoryExtraction`: shared messages per extraction (8).                                                                                                            |
| `memory.quiet`     | `number`   | no       | With `memoryExtraction`: how long a conversation is quiet, in milliseconds, before what it said since its last extraction is read anyway (10 minutes); 0: only `every`. |
| `memory.agents`    | `string[]` | no       | The agents with memory (all by default).                                                                                                                                |

## What it requires

The runtime doesn't start without [`chat`](chat.md): add it too.

It ships with `pairz@1.0.0-rc.122`.

## Listing

It keeps every listing rule.
