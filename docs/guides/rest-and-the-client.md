---
title: "The REST API and the client"
description: "Every app answers a REST API at /api/, checked as the socket is, and connect is its client for scripts: the endpoint list, developer keys, and the client's collections."
section: Guides
order: 4
---

# The REST API and the client

Every app answers a REST API at `/api/`, and `connect` is its client for scripts. Both go through
the same Actions and rules as the app's own page.

## Who calls

The runtime answers `/api/` itself, for whoever features' `who` say a request is:

- a developer key's person, with the key's scope;
- a session from the app's own page;
- anonymous, where an `allow` lets it.

Everything is checked as it is over the socket: each Action's and query's `allow`, the caller's
scope, and the rules.

## The endpoints

```
GET    /api/collections/<name>?filter=<json>&sort=<json>&limit=&skip=   find (&count=true: how many)
QUERY  /api/collections/<name>         the same, { filter, sort, limit, skip, count } as the body
GET    /api/collections/<name>/<id>                                      findOne
POST   /api/collections/<name>                                           insert
PATCH  /api/collections/<name>/<id>    an update document, or the fields to set ($set)
PUT    /api/collections/<name>/<id>    replace           DELETE /api/collections/<name>/<id>
POST   /api/actions/<name>             call (Idempotency-Key: the call's id, the caller's own)
GET    /api/queries/<c>.<q>?params=<json>, or QUERY or POST with the params as the body
GET    /api/views/<name>?item=<json>, or QUERY with the item as the body: a View, rendered
POST   /api/events/<type>              emit (a scoped caller emits nothing)
GET    /api/events                     what happens, of what the caller reaches
GET    /api/                           the reference: what this caller may use
GET    /api/openapi.json               the same, as an OpenAPI 3.1 document
any GET or QUERY with Accept: text/event-stream: the result, then each new result after a commit
```

`PATCH`, `PUT` and `DELETE` also work on the collection itself, with `?filter=<json>` in place of an
id. They then change the first document that matches, and `?upsert=true` inserts one when none does.

A filter is the stores' MongoDB filter, `$regex` included:
`?filter={"name":{"$regex":"^jo","$options":"i"}}` finds names starting with "jo" in any case. A
pattern is matched in linear time, so a caller's own is safe to send; escape text meant literally.
The [reference](../reference.md) lists the operators.

An `Idempotency-Key` on an Action call is the call's id. Sent again, the call answers what the first
did, without doing it twice.

A watch is server-sent events: `data:` with each result as JSON, `event: failed` with a failure, and
`event: revoked` when the key is revoked or the session ends. Watches and `GET /api/events` are for
someone: an anonymous caller gets a 401.

`GET /api/` lists the Actions and queries whose `allow` lets this caller in (or may, depending on
the input), the Views and collections they reach, and the events they may emit. A key's lists only
what its scope names too.

## QUERY: a read with a body

`QUERY` is HTTP's safe method with a body ([RFC 10008](https://www.rfc-editor.org/rfc/rfc10008)). It
reads as `GET` does, but its JSON goes in the body instead of the address. So a long filter fits,
and it stays out of logs that keep addresses.

```sh
curl -X QUERY https://app.example.com/api/collections/booking \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{ "filter": { "status": "open" }, "sort": { "_id": 1 }, "limit": 20 }'
```

It answers what the `GET` answers, under the same rules, scope and errors, and with
`Accept: text/event-stream` it's a watch. A collection's body takes `filter`, `sort`, `limit`,
`skip` and `count`, and refuses any other field. A query's body is its params, and a View's its
item. A document by id (`…/<id>`) has no `QUERY`: `GET` it.

Nothing takes a `QUERY` for a write. It never calls an Action and has no `Idempotency-Key`. Any site
may send one, as with `GET`: a browser sends it to another site only after a preflight, and never
with the page's cookies.

Where `QUERY` works:

| Where                                               | `QUERY` with a body                                                                       |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Node 24's `node:http` (`listen`, `toNode`), `fetch` | yes (llhttp 9.2, and Node 22.2's `req.method`)                                            |
| `Deno.serve`, Deno's `fetch`                        | yes                                                                                       |
| Bun: `Bun.serve`, its `node:http`, its `fetch`      | yes                                                                                       |
| Cloudflare Workers: `new Request`, `fetch`          | from workerd v1.20250624.0; whether Cloudflare's edge passes one to a Worker is unchecked |
| Browsers' `fetch`                                   | yes; to another origin after a preflight, which the API answers                           |

Write it `QUERY`: `fetch` uppercases only the six common methods, and a server takes `query` for
another method.

## The OpenAPI document

`GET /api/openapi.json` is the reference as an OpenAPI 3.1 document, for tools that read one: a
client made from it, a model's tools, an API explorer. It's made for its caller, as `GET /api/` is:
someone signed out sees only what's open to them, a person what lets them in, a key only its scope.
Unlike `GET /api/`, it answers someone signed out.

- Each Action is a `POST`, its input the body, with the `Idempotency-Key` header.
- Each collection has the operations the caller's rules let them make. Its documents' schema comes
  without private fields.
- Each named query is a `GET` with `params`, and a `POST` with them as the body. Each View is a
  `GET` with `item`. OpenAPI 3.1 has no field for `QUERY` (3.2 adds one), so each read says it in
  its description.
- Following events, for someone signed in, and each event the caller may emit.
- Errors are `{ error: { code, message, detail? } }`, as `4XX` and `5XX`.
- Who calls: `key`, a developer key as `Authorization: Bearer`, and `session`, the session's cookie
  from the app's own page.

Its schemas are the app's own, as the runtime checks them: JSON Schema 2020-12, which OpenAPI 3.1
takes as it is (`jsonSchemaDialect` says so). Its `info.version` changes when what the caller may
use does.

Its limits:

- A private field is taken out where the schema's `properties` name it, through an array's `items`.
- A schema's own `$ref` (`#/$defs/…`) is kept as written. It resolves only in a tool that takes each
  schema as a resource of its own.
- The session's cookie is named as Pairz's sign-in names it: `session`, or the app's rename.
- A collection is listed where a rule speaks for the caller, unless it plainly lets nothing through
  (a field `$in: []`). A rule that names someone nobody is, such as a stranger's own key, still
  lists it, with nothing to find.
- A View has no `allow`: every caller may render one, as themselves. So every View is listed, but to
  a key, which sees only those its scope names.

## What an outsider may touch

A collection reaches an outsider only where a rule speaks for it. For writes, that's a rule asked
about writes. `sys.*` collections never do.

Private fields are never returned, filtered by or written.

Every write is the caller's own. The owner's guard keeps it within their reach, the schema checks it
(an update's values, and the document it leaves), and it's recorded as its events.

Collections that only their feature's Actions may change say so in their rules. Spaces and
memberships, sessions, keys, messages, routines and computers are some of them.

## Errors

Errors are `{ error: { code, message } }`, with `detail` when a public failure has one (a refused
field's `detail.field`). A credential that proves nobody gets a 401.

A refusal is the caller's to act on, and answers a 4xx with its code. That's any error with a code,
as `failure(code, message)` makes it:

- one of the runtime's codes answers its own status: `invalid` 400, `forbidden` 403, `not_found`
  404, `duplicate_key` and `id_conflict` 409, `too_many` 429…;
- an app's own code (`username_taken`, `seat_taken`) answers 422;
- `failure(code, message, { status })` picks another, 400 to 599:
  `failure("seat_taken", "That seat is taken.", { public: true, status: 409 })`.

Its message reaches a person (and their key) whole. A contact or anonymous caller reads it only when
the failure is `public`, and otherwise `Something went wrong.`, with its code.

An error with no code is a crash, not a refusal: a 500, `internal`, that says nothing of it to
anyone. So is a code that isn't a refusal's (a driver's `ECONNREFUSED`, a database's `23505`) and
the runtime's own faults (`executor_lost`, `fenced`). Before 1.0.0-rc.50 an app's own code answered
a 500 too, so apps returned refusals as data (`{ ok: false, error }`); throw them instead.

The client (`connect(url, { over: "http" })`) throws the same: an error with the `code`, and the
`status` it answered.

## Keys

The `api` feature (from `pairz/features/api`, beside `spaces`) gives people developer keys, and
`apiWeb` is where they make them on the web. A person makes a key in a space, for the Actions,
queries, Views and collections it may use there. That's its scope, and every key has one:

```ts
const { key } = await runtime.call<{ key: string }>("api_key.create", {
  in: "shop",
  name: "Nightly sync",
  scope: { call: ["booking.cancel"], query: ["booking.open"], read: ["booking"] },
}, { actor: ana });
```

The scope names exactly what the key may use: Actions it `call`s, queries, `view`s, and collections
it `read`s and `write`s. Its secret is answered once and kept nowhere.

Code then calls the REST API or the socket with it, as `Authorization: Bearer <key>`. It acts as
that person, in that space only. Its work is there (`in`), and the record says which key did it
(`actor.key`). An MCP server (`/mcp/<name>`) doesn't take keys: every caller there is a contact,
with or without one.

A key is a member of its space, `key:<id>`. The space's managers see and revoke it there.

A key reaches only its space, even an admin's. So it names that space (`in`) where an Action takes
one.

A browser on another site may call the API with a key, since a key is a header no page sends by
itself. With a session's cookie, only the app's own page can call it.

The runtime checks a key's scope where its call comes in. An Action's `allow` is asked at every call
the work makes after that. So code a key sets going calls only what the key could, unless it goes
beyond on purpose, as a named grant (`ctx.as(grant("…"))`).

## What a key can't call

A key is its person, so an Action that lets people in (`people`) lets their key in too. What only
the person decides is `inPerson`, and since 1.0.0-rc.32 that never lets a key in, even when its
scope lists it. That's these Actions:

| Feature            | Actions                                                                                                                                                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `identity`         | `session.end`, `person.rename`                                                                                                                                                                                                    |
| `spaces`           | `space.create`, `space.leave`, `member.set`, `member.remove`, `invitation.send`, `invitation.accept`, `invitation.decline`, `request.grant`, `request.deny`, `org.role`, `org.remove`, `org.invite`, `org.uninvite`, `org.rename` |
| `contacts`         | `contact.forget`                                                                                                                                                                                                                  |
| `password-sign-in` | `password.change`                                                                                                                                                                                                                 |
| `accounts`         | `account.connect`, `account.complete`, `account.callback`, `account.disconnect`, `modelKey.set`, `modelKey.remove`                                                                                                                |
| `api`              | `api_key.create`, `api_key.revoke`                                                                                                                                                                                                |
| `models`           | `llm.test`                                                                                                                                                                                                                        |
| `chat`             | `chat.move`, `chat.rename`, `chat.archive`, `chat.approve`, `chat.forgetGrant`, `chat.welcomed`                                                                                                                                   |
| `memory`           | `memory.move`                                                                                                                                                                                                                     |
| `mcpClient`        | `mcp.connect`, `mcp.callback`, `mcp.refresh`, `mcp.set`, `mcp.disconnect`                                                                                                                                                         |
| `team`             | `agent.create`, `agent.update`, `agent.delete`, `agent.reset`, `agent.restore`                                                                                                                                                    |
| `tiers`            | `tiers.choose`, `tiers.cap`, `tiers.plansFirst`, `tiers.save`, `tiers.order`, `tiers.remove`, `tiers.restore`, `tiers.kind`                                                                                                       |
| `credits`          | `billing.setPlan`, `billing.grant`, `billing.waive`, `billing.pay`, `billing.budget`, `billing.redeem`                                                                                                                            |
| `stripe`           | `billing.checkout`, `billing.portal`                                                                                                                                                                                              |
| `computers`        | `computer.code`, `computer.work`, `computer.allowOrigin`, `computer.prepare`, `computer.upload`, `computer.engines`, `computer.engine.login`, `computer.engine.logout`                                                            |
| `push`             | `push.subscribe`, `push.unsubscribe`, `push.looking`                                                                                                                                                                              |
| `voice`            | `voice.block`, `voice.unblock`                                                                                                                                                                                                    |
| `whatsapp`         | `whatsapp.connect`, `whatsapp.credentials`, `whatsapp.set`, `whatsapp.move`, `whatsapp.link`, `whatsapp.unlink`, `whatsapp.block`, `whatsapp.disconnect`, `whatsapp.webhook`                                                      |

A key can't list keys either: the `api_key.mine` query is `inPerson` too. The person does these
themselves, on the app's page or in its terminal.

Each feature's [reference page](../reference/features.md) says who may call each of its Actions.

## The client

The client, `connect` from `pairz`, is spelled like feature code's `ctx.db.collection`. It works
over the socket or over HTTP, and only how `app` is made differs:

```ts
import { connect } from "pairz";

const app = await connect("https://app.example.com", { key: env.APP_KEY }); // the socket
// const app = await connect("https://app.example.com", { key: env.APP_KEY, over: "http" });

const open = await app.db.collection("booking").find({ status: "open" }).toArray();
await app.db.collection("booking").updateOne({ _id: "42" }, { $set: { note: "window seat" } });
await app.call("booking.cancel", { id: "42" });
const stop = app.db.collection("booking").watch({ status: "open" }, (rows) => show(rows));
```

`connect(url, { key, over })` takes an org's address too, such as `https://app.example.com/o/acme`.

Over the socket, it asks `/connect` for a ticket, with the key as its `Authorization`. Each line is
then a frame, and watches are pushed. Over HTTP, each line is a request, and a watch is a
server-sent stream.

Over HTTP, its reads and watches are `QUERY`s, their JSON in the body. Where the platform's `fetch`
can't send one, and once one didn't reach the API as one, it asks as before: a collection's `GET`, a
query's `POST`, and a `GET` to watch. That's a refusal that isn't the API's own
(`{ error: { code, message } }`), from a proxy or a CDN in front of it that drops `QUERY`, other
than a gateway's 502, 503 or 504; or a Pairz from before `QUERY` (its 405). The API's own refusal is
its answer (a View `unavailable`, 501): it's thrown, and reads stay `QUERY`s.

Its collections have `find` (then `.toArray()`), `findOne`, `countDocuments`, `insertOne`,
`updateOne`, `replaceOne`, `deleteOne`, a named `query`, and `watch(filter, options?, onChange)`.

`app.call(action, input, { id })` gives a call an id of its own. Sent again, it answers what the
first did. Over the socket, `{ in }` says where the call is, as a page's space does. A key's calls
are in its own space.

## In Build Compass

[Chapter 6](../build-compass/part-1-one-app-for-people-and-for-ai/06-every-way-in-one-record.md)
moves a card from a script over the REST API with a developer key, and watches the board with the
client.
