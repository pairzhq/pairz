---
title: "maintenance"
description: "Maintenance: HTTP endpoints for an app's operators, for when they can't reach its database themselves (a client's network that keeps their database user out)."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# maintenance

Maintenance: HTTP endpoints for an app's operators, for when they can't reach its database
themselves (a client's network that keeps their database user out).

```ts
import { maintenance } from "pairz/features/interfaces";
```

## How it works

The one place an app runs SQL of its own.

- **A key** (the `maintenance` resource's `key`, or several in `keys` while one rotates, from the
  app's environment): every request shows one (`Authorization: Bearer <key>`), compared in constant
  time. Without one, every request is unauthorized; a weak one stops the app. An orgs host's orgs
  don't get the feature (one key would reach every org).
- **A line for each request**, before it runs (`log`): who, what (a statement's hash), which key,
  when: a record outside the database.
- **The maintenance actor** (`{ kind: "maintenance", id: "maintenance",
  by? }`): who every request
  acts as. Its Actions let only it call them, and run as the system on the record (`ctx.as()`:
  events say `via` it), so no rule keeps it from a document, and nothing else can act as it: a host
  binds actors, and none binds this one but these routes.
- **Read SQL**, one read-only statement (`runtime.maintenance.read`, the store's `inspect`): at most
  `limit` rows and `bytes`, cut off after `timeout`. On a PostgreSQL server, as a role of its own
  (`postgresStore({ maintenance: { url } })`), or, told so, as the store's own
  (`maintenance: { storeRole: true }`); the README's Maintenance says what each costs.
- **Writes through the owner**: the collections' operations (insertOne… deleteMany, and
  find…aggregate), checked against their schemas, recorded as events, cached and heard by Processors
  like any write; and the collections' named queries (`booking.stats`), read as the system.
- **Raw SQL writes, inside the owner** (`runtime.maintenance.write`), for what operations can't do:
  one statement, in line with the owner's writes, fenced by its epoch, with one `maintenance.sql`
  audit event in the same commit; the owner then forgets what it derived from documents. It bypasses
  schemas and per-document events.
- **Actions made for operators**, any feature's whose `allow` lets the maintenance actor in
  (`isMaintenance`): a migration run again, or tried dry first, by its name and input.
- **Blobs by id**, as stored (in the store, or the app's Blobs).

The endpoints are in `resources/routes.ts`; what raw SQL does to the owner, in
`runtime/maintain.ts`.

```ts
features: [
  ...features,
  maintenance,
  defineFeature({
    name: "app",
    resources: { maintenance: { key: process.env.MAINTENANCE_KEY } },
  }),
];
```

```sh
curl -s https://app.example.com/maintenance/sql -H "authorization: Bearer $KEY" \
  -d '{"sql": "SELECT _id, text FROM message WHERE thread = $1", "params": ["t1"]}'
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Of its 2 Actions, people, agents, contacts and someone signed out may call none.

| Action              | Person | Agent | Contact | Anyone | Key | Maintenance | What it does                                                                  |
| ------------------- | ------ | ----- | ------- | ------ | --- | ----------- | ----------------------------------------------------------------------------- |
| `maintenance.read`  | no     | no    | no      | no     | no  | yes         | One collection read (find…aggregate) or named query, for the app's operators. |
| `maintenance.write` | no     | no    | no      | no     | no  | yes         | One collection operation (insertOne…deleteMany), for the app's operators.     |

An agent works for a person, and calls what both may. A key calls only what its scope names.

What each Action takes (`features.json` has each whole schema):

| Action              | Required           | Optional                                                        |
| ------------------- | ------------------ | --------------------------------------------------------------- |
| `maintenance.read`  | `collection`, `op` | `filter`, `sort`, `limit`, `skip`, `pipeline`, `name`, `params` |
| `maintenance.write` | `collection`, `op` | `doc`, `docs`, `filter`, `update`, `upsert`                     |

It answers 1 route over HTTP:

| Method | Path             |
| ------ | ---------------- |
| ANY    | `/maintenance/*` |

## Where it shows

It has no Views: it shows nowhere on its own.

## What it needs

You set it in `resources.maintenance`, and 1 is a secret, kept out of your code.

| Setting               | Type       | Required | What it is                                                                                                                                                                                                                                                                                      |
| --------------------- | ---------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `maintenance.key`     | `string`   | no       | Secret. The secret requests show (`Authorization: Bearer <key>`): at least 32 random characters, from the app's environment. A key that is short, or plainly not random (one character, a short pattern repeated), stops the app from starting. Without any key, every request is unauthorized. |
| `maintenance.keys`    | `string[]` | no       | More keys, any of which works: for rotating one (add the new, then remove the old).                                                                                                                                                                                                             |
| `maintenance.limit`   | `number`   | no       | The most rows (or documents) a read answers with (default 1,000).                                                                                                                                                                                                                               |
| `maintenance.timeout` | `number`   | no       | The longest a SQL statement may run, in ms (default 30,000).                                                                                                                                                                                                                                    |
| `maintenance.bytes`   | `number`   | no       | The most bytes an answer's rows take (default 8 MB): past it they're cut, and `truncated`.                                                                                                                                                                                                      |
| `maintenance.log`     | `function` | no       | Where a line for each request goes before it runs, so the record of it is also outside the database its holder can write (default: a JSON line on standard output, which hosts like Cloud Run keep).                                                                                            |

It also reads `org`, resource kinds the app and other features fill.

## What it requires

It builds on no other feature.

It ships with `pairz@1.0.0-rc.95`.

## Listing

It keeps every listing rule.
