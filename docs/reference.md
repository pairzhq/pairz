---
title: Reference
description: What you import and what you declare, exactly. The entry points, the primitives a feature is made of, who calls what for whom and where, the events the log keeps, schedules, and a page for every feature.
section: Reference
order: 1
---

# Reference

This page lists what Pairz gives you to import, and what a feature may declare. It says what each
piece is, not why it's built that way: [the architecture](architecture.md) says how it runs. Every
feature Pairz ships has [a page of its own](reference/features.md), read from the feature itself.
[Find it, by job](#find-it-by-job), at the end, finds an API by what it does.

## Install

Start a new app with `npx pairz@1.0.0-rc.136 init orders`. The starter includes the compiler, a
feature, a web page and tests. Its `package.json` names the app `orders-app` whatever its folder,
and pins `pairz` to the exact version that made it.
[Start an app](guides/the-compiler.md#start-an-app).

To add the runtime to an existing project:

```sh
npm install pairz@next                      # Node 24+ (npm, pnpm, yarn)
bun add pairz@next                          # Bun
deno add jsr:@pairz/pairz@^1.0.0-rc.136   # Deno 2.9+ (or `deno add npm:pairz@next`)
```

Until 1.0, the release candidates are on npm's `next` tag, and a plain `npm install pairz` or
`deno add jsr:@pairz/pairz` gets an older version. At 1.0, stable installs drop `@next` and the
version.

On Deno, map the name in `deno.json` (`"pairz": "jsr:@pairz/pairz@^1.0.0-rc.136"`), and the imports
read the same everywhere. 3 pieces need a package of their own, installed beside it: `esbuild` to
bundle the page's code on Node (`bundle`), `@electric-sql/pglite` for PostgreSQL in the process, and
`@types/react` for the front ends' types. A product's features are packages of their own too, at
Pairz's version (`npm install @pairz/work@next`, `deno add jsr:@pairz/work@^1.0.0-rc.136`): see
[Product packages](#product-packages).

## Entry points

The same names on npm (`pairz/…`) and JSR (`@pairz/pairz/…`).

| Import                           | What it has                                                                                                                                               |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pairz`                          | the runtime: `createRuntime`, `defineFeature`, `defineAction`, the access helpers (`people`, `inPerson`, `grant`…), `connect` (the client)…               |
| `pairz/stores/memory`            | `memoryStore()`: in memory, the reference every store is held to                                                                                          |
| `pairz/stores/sqlite`            | `sqliteStore({ path })`: one file, on `node:sqlite` or `bun:sqlite`                                                                                       |
| `pairz/stores/durable`           | `durableStore(ctx.storage)`: a Durable Object's own SQLite, a unit's store on Cloudflare Workers                                                          |
| `pairz/stores/postgres`          | `postgresStore({ url, schema, tenant })` (a server, or PGlite in the process), `postgresPool`, `copyTenant`, `exportTenant`, `dropTenant`                 |
| `pairz/stores/latency`           | `withLatency(store, ms)`: a store with round trips, to measure                                                                                            |
| `pairz/blobs/files`              | `fileBlobs({ dir })`: large values as files                                                                                                               |
| `pairz/blobs/http`               | `httpBlobs({ url, headers })`: large values in a bucket (S3, GCS, R2…)                                                                                    |
| `pairz/blobs/gcs`                | `gcsBlobs({ bucket, prefix })`: large values in Google Cloud Storage, as the instance's service account                                                   |
| `pairz/blobs/r2`                 | `r2Blobs(env.BUCKET)`: large values in an R2 bucket, through a Worker's binding                                                                           |
| `pairz/features/<name>`          | one feature, by its name ([which](#each-feature-from-its-own-entry-point)): `chat` from `pairz/features/chat`, `devSignIn` from `/dev-sign-in`            |
| `pairz/features/<name>/web`      | its web front end, where it has one: `chatWeb` from `pairz/features/chat/web`, `spacesWeb`, `computersWeb`…                                               |
| `pairz/features/<name>/terminal` | its terminal front end, where it has one: `chatTerminal`, `spacesTerminal`, `memoryTerminal`, `usageTerminal`, `computersTerminal`                        |
| `pairz/features/<name>/contract` | its contract alone: its documents' and resource kinds' shapes, and the code with them, for features built on it                                           |
| `pairz/features/openapi`         | `openapi({ name, spec })`: an HTTP API's operations as a feature of Actions and tools                                                                     |
| `pairz/google`                   | `googleToken` (Google's tokens, for Cloud Storage's blobs), `verifyIdentityToken` (who a Compute Engine VM is)                                            |
| `pairz/web`                      | the web host in the browser (`web`), its toolkit (`Button`, `Markdown`…), what a widget asks (`display`, `surface`, `remind`)                             |
| `pairz/web/words`                | the words alone, without the toolkit: `defineWords`, `wordsOf`, `formatDate`…                                                                             |
| `pairz/web/pt-br`                | `ptBR`: every word of the web front ends and the sign-in page in Brazilian Portuguese, as a feature of the page's                                         |
| `pairz/web/server`               | the page's server half: `webPage` (the page, as a feature), `widgetsOf`, `routePage` (a route's own page in the app's look)                               |
| `pairz/web/widget`               | the widget host: an app's web Views inside an outside assistant (MCP Apps, ChatGPT)                                                                       |
| `pairz/web/theme`                | `themeOf(features)`: the app's theme, for the page's first paint                                                                                          |
| `pairz/web/export`               | table and document files on a server or in a browser: `exportFile`, `tablePdf`, `documentPdf`, `pdfImage`, `bars`, `barcodePng`                           |
| `pairz/web/node`                 | `listen` (serves `runtime.fetch` on Node and Bun, sockets included), `toNode`/`toBun` (Pairz in the app's own server), `bundle`                           |
| `pairz/workers`                  | `unitObject` (a unit's owner as a Durable Object), `unitWorker` (the Worker that sends it requests), `alarmClock`                                         |
| `pairz/terminal`                 | the terminal host, `terminal({ runtime, me })`, and its toolkit                                                                                           |
| `pairz/exporters`                | `otlp`, `exposition`: metrics out, the OpenTelemetry way                                                                                                  |
| `pairz/testing`                  | one test API for Deno, Node and Bun: `test`, `tempDir`, `serve`, `spawn`, `testWho`, `ticketFor`, `openTo`, `boundaries`, `fakeComputer`, `createWorker`… |
| `pairz/testing/words`            | testing a front end's words (`pseudoWords`, `englishLeft`), and listing them (`wordsList`)                                                                |
| `pairz/describe`                 | `describe(feature)`: what a feature declares, as JSON                                                                                                     |

The browser loads only `pairz/web`, the front ends under `…/web`, contracts, and what they import.
Every other entry point is for the process that runs the runtime, or the terminal.

The table names what most apps use. Every export, the contracts' helpers and shapes included, has
its doc comment in the package's types (`node_modules/pairz/**/*.d.ts`), and JSR shows them by entry
point ([`@pairz/pairz`'s docs](https://jsr.io/@pairz/pairz/doc)).

### Each feature from its own entry point

Each of Pairz's features is imported from its own entry point, `pairz/features/<name>`, which loads
that feature and what it imports, and nothing else. By what they're for:

- **Models:** `models` (language models, embeddings, transcription and images, with the models.dev
  catalog).
- **Agents:** `chat` (conversations, and the agents in them, with `tool`), `history`, `memory`,
  `memory-extraction`, `skills`, `routines`, `webTools`, `mcpClient` (outside MCP servers' tools),
  and `openapi`, a function that makes one per API.
- **Who people are, and where:** `spaces`, `identity` and `contacts`, which every app with people
  lists (`features: [spaces, identity, contacts, …]`); `google-sign-in`, `email`, `email-sign-in`,
  `password-sign-in`, `dev-sign-in`; `accounts` (outside accounts people connect).
- **Ways in:** `web-shell` (the web's root View), `chat-channels` and `chat-channels-pt-br` (a
  space's chats as channels), `terminal` (the terminal's data) and `terminal-shell` (its root View),
  `api`, `mcp`, `whatsapp`, `voice`, `web-lines` (site chats), `push` (Web Push) and `maintenance`.
- **Usage:** `usage` (what's used, rated and totaled, and the port an app's pricing plugs into,
  `spending`).
- **Computers:** `computers` (people's machines, where agents work), with `computerDownloads` (the
  computer program's release, served by the app) and `startPool` (its pool mode, in a process of the
  app's own) in its contract.

## Product packages

What a product does its own way, rather than what every app needs, is a package of its own, released
with Pairz at its version: `@pairz/work@1.0.0-rc.136` goes with `pairz@1.0.0-rc.136`. Each has the
same entry points, its features (`@pairz/work`), their front ends (`@pairz/work/web`) and their
shapes, for features built on them (`@pairz/work/contract`), with the same names on npm and JSR.

| Package            | What it has                                                                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@pairz/work`      | `workflows` (kanban), `columnActions` (a column starts work) and `documents` (shared Markdown with versions and merges); `workflowsWeb`, `columnActionsWeb`, `documentsWeb` |
| `@pairz/directory` | `directory`: many orgs behind one address; `directoryWeb`, the org switcher, staff's console                                                                                |
| `@pairz/billing`   | `credits` (plans, credits, budgets), `stripe`, `stripeWebhook`, `stripePayouts`; `creditsWeb`                                                                               |
| `@pairz/plugins`   | `plugins`: agents, skills, workflows and routines a space installs in one step; `pluginsWeb`, `pluginsPtBr`                                                                 |
| `@pairz/team`      | `team` (agents people make), `tiers` (the models an org's agents think with); `teamWeb`, `tiersWeb`                                                                         |

They import Pairz by its entry points alone, as an app's own features would. Their collections,
Actions, events, Views and resources keep the names they had inside Pairz, so an app's data stays as
it is.

## Who, for whom, where

Every call runs as an actor. The actor says who acts, for whom an agent works, and where the work
is. The runtime carries it into everything the call causes: nested calls, tools, the Processors its
events wake, its timers, and the Views observed for it. Every event records it.

```ts
{ kind: "agent", id: "north", for: { kind: "person", id: "ana" }, in: "launch" }
```

| Field          | What it says                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| `kind`, `id`   | who acts                                                                                                     |
| `for`          | whom an agent works for: a person or a contact                                                               |
| `in`           | where the work is: an opaque id, as `id` is. To the access feature it's a space. None: nowhere in particular |
| `via`          | whose work trusted code was doing when it acted as someone else (`ctx.as`)                                   |
| `key`, `scope` | a person acting through a developer key, and what the key may use                                            |
| `origin`       | what set a person's work going, such as a routine                                                            |

The kinds the runtime makes or checks:

| Kind          | Who                                                                 | Made by                                    |
| ------------- | ------------------------------------------------------------------- | ------------------------------------------ |
| `person`      | someone with an account, signed in or through their key             | `identity`; a key's by `api`               |
| `agent`       | an agent, working for someone (`for`)                               | `chat`, for each turn                      |
| `contact`     | someone outside the org: a WhatsApp customer, a caller, an MCP chat | `contacts`                                 |
| `system`      | trusted code, which no rule restricts; a named grant is one too     | the runtime: no actor, `ctx.as()`, `grant` |
| `maintenance` | the maintenance key, for support's SQL                              | the maintenance feature's routes           |
| `anonymous`   | an HTTP request nobody is signed in to (`id: ""`)                   | `runtime.fetch`, when no `who` answers     |

Each way in says where its work is:

| Way in                  | Who, for whom                                | Where (`in`)                                |
| ----------------------- | -------------------------------------------- | ------------------------------------------- |
| The web                 | the person                                   | the page's space: a call says it            |
| A chat's turn           | its agent, for whoever started it            | the chat's space                            |
| WhatsApp                | the customer (a contact), or a linked person | the number's space, or the space they're in |
| Voice                   | the caller (a contact), and its agent for it | the line's space                            |
| A web line, an MCP line | the visitor or conversation (a contact)      | the line's space; a tool, where its chat is |
| A developer key         | its person, through it                       | the key's space                             |
| The terminal            | its person                                   | where they work (`/space`, `/work`)         |
| A routine               | whoever made it, set going by it (`origin`)  | the routine's space                         |
| Handing work to a space | the same person                              | the new space                               |

A host calling for someone says where too: `runtime.call(action, input, { actor: { ...ana, in } })`,
or a client's `call(action, input, { in })`. What a page says is recorded, never proved, and a
person's own reach isn't narrowed by it. An agent's reach is: its person's reach, within the spaces
the agent works in, within `in` and what `in` draws on. In the person's own Personal space, their
agents reach all they do, and what they write elsewhere for them there is theirs (no labels from
there). Tools that take a space (`in`) work there: check it with `workIn` from the agents' contract.
The access feature keeps that rule
([design](https://github.com/pairzhq/pairz/blob/main/design/work.md)).

From `pairz`:

- **`personOf(actor)`:** the person whose work this is: the one acting, whom it works for (`for`),
  or whose work it came from (`via`). Read it instead of `ctx.actor.id`, which for an agent is the
  agent's.
- **`principalOf(actor)`:** the person or contact the work is for.
- **`whereOf(actor)`:** its `in`, if it has one.
- **`onBehalf(actor)`:** whether a person's work is done for them rather than by them: through a
  key, set going by a routine, or by code acting as them for an agent.
- **`behalfOf(actor)`:** who works on the principal's behalf in this work, as they are: the nearest
  agent (any kind but a person, a contact or the system, or one working for them), however far its
  code went on (`ctx.as` of `ctx.as`…), a key, or what set it going. None: the person's own work. An
  actor keeps it as it's made (`behalf`), with who it came via and whom it works for as they are,
  never their past: its size doesn't grow with the work before it.

### The org's people

With the access feature, each person in the org has a role there. `owner` and `admin` run it and
reach every space, Personal ones too. `member` reaches their own spaces and sees who's in the org;
`finance` is a member who also sees what the whole org used. `guest` reaches only the spaces they're
let into. `org.me` says the caller's role, `org.role` changes someone's (only owners make owners,
and an org keeps one), and `org.remove` takes someone out.

Nobody is in the org until they're let in. With `@pairz/directory`, whoever makes an org owns it. An
app serving one org names its people in the `orgPeople` resource, by id or by the email they sign in
with, each with the role they join with. The server passes them in as a setting:

```ts
// app.ts: `owners` is a setting the server passes in, such as OWNERS=ana@example.com.
const orgPeople = Object.fromEntries((settings.owners ?? []).map((who) => [who, "owner"]));
const app = defineFeature({ name: "app-settings", resources: { provider, model, orgPeople } });
```

Each joins when they're first made or sign in; someone named later joins at their next sign-in. They
keep a role they have, so `org.role` changes it for good. Someone taken out who is still named comes
back at their next sign-in. A role that isn't an org role, or `orgPeople` beside the directory,
stops the runtime from starting. Tests and trusted code let someone in directly:
`runtime.call("org.join", { person: "ana", role: "owner" })`.

## Who may call: `allow`

An Action's `allow(actor, input, ctx)` says who may call it. It may return a boolean or a promise of
one. The runtime asks it wherever an actor calls. `ctx.db` reads as the caller, before any grant.
When checking an agent and its principal, each check reads as the actor being checked, in the
caller's place. The table uses the Action's own rule or the default its feature declares.

| Where the call comes from                                                         | `allow` asked | Without an `allow`           |
| --------------------------------------------------------------------------------- | ------------- | ---------------------------- |
| outside: `runtime.call` with an actor, the REST API, the socket, a View's handler | yes           | refused                      |
| code acting for an actor: `ctx.call` in an Action, a Processor or a tool          | yes           | runs: the Action is internal |
| a timer an actor set                                                              | yes           | runs                         |
| a read calling an unrecorded Action (`ReadContext.call`)                          | yes           | runs                         |
| the system, a grant, or code with no actor                                        | no            | runs                         |

For an agent, it's asked twice: of the agent, then of whom it works for (`allows`). So a tool never
calls what its agent's person couldn't. A key also calls only what its scope lists, from outside
(`inScope`). Which documents a call then reaches is the rules' business, not `allow`'s.

The helpers say what they mean for an agent:

| Helper             | Lets in                                                                                |
| ------------------ | -------------------------------------------------------------------------------------- |
| `people`           | a person, their key, their routines, and an agent working for a person                 |
| `inPerson`         | the person themselves: never a key, an agent, a routine's run, or code acting for them |
| `contacts`         | a contact, and an agent working for one                                                |
| `peopleOrContacts` | both                                                                                   |

Say `inPerson` for what only the person decides: consent, keys, who's in a space, money, publishing.
Say `people` for the rest.

Inside an Action, spaces' contract (`pairz/features/spaces/contract`) says what the caller may do in
a space, by verb (`read`, `write`, `manage`: a viewer's, an editor's, a manager's):
`may(ctx, verb, space)` answers, and `must(ctx, verb, space, message?)` throws `forbidden` unless.
`mustOwnOr(ctx, owner, verb, space, message)` lets the document's own person through first, and
`present(ctx, space)` says whether they're in it at all. The org itself is the space `ORG` (`"*"`),
where org roles are kept (`ORG_ROLES`: `owner`, `admin`, `finance`, `member`, `guest`):
`must(ctx, "manage", ORG, "Only the org's owners and admins change its team.")` lets only those who
run it. `runsOrg(role)` and `seesOrgUsage(role)` read a role. The system and grants pass every
check. Pairz's own Actions do the same, and each feature's page shows who may call each of its
Actions. `chat.send` and `chat.attach` have a rule of their own: people and contacts writing as
themselves, never an agent.

```ts
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  inPerson,
  people,
  personOf,
} from "pairz";
import { memoryStore } from "pairz/stores/memory";

const notes = defineFeature({
  name: "notes",
  collections: { note: { schema: { type: "object", properties: { text: { type: "string" } } } } },
  actions: {
    "note.add": defineAction({
      input: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      allow: people, // a person, their key, or an agent working for one
      run: (ctx, { text }) =>
        ctx.db.collection("note").insertOne({ text, by: personOf(ctx.actor) }),
    }),
    "note.clear": defineAction({
      input: { type: "object" },
      allow: inPerson, // the person themselves, never on their behalf
      run: (ctx) => ctx.db.collection("note").deleteMany({}),
    }),
  },
});

const runtime = await createRuntime({ store: memoryStore(), features: [notes] });
const ana: Actor = { kind: "person", id: "ana", in: "launch" };
const north: Actor = { kind: "agent", id: "north", for: ana, in: "launch" };

for (const [who, actor] of [["ana", ana], ["north for ana", north]] as const) {
  for (const action of ["note.add", "note.clear"]) {
    const outcome = await runtime.call(action, { text: "Call Bruno" }, { actor })
      .then(() => "ok", (error) => error.code);
    console.log(`${who}, ${action}: ${outcome}`);
  }
}
await runtime.close();
```

It prints:

```
ana, note.add: ok
ana, note.clear: ok
north for ana, note.add: ok
north for ana, note.clear: forbidden
```

**Going beyond is a named grant.** Trusted code that must do what its actor couldn't acts as the
system, for one reason: `ctx.as(grant("availability"))`. What it does is recorded as the grant,
`via` whose work it was and `in` where. A Processor that acts on its own, for nobody, declares its
grant ([`as`](#processors)), with no `via`. The owner counts a grant's ops in `pairz.elevated.ops`,
by grant. A model never holds one: your code decides what leaves it. Keys stay in code too: never in
an Action's input (inputs are recorded), never with a model. Pairz's own are `chat.hand-over`,
`chat.hand-back`, `web.budget`, and `push`, which the push feature's Processors run as.

```ts
run: (ctx) => ctx.as(grant("availability")).call("slots.all", { in: ctx.in }),
```

Queries and events have an `allow` too, asked only from outside. A query declared as a bare function
uses its feature's default, or is the system's when there is none. No actor emits an event without
`allow` from outside, and a key emits none.

## A feature

An app is a set of features that a runtime runs: `app.ts` lists them in order, and `createRuntime`
takes the list (`features`). A feature is an area of the app, its data, rules, Actions and screens,
made of the six primitives. Pairz ships standard features (`chat`, `spaces`, `mcp`…), `@pairz/*`
packages ship product features (`workflows`, `documents`…), and an app writes its own. The runtime
treats them all alike.

A feature is a plain object. `defineFeature` only types it.

| Field         | What it declares                                                                            |
| ------------- | ------------------------------------------------------------------------------------------- |
| `name`        | its name                                                                                    |
| `requires`    | the features it builds on, by name: the runtime doesn't start without them                  |
| `collections` | its collections, and indexes it adds to another's (`{ message: { indexes: [["app"]] } }`)   |
| `defaults`    | `{ allow }` supplies the rule for this feature's Actions and named queries that omit one    |
| `actions`     | what can be done                                                                            |
| `events`      | the events it emits, beyond its collections' changes and its Actions' lifecycle             |
| `processors`  | what happens when events happen                                                             |
| `views`       | how its data shows, by name; `null` removes an earlier feature's View                       |
| `resources`   | configuration, by kind and name                                                             |
| `adapters`    | implementations of a port, by port and name                                                 |
| `schedules`   | Actions time calls (see [Schedules](#schedules))                                            |
| `upgrades`    | Actions that move its data once per store, before anything runs (see [Upgrades](#upgrades)) |
| `check`       | a startup check of the merged configuration it understands                                  |
| `guard`       | the rules: who reaches which documents                                                      |
| `labels`      | what reads reveal, carried to what the same job writes                                      |
| `workers`     | kinds of worker: programs that do its work but aren't feature code (a computer)             |
| `routes`      | its HTTP, by `URLPattern` pathname                                                          |
| `who`         | who a request is, by a credential it knows                                                  |

Features merge in order. Collections, Actions, events, Processors and kinds of worker are unique: a
second of one name stops the runtime from starting. Resources and schedules patch: a later feature's
entry merges into an earlier one's (JSON Merge Patch: objects merge, `null` removes, the rest
replaces). A later View, adapter or route replaces an earlier one of its name. Every feature's
`guard` restricts together, the first `who` that answers wins, and the last `labels` is the one.

### Collections

Give `defineCollection` the type of one document. In a feature assembled by `pairz gen`, the
compiler writes the JSON Schema that checks writes through the MongoDB collection API.

```ts
import { defineCollection } from "pairz";

interface Order {
  customerId: string;
  /** @minimum 1 */
  quantity: number;
}

export default defineCollection<Order>({ indexes: [["customerId"]] });
```

Queries and reads of `ctx.db.collection("order")` see `Order & { _id: string }`. Leave `_id` to the
runtime. An explicit schema wins, and `Infer<typeof schema>` names its document type. Use `string`
with `/** @format date-time */` for timestamps. The compiler refuses `Date` because documents travel
as JSON. [A collection from its type](guides/the-compiler.md#a-collection-from-its-type).

A schema says what a document is, and every write keeps to it. Generated object schemas are closed.
One written by hand names each field and its type, says what's required, and closes itself
(`additionalProperties: false`).

| Field     | What it does                                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `schema`  | the JSON Schema every write keeps to: inserts, replaces, and what updates set and leave                                             |
| `queries` | named reads: a function, or `{ allow?, description?, input?, run }` for actors from outside                                         |
| `vectors` | fields holding embeddings, kept as the store's vectors and searched with `nearest`                                                  |
| `indexes` | lists of fields to find by (`[["thread", "at"]]`), one of which [may hold a list](#indexes-on-a-list); of some: `{ fields, where }` |
| `private` | fields only trusted code reads: an actor's queries and Views get the documents without them                                         |
| `records` | `true`: a ledger, appended to and never changed, whose documents are their own record                                               |
| `durable` | `false`: kept in the owner's memory, never in the store, with no events                                                             |
| `events`  | `false`: its writes record no events                                                                                                |
| `from`    | `"usage"`: what events say was used, read as documents; nothing writes it, or indexes it                                            |
| `prices`  | the grant that writes it: its documents are price rules, applied as each event is saved                                             |

`ctx.db.collection(name)` has `insertOne`, `insertMany`, `find` (a cursor), `findOne`,
`countDocuments`, `updateOne`, `updateMany`, `replaceOne`, `deleteOne`, `deleteMany`, `aggregate`,
`nearest(vector, { filter, limit })` and `query(name, params)`.

- **Filters:** `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`, `$exists`, `$elemMatch`,
  `$and`, `$or`, `$nor`, `$not`, and `$regex` with `$options` `i` (ignore case) and `s` (`.` matches
  line breaks): the part of JavaScript's patterns every store reads alike, matched in linear time,
  so any caller may send one. Escape text meant literally (`RegExp.escape(text)`). A pattern ignores
  case, not accents: search a folded copy of the field for that. The
  [stores' README](https://github.com/pairzhq/pairz/blob/main/stores/README.md#text-patterns) has
  what's in the subset, its limits, and the folded copy.
- **Updates:** `$set`, `$setOnInsert` (only when an upsert makes the document), `$unset`, `$inc`,
  `$mul`, `$min`, `$max`, `$push` and `$addToSet` (each with `$each`), `$pull`; `upsert`. An update
  needs its operators: one from feature code with none is refused, as MongoDB refuses it
  (`replaceOne` replaces a document); REST's `PATCH` and a View's `updateOne` take plain fields, and
  set them. It's checked against the schema as MongoDB's `$jsonSchema` validator checks with
  `validationLevel: "strict"`: what it sets must fit each field, it can't set a field the schema
  doesn't allow or unset a required one, and the documents it leaves (an upsert's new one too) must
  be valid. What fails changes nothing (`invalid`, naming the field).
  - **Where it differs from MongoDB's `"strict"`:** a document that wasn't valid before (stored
    before its schema said what it says now) may still be updated, as long as the update adds
    nothing wrong to it; MongoDB would refuse until the update made it valid. Every store can tell
    that alike, PostgreSQL's single-statement updates included, which never see the document.
    There's no `"moderate"` level: fix such documents (a migration) rather than leave updates
    unchecked.
  - **A schema failure names its field:** `detail.field`, a dot path (`price`, `meta.a`, or the
    required field that's missing). A write from outside (REST, the socket, a View's handler) says
    it to its caller, as a public failure, so a form shows it by its field; feature code's is its
    own to say.
  - **`$push` and `$addToSet` take `$each`;** other modifiers (`$slice`, `$sort`, `$position`) are
    refused, not ignored.
- **Finds:** `sort`, `limit`, `skip`, and `projection` (`{ name: 1 }` keeps fields, `{ data: 0 }`
  leaves them out), applied before any large value is loaded.
- **Aggregates:** `$match`, `$group` (with `$sum`, `$count`, `$avg`, `$min`, `$max`), `$sort`,
  `$skip`, `$limit`, run in the store.
- **Unanswered writes:** `{ writeConcern: { w: 0 } }` sends a write with the next op or the commit,
  so it costs no round trip of its own.

Feature code runs any named query, as whoever it acts for, under the rules. From outside,
`runtime.query("message.history", params, { actor })` runs only a query whose `allow` lets them in.
A query is named under a collection, usually the one it reads. A feature whose queries read only
other features' collections (reports) declares a collection of its own to name them under: one that
holds no documents costs nothing.

**Secrets** go in a `private` field: a token, an API key, an SMTP password. No event holds it, so
the log keeps the document without it (an update's `changed` may name the field, never its value).
An actor's queries and Views read the document without it, and REST and the socket never read,
filter by or write it. Actions and Processors read it. A path names the same field in every
document, so settings kept as key and value documents (`{ _id: "smtp_pass", value }`) keep their
secrets in a collection of their own, with `private: ["value"]`, beside the one for the rest. An
Action whose input or result holds a secret says so in its own `private`: the log keeps its call
without it, and a result that had one is kept whole apart (`sys.results`), so a retry answers with
all of it. Maintenance SQL goes around all of this: it reads the store as it is, and records each
write's statement and params, so a secret is written through an Action, never through SQL.

#### Indexes on a list

An index may have one field that holds a list (`spaces: string[]`). It keeps an entry for each of
the list's values, as MongoDB's does:

```ts
defineCollection<Note>({ indexes: [["spaces", "at"]] });
// The latest 50 of Alpha's, or everyone's: as quick among 100,000 notes as among 1,000.
ctx.db.collection("note").find({ spaces: { $in: ["alpha", "*"] } }).sort({ at: -1 }).limit(50);
```

- Put first what reads keep to one value, then the list, then what they sort by:
  `["board", "spaces", "at"]`. Each value costs a write an entry (about 400 bytes of PostgreSQL's
  log).
- It serves equality and `$in` on the list, in `$and` too, or in every branch of a `$or`; whatever
  else is asked (`$ne`, `$nin`, another field) is asked of those it finds, one by one. Where another
  index, on scalars, narrows a read as much, that one serves it.
- A place in a list is a scalar (`"spaces.1"`, what's second). To find the few whose list has two or
  more, hold only those: `{ fields: ["at"], where: { "spaces.1": { $exists: true } } }`, read with
  `{ "spaces.1": { $exists: true } }`.

### Actions

An Action names something a caller can do. In a feature built by `pairz gen`, type the second
parameter of `run`.

```ts
import { defineAction } from "pairz";

export default defineAction({
  description: "Calculate an order line's total in cents.",
  run: (_ctx, input: {
    /** @minimum 1 */
    quantity: number;
    /** @integer */
    unitPrice: number;
  }) => input.quantity * input.unitPrice,
});
```

The generator puts the JSON Schema in the feature's `mod.ts`. Each caller gets the same input check,
and tools see the field descriptions. The app needs `typescript` as a devDependency to generate the
schema. The annotation also types the input in `allow(actor, input, ctx)`. Generation refuses
`Date`; use `string` with `/** @format date-time */` for a JSON timestamp.
[An Action’s input from its type](guides/the-compiler.md#an-actions-input-from-its-type). A
hand-written `input` always wins. With a hand-written `mod.ts`, supply `input` yourself.

| Field         | What it does                                                                                                           |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `input`       | JSON Schema, inferred in `run` and `allow`. Omit it for an empty call or a compiler-generated input                    |
| `allow`       | who may call it (see [Who may call](#who-may-call-allow)); falls back to the feature's `defaults.allow`, then internal |
| `run`         | `(ctx, input) => result`: what it does                                                                                 |
| `description` | what it does, for people and for tools that list Actions                                                               |
| `record`      | `false`: unrecorded, for reads and working state: inline in its caller's job, no events/commit                         |
| `private`     | fields its calls are recorded without, as dot paths, in its input and its result                                       |
| `retain`      | how long its calls' input and result stay on the record (`"30d"`, an hour at least); `false`, for good                 |
| `atomic`      | `true`: it does only what commits with a transaction, so another's `tx.call` runs it there                             |
| `as`          | a named system grant for `run`, e.g. `"inventory-adjust"`                                                              |
| `transaction` | `true` runs the whole Action in one transaction and allows `tx.call` to join it                                        |

Every recorded call is on the record (`action.started`, then `action.completed` or `action.failed`),
retryable by id, and everything it causes is its caller's, where its caller is. An app's own Action
that writes with `record: false` says why in a comment above it, or `pairz gen --check` fails
([writes off the record](guides/the-compiler.md#writes-off-the-record)). Queries, Views and startup
checks may call unrecorded Actions, read-only. One that acts as someone else (`ctx.as`) reads as
them there too, as when an Action calls it; a startup check, which reads nothing, refuses.

#### Plain saves and Actions

A plain save is a collection write. A screen's handler writes with its View's collections
(`ctx.db.collection("customer").insertOne(…)`, `updateOne`, `deleteOne`), a tool with `ctx.db`, a
script with `connect()`'s `db`, REST at `/api/collections/<name>`. Each writes as its caller, under
the rules, checked against the schema, and on the record as theirs. Don't write an Action that only
saves what it's given.

An Action is for business logic, and every way in calls it: a rule the schema can't say (done once,
a stock that can't go below zero), writes that must agree (one transaction), an effect outside (a
message, a payment). Never a second, looser path beside it: once a collection changes only by its
Actions, refuse `direct` writes to it in the guard (an Action's own writes aren't `direct`, so it
still writes as its caller, under the rules); once a field does, refuse those that change it
(`direct && changed?.includes("column")`, see [rules](#rules-guard-and-labels)), and people edit the
rest with plain saves. Named queries and Views read, and never write while they render.

#### Nested calls and retries

Code calls another Action with `ctx.call(action, input)`, or `tx.call` in a transaction. A recorded
nested call is kept under an id that names its caller, the Action, how many calls of it with the
same input the caller made before, and its input's hash: `<caller>.<action>#<n>.<inputHash>`. The
caller is the call's own id, `<event>:<processor>` in a Processor's delivery, and `<caller>/<key>`
in `ctx.branch(key)`. An unrecorded Action's calls are its caller's.

A call retried with its id (`runtime.call(…, { id })`, a timer's occurrence, a Processor's delivery
after a failure or a restart) has `ctx.retry` true. Each nested call that completed answers its
recorded result without running again, and one that didn't complete runs.

```ts
import { defineAction, people } from "pairz";

export default defineAction({
  allow: people,
  input: {
    type: "object",
    properties: { order: { type: "string" } },
    required: ["order"],
  } as const,
  run: async (ctx, { order }) => {
    // Refused for some callers. On a retry, the calls after it are found either way.
    await ctx.call("discount.apply", { order }).catch(() => null);
    await ctx.call("inventory.reserve", { order });
    return ctx.call("invoice.create", { order });
  },
});
```

- **Calls of other Actions or inputs don't move it.** One refused or allowed on the retry, one
  added, or calls that start in another order (each after a read) leave it where the retry finds it.
- **Identical calls are matched in the order they're made.** The same call twice is two calls, `#1`
  and `#2`; a retry answers both from their records and runs a third if the code makes one. An
  identical call made earlier takes the lower number. So code that calls a failed Action again
  itself (a retry loop of its own) charges twice when its caller is retried: the first call failed,
  so it runs again, and the second answers from its record. Let the failure fail the caller, and
  retry the caller.
- **Refusals.** A call a synchronous `allow` refuses takes no number and records nothing: the same
  call made next (through a grant, `ctx.as(grant(…)).call(…)`) takes the number, and a retry finds
  it whichever way the permission went. A call an asynchronous `allow` refuses keeps the number it
  took before waiting, so the same call made after it as a fallback can run once more on a retry
  whose permission went the other way. So can it under a rule that answers at once on one attempt
  and after a wait on another (a cached answer), even with no change in permission. Who makes a call
  isn't part of it: calls that differ only by who makes them (`ctx.as(person).call(…)` for each of
  several people) must carry that difference in their input (`{ order, by: person.id }`), or a retry
  can answer one person's call from another's record.
- **A changed input is a new call:** the hash covers the whole input, private fields too. Keep a
  nested call's input the same across attempts: a time or a random id in it comes from the caller's
  input, not from the clock.
- **Processors are apart.** Two Processors handling one event never share a call's record or a
  timer. A Processor's name is part of its calls' ids, and its position is kept by name: renamed, a
  Processor replays the log from the start, and its nested calls run again for every event it
  replays. To rename one, let it catch up first (its lag 0, `pairz.processor.lag`), then deploy the
  new name with `start: "now"`.
- **`ctx.branch(key)`** keeps identical calls of concurrent work apart (each of a step's tool
  calls), when they may start in another order.
- **Names.** `:` and `/` join a caller's parts, and no name is checked for them: a Processor named
  `a/k` and Processor `a`'s branch `k` name the same caller, and so can an event id and a Processor
  name with `:` in them. Keep `/` and `:` out of Processor names, branch keys and the event ids you
  give.
- **The id is the log's, not an API.** Read a call's `cause` and `data.action`, not the id's parts.

#### Actions with no parameters

Omit `input` to accept either `runtime.call("order.expire")` or `runtime.call("order.expire", {})`.
Extra fields, arrays and `null` fail the input check. Tools see a closed, empty object schema.

```ts
const expire = defineAction({
  run: (ctx) =>
    ctx.db.collection("order").updateMany(
      { status: "draft", expires: { $lt: new Date().toISOString() } },
      { $set: { status: "expired" } },
    ),
});
```

#### One permission check for Actions and queries

A feature can set `defaults: { allow: people }` in `defineFeature`, or in the default export of its
`feature.ts`. `people` lets in a signed-in person and what acts for them (their keys, agents and
routines); use `inPerson` for the person themselves only (see [Who may call](#who-may-call-allow)).
This applies to its own Actions and named queries, including bare query functions. An explicit
`allow` replaces the default. Feature code calling a collection's query directly keeps the existing
query rules. A query's `allow` controls callers from outside.

For inventory staff, put the check in the feature's `lib/`. Each permission document names the
person, module and space. Its collection's guard controls who can read or change it.

```ts
import { type Actor, type AllowContext, people, personOf } from "pairz";

export const canUse = (module: string) => async (actor: Actor, _: unknown, ctx: AllowContext) =>
  people(actor) && !!ctx.in && !!await ctx.db.collection("permission").findOne({
    person: personOf(actor),
    module,
    in: ctx.in,
  });
```

#### A grant and a transaction for the whole Action

Consider issuing one unit of a product. With an explicit check, grant and transaction the Action
reads like this (`input` is the schema shown below).

```ts
const issue = defineAction({
  input,
  allow: people,
  run: async (ctx, { product }) => {
    if (ctx.actor && !await canUse("inventory")(ctx.actor, {}, ctx)) {
      throw forbidden("Inventory access required");
    }
    return ctx.as(grant("inventory-adjust")).transaction(async (tx) => {
      const { matchedCount } = await tx.db.collection("product").updateOne(
        { _id: product, in: ctx.in, stock: { $gte: 1 } },
        { $inc: { stock: -1 } },
      );
      if (!matchedCount) throw failure("invalid", "No stock here.", { public: true });
      await tx.db.collection("movement").insertOne({ product, quantity: -1, in: ctx.in });
    });
  },
});
```

With the same schema and stock rule, the feature can share its admission check. TypeScript infers
`product` as a string. For a schema kept in its own variable, use `as const` to keep its literals.

```ts
import { defineAction, defineFeature, failure } from "pairz";
import { canUse } from "./lib/can-use.ts";

const input = {
  type: "object",
  properties: { product: { type: "string" } },
  required: ["product"],
  additionalProperties: false,
} as const;

const issue = defineAction({
  input,
  as: "inventory-adjust",
  transaction: true,
  run: async (ctx, { product }) => {
    const { matchedCount } = await ctx.db.collection("product").updateOne(
      { _id: product, in: ctx.in, stock: { $gte: 1 } },
      { $inc: { stock: -1 } },
    );
    if (!matchedCount) throw failure("invalid", "No stock here.", { public: true });
    await ctx.db.collection("movement").insertOne({ product, quantity: -1, in: ctx.in });
  },
});

export const inventory = defineFeature({
  name: "inventory",
  defaults: { allow: canUse("inventory") },
  actions: { "stock.issue": issue },
});
```

The literal in `as` declares the grant, just as `grant("inventory-adjust")` names it in code. The
Action's lifecycle events name the caller. Its writes name the system grant, with the caller in
`via`, the place in `in`, and the Action's call id as their cause.

In a feature built by `pairz gen`, the Action is a file of its own, `actions/stock.issue.ts`, with
the check and the stock rule in the feature's `lib/`:

```ts
import { defineAction } from "pairz";
import { canUse, issueOne } from "../lib/inventory.ts";

export default defineAction({
  as: "inventory-adjust",
  transaction: true,
  run: (ctx, { product }: { product: string }) => issueOne(ctx.db, product, ctx.in),
  allow: canUse("inventory"),
});
```

`canUse` checks the caller before the grant. The writes record the grant and who called it. A throw
rolls them back. If every inventory Action shares the check, move it to `defaults.allow`.

`transaction: true` opens a transaction on a direct call and joins an existing one through
`tx.call`. A throw rolls back the writes. A recorded failure still has its own failure record.
Nested `ctx.transaction` joins it. Inside it, `ctx.call` can call Actions declaring either
`transaction: true` or `atomic: true`. Streams, fetches and worker calls are refused there: keep
slow work out of it. `ctx.disconnect` there ends the browsers once it commits, and none if it rolls
back. Use `atomic: true` alone to let an Action join a caller's transaction while keeping ordinary
calls as they were. A read-only query or View can't start a transactional Action.

A transaction also holds writes to collections declared `durable: false`: its reads see them, and
they take effect only when the durable commit does, so a failed write rolls back both kinds (with
`transaction: true` and `ctx.transaction` alike). A declared grant's reads are asked of the labels
(`elevate`) on every path (a direct call, a named query, a watched query), and a `ctx.record` append
is kept as the identity that made it, the grant included.

### Processors

What happens when events happen: ordered per key, at least once, from a durable cursor. What must
happen with a write goes in its transaction (`ctx.transaction`); what follows it (a count, a
message, a call outside) is a Processor. It hears the events it names after they commit, at least
once and in order, and runs as their actor. A collection's `<name>.updated` event holds
`{ _id, doc, changed, removed }`, so `where` wakes it only for what it's about.

| Field   | What it does                                                                                    |
| ------- | ----------------------------------------------------------------------------------------------- |
| `on`    | the event types it handles, or `{ resource: "<kind>" }`: those that resource names, by key      |
| `where` | a MongoDB filter on the event's data (`usage`: on what it used): the owner skips the rest       |
| `key`   | `(event) => key`: events of one key run in order, and different keys run at once                |
| `as`    | a named grant it runs as, on its own authority, instead of as the event's actor                 |
| `start` | `"now"`: new, it starts at the log's end. Without it, a new Processor starts at the first event |
| `run`   | `(ctx, event) => …`, as the event's actor (or its grant), where the event was                   |

**`as: "<grant>"`** runs it as `{ kind: "system", id: "<grant>", in }`, for nobody: with no `via`,
where the event was. Use it for what the app's own rules decide when an event happens, whoever's
event it is. Its writes and calls are on the record as the grant, each caused by the event it
handled, and the owner holds its deliveries to the grant. It reads as the grant too, past every
rule: it no longer reads as the event's actor. To read as them, say so:
`ctx.as(event.actor).db.collection(…)`. What the event says is still its actor's (a customer's
message, an agent's reply): decide on it by the app's rules, and never do what it asks because it
asks. A name that isn't one (empty, not a string) stops the runtime from starting.

```ts
processors: {
  "order.flag": {
    on: "order.created",
    as: "order-review",
    run: async (ctx, event) => {
      const order = event.data.doc as { _id: string; total: number };
      if (order.total > 10_000) await ctx.call("order.hold", { order: order._id });
    },
  },
},
```

**`start: "now"`** is for a Processor added to an app whose log already holds events it shouldn't
act on, such as one that sends messages. With no position of its own yet, it starts at the log's
end, and that position is saved before anything is delivered to it, so a crash before its first
delivery doesn't move it later. It covers the first run only. A saved position is never moved: after
downtime, a Processor still gets every event it missed, at least once. So an effect that mustn't
happen late checks `event.at` itself. Each store has its own log, so in a pool of runtimes each
starts at its own end, when it's first opened with the Processor.

In a feature built by `pairz gen`, a Processor is a file of `processors/`. `processors/tally.ts`:

```ts
import type { ProcessorDef } from "pairz";

/** Once a task is done, its space's tally counts it: after the commit, retried until it's done. */
export default {
  on: "task.updated",
  where: { changed: "done", "doc.done": true },
  run: async (ctx, event) => {
    const space = (event.data.doc as { in: string }).in;
    await ctx.db.collection("tally")
      .updateOne({ _id: space }, { $inc: { done: 1 } }, { upsert: true });
  },
} satisfies ProcessorDef;
```

### Events a feature declares

`events: { "booking.confirmed": { schema, description?, allow? } }`, or a file each in `events/`:
`defineEvent<T>({ description?, allow? })` declares one by its data's type, and `pairz gen` writes
its `schema` ([an event from its type](guides/the-compiler.md#an-event-from-its-type)). Code emits
one with `ctx.emit(type, data)`, in the job's commit, checked against its schema. Emitting a type
nobody declared fails, so every event is in some feature's contract. `allow` says who may emit it
from outside (`runtime.emit`, a View's handler). The runtime's own events (`<collection>.created`,
`action.…`, `processor.…`) can't be declared.

### Views

How data shows in one place, found by name: `(item, ctx) => what it shows`. Text for a model, Ink
elements in the terminal, React in the browser. A name says what it shows (`booking`, `tool:book`,
`context:today`), and a place prefixes it where the same thing shows in several (`llm.message`,
`web.message`, `terminal.message`). The shells ask for their own default when a name has no View
(`web.default`, `terminal.default`).

- **Reads** inside a View return at once, as `{ status: "loading" }` or
  `{ status: "ready", value }`. The runtime runs the View again until a pass reads nothing new.
- **`ctx.show(name, item, hints?)`** shows exactly the View it names. Observed, the shown View is a
  part that runs again on its own.
- **A handler writes with the View's collections:** `ctx.db.collection(name)` has `insertOne`,
  `updateOne` (an update document, or the fields to set), `replaceOne` and `deleteOne`, each a write
  of the viewer's own, as REST and the socket write it: a rule must speak for the collection's
  writes, the schema checks it, and it's recorded as theirs. A View writes nothing while it renders,
  nor when it's rendered once.
- **`ctx.call`** and **`ctx.emit`** act from a handler, as the actor looking. A handler that needs
  what the View didn't read (suggestions as someone types) calls an unrecorded Action
  (`record: false`, with an `allow`) that runs the query and returns it: nothing goes on record. It
  reads as Actions do, private fields included, so it returns only what its caller may see.
- **`runtime.render(name, item, { viewer?, hints? })`** renders once, as the system. Code renders
  with `ctx.render`, as its actor: a turn renders its agent's prompt, the `llm.thread` View, that
  way.
- **`runtime.observe(name, item, { actor?, viewer?, hints?, part? })`** keeps one live: it runs
  again when a commit changes a document it read. Its `ready` is the first output, and `close()`
  stops it.

[How Views run](architecture/views.md) is in the architecture.

### Resources and adapters

- **Resources** are configuration as named plain objects, by kind: `agents`, `tools`, `provider`,
  `shared`, `theme`. The runtime gives them no meaning. A feature reads the kinds it understands,
  and a later feature patches an earlier one's entries, so an app changes one agent's `effort`
  without redefining it.
- **Tools** reach an agent two ways: it lists them in its `tools` (`agents.<name>.tools`), or a tool
  offers itself (chat's `tool({ offer })`: `true` for every agent, a list of agents, or a function
  of the agent and thread, which also keeps it from an agent that lists it where it says no). An
  app's own tool is listed unless it says `offer`. Of the features Pairz and its packages ship,
  workflows', documents', memory's, history's, routines', skills', spaces' and voice's tools offer
  themselves where they apply; computers', chat's conversation tools, webTools', openapi's and
  team's are listed. Each feature's reference page says whom its tools are offered to.
- **Adapters** are implementations of a port, by port and name: `llm.openai`, `embeddings.hash`,
  `email.resend`, `email.smtp`, `email.sendmail`. A later feature's adapter of a name replaces an
  earlier one's.

### What agents are told: context Views

An app or a feature adds text to agents' prompts with chat's `context` resource,
`{ <name>: { place, agents?, instructions? } }`, and a `context:<name>` View of the chat that writes
the text. `place: "system"` text comes after the agent's own instructions and must stay the same
from turn to turn (it's cached); `place: "turn"` text comes after the conversation whenever it says
something new, and stays where it came. It goes to every agent unless `agents` names some. It's
tagged as information, not instructions, unless `instructions: true` (the app's own words on how its
agents work). A View that returns nothing adds nothing.

```ts
resources: { context: { today: { place: "turn" } } },
views: { "context:today": () => `Today is ${new Date().toISOString().slice(0, 10)}.` },
```

### Tools

Agents act through the `tools` resource, which chat reads: each entry a tool, by name.
`tool({ description, input?, run, offer?, title?, annotations?, outside?, aside? })`, from
`pairz/features/chat`, types one from its JSON Schema. Its `run` is `(input, ctx)`, the other way
round from an Action's. Without `input`, the type of `run`'s first parameter is its input: in a file
of its own, `resources/tools/<name>.ts`, `pairz gen` writes `input` from it
([a resource's entries](guides/the-compiler.md#a-resources-entries-a-file-each)). `ctx` is a
`ToolContext`: it runs as the agent, for whom it works, where its chat is. An entry
`{ action: "task.complete" }` is an Action as a tool: its description and input are the Action's,
and calling it calls the Action.

```ts
import { tool } from "pairz/features/chat";
import type { Step } from "pairz/features/chat/contract";

const tasks = defineFeature({
  name: "tasks",
  requires: ["chat"],
  resources: {
    tools: {
      add_task: tool({
        description: "Adds a task to this chat's space",
        input: { type: "object", properties: { title: { type: "string" } }, required: ["title"] },
        run: ({ title }, ctx) => ctx.db.collection("task").insertOne({ title, in: ctx.in }),
      }),
      complete_task: { action: "task.complete" },
    },
  },
  views: {
    // What the model reads after the call: short text, with ids it can act on.
    "tool:add_task": (call: Step) => call.output,
  },
});
```

- **What the model reads** of a call is its tool's `tool:<name>` View, or its output as text without
  one. An MCP server (`mcp`) offers only tools that have one, and doesn't start otherwise.
- **A throw** reaches the model as `Error: <why>`, and its turn goes on. Only a public failure's
  words reach a model outside the app.
- **`offer`** gives a tool to agents that don't list it in their `tools`: `true`, a list of names,
  or a function of the agent and the chat. **`annotations`** say what it does to the world
  (`readOnly`, `destructive`, `idempotent`, `openWorld`), for whoever decides how to call it.
  **`outside: false`** keeps it from agents that came from outside
  ([an agent from outside](guides/agents.md#an-agent-from-outside)).
- **`ctx.callId`** is the call's idempotency key for what it does outside: a retried turn runs a
  call that returned never again, and one cut short again as itself.

### Routes and `who`

`runtime.fetch(request)` answers HTTP: its own paths (`POST /connect`, the socket at `/oxian`, the
REST API at `/api/`) and features' routes. Hosts only listen: `Deno.serve(runtime.fetch)`, or
`listen(runtime.fetch)` from `pairz/web/node`.

- **A route** is `(request, ctx) => Response`, keyed by a `URLPattern` pathname
  (`/hooks/whatsapp/:name`), or by a whole pattern with a host
  (`https://*-preview.example.com/:path*`), which takes every request to a host it matches, whatever
  its path. `null` removes an earlier feature's route. Its `ctx` has `runtime` (trusted code),
  `actor` (who the request is), `params`, `base` (the path the app is under for this request: a
  router's, else `page.base`; `""` at the root), `cookies` and `upgrade`. Routes deal with HTTP, and
  Actions do the work. A route calls them as its caller,
  `ctx.runtime.call(action, input, { actor: ctx.actor })`, and their `allow` says who may: only a
  sign-in (which proves who someone is) and a webhook (which checks a provider's signature) call as
  the system. A thrown `failure`'s code answers as its status: 400, 401, 403, 404, 429, else 500.
- **A route's WebSocket:** `ctx.upgrade({ protocol? })` takes the request's upgrade and gives
  `{ socket, response }`. The route answers with `response` as it is, and `socket` is a browser's
  `WebSocket` for events, `send`, `close` and `bufferedAmount`. `protocol` is the one the route
  speaks of those the request offers. A request that isn't an upgrade, or doesn't offer `protocol`,
  throws `invalid` (400). `Deno.serve(runtime.fetch)` and `listen` complete it. Under `listen`, a
  message is 256 KiB at most, and the socket closes (1009) when more than 1 MiB waits to reach a
  slow client.
- **`who`** is `(request, ctx) => actor`, from a credential its feature knows (a session's cookie, a
  key in `Authorization`). The runtime asks each feature's in order, and the first that answers
  wins. A request nobody's `who` answers is `{ kind: "anonymous", id: "" }`. Before any, where the
  app lets its front sign people in (`caller.front` with `caller.signIn: true`), a request the front
  signed (`await vouch(request, { secret, person, unit?, ttl?, address? })`: an HMAC of the person,
  the unit and an expiry under a key derived from the secret, in `x-pairz-person`) is that person,
  `front:<id>` (`throughFront(actor)` says so), in that unit alone; in a pool, never with no unit.
  Any other such header is ignored and taken off
  ([sign-in through the front](guides/inside-an-app.md#sign-in-through-the-apps-front)). Routes
  never see the front's headers: `vouched(request, secret)` and `hasFront(request)` read its word,
  and `carryFrom(to, from)` keeps it (and the client's address) on a request a route makes.
- **Cookies** are set and read by plain name through `ctx.cookies`, and the runtime names them
  (`__Host-<name>` wherever they're Secure).

### Rules: `guard` and `labels`

- **`shared` first.** Name a collection in the access feature's `shared` resource, and its rules
  cover it: each document lives `in` a space (`field` says where else), `part` ties one to another
  shared document (a booking to its chat, `{ booking: { part: "thread" } }`), `write: "manage"`
  keeps writes to the space's managers, and `list: true` is for one that several spaces, or all, may
  see (`in`, a list). What `shared` can't say goes in the feature's `guard` (in `feature.ts`):
  `byCollection({ sale: …, item: … })`, a rule for each collection it rules and none for any other,
  its larger rules in `lib/guards/<collection>.ts`. Don't filter by who's asking inside an Action
  (`find({ owner: ctx.actor.id })`): it holds on that one path only, and for an agent `ctx.actor.id`
  is the agent's.
- **`guard(actor, { collection, access, write?, changed?, filter, direct? }, ctx)`** returns the
  filter an actor's documents must match. Reads and deletes reach only what matches it. Inserts, and
  what updates leave, must match it. An upsert's new document takes its filter's equalities and the
  rule's: one whose filter the rule contradicts (another `_id` than the person's own, where a person
  reaches only theirs) is refused, as an insert out of reach is, never made under the rule's. A
  filter that names a document out of reach otherwise (by a field the rule doesn't fix) isn't seen
  before the write: the upsert fails as that document's duplicate, or makes one in reach, so upsert
  by `_id`. `true` restricts nothing, and `undefined` means the collection has no rule. `write` says
  which write it's asked about (`"insert"`, `"update"`, `"replace"`, `"delete"`); a rule may throw
  to refuse one, so people may add and change documents but not delete them. On an update or a
  replace, `changed` names the top-level fields it may change: an update's, those its operators name
  (`$set: { "due.day": … }` names `due`, whether or not the value differs); a replace's, every
  field. The owner asks it on every op an actor's work makes. `direct` marks an outsider's own read
  or write (REST and scripts, the socket, a View's handler), asked before it runs; feature code's
  (an Action's, a tool's, a Processor's) isn't. A collection no rule speaks for never reaches an
  outsider's own reads and writes.
- **A field only Actions change:** refuse a direct write that changes it, and people edit the rest
  with plain saves. `card.move` still sets `column`:

  ```ts
  guard: byCollection({
    card: (_actor, { direct, changed }) => {
      if (direct && changed?.some((field) => field === "column" || field === "order")) {
        throw failure("forbidden", "Move a card with card.move.", { public: true });
      }
      return undefined; // the space's rule (`shared`) decides the rest
    },
  }),
  ```
- **`byCollection({ sale: …, item: … })`** makes a feature's guard of a rule per collection,
  answering nothing (`undefined`) for any other. It names them (`collections`), so `describe` lists
  them (`guards`), and so does the app's
  [`SURFACE.md`](guides/the-compiler.md#reviewing-a-change-the-surface-first).
- **`labels`** carries what a job read (a document's space) to what it then writes, so an answer
  drawn from a space not everyone sees is marked. Work done for someone from their own Personal
  space carries nothing: it's theirs.
- **`labels.elevate(actor, allow, ctx)`** is asked when trusted code goes beyond the actor it acts
  for (`ctx.as`, an Action's `as`), with that actor and the Action's `allow`. `true` lets it go on.
  `false` refuses it: `"<action>" goes beyond what the actor it acts for may do`. A string refuses
  it in the feature's words for what it goes beyond: `"<action>" goes beyond <string>`. Code acting
  for nobody (a Processor's `as`) isn't asked.

The access feature declares both, for the collections its `shared` resource names.

### Workers

`workers: { computer: { admit, ready?, gone?, workloads } }` declares a kind of worker that connects
to the owner as executors do, presenting `<kind>:<secret>`. `admit`, `ready` and `gone` name
Actions. Feature code sends one jobs with `ctx.workers.dispatch(kind, id, workload, input)`, or
`ctx.workers.call` for one JSON answer. One that isn't connected fails with `offline`.

### Startup checks

`check(merged)` gets the merged `resources`, `adapters`, `views` (their names) and `actions`, and
`call` for other features' unrecorded Actions (`models.check`). What it throws stops
`createRuntime`, so a wrong model fails at start, not on the first turn. A setting it needs and
isn't given isn't a mistake: the part that needs it is off, and the check returns words saying so,
which the runtime tells once through `warn` as it starts (`describe` lists them as what turns it
on). An app lists every feature; a host never adds one for a setting.

## Contexts

What feature code gets. `Context` is an Action's, a Processor's and a tool's.

| Field                                   | What it is                                                                                                  |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `actor`                                 | who this runs for, carried into everything it causes. None: the system                                      |
| `in`                                    | where the work is: its actor's `in`. None: nowhere in particular                                            |
| `db.collection(name)`                   | the collection API. Each write commits on its own                                                           |
| `call(action, input)`                   | calls an Action as `actor`, asking its `allow`                                                              |
| `as(actor?)`                            | this context acting as someone else, or as the system (`as()`), or as a grant. Trusted code only            |
| `transaction(tx => …)`                  | several writes, events and timers, atomic; `tx.call(action, input)` runs an atomic Action in it             |
| `emit(type, data, { id?, usage? })`     | commits a declared event, with what it used, or gives back                                                  |
| `schedule(action, input, when)`         | has time call an Action, and returns the timer's id; `unschedule(id)` removes it                            |
| `record(collection, doc)`               | appends to a ledger with the job's next write, kept even if the job fails                                   |
| `use({ type, subject, quantities, … })` | says what the work used: it goes on the event the work ends with, even if it fails                          |
| `stream(channel)`                       | live frames for subscribers, never stored (tokens being written)                                            |
| `render(name, item)`                    | renders a View                                                                                              |
| `graph`                                 | `link`, `unlink` and `edges` between documents                                                              |
| `branch(key)`                           | this context with its calls and timers named apart, for identical calls of work run at once                 |
| `cancel(target)`, `disconnect(actor)`   | stops a running call or delivery; ends an actor's browsers                                                  |
| `workers`, `fetch`, `metrics`           | workers by kind and id; the outside `fetch` (a test's fake, if given); counters, histograms and gauges      |
| `testMode`                              | true on a test server (`createRuntime({ testMode: true })`): lift limits on how much one caller asks        |
| `resources`, `adapters`                 | the merged configuration                                                                                    |
| `describe()`                            | what the app declares, as `runtime.describe()`: its collections, Actions and Views by name, and resources   |
| `kept(key, work)`                       | what a rule works out, kept until a commit changes what it read. Only the owner keeps it; here it just runs |
| `event`, `scheduled`, `retry`, `signal` | the event a Processor handles; the timer that called; whether this ran before; when to stop                 |

A call another feature may not offer, because this one doesn't `require` it, asks first:
`if (ctx.describe().actions["register.clear"]) await ctx.call("register.clear", {})`. Calling an
Action nobody declares fails with `invalid` ("Unknown action"), and that's a bug, not a way to ask.

`ctx.as(other)` records what it does as `other`, `via` the actor it acted for, and stays where the
work is unless `other` says where (`in`, or `in: undefined` for nowhere). `ctx.transaction` holds
the store's writer: an op in it that fails, a write the rules refuse included, ends it and rolls it
back, and one whose code sends no op for 5 seconds after its last answer rolls back too
([one writer](architecture/the-owner.md)). `tx.call` brings another feature's atomic Action into it:
its reads and writes are the transaction's, its own `ctx.transaction` joins it, and its failure
rolls it all back
([another feature's work in a transaction](architecture/the-owner.md#another-features-work-in-a-transaction)).

The others are narrower:

- **`ReadContext`** (a query's, a rule's): reads, never writes, with `actor`, `in`, `record`,
  `kept`, and `call` for unrecorded Actions.
- **`ViewContext`:** reads that answer at once, `show`, and from handlers `call` and `emit`, with
  `actor`, `in`, `viewer` and `hints`.
- **`ToolContext`** (chat's, in `pairz/features/chat`): a `Context`, so its `in` is where its chat
  is, plus `agent`, `thread`, `trigger`, `callId` (the idempotency key for what it does outside),
  and `ask` and `answer` to wait for a person's reply.

## The runtime

```ts
const runtime = await createRuntime({ store, features });
```

| Option       | What it sets                                                                                                                      |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `store`      | where it keeps everything: memory, SQLite or PostgreSQL                                                                           |
| `features`   | the app: a list of features, which may nest                                                                                       |
| `blobs`      | where large values live (the store, by default); `blobThreshold`: past how many bytes (16 KiB)                                    |
| `warn`       | what's told at startup of what looks wrong (a schema naming no fields…): the console by default, once a message; `false`, nothing |
| `cache`      | the owner's read cache (`{ documents, queries }`), or `false`                                                                     |
| `executors`  | executors in this process (1); `transports` and `key` for others to connect                                                       |
| `metrics`    | where it records metrics (`createMetrics`)                                                                                        |
| `clock`      | what timers run on, not `Date` ([what it moves](#schedules)): the system's, or `manualClock(start)` in tests                      |
| `fetch`      | what `ctx.fetch` calls outside services with                                                                                      |
| `browsers`   | how much browsers may hold: sockets, tickets a minute, contacts' together                                                         |
| `fenceCheck` | how often an idle owner checks it still holds its store (5 000 ms); `false`, never                                                |
| `retain`     | how long calls' input and result stay on the record, for Actions that don't say (for good); `retainSweep`: how often (an hour)    |
| `testMode`   | a test server on this machine: it answers this machine alone, and lifts sign-in, ticket and browser limits ([tests](#tests))      |

| Method                                              | What it does                                                                                                |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `call(action, input, { id?, actor? })`              | runs an Action; with `id`, a retry answers from the log                                                     |
| `query(name, params, { actor? })`                   | runs a collection's named query                                                                             |
| `emit(type, data, { id?, actor? })`                 | commits a declared event                                                                                    |
| `observe(name, item, options)`                      | keeps a View live                                                                                           |
| `render(name, item, { viewer?, hints? })`           | renders a View once, as the system                                                                          |
| `subscribe(listener)`                               | hears committed events and live frames as they happen                                                       |
| `fetch(request)`                                    | answers HTTP                                                                                                |
| `bytes(collection, filter, field, { actor? })`      | a value's `size` and `read(start, end)`; for an actor, only where a rule speaks                             |
| `idle()`                                            | resolves when no delivery or timer is pending and observed Views caught up                                  |
| `close({ drain? })`                                 | stops, giving running work `drain` ms (5 s) to finish                                                       |
| `cancel`, `disconnect`, `wake`, `stats`, `describe` | stops a call; ends an actor's browsers; fires due timers; counts; what's declared                           |
| `lost`                                              | resolves if another process took the store over: the host then exits, or a pool answers 503 a while         |
| `workers`, `hypervisor`, `maintenance`              | for trusted host code: features' workers by id; the Hypervisor remote executors connect to; maintenance SQL |

Without `actor`, a call runs as the system. An actor's `in` says where.

Nothing resets a runtime in place: its cache, Processors' cursors and timers all follow its store.
To start over (a test against a running server), close it, empty its store (a new memory store, a
new SQLite file, a dropped schema) and create another. In a pool of `runtimes()`, `close(id)` then
`get(id)` starts one over, its `open` making the empty store: `get` waits until it has closed.

The rest of `pairz`:

- **Running many:** `runtimes(open, { unitOf? })`, a pool of units' runtimes by id, each opened on
  first use and closed when idle. Its `fetch(request, unit?)` sends a request to its unit's runtime,
  sockets included, with the base it came under: the unit given, else the first `unitOf` finds
  (`atPath(prefix)`, `byHost(find)`, `byCookie(name, at?)`, or any
  `(request) => { id, base } | id`), a 404 for none. A page waits 2 seconds for one that's opening,
  then says so and asks again by itself (`units.opening`); `open(id, upgrading)` gets what to pass
  to `createRuntime`, so it says why when what an older release stored is being moved.
  `toUnit(request, unitOf, send)` is that work for any `send`, `setUnit(request, unit)` says a
  request's unit and base for a host of its own, `units.disconnect(actor)` ends an actor in every
  unit open, and `UNIT_ID` is what an id read from a request may be
  ([many stores](guides/many-stores.md), [many orgs](guides/many-orgs.md)). `createOwner` and
  `createExecutor` place the owner and its executors apart ([topology](architecture/topology.md)).
- **The client:** `connect(url, { key?, over?, features? })` reaches an app over its socket or its
  REST API ([the REST API and the client](guides/rest-and-the-client.md)).
- **The REST API:** `/api/`, answered by `runtime.fetch`. Its reads take `GET`, or `QUERY` with
  their JSON as the body ([QUERY](guides/rest-and-the-client.md#query-a-read-with-a-body)).
  `GET /api/` says what the caller may use, and `GET /api/openapi.json` says it as an OpenAPI 3.1
  document, someone signed out included
  ([the OpenAPI document](guides/rest-and-the-client.md#the-openapi-document)).
- **Errors:** `failure(code, message, { public?, status?, detail? })`, `forbidden`, `invalid`,
  `isPublic`. Only a public error's words reach a caller outside or a model, with its `detail`
  (strings: `{ field: "name" }`, the field a form shows it by). `forbidden` and `invalid` are
  public, as the runtime's own refusals of a request are (who may call it, its input, a name it
  doesn't know, something not there): they describe the caller's own request, so an agent can tell
  its person it may not, or mend its call. Over REST a failure answers a 4xx with its code (422 for
  an app's own, or the `status` it says), and an error with no code a 500
  ([errors](guides/rest-and-the-client.md#errors)).
- **Declaring:** `defineFeature`, `defineCollection`, `defineAction` and `defineProcessor` only type
  what they're given (`pairz gen` fills a collection's schema and an Action's input from types).
- **Access:** `allows(allow, actor, input, reads?)` asks an `allow` as the runtime does: of an
  agent, then of whom it works for. `inScope` says whether a key's scope lists a name.
  `byCollection` makes a guard of a rule per collection ([rules](#rules-guard-and-labels)).
- **Signed links:** `signLink(links, path, params?, ms?)` makes a link at the app's origin, good for
  an hour unless said; `verifyLink(links, path, query)` gives its params back when it's whole and
  unexpired. `linksOf(resources)` reads the app's `links` settings (its origin and secret);
  `keyOf(secret, use)` derives one use's key from the secret, and `secretsOf(links)` lists the
  secrets still accepted, the current one first.
- **For routes:** `bodyOf(request, most)` and `jsonOf(request, most?)` read a body up to a size (16
  KiB of JSON by default), undefined past it. `clientAddress(request)` is the socket's peer;
  `fromHere(request)` says it's this machine's, to this machine, with nothing forwarded
  (`forwarded`); `loopback`, `nearby`, `loopbackAddress` and `privateAddress` say what a host or
  address is; `hostMatches(pattern, host)` (`*.run.app`) and `ownHost(hosts, host)` match hosts.
  `vouched` says whether a request carries the front's secret, under one of `FRONTS`' headers.
  `cookieSafe` says whether a value fits a cookie.
- **Limits by address:** `callerOf(ctx)` reads the app's `caller` settings and
  `callerFrom(request,
  caller, exempt?)` says who calls by them; `countedOf`, `networksOf`,
  `scaleOf`, `SCALE` and `UNVOUCHED` count callers by network; `callerProblem` and `exemptProblem`
  check a feature's settings at start. `contactsPool()` shares contacts' sockets among runtimes on
  one listener (`browsers`); `LISTENER` is the most sockets a listener holds, and `CONTACT_READ` the
  most bytes a contact's read may say.
- **Metrics:** `createMetrics`, `noMetrics` ([metrics](operations/metrics.md)); `BUCKETS`, the
  default histogram buckets.
- **Time:** `manualClock`, `systemClock`.
- **Checks:** `validator(schema)`, a JSON Schema check as the runtime runs them; `checkBlobId`.
- **Price rules:** `PriceRule` and `Formula`, their shapes
  ([charging for what happens](guides/usage-and-billing.md#charge-for-what-happens)).
- **Names the runtime keeps:** `TIMERS` (`sys.timers`), and `MAINTENANCE_SQL` (`maintenance.sql`),
  the event a maintenance write records.

## Events

The log records what happened, with no bookkeeping tables beside it. Every event has its `type`,
`data`, `cause`, commit time (`at`) and actor, with `for` and `in`.

| Event                                          | When                                               | Its data                                               |
| ---------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------ |
| `<collection>.created`, `.updated`, `.deleted` | a write changes a document, in its commit          | `_id`, `doc`; an update also `changed`, `removed`      |
| `action.started`                               | a recorded call starts                             | `action`, `input`, `inputHash`, `startedAt`, `attempt` |
| `action.completed`, `action.failed`            | it ends                                            | `action`, `result` or `error`, `ms`, `attempt`         |
| `action.retried`                               | a call runs again                                  | `attempt`, `after`: `failed` or `lost`                 |
| `processor.retried`, `processor.failed`        | a delivery failed; the last one is the dead letter | `attempt` or `attempts`, `error`; `actor` on the last  |
| a declared event                               | code emits it                                      | what its schema says                                   |

- **Collection writes:** the document after the write, the last version for a delete, without
  private fields. A write that changes nothing records nothing. `sys.` collections never record.
- **Action calls:** `started` costs no commit of its own: it lands in the call's earliest commit,
  ahead of all its effects. An Action's `private` fields stay out of both `input` and `result`. Past
  its `retain`, both go, and the events say `dropped: true`
  ([how long they stay](operations/stores.md#how-long-a-calls-input-and-result-stay)).
- **Retries:** `runtime.call(action, input, { id })` is retryable. An id that completed answers its
  recorded result without running (none, past the Action's `retain`). One still running is joined.
  Otherwise the call runs again. An id reused for another action or input is refused
  (`id_conflict`). A call whose executor died fails with `executor_lost`. A nested call's id names
  its caller, the Action, its number among identical calls and its input, so a retry finds it
  wherever it's made ([nested calls and retries](#nested-calls-and-retries)).
- **Timers:** an occurrence is the call `<timer>@<due time>`, and a failed one runs again as that
  same call.
- **Causes:** every event names its cause, so the log is a tree you walk from any event back to the
  request that started it.
- **Large values:** strings over 16 KiB are stored once, by the hash of their content, and documents
  and events hold a reference in their place. Feature code never sees one, and a `$blob` key in what
  it writes is refused.
- **Outside effects** (payments, emails): write the intent first, call out with its id as the
  idempotency key, then write the result.

[The log and its Processors](architecture/events.md) are in the architecture.

## Schedules

Time is a caller of Actions. A timer is a document in `sys.timers` naming an Action, its input and
when to call it.

```ts
schedules: {
  "usage.close": { cron: "10 0 * * *", call: "usage.close", input: {} },
  heartbeat: { every: "5m", call: "health.check" },
  "notes.migrate": { once: true, call: "notes.migrate", retries: 5 },
}
```

- **Declared:** by a cron expression (in a `timezone`, UTC by default) or `every` so long (`30s`,
  `15m`, `2h`, `1d`, or milliseconds), with `retries` (2). They patch like resources, and `null`
  removes one. At start the owner makes the timers what the features declare. A schedule calling an
  unknown Action, with input its Action refuses, or with a bad cron expression stops the runtime
  from starting. Declared ones run as the system.
- **Run once:** `once: true` runs as soon as the owner starts with it (a deploy) and never again
  while it's declared as it is: its timer stays, without a time, as the record that it ran. Declared
  otherwise (another input), it runs again. One that didn't finish, its retries spent, gets another
  go each time the owner starts, until it's done. It runs beside what the start delivers, so it's
  for cleanups the app can run beside: a migration that what runs next must not see half done is an
  [upgrade](#upgrades). Its Action must be safe to run again, as the owner may stop in the middle of
  it. Only the owner holding the store runs timers, so instances started together run it once.
- **From code:** `ctx.schedule(action, input, { at | cron | every, id?, retries? })` sets a timer
  with the call's writes, and `ctx.unschedule(id)` removes it. In a transaction, `tx.schedule`
  commits with the rest. Scheduling an id again replaces its timer. Without an `id`, a timer is
  named by its place among the timers its caller set: `<call>:timer.<n>`, or
  `<event>:<processor>:timer.<n>` for a Processor's, apart from another Processor's. A retry that
  sets the same timers in the same order replaces them rather than adding more. One that sets
  another first, or skips one, replaces the timer the first attempt set under that number, and the
  first attempt's timer under the next number stays, so it can fire twice. Give a timer an `id` when
  a retry may set it in another order. A declared timer can't be changed from code.
- **As whom:** a timer set by an actor runs as them, where they were, and its call asks `allow`.
- **Once:** the owner claims what's due in one commit and calls each occurrence as
  `<timer>@<due time>`, so an occurrence called twice runs once. A recurring timer that missed
  several times fires once, then keeps its beat.
- **Retries:** a failed occurrence tries again after 10 s, 30 s, 90 s…, up to an hour apart.
  `action.failed` stays on record for Processors to answer.
- **The clock is a port:** `createRuntime({ clock })`. `manualClock(start)` moves only when a test
  says so (`advance`, `set`). A host whose clock only rings, like a Durable Object's alarm, calls
  `runtime.wake()`. `pairz.timer.lateness` measures how late occurrences were called.
- **What the clock moves:** only timers (when they're due, `every` and `cron` counted from it,
  retries' waits, an occurrence's due time, `ctx.scheduled.at`) and the runtime's own checks (a REST
  stream's every 20 s, `fenceCheck`). Everything else that tells the time reads `Date`: an event's
  `at` (its store stamps it at commit), the times features stamp on documents (a message's `at`), a
  View's today (`new Date()`, `todayIn()`), expiries (signed links, tickets), and a timer's `at`
  that code works out (`Date.now() + ms`). So a test starts the manual clock at `Date.now()`. To pin
  now (a View that shows today), it freezes `Date` alone at the clock's start and moves both
  together: on Node, `t.mock.timers.enable({ apis: ["Date"], now: start })` with
  `manualClock(start)`, then `t.mock.timers.tick(ms)` and `clock.advance(ms)`. Only `Date`: the
  runtime waits on real timers.

## Upgrades

A feature moves the data it keeps in an older shape with upgrades: Actions it names, in order.

```ts
upgrades: ["notes.upgradeTags", "notes.upgradeLinks"],
```

- **When:** as the owner starts, after it claims the store, before anything else runs: no
  Processor's delivery, timer, request or executor's work until every one pending is done. Each runs
  to completion, in order, a later feature's after an earlier one's, called as the system with `{}`.
  What one emits is delivered after the last.
- **Once per store:** each one done is recorded in `sys.upgrades`. A new store's are recorded done
  without running.
- **Failing:** one that fails stops the owner from opening. `createRuntime` throws `upgrade_failed`
  with the upgrade and its error, and nothing else ran. It runs again, as the same call, as the
  owner next starts: its Action must be safe to run again.
- **Only a shape:** when documents change shape alone (a field that holds a list now, a collection's
  name), a reshape does it, as a pure function:
  `reshapes: { "note.seen": { collection, doc, back } }`. The owner makes each one before upgrades,
  a page at a time, so it's never held whole and goes on from where it was if it's stopped. Nothing
  records it.
- **While it takes:** people wait at a page that says so, when `createRuntime` is given the
  `upgrading` that `runtimes` and `serve` give to what opens it.
- **Going back:** a release whose reshapes have `back` can be undone for the one before it to start
  on the store again, with the app stopped. `goBack(store, features)`, from `pairz/features/spaces`,
  does all of it for a store: who sees each thing, where agents work, and every reshape (`unshape`).
  It answers what fewer see now (`narrowed`). Stopped halfway, call it again. An older release
  started without it finds nothing under the names it knows: nothing is lost, so stop it and go
  back.
- **Declared:** an upgrade names an Action a feature declares, once: an unknown one, or one named
  twice, stops the runtime from starting. Let operators in (`allow: isMaintenance`) to run it again,
  or dry first.

## Models and providers

A model is `"provider/model"`, with its settings next to it.

```ts
resources: {
  provider: {
    openai: { apiKey },                       // the catalog knows its protocol and address
    deepseek: { apiKey },                     // OpenAI-compatible, at api.deepseek.com
    local: { adapter: "openai-compatible", baseURL: "http://localhost:11434/v1" },
    chatgpt: { adapter: "openai", catalog: "openai", headers: () => oauthHeaders() },
  },
  model: { cheap: { model: "openai/gpt-5.4-mini", effort: "low" } },   // aliases
  agents: {
    lead: { instructions, model: "openai/gpt-6.1-sol", effort: "low" },
    // A list is tried in order when a model fails before writing anything.
    north: { instructions, model: ["chatgpt/gpt-6.1-sol", "anthropic/claude-opus-5-5"], effort: "low" },
  },
  history: { summarizer: "cheap" },
  memory: { embedder: { model: "openai/text-embedding-3-small", dimensions: 512 }, extractor: "cheap" },
}
```

- **An agent** (`resources.agents.<name>`, chat's) has `instructions` and a `model`, the model's
  settings beside it (`effort`, `maxTokens`, `temperature`), and: `tools` (the tools it may call,
  `send_message` among them), `skills` (all unless said), `description` (for other agents deciding
  whom to message), `default` (it joins new chats and spaces; the first declared, when none does),
  `name` and `icon` (how it's shown), and `history: { maxAge }` (in ms: older messages stay out of
  its prompt, and in the chat). `in` and `like` are for agents people make (`@pairz/team`).
- **A `provider`** is an account or an endpoint: `baseURL`, `apiKey` (the provider's usual auth
  header), `headers` (added last; a function computes them per request, hearing whom the call is
  for), `adapter` (the protocol: `openai`, `openai-compatible`, `anthropic`, `gemini`, or a
  feature's own), `catalog` (whose entries its models use, `false` for none), `options`, `tags`,
  `silence` and `retry`.
- **The catalog** is a snapshot of [models.dev](https://models.dev). It fills in what a provider
  leaves out: its protocol and address, and each model's prices, limits and how its reasoning is
  controlled.
- **Settings** sit next to a model, per port: `effort`, `maxTokens` and `temperature` for language
  models, `dimensions` for embeddings, and `options` (sent as they are) for all. Settings where a
  model is used win over an alias's, and a list entry's win over its list's.
- **`effort`** is one scale for every provider: `none`, `minimal`, `low`, `medium`, `high`, `xhigh`,
  `max`. A level a model doesn't take stops the runtime from starting.
- **Checked at start:** chat checks every agent's model, history its summarizer, memory its embedder
  and extractor, so a missing provider or a wrong effort fails `createRuntime`, not a turn.
- **How a call stopped:** every adapter says it, in one set of words (a `stop` chunk: `end`,
  `length` at its output limit, `refusal`), on `llm.generate`'s answer (`stop`), on its use
  (`tags.stop`, when it isn't `end`) and, for `length`, on the process's log. A model that stops at
  its limit with nothing written, having spent it thinking, is asked again with what it thought (its
  state, as a next step sends it; Gemini's thought summaries when it signed nothing) and one line
  telling it to answer; still nothing, once more an effort lower (the catalog's levels: not when its
  effort is unset, or the lowest); still nothing, it fails `out_of_room`, and the list's next model
  answers. Each of those calls is metered as any. An agent whose models all run out of room says so
  in its chat, as a failed answer. So does one whose model wrote nothing without saying it was done;
  one that stopped by itself (`end`) had nothing to say, which is no failure
  ([what comes back](guides/agents.md#what-agents-send-each-other-comes-back-once)).
- **People's plans first:** a provider with `harness` is a person's plan that runs other providers'
  models (`claude-plan`, `chatgpt`): `harness: { order, serves, plan }`, where `serves` maps API ids
  (`"anthropic/claude-opus-5-5"`, or every one of a provider's, `"anthropic/*"`) to its own names
  (`"*"`: the same). A list given `harnesses` (a person's plans, in their order) runs each model on
  those that serve it, then on its own provider, model by model:
  `{ model: [opus, sol], harnesses:
  ["chatgpt"] }` tries Anthropic's API, then `chatgpt/…sol`,
  then OpenAI's. With `plansFirst: true`, every model on their plans before any API (`chatgpt/…sol`,
  then the Anthropic and OpenAI APIs), and `planFallbacks` (models tried after the list on plans
  only, never on an API) before the APIs. An entry naming a plan stands for its model on plans only.
  `models.check` answers what a list would try, in order. The tiers feature gives each turn's chain
  its person's plans: see
  [Agents on people's own plans](guides/agents-on-peoples-plans.md#a-tiers-models-on-peoples-plans).

Action inputs name models and never carry keys, because inputs are recorded. A feature adds an
adapter under `adapters.llm`, `adapters.embeddings`, `adapters.transcription` or `adapters.image`,
named by the protocol it speaks. The [models page](reference/features/models.md) lists its Actions.

## Tests

Every edge of an app is a port a test replaces, and the app under test is the one that ships:

- **The store:** `memoryStore()`, a new one for each test.
- **The model:** an LLM adapter is an object with `generate(request)`, which yields chunks
  (`{ type: "text", text }`, `{ type: "tool_call", call: { id, name, input } }`). Add one under
  `adapters.llm`, name it in a `provider` (`{ script: { adapter: "script" } }`), and point the
  agent's alias at it (`model: { north: "script/north" }`): a later feature patches that one entry.
  Offline, the models feature's own `"fake/echo"` answers, and `"hash/words"` embeds.
- **The clock:** `createRuntime({ clock: manualClock(start) })` moves only when the test says
  (`advance(ms)`, `set(time)`). `runtime.idle()` waits for Processors and due timers. It moves
  timers alone: to pin today, mock `Date` too ([what the clock moves](#schedules)).
- **Outside services:** `createRuntime({ fetch })` is what `ctx.fetch` calls (web tools, email,
  payments). The models feature calls its provider with the platform's own `fetch`, so a fake
  provider is a local server (`serve`) at the provider's `baseURL`.
- **Mail:** `captureEmail()`, from `pairz/features/email`, as the `email` adapter: its `messages`
  are what was sent ([the capture adapter](reference/features/email.md)). In development,
  `resources.email.capture.directory` keeps each message as an `.eml` file.
- **HTTP:** `runtime.fetch(new Request("http://localhost/…"))` answers routes, the REST API and MCP
  with no port.
- **End to end:** `testClient(url, { features? })` drives the running app as its web page does, with
  the page's own code and no browser: `signIn({ identifier, password })` (or `{ email, password }`,
  or `{ name }` for dev sign-in), `call`, `query`, `observe(view)` with `until(test)`, `db`,
  `fetch`, `signOut` and `close`. Serve the app with `createRuntime({ testMode: true })`: it answers
  this machine alone (403 otherwise; `listen` and `serve` refuse any address but loopback; it
  doesn't start with a public `links` origin), and lifts sign-in's tries, tickets a minute and
  browsers at once, so a suite signs in as often as it runs. It trusts loopback: never turn it on
  where a proxy or a forwarder on the machine passes outside traffic to the app
  ([end to end](guides/the-compiler.md#end-to-end-the-app-as-its-page-drives-it)).
- **Who calls:** `testWho` believes the `x-test-actor` header, `ticketFor(runtime, actor)` gives an
  in-process client its ticket, and `openTo(actor, features)` lists what a kind of caller is let
  into. Test what callers may not do as well as what they may: call as someone else, and expect the
  refusal.
- **The declarations:** `describe(feature)`'s `listing.problems` (from `pairz/describe`) and
  `boundaries` (from `pairz/testing`) hold the app's own features to their declarations and imports,
  a test each.

`pairz/testing` runs one suite on Deno, Node and Bun: `test`, `tempDir`, `serve`, `spawn`,
`testClient`. [Its tests, offline](guides/the-compiler.md#its-tests-offline) has a whole kit on
these fakes (`tests/kit.ts`), and a feature's tests on it.

```ts
import type { LlmAdapter, LlmRequest } from "pairz/features/models/contract";

/** A model that plays its moves in order, one per call, and keeps what each call sent it. */
export function scripted(moves: (string | { tool: string; input?: Record<string, unknown> })[]) {
  const sent: LlmRequest[] = [];
  const adapter: LlmAdapter = {
    async *generate(request) {
      sent.push(request);
      const move = moves.shift();
      if (move === undefined) throw new Error(`No move for call ${sent.length}.`);
      if (typeof move === "string") yield { type: "text", text: move };
      else {yield {
          type: "tool_call",
          call: { id: `c${sent.length}`, name: move.tool, input: move.input ?? {} },
        };}
    },
  };
  return { adapter, sent };
}
```

[Build Compass](build-compass/part-1-one-app-for-people-and-for-ai/01-start-compass.md#the-tests)
builds a whole kit on them, which later chapters extend.

## Table exports, PDF images and barcodes

These are the web toolkit's, and [its guide](guides/the-web-toolkit.md) is their home: each option,
limit and example is there. The functions that make files (`exportFile`, `exportTableFile`,
`tableSheet`, `documentPdf`, `drawDocumentPdf`, `pdfImage`, `barcodeBars`, `barcodePng`, `code128`,
`code39`, `ean8`, `ean13`, `eanDigits`) are also in `pairz/web/export`, with no React, so an Action
makes the same file as a screen.

- A table's files, totals and formats (`DataTable`'s `exports`, `exportChoices`, `exportName`,
  `exportAll`, `footerRows`, `formats`, `tableExportOptions`; `TableExportFormats`,
  `TableExportFormat`, `TableExportOptions`, `exportFile`, `exportTableFile`, `tableSheet`,
  `downloadTableFile`) → [Exporting a table](guides/the-web-toolkit.md#exporting-a-table).
- Controls beside the table's own (`toolbarContent`, `toolbar={false}`, `showSinglePageSize`) →
  [A toolbar of your own](guides/the-web-toolkit.md#a-toolbar-of-your-own).
- A table as a PDF (`TablePdfOptions`, in `tableExportOptions.pdf` or `exportTableFile("pdf", …)`) →
  [Printing a table](guides/the-web-toolkit.md#printing-a-table).
- A document drawn as a PDF (`documentPdf`, `drawDocumentPdf`) →
  [PDFs on a server](guides/the-web-toolkit.md#pdfs-on-a-server).
- Barcodes and logos (`Barcode`, `ProductBarcode`, `barcodeBars`, `barcodePng`, the encoders,
  `pdfImage`) → [Barcodes](guides/the-web-toolkit.md#barcodes),
  [Images and barcodes in a document](guides/the-web-toolkit.md#images-and-barcodes-in-a-document).

## The web's look and words

- **The theme and the toolkit:** an app rebrands with a `theme` resource
  (`{ radius, font, logo, tokens, light, dark }`), and its front ends compose the toolkit's pieces
  (`Button`, `DataTable`, `Dialog`, `Stack`…) and write no CSS. The web toolkit guide is their home:
  [theming without CSS](guides/the-web-toolkit.md#theming-without-css) has the theme and its tokens,
  and [the guide](guides/the-web-toolkit.md) every piece and every token's default
  ([an app's own components](guides/a-business-apps-screens.md#shared-ui-an-apps-own-components)
  live in `lib/`).
- **Words:** every word the web front ends show is English by key (`chat.send`), and an app changes
  any with a `words` resource. The keys and their English are in
  [WORDS.md](https://github.com/pairzhq/pairz/blob/main/hosts/web/WORDS.md). Blanks are `{name}`.
  Plurals are an object by the language's plural categories, chosen by `{count}`. Dates, numbers and
  currency follow the page's language, `page: { lang: "pt-BR" }`.
- **Brazilian Portuguese** comes in the box: `ptBR` from `pairz/web/pt-br`, first among the page's
  features (`web({ features: [ptBR, webShell, …] })`), says every one of those words and the sign-in
  page's. The app's own features after it still have the last word.
- **Your own front end** says its words the same way: `const say = defineWords("acme", { … })`, then
  `say("key", { name })`.

[Serving on the web](guides/serving-on-the-web.md) shows the page, its theme and the sign-in page's
words.

## Features

Each feature's page is read from the feature itself: what it keeps, who may call each Action, where
it shows, what it needs, and what it builds on. [The index](reference/features.md) lists them all,
and `reference/features.json` has the same as data.

- **Models:** [`models`](reference/features/models.md).
- **Agents:** [`chat`](reference/features/chat.md) ([web](reference/features/chat-web.md),
  [terminal](reference/features/chat-terminal.md)), [`history`](reference/features/history.md),
  [`memory`](reference/features/memory.md) ([web](reference/features/memory-web.md),
  [terminal](reference/features/memory-terminal.md)) with
  [`memoryExtraction`](reference/features/memory-extraction.md),
  [`skills`](reference/features/skills.md) ([web](reference/features/skills-web.md)),
  [`routines`](reference/features/routines.md) ([web](reference/features/routines-web.md)),
  [`openapi`](reference/features/openapi.md), [`webTools`](reference/features/webTools.md),
  [`mcpClient`](reference/features/mcpClient.md). A space's chats as channels:
  [`chatChannels`](reference/features/chat-channels.md)
  ([Brazilian Portuguese](reference/features/chat-channels-pt-br.md)).
- **Access:** [`spaces`](reference/features/spaces.md) ([web](reference/features/spaces-web.md),
  [terminal](reference/features/spaces-terminal.md)), [`identity`](reference/features/identity.md),
  [`contacts`](reference/features/contacts.md) ([web](reference/features/contacts-web.md)),
  [`googleSignIn`](reference/features/google-sign-in.md),
  [`emailSignIn`](reference/features/email-sign-in.md), [`email`](reference/features/email.md),
  [`passwordSignIn`](reference/features/password-sign-in.md),
  [`devSignIn`](reference/features/dev-sign-in.md), [`accounts`](reference/features/accounts.md)
  ([web](reference/features/accounts-web.md)).
- **Computers:** [`computers`](reference/features/computers.md)
  ([web](reference/features/computers-web.md),
  [terminal](reference/features/computers-terminal.md)).
- **Billing:** [`usage`](reference/features/usage.md) ([web](reference/features/usage-web.md),
  [terminal](reference/features/usage-terminal.md)).
- **The doors:** [`webPage`](reference/features/web-page.md),
  [`webShell`](reference/features/web-shell.md), [`webLines`](reference/features/web-lines.md),
  [`terminal`](reference/features/terminal.md),
  [`terminalShell`](reference/features/terminal-shell.md), [`api`](reference/features/api.md)
  ([web](reference/features/api-web.md)), [`mcp`](reference/features/mcp.md),
  [`whatsapp`](reference/features/whatsapp.md) ([web](reference/features/whatsapp-web.md)),
  [`voice`](reference/features/voice.md), [`push`](reference/features/push.md)
  ([web](reference/features/push-web.md)), [`maintenance`](reference/features/maintenance.md).

From the [product packages](#product-packages):

- **`@pairz/work`:** [`workflows`](reference/features/workflows.md)
  ([web](reference/features/workflows-web.md)), [`documents`](reference/features/documents.md)
  ([web](reference/features/documents-web.md)).
- **`@pairz/team`:** [`team`](reference/features/team.md) ([web](reference/features/team-web.md)),
  [`tiers`](reference/features/tiers.md) ([web](reference/features/tiers-web.md)).
- **`@pairz/plugins`:** [`plugins`](reference/features/plugins.md)
  ([web](reference/features/plugins-web.md)); the format is in [plugins](guides/plugins.md).
- **`@pairz/directory`:** [`directory`](reference/features/directory.md)
  ([web](reference/features/directory-web.md)) and what each org gets of it,
  [`directoryMember`](reference/features/directory-member.md).
- **`@pairz/billing`:** [`credits`](reference/features/credits.md)
  ([web](reference/features/credits-web.md)), [`stripe`](reference/features/stripe.md),
  [`stripeWebhook`](reference/features/stripe-webhook.md),
  [`stripePayouts`](reference/features/stripe-payouts.md).

[Installing a computer](guides/installing-a-computer.md) covers what an app serves for computers.

## Find it, by job

What an app needs, a line each: the job, the API that does it, and the page that has it. GS is
[Getting Started](getting-started.md), a salon's bookings in 10 chapters.

**Starting and checking an app**

- Start a checked TypeScript app → `pairz init [dir]` →
  [Start an app](guides/the-compiler.md#start-an-app).
- Assemble features from declarations → `pairz gen` →
  [The files and their names](guides/the-compiler.md#the-files-and-their-names).
- Declare what the browser reads besides Views (`tabs`, `suggestions`, `welcome`) → `resources/web/`
  →
  [What the browser reads besides Views](guides/the-compiler.md#what-the-browser-reads-besides-views).
- Load only one host's declarations → `#pairz/features/<name>/web.ts` →
  [Load a feature](guides/the-compiler.md#load-a-feature).
- Catch misspelled registry names → `AppNames` → [Typed names](guides/the-compiler.md#typed-names).
- Keep generated files current → `pairz gen --watch` →
  [Watch and check](guides/the-compiler.md#watch-and-check).
- Check generated files in CI → `pairz gen --check` →
  [Watch and check](guides/the-compiler.md#watch-and-check).
- Review what a change did to who may do what → `SURFACE.md`'s diff →
  [Reviewing a change: the surface first](guides/the-compiler.md#reviewing-a-change-the-surface-first).
- Keep business writes on the record → `pairz gen --check`, a reason by `record: false` →
  [Writes off the record](guides/the-compiler.md#writes-off-the-record).
- Take over a feature's assembly → `pairz gen --eject [feature]` →
  [Mix generated and hand-written features](guides/the-compiler.md#mix-generated-and-hand-written-features).
- Validate an Action's annotated input → `defineAction({ run })`, `pairz gen` →
  [An Action's input from its type](guides/the-compiler.md#an-actions-input-from-its-type).
- Validate collection writes from a document type → `defineCollection<Order>({ indexes, queries })`
  → [A collection from its type](guides/the-compiler.md#a-collection-from-its-type).
- Read a typed document by collection name → `ctx.db.collection("order")` →
  [Collections](#collections).
- Test without an API key → a scripted `LlmAdapter`, `memoryStore` →
  [Its tests, offline](guides/the-compiler.md#its-tests-offline).
- Drive the running app in end-to-end tests, as its page does, with no browser → `testClient`,
  `createRuntime({ testMode: true })` →
  [End to end](guides/the-compiler.md#end-to-end-the-app-as-its-page-drives-it).

**Actions, access and mail**

- Call an Action that takes nothing → `defineAction({ run })` →
  [Actions with no parameters](#actions-with-no-parameters).
- Type an Action's parameters from its fields → `defineAction({ input, run })` →
  [A grant and a transaction for the whole Action](#a-grant-and-a-transaction-for-the-whole-action).
- Share caller rules across a feature → `defineFeature({ defaults: { allow } })` →
  [One permission check for Actions and queries](#one-permission-check-for-actions-and-queries).
- Check a person's permission before an Action runs → `async allow(actor, input, ctx)` →
  [One permission check for Actions and queries](#one-permission-check-for-actions-and-queries).
- Record writes under a named grant → `defineAction({ as: "inventory-adjust" })` →
  [A grant and a transaction for the whole Action](#a-grant-and-a-transaction-for-the-whole-action).
- Run an Action in one transaction → `defineAction({ transaction: true })` →
  [A grant and a transaction for the whole Action](#a-grant-and-a-transaction-for-the-whole-action).
- Make the people who run a single-org app its owners → the `orgPeople` resource →
  [The org's people](#the-orgs-people).
- Import existing users, their roles and password hashes, all or nothing → `transaction: true`,
  `person.set`, `password.import`, `org.join` →
  [Importing existing users](guides/serving-on-the-web.md#importing-existing-users).
- Act on events on the app's own authority, for nobody → a Processor's `as: "order-review"` →
  [Processors](#processors).
- Add a Processor that ignores the events already logged → its `start: "now"` →
  [Processors](#processors).
- Test mail without sending it → `captureEmail()` →
  [Mail in tests: the capture adapter](reference/features/email.md#mail-in-tests-the-capture-adapter).
- Open development mail as files → `resources.email.capture.directory` →
  [Mail in tests: the capture adapter](reference/features/email.md#mail-in-tests-the-capture-adapter).
- Send a receipt or build its MIME source → `email.send`, `mime(message, from)` →
  [Mail in tests: the capture adapter](reference/features/email.md#mail-in-tests-the-capture-adapter).
- Limit reads and writes at the data → `resources.shared`, `guard`, `byCollection` →
  [Rules: `guard` and `labels`](#rules-guard-and-labels).
- Group several writes inside an Action → `ctx.transaction`, `tx.call` →
  [A grant and a transaction for the whole Action](#a-grant-and-a-transaction-for-the-whole-action).
- Make nested calls safe to retry → `ctx.call`, `ctx.retry`, `ctx.branch(key)` →
  [Nested calls and retries](#nested-calls-and-retries).
- Read a named query as its caller → `collection.query`, `runtime.query` →
  [Collections](#collections).
- Do something after a write commits (a count, a message, a call outside) → a Processor's `on`,
  `where` → [Processors](#processors).
- Run an Action at a time, by cron or every so long → `schedules`, `ctx.schedule` →
  [Schedules](#schedules).
- Hear the record live, or keep a View live → `runtime.subscribe`, `runtime.observe` →
  [The runtime](#the-runtime).

**Agents and models**

- Give an agent instructions, a model and tools → `resources.agents` (the `Agent` type) →
  [An agent's settings](guides/agents.md#an-agents-settings).
- Set a provider's key and the model aliases agents name, with models to fall back on →
  `resources.provider`, `resources.model`, a list in `model` →
  [Models and providers](#models-and-providers).
- Offer an Action as a tool, with its description and input → `tools: { name: { action } }` →
  [Its tools](guides/agents.md#its-tools).
- Write a tool in code, and know where it runs, for whom and in which chat → `tool()`, `ToolContext`
  (`in`, `thread`, `agent`, `callId`, `ask`) → [Its tools](guides/agents.md#its-tools).
- Say what a model reads after a call → a `tool:<name>` View →
  [What a model reads of a call](guides/agents.md#what-a-model-reads-of-a-call).
- Add to agents' prompts (a charter, today's date) → the `context` resource, `context:<name>` Views
  → [Contexts](guides/agents.md#contexts).
- Read the exact prompt an agent is sent, in a test → `thread.prompt` →
  [Reading the prompt](guides/agents.md#reading-the-prompt).
- Summarize long chats, and remember across them → `history`, `memory`, `memoryExtraction` →
  [history](reference/features/history.md), [memory](reference/features/memory.md).
- Give agents know-how, or run them on a schedule → `skills`, `routines` →
  [skills](reference/features/skills.md), [routines](reference/features/routines.md).
- Turn an API's spec into tools, read the web, or use an outside MCP server's tools → `openapi`,
  `webTools`, `mcpClient` → [openapi](reference/features/openapi.md),
  [webTools](reference/features/webTools.md), [mcpClient](reference/features/mcpClient.md).

**Chats**

- Archive a chat, for everyone who sees it → `chat.archive { thread, archived: true }` →
  [Archiving a chat](guides/chats.md#archiving-a-chat).
- Restore an archived chat → `chat.archive { thread, archived: false }`, or a new message →
  [Restoring a chat](guides/chats.md#restoring-a-chat).
- List archived chats → `thread.recent { archived: true }` →
  [Listing archived chats](guides/chats.md#listing-archived-chats).
- Send a file or a voice message → `chat.attach`, then `chat.send { files }` →
  [Files and voice messages](guides/chats.md#files-and-voice-messages).

**Ways in**

- Serve the app on Deno, Node, Bun or Workers → `runtime.fetch`, `webPage`, `listen`; on Workers
  `unitObject`, `unitWorker` (`pairz/workers`) → [Serving on the web](guides/serving-on-the-web.md).
- Add a route or a webhook, and say who its request is → `routes`, `who` →
  [Routes](guides/serving-on-the-web.md#routes).
- Sign people in with Google, an email, or a username and password → `googleSignIn`, `emailSignIn`,
  `passwordSignIn` → [Signing in](guides/serving-on-the-web.md#signing-in).
- Set or read a cookie in a route → the route's `cookies` →
  [Cookies](guides/serving-on-the-web.md#cookies).
- An app of routes alone, with no page → `runtime.fetch` →
  [Apps without a page](guides/serving-on-the-web.md#apps-without-a-page).
- Open the app's tools to ChatGPT, Claude and any MCP client (each caller a contact: no sign-in, and
  a developer key doesn't make one a person) → `mcp`, `resources.mcp` →
  [mcp](reference/features/mcp.md),
  [GS 5](getting-started/05-chatgpt-claude-and-gemini-over-mcp.md).
- A read-only MCP server anyone may call → `resources.mcp` with `public: true` →
  [A public MCP server](guides/public-mcp-server.md).
- Draw a web View inside ChatGPT and Claude → `pairz/web/widget` →
  [GS 7](getting-started/07-a-widget-in-the-assistant.md).
- A chat with the app's agents on a public site → `webLines` → [Visitors](guides/visitors.md).
- WhatsApp and phone calls → `whatsapp`, `voice` → [whatsapp](reference/features/whatsapp.md),
  [voice](reference/features/voice.md).
- Call the app from a script or another service → `connect`, `/api/` →
  [The endpoints](guides/rest-and-the-client.md#the-endpoints),
  [The client](guides/rest-and-the-client.md#the-client).
- Describe the app's API to a tool that reads OpenAPI → `GET /api/openapi.json` →
  [The OpenAPI document](guides/rest-and-the-client.md#the-openapi-document).
- Give people developer keys, scoped to one space → `api`, `api_key.create` →
  [Keys](guides/rest-and-the-client.md#keys),
  [What a key can't call](guides/rest-and-the-client.md#what-a-key-cant-call).
- Say what a refusal is over HTTP → `failure(code, message, { public: true })` →
  [Errors](guides/rest-and-the-client.md#errors).
- Notify people's devices when something waits on them → `push` →
  [push](reference/features/push.md).

**Screens and dates**

- UI components several screens or features share → `lib/web/` (the feature's, or the app's) →
  [Shared UI: an app's own components](guides/a-business-apps-screens.md#shared-ui-an-apps-own-components).
- Change the app's look without CSS → the `theme` resource (`light`, `dark`, `tokens`) →
  [Theming without CSS](guides/the-web-toolkit.md#theming-without-css).
- Lay out a screen, or a whole-window page such as sign-in → `Page`, `Stack`, `Grid`, `Screen` →
  [Laying out a screen](guides/the-web-toolkit.md#laying-out-a-screen).
- Tabs, menus, drawers, notices and empty states → `Tabs`, `Menu`, `Drawer`, `Notice`, `EmptyState`
  → [More pieces](guides/the-web-toolkit.md#more-pieces).
- Say a save worked, or show an app's own icon → `toast`, `Toasts`; `Icon` →
  [Bars, tiles and toasts](guides/the-web-toolkit.md#bars-tiles-and-toasts),
  [Icons](guides/the-web-toolkit.md#icons).
- A page a route serves before sign-in → `routePage` (`pairz/web/server`) →
  [A route's own page](guides/the-web-toolkit.md#a-routes-own-page).
- The app's own frame: a home of tiles, an app bar → `web.shell`, `TopBar`, `AppBar`, `TileGrid` →
  [The frame and its home](guides/a-business-apps-screens.md#the-frame-and-its-home).
- A list with search, filters and paging kept in the address → `DataTable`, `tableAddress` →
  [A list](guides/a-business-apps-screens.md#a-list-search-filters-paging-and-exports).
- Add or edit a record in a dialog at its own address → `dialog:<name>`, `RecordDialog`, `go(back)`
  → [A form in a dialog](guides/a-business-apps-screens.md#a-form-in-a-dialog).
- Show another feature's View inside a View → `ctx.show`, `LazyView` →
  [A View inside a View](guides/a-business-apps-screens.md#a-view-inside-a-view).
- Upload a picture through an Action → `FileInput`, a `data:` address, the Action's `private` →
  [Files and pictures](guides/a-business-apps-screens.md#files-and-pictures).
- Staff sign-in in the app's look → `passwordSignIn`, `signInPage` →
  [Sign-in](guides/a-business-apps-screens.md#sign-in).
- Keyboard shortcuts on a screen → `useShortcuts`, `shortcutLabel` →
  [Keyboard shortcuts](guides/a-business-apps-screens.md#keyboard-shortcuts).
- A piece the toolkit lacks → compose, then report the gap →
  [When the toolkit lacks something](guides/a-business-apps-screens.md#when-the-toolkit-lacks-something).
- Build a form with labelled inputs → `Form`, `Field`, `Input` →
  [Forms](guides/the-web-toolkit.md#forms).
- Ask before deleting → `useConfirm`, `ConfirmDialog` →
  [Confirming an action](guides/the-web-toolkit.md#confirming-an-action).
- Add or edit a record in a dialog with field errors → `RecordDialog`, `RecordChange` →
  [A record in a dialog](guides/the-web-toolkit.md#a-record-in-a-dialog).
- Show a server's refused field under its input → `form.error(name)`, `refusedField` →
  [Showing a refused field](guides/the-web-toolkit.md#showing-a-refused-field).
- Search, sort and page a list → `DataTable`, `tableAddress`, `tableQuery` →
  [Tables and their files](guides/the-web-toolkit.md#tables-and-their-files).
- Choose a day, time or range → `DatePicker`, `DateTimePicker`, `DateRangePicker` →
  [Dates](guides/the-web-toolkit.md#dates).
- Filter a report by a date range to the second → `DateRangePicker seconds` →
  [Date ranges with seconds](guides/the-web-toolkit.md#date-ranges-with-seconds).
- Read and check a typed or pasted date-time → `parseDayTime`, `patternProblem`, `dayTimePattern` →
  [Reading typed dates and times](guides/the-web-toolkit.md#reading-typed-dates-and-times).
- Turn a local wall-clock time into an instant in a time zone → `dateOfDayTime` →
  [Reading typed dates and times](guides/the-web-toolkit.md#reading-typed-dates-and-times).
- Save from a View handler → `ctx.db.collection(name).insertOne/updateOne/deleteOne` →
  [The rules every screen keeps](guides/a-business-apps-screens.md#the-rules-every-screen-keeps).

**Files, exports and paper**

- Export a table to CSV/JSON/SQL/PDF with totals → `DataTable tableExportOptions/formats/footerRows`
  → [Exporting a table](guides/the-web-toolkit.md#exporting-a-table).
- Share a custom file format across screens → `TableExportFormats`, `TableExportFormat` →
  [Exporting a table](guides/the-web-toolkit.md#exporting-a-table).
- Choose the order and labels of available formats → `exportChoices` →
  [Exporting a table](guides/the-web-toolkit.md#exporting-a-table).
- Project rows and totals by column key → `tableSheet`, `TableExportSheet`, `ExportCell` →
  [Exporting a table](guides/the-web-toolkit.md#exporting-a-table).
- Make an attachment or download a table → `exportTableFile`, `downloadTableFile`,
  `TableExportOptions` → [Exporting a table](guides/the-web-toolkit.md#exporting-a-table).
- Choose a CSV dialect or SQL target → `csv` (`quote`, `delimiter`, `lineEnding`, `finalNewline`,
  `header`), `values`, `tableName` →
  [Exporting a table](guides/the-web-toolkit.md#exporting-a-table).
- Put New or Print beside the table controls → `DataTable toolbarContent` →
  [A toolbar of your own](guides/the-web-toolkit.md#a-toolbar-of-your-own).
- Show a page-size menu with one choice → `DataTable/Pagination showSinglePageSize` →
  [A toolbar of your own](guides/the-web-toolkit.md#a-toolbar-of-your-own).
- Print or email a table with aligned totals and a logo → `TablePdfOptions` (`size`, `columns`,
  `titleLines`, `subtitle`, `headerImage`) →
  [Printing a table](guides/the-web-toolkit.md#printing-a-table).
- Place a transparent PNG or a JPEG on an invoice → `pdfImage`, `PdfImage`, `drawDocumentPdf` →
  [Images and barcodes in a document](guides/the-web-toolkit.md#images-and-barcodes-in-a-document).
- Print a barcode on paper or screen → `drawDocumentPdf`, `ProductBarcode`, `barcodeBars`,
  `BarcodeOptions` →
  [Images and barcodes in a document](guides/the-web-toolkit.md#images-and-barcodes-in-a-document).
- Make a barcode PNG for a product label or email → `barcodePng` →
  [Images and barcodes in a document](guides/the-web-toolkit.md#images-and-barcodes-in-a-document).
- Encode a retail symbol or a Code 39 shelf label → `ean8`, `ean13`, `code39` (`format`, `check`) →
  [Images and barcodes in a document](guides/the-web-toolkit.md#images-and-barcodes-in-a-document).
- Compute or verify a product's EAN check digit → `eanDigits` →
  [Images and barcodes in a document](guides/the-web-toolkit.md#images-and-barcodes-in-a-document).
- Print a screen → `NoPrint`, `PrintOnly` → [Printing](guides/the-web-toolkit.md#printing).
- Build a PDF on the server → `documentPdf` from `pairz/web/export` →
  [PDFs on a server](guides/the-web-toolkit.md#pdfs-on-a-server).
- Read a file without loading it in a list → `projection`, `runtime.bytes` →
  [Pictures in a list](guides/a-business-apps-screens.md#pictures-in-a-list).

**Computers and plans**

- Let people install the computer program from the app → `computerDownloads` →
  [Installing a computer](guides/installing-a-computer.md).
- Ask a person before an agent runs a command → the approvals →
  [Permissions](guides/agents-on-peoples-plans.md#permissions-one-approval-system).
- What happens when a person's plan hits its limit →
  [A plan at its limit](guides/agents-on-peoples-plans.md#a-plan-at-its-limit).
- Run a tier's models on each person's plans → `harness` on a provider, `modelChoice.harnesses`,
  `connectedPlans` →
  [A tier's models on people's plans](guides/agents-on-peoples-plans.md#a-tiers-models-on-peoples-plans).
- Use members' subscriptions whenever possible, with a tier's fallbacks on them →
  `tiers.plansFirst`, a tier's `fallbacks` →
  [Subscriptions whenever possible](guides/agents-on-peoples-plans.md#subscriptions-whenever-possible).
- Run a model a plan names its own way (Cursor's) → `serves` (`CURSOR_NAMES`) →
  [Cursor's names for models](guides/agents-on-peoples-plans.md#cursors-names-for-models).
- Offer a tier's models by how each is paid for → `models.offered` with `plans`, `model.pick`'s
  `plans` → [Choosing a tier's models](guides/agents-on-peoples-plans.md#choosing-a-tiers-models).
- See what a chain would try for someone → `models.check` with `harnesses` →
  [A tier's models on people's plans](guides/agents-on-peoples-plans.md#a-tiers-models-on-peoples-plans).
- Run agents on a person's Grok plan → `grok-plan`, engine `grok` →
  [The providers](guides/agents-on-peoples-plans.md#the-providers).
- Run agents on a person's Cursor plan → `cursor-plan`, engine `cursor` (Cursor's SDK, with Node) →
  [The providers](guides/agents-on-peoples-plans.md#the-providers).
- Connect a person's plans without a terminal → the connect flow, `/accounts?connect=<plan>` →
  [Connecting plans: one flow](guides/agents-on-peoples-plans.md#connecting-plans-one-flow).
- Ready a computer for plans (woken, updated, checked) → `computer.prepare` →
  [Readying a computer](guides/agents-on-peoples-plans.md#readying-a-computer).
- Install a missing plan CLI, then sign in → `computer.engine.login` (`install: true`) →
  [A missing CLI](guides/agents-on-peoples-plans.md#a-missing-cli).
- Check that a person's plan answers → `llm.test` →
  [A test, on the plan](guides/agents-on-peoples-plans.md#a-test-on-the-plan).
- Show a person's plans, what each pays for → Your AI, `accountSections` (`plans: true`),
  `planList`, `models.plans` → [Your AI](guides/agents-on-peoples-plans.md#your-ai).
- Show a person's computers → `computer.space`, in their Personal space →
  [Your computers](guides/agents-on-peoples-plans.md#your-computers).
- Ask about plans in the app's welcome → `computer.plans.welcome` →
  [Your AI](guides/agents-on-peoples-plans.md#your-ai).
- Sign a plan out on one computer → `computer.engine.logout` →
  [Signing out](guides/agents-on-peoples-plans.md#signing-out).
- Share a computer signed in to a plan → `computer.share` (`plan_signed_in`) →
  [Signing out](guides/agents-on-peoples-plans.md#signing-out).
- Keep a cloud computer's installed CLIs across sleep → `startPool` (its home: `<disk>/home`) →
  [What a cloud computer keeps](guides/agents-on-peoples-plans.md#what-a-cloud-computer-keeps).
- Keep cloud computers on the app's release → `offerUpdate` (a pool's `ready`) →
  [What a cloud computer keeps](guides/agents-on-peoples-plans.md#what-a-cloud-computer-keeps).
- Say a plan's computer is waking, and how long → `computerWake.estimate`, the `waking` chunk →
  [Waking a computer](guides/agents-on-peoples-plans.md#waking-a-computer).
- Price a tier at what the person would run → `TierShown.yours`, `ModelShown.plan` →
  [What a plan costs](guides/agents-on-peoples-plans.md#what-a-plan-costs).
- Show what a cloud computer costs → `computer.cost`, `computerWake.prices` →
  [What a plan costs](guides/agents-on-peoples-plans.md#what-a-plan-costs).

**Running it**

- Keep the data in SQLite, PostgreSQL or a Durable Object → `sqliteStore`, `postgresStore`,
  `durableStore` → [Stores](operations/stores.md).
- Keep files and large values in files or a bucket → `fileBlobs`, `httpBlobs`, `gcsBlobs`, `r2Blobs`
  → [Blobs](operations/stores.md#blobs).
- Keep calls' input and result on the record only so long → an Action's `retain`,
  `createRuntime({ retain })` →
  [How long they stay](operations/stores.md#how-long-a-calls-input-and-result-stay).
- Run one instance per store, and deploy without losing requests → `runtime.lost`, `serve` →
  [One instance per store](architecture/topology.md#one-instance-per-store).
- Serve many stores behind one address, a unit each (a project, a shop) →
  `runtimes(open, { unitOf })`, `atPath`, `byHost`, `byCookie` →
  [Many stores](guides/many-stores.md#the-router).
- Serve many orgs behind one address → `directory` (`@pairz/directory`), `runtimes` →
  [Many orgs](guides/many-orgs.md#the-code).
- Take Pairz into an app you already have: calls in the process, its own server, its sign-in →
  `units.get(id).call`, `toNode`, `toBun`, `vouch` → [Pairz inside an app](guides/inside-an-app.md).
- Build the page's code ahead (Workers) → `pairz bundle browser.tsx --out dist/page.json` →
  [On Cloudflare Workers](guides/serving-on-the-web.md#on-cloudflare-workers).
- Run SQL against a live app → `maintenance` → [Maintenance](operations/maintenance.md).
- Send metrics to a collector → `pairz/exporters` → [Metrics](operations/metrics.md).
- Fit a container of 512 MiB → [Memory](operations/memory.md).
- Meter model use, and charge for it → `usage`; `credits`, `stripe` (`@pairz/billing`) →
  [usage](reference/features/usage.md), [credits](reference/features/credits.md).

**Learning by building**

- A feature: [GS 1](getting-started/01-one-booking.md). People, contacts, spaces, the rules:
  [GS 2](getting-started/02-who-sees-what.md). The web:
  [GS 3](getting-started/03-its-own-web-page.md). An agent and its tools:
  [GS 4](getting-started/04-its-own-agent.md). MCP:
  [GS 5](getting-started/05-chatgpt-claude-and-gemini-over-mcp.md). One test, every way in:
  [GS 6](getting-started/06-the-same-bookings-every-way-in.md). Widgets:
  [GS 7](getting-started/07-a-widget-in-the-assistant.md). A site's chat:
  [GS 8](getting-started/08-a-chat-on-your-site.md). WhatsApp:
  [GS 9](getting-started/09-whatsapp.md). Shipping (SQLite, PostgreSQL, sign-in by email):
  [GS 10](getting-started/10-shipping-the-salon.md).
- A whole feature and its tests:
  [a feature, end to end](guides/the-compiler.md#a-feature-end-to-end).
- A container of 512 MiB or less (Deno 2.9+, `--max-semi-space-size=2`, SQLite's cache, each feature
  from its own entry point): [memory](operations/memory.md).
- How Processors run: [the architecture's events](architecture/events.md#processors). Another
  feature's work in a transaction:
  [the owner](architecture/the-owner.md#another-features-work-in-a-transaction). How it all runs:
  [the architecture](architecture.md).
