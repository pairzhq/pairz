---
title: "api"
description: "Developer keys: what code calls the app with, as someone, over the runtime's REST API (`/api/`) or its socket (`/connect`): `Authorization: Bearer <key>`."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# api

Developer keys: what code calls the app with, as someone, over the runtime's REST API (`/api/`) or
its socket (`/connect`): `Authorization: Bearer <key>`.

```ts
import { api } from "pairz/features/interfaces";
```

## How it works

- **Keys** (`api_key`): a person makes one in a space they're in (`api_key.create`), for what it may
  use there (its `scope`: Actions, queries, Views, collections, by exact name), sees its secret
  once, and revokes it (`api_key.revoke`); each says when it was last used. A key is a member of its
  space (`key:<id>`), an editor when it may call or write, else a viewer, and shows among the
  space's members, where its managers revoke it too. Keys change only through these Actions, never
  directly.
- **A key acts as its person, in its space only:** every call it makes is theirs (`kind: "person"`,
  so `people` lets it in and `inPerson` keeps it out), reaching what both its membership and its
  person reach (the access feature's rules). The runtime checks its scope where its calls come in,
  never inside them: an Action it may call does its work as usual. Everything it causes says which
  key (`actor.key`): the log tells it apart.
- **Who calls with a key** is the feature's `who`: a request's `Authorization: Bearer <key>` is the
  key's person, with its scope, on every way in (the REST API, `/connect` for the socket).

```ts
features: [models, chat, ...access, api]; // the server
await web({ features: [webShell, chatWeb, spacesWeb, apiWeb], root }); // the browser
const app = await connect("https://app.example", { key }); // a script
```

## What it keeps

It keeps 1 collection, on the record: every change to it is an event.

| Collection | Kept as   | Fields                                                                                 |
| ---------- | --------- | -------------------------------------------------------------------------------------- |
| `api_key`  | documents | `hash`, `person`, `in`, `name`, `hint`, `role`, `scope`, `used`, `at`; private: `hash` |

The access rules cover `api_key`: each document is in a space, and only those who reach the space
reach it.

Its named queries read for callers, as the rules let them:

| Query           | Who outside runs it |
| --------------- | ------------------- |
| `api_key.actor` | the app's code      |
| `api_key.mine`  | people              |

## What it lets callers do

Of its 3 Actions, people may call 2; agents, contacts and someone signed out may call none.

| Action           | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                   |
| ---------------- | ------ | ----- | ------- | ------ | --- | ------- | ------------------------------------------------------------------------------ |
| `api_key.create` | yes    | no    | no      | no     | no  | no      | Makes a developer key that acts as you in one space; its secret is shown once. |
| `api_key.revoke` | yes    | no    | no      | no     | no  | no      | Revokes a developer key: one of yours, or one in a space you manage.           |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `api_key.used`: its features, its schedules and the system.

| Action the app calls | What it does                              |
| -------------------- | ----------------------------------------- |
| `api_key.used`       | Notes when a developer key was last used. |

What each Action takes (`features.json` has each whole schema):

| Action           | Required              | Optional |
| ---------------- | --------------------- | -------- |
| `api_key.create` | `in`, `name`, `scope` |          |
| `api_key.revoke` | `key`                 |          |
| `api_key.used`   | `key`, `at`           |          |

It also says who a request is (`who`) and adds rules every read and write keeps to (`guard`).

## Where it shows

It has no Views of its own: its front ends show it, [`api-web`](api-web.md).

## What it needs

Nothing to set: it works as it comes.

## What it requires

The runtime doesn't start without [`spaces`](spaces.md): add it too.

It ships with `pairz@1.0.0-rc.97`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `api.left` runs on `member.deleted`.

## Listing

It keeps every listing rule.
