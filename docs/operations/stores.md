---
title: "Stores"
description: "Where an app keeps what it keeps: memory, SQLite or PostgreSQL, with the same MongoDB semantics in all three; the record of every change, and how to read it back; and large values, kept once, in the store, in files or in a bucket."
section: Operations
order: 1
---

# Stores

An app keeps everything in one store: in memory, in SQLite or in PostgreSQL. Moving from one to
another changes one line.

## Three stores, one behavior

`memory` is the reference. `sqlite` and `postgres` keep the same MongoDB semantics, and one
conformance suite, `stores/tests/`, holds all three to it.

[stores/README.md](https://github.com/pairzhq/pairz/blob/main/stores/README.md) describes each one.
It lists exactly which parts of the MongoDB collection API they support, and how.

| Import                  | What it has                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| `pairz/stores/memory`   | `memoryStore()`: in memory, the reference                                                                    |
| `pairz/stores/sqlite`   | `sqliteStore({ path })`: `node:sqlite` or `bun:sqlite`, one file                                             |
| `pairz/stores/durable`  | `durableStore(ctx.storage)`: a Durable Object's own SQLite, on Cloudflare Workers                            |
| `pairz/stores/postgres` | `postgresStore({ url, schema, tenant })` (a server, or PGlite in the process), `postgresPool`, `copyTenant`… |
| `pairz/stores/latency`  | `withLatency(store, ms)`: a store with round trips, to measure                                               |

## SQLite

SQLite opens `node:sqlite` on Node and Deno, and `bun:sqlite` on Bun. It also takes any database
with the same small API, through `sqliteStore({ path, open })`: one that refuses BEGIN and COMMIT
brings its own transactions (`withTransaction(work)`). On Deno it needs 2.9 or later: an older
Deno's `node:sqlite` lacks what the store uses, and the store says so when it opens.

A Durable Object's own SQLite is such a database: `durableStore(ctx.storage)`, from
`pairz/stores/durable`, a unit's store on Cloudflare Workers (`pairz/workers`). There, the object's
transactions are the store's. Its reads and writes share one database, so a read made while a
transaction is open across a call out sees what that transaction wrote so far. A row holds 2 MB at
most, so blobs go to R2 (`r2Blobs`), and maintenance reads are refused. See
[many stores behind one address](../guides/many-stores.md#a-durable-object-each-on-cloudflare-workers).

The store opens 2 connections to the file, one that writes and one that reads. Each keeps a page
cache of 2 MiB (`cacheKiB: 2048`, SQLite's own size), and nothing of the file is mapped into memory
(`mmapMiB: 0`). Both count in the process's memory: the cache once it fills, once per connection,
and mapped pages once they're read. Small sizes leave a container's memory to the app. A big file on
a machine with memory to spare reads faster with more:

```ts
const store = await sqliteStore({ path, cacheKiB: 65_536, mmapMiB: 256 }); // the sizes before rc.47
```

With the docs app's shape (an MCP server, 1,000 calls), the larger sizes peaked 15 to 40 MiB higher
on Deno 2.9, and about 40 MiB higher on Node 24. [Memory](memory.md) has the rest of what a small
container needs.

## PostgreSQL

The PostgreSQL store runs on Ominipg: a server for a `postgres://` URL, or PGlite in the process.
PGlite needs `@electric-sql/pglite` installed beside Pairz.

A PostgreSQL store holds one tenant: the unit the app picks, such as a project or a shop, and with
the directory, an org. Many tenants share a schema and a pool (`postgresPool`), and the store itself
keeps each apart. A tenant's rows copy elsewhere unchanged with `copyTenant`. See
[many stores behind one address](../guides/many-stores.md).

## The record

Every store keeps the record the same way. Each commit appends its events, in order, to the store's
`events` table (in memory, a list), and the runtime never deletes one or moves its `seq`. It grows
with every write, for as long as the store lasts. What it changes is only what an Action's `retain`
asks: past it, a call's events lose their input and result
([how long they stay](#how-long-a-calls-input-and-result-stay)). [Events](../architecture/events.md)
says what kinds there are.

| Column  | What it holds                                                                      |
| ------- | ---------------------------------------------------------------------------------- |
| `seq`   | its place in the log, given when it commits                                        |
| `id`    | its id: for `action.started`, the call's                                           |
| `type`  | what happened: `customer.created`, `action.completed`…                             |
| `data`  | what it says, as JSON (`jsonb` on PostgreSQL); a large value is a blob's reference |
| `cause` | the id of the event that caused it: a write's, its call's `action.started`         |
| `actor` | who did it, for whom and where, as JSON (`for`, `in`, `via`); none: the system     |
| `usage` | what the work it records used and cost, as a list of entries; none: nothing        |
| `at`    | when its commit was made: the events of one commit share it                        |

`usage` has a column of its own, so nothing that copies an event's `data` shows a cost, and reading
a month of it loads no payload. An index holds the events that have any, by date (`events_usage`). A
store a release before it made gains both as it opens, reading the log once: about 2 seconds a
million events, writes held meanwhile.

On PostgreSQL the table is in the store's schema (`app` unless `schema` says; a store a release
before 1.0 made in `copilotz`, the default then, stays there), with a `tenant` column, and `seq`
counts each tenant's events.

What a call records: `action.started` holds `{ action, input, inputHash, startedAt, attempt }`, then
`action.completed` its `result` and `ms`, or `action.failed` its `error`. Past the Action's
`retain`, `input` and `result` go, and each of those events says `dropped: true`. A collection's
write records `{ _id, doc }`, and for an update the fields `changed` and `removed`.

What stays out is what the app declares out:

- **A collection's `private` fields** (keys, tokens, passwords): no event holds them, and an actor's
  reads come without them.
- **An Action's `private` fields**, of its input and its result. Its `inputHash` still covers the
  whole input, and a result that had any is kept whole apart (`sys.results`, which records no
  events), so a retry answers with all of it.
- **An unrecorded Action's call** (`record: false`): no `action.*` events. What it writes is still
  recorded, as any write is, with no call as its cause.
- **Collections with `events: false`**, `records: true` ledgers (their documents are their own
  record) and `durable: false` collections (in memory only).
- **A call's input and result, past its Action's `retain`:** the sweep drops them (see below).
  They're on the record until then, so `retain` is no place for a secret.

Everything else an Action is given is on the record, for good unless its `retain` says: a key or a
password never goes in an input, and never in a field that isn't `private`.

### How long a call's input and result stay

For good, by default. An Action's `retain` says how long: a duration (`"30d"`, `"12h"`, `"90m"`) or
ms, an hour at least. `createRuntime({ retain })` says it for the Actions that don't, and an
Action's `retain: false` keeps its calls' for good past that.

- **What goes:** `input` from the call's `action.started`, `result` from its `action.completed`, and
  a result kept whole apart (`sys.results`). Each event then says `dropped: true`. Everything else
  stays: every event, with its `seq`, `id`, `cause`, actor and `at`, and its `action`, `inputHash`,
  `startedAt`, `attempt` and `ms`. An `action.failed` keeps its `error`. What the call used stays
  too (`usage`), so what was billed is there for good ([usage](../guides/usage-and-billing.md)).
- **When:** the owner sweeps as it starts, then every hour (`createRuntime({ retainSweep })`, in
  ms), 500 events a commit. SQLite and PostgreSQL find them by an index of the calls' events not
  dropped yet (`events_action`: the action and `at`), so a sweep never reads the whole log. It's
  made as the owner first sweeps, only when some Action has `retain` (or the app's default does): a
  log no one sweeps never pays for it. A long log's takes a while: on PostgreSQL it's built
  concurrently, so the log takes writes meanwhile, and one a build cut short left invalid is built
  again; on SQLite it holds the log's writes while it runs.
- **Retries:** a call retried past it answers that it completed, with no result, and doesn't run
  again. Keep `retain` well over the time a retry can take: a Processor's delivery after downtime, a
  timer's next attempt (up to an hour later).
- **Limits:** a value over 16 KiB is a [blob](#blobs), shared with the document that holds the same
  value: the event's reference goes, and the blob stays. The calls of an Action no longer declared
  keep theirs. A Processor that replays the log (renamed, say) reads old calls without them.

### Reading it back

- **From code that holds the store** (a test, a script, the server that opened it):
  `store.events(afterSeq, limit)` gives the events after that `seq`, 1,000 at most unless `limit`
  says, as they're stored: a large value is still a reference, and a call past its Action's `retain`
  has no `input` or `result`, but `dropped: true`. `store.related(id, types)` gives the event with
  that id and the events it caused, of those types: a call's start, its writes and its end.
- **As it happens:** `runtime.subscribe(listener)` hears each event as it commits,
  `{ kind: "event", event, full }`, where `full()` loads its large values. It hears nothing from
  before, and holds nothing: a Processor is what reacts to events durably.
- **In SQL:** `sqlite3` on the file, `psql`, or [maintenance](maintenance.md) over HTTP. A
  document's history, on SQLite and PostgreSQL alike:

```sql
SELECT seq, at, type, actor ->> 'id' AS who, cause FROM events
  WHERE type LIKE 'customer.%' AND data ->> '_id' = 'c-12' ORDER BY seq;
```

The same, from code that holds the store, a thousand events at a time:

```ts
import type { Event, Store } from "pairz";

/** Every event of one document, in order: who did what, when, and in which call. */
export async function historyOf(store: Store, collection: string, id: string): Promise<Event[]> {
  const found: Event[] = [];
  for (let after = 0;;) {
    const batch = await store.events(after, 1_000);
    if (!batch.length) return found;
    found.push(...batch.filter((e) => e.type.startsWith(`${collection}.`) && e.data._id === id));
    after = batch.at(-1)!.seq;
  }
}
```

Feature code reads no log: nothing on `ctx` does. A screen that shows a document's history reads a
collection the app keeps, written by the Action that makes each change or by a Processor that hears
its events.

### Work in flight

Work in flight is what a runtime will run again, as a retry (`ctx.retry`):

- **a Processor delivery not yet done:** running, cut short by a stop, waiting for its next attempt
  after a failure, or done but with its Processor's position not yet saved (a process that stopped
  without `close()`);
- **a call that started and didn't complete,** and will be called again with the same id: by the
  client that made it, by an outside system that sends it again (a webhook), or by a timer's retry.

A release whose notes say to finish work in flight first needs none of it left when the new version
starts. While the old one runs, `runtime.idle()` resolves when no delivery or timer occurrence is
pending, `runtime.stats().pending` counts them, and the `pairz.processor.lag` gauge says how many
events each Processor has yet to finish. `runtime.close({ drain })` starts nothing new, gives what's
running `drain` ms to finish, and saves every Processor's position. Afterwards, in SQL: with
`sqlite3` on the file (3.38 or later, for `->` and `->>`), maintenance's `/maintenance/sql`, or
`psql` after `SET search_path TO app;` (the store's `schema`). Maintenance refuses SQL on a
PostgreSQL schema shared by tenants: there, use `psql`, and add `tenant = '…'` to every `WHERE`, the
subquery's too.

```sql
-- Processor deliveries not done: a Processor whose position is behind the log's last event.
SELECT substr(key, 10) AS processor, value AS position, (SELECT max(seq) FROM events) AS last
  FROM meta WHERE key LIKE 'position:%';

-- Calls that started and never completed (timer occurrences too), newest first.
SELECT id, data ->> 'action' AS action, at FROM events s
  WHERE type = 'action.started' AND cause IS NULL
    AND NOT EXISTS (SELECT 1 FROM events c WHERE c.cause = s.id AND c.type = 'action.completed')
  ORDER BY seq DESC;

-- Timer occurrences waiting to be tried again.
SELECT id, doc ->> 'at' AS at FROM nodes WHERE collection = 'sys.timers' AND doc -> 'retry' = 'true';
```

The second also lists calls that failed for good and that nobody will call again: only the app's
operators know which callers still retry, a webhook sender for its retry window, say.

## Blobs

A blob is a large value, kept once.

- **What becomes one:** a string over 16 KiB of UTF-8 (`createRuntime({ blobThreshold })` sets
  another size), wherever it is: a document's field, an update, an edge's data, an event's data (a
  call's input and result too). A file is such a string, base64 or a `data:` address: documents and
  events are JSON, and hold no other bytes.
- **Kept once:** it's named by the SHA-256 of its content (`sha256-…`), and putting one that's there
  does nothing. The document and each event that holds it keep a reference in its place,
  `{ $blob, size, type }`: a picture saved, its `.created` event and a call that was given it share
  one blob. A smaller value is kept in place, in the document and in each event that holds it.
- **Out of sight:** the owner moves large values out on write and back in on read, so feature code,
  queries, Views and the browser get the string whole and never see a reference. A `$blob` key in
  data is refused. A `projection` that leaves a field out (`{ picture: 0 }`) loads nothing of it: a
  list that shows no pictures reads none.
- **As bytes:** trusted host code (a route) reads one with
  `runtime.bytes(collection, filter, field, { actor })`: the first document `filter` finds, read as
  `actor` reads it, under the rules and without private fields, or as the system without one. An
  actor reads only a collection a rule speaks for, and their scope (a key's) lists: anywhere else,
  and in `sys.*`, it's refused (`forbidden`), as their own reads from outside are. It answers its
  `size` and `read(start, end)`, the UTF-8 bytes of the string: a `data:` address's text, which the
  route decodes. The owner loads the blob once, at the first part asked for, and its reference never
  leaves the owner. The route still checks who asks first: that's who gets in, and the rules, which
  documents they reach. A collection no rule speaks for is read as the system, once the route has
  let them in. [A business app's screens](../guides/a-business-apps-screens.md) serves pictures this
  way; chat's `/files/<id>` streams files of any size, with ranges.
- **Typed as text:** a blob holds a string's UTF-8 bytes, so its type is
  `text/plain; charset=utf-8`, whatever the string says. A picture's `data:` address is kept as that
  text, and sent to a bucket (`httpBlobs`, `gcsBlobs`) as text, not as an image: labelled
  `image/png`, base64 would be a broken picture. What a file is lives in the document: in its
  `data:` address, or in a field beside it (chat's `file.type`), where a route reads it to say
  `content-type`. A bucket of blobs is the runtime's, never a site: keep it private.
- **Not searched:** a `$regex` doesn't match a value kept as a blob, since the store holds its
  reference.
- **Never deleted:** nothing in the runtime deletes a blob. A document deleted or changed leaves its
  blobs, which its earlier events still refer to, and so does a call past its Action's `retain`.
  Only `dropTenant` removes an org's blobs, when they're in its PostgreSQL store, with the rest of
  its rows.
- **Limits:** a call carries at most 16 MiB to the owner, and the REST API takes a body of 16 MB at
  most. A file of more than a few MB goes in a call of its own, as chat's `chat.attach` takes one of
  about 10 MB.

They live in the store's own `blobs` table by default. `createRuntime({ blobs })` puts them
elsewhere:

| Import              | What it has                                                                                               |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| `pairz/blobs/files` | `fileBlobs({ dir })`: blobs as files                                                                      |
| `pairz/blobs/http`  | `httpBlobs({ url, headers })`: blobs in a bucket (S3, GCS, R2…)                                           |
| `pairz/blobs/gcs`   | `gcsBlobs({ bucket, prefix })`: blobs in a Google Cloud Storage bucket, as the instance's service account |
| `pairz/blobs/r2`    | `r2Blobs(env.BUCKET, { prefix })`: blobs in an R2 bucket, through a Worker's binding                      |

```ts
import { createRuntime } from "pairz";
import { fileBlobs } from "pairz/blobs/files";
import { sqliteStore } from "pairz/stores/sqlite";
import { features } from "./app.ts";

const runtime = await createRuntime({
  store: await sqliteStore({ path: ".data/app.sqlite" }),
  blobs: fileBlobs({ dir: ".data/blobs" }),
  features: features(),
});
```

The runtime looks for blobs in one place: with `blobs`, only there; without, only in the store. A
store that already holds blobs keeps them in its `blobs` table, where the runtime no longer looks
once `blobs` is set. Choose before the store fills. `store.blob(id)` reads those the store keeps;
maintenance answers any, wherever it lives (`GET /maintenance/blobs/<sha256-…>`).

**Common mistakes:** a list reading pictures whole, instead of leaving them out with a `projection`
([pictures in a list](../guides/a-business-apps-screens.md#pictures-in-a-list)); a key in an
Action's input or in a field that isn't `private`; a route reading before it checks who asks;
counting on a delete to erase a file.

## Related

- [Maintenance](maintenance.md): SQL over HTTP, for operators who can't reach the database.
- [Build Compass, Chapter 19](../build-compass/part-5-many-people-shipped/19-shipping-it.md): SQLite
  and file blobs on one machine, PostgreSQL with a schema for the directory and one for every org,
  and one writer at a time.
