<!-- Made by scripts/digest.ts from the code: run it again rather than edit this page. -->

# Every export

Each export of each entry point, with its whole signature and doc, read from the code. Not for
reading whole: `pairz docs <name>` prints one, and `docs/digest.md` lists them all.

## `pairz`

### Accumulator

```ts
import type { Accumulator } from "pairz";
type Accumulator = { $sum: Expr } | { $count: Record<string, never> } | { $avg: Expr } | { $min: Expr } | { $max: Expr }
```

### ActionDef

```ts
import type { ActionDef } from "pairz";
type ActionDef = {
  /** What it does, for people and tools that list Actions. */
  description?: string;
  input?: JSONSchema;
  /** Record `action.started/completed/failed` events for its calls (default true). An unrecorded one runs inline in its caller's job: no events, no commit of its own, and it may hand back anything (a stream) to a caller in the same process; queries, Views and startup checks may call it too, read-only. */
  record?: boolean;
  /** Fields its calls are recorded without, as dot paths (as a collection's `private`), in its input and its result alike: personal data (`["buyer", "passengers"]`) stays out of the log. A call's id still hashes the whole input, so a retry with the same input finds the call, and a changed one is a new call. A result that had any is kept whole apart (`sys.results`, no events), so a retry answers with all of it. */
  private?: string[];
  /** How long the record keeps what its calls were given and answered: a duration ("30d", "12h", "90m") or ms, an hour at least; `false`, for good. Without it, the app's (`createRuntime`'s `retain`), else for good. Past it, the owner's sweep drops `input` from each call's `action.started` and `result` from its `action.completed` (and a result kept whole apart), marking each `dropped: true`. The events stay, with the action, the input's hash, when, how long and any error. A call retried past it answers that it completed, with no result: keep it well over the time a retry can take. A large value (a blob) stays in the store: only the event's reference to it goes. */
  retain?: string | number | false;
  /** Safe inside another's transaction: it does only what commits with it (`db`, `graph`, `emit`, `schedule`, `unschedule`, its own `transaction`, and calls of other atomic Actions), so a transaction's `tx.call` runs it there (see `TransactionScope.call`). Called so, its `ctx.transaction` joins the one it's in, `ctx.stream`, `ctx.fetch`, `ctx.workers`, `ctx.cancel` and `ctx.queued` throw, and `ctx.disconnect` waits for the commit. Called any other way, it runs as any Action does. */
  atomic?: boolean;
  /** Run as this named system grant after checking the caller. Writes record the grant via the caller. */
  as?: string;
  /** Run in one transaction, joining the caller's when it already holds one. */
  transaction?: boolean;
  /** Who may call it: an actor's call runs only if this says yes, from outside and from code acting for them (`ctx.call` in a tool, a Processor, another Action) alike; for an agent, it must say yes for whom it works for too (`for`). Without it, it's internal: actors can't call it from outside, and code may, as whoever it acts for. Code that goes on where the actor couldn't acts as a grant of the system's (`ctx.as`). A feature's defaults.allow supplies a missing rule. The check may await reads in the caller's reach before the Action takes its grant. */
  allow?(actor: Actor, input: unknown, ctx: AllowContext): boolean | Promise<boolean>;
  run(ctx: Context, input: any): unknown;
}
```

A named operation, its admission rule and the code every caller runs.

### Actor

```ts
import type { Actor } from "pairz";
type Actor = {
  [more: string]: unknown;
  kind: string;
  id: string;
  in?: string;
  via?: Actor;
}
```

Who acts: bound once by an outside call (a person, a key, a device, a
channel), carried by everything it causes. The runtime gives it no meaning
beyond `kind` and `id`, and `in`, where the work is, which it only carries
(see actor.ts), and `via`, whose work brought it here (code acting as
someone, `ctx.as`), as they are: who came before them is the record's
(each event's `cause`), and what the rules read of it is worked out as the
actor is made (`behalf`). Features (access) give it meaning. None: the
system.

Fields Pairz sets on an actor code makes from another (`ctx.as`), never an
app: `behalf` (who works on the principal's behalf, `null` for nobody),
`principal` (in one it keeps, whose work theirs was) and `root` (the job
it was made in, a digest of that job's actor: in `ctx.actor` inside a job,
so app code that stores or returns `ctx.actor` keeps it too, which is
harmless; the record and timers never do). See actor.ts.

### Adapters

```ts
import type { Adapters } from "pairz";
type Adapters = Record<string, Record<string, unknown>>
```

Implementations of a port (llm, …) mapped by name; a later feature's replaces. Opaque to the runtime.

### AllowContext

```ts
import type { AllowContext } from "pairz";
type AllowContext = Pick<ReadContext, "db" | "actor" | "in">
```

The caller and its guarded collection reads, for a permission check before an Action or query.

### AppDocuments

```ts
import type { AppDocuments } from "pairz";
interface AppDocuments {}
```

Document types by feature and collection, contributed by generated assemblies.

### AppName

```ts
import type { AppName } from "pairz";
type AppName<K extends "actions" | "collections" | "queries" | "views"> = AppNames extends Record<K, infer N extends string> ? N : string
```

A registry name from the app's generated declaration, or any string in a hand-written app.

### AppNames

```ts
import type { AppNames } from "pairz";
interface AppNames {}
```

Registry names for this app. `pairz gen` augments this interface in pairz-env.d.ts.

### Attributes

```ts
import type { Attributes } from "pairz";
type Attributes = Record<string, string | number | boolean>
```

Metrics, in OpenTelemetry's model: counters (sums that only grow),
histograms (distributions, in buckets) and gauges (the last value), each
point keyed by its attributes. They aggregate here, in the process, and an
exporter sends what they hold every `interval` (OTLP, Prometheus: see
exporters/). Web standards only, so any runtime and host.

The runtime records its own (jobs, commits, ops, cache, processor lag), and
features add theirs with `ctx.metrics`. Without metrics configured, every
instrument does nothing.

### BUCKETS

```ts
import { BUCKETS } from "pairz";
const BUCKETS: number[]
```

OpenTelemetry's default histogram buckets (for milliseconds).

### BlobRef

```ts
import type { BlobRef } from "pairz";
type BlobRef = {
  $blob: string;
  size: number;
  type: string;
}
```

### Blobs

```ts
import type { Blobs } from "pairz";
type Blobs = {
  put(blob: { id: string; data: Uint8Array; type?: string }): Promise<void>;
  get(id: string): Promise<{ data: Uint8Array; type?: string } | null>;
}
```

Where blobs live when not in the store itself (a directory, a bucket).
Content-addressed: putting an id that exists is a no-op. An id is only ever
a blob's: refuse any other (`checkBlobId`) before it becomes a path or a name.

### BrowserLimits

```ts
import type { BrowserLimits } from "pairz";
type BrowserLimits = {
  /** Each actor's browsers (worker ids). */
  sockets?: number;
  /** Reads watched on each connection. */
  watches?: number;
  resumes?: number;
  /** Each contact's browsers, and reads watched on each connection. */
  contact?: {
    sockets?: number;
    watches?: number;
  };
  /** Contacts' connections together: from one network (as many times as it counts), one web line, all of this runtime's. */
  network?: number;
  line?: number;
  contacts?: number;
  /** Contacts' connections counted with other runtimes' on the same listener. */
  pool?: ContactsPool;
  /** Each actor's tickets a minute, from `POST /connect` (30): its tabs and reconnects together. */
  tickets?: number;
}
```

How much a browser may hold: see the module's header.

### Bytes

```ts
import type { Bytes } from "pairz";
type Bytes = {
  size: number;
  /** The bytes from `start` up to `end` (not included), as `slice` takes them. */
  read(start: number, end: number): Promise<Uint8Array>;
}
```

A large value's bytes (see `Owner.bytes`): how many, and a part of them.

### CONTACT_READ

```ts
import { CONTACT_READ } from "pairz";
const CONTACT_READ: 2048
```

The most bytes of JSON a contact's read says: its filter and options, or a query's params.

### Caller

```ts
import type { Caller } from "pairz";
type Caller = "refused" | { counted: string; exempt: boolean }
```

Who calls: refused (around the front), or what to count them by and whether they're exempt.

### CallerSettings

```ts
import type { CallerSettings } from "pairz";
type CallerSettings = {
  header: string;
  front?: string;
  hops?: number;
  /** Whether the front may sign people in (`vouch`, see site.ts): off unless said, since a front that passes clients' headers on must never make them anyone. */
  signIn?: boolean;
}
```

Where a caller's address is, when the app's front says it: the header
the front sets (`cf-connecting-ip`; `x-forwarded-for`, a list), and why
it's believed. A header anyone may send is believed only from the front:

- `front`: the front's secret, which it sends in `x-pairz-front` (the
  header the runtime trusts its front by, see site.ts). A request without it came around the
  front, straight to the app: it's refused.
- `hops`: for a list the app's own proxies append to (`x-forwarded-for`:
  Cloud Run's appends the address it saw), the entry that many from the
  end. A list header needs it: its first entries are the caller's to say.

A feature may exempt CIDR ranges of its own (a shared proxy such as OpenAI's,
every ChatGPT user's calls behind a few addresses): `callerFrom`'s `exempt`.
Callers in them aren't limited by address; the feature's other limits
still hold. An address that can't be read is
counted with every other such call, as one caller. Without settings, no
limit goes by address.

**To verify on each deployment** (a wrong setting lets callers choose
their address):
- with a Cloudflare worker as the front (`front`): that it sets
  `cf-connecting-ip` to the address Cloudflare saw, overwriting any the
  caller sent, and that it sends its secret only to the app;
- with `x-forwarded-for` (`hops`): how many proxies the app runs behind
  that each append to it (Cloud Run's front end: 1; a load balancer
  before it: 2). Too few hops counts a caller's own entry; too many, a
  proxy's address, every caller's.

### Client

```ts
import type { Client } from "pairz";
type Client = {
  /** Observes a View here, as the person: its reads come from the owner, and follow its changes. */
  observe: Observers["observe"];
  /** Collections, as the person reads and writes them (see the module's header). */
  db: {
    collection<T = unknown, C extends AppName<"collections"> = AppName<"collections">>(name: C): ClientCollection<AppDocument<C, T>, C>;
  };
  /** Connected, and the owner knows who it is. */
  ready: Promise<void>;
  /** Calls an Action on the owner, as the person. With `id` (theirs alone), sent again it answers what the first did, without doing it twice. With `in`, where the page that calls is (its space): the work's `in`. A View observed for an actor with `in` (`observe(…, { actor })`) calls from there. */
  call<R = unknown>(action: AppName<"actions">, input?: unknown, options?: { id?: string; in?: string }): Promise<R>;
  /** Emits a declared event on the owner, as the person (what the event allows). */
  emit(type: string, data?: Record<string, unknown>): Promise<void>;
  /** Resolves when no part is running here. */
  idle(): Promise<void>;
  /** What it knows of the reads watched now, by key: a snapshot to seed another client with. */
  known(): Known;
  /** The reads watched now, by key: what to ask answers for, after a call over a link. */
  watching(): { key: string; read: Remote }[];
  /** Asks every read watched here again; what changed shows. For a link, which isn't pushed to. */
  refresh(): Promise<void>;
  /** Reads' new answers, by key, from elsewhere (a call's reply): those watched here show them. */
  update(answers: Known): void;
  close(): Promise<void>;
}
```

### ClientCollection

```ts
import type { ClientCollection } from "pairz";
type ClientCollection<T = Record<string, unknown>, C extends string = AppName<"collections">> = {
  find(filter?: Filter, options?: FindOptions): Cursor<T>;
  findOne(filter?: Filter, options?: FindOptions): Promise<WithId<T> | null>;
  countDocuments(filter?: Filter): Promise<number>;
  insertOne(doc: T & { _id?: string }): Promise<{ acknowledged: true; insertedId: string }>;
  /** `update` is an update document (`$set`, `$inc`…), or the fields to set. */
  updateOne(filter: Filter, update: Update | Partial<T>, options?: { upsert?: boolean }): Promise<UpdateResult>;
  replaceOne(filter: Filter, doc: T, options?: { upsert?: boolean }): Promise<UpdateResult>;
  deleteOne(filter: Filter): Promise<DeleteResult>;
  /** Runs one of the collection's named queries. */
  query<R = unknown>(name: LocalQuery<C>, params?: unknown): Promise<R>;
  /** The rows `find(filter, options)` finds, now and after each commit that changes them: `onChange` hears each. It returns how to stop. */
  watch(filter: Filter, onChange: Watcher<T>): () => void;
  watch(filter: Filter, options: FindOptions, onChange: Watcher<T>): () => void;
}
```

A collection, from outside: spelled as feature code's `ctx.db.collection`,
each operation the person's own (see the module's header).

### ClientLink

```ts
import type { ClientLink } from "pairz";
type ClientLink = {
  /** Answers a batch of reads, by the key each was asked under. */
  read(reads: { key: string; read: Remote }[]): Promise<({ key: string } & Answer)[]>;
  /** Calls an Action; with `id`, the caller's own id for the call (done once); with `in`, where its page is. */
  call(action: string, input: unknown, options?: { id?: string; in?: string }): Promise<unknown>;
  emit?(type: string, data: Record<string, unknown>): Promise<void>;
  /** A write to a collection, as the person, answered as MongoDB does (`insertedId`…). */
  write?(op: WriteOp): Promise<unknown>;
  /** A read watched: its answer now, and each new one, until the function it returns is called. */
  watch?(read: Remote, listener: (answer: Answer) => void): () => void;
}
```

What carries a client's reads and calls when it isn't Oxian (see `connect`): each answers as
the person, under the rules, as the owner answers a browser.

### ClientOptions

```ts
import type { ClientOptions } from "pairz";
type ClientOptions = {
  /** Its front ends: the Views it draws, and their resources. */
  features: Features;
  /** Answers already known, by read key (a snapshot): the first pass reads none of them. */
  known?: Known;
} & ({ transport: ClientTransport; id?: string; link?: undefined; ticket(): Promise<string> } | { link: ClientLink; transport?: undefined })
```

How a client connects: over Oxian (with a ticket for each connection), or over a link.

### Clock

```ts
import type { Clock } from "pairz";
type Clock = {
  now(): number;
  /** Calls `fire` at `at` (ms since the epoch), or soon after; the returned function cancels it. */
  wake(at: number, fire: () => void): () => void;
}
```

When the owner wakes: a host's own timer, a Durable Object's alarm (which
calls `runtime.wake()`), or a test's hand. `wake` may be asked again
before an earlier one fires; the owner cancels what it no longer needs.

### Collection

```ts
import type { Collection } from "pairz";
type Collection<T, C extends string = AppName<"collections">> = {
  insertOne(doc: T & { _id?: string }): Promise<{ acknowledged: true; insertedId: string }>;
  insertMany(docs: (T & { _id?: string })[]): Promise<{ acknowledged: true; insertedCount: number; insertedIds: string[] }>;
  find(filter?: Filter, options?: FindOptions): Cursor<T>;
  findOne(filter?: Filter, options?: FindOptions): Promise<WithId<T> | null>;
  countDocuments(filter?: Filter): Promise<number>;
  /** Groups and totals documents with a MongoDB pipeline: `$match`, one `$group`, then `$sort`, `$skip`, `$limit` (see runtime/aggregate.ts). The store does the work: only the groups come back. */
  aggregate<R = Record<string, unknown>>(pipeline: Pipeline): Promise<R[]>;
  updateOne(filter: Filter, update: Update, options: { upsert?: boolean } & Unanswered): Promise<UpdateResult | Unacknowledged>;
  updateOne(filter: Filter, update: Update, options?: { upsert?: boolean } & WriteOptions): Promise<UpdateResult>;
  updateMany(filter: Filter, update: Update, options: { upsert?: boolean } & Unanswered): Promise<UpdateResult | Unacknowledged>;
  updateMany(filter: Filter, update: Update, options?: { upsert?: boolean } & WriteOptions): Promise<UpdateResult>;
  replaceOne(filter: Filter, doc: T, options: { upsert?: boolean } & Unanswered): Promise<UpdateResult | Unacknowledged>;
  replaceOne(filter: Filter, doc: T, options?: { upsert?: boolean } & WriteOptions): Promise<UpdateResult>;
  deleteOne(filter: Filter, options: Unanswered): Promise<DeleteResult | Unacknowledged>;
  deleteOne(filter: Filter, options?: WriteOptions): Promise<DeleteResult>;
  deleteMany(filter: Filter, options: Unanswered): Promise<DeleteResult | Unacknowledged>;
  deleteMany(filter: Filter, options?: WriteOptions): Promise<DeleteResult>;
  /** The documents whose vector is nearest `vector` (cosine similarity), best first, each with its `_score`; only those matching `filter` take part. */
  nearest(vector: number[], options?: NearestOptions): Promise<(WithId<T> & { _score: number })[]>;
  /** Runs one of the collection's named queries. */
  query<R = unknown>(name: LocalQuery<C>, params?: unknown): Promise<R>;
}
```

### CollectionDef

```ts
import type { CollectionDef } from "pairz";
type CollectionDef = {
  /** What every document keeps to: inserts and replaces are checked against it, and so are updates, as MongoDB's `$jsonSchema` validator checks them (`validationLevel: "strict"`): what they set, unset, count and add, and the documents they leave. */
  schema: JSONSchema;
  /** Where its documents come from, for one that isn't stored: `"usage"`, what events used (`Context.use`), each entry a document, with its event's id (`event`). It's read as any collection, and nothing writes it. It holds what things cost, so nobody outside reads it directly, whatever a rule says: its queries and the app's Actions decide what of it goes out. */
  from?: "usage";
  /** Its documents are price rules (`PriceRule`): the owner applies them to each event as it's saved (see prices.ts). The name is the grant that writes them (`ctx.as(grant("plugins"))`): nobody else does but the system itself, and nobody reads them but as the system, whatever a rule of the access's says, since they hold what things cost. */
  prices?: string;
  /** Record `<name>.created/updated/deleted` events for its writes (default true). */
  events?: boolean;
  /** A ledger: documents are appended (`ctx.record`, or inserts), never changed or deleted, and are their own record (no lifecycle events). An `_id` sent again is the record already kept, so sending twice is safe. */
  records?: boolean;
  /** `false`: kept in the owner's memory, never in the store. Its writes record no events and are gone when the owner restarts: for state that is only live, like a reply being written. In a transaction its writes apply when the transaction commits, after its other writes, and answer nothing. */
  durable?: false;
  /** Indexes, each a list of fields (`[["at"], ["tags.tenant", "at"]]`), for the stores to serve filters on them without reading every document. A field must be a scalar its schema types (string, number, integer or boolean): every write, an update's result too, is checked against it. `tags.1` is one too: what's second in a list. One field of an index may hold a list of scalars (`[["spaces", "at"]]`): it then has an entry for each of the list's values, as MongoDB's multikey index does. So the latest documents whose `spaces` names one of some (`{ spaces: { $in: ["alpha", "beta"] } }`, sorted by `at`) are found as fast among very many as among few. What a read keeps to one value (`board`) goes before the list, and what it sorts by right after it (`["board", "spaces", "at"]`). Each value costs a write an entry. One of some documents only says which (`{ fields: ["thread", "at"], where: { private: true } }`, MongoDB's `partialFilterExpression`): a read whose filter has those conditions, written the same, goes past none of the others. They ask a boolean's value, or whether a field is there (`$exists`): `{ fields: ["at"], where: { "spaces.1": { $exists: true } } }` holds those whose list has two or more, and a read of them goes past no other. */
  indexes?: IndexDef[];
  /** Fields only trusted code reads (tokens, keys, passwords), as dot paths: where secrets go. No event holds them, so the log never does; what an actor's queries and Views read comes without them; and outsiders (REST, the socket) never read, filter by or write them. Actions and Processors acting for them still read them; what they return is theirs to decide. A path names the same field in every document: settings kept as key and value documents keep their secrets in a collection of their own, with `private: ["value"]`. */
  private?: string[];
  /** Named reads: `runtime.query("<collection>.<name>", params)`, or `collection.query(name, params)`. */
  queries?: Record<string, QueryDef>;
  /** Fields holding vectors (embeddings). Written like any field, kept as the store's vectors rather than in the document, and searched with `collection.nearest(vector, …)`. A deleted document takes its vectors. */
  vectors?: string[];
}
```

### CollectionPatch

```ts
import type { CollectionPatch } from "pairz";
type CollectionPatch = {
  indexes: IndexDef[];
}
```

A later feature's addition to a collection another declared: more indexes,
for what it reads that collection by (`{ message: { indexes: [["topic", "at"]] } }`).

### ContactsPool

```ts
import type { ContactsPool } from "pairz";
type ContactsPool = {
  readonly held: Set<object>;
  readonly most: number;
}
```

Contacts' connections counted across runtimes that share a listener (the
a directory's orgs), as many as `most` (400 unless said): `contactsPool()`,
given to each runtime (`browsers: { pool }`).

### Context

```ts
import type { Context } from "pairz";
type Context = {
  /** MongoDB-style collections. Each write commits on its own. */
  db: {
    collection<T = unknown, C extends AppName<"collections"> = AppName<"collections">>(name: C): Collection<AppDocument<C, T>, C>;
  };
  graph: Graph;
  /** Renders `item` through the View registered under a name (see Views). */
  render: Render;
  /** What `work` works out from reads (see `ReadContext.kept`): here, worked out each time. */
  kept: ReadContext["kept"];
  /** Counters, histograms and gauges (see runtime/metrics.ts); they do nothing unless configured. */
  metrics: Metrics;
  /** Calls to outside services (Meta, Stripe, Google…): the platform's `fetch` unless `createRuntime({ fetch })` replaced it, as tests do with a fake. */
  fetch: typeof fetch;
  /** True when the runtime runs in test mode (`createRuntime({ testMode: true })`): a server for an app's end-to-end tests, answering this machine alone. A feature lifts what keeps one caller from asking too much (sign-in's tries). */
  testMode?: boolean;
  resources: Resources;
  adapters: Adapters;
  /** Workers of the kinds features declare (a computer…), sent jobs by kind and id. */
  workers: Workers;
  /** Who this runs for: the actor of the outside call, the event or the timer that started it, carried into everything it causes. None: the system. */
  actor?: Actor;
  /** Where this work is: its actor's `in` (a space, to the access feature), as the way in said it, carried into everything it causes. None: nowhere in particular (the system's work, an app without spaces). */
  in?: string;
  /** The event a Processor is handling. */
  event?: Event;
  /** When time called this Action (see `schedule`): its timer, and the time this occurrence was due, which a retry keeps. Absent for other callers. */
  scheduled?: Scheduled;
  /** This call or delivery ran before: some of its work may already be committed. */
  retry: boolean;
  signal: AbortSignal;
  /** Commits an event. Inside `transaction`, events commit with the writes. */
  emit(type: string, data?: Record<string, unknown>, options?: EmitOptions): Promise<void>;
  transaction<R>(work: (tx: TransactionScope) => Promise<R>): Promise<R>;
  /** Live, non-durable frames for subscribers (for example tokens being generated). */
  stream(channel: string): { write(data: unknown): void };
  /** Calls an Action, this feature's or another's, as this code's actor: checked as an outside call is (its `allow`, its input). A recorded call is kept under an id naming its caller (this call, or this Processor and its event), the Action, how many calls of it with the same input the caller made before, and the input's hash: `<caller>.<action>#<n>.<inputHash>`. On a retry (`retry`), one that completed answers its recorded result without running again, and one that didn't runs. Calls of other Actions or inputs don't move it; identical ones are matched in the order they're made, so the same call made twice is two calls. One a synchronous `allow` refuses takes no number; one an asynchronous `allow` refuses keeps the number it took before waiting. */
  call<R = unknown>(action: AppName<"actions">, input?: unknown): Promise<R>;
  /** This context, with the calls and timers it starts named apart, under `key`. A retry finds a call by what it is, not where it's made, so a branch is needed only to keep identical calls apart when concurrent work may make them in another order (each of a step's tool calls). Writes still answer to the same cause. */
  branch(key: string): Context;
  /** Has time call an Action with `input`: once (`at`), by a cron expression (`cron`, in a `timezone`), or every so long (`every`: "15m", 60000…). Returns the timer's id; scheduling an id again replaces its timer. Each time it comes due, the call has an id of its own (`<timer>@<time>`), and a failed one is tried again (`retries`, 2) after 10 s, 30 s, 90 s… */
  schedule(action: string, input: unknown, when: ScheduleOptions): Promise<string>;
  /** Removes a timer; false when there was none. */
  unschedule(id: string): Promise<boolean>;
  /** Stops work: an Action call by id (one a client or a timer started), or what a Processor is doing for a key. It ends as failed with code `cancelled`, and a stopped delivery isn't retried. Its code hears it on `ctx.signal`, writes nothing from then on (it can still read), and has a second to end: what it said it used goes on record with that end (`use`). With `event`, it stops the delivery of that event, and of those whose id goes on from it (`<event>:...`), one waiting its turn too (it never runs); others' work there goes on. False when there was nothing to stop. */
  cancel(target: { call: string } | { processor: string; key: string; event?: string }): Promise<boolean>;
  /** What waits its turn behind the event a Processor is on for a key: those events (their ids, data and who emitted them), in order, as the owner holds them (no read of the store). For work that takes in as it goes what would have been its next turn. Without a `key`, every key's, and the one each is on too: all it has to do. Empty when there's nothing. */
  queued(target: { processor: string; key?: string }): Promise<Queued[]>;
  /** Ends an actor's browsers, when who they were ends (signed out, erased): each connection closes, and comes back only with a new ticket. How many it ended. A key of a person's (`actor.key`) is ended apart from them. Like `cancel`, it checks nothing of who asks: features are trusted code, and it's theirs to call only once who the actor was has ended (a sign-out, an erasure the rules allowed). It reaches only this runtime's browsers: with many orgs behind a directory, each org's runtime has its own owner, so one org's code never ends another org's browsers. In a transaction (an atomic Action's, a `transaction: true` one's), it ends them once the transaction commits, and none if it rolls back: it answers 0 at once. */
  disconnect(actor: Actor): Promise<number>;
  /** Appends a document to a records collection, and returns its `_id`. It goes with this job's next write, or when the job ends (even failing), so it costs no round trip of its own and is kept whatever the job does next. */
  record(collection: string, doc: Record<string, unknown>): string;
  /** Says what this work used, and what that cost and is charged, when it's known: `ctx.use({ type: "search", subject: "serper", quantities: { queries: 1 } })`. Who used it and where (`tags`) and when are filled in. It's saved on the event of the nearest recorded Action around it as that ends, completed or failed, or, with none around, on one `job.used` event that goes with this job's next write or its end. So it costs no round trip, and a transaction that rolls back doesn't take it along. What was used reads as the documents of a collection `from: "usage"`. The usage feature's `use` rates one first. */
  use(use: Use): void;
  /** What the app's features declare, as `runtime.describe()` says it: its collections (with their schemas), Actions and Views, by name, and its resources. Whether another feature's Action is there before an optional call, which a feature that doesn't `require` it can't know: `if (ctx.describe().actions["register.clear"]) await ctx.call("register.clear", {})`. */
  describe(): Description;
  /** This context acting as someone else: a person (a webhook mapping a number to its person), the system (no argument), which no rule restricts, or a named grant of the system's (`grant("hand-over")`). Trusted code only; what it does records the actor it acts as, `via` its own, and stays where the work is (`in`) unless `actor` says where (`in`, or `in: undefined` for nowhere). It keeps who acted (`via`) and whom it works for as they are, with who works on their behalf (`behalf`), never who came before them (the record keeps that): an actor is as large however much work came before it. And it names the job it's made in (`root`), which the owner holds it to, however many times code acts on (`.as()` of `.as()`…). */
  as(actor?: Actor): Context;
}
```

### CookieSettings

```ts
import type { CookieSettings } from "pairz";
type CookieSettings = {
  names?: Record<string, string>;
  suffix?: string;
}
```

How the app renames cookies: by name, and a suffix for every other.

### Cookies

```ts
import type { Cookies } from "pairz";
type Cookies = {
  /** The secret the request carries under this name; undefined for none, or one unfit for a cookie. */
  get(name: string): string | undefined;
  /** Sets it on the route's response: `secret` is 1 to 512 cookie-safe characters (a credential's, long: the feature's to make so), kept `days` (30 unless said), `SameSite=Lax` unless `strict`. */
  set(name: string, secret: string, options?: { days?: number; sameSite?: "lax" | "strict" }): void;
  /** Clears it on the route's response, as it was set (`sameSite` as it was, `lax` unless said). */
  clear(name: string, options?: { sameSite?: "lax" | "strict" }): void;
}
```

A cookie, as `runtime.fetch` keeps it for a feature (see runtime/cookies.ts):
by its plain name, which the runtime turns into the one it goes by
(`__Host-<name>` wherever it's Secure, renamed as `resources.cookies` says).

### Counter

```ts
import type { Counter } from "pairz";
type Counter = {
  add(value: number, attributes?: Attributes): void;
}
```

### Cursor

```ts
import type { Cursor } from "pairz";
type Cursor<T> = PromiseLike<WithId<T>[]> & {
  sort(sort: Record<string, 1 | -1>): Cursor<T>;
  limit(limit: number): Cursor<T>;
  skip(skip: number): Cursor<T>;
  toArray(): Promise<WithId<T>[]>;
}
```

### DeleteResult

```ts
import type { DeleteResult } from "pairz";
type DeleteResult = {
  acknowledged: true;
  deletedCount: number;
}
```

### Description

```ts
import type { Description } from "pairz";
type Description = {
  /** Every collection, by name, with its schema (the runtime's own `sys.` ones aside). */
  collections: Record<string, { schema: unknown }>;
  /** `record: false`: unrecorded, so nothing of its calls is in the log (a sign-in's). */
  actions: Record<string, { description?: string; input?: unknown; record?: false }>;
  /** Every type of event there can be: collections' changes, calls' lifecycle, features' own. */
  events: string[];
  /** The names of the Views features register. */
  views: string[];
  resources: Resources;
}
```

What a runtime's features declare: for hosts (help, forms, defaults), and
for feature code asking whether another feature's Action or collection is
there (`ctx.describe()`).

### Doc

```ts
import type { Doc } from "pairz";
type Doc = {
  [field: string]: unknown;
  _id: string;
}
```

A document of a collection. `_id` is its node id.

### DocumentOf

```ts
import type { DocumentOf } from "pairz";
type DocumentOf<D> = D extends CollectionOptions<infer T> ? DocumentFields<T> : never
```

The document type of a type-first collection declaration, for the app's generated names.

### Edge

```ts
import type { Edge } from "pairz";
type Edge = {
  from: string;
  type: string;
  to: string;
  data?: Record<string, unknown>;
}
```

A directed relation between two documents.

### EmitOptions

```ts
import type { EmitOptions } from "pairz";
type EmitOptions = {
  id?: string;
  usage?: Use[];
}
```

What an emit may say beside its data: an `id`, which makes the same event sent again the one
already there, and what it used, or gives back (`usage`: see `Context.use`), beside its data.

### Event

```ts
import type { Event } from "pairz";
type Event = {
  seq: number;
  id: string;
  type: string;
  data: Record<string, unknown>;
  /** The event that caused this one. */
  cause?: string;
  /** Who did it: the log is the audit trail. None: the system. */
  actor?: Actor;
  /** What the work it records used, and what that cost: read as rows of `sys.usage` (see usage-rows.ts). Never in `data`, so nothing that copies an event's data shows a cost. */
  usage?: UsageEntry[];
  at: string;
}
```

### EventDef

```ts
import type { EventDef } from "pairz";
type EventDef = {
  description?: string;
  schema: JSONSchema;
  /** Who may emit it from outside (a host, a View's handler); nobody but the system without it. */
  allow?(actor: Actor): boolean;
}
```

An event a feature emits, beyond the runtime's own (a collection's changes,
an Action's lifecycle): what its data holds. Emitting a type nobody
declared fails, so every event is in some feature's contract. Every event
is durable: written in the emitting job's commit, then handled by
Processors in jobs of their own. `defineEvent<T>` declares one by its
data's type, for `pairz gen` to write its schema from.

### Executed

```ts
import type { Executed } from "pairz";
type Executed = {
  rows: Row[];
  changed: number;
}
```

What a maintenance statement did: rows it returned (`RETURNING`), and rows it changed.

### Executor

```ts
import type { Executor } from "pairz";
type Executor = {
  ready: Promise<void>;
  stop(): Promise<void>;
}
```

### Exporter

```ts
import type { Exporter } from "pairz";
type Exporter = {
  export(snapshot: Snapshot): Promise<void> | void;
}
```

Sends snapshots somewhere: an OTLP collector, a log.

### Expr

```ts
import type { Expr } from "pairz";
type Expr = string | number | null | { $substr: [Expr, number, number] }
```

A field (`"$a.b"`), a literal number or null, or a substring of a field.

### FRONTS

```ts
import { FRONTS } from "pairz";
const FRONTS: readonly string[]
```

### FRONT_PERSON

```ts
import { FRONT_PERSON } from "pairz";
const FRONT_PERSON: RegExp
```

An id a front may sign: letters, digits, `_`, `-` and `.`, 128 at most.

### FailureOptions

```ts
import type { FailureOptions } from "pairz";
type FailureOptions = {
  public?: boolean;
  status?: number;
  detail?: Record<string, string>;
}
```

What a failure says about itself beyond its code: whether its message is
for any caller (`public`), the HTTP status the REST API answers it with
(`status`, 400 to 599) when its code's isn't the one, and what its caller
needs to act on it (`detail`, strings: `{ field: "name" }` for a form to
show it by that field). A public failure's `detail` reaches its caller,
over REST and in a browser, as a schema's refusal's does.

### Feature

```ts
import type { Feature } from "pairz";
type Feature = {
  name: string;
  /** Who may call this feature's Actions and named queries unless they declare their own allow. */
  defaults?: {
    allow?: ActionDef["allow"];
  };
  /** The features it builds on, by name: their contracts are what it imports, their Actions, collections and events what it uses. The runtime doesn't start without them. */
  requires?: string[];
  /** Its own collections, and indexes it adds to others' (a patch: no schema). */
  collections?: Record<string, CollectionDef | CollectionPatch>;
  actions?: Record<string, ActionDef>;
  /** The events it emits, beyond its collections' changes and its Actions' lifecycle. */
  events?: Record<string, EventDef>;
  processors?: Record<string, ProcessorDef>;
  /** `null` removes an earlier feature's View. */
  views?: Record<string, ViewDef | null>;
  resources?: Resources;
  adapters?: Adapters;
  /** Actions time calls, by name: by a cron expression (in a timezone) or every so long. Like resources, a later feature patches an entry (or removes it with `null`), and the owner keeps the timers as declared. */
  schedules?: Record<string, ScheduleDef | SchedulePatch | null>;
  /** Actions that bring what older releases stored to what this one reads, in order, a later feature's after an earlier one's. Each runs once per store, as the owner starts with it: after it claims the store, before anything else runs (no Processor delivery, timer or request until every one is done), so nothing reads or writes what's half upgraded. Called as the system, with `{}`. The owner records each one done (`sys.upgrades`); a new store, with nothing on its record, has nothing an older release wrote, and its upgrades are recorded done without running. One that fails stops the owner from opening, with the Action and its error: it runs again as the owner next starts, as the same call (one that completed answers from the record), so it must be safe to run again. */
  upgrades?: string[];
  /** How documents older releases stored become what this one reads, when only their shape changed, by name (`{ "chat.seen": { collection: "thread", doc } }`; see reshape.ts): each made once per store as the owner starts, before any upgrade, a page at a time, going on from where it was if it's stopped. Nothing records it, and no Processor hears of it. */
  reshapes?: Record<string, Reshape>;
  /** Who reaches what (see `Guard`). One feature, the access feature, usually declares it; several restrict together. */
  guard?: Guard;
  /** What reads reveal, carried to what the same job writes (see `Labels`). */
  labels?: Labels;
  /** Kinds of worker it declares, by name (see `WorkerKind`). */
  workers?: Record<string, WorkerKind>;
  /** Its HTTP, by `URLPattern` pathname (`/hooks/whatsapp/:name`, `/app/*`): what `runtime.fetch` answers with (see `Route`). A later feature's route replaces an earlier one's of the same pattern; `null` removes it. A key that's a whole `URLPattern` (`https://*-preview.example.com/:path*`) takes every request to the hosts it matches, whatever the path (see runtime/routes.ts). */
  routes?: Record<string, Route | null>;
  /** Who a request is, by a credential this feature knows (see `Who`). The runtime asks each feature's, in feature order; the first that answers wins. */
  who?: Who;
  /** Checks the configuration it understands once every feature is merged (an agent's model, a context's View…) and throws what's wrong, so a mistake stops the runtime from starting rather than failing its first call. A setting it needs and isn't given (a key, the links) isn't a mistake: the part that needs it is off, and the check returns words saying so, which the runtime tells once as it starts. It may ask other features, through their unrecorded Actions (`merged.call`). */
  check?(merged: Merged): void | string | Promise<void | string>;
}
```

### Features

```ts
import type { Features } from "pairz";
type Features = (Feature | Features)[]
```

Features, in order; a bundle of features is a list of its own, so lists may nest.

### Feed

```ts
import type { Feed } from "pairz";
type Feed = { kind: "event"; event: Event; full(): Promise<Event> } | { kind: "frame"; channel: string; data: unknown }
```

### Filter

```ts
import type { Filter } from "pairz";
type Filter = Record<string, unknown>
```

A MongoDB filter: field paths (dot notation) to values or `$` operators.

### FindOptions

```ts
import type { FindOptions } from "pairz";
type FindOptions = {
  /** `{ field: 1 }` ascending, `{ field: -1 }` descending. */
  sort?: Record<string, 1 | -1>;
  limit?: number;
  skip?: number;
  /** The fields to keep (`{ name: 1, size: 1 }`, `_id` too unless `_id: 0`) or to leave out (`{ data: 0 }`), as MongoDB's `find` takes them. The owner applies it as it reads, before it loads any large value: a field left out costs no blob read (a file's metadata, without its content). Stores are never given one. */
  projection?: Projection;
}
```

### Formula

```ts
import type { Formula } from "pairz";
type Formula = number | string | { $add: Formula[] } | { $multiply: Formula[] }
```

What a rule charges, or says it cost (USD).

### Gauge

```ts
import type { Gauge } from "pairz";
type Gauge = {
  set(value: number, attributes?: Attributes): void;
}
```

### Graph

```ts
import type { Graph } from "pairz";
type Graph = {
  link(from: string, type: string, to: string, data?: Record<string, unknown>): Promise<void>;
  unlink(from: string, type: string, to: string): Promise<void>;
  edges(query: { from?: string; type?: string; to?: string }): Promise<Edge[]>;
}
```

### Guard

```ts
import type { Guard } from "pairz";
type Guard = (actor: Actor, operation: { collection: string; access: "read" | "write"; write?: WriteKind; changed?: string[]; docs?: Doc[]; filter?: Filter; direct?: true }, ctx: ReadContext) => Filter | true | undefined | Promise<Filter | true | undefined>
```

### Histogram

```ts
import type { Histogram } from "pairz";
type Histogram = {
  record(value: number, attributes?: Attributes): void;
}
```

### HostsSettings

```ts
import type { HostsSettings } from "pairz";
type HostsSettings = Record<string, true>
```

The `hosts` resource: the app's own hosts, an entry each (a pattern, see
`hostMatches`): `{ "app.example.com": true, "*.run.app": true }`. A later
feature adds one, or takes one away with `null`, as with any resource.

### IndexDef

```ts
import type { IndexDef } from "pairz";
type IndexDef = string[] | { fields: string[]; where: Filter }
```

An index: the fields it's by, over every document, or those `where` says.

### Infer

```ts
import type { Infer } from "pairz";
type Infer<S> = S extends JSONSchema ? FromSchema<S> : never
```

The TypeScript type a JSON Schema describes. Deferred so generics stay cheap.

### Inspected

```ts
import type { Inspected } from "pairz";
type Inspected = Row[] & {
  cut?: true;
  inline?: true;
}
```

What a maintenance read returned: its rows; `cut` when it stopped before
a row that would pass its bytes (more may follow); `inline` when it ran on
the store's own connection, with no timeout (a SQLite store that can't
read apart).

### JSONSchema

```ts
import type { JSONSchema } from "pairz";
type JSONSchema = boolean | Readonly<{ [$JSONSchema]?: $JSONSchema; $id?: string | undefined; $ref?: string | undefined; $schema?: string | undefined; $comment?: string | undefined; type?: JSONSchemaType | readonly JSONSchemaType[]; const?: unknown; enum?: unknown; multipleOf?: number | undefined; maximum?: number | undefined; exclusiveMaximum?: number | undefined; minimum?: number | undefined; exclusiveMinimum?: number | undefined; maxLength?: number | undefined; minLength?: number | undefined; pattern?: string | undefined; items?: JSONSchema | readonly JSONSchema[]; additionalItems?: JSONSchema; contains?: JSONSchema; maxItems?: number | undefined; minItems?: number | undefined; uniqueItems?: boolean | undefined; maxProperties?: number | undefined; minProperties?: number | undefined; required?: readonly string[]; properties?: Readonly<Record<string, JSONSchema>>; patternProperties?: Readonly<Record<string, JSONSchema>>; additionalProperties?: JSONSchema; unevaluatedProperties?: JSONSchema; dependencies?: Readonly<Record<string, JSONSchema | readonly string[]>>; propertyNames?: JSONSchema; if?: JSONSchema; then?: JSONSchema; else?: JSONSchema; allOf?: readonly JSONSchema[]; anyOf?: readonly JSONSchema[]; oneOf?: readonly JSONSchema[]; not?: JSONSchema; format?: string | undefined; contentMediaType?: string | undefined; contentEncoding?: string | undefined; definitions?: Readonly<Record<string, JSONSchema>>; title?: string | undefined; description?: string | undefined; default?: unknown; readOnly?: boolean | undefined; writeOnly?: boolean | undefined; examples?: readonly unknown[]; nullable?: boolean }>
```

### Json

```ts
import type { Json } from "pairz";
type Json = string | number | boolean | null | Json[] | { [key: string]: Json }
```

Any JSON value. In a typed Action input or document, a field of this type takes anything
(`pairz gen` writes `{}`, and `{ type: "array" }` for `Json[]`), where `unknown` is an error.

### Known

```ts
import type { Known } from "pairz";
type Known = [string, Answer][]
```

Reads' answers by their keys: what a client knows (a snapshot), or is seeded with.

### LISTENER

```ts
import { LISTENER } from "pairz";
const LISTENER: number
```

The most WebSockets one listener holds (Oxian's Node adapter's budget):
people, contacts, routes' sockets and, behind a directory, every org's.

### Labels

```ts
import type { Labels } from "pairz";
type Labels = {
  read(collection: string, docs: Record<string, unknown>[], ctx: ReadContext): string[];
  write(actor: Actor, collection: string, doc: Record<string, unknown>, labels: string[], ctx: ReadContext): Record<string, unknown> | Promise<Record<string, unknown>>;
  elevate?(actor: Actor, allow: ((actor: Actor, input: unknown) => boolean | Promise<boolean>) | undefined, ctx: ReadContext): boolean | string | Promise<boolean | string>;
}
```

Labels: the owner keeps, for each job an actor's work runs, the labels of
what it read (`read`: where a document lives), and hands them to each
document the job then inserts or replaces (`write`), which returns it as
written (saying what it drew on, say) or refuses it (somewhere not everyone
may see what the work could read). Trusted code in an Action going beyond
whom it acts for asks too (`elevate`, with the actor it went beyond and
that Action's `allow`): true lets it go on; false refuses it, as going
beyond what the actor it acts for may do, and a string refuses it as going
beyond what the string says, for the refusal's words (`"<action>" goes
beyond <it>`). One feature, the access feature, declares them.

### LinksSettings

```ts
import type { LinksSettings } from "pairz";
type LinksSettings = {
  origin: string;
  secret: string;
  previous?: string;
}
```

The `links` resource: the app's public origin (https), the secret links
are signed with, and the one before it (`previous`), while what it signed
should still open: never a secret that leaked.

### LocalQuery

```ts
import type { LocalQuery } from "pairz";
type LocalQuery<C extends string = AppName<"collections">> = string extends AppName<"queries"> ? string : QuerySuffix<AppName<"queries">, C>
```

The local names accepted by a collection's query method, without its collection prefix.

### Lost

```ts
import type { Lost } from "pairz";
type Lost = {
  /** The epoch this owner held: a newer owner's `open` moved the store past it. */
  epoch: number;
  /** The line it logged: which store, the epoch each holds, and that it stopped serving. */
  message: string;
}
```

What `Owner.lost` resolves with: another owner took the store, and this one stopped.

### MAINTENANCE_SQL

```ts
import { MAINTENANCE_SQL } from "pairz";
const MAINTENANCE_SQL: "maintenance.sql"
```

The audit event of a maintenance write.

### Maintenance

```ts
import type { Maintenance } from "pairz";
type Maintenance = {
  /** Whether the store runs SQL (a SQL store; PostgreSQL in a schema of its own). */
  readonly sql: boolean;
  /** One read-only statement: its rows, at most `limit`, and whether there were more. The store fetches no more once they pass `bytes`. */
  read(sql: string, options?: { params?: unknown[]; limit?: number; timeout?: number; bytes?: number }): Promise<{ rows: Row[]; truncated: boolean; inline?: true }>;
  /** One statement that writes, as `actor`, with its audit event (see above). */
  write(sql: string, options: { actor: Actor; params?: unknown[]; limit?: number; timeout?: number; id?: string }): Promise<Written>;
  /** A blob, by id (`sha256-…`); null when there's none. */
  blob(id: string): Promise<Blob | null>;
}
```

### Merged

```ts
import type { Merged } from "pairz";
type Merged = {
  resources: Resources;
  adapters: Adapters;
  /** The names of every feature's Views: whether one a declaration needs is there. */
  views: readonly string[];
  /** Every feature's Actions, by name: whether one a declaration names is there. */
  actions: Readonly<Record<string, ActionDef>>;
  /** Calls an unrecorded Action, as a read does (another feature's check: `models.check`). */
  call<R = unknown>(action: AppName<"actions">, input?: unknown): Promise<R>;
}
```

What a feature's startup check reaches: the merged configuration, and unrecorded Actions to ask.

### Metric

```ts
import type { Metric } from "pairz";
type Metric = {
  name: string;
  description?: string;
  unit?: string;
  kind: "sum" | "histogram" | "gauge";
  points: Point[];
}
```

### Metrics

```ts
import type { Metrics } from "pairz";
type Metrics = {
  counter(name: string, options?: InstrumentOptions): Counter;
  histogram(name: string, options?: InstrumentOptions & { buckets?: number[] }): Histogram;
  gauge(name: string, options?: InstrumentOptions): Gauge;
}
```

What features and the runtime record with.

### Network

```ts
import type { Network } from "pairz";
type Network = {
  network: string;
  bits: number;
  scale: number;
}
```

One network a caller is counted in: its name, its prefix's length, and how many callers it counts as.

### NoFields

```ts
import type { NoFields } from "pairz";
type NoFields = Record<string, never>
```

No fields: only `{}`. `pairz gen` writes
`{ type: "object", properties: {}, additionalProperties: false }` for it, the schema an Action
without an input parameter gets (`Record<string, never>` gives it without `properties`).

### Observation

```ts
import type { Observation } from "pairz";
type Observation<R = unknown> = Observed<R> & {
  /** The first output, or why it failed. */
  ready: Promise<Output<R>>;
  /** Stops observing: its parts close with it. */
  close(): void;
}
```

### ObserveOptions

```ts
import type { ObserveOptions } from "pairz";
type ObserveOptions = {
  viewer?: Viewer;
  /** Whose reads: the View shows what they reach, and its handlers act as them, where they are (`actor.in`, the View's `ctx.in`). */
  actor?: Actor;
  hints?: Record<string, unknown>;
  /** What `ctx.show` returns: the shown View as a part, with its key. */
  part?: (part: Observed, key: string) => unknown;
}
```

### Observed

```ts
import type { Observed } from "pairz";
type Observed<R = unknown> = {
  get(): Output<R>;
  subscribe(listener: () => void): () => void;
}
```

A part's output now, and word when it changes.

### Output

```ts
import type { Output } from "pairz";
type Output<R = unknown> = { status: "loading" } | { status: "ready"; value: R } | { status: "failed"; error: unknown }
```

A View's output, while it loads, once it's ready, or why it failed.

### Owner

```ts
import type { Owner } from "pairz";
type Owner<Action extends string = AppName<"actions">, Query extends string = AppName<"queries">> = {
  /** SQL beside the collections, for trusted host code only (the maintenance feature's routes): feature code never gets it. See runtime/maintain.ts. */
  maintenance: Maintenance;
  /** The Oxian Hypervisor executors connect to; serve it to accept remote executors. */
  hypervisor: Hypervisor;
  /** Features' workers, for trusted host code (a route streaming a request to a computer): what `ctx.workers.dispatch` sends from an Action, with the job's input as bytes (`body`, streamed) rather than JSON. Fails with code `offline` when none with that id is connected, `invalid` for a workload its kind doesn't serve. */
  workers: {
    dispatch(kind: string, id: string, workload: string, body?: ReadableStream<Uint8Array> | Uint8Array, options?: { signal?: AbortSignal }): Promise<WorkerJob>;
  };
  /** Resolves once another owner has taken the store: a process that opened it since (a newer deploy, a second instance) moved its fencing epoch, and this owner found out, at its next write or within `fenceCheck` ms while idle. By then it has stopped serving, for good: every request gets a 503 with `retry-after` (sockets and `/health` too); its sockets are moved off, so browsers and executors reconnect later, to whoever serves then; its executors and workers are let go; its timers and Processors stop; nothing more goes to the store; and it has logged one line saying which store, the epochs, and that it stopped. `close()` after it only waits for that. What's left is the host's: `serve` and `listen` (`pairz/web/node`) exit the process with code 1, so the platform starts a new one; a pool (`runtimes`) keeps it answering 503 a while (see runtimes.ts). Never resolves for an owner that keeps its store. */
  lost: Promise<Lost>;
  /** Runs an action. Pass your own `id` to make retries safe: a call whose id already completed returns its recorded result without running again, and a call whose id is still running joins it. With `actor`, it runs for them: the Action must `allow` them (and be in their `scope`, if they have one: a key's), and everything it causes is theirs, its reads and writes checked against the rules (`guard`), never against the scope. Without, it runs as the system. */
  call<R = unknown>(action: Action, input?: unknown, options?: { id?: string; actor?: Actor }): Promise<R>;
  /** Runs a collection's named query: `query("message.history", { thread })`. With `actor`, the query must `allow` them (and be in their `scope`). */
  query<R = unknown>(name: Query, params?: unknown, options?: { actor?: Actor }): Promise<R>;
  /** A large value as bytes, for trusted host code that sends it on (a route serving a file): the string at `field` (a dotted path) of the first document `filter` finds in `collection`, its UTF-8 bytes read in parts from where it's kept, in the document or as its blob. The document is read as `actor` reads it (under the rules, without private fields), or as the system without one. Null when none is in reach, or its field isn't a string. An actor (anyone but the system) reads it only as they read the collection directly from outside: where a rule speaks for its reads by them, and their scope (a key's) lists it. Elsewhere it's refused (`forbidden`): a collection no rule speaks for is feature code's alone, and the runtime's own (`sys.*`) nobody's outside. The owner reads it itself, so it crosses no wire: a query's answer comes whole from an executor over Oxian, no way to move megabytes. Nor does the blob's reference leave the owner: the caller gets bytes, never a reference it could keep, change or forge. */
  bytes(collection: string, filter: Filter, field: string, options?: { actor?: Actor }): Promise<Bytes | null>;
  /** Renders `item` through the View named `name`; undefined when there is none. */
  render<R = unknown>(name: string, item: unknown, options?: RenderOptions): Promise<R | undefined>;
  /** What the features declare: collections' schemas, Actions, Views by name, resources. */
  describe(): Description;
  /** Observes a View: its output now, and again whenever what it read changes; each View it shows is a part that runs again on its own (see runtime/observe.ts). Its Views run here, in this process, and call Actions from their handlers: what a terminal or a browser draws. For an actor with a `scope`, only a View it lists (else it fails, `forbidden`). */
  observe<R = unknown>(name: string, item: unknown, options?: ObserveOptions): Observation<R>;
  /** Commits an event, as a client does: Processors that handle its type react to it. */
  emit(type: string, data?: Record<string, unknown>, options?: { id?: string; actor?: Actor }): Promise<void>;
  subscribe(listener: (item: Feed) => void): () => void;
  /** Stops work: an Action call by id (one a client or a timer started), or what a Processor is doing for a key. It ends as failed with code `cancelled`, and a cancelled delivery isn't retried (see `Context.cancel`). False when there was nothing to stop. */
  cancel(target: { call: string } | { processor: string; key: string; event?: string }): Promise<boolean>;
  /** Ends an actor's browsers, when who they were ends (signed out, erased): their resume credentials go and each connection closes (one let in but not yet ready is never ready); one comes back only with a new ticket, which only a cookie that's still someone gets. How many connections it ended. */
  disconnect(actor: Actor): number;
  /** Resolves when no Processor delivery, timer occurrence or retention sweep is pending, and observed Views caught up. */
  idle(): Promise<void>;
  /** Fires the timers now due and arms the clock for the next. The clock does this itself; a host whose clock only rings (a Durable Object's alarm) calls it. */
  wake(): Promise<void>;
  stats(): Stats;
  /** Answers a request (see fetch.ts): features' routes, as whoever the request is, and the runtime's own paths, its socket (`/oxian`) and `POST /connect`. A host only calls it: `Deno.serve(runtime.fetch)`. `info` is what a listener gives beside the request (Deno's, Bun's server). */
  fetch(request: Request, info?: unknown): Promise<Response>;
  /** Stops. No Processor delivery or timer occurrence starts; those running get `drain` ms (5 s by default) to finish, then stop where they are. A delivery that didn't finish keeps its Processor's cursor before its event, so the next owner delivers it again (`retry`). Closing again, or after `lost`, waits for the same stop. */
  close(options?: { drain?: number }): Promise<void>;
}
```

### PERSON

```ts
import { PERSON } from "pairz";
const PERSON: "x-pairz-person"
```

The header a front signs the person a request is for in (`vouch`):
believed only where the app lets its front sign people in
(`caller.signIn`), on a request carrying its secret, signed for the unit
it reaches and not yet expired (see fetch.ts). Routes never see it.

### Pipeline

```ts
import type { Pipeline } from "pairz";
type Pipeline = Stage[]
```

### Point

```ts
import type { Point } from "pairz";
type Point = {
  attributes: Attributes;
  start: number;
  time: number;
} & ({ value: number } | { count: number; sum: number; min: number; max: number; bounds: number[]; counts: number[] })
```

One point: a sum, a gauge's value, or a histogram's buckets.

### PriceRule

```ts
import type { PriceRule } from "pairz";
type PriceRule = {
  _id: string;
  /** The plugin it came with, the install that brought it, and where (none: everywhere). */
  plugin: string;
  install: string;
  space?: string;
  /** For one of several spaces, a field of the event's data that says whose what it adds is: `doc.own`. */
  spaceIn?: string;
  /** Its place in the plugin's list, and when the install was made: who goes first. */
  order: number;
  installedAt: string;
  /** The events it's for, by type. Any that says what it used, for one with `use` alone. */
  on?: string | string[];
  /** Which of them, by their data. */
  where?: Filter;
  /** Which of the event's entries it prices. None: it adds one of its own. */
  use?: Filter;
  /** A field of the event's data: charged one time for each of its values. */
  once?: string;
  /** The type of the entry it adds: `plugin`, unless said. */
  type?: string;
  cost?: Formula;
  price?: Formula;
  /** The most one price may be. */
  max?: number;
}
```

A price rule, as its collection holds it.

### ProcessorDef

```ts
import type { ProcessorDef } from "pairz";
type ProcessorDef = {
  /** Event types handled, or "*"; or the types a resource names (`{ resource: "routineEvents" }`: its keys), for what only the app knows. None named, it hears nothing. */
  on: string | string[] | { resource: string };
  /** Only events whose data matches this MongoDB filter. The owner skips the rest. `usage` in it is what the event used, not a field of its data: `{ usage: { $exists: true } }` hears every event that used something. */
  where?: Filter;
  /** Run as this named system grant (`{ kind: "system", id }`), on its own authority, rather than as the event's actor: with no `via`, where the event was (`in`). Its writes record the grant, caused by the event. It reads as the grant too; `ctx.as(event.actor)` reads as whoever acted. */
  as?: string;
  /** Where it starts when it has no saved position: the log's first event (the default), or `"now"`, its end, saved before anything is delivered. A saved position is never moved: after downtime it gets what it missed. */
  start?: "now";
  /** Events with the same key run in order; different keys run concurrently. */
  key?(event: Event): string;
  run(ctx: Context, event: Event): unknown;
}
```

### Projection

```ts
import type { Projection } from "pairz";
type Projection = Record<string, 0 | 1 | boolean>
```

Which fields a read keeps (`{ field: 1 }`) or leaves out (`{ field: 0 }`): see `FindOptions`.

### QueryDef

```ts
import type { QueryDef } from "pairz";
type QueryDef<T = any> = QueryFn<T> | { description?: string; input?: JSONSchema; run: QueryFn<T>; allow?(actor: Actor, params: any, ctx: AllowContext): boolean | Promise<boolean> }
```

A named read declared on a collection. Feature code runs any of them (as
whom it acts for, under the rules). From outside (a host acting for a
person, a browser), an actor runs only one that lets them (`allow`), as
with Actions. A bare function uses the feature's default allow, or is internal.

### QueryFn

```ts
import type { QueryFn } from "pairz";
type QueryFn<T = any> = (collection: ReadCollection<T>, params: any, ctx: ReadContext) => unknown
```

A named read: its collection, its params, and other reads.

### Queued

```ts
import type { Queued } from "pairz";
type Queued = {
  id: string;
  data: Record<string, unknown>;
  actor?: Actor;
}
```

An event waiting its turn, and who emitted it.

### Read

```ts
import type { Read } from "pairz";
type Read<T> = { status: "loading"; value?: undefined } | { status: "ready"; value: T }
```

A read inside a View: it returns at once. While `loading`, the runtime
waits for it and runs the View again, until a pass reads nothing new.

### ReadCollection

```ts
import type { ReadCollection } from "pairz";
type ReadCollection<T, C extends string = AppName<"collections">> = Pick<Collection<T, C>, "find" | "findOne" | "countDocuments" | "aggregate" | "nearest" | "query">
```

A collection's reads, with its named queries.

### ReadContext

```ts
import type { ReadContext } from "pairz";
type ReadContext = {
  db: {
    collection<T = unknown, C extends AppName<"collections"> = AppName<"collections">>(name: C): ReadCollection<AppDocument<C, T>, C>;
  };
  graph: Pick<Graph, "edges">;
  render: Render;
  /** Appends to a records collection, as `Context.record`. */
  record: Context["record"];
  /** Says what a read used (an embedding's tokens…), as `Context.use`. */
  use: Context["use"];
  metrics: Metrics;
  /** Calls to outside services: the platform's `fetch`, or the one `createRuntime({ fetch })` gave. */
  fetch: typeof fetch;
  resources: Resources;
  /** Ports a read may use, such as an embedder; the store stays read-only. */
  adapters: Adapters;
  /** Who is reading; what they don't reach, the rules keep out already. */
  actor?: Actor;
  /** Where the reading is: its actor's `in`. */
  in?: string;
  /** What the app's features declare (as `Context.describe`): its Actions' inputs, its Views. */
  describe(): Description;
  /** What `work` works out from reads, kept until a commit changes something it read: asked again by `key` meanwhile, it answers at once. For what a rule works out on every op from data that changes rarely (who reaches what). Only the owner keeps it, for its rules (`guard`, `labels`); work that reads through any other context just runs. `key` names everything the result depends on besides what it reads. */
  kept<T>(key: string, work: (ctx: ReadContext) => Promise<T>): Promise<T>;
  /** Calls an unrecorded Action (`record: false`), another feature's or this one's, with a read-only context: it reads, and records what it used, but anything it writes fails. How a query or View uses what another feature does (an embedding) without importing its code. */
  call<R = unknown>(action: AppName<"actions">, input?: unknown): Promise<R>;
}
```

What a query (and, read-only, anything rendering) can reach: reads, never writes.

### RemoteOptions

```ts
import type { RemoteOptions } from "pairz";
type RemoteOptions = {
  /** A developer key (`Authorization: Bearer`); none: the browser's cookie, from the app's page. */
  key?: string;
  /** Over the socket (by default), or over HTTP: the REST API, a watch a server-sent stream. */
  over?: "socket" | "http";
  /** Its front ends, to `observe` Views here (none by default). */
  features?: Features;
  /** What it calls the app with: the platform's `fetch` unless said (a runtime's own, in tests). */
  fetch?: typeof fetch;
}
```

How a script connects to an app by its address (see `connect`).

### Render

```ts
import type { Render } from "pairz";
type Render = (name: string, item: unknown, options?: RenderOptions) => Promise<unknown>
```

Renders through the View with this name; undefined when there is none.

### RenderOptions

```ts
import type { RenderOptions } from "pairz";
type RenderOptions = {
  viewer?: Viewer;
  hints?: Record<string, unknown>;
}
```

### Reshape

```ts
import type { Reshape } from "pairz";
type Reshape = {
  collection: string;
  /** The collection they move to, when its name changed: each goes as it's made, its `_id` the same. */
  to?: string;
  /** Those it concerns, when not all. */
  where?: Filter;
  /** The document as it's stored now; undefined: it stays as it is. It only looks at the one it's given, and answers the same for it again: given what it made, undefined. */
  doc(doc: Doc): Doc | undefined;
  /** The document as the release before stored it, for going back (`unshape`). */
  back?(doc: Doc): Doc | undefined;
}
```

One collection's documents, made what this release reads.

### Resources

```ts
import type { Resources } from "pairz";
type Resources = Record<string, Record<string, unknown>>
```

A named kind of declaration (agents, tools, …) mapped by name. Opaque to the
runtime. A later feature patches an earlier one's entries: objects merge field
by field, `null` removes, anything else replaces.

### Route

```ts
import type { Route } from "pairz";
type Route = ((request: Request, ctx: RouteContext) => Response | Promise<Response>) & {
  crossOrigin?: boolean;
}
```

A feature's HTTP: a plain function from a `Request` to a `Response`. Routes
deal with HTTP; the work is an Action's, called with plain data. The
request is as the browser sent it, on the site it asked for (the front's
host) and under the app's base (`/o/<org>/x` is `/x`). What it throws is
answered as an error (`failure`'s code: 400, 401, 403, 404, 429, else 500).
A route takes a WebSocket with `ctx.upgrade()`.

A route with `crossOrigin: true` checks `Origin` itself and reads no
session cookie (`actor` is anonymous, `cookies.get` returns nothing): the
runtime's cross-site refusal (`crossSite`) doesn't stand before it, so a
protocol route with no cookies (such as MCP's) can answer `Origin`s of its
own choice.

### RouteContext

```ts
import type { RouteContext } from "pairz";
type RouteContext = {
  /** The runtime, as trusted code: what a route calls runs as the actor it names, or the system. */
  runtime: Owner;
  /** Who the request is, as features' `who` say: `{ kind: "anonymous", id: "" }` when none does. */
  actor: Actor;
  /** The pattern's named groups (`:name`) and wildcards (`0`…), as the URL has them (still encoded). */
  params: Record<string, string>;
  /** The path the app is under for this request: the base a router set on it (`/o/acme`, see units.ts), else `page.base`; "" at the root. The request's own path is already within it. */
  base: string;
  /** The request's cookies, and this route's to set and clear on its response. */
  cookies: Cookies;
  /** Takes the request's WebSocket upgrade (a GET with `upgrade: websocket`): its socket, and the response the route answers with, as it is. `protocol` is the one the route speaks of those the request offers (`sec-websocket-protocol`). Whatever listens completes it: `Deno.serve(runtime.fetch)`, or `listen` from `pairz/web/node` (on Node, Bun and Deno). It throws `invalid` (400) for a request that isn't an upgrade, or doesn't offer `protocol`. A route that refuses a socket answers before calling it. */
  upgrade(options?: { protocol?: string }): { socket: RouteSocket; response: Response };
}
```

What a route is given beside its request.

### RouteSocket

```ts
import type { RouteSocket } from "pairz";
type RouteSocket = {
  /** The subprotocol the route chose (`upgrade({ protocol })`), or `""`. */
  readonly protocol: string;
  readonly readyState: number;
  readonly bufferedAmount: number;
  binaryType: "arraybuffer" | "blob";
  onopen: ((event: globalThis.Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  onerror: ((event: globalThis.Event) => void) | null;
  addEventListener: EventTarget["addEventListener"];
  removeEventListener: EventTarget["removeEventListener"];
  send(data: string | ArrayBuffer | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
}
```

A route's WebSocket (`ctx.upgrade`): a browser's `WebSocket`, as far as
these go. It opens once the route's response is sent. `bufferedAmount` is
what it has still to send: a route relaying from something faster waits
for it to fall before sending more.

### Row

```ts
import type { Row } from "pairz";
type Row = Record<string, unknown>
```

A row a SQL statement returned, as the database driver gives it.

### Runtime

```ts
import type { Runtime } from "pairz";
type Runtime = Owner
```

### Runtimes

```ts
import type { Runtimes } from "pairz";
type Runtimes = {
  /** The runtime of `id`, opened if it isn't; undefined when `open` says there's none. */
  get(id: string): Promise<Runtime | undefined>;
  /** The runtime of `id` if it's open now: never opens it (or counts as its use). */
  peek(id: string): Runtime | undefined;
  /** Opens `id`, for a request about to ask it something. To a browser navigating, answers the page that says it's opening (and asks again by itself) when that takes over 2 seconds; `name` says what its reader may know it as. Nothing for anyone else, who waits, and once it's open. */
  opening(request: Request, id: string, name?: () => string | undefined | Promise<string | undefined>): Promise<Response | undefined>;
  /** Every runtime open now, by id. */
  entries(): [string, Runtime][];
  /** Closes the runtime of `id` (each giving its running work `drain` ms, see `Runtime.close`); without an id, every one, and the pool opens no more. */
  close(id?: string, options?: { drain?: number }): Promise<void>;
  /** Answers a request with its unit's runtime, opened if it isn't: the unit given, else the first `unitOf` finds. A 404 when there's none. */
  fetch(request: Request, unit?: Unit | string): Promise<Response>;
  /** Ends an actor in every unit open now (`Runtime.disconnect`): their sockets, tickets and streams, as at their sign-out from the app. */
  disconnect(actor: Actor): void;
}
```

Runtimes by id, opened when first used and closed when idle.

### SCALE

```ts
import { SCALE } from "pairz";
const SCALE: Readonly<Record<number, number>>
```

How many callers' worth each network counts as, by its prefix's length:
an IPv4 address and an IPv6 /64 are one caller; an IPv4 /24 eight (a
mobile carrier's addresses are many people's); an IPv6 /56 four (one
home's), a /48 eight (one site's, which a tunnel broker hands out free:
more than a home, but well under what a line takes from everyone). One
that can't be read (`unvouched`, 0) is one.

### ScheduleDef

```ts
import type { ScheduleDef } from "pairz";
type ScheduleDef = ({ cron: string; timezone?: string; every?: never; once?: never } | { every: number | string; cron?: never; once?: never } | { once: true; cron?: never; every?: never }) & {
  call: string;
  input?: unknown;
  /** Further attempts when a run fails (2), after 10 s, 30 s, 90 s… */
  retries?: number;
}
```

A declared schedule: an Action to call, with its input, by a cron
expression (in a timezone; UTC by default), every so long, or once
(`once: true`): as soon as the runtime starts with it, and never again
while it's declared as it is (a migration of what's kept). One that
didn't finish, its attempts spent, runs again the next time the runtime
starts; one declared otherwise (another input) runs again too. Its Action
must be safe to run again: an owner stopping mid-run runs it again. A
one-off at a time belongs to the code that wants it (`ctx.schedule`).

### ScheduleOptions

```ts
import type { ScheduleOptions } from "pairz";
type ScheduleOptions = When & {
  /** The timer's id: scheduling the same id again replaces it. By default, one from the call scheduling it and its place among its timers, so a retried call replaces its own timers rather than adding more. */
  id?: string;
  retries?: number;
}
```

What `ctx.schedule` takes besides the Action and its input.

### SchedulePatch

```ts
import type { SchedulePatch } from "pairz";
type SchedulePatch = {
  call?: string;
  input?: unknown;
  cron?: string | null;
  timezone?: string | null;
  every?: number | string | null;
  once?: true | null;
  retries?: number | null;
}
```

A later feature's change to a declared schedule: fields to set, and `null` to remove one.

### Scheduled

```ts
import type { Scheduled } from "pairz";
type Scheduled = {
  timer: string;
  at: string;
}
```

What a call made by time knows of it: its timer, and the time this occurrence was due.

### Scope

```ts
import type { Scope } from "pairz";
type Scope = {
  call?: string[];
  query?: string[];
  view?: string[];
  read?: string[];
  write?: string[];
}
```

What an actor holding someone's credential (a developer key, later an
OAuth token) may use from outside, by exact name: Actions it calls,
queries it runs (`message.conversation`), Views it has rendered, and
collections it reads and writes directly. No wildcards: a later Action
is never in it by accident.

### Snapshot

```ts
import type { Snapshot } from "pairz";
type Snapshot = {
  resource: Attributes;
  metrics: Metric[];
}
```

Everything held, as cumulative totals since the start.

### Stage

```ts
import type { Stage } from "pairz";
type Stage = { $match: Filter } | { $group: { _id: Expr | Record<string, Expr> } & Record<string, unknown> } | { $sort: Record<string, 1 | -1> } | { $skip: number } | { $limit: number }
```

### Stats

```ts
import type { Stats } from "pairz";
type Stats = {
  /** Database round trips (0 for memory). */
  roundTrips: number;
  /** Processor deliveries and timer occurrences not yet finished. */
  pending: number;
  /** Jobs sent to executors. */
  jobs: number;
  /** Calls executors made to the owner, each carrying one or more ops. */
  calls: number;
  /** Executors connected and ready for jobs. */
  executors: number;
  /** Browsers connected, as people. */
  browsers: number;
  /** Reads answered from the owner's cache, and reads that went to the store. */
  hits: number;
  misses: number;
}
```

### Store

```ts
import type { Store } from "pairz";
type Store = Reader & {
  /** Claims ownership: bumps the fencing epoch. A previous owner can no longer commit. */
  open(): Promise<{ epoch: number }>;
  /** Runs `work` as one atomic, fenced transaction and returns its result with the committed events. Throws `fenced` if another owner claimed the store. `positions` (Processor positions) are saved with the commit. `maintenance`: a transaction for maintenance SQL (`execute`). It runs alone (the writes running end first, and the next wait for it), and a store may run it on a connection of its own. */
  transaction<T>(epoch: number, work: (tx: Transaction) => Promise<T>, options?: { positions?: Record<string, number>; maintenance?: boolean }): Promise<{ result: T; events: Event[] }>;
  /** Each Processor's saved position: the last event it has finished with. */
  positions(): Promise<Record<string, number>>;
  /** Optional: runs writes with their events as a single fenced, atomic command. Returns what the collection API reports for each write, the committed events and, for each write, the documents it changed (so the owner's cache can follow them). Returns undefined when it can't run these writes that way; the owner then uses a transaction. */
  command?(epoch: number, command: Command): Promise<{ results: unknown[]; events: Event[]; changes: Change[][] }> | undefined;
  /** Optional: lets an adapter present each collection natively, for example as a SQL view. */
  describe?(collections: Record<string, JSONSchema>): void | Promise<void>;
  /** Optional, for maintenance and inspection tools: runs one read-only SQL statement on committed state, with `params` bound ($1, ?1…), and returns at most `limit` rows, fetching none that would pass `bytes`; `timeout` (ms) cancels it. A SQL store has it, refusing it where SQL could reach other tenants' data, and leaving nothing of it on a connection the store's other work shares. */
  inspect?(sql: string, params?: unknown[], options?: { limit?: number; timeout?: number; bytes?: number }): Promise<Inspected>;
  /** Makes the declared indexes (and drops ones no longer declared). A field's type is what its schema guarantees, so a filter on it may compare it as that type alone. Answers once the store serves, with `rest` where some are still to make over much that's there already: the owner calls it once it's open, and reads do without them until they're made. */
  index?(collections: Record<string, IndexSpec[]>): void | Promise<void | { rest(): Promise<void> }>;
  /** Optional, for the owner's retention sweep (retain.ts): makes what `Transaction.dropPayloads` finds calls by (a SQL store's index on them), where it's missing or a build cut short left it unusable. The owner asks before it first sweeps, and only when some Action has `retain`: a log no one sweeps never pays for it. Asked again, once it's there, it does nothing. */
  indexPayloads?(): Promise<void>;
  /** Optional, for the owner as it starts (actor-migration.ts): rewrites the actors on the record made before actors kept their facts (1.0.0-rc.100 and older: one that came `via` someone and says no `behalf`, or works `for` someone who did; a store may hand `rewrite` more, it says which are). Each such event's `actor`, and a `processor.failed` event's `data.actor`, becomes what `rewrite` answers for it (undefined: it stays; it never throws). A batch at a time, so a long log and its largest actors are never held at once, each fenced as a commit is (by `owner`, the epoch `open` gave). It keeps the last event it looked at, and asked again looks only after it: what an owner wrote since, one of before rolled back to included. Answers how many events it changed. */
  migrateActors?(owner: number, rewrite: (actor: Actor) => Actor | undefined): Promise<number>;
  /** Round trips to the backing database (0 for memory), for measurement. */
  roundTrips(): number;
  close(): Promise<void>;
}
```

### TIMERS

```ts
import { TIMERS } from "pairz";
const TIMERS: "sys.timers"
```

### Timer

```ts
import type { Timer } from "pairz";
type Timer = {
  _id: string;
  call: string;
  input?: unknown;
  cron?: string;
  timezone?: string;
  /** Milliseconds between runs. */
  every?: number;
  /** When it's next due (ISO); none once a one-off has fired. */
  at?: string;
  retries: number;
  /** Declared by a feature: the owner keeps it as the features declare it. */
  declared?: true;
  /** Declared to run once: kept after it ran (without `at`), so the same declaration never runs it again; `running` stays until it's done. */
  once?: true;
  /** A failed occurrence's next attempt: it calls again as that occurrence, its `_id`. */
  retry?: true;
  /** Occurrences called and maybe not yet finished: the owner looks again after a restart. */
  running?: string[];
  /** Who set it: its occurrences run as them (declared ones as the system). */
  actor?: Actor;
}
```

A timer, as `sys.timers` holds it.

### TransactionScope

```ts
import type { TransactionScope } from "pairz";
type TransactionScope = {
  db: {
    collection<T = unknown, C extends AppName<"collections"> = AppName<"collections">>(name: C): Collection<AppDocument<C, T>, C>;
  };
  graph: Omit<Graph, "edges">;
  emit(type: string, data?: Record<string, unknown>, options?: EmitOptions): void;
  /** Sets a timer with the transaction's writes, and returns its id (see `Context.schedule`). */
  schedule(action: string, input: unknown, when: ScheduleOptions): string;
  /** Removes a timer with the transaction's writes. */
  unschedule(id: string): void;
  /** Calls an atomic Action (`atomic: true` or `transaction: true`), this feature's or another's, in this transaction: its reads see the transaction's writes, and what it writes, emits and schedules commits with them, or rolls back with them. Checked as `ctx.call` is, as this code's actor: its `allow` and its input; one that isn't atomic, or isn't there, is refused before any of it runs, and that ends nothing. Once it runs, its failure ends the transaction, as a failed op does. A recorded one's `action.started` and `action.completed` commit with it too, so a retry after a rollback runs it again, and one after a commit answers from the record. Its id is named as `ctx.call`'s is. Calls run one at a time, in the order they're made. */
  call<R = unknown>(action: AppName<"actions">, input?: unknown): Promise<R>;
}
```

Multi-operation atomic work, like MongoDB's `session.withTransaction`.
Inserts, links, unlinks, emits and writes with `{ writeConcern: { w: 0 } }`
are sent with the next op or the commit, so an error from one surfaces
there (it still aborts the whole transaction). Work made only of them is
one call, which a store may run as a single statement.

An op that fails, a write the rules refuse included, ends the transaction:
it rolls back, and its later ops fail ("The transaction is closed."), even
when the error is caught. It holds the store's writer, so keep slow work out
of it: one whose code sends no op for 5 seconds after its last answer rolls
back too. An op that is slow itself, or waits for the writer, doesn't count.

Another feature's Action joins it through `call`, when it's `atomic`.

### Transport

```ts
import type { Transport } from "pairz";
type Transport = HypervisorOptions["transports"][number]
```

### UNIT_ID

```ts
import { UNIT_ID } from "pairz";
const UNIT_ID: RegExp
```

An id a request may name: letters, digits, `_`, `-` and `.`, a letter or digit first, 128 at most.

### UNVOUCHED

```ts
import { UNVOUCHED } from "pairz";
const UNVOUCHED: "unvouched"
```

Calls whose address can't be read, all counted as one.

### Unacknowledged

```ts
import type { Unacknowledged } from "pairz";
type Unacknowledged = {
  acknowledged: false;
}
```

What a write with `{ w: 0 }` returns when nobody waited for its answer.

### Unit

```ts
import type { Unit } from "pairz";
type Unit = {
  id: string;
  base: string;
}
```

A unit a request is for: its id, and the path it's reached under ("/": the root).

### UnitOf

```ts
import type { UnitOf } from "pairz";
type UnitOf = (request: Request) => Unit | string | undefined | null | Promise<Unit | string | undefined | null>
```

What says which unit a request is for: the unit, its id alone (at the root), or none.

### UpdateResult

```ts
import type { UpdateResult } from "pairz";
type UpdateResult = {
  acknowledged: true;
  matchedCount: number;
  modifiedCount: number;
  upsertedCount: number;
  upsertedId: string | null;
}
```

### UsageEntry

```ts
import type { UsageEntry } from "pairz";
type UsageEntry = {
  [field: string]: unknown;
  /** What kind of use: `llm`, `embeddings`, `search`, `computer`. */
  type: string;
  /** What was used: a model, a tool, a size of computer. */
  subject: string;
  /** The catalog entry it was rated by, when no rate named it. */
  catalog?: string;
  /** How much of each unit: tokens, seconds, calls. */
  quantities: Record<string, number>;
  /** Whose use it was: the agent, space, thread and person, and what else code says. */
  tags?: Record<string, string>;
  cost?: number;
  price?: number;
  /** The cost and the price of each unit. */
  costs?: Record<string, number>;
  prices?: Record<string, number>;
  /** What caching saved, less what writing the cache cost more. */
  saved?: {
    cost?: number;
    price?: number;
  };
  /** What rated each: the app, or the catalog and its date. */
  rated?: Record<string, unknown>;
  /** What nothing could rate: `cost`, `price`. */
  unpriced?: string[];
  /** The price rule that set its price, when one did (see prices.ts). */
  rule?: string;
  /** Rules of other installs that matched it too, and gave way to the first installed. */
  clashes?: string[];
  /** On a correction: the `_id` of the entry it corrects. */
  corrects?: string;
  /** The use failed: nothing says how much of it there was. */
  failed?: true;
  /** When. One later than the event that records it is given that event's time, and an event keeps its entries in order of theirs (reads by time find them by both). */
  at: string;
}
```

One use: what of, how much, for whom and at what money (USD). Written once,
with its event, and never changed: a correction is another event's entry,
which names the one it corrects.

### Use

```ts
import type { Use } from "pairz";
type Use = {
  /** Anything else about it: what rated it (`rated`), what caching saved… */
  [field: string]: unknown;
  /** What kind of use: `llm`, `embeddings`, `search`, `computer`. */
  type: string;
  /** What was used: a model, a tool, a size of computer. */
  subject: string;
  /** The catalog entry it was rated by, when no rate named it. */
  catalog?: string;
  /** How much of each unit: tokens, seconds, calls. */
  quantities: Record<string, number | undefined>;
  /** Whose use it was. The runtime fills in who acted (`agent`, `person`) and where (`space`, `thread`); one given here stays. */
  tags?: Record<string, string>;
  /** What it cost, and what's charged for it (USD); by part, too. None: not known. */
  cost?: number;
  price?: number;
  costs?: Record<string, number>;
  prices?: Record<string, number>;
  /** It failed, and nothing says how much was used. */
  failed?: true;
  /** The `_id` of the entry whose cost and price it puts right: no tags are filled in. */
  corrects?: string;
  /** When, as an ISO time (now, by default). */
  at?: string;
}
```

A use, as code says it: what and how much. The runtime adds whose it was, and when.

### ViewCollection

```ts
import type { ViewCollection } from "pairz";
type ViewCollection<T, C extends string = AppName<"collections">> = {
  find(filter?: Filter, options?: FindOptions): Read<WithId<T>[]>;
  findOne(filter?: Filter, options?: FindOptions): Read<WithId<T> | null>;
  countDocuments(filter?: Filter): Read<number>;
  aggregate<R = Record<string, unknown>>(pipeline: Pipeline): Read<R[]>;
  nearest(vector: number[], options?: NearestOptions): Read<(WithId<T> & { _score: number })[]>;
  query<R = unknown>(name: LocalQuery<C>, params?: unknown): Read<R>;
  /** From a handler (a click, a form's submit), a write of the viewer's own, as REST and the socket write: under the rules (a rule must speak for the collection's writes), checked against its schema, recorded as theirs. `update` is an update document (`$set`, `$inc`…), or the fields to set. A View never writes while it renders, nor when it's rendered once. */
  insertOne(doc: T & { _id?: string }): Promise<{ acknowledged: true; insertedId: string }>;
  updateOne(filter: Filter, update: Update | Partial<T>, options?: { upsert?: boolean }): Promise<UpdateResult>;
  replaceOne(filter: Filter, doc: T, options?: { upsert?: boolean }): Promise<UpdateResult>;
  deleteOne(filter: Filter): Promise<DeleteResult>;
}
```

A collection's reads inside a View: the same reads, answered as `Read`s.

### ViewContext

```ts
import type { ViewContext } from "pairz";
type ViewContext<Shown = unknown> = {
  db: {
    collection<T = unknown, C extends AppName<"collections"> = AppName<"collections">>(name: C): ViewCollection<AppDocument<C, T>, C>;
  };
  resources: Resources;
  /** The name of the View being rendered. */
  name: string;
  viewer?: Viewer;
  /** Who it renders as; what they don't reach, the rules keep out already. */
  actor?: Actor;
  /** Where it's shown: its actor's `in`. */
  in?: string;
  /** What the caller asked for (`mode`: a density, …). Open-ended. */
  hints: Record<string, unknown>;
  /** What the app's features declare (as `Context.describe`); a View the runtime runs has it. */
  describe?(): Description;
  /** Renders `item` through the View named `name`, and exactly that one; undefined when there is none. Observed, the shown View is a part of its own: it runs again on its own when what it read changes (see `Owner.observe`). */
  show(name: ViewName, item: unknown, hints?: Record<string, unknown>): Shown;
  /** Calls an Action, from a handler in what the View returns (a key, a click). A View being observed can; one rendered once has no handlers. */
  call<R = unknown>(action: AppName<"actions">, input?: unknown): Promise<R>;
  /** Commits an event, from a handler, as `call` does: for Processors to react to. */
  emit(type: string, data?: Record<string, unknown>): Promise<void>;
}
```

What a View gets. `Shown` is what showing another View returns (text, an element).

### ViewDef

```ts
import type { ViewDef } from "pairz";
type ViewDef = (item: any, ctx: ViewContext<any>) => unknown
```

A View: an item in, what it presents out. Its context says what showing another View returns.

### ViewName

```ts
import type { ViewName } from "pairz";
type ViewName = AppName<"views"> | (string & {})
```

Known View names complete in an editor. A host can supply another View at runtime.

### Viewer

```ts
import type { Viewer } from "pairz";
type Viewer = {
  name: string;
  kind?: string;
  label?: string;
  email?: string;
}
```

Who looks: a View renders relative to it (your own messages, your bubbles).
`name` is who they are (a person's id); `label` what they're shown as, when
it isn't that (a person's own name); `email`, where the host knows it, the
address they signed in with (what shows them when they have no name).

### Views

```ts
import type { Views } from "pairz";
type Views = Record<string, ViewDef>
```

Views present data. A feature registers each under a name, which says what
it shows: a collection's name, `tool:<name>`, a named datum; a place
prefixes it where the same thing is shown in several (`llm.message`,
`web.message`). The runtime gives names no meaning; for a name, the last
feature's View wins.

### Watcher

```ts
import type { Watcher } from "pairz";
type Watcher<T> = (rows: WithId<T>[], error?: Error & { code?: string }) => void
```

What a watch is told: the rows now; failing, none, and why.

### When

```ts
import type { When } from "pairz";
type When = { at: string | number | Date; cron?: never; every?: never; timezone?: never } | { cron: string; timezone?: string; at?: never; every?: never } | { every: number | string; at?: never; cron?: never; timezone?: never }
```

When a run-time timer calls: once at a time, by a cron expression, or every so long.

### Who

```ts
import type { Who } from "pairz";
type Who = (request: Request, ctx: WhoContext) => Actor | null | undefined | Promise<Actor | null | undefined>
```

Who a request is, by a credential its feature knows (a session's cookie, a
key in `Authorization`): the actor it proves, or nothing, for the next
feature's to say. A request with no credential of its own costs nothing
here: each feature reads its credential first, and asks only when there is one.

### WhoContext

```ts
import type { WhoContext } from "pairz";
type WhoContext = {
  resources: Resources;
  /** The request's cookies, by their plain names (see `Cookies`). */
  cookies: Pick<Cookies, "get">;
  /** Runs a named query as the system, kept a few seconds per query and params. */
  query<R = unknown>(name: AppName<"queries">, params?: unknown): Promise<R>;
  /** Calls an Action as the system: what a credential's use changes (a key's last use). */
  call<R = unknown>(action: AppName<"actions">, input?: unknown): Promise<R>;
}
```

What `who` is given beside the request.

### WithId

```ts
import type { WithId } from "pairz";
type WithId<T> = T & {
  _id: string;
}
```

### WorkerJob

```ts
import type { WorkerJob } from "pairz";
type WorkerJob = {
  output: ReadableStream<Uint8Array>;
  done: Promise<void>;
}
```

A job a worker is doing: its output as it comes, and when it's done.

### WorkerKind

```ts
import type { WorkerKind } from "pairz";
type WorkerKind = {
  admit: string;
  ready?: string;
  gone?: string;
  workloads: string[];
}
```

A kind of worker a feature declares: a program that isn't feature code but
does its work (a computer running commands), connecting to the owner over
Oxian as executors do. It presents `<kind>:<secret>`. `admit` is an Action
(run as the system) that says who it is, `{ id }`, or refuses it (null);
`ready` and `gone`, Actions too, hear it connect and leave (`{ id }`).
Feature code sends it jobs by kind and id (`ctx.workers`); it's sent only
its `workloads`, and asks the owner for nothing.

### Workers

```ts
import type { Workers } from "pairz";
type Workers = {
  /** Sends one a job: `workload`, with `input` (JSON). Fails with code `offline` when none with that id is connected; the job stops with `signal`, or the work that sent it. */
  dispatch(kind: string, id: string, workload: string, input?: unknown, options?: { signal?: AbortSignal }): Promise<WorkerJob>;
  /** A job whose output is one JSON value: that value. */
  call<R = unknown>(kind: string, id: string, workload: string, input?: unknown, options?: { signal?: AbortSignal }): Promise<R>;
}
```

Workers of the kinds features declare, by kind and id (see `WorkerKind`).

### WriteKind

```ts
import type { WriteKind } from "pairz";
type WriteKind = "insert" | "update" | "replace" | "delete"
```

A write, as a guard is told it.

### WriteOptions

```ts
import type { WriteOptions } from "pairz";
type WriteOptions = {
  writeConcern?: {
    w?: number;
  };
}
```

`w: 0`, as in MongoDB, asks for no answer. In a transaction the write then
goes to the owner with the next op or the commit, and returns at once;
outside one there is nothing to batch it with, so it is acknowledged.

### Written

```ts
import type { Written } from "pairz";
type Written = {
  /** What it returned (`RETURNING`), at most `limit`; none when `repeated`. */
  rows: Row[];
  truncated: boolean;
  /** Rows it inserted, updated or deleted, in every table. */
  changed: number;
  /** Its audit event. */
  event: Event;
  /** It was on record already, by its id: nothing ran. */
  repeated?: true;
}
```

### allows

```ts
import { allows } from "pairz";
function allows<I>(allow: (actor: Actor, input: I) => boolean, actor: Actor, input: I): boolean
function allows<I>(allow: (actor: Actor, input: I, ctx: AllowContext) => boolean | Promise<boolean>, actor: Actor, input: I, reads: (who: Actor) => AllowContext): boolean | Promise<boolean>
function allows<I>(allow: (actor: Actor, input: I, ctx: AllowContext) => boolean | Promise<boolean>, actor: Actor, input: I, reads?: (who: Actor) => AllowContext): boolean | Promise<boolean>
```

Whether an Action's (or a query's, an event's) `allow` lets `actor` in: an
agent only when it lets in whom it works for (`for`) too, so an agent never
reaches what its person couldn't call. The runtime asks it wherever an
actor calls: from outside, and in code acting for someone (`ctx.call`).

### atPath

```ts
import { atPath } from "pairz";
function atPath(prefix: string): UnitOf
```

`<prefix>/<id>` and `<prefix>/<id>/…`: that unit, under `<prefix>/<id>`.

### behalfOf

```ts
import { behalfOf } from "pairz";
function behalfOf(actor: Actor | undefined): Actor | undefined
```

Who works on the principal's behalf in an actor's work, as they are
(`own`): the actor itself, when it works for someone (`for`) or is anyone
but a person, a contact or the system; else who did before it (`behalf`);
else the actor itself, when it acts through a key or as something set it
going (`origin`). None: the principal's own work. The nearest is kept:
one before it is the record's (`cause`). Each feature reads what it set on
its own (which of its own works, and where).

### bodyOf

```ts
import { bodyOf } from "pairz";
function bodyOf(request: Pick<Request, "body" | "headers">, most: number): Promise<Uint8Array | undefined>
```

A request's body, or a response's, `most` bytes at most: undefined past it, said by its
`content-length` before anything is read, or found while reading, which
stops there (the rest is never read).

### byCollection

```ts
import { byCollection } from "pairz";
function byCollection(rules: Record<string, Guard>): Guard & { readonly collections: string[] }
```

A feature's guard, by collection: each collection's rule (`{ sale: … }`), and no
rule (`undefined`) for any other collection, so other features' rules decide
those. A large rule goes in a file of its own (`lib/guards/sale.ts`). It says
which collections it rules (`collections`), so `describe` can list them.

### byCookie

```ts
import { byCookie } from "pairz";
function byCookie(name: string, at?: string): UnitOf
```

The unit a cookie names (`name`, or `__Host-<name>` over https), under
`<at>/<id>` (`at`: the prefix `atPath` reaches it by, so its page shows
the address that needs no cookie), or at the root without `at`.

### byEvent

```ts
import { byEvent } from "pairz";
function byEvent(actor: Actor | undefined): boolean
```

Whether something that happened started an actor's work, not a person (`byEvent`).

### byHost

```ts
import { byHost } from "pairz";
function byHost(find: (host: string) => string | undefined | null | Promise<string | undefined | null>): UnitOf
```

The unit `find` says a request's host is (its name, without the port), at the root.

### callerFrom

```ts
import { callerFrom } from "pairz";
function callerFrom(request: Request, caller: CallerSettings | undefined, exempt?: string[]): Caller | undefined
```

Who calls, by the app's `caller` settings; undefined without them (nothing goes by address).
`exempt` are CIDR ranges (a feature's, for what it serves) whose callers aren't limited by address.

### callerOf

```ts
import { callerOf } from "pairz";
function callerOf(ctx: {
  resources: Record<string, unknown>;
}): CallerSettings | undefined
```

How the app knows who's calling: its `caller` resource, if it has one.

### callerProblem

```ts
import { callerProblem } from "pairz";
function callerProblem(caller: CallerSettings | undefined): string | undefined
```

What's wrong with how a feature reads who's calling, if anything (checked when the app starts).

### carryFrom

```ts
import { carryFrom } from "pairz";
function carryFrom(to: Request, from: Request): Request
```

A request made from another keeps where it came from: its address (as the
socket said it) and its front's word, which routes never see as a header.
For a route making a request on someone's behalf. Returns `to`.

### checkBlobId

```ts
import { checkBlobId } from "pairz";
function checkBlobId(id: unknown): string
```

The id, when it is a blob's; else `invalid`. Stores check it before they look anything up.

### checkFilter

```ts
import { checkFilter } from "pairz";
function checkFilter(filter: Filter): void
```

Throws for anything the reference doesn't implement, before reading any
document, as the SQL stores do when they translate the filter. A `$regex`
outside what every store reads alike is `invalid`.

### clientAddress

```ts
import { clientAddress } from "pairz";
function clientAddress(request: Request): string | undefined
```

The address a request came from, as its socket says; undefined when nothing says.

### connect

```ts
import { connect } from "pairz";
function connect(url: string, options?: RemoteOptions): Promise<Client>
function connect(options: ClientOptions): Client
function connect(first: string | ClientOptions, remote?: RemoteOptions): Client | Promise<Client>
```

Connects to an app at `url` (`https://mobizap.app`, or an org's
`https://compass.app/o/acme`) as whoever `key` is (none: the browser's
cookie): over its socket, once it's connected; or over HTTP (`over:
"http"`), at once.

A client over Oxian's `transport` (with a `ticket` for each connection), or over a `link`.

### contacts

```ts
import { contacts } from "pairz";
function contacts(actor: Actor): boolean
```

A contact: someone outside the org talking to an app's agents (a WhatsApp
customer), or an agent working for one.

### contactsPool

```ts
import { contactsPool } from "pairz";
function contactsPool(most?: number): ContactsPool
```

A pool of contacts' connections for runtimes on one listener (see `ContactsPool`).

### cookieSafe

```ts
import { cookieSafe } from "pairz";
function cookieSafe(value: unknown): value is string
```

Whether a value is one a cookie can keep as it is.

### countedOf

```ts
import { countedOf } from "pairz";
function countedOf(address: string): string | undefined
```

What an address the network gave (a socket's peer, as the listener saw it)
is counted as, as `callerFrom` counts a front's: IPv4 by itself, IPv6 by
its /64. Undefined when it isn't an address.

### createExecutor

```ts
import { createExecutor } from "pairz";
function createExecutor(options: {
  features: Features;
  transport: WorkerOptions["transport"];
  id?: string;
  capacity?: number;
  /** The owner's executor key, for remote transports. */
  key?: string;
  /** Where feature code (`ctx.metrics`) and this executor record metrics. */
  metrics?: Metrics;
  /** What feature code (`ctx.fetch`) calls outside services with (default: the platform's). */
  fetch?: typeof fetch;
  /** Its runtime runs in test mode: feature code sees `ctx.testMode`. */
  testMode?: boolean;
}): Executor
```

### createMetrics

```ts
import { createMetrics } from "pairz";
function createMetrics(options?: {
  /** Who is measured: `service.name`, `service.instance.id`… */
  resource?: Attributes;
  exporters?: Exporter[];
  /** How often to export, in ms (60 s). Hosts without timers (Workers) call `flush` instead. */
  interval?: number;
}): Metrics & { collect(): Snapshot; flush(): Promise<void>; close(): Promise<void> }
```

### createOwner

```ts
import { createOwner } from "pairz";
function createOwner(options: {
  store: Store;
  features: Features;
  transports: Transport[];
  /** Executors connecting over a remote transport must present this key. */
  key?: string;
  /** Where large values live; by default, in the store itself. */
  blobs?: Blobs;
  /** Strings over this many bytes become blobs (default 16 KiB). */
  blobThreshold?: number;
  /** The read cache's size, and how many answers the rules work out it keeps (`kept`: see kept.ts), or false to read the store every time. */
  cache?: { documents?: number; queries?: number; kept?: number } | false;
  /** Where the owner records its metrics (jobs, ops, commits, events, lag, cache). */
  metrics?: Metrics;
  /** What feature code (`ctx.fetch`) calls outside services with (default: the platform's). */
  fetch?: typeof fetch;
  /** What timers run on (the system's by default; `manualClock` in tests). */
  clock?: Clock;
  /** How much browsers may hold (see browsers.ts): contacts' caps, a pool shared with others. */
  browsers?: BrowserLimits;
  /** What's told of what looks wrong at startup (a schema that names no fields…): each message, once a process, on the console by default; `false` tells nothing. */
  warn?: ((message: string) => void) | false;
  /** How often an owner that hasn't committed since makes sure it still holds its store, in ms (5 000 by default): an empty fenced transaction, which another owner's `open` makes fail, so an idle owner finds out it was taken over (`lost`) without waiting for its next write. On the `clock`. `false` never checks: a store no other process can open. */
  fenceCheck?: number | false;
  /** How long the record keeps what Actions' calls were given and answered, for those that don't say (`ActionDef.retain`): a duration ("30d", "12h") or ms, an hour at least. Without it, for good. See retain.ts. */
  retain?: string | number;
  /** How often, in ms, the owner drops what's past `retain` (an hour by default), on the `clock`: at start, then so often, a batch at a time. */
  retainSweep?: number;
  /** Test mode, for a server an app's end-to-end tests drive on this machine (see fetch.ts): it answers this machine's requests alone, and lifts what keeps one person from asking too much: tickets a minute, browsers at once, and what features count (`ctx.testMode`: sign-in's tries). It doesn't start where the app's `links` origin is public. */
  testMode?: boolean;
  /** Told when what an older release stored is about to be made what this one reads. */
  upgrading?: () => void;
}): Promise<Owner>
```

### createRuntime

```ts
import { createRuntime } from "pairz";
function createRuntime(options: {
  store: Store;
  features: Features;
  /** Executors in this process (default 1). */
  executors?: number;
  /** More ways for executors to connect, for example Oxian's WebSocket transport. */
  transports?: Transport[];
  /** The key remote executors must present (a new one each start, unless said). */
  key?: string;
  /** Where large values live; by default, in the store itself. */
  blobs?: Blobs;
  /** Strings over this many bytes become blobs (default 16 KiB). */
  blobThreshold?: number;
  /** The owner's read cache size, or false to read the store every time. */
  cache?: { documents?: number; queries?: number } | false;
  /** Where the owner and these executors record metrics (`createMetrics`). */
  metrics?: Metrics;
  /** What timers run on: the system's by default, `manualClock` in tests. */
  clock?: Clock;
  /** What feature code (`ctx.fetch`) calls outside services with: the platform's, or a test's fake. */
  fetch?: typeof fetch;
  /** How much browsers may hold, past the defaults (see browsers.ts): each actor's sockets and tickets a minute, contacts' together, and a `contactsPool()` shared with other runtimes on the same listener. */
  browsers?: BrowserLimits;
  /** What's told of what looks wrong at startup (a schema that names no fields…): each message, once a process, on the console by default; `false` tells nothing. */
  warn?: ((message: string) => void) | false;
  /** How often, in ms, an owner that hasn't committed lately makes sure it still holds its store (5 000 by default), so an idle one finds out another took it over (`runtime.lost`); `false` never checks, for a store no other process can open. */
  fenceCheck?: number | false;
  /** How long the record keeps what Actions' calls were given and answered, for those that don't say (`ActionDef.retain`): a duration ("30d", "12h", "90m") or ms, an hour at least. Without it, for good. Past it, `input` and `result` go from their events, which stay. */
  retain?: string | number;
  /** How often, in ms, the owner drops what's past `retain` (an hour by default), on the `clock`: at start, then so often, a batch at a time. */
  retainSweep?: number;
  /** Test mode, for a server an app's end-to-end tests drive on this machine: it answers this machine's requests alone (anything else is refused, 403), and lifts what keeps one person from asking too much: tickets a minute (`browsers.tickets`), browsers at once (`browsers.sockets`), and what features count (`ctx.testMode`: sign-in's tries). It doesn't start where the app's `links` origin is public, and `listen` and `serve` serve it on a loopback address only. It trusts loopback: a proxy or a forwarder on this machine makes whoever it passes on this machine's, so it's never for a machine that has one passing outside traffic to the app. */
  testMode?: boolean;
  /** Told when opening it will take longer: what an older release stored is being made what this one reads (`reshapes`, `upgrades`). `runtimes` and `serve` give one to what opens it, and say so on the page people wait at. */
  upgrading?: () => void;
}): Promise<Runtime>
```

### defineAction

```ts
import { defineAction } from "pairz";
function defineAction<S extends JSONSchema, R = unknown>(def: ActionOptions<Infer<S>, R> & {
  input: S;
}): ActionDef
function defineAction<I = Record<string, never>, R = unknown>(def: ActionOptions<I, R> & {
  input?: never;
}): ActionDef
function defineAction(def: ActionDef): ActionDef
```

Declare an Action whose JSON Schema types its run and permission check.

Omit input for a parameterless Action, or type run's second parameter for pairz gen.

### defineCollection

```ts
import { defineCollection } from "pairz";
function defineCollection<S extends JSONSchema>(def: CollectionOptions<WithId<Infer<S>>> & {
  schema: S;
}): CollectionOptions<WithId<Infer<S>>> & { schema: S }
function defineCollection<T extends object>(def: CollectionOptions<T> & {
  schema?: JSONSchema;
}): CollectionOptions<T> & { schema: JSONSchema }
function defineCollection(def: Omit<CollectionDef, "schema"> & {
  schema?: JSONSchema;
})
```

A collection whose query documents are typed from its JSON Schema.

Declare a document type for pairz gen to turn into the collection's schema.

### defineEvent

```ts
import { defineEvent } from "pairz";
function defineEvent<S extends JSONSchema>(def: EventOptions & {
  schema: S;
}): EventOptions & { schema: S }
function defineEvent<T extends object>(def: EventOptions & {
  schema?: never;
}): EventDef
function defineEvent(def: EventOptions & {
  schema?: JSONSchema;
}): EventDef
```

An event whose data is what its JSON Schema says.

Declare the type of an event's data for pairz gen to turn into the event's schema.

### defineFeature

```ts
import { defineFeature } from "pairz";
function defineFeature(feature: Feature): Feature
```

### defineProcessor

```ts
import { defineProcessor } from "pairz";
function defineProcessor(def: ProcessorDef): ProcessorDef
```

Declare a Processor: it only types `def` (its `run`'s `ctx` and `event`), as
`defineAction` does an Action.

### exemptProblem

```ts
import { exemptProblem } from "pairz";
function exemptProblem(exempt: string[] | undefined): string | undefined
```

What's wrong with ranges a feature exempts from limits by address, if anything.

### failure

```ts
import { failure } from "pairz";
function failure(code: string, message: string, options?: FailureOptions): Error & { code: string; public?: true; status?: number; detail?: Record<string, string> }
```

### filterPaths

```ts
import { filterPaths } from "pairz";
function filterPaths(filter: unknown, into?: string[]): string[]
```

The field paths a filter names: its keys, through `$and`, `$or` and `$nor`, and its references.

### findUnit

```ts
import { findUnit } from "pairz";
function findUnit(request: Request, ways: UnitOf | readonly UnitOf[]): Promise<Unit | undefined>
```

The first unit the ways find for a request, in order; undefined when none does.

### forbidden

```ts
import { forbidden } from "pairz";
function forbidden(message: string): Error & { code: string }
```

The runtime's refusals of a request, by what it asks: who may do what (`forbidden`), its input,
or a name it doesn't know (`invalid`), something that isn't there (`notFound`). Each describes the
caller's own request and nothing past it, so it's public: a model told one can say it to its
person, or mend its call. Where the words would carry what the caller may not see, a site makes
a plain `failure` instead.

### forwarded

```ts
import { forwarded } from "pairz";
function forwarded(request: Request): boolean
```

Whether a request says a proxy forwarded it (see `PROXIED`), or came through a front.

### fromHere

```ts
import { fromHere } from "pairz";
function fromHere(request: Request): boolean
```

Whether a request is this machine's, to this machine: what dev sign-in
answers, and all a runtime in test mode answers. The socket it came on is
loopback (its client address, as the listener saw it), and so is the host
it's for (the site the browser asked for), and nothing says a proxy
forwarded it (`forwarded`): one on this machine reaches the app over
loopback, and may rewrite `Host` to the app's own. No header makes it so
(`Host: localhost` from elsewhere isn't), nor does a page another site
served whose name now points here; a request whose address nobody set is
from nowhere known, never here. A proxy that says nothing of whom it
forwards for (nginx's `proxy_pass` as it comes) can't be told from this
machine: what goes by this refuses to start where the app's `links`
origin is public.

### grant

```ts
import { grant } from "pairz";
function grant(name: string): Actor
```

A named grant: the system, for one reason (`ctx.as(grant("hand-over"))`).
Going beyond what an actor may is trusted code's to decide, never a
model's, and it says so: what it does is recorded as the grant, `via`
whose work it was, and `in` where that was. The rules let the system
through, so code using one decides what leaves it.

### hasFront

```ts
import { hasFront } from "pairz";
function hasFront(request: Request): boolean
```

Whether a front's header came with a request, its secret right or not:
routes see it as this, never as the header (dev sign-in refuses such).

### hostMatches

```ts
import { hostMatches } from "pairz";
function hostMatches(pattern: string, host: string): boolean
```

Whether a host matches a pattern: exactly, or `*<suffix>` for any one
first label then the suffix (`*.run.app`: `x.run.app`, not `a.b.run.app`).
Without a port in the pattern, the host's is ignored. Case doesn't matter.

### inPerson

```ts
import { inPerson } from "pairz";
function inPerson(actor: Actor): boolean
```

A person themselves, for what only they decide (consent, keys, who's in a
space, their sessions and accounts): never a key, never an agent, whomever
it works for, and never work done for them (`onBehalf`: a routine set
going, code acting as them for an agent).

### inScope

```ts
import { inScope } from "pairz";
function inScope(actor: Actor | undefined, what: keyof Scope, name: string): boolean
```

Whether `actor` may use `name` (of `what`: a call, a query…) from outside:
an actor without a `scope` (a person, a contact) may use anything its
`allow`s and the rules let it; one with a scope, only what it lists. The
runtime asks only where a call from outside comes in, never inside jobs: an
Action it may call does its work (writing what it writes) as usual.

### invalid

```ts
import { invalid } from "pairz";
function invalid(message: string): Error & { code: string }
```

### isPublic

```ts
import { isPublic } from "pairz";
function isPublic(error: unknown): boolean
```

Whether an error's message is for any caller (`failure(code, message, { public: true })`).

### jsonOf

```ts
import { jsonOf } from "pairz";
function jsonOf(request: Request, most?: number): Promise<Record<string, unknown> | undefined>
```

A request's JSON object, `most` bytes at most (16 KiB unless said): `{}`
with no body; undefined when it's too large, or not an object.

### keyOf

```ts
import { keyOf } from "pairz";
function keyOf(secret: string, use: string): Promise<CryptoKey>
```

The key for one use of the app's secret (`use`: "links", "visitors"), an
HMAC-SHA256 key derived from it with HKDF-SHA256 (the use is its info):
each use's signatures are its own, and none is made with the secret itself.
A secret `secretsOf` marked as before 1.0 derives with the salt then.

### ledBy

```ts
import { ledBy } from "pairz";
function ledBy(...actors: (Actor | undefined)[]): { routines?: string[]; byEvent?: true }
```

What led to the work of an actor made from `actors`, as it keeps it: nothing, most often.

### linksOf

```ts
import { linksOf } from "pairz";
function linksOf(resources: Resources): LinksSettings | undefined
```

The app's links settings, when it has both; a secret too short to sign with is refused.

### loopback

```ts
import { loopback } from "pairz";
function loopback(hostname: string): boolean
```

Whether a host name is this machine's own: `localhost` and any name under
it (`acme.localhost`, which browsers send here, RFC 6761), 127.0.0.0/8,
`::1`. So one app tried by host on one machine (a brand each) is at home
on each.

### loopbackAddress

```ts
import { loopbackAddress } from "pairz";
function loopbackAddress(address: string | undefined): boolean
```

Whether an address is this machine's own: 127.0.0.0/8, `::1`, or IPv4's written as IPv6.

### manualClock

```ts
import { manualClock } from "pairz";
function manualClock(start?: string | number | Date): Clock & { advance(ms: number): void; set(at: string | number | Date): void }
```

A clock that moves only when told to: for tests, and for replaying time.

### matches

```ts
import { matches } from "pairz";
function matches(doc: unknown, filter?: Filter): boolean
```

### navigating

```ts
import { navigating } from "pairz";
function navigating(request: Request): boolean
```

Whether a GET is a browser navigating (`Sec-Fetch-Mode: navigate`; or for a document, as some
say of one their service worker passed on), or, from one that doesn't say, one asking for a page
(`Accept` with HTML).

### nearby

```ts
import { nearby } from "pairz";
function nearby(hostname: string): boolean
```

Whether a host name is this machine's or one on its network: loopback, a
private or link-local address (10/8, 172.16/12, 192.168/16, 169.254/16,
fc00::/7, fe80::/10), or a `.local` name. Plain http there is a LAN's.

### networksOf

```ts
import { networksOf } from "pairz";
function networksOf(counted: string): Network[]
```

The networks a caller counted as `counted` (`callerFrom`, `countedOf`) is
in, narrowest first, so a limit by address holds for its neighbours too:
an IPv4 address, then its /24; an IPv6 /64, then its /56 and its /48. Calls
whose address can't be read are one network of their own.

### noMetrics

```ts
import { noMetrics } from "pairz";
const noMetrics: Metrics
```

Records nothing.

### onBehalf

```ts
import { onBehalf } from "pairz";
function onBehalf(actor: Actor): boolean
```

Whether a person's work is done for them rather than by them: through a
key, set going by something (`origin`: a routine), or by code acting as
them for whoever works for them (`behalf`: anyone but a person, a contact
or the system, someone who works `for` them, a key, or such work). What
only a person decides (`inPerson`) never comes this way, and where it is
narrows what it reaches (the access feature). Read from the actor's
fields: an `unmigrated` one is done for someone.

### openingPage

```ts
import { openingPage } from "pairz";
function openingPage(request: Request, { name, upgrading }?: {
  name?: string;
  upgrading?: boolean;
}): Response
```

While something opens, `name` it if its reader may know it; `upgrading`, when what an older
release stored is being made what this one reads, which is what takes long.

### ownHost

```ts
import { ownHost } from "pairz";
function ownHost(hosts: unknown, host: string): boolean | undefined
```

Whether a host is the app's own, as its `hosts` resource names them:
undefined when it names none (every host is then the app's).

### people

```ts
import { people } from "pairz";
function people(actor: Actor): boolean
```

People, keys acting for them, and an agent working for one of them.

### peopleOrContacts

```ts
import { peopleOrContacts } from "pairz";
function peopleOrContacts(actor: Actor): boolean
```

People, and contacts: what an Action opened to contacts allows (and their agents).

### personOf

```ts
import { personOf } from "pairz";
function personOf(actor: Actor | undefined): string | undefined
```

The person whose work this is: the one acting, whom it works for, or whose work it came from.

### principalOf

```ts
import { principalOf } from "pairz";
function principalOf(actor: Actor | undefined): Actor | undefined
```

Whom work is for: the person or the contact acting; else whom it works for
(`for`); else whose work the one it came via did (`via` keeps it). Read
from the actor's fields, never its past: an `unmigrated` actor's is refused.

### privateAddress

```ts
import { privateAddress } from "pairz";
function privateAddress(text: string): boolean
```

Whether an address (a socket's peer) is this machine's or a private
network's: loopback, RFC 1918, link-local, shared (100.64/10), unique
local. A caller seen there is most likely a proxy before the app.

### publicCallers

```ts
import { publicCallers } from "pairz";
function publicCallers(actor: Actor): boolean
```

Whoever calls a public, stateless interface (a public MCP server's tools)
without being anyone: `{ kind: "public" }`. They read only what's let to
the public, and write nothing. An outside call with no actor at all is
still no one, never this.

### redacted

```ts
import { redacted } from "pairz";
function redacted(sql: string): string
```

A statement as the record keeps it: a password literal in it
(`PASSWORD '…'`, any quoting) as `PASSWORD '***'`. Statements that set
one are refused anyway; this is what's said of one that slipped by.

### routinesOf

```ts
import { routinesOf } from "pairz";
function routinesOf(actor: Actor | undefined): string[]
```

The routines whose runs led to an actor's work, by id: those it keeps
(`routines`), and the one that set it, or whom it works for, going
(`origin`). Read from `origin` too, so an actor stored before actors kept
them says the one it had.

### runtimes

```ts
import { runtimes } from "pairz";
function runtimes(open: (id: string, upgrading: () => void) => Promise<Runtime | undefined>, options?: {
  idleMs?: number;
  /** Which unit a request is for: one way, or several tried in order (see units.ts). */
  unitOf?: UnitOf | readonly UnitOf[];
}): Runtimes
```

### scaleOf

```ts
import { scaleOf } from "pairz";
function scaleOf(tag: string): number
```

How many callers a network's tag counts as: a tag is `<bits>-<…>` (the
web lines tag each network a visitor came from that way, an
HMAC after the dash: never the address). One, for anything else.

### secretsOf

```ts
import { secretsOf } from "pairz";
function secretsOf(links: LinksSettings): string[]
```

The app's secrets that what it signed may be signed with: its own, then the
one before it; then each again as before 1.0 (marked for `keyOf`, see
above). Only `keyOf` takes them; the first signs.

### setClientAddress

```ts
import { setClientAddress } from "pairz";
function setClientAddress(request: Request, address: string): Request
```

Says where a request came from: the socket's peer address, as the app's
own listener saw it (never a header's). Returns the request.

### setUnit

```ts
import { setUnit } from "pairz";
function setUnit(request: Request, unit: Unit | string): Request
```

Says the unit a request is for, and the path it reached it under ("/":
the root), for the unit's runtime: it takes the base off the paths under
it, its page says it, and a person its front vouches for is that unit's
alone (see site.ts). Returns the request.

### signLink

```ts
import { signLink } from "pairz";
function signLink(links: LinksSettings, path: string, params?: Record<string, string>, ms?): Promise<string>
```

A link to `path` (with `params`) at the app's origin, good for `ms` (an hour unless said).

### systemClock

```ts
import { systemClock } from "pairz";
const systemClock: Clock
```

The clock every process has: `setTimeout`, never keeping the process alive for it.

### tagsOf

```ts
import { tagsOf } from "pairz";
function tagsOf(actor: Actor | undefined): Record<string, string>
```

The tags of who acted: the agent working, whose work it was, and where. An
agent's tool acting as its person, or as the system, is still the agent's.

### throughFront

```ts
import { throughFront } from "pairz";
function throughFront(actor: {
  kind: string;
  id: string;
}): boolean
```

Whether an actor is a person a front signed in (`front:<id>`): never one Pairz signed in.

### toUnit

```ts
import { toUnit } from "pairz";
function toUnit(request: Request, unitOf: Unit | string | UnitOf | readonly UnitOf[], send: (unit: Unit) => Promise<Response | undefined>): Promise<Response>
```

A router's work, whatever runs the units: the unit `unitOf` finds for
the request (or the unit given), and `send`'s answer for it. A 404 when
there's no unit, or `send` says there's none (undefined); what a way or
`send` throws, by its code (`failure`'s: a 403, a 404…; else a 500).
`runtimes(…).fetch` is it, with the pool's runtimes; `unitWorker` from
`pairz/workers`, with Durable Objects.

### undoUpgrade

```ts
import { undoUpgrade } from "pairz";
function undoUpgrade(tx: Transaction, action: string): Promise<void>
```

Says an upgrade is undone, with what puts its documents back as the release before kept them.

### unshape

```ts
import { unshape } from "pairz";
function unshape(store: Store, epoch: number, reshapes: Record<string, Reshape>): Promise<Record<string, number>>
```

Undoes reshapes, the last first, for the release before this one to start
on the store again: each document as `back` makes it, and the reshape
forgotten, so it's made again when this release comes back. With the app
stopped. Answers how many documents each changed.

### untilAnswered

```ts
import { untilAnswered } from "pairz";
function untilAnswered(send: () => Promise<Response>, most?): Promise<Response>
```

What a page's request is answered, once it is: what keeps it from an answer
for now it waits out, asking again soon, then up to 5 s apart, and at once
when the browser is back online or its page is shown again: the network
gone (a fetch that fails), or the server busy or restarting (5xx, 429,
408). After `most` tries (none: until it's answered), it gives what the
last one did.

### validator

```ts
import { validator } from "pairz";
function validator(schema: unknown, label: string): (value: unknown) => void
```

### valueAt

```ts
import { valueAt } from "pairz";
function valueAt(doc: unknown, path: string): unknown
```

The value at a dotted path, through the document's own fields only (never its prototype's).

### verifyLink

```ts
import { verifyLink } from "pairz";
function verifyLink(links: LinksSettings, path: string, query: Record<string, string>): Promise<Record<string, string> | undefined>
```

The params of a link the app signed (`links`: its origin and secret, or
the one before it), as it was opened here (its path and query), when it's
whole and unexpired; else undefined. Compared in constant time (Web
Crypto's `verify`).

### vouch

```ts
import { vouch } from "pairz";
function vouch(request: Request, front: {
  secret: string;
  person?: string;
  unit?: string;
  ttl?: number;
  address?: string;
}): Promise<Request>
```

A request as the app's front says it: its secret, the person it's for (or
none), signed for one unit (`unit`: its id, as the app's own session says
it; "" for an app of one runtime, never one of a pool) for `ttl` ms, and
where it came from (`address`, in `x-forwarded-for`: read it with
`caller: { header: "x-forwarded-for", hops: 1 }`). Whatever the client
sent under these headers, or said of where it came from (`forwarded`,
`x-forwarded-*`…), goes. For the front's own code (a proxy, the app's own
server), never a browser's.

### vouched

```ts
import { vouched } from "pairz";
function vouched(request: Request, secret: string | undefined): boolean
```

Whether the front vouches for a request: it carries the front's secret.

### waitingPage

```ts
import { waitingPage } from "pairz";
function waitingPage(request: Request, { title, line, seconds, lang }: {
  title: string;
  line?: string;
  seconds: number;
  lang?: string;
}): Response
```

A page with a title and a line under it that asks again in `seconds`.

### whereOf

```ts
import { whereOf } from "pairz";
function whereOf(actor: Actor | undefined): string | undefined
```

Where an actor's work is (`in`), if it's anywhere.

## `pairz/gen`

## `pairz/stores/memory`

### memoryStore

```ts
import { memoryStore } from "pairz/stores/memory";
function memoryStore(): Store
```

## `pairz/stores/sqlite`

### SQLInputValue

```ts
import type { SQLInputValue } from "pairz/stores/sqlite";
type SQLInputValue = null | number | bigint | string | Uint8Array
```

SQLite storage adapter, on the runtime's built-in SQLite: `node:sqlite` on
Node and Deno, `bun:sqlite` on Bun, or any database with the same small API
(`open`), such as a Durable Object's. The five things persist in five tables: `events`, `nodes`
(documents as JSON), `edges`, `vectors` and `blobs`, plus `meta` for the
fencing epoch. MongoDB filters and sorts become SQL over the JSON
(`../shared/filter.ts` with `dialect.ts`); updates read the matching
documents, apply the operators with the reference semantics and write them
back, inside the same transaction.

The owner writes through one connection and reads committed state through a
second one. WAL mode lets any SQLite client read the file while it runs, and
each collection is also a SQL view (`SELECT * FROM message`). The store
names its own tables in `main`, so nothing temporary stands in for them.
Maintenance SQL (`inspect`, a transaction's `execute`) runs one statement
as it is: a read apart, in a process of its own on a read-only connection
(apart.ts), a write in a maintenance transaction on the writer.

`$regex` calls the reference's matcher, a function each connection has
(`node:sqlite` registers it). A database that can't have one (`bun:sqlite`,
one opened another way) reads with the rest of the filter in SQL, sorted
there, and matches the whole filter in JavaScript before it pages.

### SqliteDatabase

```ts
import type { SqliteDatabase } from "pairz/stores/sqlite";
type SqliteDatabase = {
  /** Whether a transaction is open (`node:sqlite` calls it `isTransaction`, Bun `inTransaction`). */
  readonly isTransaction?: boolean;
  readonly inTransaction?: boolean;
  exec(sql: string): unknown;
  prepare(sql: string): SqliteStatement;
  close(): void;
  /** Registers a SQL function (`node:sqlite` has it): `$regex` is matched in SQL with it. */
  function?(name: string, options: { deterministic?: boolean; directOnly?: boolean }, fn: (...args: SQLInputValue[]) => SQLInputValue): unknown;
  /** Its own transaction, for a database that refuses BEGIN, COMMIT and SAVEPOINT (a Durable Object's SQL, `storage.transaction`): it runs `work`, and commits what it wrote, or rolls it back when it throws. Without it, the store runs BEGIN IMMEDIATE … COMMIT itself. (Not `transaction`: `bun:sqlite`'s is another thing, which wraps a function and runs nothing.) */
  withTransaction?<T>(work: () => Promise<T>): Promise<T>;
}
```

What the store uses of a SQLite database: `node:sqlite`'s `DatabaseSync` and Bun's `Database` both fit.

### SqliteStatement

```ts
import type { SqliteStatement } from "pairz/stores/sqlite";
type SqliteStatement = {
  all(...params: SQLInputValue[]): unknown[];
  get(...params: SQLInputValue[]): unknown;
  run(...params: SQLInputValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}
```

### sqliteStore

```ts
import { sqliteStore } from "pairz/stores/sqlite";
function sqliteStore(options: {
  path: string;
  /** Each connection's page cache, in KiB (2048, SQLite's own size), and how much of the file reads may map into memory, in MiB (none). Two connections are open, so the cache counts twice, and mapped pages count in the process's RSS once read: small, for containers. A large file on a machine with memory to spare reads faster with more (`cacheKiB: 65_536, mmapMiB: 256`, the sizes before 1.0.0-rc.47). */
  cacheKiB?: number;
  mmapMiB?: number;
  /** Opens a connection (two are opened: one writes, one reads). Default: the runtime's own SQLite. */
  open?: (path: string) => SqliteDatabase | Promise<SqliteDatabase>;
  /** Maintenance reads at once, each a process of its own (2): past that, `busy`. */
  maintenance?: {
    connections?: number;
  };
}): Promise<Store & { describe(collections: Record<string, JSONSchema>): void; index(collections: Record<string, IndexSpec[]>): void; inspect(sql: string, params?: unknown[], options?: { limit?: number; timeout?: number; bytes?: number }): Promise<Inspected> }>
```

## `pairz/stores/durable`

### DurableSql

```ts
import type { DurableSql } from "pairz/stores/durable";
type DurableSql = {
  sql: {
    exec(query: string, ...bindings: unknown[]): { toArray(): Record<string, unknown>[]; one(): Record<string, unknown> };
  };
  transaction<T>(closure: () => Promise<T>): Promise<T>;
}
```

What the store uses of a Durable Object's storage: its SQL, and its transactions.

### durableDatabase

```ts
import { durableDatabase } from "pairz/stores/durable";
function durableDatabase(storage: DurableSql): SqliteDatabase
```

A Durable Object's SQL as the store's `SqliteDatabase`: one database, the object's transactions.

### durableStore

```ts
import { durableStore } from "pairz/stores/durable";
function durableStore(storage: DurableSql): Promise<Store>
```

The SQLite store on a Durable Object's storage (`ctx.storage`).

## `pairz/stores/postgres`

### Lease

```ts
import type { Lease } from "pairz/stores/postgres";
type Lease = {
  /** Stops renewing it and lets it go, for the next process. */
  release(): Promise<void>;
}
```

A lease held.

### LeaseOptions

```ts
import type { LeaseOptions } from "pairz/stores/postgres";
type LeaseOptions = {
  /** The schema its table (`runtime_lease`) is in: `public` by default. */
  schema?: string;
  /** What's held: one per deployment sharing the database. `app` by default. */
  name?: string;
  /** How long it lasts unrenewed, in ms: 15 000 by default. It's renewed every third of it. */
  ttlMs?: number;
  /** Which deploy this process is, a number each deploy raises (Cloud Run's revision's: `app-00015-8bs` is 15): a process asks no newer one to hand over. 0 by default. */
  revision?: number;
  /** Stops waiting for it: `lease` rejects with the signal's reason. */
  signal?: AbortSignal;
  /** Said once, when another process holds it and this one waits. */
  waiting?: () => void;
  /** Another process waits for it: close what's open, then let it go. Said once. */
  asked?: () => void;
  /** It was lost: renewing failed past its time, or another process holds it. */
  lost: (why: string) => void;
}
```

### Location

```ts
import type { Location } from "pairz/stores/postgres";
type Location = ({ pool: PostgresPool; url?: undefined } | { url: string; pool?: undefined }) & {
  schema?: string;
}
```

Where tenants are: a schema (default "app"), reached by a shared pool or a URL.

### PostgresPool

```ts
import type { PostgresPool } from "pairz/stores/postgres";
type PostgresPool = {
  /** Where it connects: a `postgres://` URL, or PGlite's `:memory:` or `file://…`. */
  readonly url: string;
  /** Whether it is a PostgreSQL server; else PGlite, in this process. */
  readonly server: boolean;
  /** Where owners commit. */
  readonly writes: Ominipg;
  /** Where committed state is read. */
  readonly reads: Ominipg;
  /** Where the store's lease is renewed (lease.ts): one connection of its own on a server, opened when a lease is first taken, so a slow statement, and the queue behind it, never holds up a renewal (and stops the process). On PGlite, the same session. */
  leases(): Promise<Ominipg>;
  /** Work whose statements take as long as they need (an index of what's already there), on a connection of its own, open meanwhile: elsewhere one ends after 30 seconds. On PGlite, the same session. */
  slowly<T>(work: (db: Ominipg) => Promise<T>): Promise<T>;
  /** Closes every connection. The stores on it go first. */
  close(): Promise<void>;
}
```

### aggregateTenants

```ts
import { aggregateTenants } from "pairz/stores/postgres";
function aggregateTenants(options: Location & {
  tenants: string[];
  collection: string;
  pipeline: Pipeline;
}): Promise<{ tenant: string; row: Record<string, unknown> }[]>
```

One aggregation over a collection, for each of `tenants` apart, in one statement: what the store
of each would answer, with the tenant it's of. For the app's own totals (what every org paid),
never for one org's people: nothing here asks who may see a row. A tenant with none of it, or
that isn't in this schema, answers nothing. Nobody's owner is stopped or fenced.

```ts
await aggregateTenants({ pool, schema: "orgs", tenants, collection: "payment", pipeline: [
  { $group: { _id: "$currency", amount: { $sum: "$amount" } } },
] }); // [{ tenant: "o-1", row: { _id: "usd", amount: 40 } }, …]
```

### copyTenant

```ts
import { copyTenant } from "pairz/stores/postgres";
function copyTenant(options: {
  from: Location;
  to: Location;
  tenant: string;
}): Promise<Counts>
```

Copies a tenant's rows from one schema to another, in this database or
another, from one consistent snapshot of the source. The copy commits
whole, or not at all; a destination already holding the tenant is refused.
Within one database the rows never leave it; between two they stream
through this process, a batch at a time.

### dropTenant

```ts
import { dropTenant } from "pairz/stores/postgres";
function dropTenant(options: Location & {
  tenant: string;
  batch?: number;
}): Promise<Counts>
```

Deletes a tenant's rows, a batch at a time, so no statement holds many
locks or runs long. Its epoch goes first: an owner still running is fenced
and writes nothing more. Stopped midway, it can be run again.

### exportTenant

```ts
import { exportTenant } from "pairz/stores/postgres";
function exportTenant(options: Location & {
  tenant: string;
  into?: string;
}): ReadableStream<Uint8Array>
```

A tenant's rows as a SQL script, streamed, from one consistent snapshot:
one COPY per table (the text format, as `COPY … TO STDOUT` writes it),
then the node sequence moved past the rows, all in one transaction. psql
restores it into a schema a store has opened, which has the tables (by
default the same schema; `into` names another); it refuses one that
already holds the tenant.

  psql -v ON_ERROR_STOP=1 -f tenant.sql

### lease

```ts
import { lease } from "pairz/stores/postgres";
function lease(pool: PostgresPool, options: LeaseOptions): Promise<Lease>
```

Takes the lease, once the process holding it lets go (or its time runs out).

### postgresPool

```ts
import { postgresPool } from "pairz/stores/postgres";
function postgresPool(options: {
  url: string;
  /** Connections for commits, shared by every owner on the pool. Default 8. */
  writes?: number;
  /** Connections for reads. Default 8. */
  reads?: number;
}): Promise<PostgresPool>
```

### postgresStore

```ts
import { postgresStore } from "pairz/stores/postgres";
function postgresStore(options: {
  /** A database for this store alone: it opens its own connections, and closes them with itself. */
  url?: string;
  /** Or connections shared with the process's other stores (`postgresPool`); the host closes it. */
  pool?: PostgresPool;
  schema?: string;
  /** Whose data this is (an org's id). Without one, the store is its schema's only tenant (""). */
  tenant?: string;
  /** Hears every SQL statement sent, for debugging. */
  trace?: (sql: string) => void;
  /** Who maintenance SQL runs as (`inspect`, a transaction's `execute`; see maintenance.ts), on a server, where raw SQL needs one or the other: `url`, a role of its own, holding exactly maintenance's grants on this schema; or, deliberately, `storeRole: true`, the store's own role (this store's `url`, or its pool's), so the key may do whatever that role may, dropping its tables included. Not both. Either way a new connection for each statement, closed after, `connections` at most at once (2). */
  maintenance?: { url: string; storeRole?: never; connections?: number } | { storeRole: true; url?: never; connections?: number };
}): Promise<Store & { describe(collections: Record<string, JSONSchema>): Promise<void>; index(collections: Record<string, IndexSpec[]>): Promise<void | { rest(): Promise<void> }>; inspect(sql: string, params?: unknown[], options?: { limit?: number; timeout?: number; bytes?: number }): Promise<Inspected>; drop(): Promise<void> }>
```

## `pairz/stores/latency`

### withLatency

```ts
import { withLatency } from "pairz/stores/latency";
function withLatency(store: Store, ms: number): Store
```

## `pairz/blobs/files`

### fileBlobs

```ts
import { fileBlobs } from "pairz/blobs/files";
function fileBlobs(options: {
  dir: string;
}): Blobs
```

## `pairz/blobs/http`

### httpBlobs

```ts
import { httpBlobs } from "pairz/blobs/http";
function httpBlobs(options: {
  /** The bucket's base URL: blobs are `<url>/<id>`. */
  url: string;
  fetch?: typeof fetch;
  /** Headers for each request (for a method and a blob id), such as credentials. */
  headers?(method: "GET" | "PUT", id: string): HeadersInit | Promise<HeadersInit>;
}): Blobs
```

## `pairz/blobs/gcs`

### gcsBlobs

```ts
import { gcsBlobs } from "pairz/blobs/gcs";
function gcsBlobs(options: {
  /** The bucket's name. */
  bucket: string;
  /** A folder for the blobs: objects are `<prefix>/<id>` (default: the bucket's top). */
  prefix?: string;
  /** How long each try may take, in ms (default 30 s). */
  timeout?: number;
  fetch?: typeof fetch;
  /** An access token, asked for each request; default: the metadata server's, kept. */
  token?(): string | Promise<string>;
}): Blobs
```

## `pairz/blobs/r2`

### R2Bucket

```ts
import type { R2Bucket } from "pairz/blobs/r2";
type R2Bucket = {
  head(key: string): Promise<unknown | null>;
  get(key: string): Promise<{ httpMetadata?: { contentType?: string }; arrayBuffer(): Promise<ArrayBuffer> } | null>;
  put(key: string, value: Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
}
```

What blobs use of an R2 bucket's binding.

### r2Blobs

```ts
import { r2Blobs } from "pairz/blobs/r2";
function r2Blobs(bucket: R2Bucket, options?: {
  prefix?: string;
}): Blobs
```

## `pairz/google`

### CERTS

```ts
import { CERTS } from "pairz/google";
const CERTS: "https://www.googleapis.com/oauth2/v3/certs"
```

Google's keys, that its ID tokens are signed with.

### CLOUD_PLATFORM

```ts
import { CLOUD_PLATFORM } from "pairz/google";
const CLOUD_PLATFORM: "https://www.googleapis.com/auth/cloud-platform"
```

The scope of a token for any Google Cloud API (its IAM roles say what it may do).

### ComputeEngine

```ts
import type { ComputeEngine } from "pairz/google";
type ComputeEngine = {
  project_id: string;
  project_number?: number;
  zone: string;
  instance_id: string;
  instance_name: string;
  instance_creation_timestamp?: number;
}
```

What a Compute Engine identity token (`format=full`) says about its VM.

### GoogleAuthOptions

```ts
import type { GoogleAuthOptions } from "pairz/google";
type GoogleAuthOptions = {
  /** A service account to act as (`cz-controller@<project>.iam.gserviceaccount.com`). */
  impersonate?: string;
  /** The ADC file; default `GOOGLE_APPLICATION_CREDENTIALS`, else gcloud's. */
  credentials?: string;
  /** Whether to use the metadata server even when an ADC file is there. */
  metadataOnly?: boolean;
  /** The token's scope; default `cloud-platform`. */
  scope?: string;
  /** Endpoints, for tests: the metadata server, the OAuth token endpoint, IAM Credentials. */
  metadata?: string;
  tokenUrl?: string;
  iam?: string;
  fetch?: typeof fetch;
}
```

Where `googleToken` gets its tokens from, and how. All optional.

### IAM_CREDENTIALS

```ts
import { IAM_CREDENTIALS } from "pairz/google";
const IAM_CREDENTIALS: "https://iamcredentials.googleapis.com/v1"
```

IAM Credentials: tokens of a service account one may act as.

### METADATA

```ts
import { METADATA } from "pairz/google";
const METADATA: "http://metadata.google.internal/computeMetadata/v1"
```

The metadata server, on Cloud Run and Compute Engine.

### OAUTH_TOKEN

```ts
import { OAUTH_TOKEN } from "pairz/google";
const OAUTH_TOKEN: "https://oauth2.googleapis.com/token"
```

Where refresh tokens and service accounts' JWTs are traded for access tokens.

### VerifyOptions

```ts
import type { VerifyOptions } from "pairz/google";
type VerifyOptions = {
  /** Google's keys (a JWKS URL); default theirs. */
  certs?: string;
  fetch?: typeof fetch;
  /** Now, in ms; default the clock. */
  now?: number;
  /** How far apart clocks may be, in seconds; default 60. */
  skew?: number;
}
```

How `verifyIdentityToken` checks a token. All optional.

### googleToken

```ts
import { googleToken } from "pairz/google";
function googleToken(options?: GoogleAuthOptions): () => Promise<string>
```

An access token for Google's APIs, as a function: each call answers the
kept one while it has more than a minute left, else gets another
(one request at a time, however many callers wait for it).

### signJwt

```ts
import { signJwt } from "pairz/google";
function signJwt(header: Record<string, unknown>, claims: Record<string, unknown>, pem: string): Promise<string>
```

A JWT signed with RS256 by a PKCS #8 key in PEM (as a service account's key file has it).

### verifyIdentityToken

```ts
import { verifyIdentityToken } from "pairz/google";
function verifyIdentityToken(jwt: string, audience: string, options?: VerifyOptions): Promise<ComputeEngine>
```

Checks a Compute Engine VM's identity token: RS256 by one of Google's
keys, issued by Google for `audience`, current (within `skew`), and
`format=full` (it names its VM). Answers the VM's claims, or throws why not.

## `pairz/features/accounts`

### accounts

```ts
import { accounts } from "pairz/features/accounts";
import accounts from "pairz/features/accounts";
const accounts: Feature
```

Connected accounts: a person connects an outside account once, and agents
working for them use it. The first is their ChatGPT plan, as a model
provider: agents run on it instead of the app's API key.

- **Accounts** (`account`): one per person and provider: who it is there
  (a label, a plan), how it stands (`connected`, `needs_reconnect`,
  `revoked`), when it was signed in and renewed. Its tokens are a private
  field, sealed with the app's `accounts.key` when it has one: no actor's
  read, no View and no event gets them, only this feature's Actions. Each
  person reads their own; nobody else, agents included, reaches anyone's.
- **Providers** are a resource (`accountProviders`): OAuth's endpoints,
  the client, its scopes, how to tell who the account is, the headers its
  token goes in, and the model providers it pays for. ChatGPT is
  declared; GitHub, Google and others are more of the same.
- **Connecting** (`account.connect`) is OAuth's code flow with PKCE, the
  state bound to the person who started it, used once, within ten
  minutes. The provider sends them back to the app's callback (this
  feature's route, `/accounts/callback/<provider>`: `account.callback`), or,
  for one that only sends people to a fixed address the app can't serve
  (ChatGPT's), they paste that address back (`account.complete`).
- **Renewing:** each account's timer renews its tokens before they run
  out (`account.refresh`), and a token used too close to its end is
  renewed first; one renewal at a time, never over a newer one. A refused
  refresh token leaves the account needing to be signed in again.
- **Disconnecting** (`account.disconnect`) asks the provider to end its
  tokens and removes the account.
- **Using it:** `account.token`, for trusted code only, answers the
  token (and headers) of whom a call is for: the person, or the person an
  agent works for. The `chatgpt` model provider asks it on every request
  (lib/models.ts); without a connection the call fails
  `account_missing`, and a list of models moves on. Its uses are metered
  as the person's plan's (`paid: "subscription"`), at no cost to the app.
  It's a plan (`harness`): a model list given the person's plans runs
  OpenAI's models on it first, and `account.connected` (trusted code only,
  the `connectedPlans` resource) says who has it.
- **An org's own keys for model providers** (`modelKey`, the models
  feature's `modelKeys` resource): its owners and admins add one (`modelKey.set`)
  for any provider that can take one; each is sealed as tokens are, kept per
  org and shows only its last characters; its agents' calls to that provider
  use it (`modelKey.open`, trusted code only), over the app's.
- `account.changed` says when an account is connected, lost or
  disconnected: the audit trail, with nothing secret in it.

Its web front end is `accountsWeb` (feature.web.ts): the Connected accounts page,
and in a chat, a quiet word when its agents run on your plan. Other front
ends add sections to that page, below the providers, with an
`accountSections` resource (`{ <key>: { view, order } }`, see contract.ts):
computers' plans, signed in on the person's own computers, are one.

```ts
features: [...access, accounts, defineFeature({ name: "app", resources: {
  accounts: { key: secrets.accountsKey },
  agents: { lead: { instructions, model: ["chatgpt/gpt-6.1-sol", "openai/gpt-6.1-sol"] } },
} })]
```

- Everything in `pairz/features/accounts/contract`.

## `pairz/features/accounts/web`

### accountsWeb

```ts
import { accountsWeb } from "pairz/features/accounts/web";
import web from "pairz/features/accounts/web";
const accountsWeb: Feature
```

Connected accounts' web front end, for the browser: Your AI (`/accounts`:
the sections other front ends add, such as the person's plans; each
provider the app offers, connecting it in a dialog, or in place with the
`accounts.connect` View, the person's account there, reconnecting and
disconnecting it; and the person's own API keys for model providers:
`accounts.keys`), and its entries in the command palette (going there,
connecting, reconnecting or disconnecting each provider). What a chat's
agents run on is said over where you type by the tiers' line (its price,
on whose plan).

Other front ends add a section to the page, over the providers, with an
`accountSections` resource: `{ <key>: { view, order, plans? } }`, its View
given item `{}` and hints `{ query, mode }` (contract.ts's
`AccountSection`). Computers' front end adds the person's plans (`plans:
true`: ChatGPT is one of them, not a card of its own) and a row to their
computers' page.

For the shell's account menu, it names its page in `userMenu` (the menu
by the person's name, when the shell has one). Add it beside the web shell
and chat's front end:

```ts
await web({ features: [webShell, chatWeb, accountsWeb], root });
```

- Everything in `pairz/features/accounts/contract`.

## `pairz/features/accounts/contract`

### Account

```ts
import type { Account } from "pairz/features/accounts/contract";
type Account = {
  _id: string;
  person: string;
  /** Its provider: an `accountProviders` name (`chatgpt`). */
  provider: string;
  status: Status;
  /** Who it is there, as people know it: an email, a username. */
  label: string;
  /** Its plan there, when the provider says ("Plus"). */
  plan?: string;
  /** Why it needs signing in again, in words. */
  problem?: string;
  /** When it was signed in, and its tokens last renewed. */
  connected: string;
  refreshed?: string;
  /** When its access token runs out (it's renewed before). Not there: it never does. */
  expires?: string;
}
```

An account, as its person reads it (`account`): who it is there, and how it stands.

### AccountProvider

```ts
import type { AccountProvider } from "pairz/features/accounts/contract";
type AccountProvider = {
  /** Its name, as people know it: "ChatGPT". */
  title: string;
  /** What connecting it lets agents do, in a sentence, said before connecting. */
  allows: string;
  /** Anything else worth knowing first, in a sentence. */
  note?: string;
  /** The toolkit's icon it's shown with (a plain one: never a brand's mark). */
  icon?: IconName;
  /** The model providers (`provider` resources) it pays for: agents using them run on it. */
  models?: string[];
  oauth: OAuth;
  /** Who the account is, from what the token endpoint answered (and the provider's API). */
  profile(answer: TokenAnswer): Profile | Promise<Profile>;
  /** The headers a call with its token sends, given the token and the account's id there (default: `authorization: Bearer <token>`). */
  headers?(token: string, id: string): Record<string, string>;
}
```

An `accountProviders` resource: a kind of account people connect.

### AccountSection

```ts
import type { AccountSection } from "pairz/features/accounts/contract";
type AccountSection = {
  view: string;
  order?: number;
  plans?: boolean;
}
```

An `accountSections` resource: a section another front end adds to Your
AI, over the providers (a person's plans, their computers). Its View gets
item `{}` and hints `{ query, mode }`: the page's address query, for its
own parameters (`?connect=claude-plan`), and `full` or `panel`. Lowest
`order` first; `null` takes one out. `plans`: it shows the person's plans,
the accounts that pay for models among them (`models`: ChatGPT), so the
page doesn't show those as cards of their own.

```ts
resources: { accountSections: { plans: { view: "computer.plans", order: 10, plans: true } } }
```

### AccountsSettings

```ts
import type { AccountsSettings } from "pairz/features/accounts/contract";
type AccountsSettings = {
  /** Seals people's tokens and the org's model keys at rest: any long secret, from the app's own (without it, they're kept unsealed). */
  key?: string;
  /** The app's address, for providers that send people back to it (else the page's own origin). */
  url?: string;
}
```

The `accounts` resource.

### Changed

```ts
import type { Changed } from "pairz/features/accounts/contract";
type Changed = {
  _id: string;
  person: string;
  provider: string;
  status: Status | "disconnected";
}
```

### Connecting

```ts
import type { Connecting } from "pairz/features/accounts/contract";
type Connecting = {
  url: string;
  paste?: string;
}
```

What `account.connect` answers: where to sign in, and (to paste back) where the person lands.

### OAuth

```ts
import type { OAuth } from "pairz/features/accounts/contract";
type OAuth = {
  /** Where the person signs in, and where codes and refresh tokens become tokens. */
  authorize: string;
  token: string;
  /** Where tokens are revoked when the person disconnects (RFC 7009), if the provider has one. */
  revoke?: string;
  clientId: string;
  /** A confidential client's secret: it stays on the server, in the resource. */
  clientSecret?: string;
  scopes?: string[];
  /** More parameters for the sign-in address. */
  params?: Record<string, string>;
  /** Where the provider sends the person back. By default, this app's own callback (`<app>/accounts/callback/<name>`, the accounts feature's route). A fixed address the app can't serve (a command-line tool's loopback): the person lands there and pastes its address back into the app. */
  redirect?: string;
}
```

OAuth 2.0 with PKCE, as a provider declares it.

### Profile

```ts
import type { Profile } from "pairz/features/accounts/contract";
type Profile = {
  id: string;
  label: string;
  plan?: string;
}
```

Who an account is at its provider: its id there, a label people know it by, its plan.

### ProviderShown

```ts
import type { ProviderShown } from "pairz/features/accounts/contract";
type ProviderShown = {
  name: string;
  title: string;
  allows: string;
  note?: string;
  icon?: IconName;
  /** The person pastes back the address they land on, which starts with this. */
  paste?: string;
  models?: string[];
}
```

A provider as `account.providers` shows it: what to say, and how connecting goes.

### SKEW

```ts
import { SKEW } from "pairz/features/accounts/contract";
const SKEW: number
```

A token this close to running out is renewed before it's used.

### Status

```ts
import type { Status } from "pairz/features/accounts/contract";
type Status = "connected" | "needs_reconnect" | "revoked"
```

Whether an account can be used: it can, it needs signing in again, or the provider ended it.

### TokenAnswer

```ts
import type { TokenAnswer } from "pairz/features/accounts/contract";
type TokenAnswer = {
  [more: string]: unknown;
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}
```

What a token endpoint answers (RFC 6749), and anything else it says.

### Tokens

```ts
import type { Tokens } from "pairz/features/accounts/contract";
type Tokens = {
  access: string;
  refresh?: string;
  /** The account's id at its provider (ChatGPT's account id), for its headers. */
  account: string;
}
```

What an account holds that nobody but its feature's Actions reads.

### accountHeaders

```ts
import { accountHeaders } from "pairz/features/accounts/contract";
function accountHeaders(provider: string): (caller: Caller) => Promise<Record<string, string>>
```

A model provider whose calls go out with the token of an account provider's account.

### base64url

```ts
import { base64url } from "pairz/features/accounts/contract";
function base64url(bytes: Uint8Array): string
```

### challenge

```ts
import { challenge } from "pairz/features/accounts/contract";
function challenge(verifier: string): Promise<string>
```

PKCE's S256 challenge for a verifier.

### codeWord

```ts
import { codeWord } from "pairz/features/accounts/contract";
function codeWord(code: unknown): string | undefined
```

An OAuth error code as it may be said: a short word (`invalid_grant`), nothing else.

### digest

```ts
import { digest } from "pairz/features/accounts/contract";
function digest(text: string): Promise<string>
```

SHA-256, hex: how a sign-in's state is kept (never the state itself).

### expiresOf

```ts
import { expiresOf } from "pairz/features/accounts/contract";
function expiresOf(answer: TokenAnswer, now: number, renewable?: boolean): number | undefined
```

When an answer's access token runs out: as it says (`expires_in`), else as
the token says of itself (a JWT's `exp`), else, when it can be renewed
(the answer brings a refresh token, or `renewable` says one is held), in an
hour. A token that says nothing of its end and can't be renewed doesn't
run out: `undefined`, kept and used until the provider refuses it.

### random

```ts
import { random } from "pairz/features/accounts/contract";
function random(bytes?: number): string
```

A new secret: `bytes` random bytes, base64url.

### seal

```ts
import { seal } from "pairz/features/accounts/contract";
function seal(secret: string | undefined, account: string, tokens: Tokens): Promise<Tokens | string>
```

Tokens as they're kept: sealed (`v1.<iv>.<sealed>`) with a key, as they are without.

### tokens

```ts
import { tokens } from "pairz/features/accounts/contract";
function tokens(fetch: typeof globalThis.fetch, provider: AccountProvider, params: Record<string, string>, signal?: AbortSignal): Promise<TokenAnswer>
```

Asks the token endpoint for tokens (a code's, a refresh token's). Fails
`account_unavailable` when it can't be reached or is busy, and
`account_refused` (with its OAuth `error`) when it says no.

### unseal

```ts
import { unseal } from "pairz/features/accounts/contract";
function unseal(secret: string | undefined, account: string, kept: unknown): Promise<Tokens>
```

Tokens as kept, opened; `account_unavailable` when they can't be here (no key, another key).

## `pairz/features/api`

### api

```ts
import { api } from "pairz/features/api";
import api from "pairz/features/api";
const api: Feature
```

Developer keys: what code calls the app with, as someone, over the
runtime's REST API (`/api/`) or its socket (`/connect`): `Authorization:
Bearer <key>`.

- **Keys** (`api_key`): a person makes one in a space they're in
  (`api_key.create`), for what it may use there (its `scope`: Actions,
  queries, Views, collections, by exact name), sees its secret once, and
  revokes it (`api_key.revoke`); each says when it was last used. A key is
  a member of its space (`key:<id>`), an editor when it may call or write,
  else a viewer, and shows among the space's members, where its managers
  revoke it too. Keys change only through these Actions, never directly.
- **A key acts as its person, in its space only:** every call it makes is
  theirs (`kind: "person"`, so `people` lets it in and `inPerson` keeps it
  out), reaching what both its membership and its person reach (the access
  feature's rules). The runtime checks its scope where its calls come in,
  never inside them: an Action it may call does its work as usual.
  Everything it causes says which key (`actor.key`): the log tells it apart.
- **Who calls with a key** is the feature's `who`: a request's
  `Authorization: Bearer <key>` is the key's person, with its scope, on
  every way in (the REST API, `/connect` for the socket).

```ts
features: [models, chat, ...access, api]            // the server
await web({ features: [webShell, chatWeb, spacesWeb, apiWeb], root }) // the browser
const app = await connect("https://app.example", { key }) // a script (runtime/client.ts)
```

- Everything in `pairz/features/api/contract`.

## `pairz/features/api/web`

### apiWeb

```ts
import { apiWeb } from "pairz/features/api/web";
import web from "pairz/features/api/web";
const apiWeb: Feature
```

The developer API's web front end, for the browser: a space's API tab
(spaces' `tabs`), where a person makes keys for their code there,
picking what each may use from presets (the `apiPresets` resource) or one
by one, sees its secret once, follows when each was last used, reads each
one's reference and revokes it; with what to paste in a terminal to try
it; the space's keys among its members (spaces' `spaceMembers`), where its
managers revoke them too; and, in the command palette, a space's keys.
Add it beside the web shell and spaces' front end:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, apiWeb], root });
```

- Everything in `pairz/features/api/contract`.

## `pairz/features/api/contract`

### ApiKey

```ts
import type { ApiKey } from "pairz/features/api/contract";
type ApiKey = {
  _id: string;
  person: string;
  in: string;
  name: string;
  hint: string;
  role: "editor" | "viewer";
  scope: Scope;
  used?: string;
  at: string;
}
```

A key as it's read from outside: everything but its hash.

### ApiPreset

```ts
import type { ApiPreset } from "pairz/features/api/contract";
type ApiPreset = {
  title: string;
  /** What a key made with it can do, in a line. */
  description: string;
  /** What it may use: Actions, queries, Views, and collections it reads and writes directly. */
  scope: Scope;
  /** Lowest first. */
  order?: number;
}
```

An `apiPresets` resource: a ready-made scope for a key; its role follows from it.

### KeyActor

```ts
import type { KeyActor } from "pairz/features/api/contract";
type KeyActor = {
  kind: "person";
  id: string;
  key: string;
  scope: Scope;
  in: string;
}
```

### roleOf

```ts
import { roleOf } from "pairz/features/api/contract";
function roleOf(scope: Scope): "editor" | "viewer"
```

What a key may do in its space, from what it may use: any call or write makes it an editor.

## `pairz/features/chat`

### chat

```ts
import { chat } from "pairz/features/chat";
import chat from "pairz/features/chat";
const chat: Feature
```

Chat: threads where people and agents talk. Agents reply with an LLM and
tools; with the `send_message` tool they also message each other and
people: in the thread by default, in a subthread when they choose, from a
subthread in the thread it hangs from too (`also`), or in a new thread.

How a conversation moves:
- A message addressed to agents starts one `turn.requested` per agent, in
  its own commit (lib/delivery.ts `deliver`, which every writer of a
  message calls); or, sent with `quiet` (a customer writing in bursts),
  once its sender has been quiet that long (`chat.quiet`, by a timer each
  message sets again), answering them all at once. Turns run keyed by
  thread and agent, so different agents work in parallel and each agent's
  turns stay in order.
- Whatever comes for an agent while it works, from anyone, goes into its next
  response: each message waits in a turn of its own behind the run, which
  takes it in between its steps (`took`, on what the run writes next), and
  that turn finds nothing left to do. A run that waits on a reply isn't
  working: a message starts a turn, which reads all that's waiting. The
  run's one answer goes to everyone it read, an agent waiting on it too, and
  so does its failure. Before it answers, it takes in replies alone: what
  it's asked as it writes its answer, it reads next. What someone else than
  whom it works for says is left for a turn of theirs, with what's theirs.
- An agent's final answer goes back to whoever addressed it, as a reply,
  once: with no words when its model stopped by itself with nothing to say
  (`silent`): the agent that asked reads so in its prompt, a person who
  asked sees it. Only a turn that couldn't
  answer (its model out of room, refused, broken) failed.
- What an agent's run sends (`chat.post`: send_message's messages, its
  tools' questions) is its run's, and what comes back of what it sent
  where it works is a reply there, taken back to it in the reply's own
  commit (`chat.replied`). Sent
  in `await` mode, the step that sent it keeps the replies it waits for
  (`awaits`) and the run stops: each reply checks itself off, and the
  last one resumes it, once, with every reply in its history.
  Waiting holds nothing open. One message to several agents (send_message's
  `to`, a list) waits on each one's reply. Sent in `notify` mode, the run
  goes on, and a reply that comes once it's over wakes its agent there
  (`Turn.woke`): its turn goes on with what a person asked, and else
  answers nobody (an agent that asked has its answer, and hears more only
  if the agent writes to it). It may end without a word.
  It doesn't run when its prompt wouldn't show the reply (older than its
  window). So what's sent comes back once, and nothing answers what came
  back. The hop
  limit is checked as agents send, the one place: past it nothing goes to
  an agent, and the agent is told.
- A job an agent's run started on a computer comes back the same way: a
  notice from the system at home, replying to the call that started it
  (`chat.notice`). Its turn goes on with what that run was asked, and
  answers whoever asked it. After a stop
  of that work it's only said, and wakes nobody.
- Agents read other conversations (`list_conversations`, `read_conversation`)
  and say something in one that's there already (send_message's `thread`):
  in their space, or, from their person's Personal space, in any space the
  person reaches, as that person may (design/work.md, "Authority").
- People are reached the same way: a question to a person waits until they
  reply to it. So does a tool that needs a person's answer to go on (a yes
  to run a command): it sends its question as the run's (`question`, a
  message `chat.post` sends, naming its call: `again`) and says it asked;
  its turn waits with the step's other messages, and, resumed, runs that
  call again with the same input (`<callId>:again`) before its model goes
  on: on a yes, or any answer to a plain question; on a no, or a reply to
  a card that isn't a yes, it's told so instead. An agent another one
  asked still answers it, whatever it waited on meanwhile.
- Stopping (`chat.stop`) answers a run "(stopped)" (`stopped: true`), or
  cancels it where it runs or waits its turn, with what agents there set
  going, wherever, though the turn that did is over: nothing that
  comes back goes to a stopped run. It answers the runs it stopped, so
  other features stop what those started (computers: their jobs). A job
  of a run over by then goes on, and says it ended, waking nobody.
- Asking for a yes is chat's, for every feature (its contract's `ask`): what
  a call waits on is an `approval` its person answers with `chat.approve`,
  only as that kind of ask allows (`answers`: yes this once, in this
  conversation, for the routine that set it going, always, or no); a yes
  beyond once is a `grant`, taken back with `chat.forgetGrant`. A
  computer's command asks so, and so does a share: a tool's write refused
  for going where not everyone reaches what the agent's work may read
  (`needs_approval`) asks the person it works for (never always), and on a
  yes runs again with that place `approved`. An answer to work handed over
  goes back without asking only where everyone could see what its work
  may read; otherwise whoever handed it over says where: there, or to them
  alone, in their Personal space.
- What an agent is writing shows as it comes: a `live` document per running
  turn, kept in memory, swapped for the step or reply it became in one commit.
- A step's model call and each of its tool calls are on the record
  (`chat.step`, `chat.tool`, as its agent): a retried turn makes the same
  calls, and the log answers those that returned, so its model isn't
  asked again for a step it answered, a call that returned never runs
  twice, and one cut short runs again as itself (`ctx.callId`, the key for
  what it does outside), told it's a retry. A turn that fails for good, or
  is stopped, keeps the step it was taking as it showed live.
- A file goes in on its own before the message that sends it
  (`chat.attach`: one a call, kept as its sender's draft, which nobody
  else reads), and the message names it by id (`chat.send`): no call
  carries more than one file. Drafts not sent within a day go
  (`chat.prune`, hourly).
- A conversation says who sees it (`in`, spaces' lists): one space, several,
  or all of them (`#general`). What's in it (messages, files) says its place
  (`placeIn`): that space, `"*"`, or, when several see it, the conversation
  itself. Who sees it changes through spaces' `seen.set`, or `chat.move`,
  which shows it to another space instead, with everything in it
  (`chat.place`); not while an agent is writing in it. That's sharing it:
  front ends say first who'll see it, how much was said and what it drew on
  (`thread.moving`, from its messages' `drew`). An app's rules move one
  on their own (a contact's chat to people, on an agent's reply) from a
  Processor that declares a grant (`as`): an agent's turn is a Processor
  (`turn.requested`), so its tools are a Processor's code, and in a chat
  shared with a contact, their grants reach only Actions a contact may
  call (the spaces feature's rule); a Processor acting as its own grant
  acts for nobody, and isn't asked.
- Whoever may write in a conversation renames it (`chat.rename`), a
  subthread too, and the latest title stands: a person from its header's
  menu, a thread's lane, a list's row or the palette; an agent working for
  one with `rename_conversation`. Its notes take the title too. A thread is
  titled as it opens, too: by an agent (send_message's `title`), or with the
  reply that opens it (`chat.send`'s).
- A person archives a conversation (`chat.archive`), for everyone who sees
  it, as a title: lists leave it out, with its notes and subthreads, and
  list it apart when asked (`thread.recent`'s `archived`); nothing in it
  changes. Restoring it, or any new message in it, its notes or a
  subthread, brings it back, in that message's own commit. Archiving checks
  the newest message the person was shown (`latest`) against the whole
  conversation.
- A chat shared with someone outside its space (a contact's) has notes
  beside it (`chat.notes`): a thread of its own in the same space, made
  the first time it's asked for, where its people work with agents about
  it (they reach all the space does; contacts tells them the chat's
  latest), and that the one outside never sees. A reply
  drafted there goes into the chat as its person's own message
  (`chat.send`). The notes go wherever the chat goes, and are erased with
  it.
- A chat can be opened empty (`chat.open`), to share it with a contact
  (someone outside the org, who then writes there with `chat.send` and
  reaches only it, never its agents' private steps); a contact's message
  is let in first by the app's `contactSend` hooks (a web visitor's
  limits, and its own chat, opened with its first message); trusted code
  has an agent say a fixed message in one without a turn (`chat.say`: a
  payment confirmed; with files, a picture a tool made), and erases one
  with everything in it (`chat.erase`: someone's data, gone).
- After an agent's answer, the place it goes to may show more (additions: a carousel
  of trips after the answer that found them), each once per chat per key,
  recorded in `shown` (`chat.shown`), and told to the model after that
  answer (`[then shown: …]`). A choice tapped comes with its id (`tap`).
- A conversation moves in from another app as it was (`chat.import`,
  the system's): its thread in a space, its title, and its messages with
  who said them, their files and when, under the importer's ids, so
  importing again replaces what it made. Nothing runs.
- Messages that kept the old marks (`sources`, from before the audience
  rule) are moved where only those who could read them see them
  (`chat.unmark`), once, as the runtime first starts with this release;
  operators run it again, or dry, over maintenance. So are the `call`
  records of releases before rc.106 (`chat.upgradeCalls`): an open one's
  wait becomes its step's `awaits`, its mode and home the message's; and
  their `intent` records (`chat.upgradeIntents`): an open one becomes the
  step it was, and its run goes on from the next.
- Threads record where they came from (`parent`). A fork (a subthread) sees
  its parent's conversation up to the message it started at, through every
  level, without copying it; a new thread starts from its first message.
- A thread stands alone. Agents talk in the conversation: `send_message`
  goes there unless the agent asks for a subthread (`in: subthread`, side
  work hanging from its message) or a new thread. The same agents work
  there, the same way, from the conversation up to that message. What's
  said there is read, answered and waited for there, and opening it waits
  for nothing. To say something in the thread it hangs from too, an agent
  sends it with `also`, as a person does: a copy goes there, saying which
  subthread it's from, and wakes whom it's to there, and only there. An
  agent always knows where it is: its prompt says so, and what it's for
  to send up; a marker shows where the subthread starts. Runs queue per
  thread or subthread, and agent.

- Agents are the app's (its `agents` resource). Three optional hooks widen
  that, each an unrecorded Action called as the asker, and cost nothing
  when absent: `agentSources` say what agents beyond the app's are (the
  team feature's, agents people make), the `roster` says who answers
  in a space (the spaces feature's): conversations there go to its
  default (but one with its own: lib/responders.ts), and only its agents are mentioned or messaged there, and
  `agentModel` says which model an agent thinks with in a space (the
  tiers feature's), asked once each run of a turn; null, or none, is its
  own. Without a roster, every agent answers everywhere. `thread.agents`
  answers both for front ends.
- Each model call is tagged with its thread, agent, turn and space, for
  whoever records its use.

Declares resource kinds the app (or another feature) fills in, plain objects:
- `agents`: { instructions, model, effort?, maxTokens?, temperature?,
  tools?, description?, default?, name?, icon? }, where `model` is
  `"provider/model"`, an alias, or a list tried in order (see the models feature);
- `tools`:  { description, input?, run(input) };
- `agentSources`: { action }: `{ names }` in, the definitions of those the asker meets out;
- `roster`: { action }: `{ space }` in, `{ agents, default?, people? }` out;
- `agentModel`: { action }: `{ agent, space? }` in, a model or null out;
- `contactSend`: { action }: asked as a contact about to send, `{ thread?,
  files }` in (each file's name, type and size), and for each file it
  uploads, as a message to nobody (`to: []`) carrying it; it refuses, or
  answers `{ thread?, transcribe?: false }` (see lib/contact-send.ts);
- `additions`: { order?, agents? }, each with an `addition:<name>` View in
  the place that shows it, given `{ thread, answer }` (see `Addition`).

- Everything in `pairz/features/chat/contract`.

## `pairz/features/chat/web`

### chatWeb

```ts
import { chatWeb } from "pairz/features/chat/web";
import web from "pairz/features/chat/web";
const chatWeb: Feature
```

Chat's web front end, for the browser: home (a new chat), how a chat looks
with what agents are writing right now, a message and its files, where you
type, and at the top of the sidebar, starting one. With spaces' front end,
a space's chats: its Chats tab (`chats`, searchable; the archived ones
apart at its end, folded, `chats.archived`) and, under it in the sidebar,
its latest (`chats.recent`), through spaces' `tabs` and
`spaceSidebar` resources (named here; chat imports nothing of spaces').
A chat's header, a list's row and the palette rename, move, archive and
restore it (`chat.archive`); archived, its page says so, with Restore.
In the command palette (the web shell's `palette`): chats to go to, a new
one, and moving the one open to another space, through spaces' picker
(`space.pick`, by name), as each chat's menu does; before it moves, who'll
see it there and what it drew on (`chat.moving`, from `thread.moving`).

A chat shared with someone outside its space (a contact) has staff notes
beside it (`chat.notes`: its team's alone, in a lane opened from its
header, or a switch on a phone), where agents look things up and draft
replies that go on to the chat, reviewed, as the person's own.

Where threads fold under their messages (channels'), the one the address
names opens beside the conversation (`chat.replies`), and its header's
"Threads" lists them all, at every depth, latest first (`chat.threads`).

In a chat, what agents wait on you for shows over where you type, once
their turn is over (`chat.asks`): a card each, with only the answers it
takes (`chat.approve`), and keys for them (the arrows move between its
answers; 1, 2, 3… answer); in other chats, at the top of the sidebar
(`chat.waiting`). On the rail, the sidebar folded, starting a chat and
what waits on you are an icon each (`new-thread.rail`, `chat.waiting.rail`).

In a chat, agents show as they're named, with their emoji (`thread.agents`),
each name a link to its page (`/agent/<id>`, another front end's: team's),
and `@` lists those answering in its space. Add it beside the web shell:

```ts
await web({ features: [webShell, chatWeb], root });
```

Home offers a few ways to start: the `suggestions` resource, which an app
adds to, or `null`s out (`{ suggestions: { week: null, dice: "Roll a die" } }`).

Other front ends add to a conversation, and to home, through resource kinds
(their shapes are in contract.ts):

- `conversation`: Views it shows over where you type, with hints
  `{ thread, in, side, working, busy }`: what to answer there, once the
  agents' turn is over (chat's own asks: `{ asks: { view: "chat.asks" } }`);
  and what a front end does before the box sends (`beforeSend`, given the
  words, the files, the conversation and how to call Actions): take the
  chat over first, or check it, holding the message (`false`) or failing
  with words that show;
- `home`: Views home shows over its greeting, with hints `{ in }`
  (invitations to join a space);
- `toolViews`: by tool, the View that shows a call to it, instead of the
  call as data (`{ terminal: "computer.step" }`), while it runs and after;
- `askViews`: by a kind of ask (an approval's `work`), the View that says
  what's asked on its card, and its icon, instead of chat's own words
  (`{ terminal: { view: "computer.ask", icon: "terminal" } }`); it gets the
  approval and hints `{ agent, aside }`, and chat draws the card and the
  answers around it (a share, an answer handed back: chat's own words);
- `refusals`: by the code a send was refused with, the View shown over
  where you type instead of the error, with what was typed and a way to
  send it again (`{ not_here: { view: "space.not-here" } }`: adding the
  agents it named to the space);
- `composerNotes`: by key, Views it shows over where you type, in a
  conversation and on home, with hints `{ thread?, in?, working }`: what to
  know before sending, or nothing (`{ billing: { view: "billing.composer" } }`:
  that the org is out of credits).

A front end puts words in a conversation's box itself with `handDraft`
(chat's contract): typed in after what's there, for the person to send.

- Everything in `pairz/features/chat/contract`.

## `pairz/features/chat/terminal`

### chatTerminal

```ts
import { chatTerminal } from "pairz/features/chat/terminal";
import terminal from "pairz/features/chat/terminal";
const chatTerminal: Feature
```

Chat's terminal front end, for the process that draws the terminal: how a
conversation, a message, its author and a reply being written look there,
chat's commands, and what agents wait on you for, just above where you
type (`approvals`). Add it beside `chat` (which every process has):

```ts
features: [...app, terminalShell, chatTerminal]
```

- Everything in `pairz/features/chat/contract`.

## `pairz/features/chat/contract`

### ANSWERS

```ts
import { ANSWERS } from "pairz/features/chat/contract";
const ANSWERS: ("once" | "thread" | "origin" | "always" | "deny" | "here" | "me")[]
```

Every answer there is: yes this once, in this conversation, whenever what
set it going runs (`origin`), always, or no; and, for an answer handed
back, post it here, or send it to the asker alone.

Values: `once`, `thread`, `origin`, `always`, `deny`, `here`, `me`.

### ActionTool

```ts
import type { ActionTool } from "pairz/features/chat/contract";
type ActionTool = {
  action: string;
  description?: string;
  title?: string;
  offer?: Offer;
  annotations?: ToolAnnotations;
  always?: boolean;
  group?: string;
  outside?: false;
}
```

A tool that is an Action, by name, in the `tools` resource: its input and
description are the Action's (a `description` here says it for the model
instead), and calling it calls the Action, as the agent, for its person.
MCP's servers list Actions the same way.

### Addition

```ts
import type { Addition } from "pairz/features/chat/contract";
type Addition<Part = unknown> = {
  key: string;
  parts: Part[];
  fallback?: Part[];
  note?: string;
}
```

What an `addition:<name>` View returns: the parts to show (each in the
place's own terms), once per chat per `key` (at most 120 of `[\w:.-]`:
`trips:9f2a`), what goes instead when the place refuses a part
(`fallback`: the trips as a text list), and a line the model is told after
that answer (`note`: "6 trips as a carousel").

### AdditionEntry

```ts
import type { AdditionEntry } from "pairz/features/chat/contract";
type AdditionEntry = {
  order?: number;
  agents?: string[];
}
```

An `additions` resource: what a feature shows after an agent's final
answer, in a place that can (WhatsApp: a carousel of trips after the
answer that found them). Its content is a View, `addition:<name>`, which
that place looks up, given `{ thread, answer }`: it returns an `Addition`, several, or
nothing. Lowest `order` first; only after the answers of `agents`, when it
names them.

### AdditionShown

```ts
import type { AdditionShown } from "pairz/features/chat/contract";
type AdditionShown = ShownFields & {
  _id: string;
}
```

### Agent

```ts
import type { Agent } from "pairz/features/chat/contract";
type Agent = {
  instructions: string;
  /** `"provider/model"`, an alias from `resources.model`, or a list tried in order. */
  model: ModelRef;
  /** How hard it thinks, for a reasoning model; the catalog checks the model takes it. */
  effort?: Effort;
  maxTokens?: number;
  temperature?: number;
  /** Names of `tools` resources it may call, and `send_message` to talk to others. */
  tools?: string[];
  /** The skills it may read (the skills feature's), by name; all of them when not said. */
  skills?: string[];
  /** The integrations it may use, by their ids (mcpClient's: a catalog entry's, or a connection's own when it has none); none when it's empty. All its person has connected when not said. */
  integrations?: string[];
  /** It came from outside: made by someone its people don't know. What it does, and what it hands to other agents, reaches no Personal space, uses no integration but those it lists (none when it lists none), no tool that isn't for one (`Tool.outside`), and stays in its space. */
  outside?: boolean;
  /** What it does, for other agents deciding whom to message. */
  description?: string;
  /** Joins new conversations; with the access feature, works in every space, new ones too (the first their default responder), until someone says otherwise. When no agent does, the first declared does, but one that says `false`: it works where it's given a place (by a plugin that `uses` it, or whoever manages a space). */
  default?: boolean;
  /** What it's shown as, when not its name (one people made: "Maya", called `maya`). */
  name?: string;
  /** An emoji it's shown with. */
  icon?: string;
  /** The spaces it works in, with the access feature: its list of who sees it (spaces' `Seen`). */
  in?: string[];
  /** One the app declares, as it is (`app`) or as the org changed it (`changed`): not one people made. */
  from?: "app" | "changed";
  /** One of the app's agents whose model it takes where the app chooses its agents' models (the `agentModel` resource: the tier's, as that agent's), keeping `model` where nothing chooses: one an org made that works like one of the app's. */
  like?: string;
  /** How much of a conversation it's sent. `maxAge` (ms): what's older, back from the newest message it sees, stays out of its prompt (summaries of it too), and in the chat. The start moves in steps of a tenth of it (`ageStart`), so the prompt only grows between steps. */
  history?: {
    maxAge?: number;
  };
}
```

### AgentModel

```ts
import type { AgentModel } from "pairz/features/chat/contract";
type AgentModel = {
  action: string;
}
```

An `agentModel` resource: the Action saying which model an agent thinks
with in a conversation (the tiers feature's), `{ agent, space?, thread? }`
in (`agent`: the kind it works `like`, else its name), a model (as `model`
takes it) or null (its own) out. Asked as the turn, once each run, so it
reads only what's cheap.

### AgentSource

```ts
import type { AgentSource } from "pairz/features/chat/contract";
type AgentSource = {
  action: string;
}
```

An `agentSources` resource: an Action saying what agents beyond the app's
are (a feature where people make them), by name: `{ names }` in, the
definitions of those the asker meets out. Unrecorded, called as the asker.

### Answer

```ts
import type { Answer } from "pairz/features/chat/contract";
type Answer = typeof ANSWERS[number]
```

### Approval

```ts
import type { Approval } from "pairz/features/chat/contract";
type Approval = ApprovalFields & {
  _id: string;
}
```

### Ask

```ts
import type { Ask } from "pairz/features/chat/contract";
type Ask = Asking & {
  /** What a yes lets, as a refusal says it to the agent: "run this on their computer". */
  doing: string;
  /** The agent's question to its person, in its own words: "May I run this on your computer?". */
  question: string;
}
```

### AskView

```ts
import type { AskView } from "pairz/features/chat/contract";
type AskView = {
  view: string;
  icon?: IconName;
}
```

An `askViews` resource entry: by a kind of ask (an approval's `work`), the
View that says what's asked on its card in a conversation, and the icon
beside it, in place of chat's own words (a computer's command, as a
command). The View gets the approval and hints `{ agent, aside }`: the
agent as it's named, and whether it was asked in a side thread. Chat draws
the card around it and its answers: only those the ask takes.

### Asking

```ts
import type { Asking } from "pairz/features/chat/contract";
type Asking = Pick<Approval, "owner" | "for" | "agent" | "thread" | "work" | "on" | "detail" | "answers"> & Partial<Pick<Approval, "in" | "text" | "covers" | "name" | "people" | "preview">>
```

What a feature asks about: the approval as it's kept, but its state; and its own fields too.

### BACK

```ts
import { BACK } from "pairz/features/chat/contract";
const BACK: "back"
```

An ask about an answer handed back (`approval.work`): post it where it came from, or not.

### CALL_TOOL

```ts
import { CALL_TOOL } from "pairz/features/chat/contract";
const CALL_TOOL: "call_tool"
```

### CONTACT_TEXT

```ts
import { CONTACT_TEXT } from "pairz/features/chat/contract";
const CONTACT_TEXT: 4096
```

The most a contact's message says: WhatsApp's own most, 4,096 characters.

### ChatSettings

```ts
import type { ChatSettings } from "pairz/features/chat/contract";
type ChatSettings = {
  /** Past `above` tools in a turn (16), only those that are `always` (and the ones named in `always` here: an app's choice of another feature's) are offered as themselves; the rest are found with `search_tools` and called with `call_tool`, the same tools every turn, so the prompt's cache holds. At `above` or under, every tool is offered as itself. Past it, `run_code` too, which runs JavaScript calling the tools marked `code` (lib/run-code.ts): `code: false` takes it away, as does `PAIRZ_RUN_CODE=off` in the server's environment (read each turn: off without a release). A run may take `codeMs` milliseconds (120,000: 2 min), kept within 5,000–600,000; its description says how long. */
  toolSearch?: {
    above?: number;
    always?: string[];
    code?: boolean;
    codeMs?: number;
  };
  /** How many agent messages in a row, after a person's, may start another agent's turn. Replies still resume agents waiting for them. Off by default. */
  maxHops?: number;
  /** How many steps (model calls) one agent turn may take before it fails, so a runaway agent stops. Off by default: a turn goes on until it answers, waits, or someone stops it (`chat.stop`). */
  maxSteps?: number;
  /** The app shows a space's threads as channels (chat's web front end's `threads` resource, named and few, as `chatChannels` sets it): agents are told so, and start a new thread only when asked for one. Off by default. */
  channels?: boolean;
  /** The channel every shared space starts with, by its title (`"general"`, as the page's `threads` resource names it): made as the space is, so it's there before anyone opens the space. None by default. */
  starter?: string;
  /** The model that transcribes audio sent with a message (default: the `transcribe` alias, from `resources.model`). */
  transcriber?: ModelRef;
}
```

Chat's settings: the `chat` resource, which an app patches (`resources: { chat: { maxHops: 3 } }`).

### ComposerControl

```ts
import type { ComposerControl } from "pairz/features/chat/contract";
type ComposerControl = {
  view: string;
  order?: number;
}
```

A `composerControls` resource: a View beside the send button, on home and
in a conversation, with hints `{ thread?, in? }` (none from home): a small
control for how what's sent goes (the tier it runs on). Lowest `order`
first; one with nothing to offer returns null.

### ComposerNote

```ts
import type { ComposerNote } from "pairz/features/chat/contract";
type ComposerNote = {
  view: string;
  order?: number;
}
```

A `composerNotes` resource: by key, a View shown over the box where you
type, in a conversation and on home, with hints `{ thread?, in?, working }`
(the chat, none from home; its space; whether agents are at work): what to
know before sending, or what's at hand here: a `Notice`, a row of chips,
any content. Lowest `order` first, each on its own line; a View with
nothing to say returns null, and takes no room (nor does one not ready).

### ContactSend

```ts
import type { ContactSend } from "pairz/features/chat/contract";
type ContactSend = {
  action: string;
}
```

A `contactSend` resource: the Action that lets a contact's message in,
asked as the contact before anything's sent, with where it goes (`thread`,
when it names one), what it carries (each file's name, media type and
size), and `to: []` when it goes to nobody (no agent answers it: no turn
to pay for). Each file a contact uploads to send is asked first too, as a
message to nobody carrying it. It refuses it (a limit), or answers where it goes when it names no
chat (`thread`: the contact's own) and `transcribe: false` when its audio
goes untranscribed.

### ContextEntry

```ts
import type { ContextEntry } from "pairz/features/chat/contract";
type ContextEntry = {
  place: "system" | "turn";
  agents?: string[];
  instructions?: boolean;
}
```

A `context` resource: where text a feature or app adds to agents' prompts
goes. The text is the `context:<name>` View of the thread. `system` text must
be stable (it is cached across turns); `turn` text comes after the
conversation when it says something new (when it's not what the agent was
last told there), and stays in the conversation where it came. It goes to
every agent unless `agents` says. Any other text is tagged as information,
not instructions; `instructions` is for the app's own words on how its
agents work (a charter): `system` text sent as they are, after the agent's
own instructions.

### ConversationView

```ts
import type { ConversationView } from "pairz/features/chat/contract";
type ConversationView = {
  view?: string;
  order?: number;
  beforeSend?(sending: Sending, call: ViewContext["call"]): boolean | void | Promise<boolean | void>;
}
```

A `conversation` resource: what a front end adds where a conversation is
typed in, on the web (its page, and a chat's staff notes beside it): a
View, a hook before sending, or both. Lowest `order` first.

Its `view` shows over where you type, with hints `{ thread, in, side,
working, busy }` (the thread, its space, its side threads, whether an
agent's turn is running there, and whose): something to answer there, such
as an agent waiting on your OK, here or in a side thread. `busy` lists the
agents with a turn step live in the thread or its subthreads, each kept
600 ms after its last one ends (a turn's steps come about 50 ms apart), and
`working` is whether there are any; so a View that waits for an agent's
turn to be over shows once, when it is, whoever else works on. A View with
nothing to show returns null.

Its `beforeSend` is asked as the person sends from that box (Enter, or the
send button), before anything goes, with what's sent (`Sending`) and how
the page calls Actions, as the person: to act first (take the conversation
over) or to check it. It may take its time; the box says it's sending
meanwhile. `false` holds the message: nothing goes, what's typed stays, and
the front end says why itself (its View). Thrown, nothing goes either, and
its words show over the box, as a refused send's do. Hooks run one after
another; the first to hold or throw stops the rest. A function: a front
end's resource, in the page's features.

```ts
conversation: {
  desk: { view: "desk.bar", order: 5, beforeSend: ({ thread }, call) => call("desk.take", { thread }) },
}
```

### FAILED

```ts
import { FAILED } from "pairz/features/chat/contract";
const FAILED: "Something went wrong running that tool. Try again in a moment."
```

What a model is told of a failure whose words aren't for it.

### FILE_CHARS

```ts
import { FILE_CHARS } from "pairz/features/chat/contract";
const FILE_CHARS: 20000
```

How much of a text file an agent is sent.

### FILE_DATA

```ts
import { FILE_DATA } from "pairz/features/chat/contract";
const FILE_DATA: 14000000
```

The most a file's content may be, as base64 (about 10 MB): people's and agents' alike.

### File

```ts
import type { File } from "pairz/features/chat/contract";
type File = FileFields & {
  _id: string;
}
```

### FileAbout

```ts
import type { FileAbout } from "pairz/features/chat/contract";
type FileAbout = Pick<File, "_id" | "name" | "type" | "size" | "voice" | "transcript" | "thread" | "in" | "private" | "draft" | "at">
```

A file as `file.about` answers it: everything but its content.

### Grant

```ts
import type { Grant } from "pairz/features/chat/contract";
type Grant = GrantFields & {
  _id: string;
}
```

### HomeView

```ts
import type { HomeView } from "pairz/features/chat/contract";
type HomeView = {
  view: string;
  order?: number;
}
```

A `home` resource: a View home shows on the web, over its greeting, with
hints `{ in }` (where the person works): something for them now, such as
invitations to join a space. Lowest `order` first; a View with nothing to
show returns null.

### Letting

```ts
import type { Letting } from "pairz/features/chat/contract";
type Letting = {
  owner: string;
  on: string;
  agent: string;
  work: string;
  origin: Origin;
  /** What the asking feature keeps of its own on the grant (computers: `computer`). */
  also?: Record<string, unknown>;
}
```

A yes for what a person set up to run, for one agent's kind of work on one thing.

### Listed

```ts
import type { Listed } from "pairz/features/chat/contract";
type Listed = LlmTool & {
  always?: boolean;
  group?: string;
  annotations?: ToolAnnotations;
  code?: boolean;
}
```

One of a turn's tools, with what decides where it's offered.

### Live

```ts
import type { Live } from "pairz/features/chat/contract";
type Live = LiveFields & {
  _id: string;
}
```

A live document; `LiveFields` is one as it's written (`Omit` would lose its open fields).

### LiveCall

```ts
import type { LiveCall } from "pairz/features/chat/contract";
type LiveCall = {
  [field: string]: unknown;
  id: string;
  name: string;
  input?: Record<string, unknown>;
  output?: string;
}
```

### MEDIA_TYPE

```ts
import { MEDIA_TYPE } from "pairz/features/chat/contract";
const MEDIA_TYPE: RegExp
```

What a file's media type looks like: `type/subtype`, then parameters
(`audio/ogg; codecs=opus`, as WhatsApp sends voice notes), on one line:
an agent is told it (`[file a.bin: <type>, …, id …]`).

### MEDIA_TYPE_LENGTH

```ts
import { MEDIA_TYPE_LENGTH } from "pairz/features/chat/contract";
const MEDIA_TYPE_LENGTH: 127
```

The longest media type a file may say it is (RFC 6838's longest type or subtype name).

### Message

```ts
import type { Message } from "pairz/features/chat/contract";
type Message = MessageFields & {
  _id: string;
}
```

### Moving

```ts
import type { Moving } from "pairz/features/chat/contract";
type Moving = {
  /** Moved to one space: that one, and the people in it, as its page counts them. */
  to?: MovingPlace;
  people?: number;
  /** What anyone who sees it reads in it: its messages, and its files. */
  messages: number;
  files: number;
  /** The other spaces it drew on that the asker reaches. */
  drew: MovingPlace[];
  /** How many more it drew on that the asker doesn't reach. */
  elsewhere: number;
}
```

What `thread.moving` answers: what a conversation shows to who'd see it next, and what it drew on.

### MovingPlace

```ts
import type { MovingPlace } from "pairz/features/chat/contract";
type MovingPlace = {
  _id: string;
  name: string;
  kind: string;
  owner?: string;
}
```

A space as `thread.moving` names it: a Personal one by its person (`owner`).

### Offer

```ts
import type { Offer } from "pairz/features/chat/contract";
type Offer = true | string[] | ((agent: string, thread: Thread, ctx: ViewContext) => boolean)
```

Whom a tool is offered to: everyone, these agents, or decided per agent and thread.

### Origin

```ts
import type { Origin } from "pairz/features/chat/contract";
type Origin = {
  /** What it is: `routine`. */
  kind: string;
  id: string;
  /** As people say it: "Morning news". */
  name: string;
  rev: number;
  /** Where to see it, on this app. */
  path?: string;
}
```

### Prompt

```ts
import type { Prompt } from "pairz/features/chat/contract";
type Prompt = {
  tools: LlmTool[];
  system: string[];
  history: LlmMessage[];
  turn: Told[];
  read?: string[];
}
```

What an agent is sent: its tools, then the zones the prompt cache wants
(stable, then growing, then new). And which messages of the conversation
are in there (`read`, by id).

### Ran

```ts
import type { Ran } from "pairz/features/chat/contract";
type Ran = {
  output: string;
  failed?: {
    told: string;
    public?: true;
  };
  unchecked?: true;
  share?: Refused;
  sent?: string;
  asked?: string;
  awaits?: string[];
  waiting?: true;
}
```

What the record keeps of a call (`chat.tool`'s answer), as plain data: its
output; failed, what its caller is told of it, and whether those words are
for anyone (`public`); input that didn't fit (`unchecked`); a write refused
as a share, where it would go (`share`, which its person is asked about);
and what it sent through `chat.post`: its message (`send_message`'s,
`sent`), its question (`asked`), the replies its step waits for
(`awaits`), and that it waits for a yes, where no turn does (`waiting`).

### RefusalView

```ts
import type { RefusalView } from "pairz/features/chat/contract";
type RefusalView = {
  view: string;
}
```

A `refusals` resource: by a code `chat.send` can refuse a message with
(`not_here`), the View shown over where you type in its place, the
message kept there: what to do about it. Its hints: `{ thread?, in,
names, text, message, resend, dismiss }`: the chat (none from home), its
space, the names the message mentioned that don't answer there, what was
typed, the refusal's words, and two functions: `resend()` sends it again,
as it is, and `dismiss()` puts the View away. Without one for a code, the
refusal shows as an error.

### Roster

```ts
import type { Roster } from "pairz/features/chat/contract";
type Roster = {
  here: string[];
  default: string[];
  people?: string[];
  open?: true;
}
```

Who is in a space, for its conversations: the agents there (`here`), its
default responder (`default`: none, no agent), and its people (`people`,
their ids). The `roster` resource names an Action that
says (the spaces feature's, from its members), called as the asker.
Without one, or without a space, every agent answers everywhere (`open`):
`here` is the app's, and conversations go to its defaults; it reads
nothing.

### RosterSource

```ts
import type { RosterSource } from "pairz/features/chat/contract";
type RosterSource = {
  action: string;
}
```

A `roster` resource: the Action saying who answers in a space, `{ space }` in,
`{ agents, default?, people? }` out.

### SAID

```ts
import { SAID } from "pairz/features/chat/contract";
const SAID: Record<Answer, string>
```

What each answer says, on the person's card and in the conversation as
theirs (`origin` names what set the work going: "Yes, for this routine").

### SEARCH_TOOLS

```ts
import { SEARCH_TOOLS } from "pairz/features/chat/contract";
const SEARCH_TOOLS: "search_tools"
```

### SEND

```ts
import { SEND } from "pairz/features/chat/contract";
const SEND: "send_message"
```

### SHARE

```ts
import { SHARE } from "pairz/features/chat/contract";
const SHARE: "share"
```

An ask about a share (`approval.work`).

### Sending

```ts
import type { Sending } from "pairz/features/chat/contract";
type Sending = {
  thread: string;
  in?: string;
  text: string;
  files: { name: string; type: string }[];
}
```

What a `conversation` entry's `beforeSend` is given as the person sends:
the conversation (a chat's notes are one too) and its space, the words
(trimmed; empty for files alone), and the files going with them, a voice
message among them, by name and media type.

### ShownCall

```ts
import type { ShownCall } from "pairz/features/chat/contract";
type ShownCall = {
  /** The call's id. */
  _id: string;
  name: string;
  input?: Record<string, unknown>;
  /** What it returned, as the agent read it (JSON, or words). */
  output?: string;
}
```

A tool call, as a `toolViews` View gets it: no `output` while it runs.

### Step

```ts
import type { Step } from "pairz/features/chat/contract";
type Step = ToolCall & {
  output: string;
  sent?: string;
  asked?: string;
  calls?: Step[];
}
```

A call as its step keeps it; `run_code`'s, with the calls its code made (`calls`), each one's own.

### Team

```ts
import type { Team } from "pairz/features/chat/contract";
type Team = Omit<Seated, "people"> & {
  people: Named[];
  /** The asker only reads there: what they'd write is refused (a guest, where all spaces write). */
  reads?: true;
}
```

What `thread.agents` tells a page: a roster, its people as `@` names them (but the asker).

### Thread

```ts
import type { Thread } from "pairz/features/chat/contract";
type Thread = ThreadFields & {
  _id: string;
}
```

### ThreadsSettings

```ts
import type { ThreadsSettings } from "pairz/features/chat/contract";
type ThreadsSettings = {
  /** Where a person makes one (`"header"` unless said): `"header"` (the sidebar's top, a chat's header, a space's header, home), `"list"` ("Add" in a space's list of them, and its header), `"none"` (agents and Actions only). */
  create?: "header" | "list" | "none";
  /** Whether one is named before it opens, and so listed as a channel (`thread.channel`): no unless said. */
  named?: boolean;
  /** What home opens on (`"new"` unless said): `"new"`, an empty chat to start, or `"last"`: in the space it's in, the thread last opened on this device there, else the latest channel, else the space's starter, made then. */
  landing?: "new" | "last";
  /** The thread every space starts with, by its title (`"general"`): none by default. */
  starter?: string;
  /** Where a thread hanging from a message shows, a subthread (`"inline"` unless said): `"inline"`, its messages beside the conversation's, or `"folded"`, under the message as "3 replies", opened beside it, with "Reply in thread" on every message (Slack's). */
  replies?: "inline" | "folded";
}
```

### Tool

```ts
import type { Tool } from "pairz/features/chat/contract";
type Tool<I = Record<string, unknown>> = {
  description: string;
  input?: JSONSchema;
  /** Offered to every agent (`true`), to these, or where this says so (say, once a thread is summarized), without being listed in their `tools`. A function decides for agents that list it too: where it says no (working for a contact, say), it isn't offered. */
  offer?: Offer;
  /** What people see it called ("Search trips"), where they're shown it: its name otherwise. */
  title?: string;
  /** What it does to the world, for whoever decides how to call it (see `ToolAnnotations`). */
  annotations?: ToolAnnotations;
  /** Called beside an answer, never for what it tells the model (hanging up a call once the answer is said): a turn offered no tools but these is all answers, so a contact reads (and a caller hears) its words as they're written (`live.open`), as with no tools at all. */
  aside?: boolean;
  /** Offered as itself even where a turn's tools are many (past `toolSearch.above`): the others are found with `search_tools` and called with `call_tool` (lib/tool-search.ts). For what most turns use. Its `offer` still decides first. */
  always?: boolean;
  /** What it's listed under where it's found by search ("workflow", a server's name): else the word its name ends with (`create_card`: card). */
  group?: string;
  /** Callable from `run_code`'s code, past the threshold: for what never waits on anyone or sends anything (reading, a plain change, a server's tool). One that asks for a yes all the same, at run time, fails there without running: its agent calls it with `call_tool`. */
  code?: boolean;
  /** `false`: never for an agent from outside (`Agent.outside`), nor for work one is behind: neither offered nor run. For what reaches past the space it works in (its computers), or what would act later as its person (a routine). */
  outside?: false;
  /** Fields of its input that are run as they're written (a shell's command). A routine that calls it itself doesn't fill them in from what started it (`{card.title}`): whoever writes a card would choose what runs. */
  literal?: string[];
  run(input: I, ctx: ToolContext): unknown;
}
```

### ToolAnnotations

```ts
import type { ToolAnnotations } from "pairz/features/chat/contract";
type ToolAnnotations = {
  readOnly?: boolean;
  destructive?: boolean;
  idempotent?: boolean;
  openWorld?: boolean;
}
```

What a tool does to the world, as hints for whoever calls it: a model
outside (MCP's annotations), or an app asking before a destructive one.
Hints, not rules: what it may do is still what its caller may.

- `readOnly`: it changes nothing (a search).
- `destructive`: it may change or remove what's there, not only add.
- `idempotent`: calling it again with the same input changes nothing more.
- `openWorld`: it reaches outside the app (another company's system, the web).

### ToolAt

```ts
import type { ToolAt } from "pairz/features/chat/contract";
type ToolAt = Omit<ToolContext, keyof Context> & {
  retry?: boolean;
  approved?: string[];
  in?: string;
}
```

Where a call runs (`chat.tool`'s `at`): who calls it, in which thread, for
what message, and the call's own id; in an agent's turn, its turn, hops,
step and chat (see `ToolContext`). `retry`: run again as itself after it
was cut short where nothing recorded it (MCP's receipt), else the call's
own `retry`. `approved`: the places its person said yes to sharing into,
which its agent's work carries for this call. `in`: its thread's space,
where what it sends is written (the tool itself works where its agent's
work is: `ctx.in`). `run`: a run with no agent, instead of a turn.

### ToolContext

```ts
import type { ToolContext } from "pairz/features/chat/contract";
type ToolContext = Context & {
  /** The agent calling it, the thread it works in, and the message it answers. */
  agent: string;
  thread: string;
  trigger: string;
  /** This call's id, the same however many times it runs: the idempotency key for what it does outside (a payment, an email). An agent's call (and a contact's, over MCP) is on the record (`chat.tool`), and returns once: a retried turn answers it from the log. One cut short (its executor lost, the runtime closed) runs again as itself, with `retry` true, and the recorded Actions it called answer from the log; so is every call of a retried turn (one that ran without writing leaves nothing to tell it from one that never ran). Run again once the question it asked was answered, it's `<callId>:again`. */
  callId: string;
  /** In an agent's turn: the logical turn it runs in (the same across the waits it goes through), and how many agent messages in a row led to it. What it starts keeps them as its home (a message sent, a job started), so what comes back of it comes to that turn's thread. */
  turn?: string;
  hops?: number;
  /** In an agent's turn: the step this call is in (`<turn>:<n>`), and the chat its thread belongs to: where what it sends goes from. A call that can't go on without a person's answer (a yes) asks them with chat's `question` (or `ask`, for a yes), a message `chat.post` sends: the turn waits for the reply as it does for what it sends, and the call runs again, the same input, as `<callId>:again`, before its model goes on. Absent where no turn waits (a model outside, over MCP): there, a tool says in its output what it waits for. */
  step?: string;
  chat?: string;
  /** No agent's turn, but a run that goes on once a yes is given (a routine that calls a tool itself): its id. A call that needs one asks with chat's `ask`, and runs again, the same input, as `<callId>:again`, once `approval.answered` says it was let. */
  run?: string;
  /** Called from `run_code`'s code, which waits on nobody: what would ask its person (a yes, a question) fails instead, before doing anything, telling its agent to use `call_tool`. */
  code?: boolean;
}
```

### ToolPlan

```ts
import type { ToolPlan } from "pairz/features/chat/contract";
type ToolPlan = {
  offered: LlmTool[];
  found?: Map<string, Listed>;
  told?: string[];
  /** What `run_code`'s code may call, where it's offered. */
  code?: Set<string>;
  /** How long its run may take, in ms, as its description says. */
  codeMs?: number;
}
```

A turn's tools: those it's offered, and, past the threshold, those it finds. At the threshold
or under there's no `search_tools` to say what's missing: `told`, for its instructions.

### ToolRun

```ts
import type { ToolRun } from "pairz/features/chat/contract";
type ToolRun = {
  output: string;
  error?: unknown;
  unchecked?: true;
}
```

What a call ran into: its output as the agent's step keeps it, what was
thrown, if anything, and whether its input didn't fit the tool's schema.

### ToolSource

```ts
import type { ToolSource } from "pairz/features/chat/contract";
type ToolSource = {
  tools(at: { agent: string; thread: string }, ctx: Context): Promise<Record<string, Tool>>;
  /** What an agent should know of what it doesn't offer here (a server's tools that weren't loaded, and why): said where tools are found (`search_tools`). */
  notes?(at: { agent: string; thread: string }, ctx: Context): Promise<string[]>;
}
```

A `toolSources` resource: tools that come from data rather than the app's
code (a person's connected servers). Asked each turn, as the turn's agent
(`ctx`), and again when a call runs. Every tool it answers is offered to
that agent; a tool of the `tools` resource wins a name. It should answer
from what's stored: a turn waits on it.

### ToolViews

```ts
import type { ToolViews } from "pairz/features/chat/contract";
type ToolViews = Record<string, string | null>
```

A `toolViews` resource: by a tool's name, the View kind that shows a call
to it in a conversation, in place of chat's own (what it was given and
what it returned, as data, folded). The View gets the call (`ShownCall`)
and hints `{ thread }`, and `running: true` while it hasn't returned.

### Turn

```ts
import type { Turn } from "pairz/features/chat/contract";
type Turn = {
  thread: string;
  agent: string;
  trigger: string;
  hops: number;
  step?: string;
  /** A resumed turn: the logical turn it goes on with (its steps number on). */
  turn?: string;
  /** Whom the turn works for, when it's not whoever's writing woke it. */
  by?: Actor;
  /** What woke it, when that's not what it answers (`trigger`), or answers nobody: an agent's reply, or a job's end. It doesn't run when its prompt wouldn't show it (older than its window). */
  woke?: string;
}
```

A turn: its thread, its agent, the message it answers and how many agent
messages in a row led to it. Resumed from a wait whose step asked
questions, `step` is that step's message: its calls that asked run again
first, on a yes or an answer.

### WelcomeStep

```ts
import type { WelcomeStep } from "pairz/features/chat/contract";
type WelcomeStep = {
  title: string;
  description?: string;
  view: string;
  order?: number;
  roles?: string[];
  orgs?: string[];
}
```

A `welcome` resource: a step of the app's welcome, which home shows each
person once in a dialog, the first time they come to it (and again at
`/?welcome=1`): its title and a line under it, and a View (hints `{ in }`)
for what it says or asks. Lowest `order` first. `roles`: only those in the
org with one of them see it (`owner`, `admin`, `member`, `guest`; staff
see every step), as for the org's settings. `orgs`: only in orgs of those
kinds (`personal`, `team`), where the app serves many.

### WorkVerb

```ts
import type { WorkVerb } from "pairz/features/chat/contract";
type WorkVerb = "read" | "write"
```

What a tool may do in a space: read it, or write in it (add to it, change what's there).

### agentsNamed

```ts
import { agentsNamed } from "pairz/features/chat/contract";
function agentsNamed(ctx: Pick<ReadContext, "resources" | "call">, names: Iterable<string>): Promise<Record<string, Agent>>
```

Which of `names` are agents, and what each is: what the `agentSources` say
(one of the app's agents a source answers for is an org's own version of it,
over the app's), then the app's. The rest are people. Without sources, it
reads nothing.

### agentsOf

```ts
import { agentsOf } from "pairz/features/chat/contract";
function agentsOf(ctx: Pick<Context, "resources">)
```

The agents the app declares (its `agents` resource).

### agentsShown

```ts
import { agentsShown } from "pairz/features/chat/contract";
function agentsShown(ctx: ViewContext, names: Iterable<string>): Record<string, Agent> | undefined
```

`agentsNamed`, inside a View (through `thread.agents`): undefined while it
reads. A front end's Views run without the app's `agents` and
`agentSources` (the owner's resources), so there it asks about every name.

### ask

```ts
import { ask } from "pairz/features/chat/contract";
function ask<A extends Ask>(ctx: Asker, given: A): Promise<true | string>
```

True: go ahead. A string: what the agent is told instead. In an agent's
turn (`ask`), a call that needs a yes asks its person (a question to `for`,
its own request, by its `callId`) and the turn waits for the answer; run
again once answered, it goes ahead if this call was let, or says no. A run
with no agent (`run`) waits the same way. Elsewhere (a model outside), it
says what it waits for: one request for the same thing, however often it's
asked.

### askPerson

```ts
import { askPerson } from "pairz/features/chat/contract";
function askPerson<A extends PersonAsk>(ctx: ToolContext, person: string, asked: A): Promise<true | string>
```

`ask`, of the person the agent works for: yes this once or no, unless it takes other answers.

### defaults

```ts
import { defaults } from "pairz/features/chat/contract";
function defaults(agents: Record<string, Agent>): string[]
```

Who a conversation's messages go to when nobody is mentioned.

### handDraft

```ts
import { handDraft } from "pairz/features/chat/contract";
function handDraft(thread: string, text: string): void
```

Hands `text` to the composer of conversation `thread` on this page, after
anything handed there already: typed in after what's there, ready to send
or change. The person sends it; nothing goes by itself.

```ts
import { handDraft } from "pairz/features/chat/contract";
handDraft(ctx.hints.thread, "Your order 12 left today.");
```

### heldTold

```ts
import { heldTold } from "pairz/features/chat/contract";
function heldTold(m: Pick<Message, "held" | "via">, name?: string): string
```

What stands where a reply went elsewhere (`held`), as agents are told it:
in English, as they're told everything, with its person by `name`. People
read it in their own words (lib/held.ts).

### inCode

```ts
import { inCode } from "pairz/features/chat/contract";
function inCode(why: string): Error
```

Why a call from `run_code`'s code can't go on (`why`): public, so its agent reads it.

### isAnswer

```ts
import { isAnswer } from "pairz/features/chat/contract";
function isAnswer(m: Pick<Message, "_id" | "turn" | "failed" | "stopped">): boolean
```

Whether a message is an agent's final answer in its turn (`<run>:reply`), one that didn't fail.

### letOrigin

```ts
import { letOrigin } from "pairz/features/chat/contract";
function letOrigin(ctx: Context, l: Letting): Promise<void>
```

A yes for what a person set up to run (a routine): this agent may do this
kind of work on this thing whenever it runs, as it is now. It replaces a
yes for an older version, and answers what already waits on it: every run
stopped there carries on.

### lineage

```ts
import { lineage } from "pairz/features/chat/contract";
function lineage(db: Reads, id: string, options?: {
  agent?: string;
  shown?: boolean;
  limit?: number;
  since?: string;
  batched?: boolean;
}): Promise<Message[]>
```

A thread's messages, oldest first. A fork continues with its parent's, up
to the message it started at, and so on up the lineage; nothing is copied.
`agent` limits them to what that agent sees: the shared ones, its own
private steps, and what's to it alone; `shown`, to what people read. Which of an agent's own:

- `since` (where a summarized history turns whole, `""` before it does):
  every one from then on, and the latest HISTORY of what it inherited;
- `batched` (an agent's, unsummarized): the window `windowStart` says, and
  the latest HISTORY of what it inherited while that window starts at its
  first message;
- else the latest `limit` (HISTORY), through the lineage.

Each level is one query the owner keeps cached: of a fixed size (the
window is sliced from the latest 2 × HISTORY), so the cache holds one entry
per thread and agent, not one per turn.

### modelOf

```ts
import { modelOf } from "pairz/features/chat/contract";
function modelOf({ model, effort, maxTokens, temperature }: Agent): ModelRef
```

An agent's model, with the settings it calls it with.

### notesOf

```ts
import { notesOf } from "pairz/features/chat/contract";
function notesOf(thread: string): string
```

The id of a chat's notes: one per chat, so asking twice, or at once, finds the same.

### originKey

```ts
import { originKey } from "pairz/features/chat/contract";
function originKey(origin: Pick<Origin, "kind" | "id">)
```

How a grant names it: which one, whatever its version.

### originOf

```ts
import { originOf } from "pairz/features/chat/contract";
function originOf(actor: Actor | undefined): Origin | undefined
```

What set this actor's work going: theirs, or that of whom an agent works
for (`for`, kept as they are: see the runtime's actor.ts).

### placeIn

```ts
import { placeIn } from "pairz/features/chat/contract";
function placeIn(thread: Pick<Thread, "_id" | "in"> | null | undefined): string | undefined
```

Where what's in a thread is, and work in it (`message.in`, `ctx.in`): its place (spaces'
`placeOf`); none, in an app without spaces.

### planTools

```ts
import { planTools } from "pairz/features/chat/contract";
function planTools(given: Listed[], above: number, notes?: string[], code?: number | false): ToolPlan
```

Which of `all` a turn offers as themselves, past `above`; the rest are found.

### question

```ts
import { question } from "pairz/features/chat/contract";
function question(ctx: Asker, q: {
  to: string;
  text: string;
}): Promise<string | undefined>
```

Asks a person (`to`) something a call can't go on without, in its agent's turn: the agent's
message to them (`chat.post`), which the turn waits on with the rest of its step. Once they
answer, the turn runs the call again, with the same input, as `<callId>:again`, before its
model goes on: what it returns then is what the agent reads. The question's id (asked again
in the same call, the same question); none where no turn waits (a model outside, over MCP):
there, a tool says in its output what it waits for.

### ranAgain

```ts
import { ranAgain } from "pairz/features/chat/contract";
function ranAgain(ctx: {
  callId: string;
}): boolean
```

Whether a call runs again once the question it asked was answered (its id is `<callId>:again`):
a reply came, whatever it says. What it asked for is there now (a sign-in), or it isn't, and
asking again would only loop. Never a yes: a call that needs one asks with `ask`, which says.

### runTool

```ts
import { runTool } from "pairz/features/chat/contract";
function runTool(ctx: Context, name: string, input: unknown, at: ToolAt): Promise<ToolRun>
```

Runs the tool `name` with `input`, as `ctx` (whose reach it has), where `at` says.

### said

```ts
import { said } from "pairz/features/chat/contract";
function said(answer: Answer, asked: Pick<Approval, "origin">): string
```

An answer, as it's said for this ask.

### searched

```ts
import { searched } from "pairz/features/chat/contract";
function searched(found: Map<string, Listed>, input: unknown): string
```

What `search_tools` answers: the best matches, with their schemas, as JSON; or why none.

### seenOf

```ts
import { seenOf } from "pairz/features/chat/contract";
function seenOf(ctx: Pick<ViewContext, "db">, thread: Pick<Thread, "in"> | null | undefined): Seen | undefined
```

Who sees a thread, inside a View: its list; of one in a channel several spaces see, the
channel's (`undefined` while it's read, and in an app without spaces).

### sourcedNotes

```ts
import { sourcedNotes } from "pairz/features/chat/contract";
function sourcedNotes(ctx: Context, at: {
  agent: string;
  thread: string;
}): Promise<string[]>
```

What the app's `toolSources` say an agent should know here of what they don't offer (`notes`):
a source that fails says nothing this time.

### sourcedTools

```ts
import { sourcedTools } from "pairz/features/chat/contract";
function sourcedTools(ctx: Context, at: {
  agent: string;
  thread: string;
}): Promise<Record<string, Tool>>
```

What the app's `toolSources` offer an agent here, beyond its `tools`. A
source that fails offers nothing this time: the turn goes on without it.

### spaceIn

```ts
import { spaceIn } from "pairz/features/chat/contract";
function spaceIn(thread: Pick<Thread, "_id" | "in"> | null | undefined): string | undefined
```

The space a thread is in, when only that one sees it.

### textTold

```ts
import { textTold } from "pairz/features/chat/contract";
function textTold(m: Pick<Message, "held" | "via" | "silent" | "text">, name?: string): string | undefined
```

What a message says, as agents are told it: its text, or what stands for it, in English (where a
reply went, for one held elsewhere; an answer with no words).

### textual

```ts
import { textual } from "pairz/features/chat/contract";
function textual(type: string): boolean
```

### threadPath

```ts
import { threadPath } from "pairz/features/chat/contract";
function threadPath(thread: string, at?: string): string
```

Where a conversation opens: its address, in the space it shows in (`?in=`).

### toldOf

```ts
import { toldOf } from "pairz/features/chat/contract";
function toldOf(error: unknown): string
```

What a failed call tells the model that made it, the app's own or one
outside: a public failure's message (`failure(code, message, { public:
true })`), else only that it failed. The rest is logged, never told.

### tool

```ts
import { tool } from "pairz/features/chat/contract";
function tool<S extends JSONSchema>(def: ToolOptions<Infer<S>> & {
  input: S;
}): Tool
function tool<I = unknown>(def: ToolOptions<I> & {
  input?: never;
}): Tool
function tool(def: ToolOptions<never> & {
  input?: JSONSchema;
}): Tool
```

A tool whose `run` input type comes from its JSON Schema.

A tool whose input is its `run`'s first parameter's type (`run(input: Booking, ctx)`): in its own
file, `resources/tools/<name>.ts`, `pairz gen` writes its `input` from that type. Without a type
there, it has none, and takes any object.

### toolText

```ts
import { toolText } from "pairz/features/chat/contract";
function toolText(ctx: Pick<Context, "render">, call: Step, viewer: Viewer): Promise<string>
```

What a call's result reads as to a model (`viewer`): its tool's View, else its output.

### toolsOf

```ts
import { toolsOf } from "pairz/features/chat/contract";
function toolsOf(app: {
  resources: Resources;
  actions?: Readonly<Record<string, { description?: string; input?: unknown }>>;
  describe?(): Description;
}): Record<string, Tool>
```

The app's tools: the `tools` resource, each entry that names an Action
(`{ action }`) made the tool it is, its input and description the Action's
(its `actions`, else `describe()`'s), its run a call of the Action; every
input `closed`. Wherever the app's tools are listed or run (a
turn, a prompt, MCP, a startup check), they're these. An entry naming an Action no feature declares throws.

### unfit

```ts
import { unfit } from "pairz/features/chat/contract";
function unfit(name: string, tool: Tool, input: unknown): Ran | undefined
```

What the record would keep of a call to `tool` whose input doesn't fit it, without running it
or recording it: for a caller that keeps a stranger's input that doesn't fit off the record (an
MCP server's call). Undefined when it fits.

### unwrapped

```ts
import { unwrapped } from "pairz/features/chat/contract";
function unwrapped(input: unknown, has: (name: string) => boolean): { name: string; input: Record<string, unknown> } | string
```

The call `call_tool` stands for: the tool it names, one this turn has, and its arguments (an
object, or JSON of one); else what's wrong, for the model.

### usedAt

```ts
import { usedAt } from "pairz/features/chat/contract";
function usedAt(place?: string): { space?: string }
```

Where usage says it was: its space; what several see, the org's (`*`), as its reports say.

### withdraw

```ts
import { withdraw } from "pairz/features/chat/contract";
function withdraw(ctx: Context, filter: Record<string, unknown>): Promise<void>
```

What's asked about something that's gone (a computer forgotten, an
integration uninstalled): the asks go, but those a turn waits on, answered
no as their person would (`No: <detail>`): it goes on without it. Answered
before it's told, and kept so: a turn that found no answer would ask again.

### workIn

```ts
import { workIn } from "pairz/features/chat/contract";
function workIn(ctx: Context & {
  in?: string;
}, named: unknown, verb?: WorkVerb): Promise<{ in: string } | string>
```

`{ in }`: where the tool works, the space named or its conversation's. A
string: why it can't, for the tool to return as it is.

### workingFor

```ts
import { workingFor } from "pairz/features/chat/contract";
function workingFor(actor: Actor | undefined): Actor | undefined
```

Whom an agent's run works for, as what comes back to it works for them
again (a reply that resumes it, a notification, a job's end): the person
as they are (staff, a key's limit), with what set the work going (a
routine's run), what led to it and what it's held to (an agent from
outside behind it), never where they asked from nor who acted before them.
None when the run works for nobody (it runs as the system).

## `pairz/features/chat-channels`

### chatChannels

```ts
import { chatChannels } from "pairz/features/chat-channels";
import chatChannels from "pairz/features/chat-channels";
const chatChannels: Feature
```

Channels, ready made: a feature for the page that shows a space's threads as
channels (Slack-like) instead of chats (ChatGPT-like). A space's few named,
long-lived threads, listed by name under it; each added by name, from the
list ("Add channel") or the space's header, nowhere else; every space
starts with "general", which stays; opening a space goes back to the
channel last open there. Routine runs, side work agents started and chats
from before are listed apart, under "Other conversations"; renaming one
makes it a channel. Same threads either way (chat's lib/threads.ts): only how
they're presented changes.

```ts
// the page
import { chatChannels } from "pairz/features/chat-channels";
import { chatChannelsPtBr } from "pairz/features/chat-channels-pt-br";
import { chatWeb } from "pairz/features/chat/web";
await web({ root, features: [webShell, chatWeb, spacesWeb, chatChannels] });
// in Portuguese, after ptBR: [ptBR, webShell, chatWeb, spacesWeb, chatChannels, chatChannelsPtBr]
// the server, so agents start new threads only when asked, and every shared space starts
// with "general", made with it
chat: { channels: true, starter: "general" }
```

Its words are chat's and spaces' (`chat.*`, `spaces.*`), said of channels:
an app changes any of them after it, as every word.

## `pairz/features/chat-channels-pt-br`

### chatChannelsPtBr

```ts
import { chatChannelsPtBr } from "pairz/features/chat-channels-pt-br";
import chatChannelsPtBr from "pairz/features/chat-channels-pt-br";
const chatChannelsPtBr: Feature
```

Channels' words in Brazilian Portuguese: after `ptBR` and `chatChannels`, it has the last word.

## `pairz/features/computers`

### computerDownloads

```ts
import { computerDownloads } from "pairz/features/computers";
function computerDownloads(from?: { dir: string } | { url: string }): Promise<Feature>
```

The app's downloads of the computer program, as a feature (see
lib/downloads.ts): this Pairz's release on GitHub by default, a release
folder of its own (`{ dir }`, served at `/computer/download/`), or one at
a URL (`{ url }`).

```ts
features: [...features, await computerDownloads()]
```

### computers

```ts
import { computers } from "pairz/features/computers";
import computers from "pairz/features/computers";
const computers: Feature
```

Computers: people connect a machine (the computer program, run once, with
a one-time code) to a space, and the agents of that space's conversations
work on it. A computer is in its owner's Personal space, or shared into
others (its desks: one per space, with a folder of its own there), where
every member, and their agents, use it; each with their own shell, jobs
and browser, so they never tread on each other. A conversation more than
one space sees has no computer: a folder is one space's. Running commands,
starting jobs and writing files wait for a yes (once, for the
conversation, for a routine, or always), asked as chat asks for everything (its `ask`): of the
person the agent works for, or the computer's owner when they keep that to
themselves. The agent's turn waits for it, and goes on once it's answered,
the call running then. Work for platform staff on a computer that isn't
theirs (an actor marked `staff`) is all asked, of its owner, once at a
time, whatever the computer asks; and staff change nothing on it from its
panel, its previews included (see lib/where.ts, `staffOn`). What a job serves gets an address
of its own for the space's members (`computer.preview`, the `preview`
tool), once the app names a domain for previews (`computers: { previews }`:
see lib/previews.ts); published under a name (`computer.publish`, the
`publish` tool, which asks first), it's open to anyone at
`<name>.<domain>` on each of the app's publish domains (`computers:
{ publish }`), kept running, and at custom domains of the org's own,
proven by a DNS TXT record (`domain.claim`, `domain.verify`: see
lib/domains.ts). A space's environment (variables and secrets, its
managers' `env.set`) is what its jobs and shells run with, and its apps
(see collections/envVar.ts); one may be several spaces', or all the org's,
and a name is there once in each. Secrets are sealed with `computers: { key }`.

Files cross between a chat and its space's computer: an agent saves one
sent in the chat into the folder (`save_file`, a write like any other) and
sends one from the folder into the chat (`send_file`); a person puts files
there from the computer's page (`PUT /computers/upload`, streamed through
to it: lib/upload.ts), where they may change it (`computer.upload`).

A computer also runs its owner's plans: Claude Code, Codex, Antigravity,
Grok Build or Cursor (its SDK), signed in there once (`computer.prepare`
readies the computer: awake, on the app's release, its CLIs as they are;
`computer.engines`, `computer.engine.login`, out with
`computer.engine.logout`), so an agent's model calls for them run on their
plan, through the CLI, instead of on an API key (the `claude-plan`,
`codex-plan`, `gemini-plan`, `grok-plan` and `cursor-plan` providers, see
resources/provider.ts and lib/engines.ts). The CLI is only the engine:
the agent's instructions replace its own (on Cursor, they go on top of its
own, as a rule), its built-in tools are off, and the agent's tools reach
it from the computer program.
Each is a person's plan to the models feature (`harness`), and
`computer.connected` (trusted code only) says which they've signed in.

```ts
features: [models, chat, ...access, computers],
resources: { agents: { assistant: { tools: ["terminal", "read_file", "web_search"] } } }
```

The computer program is `lib/program/main.ts` (`deno task computer`). It
connects to the owner as a `computer` worker, which `computer.admit` lets
in; the feature sends it work through `ctx.workers` (see lib/workloads.ts).

### startPool

```ts
import { startPool } from "pairz/features/computers";
function startPool(options: PoolOptions): Promise<Pool>
```

The computer program's pool mode, as code: what each VM of an app's pool
of hosted computers runs (`computer pool`, see lib/program/pool.ts),
started in a process of the app's own instead: a local host's VMs in
development, and tests. The program's command line is
lib/program/main.ts.

- Everything in `pairz/features/computers/contract`.

## `pairz/features/computers/web`

### computersWeb

```ts
import { computersWeb } from "pairz/features/computers/web";
import web from "pairz/features/computers/web";
const computersWeb: Feature
```

Computers' web front end, for the browser: a space's Computers tab (its
computers: connecting one, adding one of yours, which one agents use, who
answers what they ask; then the terminal, jobs, files and previews in the
space's folder; and its environment, a section of it) and its Apps (what
was published from them, each with its addresses, logs and variables), on
its page and in the panel beside a chat, and on the org's page, those of
every space; in a person's own Personal space, every computer of theirs,
with the plans each runs and its month; a computer's own page
at `/computer/<id>`, for its owner; Your AI's plans (the accounts
feature's `accountSections`: a row per plan the app uses, saying what it
pays for and how it stands, and how it runs only where that matters, and
the connect flow, which readies a computer, installs and signs in each
plan's CLI, and tests it), with the palette's commands to connect each, and
a step for the app's welcome (`computer.plans.welcome`); a slot for what a
computer costs (`computer.cost`, filled by the app's cost display); in chats, what an agent asks to do on
one (the command, what a write will write, an app it would publish: chat's
card for it, with its answers, through chat's `askViews`) and their calls
to computer tools, shown as commands and output, files and changes, links.
Add it beside the web shell and chat's and spaces' front ends:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, computersWeb], root });
```

It fills chat's `askViews` and `toolViews` resources, spaces'
`tabs`, routines' `routinePanels` (what a routine may do on its own),
accounts' `accountSections` (the plans) and the web shell's `palette`
(moving one of yours to another space, through spaces' picker, as each
computer's menu does; signing a plan in), and reads
the spaces the person reaches (`space.reached`). A job that
serves a port gets a preview (`computer.preview`), opened in a tab, its
link copied, for the space's members or anyone with the link; published
under a name (`computer.publish`), it's an app. A space's environment: its
variables and secrets, which its managers add, change and remove. What a
computer the app keeps costs, in a line, for other front ends to place
(`computer.cost`: an hour awake, how far credits go, this month so far).

Other front ends add to it through three resources (see
lib/web/kinds.ts): `computerKinds`, kinds of computer beyond people's
own machines (cloud computers: making one is a choice where people add a
computer; their state shows wherever they do; asleep, they wake),
`jobActions`, what else a job that serves a port can become (published
as an app), and `envActions`, what else a space's environment reaches
(its apps, given it again).

- Everything in `pairz/features/computers/contract`.

## `pairz/features/computers/terminal`

### computersTerminal

```ts
import { computersTerminal } from "pairz/features/computers/terminal";
import terminal from "pairz/features/computers/terminal";
const computersTerminal: Feature
```

Computers' terminal front end: `/computers` and `/computer`. What agents
wait on you for at a computer is asked as chat asks everything: chat's
terminal shows it above where you type, and `/approve` answers it. Add it
beside `computers` where the terminal draws.

- Everything in `pairz/features/computers/contract`.

## `pairz/features/computers/contract`

### ArchiveInput

```ts
import type { ArchiveInput } from "pairz/features/computers/contract";
type ArchiveInput = {
  scope: Scope;
  path?: string;
  all?: boolean;
  maxBytes?: number;
}
```

`computer.archive`: a folder under the space's folder (`path`, or the
folder itself) as a gzipped tar, streamed out, its paths relative to it.
`.git`, `node_modules` and other dependency and build caches are left out
unless `all`; it fails with `too_large` past `maxBytes` (default 512 MiB).

### Computer

```ts
import type { Computer } from "pairz/features/computers/contract";
type Computer = ComputerFields & {
  _id: string;
}
```

### ComputerCost

```ts
import type { ComputerCost } from "pairz/features/computers/contract";
type ComputerCost = {
  /** USD an hour awake. */
  hour: number;
  /** Minutes it stays awake after its last use. */
  warmMinutes: number;
  /** USD a month for its disk, kept while it sleeps; null when nothing prices it. */
  diskMonth: number | null;
  /** How far the org plan's credits go at this price, after a month's disk: about `hours`. */
  covers?: {
    hours: number;
    amount: number;
    every: "once" | "month";
  };
  /** One of theirs: this month so far (from the 1st, UTC), its seconds awake and their price (USD). */
  month?: {
    seconds: number;
    price: number;
  };
}
```

What a computer the app keeps costs the person asking; with no `computer`, a new one.

### ComputerPrices

```ts
import type { ComputerPrices } from "pairz/features/computers/contract";
type ComputerPrices = {
  /** Each size offered: USD an hour awake, at the asker's prices; null when nothing prices it. */
  sizes: { id: string; hour: number | null }[];
  /** A computer's disk: its GB, and USD per GB-month; null when nothing prices it. */
  disk: {
    gb: number;
    gbMonth: number | null;
  };
  /** How long one stays awake after its last use (minutes). */
  warmMinutes: number;
}
```

What `computerWake.prices` answers (a cloud feature's sizes query may say more).

### ComputerWake

```ts
import type { ComputerWake } from "pairz/features/computers/contract";
type ComputerWake = {
  wake?: string;
  touch?: string;
  /** Puts one to sleep now, input `{ computer }`: one it doesn't keep, it leaves as it is. */
  sleep?: string;
  /** The tool an agent makes one with, for what it's told when its space has no computer. */
  make?: string;
  /** A named query (`<collection>.<query>`, `{}` in) saying what the app's computers cost the person asking: `ComputerPrices`. Without it, no cost is shown. */
  prices?: string;
  /** An Action saying about how long waking `{ computer }` takes now: `WakeEstimate`, or null when it can't say. Asked just before a wake, for the notice in chat; without it, the notice gives no time. */
  estimate?: string;
}
```

### ComputersSettings

```ts
import type { ComputersSettings } from "pairz/features/computers/contract";
type ComputersSettings = {
  /** What an agent asks its person before doing: commands, jobs, writes (all three unless set). */
  approve?: Exclude<Asked, "publish" | "destroy">[];
  /** Seals spaces' secrets at rest (their environment): any long secret, from the app's own. */
  key?: string;
  /** How long a code to connect a computer lasts, in minutes (10 unless set). */
  codeMinutes?: number;
  /** The app's address as a computer reaches it, which the connect command names. */
  url?: string;
  /** What jobs serve, at `<label>.<domain>` on each domain (`{ domains, key, app }`). */
  previews?: PreviewsSettings;
  /** Where a published name answers, `<name>.<domain>` on each domain (`{ domains, reserved, cname }`). */
  publish?: PublishSettings;
}
```

### CustomHostnames

```ts
import type { CustomHostnames } from "pairz/features/computers/contract";
type CustomHostnames = {
  /** It's the app's now: serve it (ask for its certificate). Its state, if it says one (`pending`, `active`). */
  add(host: string): Promise<{ status?: string } | void>;
  remove(host: string): Promise<void>;
}
```

The app's TLS for custom hosts: told when one is verified, and when it goes.

### Desk

```ts
import type { Desk } from "pairz/features/computers/contract";
type Desk = DeskFields & {
  _id: string;
}
```

### DnsTxt

```ts
import type { DnsTxt } from "pairz/features/computers/contract";
type DnsTxt = {
  txt(name: string, fetch?: typeof globalThis.fetch): Promise<string[]>;
}
```

The TXT records at a DNS name, each as one string (its parts joined).

### Domain

```ts
import type { Domain } from "pairz/features/computers/contract";
type Domain = DomainFields & {
  _id: string;
}
```

### Downloads

```ts
import type { Downloads } from "pairz/features/computers/contract";
type Downloads = {
  base: string;
  manifest: Manifest;
}
```

What the resource says: where the release is (absolute, or on the app's
origin), and what's in it. The feature's Actions read it by type alone, so
they never load `computerDownloads`' own code (its Node built-ins).

### EnvChanged

```ts
import type { EnvChanged } from "pairz/features/computers/contract";
type EnvChanged = {
  _id: string;
  changed?: string;
}
```

What a View the computers' web front end draws under a space's
environment (its `envActions` resource) is given: the space, and when its
environment was last changed from that page.

### EnvVar

```ts
import type { EnvVar } from "pairz/features/computers/contract";
type EnvVar = EnvVarFields & {
  _id: string;
}
```

### Failed

```ts
import type { Failed } from "pairz/features/computers/contract";
type Failed = {
  error: {
    message: string;
    code: string;
  };
}
```

What failed work answers. `code`: `invalid` (bad input), `invalid_path` (a
path that leaves the space's folder), `not_found`, `ambiguous` (an edit's
text occurs more than once), `busy`, `blocked` (a search turned away),
`denied`, `stopping`, or `failed`.

### HttpRequestHead

```ts
import type { HttpRequestHead } from "pairz/features/computers/contract";
type HttpRequestHead = {
  scope: Scope;
  port: number;
  method: string;
  /** Path and query, as asked (`/a/b?c=d`). */
  path: string;
  headers: [string, string][];
}
```

`computer.http`: one HTTP exchange with `127.0.0.1:<port>` on the computer.
Its input is a byte stream: the request's head (this, as one JSON line),
then its body, raw. Its output is the same: the response's head
(`HttpResponseHead`, one JSON line), then its body as it comes, so a
streamed answer streams. A port nothing listens on answers 502. Only ports
of the computer's own loopback. A WebSocket is `computer.ws`'s.

### HttpResponseHead

```ts
import type { HttpResponseHead } from "pairz/features/computers/contract";
type HttpResponseHead = {
  status: number;
  headers: [string, string][];
}
```

### Job

```ts
import type { Job } from "pairz/features/computers/contract";
type Job = {
  id: string;
  /** Whose it is (`scope.who`). */
  who: string;
  name: string;
  command: string;
  pid: number | null;
  running: boolean;
  exitCode: number | null;
  startedAt: string;
  endedAt?: string;
  /** The port it said it serves (`JobsStartInput.port`). */
  port?: number;
  /** The TCP ports it (or what it started) listens on now, found by the program. */
  ports?: number[];
  /** Started again whenever the computer starts (a cloud computer's wake), and when it ends on its own (after a second, then longer each time it ends again soon, up to a minute): a server, say. */
  keep?: boolean;
  /** How often a kept job was started again after it ended on its own. */
  restarts?: number;
  /** It ended because it was stopped (`jobs.stop`), not on its own. */
  stopped?: true;
}
```

A background job: a command that keeps running, with its output kept.

### JobsStartInput

```ts
import type { JobsStartInput } from "pairz/features/computers/contract";
type JobsStartInput = {
  scope: Scope;
  command: string;
  name?: string;
  /** The port it serves, when it's a server (for previews). */
  port?: number;
  /** Start it again whenever the computer starts, and when it ends on its own. */
  keep?: boolean;
  /** Environment variables it runs with, over the computer's own (its space's, and the caller's). */
  env?: Record<string, string>;
  /** Its id, chosen by the caller (`job-` and 12 hex digits, from the call that starts it): a start with the id of a job whose's already has answers that job and starts nothing, so a start asked again never runs it twice. Without it, the computer picks one. */
  id?: string;
}
```

### POOL

```ts
import { POOL } from "pairz/features/computers/contract";
const POOL: {
  /** Serve this computer: mount its disk, read (or, the first time, write) its state, run it. */
  assign: string;
  /** Stop serving it: stop its jobs (keeping those it keeps), unmount; then the VM is deleted. */
  release: string;
  /** What it is, as a computer says it (`computer.info`): `{ os, arch, version }`. */
  info: string;
  /** While it's free, a newer release of the program, as a computer takes it (`computer.update`, an `Offer`): it updates itself and starts again as it, so computers woken on it run the app's release (`offerUpdate`). Serving one, it answers `{ updating: false }`. */
  update: string;
}
```

### POOL_KIND

```ts
import { POOL_KIND } from "pairz/features/computers/contract";
const POOL_KIND: "pool"
```

The worker kind pool VMs connect as, and the work they serve.

### Pool

```ts
import type { Pool } from "pairz/features/computers/contract";
type Pool = {
  /** The VM's name: its id in the pool. */
  vm: string;
  /** When it's first connected and admitted. */
  ready: Promise<void>;
  /** When it's stopped: `updated` when it updated itself, to be started again as the new version; it fails (`refused`) when the app turns it away. */
  closed: Promise<"updated" | undefined>;
  /** Releases the computer it serves (if one), and disconnects. */
  stop(): Promise<void>;
}
```

### PoolAssign

```ts
import type { PoolAssign } from "pairz/features/computers/contract";
type PoolAssign = {
  computer: string;
  /** Its disk, as the VM sees it: `/dev/disk/by-id/google-<device>` (a local host: a folder). */
  device: string;
  /** Its secret, the first time (written to its state on the disk), and its name. */
  secret?: string;
  name?: string;
  /** An enrollment code, the first time: the computer connects with it (`computer:code:<code>`), and the app's `computer.enrolled` gives it its id and secret, which it keeps on the disk. The program uses this, not `secret`. */
  code?: string;
  /** Format the disk first (its first wake). */
  format?: boolean;
  /** The app's URL as the computer connects to it (its org's address, in an app of many: `https://app/o/<org>`); the program's own `--app` when absent. */
  app?: string;
}
```

`pool.assign`'s input. It answers `{ ok: true }` once the computer runs
(then it connects as itself, `computer:<id>.<secret>`), or `Failed`.

### PoolOptions

```ts
import type { PoolOptions } from "pairz/features/computers/contract";
type PoolOptions = {
  /** The app's URL (`http(s)://host`), or its socket. */
  app: string;
  /** The VM's name: the metadata server's unless given. */
  vm?: string;
  /** Its pool token: the VM's identity token for the app (from the metadata server) unless given. */
  token?: string;
  /** Where a computer's disk is mounted (`/mnt/computer`). */
  root: string;
  /** The metadata server, unless Compute Engine's. */
  metadata?: string;
  /** How the computers it serves run, beyond what assignments say (tests: no Chrome). */
  computer?: Partial<ComputerOptions>;
  /** How long a disk gets to appear once assigned, and the computer to connect. */
  deviceMs?: number;
  connectMs?: number;
  /** Where its concise log lines go (never a secret). */
  log?: (line: string) => void;
  /** Its own executable, which it updates while it's free: none run from source (null). */
  program?: string | null;
}
```

### PoolRelease

```ts
import type { PoolRelease } from "pairz/features/computers/contract";
type PoolRelease = {
  computer: string;
}
```

### Preview

```ts
import type { Preview } from "pairz/features/computers/contract";
type Preview = PreviewFields & {
  _id: string;
  /** Its address, as `preview.here` gives it. */
  url?: string;
  /** Where the app publishes: its domains, and where a custom domain's CNAME points. */
  publishing?: {
    domains: string[];
    cname?: string;
  };
  /** Published, its addresses on each publish domain, and its custom domains. */
  urls?: string[];
  domains?: Domain[];
}
```

### PreviewsSettings

```ts
import type { PreviewsSettings } from "pairz/features/computers/contract";
type PreviewsSettings = {
  /** Where previews are, the first where new ones go: `pairz.dev`. */
  domains?: string[] | string;
  /** One domain, as before lists. */
  domain?: string;
  key: string;
  app?: string;
}
```

### PublishSettings

```ts
import type { PublishSettings } from "pairz/features/computers/contract";
type PublishSettings = {
  /** Where a published name answers, `<name>.<domain>`, on each: `["pairz.app", "copilotz.app"]`. */
  domains: string[] | string;
  /** Names nobody may publish under, beside the usual (`www`, `api`, `admin`…). */
  reserved?: string[];
  /** Where a custom domain's CNAME points (the app's front for custom hosts), as its page says. */
  cname?: string;
}
```

### RELEASES

```ts
import { RELEASES } from "pairz/features/computers/contract";
const RELEASES: "https://github.com/pairzhq/pairz/releases/download/"
```

Where Pairz's releases are: each one's computer program, at `v<version>/`.

### Scope

```ts
import type { Scope } from "pairz/features/computers/contract";
type Scope = {
  /** The space, by id. */
  space: string;
  /** Its folder's name under the computer's root: plain, one segment. */
  folder: string;
  /** Whose: `agent:<name>` or `person:<id>`. */
  who: string;
}
```

Where work happens: the space's folder, and whose shell, jobs and browser it is.

### TerminalResult

```ts
import type { TerminalResult } from "pairz/features/computers/contract";
type TerminalResult = {
  state: "running" | "idle";
  commandId: string;
  stdout: string;
  stderr: string;
  stdoutTruncated: boolean;
  stderrTruncated: boolean;
  exitCode: number | null;
  timedOut: boolean;
  interrupted?: boolean;
  durationMs: number;
  /** The shell's working directory after it, relative to the space's folder. */
  cwd: string;
}
```

### Upgraded

```ts
import type { Upgraded } from "pairz/features/computers/contract";
type Upgraded = {
  dryRun: boolean;
  approvals: number;
  grants: number;
  /** On a dry run: the ids it would change. */
  ids?: {
    approvals: string[];
    grants: string[];
  };
}
```

What a run did, or would (`dryRun`): how many asks and yeses, and on a dry run which.

### WORK

```ts
import { WORK } from "pairz/features/computers/contract";
const WORK: {
  /** First connection: the computer's id and secret, to keep. */
  enrolled: string;
  /** What the machine is. */
  info: string;
  /** A command in whose's shell (its own working directory, environment, history). */
  terminal: string;
  /** Answers once a terminal command ends, or after a while still running: `TerminalWaitInput`. */
  terminalWait: string;
  jobsStart: string;
  jobsList: string;
  jobsLogs: string;
  jobsStop: string;
  /** Answers once a job ends, or after a while still running: `JobsWaitInput`. */
  jobsWait: string;
  /** Keeps a running job (or no longer): `JobsKeepInput`, answers the job. */
  jobsKeep: string;
  /** What a job runs with from now on (a published app's environment): `JobsEnvInput`, answers the job. */
  jobsEnv: string;
  filesList: string;
  filesRead: string;
  filesWrite: string;
  filesEdit: string;
  /** A file's bytes, streamed in (an upload, of any size): `FilesPutHead`, then the bytes. */
  filesPut: string;
  /** Actions in whose's browser (its own Chrome and profile in the space), hidden or shown. */
  browser: string;
  /** A web search, from the computer. */
  search: string;
  /** One HTTP exchange with a port the computer serves (a job's), streamed both ways: `HttpRequestHead`. */
  http: string;
  /** A WebSocket with a port the computer serves (a job's), relayed both ways while it's open: `WsOpened`. */
  ws: string;
  /** A folder of a space, as a gzipped tar, streamed: `ArchiveInput`. */
  archive: string;
  /** Which plans' CLIs (engines) the computer has, and whether each is signed in: `EngineStatus[]`. */
  agentsStatus: string;
  /** Signing an engine in, polled like the terminal: `LoginInput` → `LoginState`. */
  agentsLogin: string;
  /** One step of a model call on an engine: `PromptInput`, its `PromptEvent`s streamed as JSON lines. */
  agentsPrompt: string;
  /** Stops what an engine's session is doing: `{ session }` → `{ ok: true }`. */
  agentsCancel: string;
  /** Signs an engine out: its sessions close and its home goes (`LogoutInput` → `{ ok: true }`). */
  agentsLogout: string;
}
```

The work a computer serves, by name.

### WakeEstimate

```ts
import type { WakeEstimate } from "pairz/features/computers/contract";
type WakeEstimate = {
  seconds: number;
  slower?: true;
}
```

How long a wake should take now (seconds), and whether that's slower than usual (no machine ready).

### offerUpdate

```ts
import { offerUpdate } from "pairz/features/computers/contract";
function offerUpdate(ctx: Pick<Context, "resources" | "workers">, kind: string, id: string, info?: Running): Promise<boolean>
```

Offers worker `id` of `kind` (`computer`, or a pool's) the app's release,
when it's newer than its program and has its platform's binary: as `info`
says, or as it says when asked (`computer.info`). The URL is as the
release has it: on the app's origin, the program resolves it there.
Whether it said it's updating; a program that doesn't take updates (run
from source, serving a computer from a pool) isn't asked, says no, or
fails, which is no too.

### releaseOf

```ts
import { releaseOf } from "pairz/features/computers/contract";
function releaseOf(version?): string
```

This Pairz's release of the computer program (the default `computerDownloads`).

### upgradeAsks

```ts
import { upgradeAsks } from "pairz/features/computers/contract";
function upgradeAsks(ctx: Pick<Context, "as">, options?: {
  dryRun?: boolean;
  log?: (line: UpgradeLog) => void;
  /** Not a word when there was nothing to do (on its own, on a deploy). */
  quiet?: boolean;
  now?: () => string;
}): Promise<Upgraded>
```

## `pairz/features/contacts`

### contacts

```ts
import { contacts } from "pairz/features/contacts";
import contacts from "pairz/features/contacts";
const contacts: Feature
```

Contacts: people outside the org who talk to its agents, such as a
WhatsApp customer writing to a business's number. Each is its own kind of
actor, `{ kind: "contact", id }`, never a person: every Action and query
stays shut to them unless it says otherwise (`peopleOrContacts`, as
`chat.send` does), and nothing that checks for a person finds one.

- **A contact** is made by trusted code that proved who they are
  (`contact.start`; Meta's signed webhook names the phone), with its
  record (`contact`) `in` the line's space: its members read it.
- **Their chat** (`contact.chat`) is opened in that space and shared with
  them on its own: they reach it, its messages and files, and nothing
  else; the space's members reach it as any chat there. An agent working
  for a contact reaches what both reach: that chat.
- **Agents are told** who they're talking with (the `contact` context),
  and see them by name ("People here: Ana": a `names` source, `contact:`);
  working in a chat's staff notes (chat's `chat.notes`), whose chat it is
  and what was said there lately (the `notes` context).
- **Erasing one** (`contact.forget`, by its space's managers) ends its
  access at once and deletes its record, and with `chats` its chats.
- **Lines** bring contacts in: WhatsApp's, the phone's, MCP's and the web's (`webLines`, in
  the web interface: visitors of a page) are interfaces of their own; contacts keeps what
  every line shares.

```ts
features: [models, chat, ...access]   // access brings contacts
resources: { spaces: { support: { name: "Support", agents: ["guide"] } } }
```

- Everything in `pairz/features/contacts/contract`.

## `pairz/features/contacts/web`

### contactsWeb

```ts
import { contactsWeb } from "pairz/features/contacts/web";
import web from "pairz/features/contacts/web";
const contactsWeb: Feature
```

Contacts on the web: their names, wherever a page shows who wrote
(spaces' `names` resource, for the browser): "Ana", not "someone".

- Everything in `pairz/features/contacts/contract`.

## `pairz/features/contacts/contract`

### CONTACT

```ts
import { CONTACT } from "pairz/features/contacts/contract";
const CONTACT: "contact:"
```

How a contact shows as an actor, in a message's `from` and among names.

### Contact

```ts
import type { Contact } from "pairz/features/contacts/contract";
type Contact = ContactFields & {
  _id: string;
}
```

### contactOf

```ts
import { contactOf } from "pairz/features/contacts/contract";
function contactOf(actor: Actor | undefined): string | undefined
```

The contact whose work this is, if it's a contact's: an event's actor, a
turn's (an agent working for them), a tool's. Undefined for a person's
work, or the system's.

## `pairz/features/dev-sign-in`

### devSignIn

```ts
import { devSignIn } from "pairz/features/dev-sign-in";
import devSignIn from "pairz/features/dev-sign-in";
const devSignIn: Feature
```

Dev sign-in: people sign in by the name they type, from this machine only,
for trying an app out (with the identity feature). Its route, `/signin/dev`,
is there only from a loopback address, to a loopback host, with nothing
saying a proxy forwarded it: `GET` tells the page to show a field for the
name, and `POST` `{ name }` sets the session's cookie (see routes/signin/dev.ts).
In an app whose `links` origin is public (not this machine, nor one on
its network) it's off, said at start: its route answers 404 and its
Action refuses, since a proxy on its machine that says nothing of whom it
forwards for would make anyone this machine. So an app lists it always.

```ts
features: [...access, devSignIn]
```

## `pairz/features/email`

### email

```ts
import { email } from "pairz/features/email";
import email from "pairz/features/email";
const email: Feature
```

Email: the app's port for sending it. `email.send` `{ to, subject, text, html?, from?, replyTo?,
attachments? }` (trusted code's, unrecorded) sends through the adapter the `email` resource
names: `resend` (Resend's API, with its `apiKey`), `smtp` (a mail server: its `smtp` settings,
on Node, Deno and Bun, not workerd), `sendmail` (a sendmail program: its `sendmail` settings,
`{ path?, args?, timeout? }`, same platforms), `console`, which writes each message to the log,
for a laptop, or `capture`, which keeps each one for a test (an app whose `links` origin is
public starts with neither, unless a test sets `capture.allowPublicOrigin`). A message is from
the resource's `from`, or from another address its `senders` allow; files go as MIME parts
(base64, 10 MiB in all; one with an `id` is inline: the HTML says `cid:id`). `mime` writes a
message's source, for an adapter of your own: an `email` adapter (`EmailAdapter`, in the
contract).

- Everything in `pairz/features/email/contract`.

## `pairz/features/email/contract`

### CapturedMail

```ts
import type { CapturedMail } from "pairz/features/email/contract";
type CapturedMail = EmailAdapter & {
  readonly messages: readonly (EmailMessage & { from: string })[];
  /** Forget the messages in memory. Files already written stay in the directory. */
  clear(): void;
}
```

An in-process email adapter. Inspect its messages in delivery order and clear them between checks.

### EmailAdapter

```ts
import type { EmailAdapter } from "pairz/features/email/contract";
type EmailAdapter = {
  send(message: EmailMessage, use: { from: string; settings: EmailSettings; fetch: typeof fetch }): Promise<{ id?: string }>;
}
```

An adapter of the `email` port: sends one message, from whom it's from
(the message's `from`, else the app's), with the app's settings (its key,
its SMTP server) and the `fetch` feature code calls out with (`ctx.fetch`,
which tests replace). It throws when the message didn't go.

### EmailAttachment

```ts
import type { EmailAttachment } from "pairz/features/email/contract";
type EmailAttachment = {
  filename: string;
  contentType?: string;
  content: string;
  /** Makes the file inline: its Content-ID, which the message's `html` points to as `cid:logo` (`<img src="cid:logo">`). Letters, digits, `.`, `_`, `-`, `+` (and one `@`). An inline file needs `html`; it counts in the 10 files and 10 MiB, but not in the HTML's 500,000 characters. */
  id?: string;
}
```

A file sent with a message: its name as the reader sees it, its type
(`application/pdf`; else guessed from the name's ending, else
`application/octet-stream`), and its bytes in base64.

### EmailMessage

```ts
import type { EmailMessage } from "pairz/features/email/contract";
type EmailMessage = {
  /** One address. */
  to: string;
  subject: string;
  /** The message as plain text: every message has it. */
  text: string;
  /** The same, as HTML, for mail apps that show it. */
  html?: string;
  /** Who it's from, when not the `email` resource's `from`: one of the addresses it allows (its `from`, and its `senders`). A name may go with it: `"Billing <billing@example.com>"`. */
  from?: string;
  /** Where replies go: this message's, else the `email` resource's. */
  replyTo?: string;
  /** Files sent with it (10 at most, 10 MiB in all). */
  attachments?: EmailAttachment[];
}
```

A message to send: `email.send`'s input, and what an adapter is handed.

### EmailSettings

```ts
import type { EmailSettings } from "pairz/features/email/contract";
type EmailSettings = {
  /** Which adapter sends: `capture` (keeps messages for tests), `resend` (Resend's API), `smtp` (a mail server, on Node, Deno and Bun), `sendmail` (a sendmail program, on Node, Deno and Bun), or `console` on a laptop, which writes each message to the log (refused where the app's `links` origin is public: a code in a log is a way in). */
  adapter: string;
  /** Set `directory` to save captured messages as .eml files and `allowPublicOrigin: true` to capture mail in a test with a public `links.origin`. */
  capture?: {
    /** Also write each captured message as an .eml file in this directory. */
    directory?: string;
    /** Allow a test with a public links.origin to capture mail locally. */
    allowPublicOrigin?: boolean;
  };
  /** Who messages are from: `"Example <noreply@example.com>"`. */
  from?: string;
  /** Who else a message may be from (its own `from`): addresses (`billing@example.com`), or every address at a domain (`@example.com`). Any other is refused. */
  senders?: string[];
  /** Where replies go, when not to `from`. */
  replyTo?: string;
  /** The adapter's key (Resend's). */
  apiKey?: string;
  /** The `smtp` adapter's server: `{ host, port?, secure?, starttls?, user?, password?, ca?, name?, timeout? }` (see `SmtpSettings`). Its password is a secret: keep it out of your code. */
  smtp?: SmtpSettings;
  /** The `sendmail` adapter's program (see `SendmailSettings`). */
  sendmail?: SendmailSettings;
}
```

The `email` resource: how the app sends email.

### SendmailSettings

```ts
import type { SendmailSettings } from "pairz/features/email/contract";
type SendmailSettings = {
  /** The program: `/usr/sbin/sendmail` unless said. */
  path?: string;
  /** Arguments to add before `--` (`["-oi"]`); each is one argument as given. */
  args?: string[];
  /** How long it waits for the program to finish (ms): 30,000. */
  timeout?: number;
}
```

The `sendmail` adapter's program: it gets the whole message on its stdin,
run as `path -i -f <sender> [args…] -- <recipient>`, never through a
shell. On Node, Deno and Bun (it spawns a process), not on workerd.

### SmtpSettings

```ts
import type { SmtpSettings } from "pairz/features/email/contract";
type SmtpSettings = {
  /** The server: `smtp.example.com`. */
  host: string;
  /** Its port: 465 when `secure`, else 587. */
  port?: number;
  /** TLS from the start (port 465). Else it starts plain and moves to TLS with STARTTLS before anything is said: refused when the server doesn't offer it, unless `starttls` is false. */
  secure?: boolean;
  /** False only for a server on this machine (a test's, Mailpit): it then stays plain. */
  starttls?: boolean;
  /** Who it signs in as (AUTH PLAIN or LOGIN, after TLS); none, it doesn't. */
  user?: string;
  password?: string;
  /** Certificates to trust besides the platform's (PEM): a relay with a private CA's. */
  ca?: string;
  /** What it calls itself to the server (EHLO): the `from` address's domain unless said. */
  name?: string;
  /** How long it waits for the server at each step (ms): 30,000. */
  timeout?: number;
}
```

The `smtp` adapter's server: where it connects, and how it signs in. On
Node, Deno and Bun (it speaks over `node:net` and `node:tls`), not on
workerd.

### allowed

```ts
import { allowed } from "pairz/features/email/contract";
function allowed(settings: EmailSettings, from: string): boolean
```

Whether a message may be from `from`: the app's `from`, or one of its `senders`.

### captureEmail

```ts
import { captureEmail } from "pairz/features/email/contract";
function captureEmail(options?: {
  directory?: string;
}): CapturedMail
```

Make an isolated mailbox for an app or test. Give it a directory to save each message as an .eml file too.

### mime

```ts
import { mime } from "pairz/features/email/contract";
function mime(message: EmailMessage, from: string, options?: {
  date?: Date;
  replyTo?: string;
}): { source: string; id: string }
```

A message's source, from `from`, and its id (`<…@domain>`).

### quotedPrintable

```ts
import { quotedPrintable } from "pairz/features/email/contract";
function quotedPrintable(text: string): string
```

Text as quoted-printable (RFC 2045), in UTF-8: lines kept, each 76 at most.

### typeOf

```ts
import { typeOf } from "pairz/features/email/contract";
function typeOf(filename: string): string
```

## `pairz/features/email-sign-in`

### emailSignIn

```ts
import { emailSignIn } from "pairz/features/email-sign-in";
import emailSignIn from "pairz/features/email-sign-in";
const emailSignIn: Feature
```

Email sign-in: people make an account, sign in and set a new password with their email address,
or a code sent to it (with identity and `email`).

- **Making an account:** `email.sign-up` sends a six-digit code, its
  password waiting for it; `email.verify` with the code makes the account
  and signs in. An address that has one gets a word saying so instead,
  with the same answer. `signUp: false` leaves only invitations.
- **Signing in:** `email.sign-in`, refused with `unverified` (and a new
  code sent) for an address not confirmed yet, the page's cue to ask for
  the code. With `signInByCode`, by a code instead: `email.code` sends
  one to an address someone has (with sign-up, to any), and `email.enter`
  signs in with it, confirming the address.
- **A new password:** `email.forgot` sends a code, answering the same for
  an address nobody has; `email.reset` with it sets the password, ends
  every other session and signs in.
- **Invitations:** trusted code (a webhook, once someone bought) calls
  `email.invite` for an address: its person, answered at once, and a link
  that works once for a day (`/#email-invite=<token>`), where they choose
  a password and arrive signed in (`email.accept`).
- **Moving in:** `email.import` brings a person with their password's
  hash as another app kept it (bcrypt's `$2a$`, `$2b$` or `$2y$`, as Rails,
  PHP and Parse keep it; Pairz 0.x's `salt:hash` hex, PBKDF2-SHA256 at
  100,000), hashed again our way at their first sign-in.

- **Per host:** an app serving brands on hosts of their own says, per
  host, its name, sender, words and where links go (`hosts`); the page's
  steps say the host it was served on, and an invitation takes one.

Passwords are hashed with PBKDF2-SHA256 on WebCrypto, in six stages of
100,000 (workerd's most for one): `pbkdf2-sha256$6x100000$<salt>$<hash>`
(password sign-in's lib/password.ts). Codes and links' tokens are kept only as HMACs
under the app's secret (`links.secret`), each used once, codes for 15
minutes and five wrong tries. Messages to an address, tries at it, and
what one caller asks are limited (`too_many`). Hashes are a private field
(no event, no actor's read), and every Action whose input or answer holds
a secret is unrecorded. Only the system reads the feature's collections.

Its routes (see routes/signin/email.ts) are `GET /signin/email`, which tells
the page it's here, `POST /signin/email` and its steps under it, each one
that ends signed in setting the session's cookie (identity's `signedIn`).
The page's sign-in screen offers it.

- Everything in `pairz/features/email-sign-in/contract`.

## `pairz/features/email-sign-in/contract`

### Code

```ts
import type { Code } from "pairz/features/email-sign-in/contract";
type Code = CodeFields & {
  _id: string;
}
```

### EmailSignInHost

```ts
import type { EmailSignInHost } from "pairz/features/email-sign-in/contract";
type EmailSignInHost = {
  app?: string;
  from?: string;
  messages?: { [K in keyof EmailSignInMessages]?: Partial<EmailWords> };
  origin?: string;
}
```

What email sign-in says on one host (a brand the app serves there): its
name, who its messages are from (one the `email` resource allows), its
messages' words, and where its links go (`https://<host>` unless said).

### EmailSignInMessages

```ts
import type { EmailSignInMessages } from "pairz/features/email-sign-in/contract";
type EmailSignInMessages = {
  verify: EmailWords;
  reset: EmailWords;
  invite: EmailWords;
  exists: EmailWords;
  /** A code to sign in with (`signInByCode`); English unless the app says. */
  signin?: EmailWords;
}
```

The messages email sign-in sends, by what they're for.

### EmailSignInSettings

```ts
import type { EmailSignInSettings } from "pairz/features/email-sign-in/contract";
type EmailSignInSettings = {
  /** Whether people make an account themselves (`POST /signin/email/sign-up`); else only an invitation makes one (`email.invite`). Yes unless said. */
  signUp?: boolean;
  /** Whether people may sign in with a code sent to their address, with no password (`email.code`, then `email.enter`); with `signUp`, that makes an account too. No unless said. */
  signInByCode?: boolean;
  /** What messages call the app (`{app}`): the host of the `links` origin unless said. */
  app?: string;
  /** The messages, by what they're for: a sign-up's code (`verify`), a new password's (`reset`), an invitation's link (`invite`), a sign-up for an address that has an account already (`exists`), and a code to sign in with (`signin`). English unless the app says; a later feature patches one word of one. */
  messages?: EmailSignInMessages;
  /** Per host the page is served on (a brand's: `"brand.example"`), what changes there: its name, sender, words and links. The route says the host; a host not here says what the rest does. */
  hosts?: Record<string, EmailSignInHost>;
  /** How much one address, and one caller, may ask (`too_many` past it): messages to an address an hour (`sends`, 5); tries at a password, a code or a link for an address in 15 minutes (`tries`, 10); and everything one caller (by network address) asks in 15 minutes (`address`, 30). */
  limits?: {
    sends?: number;
    tries?: number;
    address?: number;
  };
}
```

The `emailSignIn` resource: what email sign-in says, and whether people make accounts.

### EmailWords

```ts
import type { EmailWords } from "pairz/features/email-sign-in/contract";
type EmailWords = {
  subject: string;
  text: string;
  html?: string;
}
```

One message the sign-in sends, as words with blanks: `{app}`, `{email}`,
and per message `{code}` and `{minutes}` (a code), or `{link}` and
`{hours}` (an invitation). In `html`, what fills a blank is escaped.

### INVITE_FRAGMENT

```ts
import { INVITE_FRAGMENT } from "pairz/features/email-sign-in/contract";
const INVITE_FRAGMENT: "email-invite"
```

Where in the page's address a link carries its token.

### Login

```ts
import type { Login } from "pairz/features/email-sign-in/contract";
type Login = LoginFields & {
  _id: string;
}
```

### SignedInByEmail

```ts
import type { SignedInByEmail } from "pairz/features/email-sign-in/contract";
type SignedInByEmail = {
  person: string;
  session: string;
  new?: boolean;
}
```

What a sign-in that ends signed in answers (the route sets the session in its cookie).

## `pairz/features/google-sign-in`

### googleSignIn

```ts
import { googleSignIn } from "pairz/features/google-sign-in";
import googleSignIn from "pairz/features/google-sign-in";
const googleSignIn: Feature
```

Google sign-in: `google.sign-in` turns a Google ID token into a person
and a session (with the identity feature). The `google` resource's
`clientId` is your OAuth client's (or several): tokens issued for another
app are refused. Its routes: `GET /google` gives the page the first
client id, for Google's button, and `POST /signin/google` `{ idToken }`
(what the button posts) sets the session's cookie (see routes/signin/google.ts).

```ts
features: [spaces, identity, googleSignIn, defineFeature({
  name: "app",
  resources: { google: { clientId: "1234.apps.googleusercontent.com" } },
})]
const { session } = await runtime.call("google.sign-in", { idToken });
// Set-Cookie: __Host-session=<session>; HttpOnly; SameSite=Lax; Path=/; …; Secure
```

- Everything in `pairz/features/google-sign-in/contract`.

## `pairz/features/google-sign-in/contract`

### Claims

```ts
import type { Claims } from "pairz/features/google-sign-in/contract";
type Claims = {
  iss: string;
  aud: string;
  sub: string;
  exp: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}
```

### GoogleKeys

```ts
import type { GoogleKeys } from "pairz/features/google-sign-in/contract";
type GoogleKeys = {
  keys(fetch?: typeof globalThis.fetch): Promise<Jwk[]>;
}
```

### GoogleSettings

```ts
import type { GoogleSettings } from "pairz/features/google-sign-in/contract";
type GoogleSettings = {
  /** Your OAuth client's id (or several): tokens issued for another app are refused. */
  clientId: string | string[];
}
```

### Jwk

```ts
import type { Jwk } from "pairz/features/google-sign-in/contract";
type Jwk = JsonWebKey & {
  kid?: string;
}
```

Checking a Google ID token: a JWT signed with RS256 by one of Google's
keys (by `kid`), for this app (`aud`), from Google (`iss`), not expired,
for a verified email. WebCrypto only.

### verify

```ts
import { verify } from "pairz/features/google-sign-in/contract";
function verify(token: string, keys: Jwk[], audience: string | string[], now?: number): Promise<Claims>
```

## `pairz/features/history`

### history

```ts
import { history } from "pairz/features/history";
import history from "pairz/features/history";
const history: Feature
```

Summarizes each thread's older messages as they leave its tail, and sends
agents the outline and the recent messages whole (it replaces chat's
`history` View).

- Everything in `pairz/features/history/contract`.

## `pairz/features/history/contract`

### HistorySettings

```ts
import type { HistorySettings } from "pairz/features/history/contract";
type HistorySettings = {
  /** The model that writes summary lines (`"provider/model"`, …): a fast, cheap one does well. */
  summarizer: ModelRef;
  /** A line's size limit, in UTF-8 bytes (512 unless said: a dense paragraph). */
  line?: number;
  /** Whole messages at the end, by what they cost a prompt (estimated tokens: text, files, tool steps): they grow to the second, then the oldest leave (shared ones as lines) until the first. `[16_000, 48_000]` unless said. */
  tail?: [number, number];
  /** The outline, in bytes (`[64_000, 128_000]` unless said): it grows to the second size, then the most due pairs merge until the first. */
  outline?: [number, number];
}
```

### Outline

```ts
import type { Outline } from "pairz/features/history/contract";
type Outline = OutlineFields & {
  _id: string;
  waiting?: {
    from: string;
    messages: number;
  };
  steps?: Record<string, Steps>;
}
```

### Summary

```ts
import type { Summary } from "pairz/features/history/contract";
type Summary = SummaryFields & {
  _id: string;
}
```

## `pairz/features/identity`

### identity

```ts
import { identity } from "pairz/features/identity";
import identity from "pairz/features/identity";
const identity: Feature
```

Identity: who people are and what proves it. People sign in with a
method (a feature, such as Google's), which makes a session. (Code acting
as someone calls with a developer key, the api feature's: every key has a
scope.) Who a secret proves is `credential.actor`: this feature's `who`
asks it for a request's session cookie (the runtime keeps the answer a
few seconds), and trusted code may ask it too, then act as that:

```ts
const actor = await runtime.query("credential.actor", { secret });  // null: nobody
await runtime.call("chat.send", { text }, { actor });
```

A browser keeps its session in an httpOnly, Secure cookie (`session`,
`__Host-session` wherever it's Secure): a sign-in route sets it from a
sign-in's session (`signedIn`), this feature's `who` says who it is
(`credential.actor`), and `POST /signout` ends it (see routes/signout.ts).
It lasts 30 days, and again from each `session.renew`, for an app that
renews a session in use (the directory does).
Secrets are kept only as hashes; deleting a credential revokes it. People
and credentials change only through these Actions, never directly from
outside (`direct`): a session proves someone, and an email is what
invitations find people by.

A sign-in method keeps what it verified about someone (`person.set`: their
email), and features that match people by email ask for it (`person.email`).
A person sets the name they go by themselves (`person.rename`), or clears
it; sign-ins then leave it so. Each person reads only their own: nobody
learns who else has an account.

- Everything in `pairz/features/identity/contract`.

## `pairz/features/identity/contract`

### Credential

```ts
import type { Credential } from "pairz/features/identity/contract";
type Credential = CredentialFields & {
  _id: string;
}
```

### Person

```ts
import type { Person } from "pairz/features/identity/contract";
type Person = PersonFields & {
  _id: string;
}
```

### SESSION

```ts
import { SESSION } from "pairz/features/identity/contract";
const SESSION: "session"
```

The cookie a person's session is kept in (`__Host-session` wherever it's Secure).

### hash

```ts
import { hash } from "pairz/features/identity/contract";
function hash(secret: string): Promise<string>
```

A secret as it's kept: its SHA-256, hex.

### signedIn

```ts
import { signedIn } from "pairz/features/identity/contract";
function signedIn(cookies: Cookies, answered: {
  person?: unknown;
  session?: unknown;
}): Response
```

A sign-in route's answer, once its Action answered `{ person, session }`:
the session set in its cookie (httpOnly, `SameSite=Lax`, so an OAuth
provider's redirect back carries it; 30 days), and `{ person }`. A feature
built on identity may set its cookie so.

## `pairz/features/maintenance`

### maintenance

```ts
import { maintenance } from "pairz/features/maintenance";
import maintenance from "pairz/features/maintenance";
const maintenance: Feature
```

Maintenance: HTTP endpoints for an app's operators, for when they can't
reach its database themselves (a client's network that keeps their
database user out). The one place an app runs SQL of its own.

- **A key** (the `maintenance` resource's `key`, or several in `keys`
  while one rotates, from the app's environment): every request shows one
  (`Authorization: Bearer <key>`), compared in constant time. Without
  one, every request is unauthorized; a weak one stops the app. An orgs
  host's orgs don't get the feature (one key would reach every org).
- **A line for each request**, before it runs (`log`): who, what (a
  statement's hash), which key, when: a record outside the database.
- **The maintenance actor** (`{ kind: "maintenance", id: "maintenance",
  by? }`): who every request acts as. Its Actions let only it call them,
  and run as the system on the record (`ctx.as()`: events say `via` it),
  so no rule keeps it from a document, and nothing else can act as it: a
  host binds actors, and none binds this one but these routes.
- **Read SQL**, one read-only statement (`runtime.maintenance.read`, the
  store's `inspect`): at most `limit` rows and `bytes`, cut off after
  `timeout`. On a PostgreSQL server, as a role of its own
  (`postgresStore({ maintenance: { url } })`), or, told so, as the
  store's own (`maintenance: { storeRole: true }`); the README's
  Maintenance says what each costs.
- **Writes through the owner**: the collections' operations (insertOne…
  deleteMany, and find…aggregate), checked against their schemas, recorded
  as events, cached and heard by Processors like any write; and the
  collections' named queries (`booking.stats`), read as the system.
- **Raw SQL writes, inside the owner** (`runtime.maintenance.write`), for
  what operations can't do: one statement, in line with the owner's
  writes, fenced by its epoch, with one `maintenance.sql` audit event in
  the same commit; the owner then forgets what it derived from documents.
  It bypasses schemas and per-document events.
- **Actions made for operators**, any feature's whose `allow` lets the
  maintenance actor in (`isMaintenance`): a migration run again, or tried
  dry first, by its name and input.
- **Blobs by id**, as stored (in the store, or the app's Blobs).

The endpoints are in `lib/serve.ts`; what raw SQL does to the owner, in
`runtime/maintain.ts`.

```ts
features: [...features, maintenance, defineFeature({
  name: "app",
  resources: { maintenance: { key: process.env.MAINTENANCE_KEY } },
})]
```

```sh
curl -s https://app.example.com/maintenance/sql -H "authorization: Bearer $KEY" \
  -d '{"sql": "SELECT _id, text FROM message WHERE thread = $1", "params": ["t1"]}'
```

- Everything in `pairz/features/maintenance/contract`.

## `pairz/features/maintenance/contract`

### MaintenanceActor

```ts
import type { MaintenanceActor } from "pairz/features/maintenance/contract";
type MaintenanceActor = {
  kind: "maintenance";
  id: "maintenance";
  by?: string;
}
```

Who a maintenance request acts as: the key's holder. `by` is whoever the
request says sent it (`X-Maintenance-By`), recorded as said: anyone with
the key can claim any name.

### MaintenanceLog

```ts
import type { MaintenanceLog } from "pairz/features/maintenance/contract";
type MaintenanceLog = {
  severity: "NOTICE";
  maintenance: string;
  by?: string;
  sql?: string;
  params?: number;
  collection?: string;
  op?: string;
  query?: string;
  /** An Action made for operators, by name. */
  action?: string;
  blob?: string;
  key?: number;
  at: string;
}
```

A request's line: who, what (a statement's hash, not its text), when.

### MaintenanceSettings

```ts
import type { MaintenanceSettings } from "pairz/features/maintenance/contract";
type MaintenanceSettings = {
  /** The secret requests show (`Authorization: Bearer <key>`): at least 32 random characters, from the app's environment. A key that is short, or plainly not random (one character, a short pattern repeated), stops the app from starting. Without any key, every request is unauthorized. */
  key?: string;
  /** More keys, any of which works: for rotating one (add the new, then remove the old). */
  keys?: string[];
  /** The most rows (or documents) a read answers with (default 1,000). */
  limit?: number;
  /** The longest a SQL statement may run, in ms (default 30,000). */
  timeout?: number;
  /** The most bytes an answer's rows take (default 8 MB): past it they're cut, and `truncated`. */
  bytes?: number;
  /** Where a line for each request goes before it runs, so the record of it is also outside the database its holder can write (default: a JSON line on standard output, which hosts like Cloud Run keep). */
  log?: (line: MaintenanceLog) => void;
}
```

### isMaintenance

```ts
import { isMaintenance } from "pairz/features/maintenance/contract";
function isMaintenance(actor: Actor | undefined): actor is MaintenanceActor
```

Whether an actor is the maintenance key's.

### serveMaintenance

```ts
import { serveMaintenance } from "pairz/features/maintenance/contract";
function serveMaintenance(request, { runtime })
```

Answers a request under `/maintenance/`.

## `pairz/features/mcp`

### mcp

```ts
import { mcp } from "pairz/features/mcp";
import mcp from "pairz/features/mcp";
const mcp: Feature
```

MCP: models outside the app (ChatGPT, Claude, any MCP client) call the
app's tools: the same tools its own agents use, run the same way, each
conversation a chat in the app, so what's built for its agents (a
booking, its debugging, its queries) works for them too.

- **A server** is an MCP server the app declares in its settings
  (`resources.mcp.<name>`), at `POST /mcp/<name>` (under many orgs,
  `/o/<org>/mcp/<name>`): the space its conversations' chats live in, the
  tools it offers (`tools`, by name: only these, each with its
  `tool:<name>` View, what a model reads of it, without which the app
  doesn't start), how each is shown (its title, hints such as
  `readOnly`, what ChatGPT says while and after it runs), who calls
  (`client`, `ChatGPT`), its limits. Anyone may call it:
  no sign-in yet, and a person's developer key (`api`) doesn't sign them
  in either: with a key or without, every caller is a contact. So a
  member's own assistant doesn't act as them here: code acting for a person
  uses the REST API or the client with their key. In ChatGPT, the app's
  connector points at that URL.
- **A conversation** is a contact (someone outside the org) in a chat of
  its own in the server's space: they reach that chat and nothing else; the
  space's members read it. ChatGPT names its conversation in every call
  (`_meta["openai/session"]`, with its user, `openai/subject`); a client
  that names none is given a handle (`chat`, which the server's tools then
  take), said once at the end of its first answer (`chat: <handle>`), or,
  with `handles: false`, is refused. Ids come from these through an HMAC
  with the MCP key of the app's secret (the `links` resource's, `keyOf`):
  nothing maps them, and a stranger can't work out another's. With the
  secret before it (`links.previous`), a conversation made under that one
  goes on as itself (`mcp.conversation` says which). Erased (`contact.forget`,
  `chat.erase`), a conversation is over for good (see processors/).
- **A call** (see actions/mcp.call.ts) runs the tool through chat's runner,
  as the conversation's contact, where its chat is (`ctx.in`: the
  server's space), and is written in the chat as a step, as an agent's
  is; its answer is what the app's own agents read of it
  (the tool's View); an error says its message only when it's public
  (`failure(code, message, { public: true })`). A request sent again to a
  tool that changes things is answered from the first; a read-only tool
  always runs.
- **Limits** (a server's `limits`): calls at once (on the
  server, from one caller's address, in one conversation: the server is busy
  past them), how long the route waits for an answer (20 s: then the model
  is told it's still working, while few calls are, and asking again under
  any request id gets what it did, from its receipt) and a call may run (a
  minute: then it's stopped; tools should honour `ctx.signal`), calls a
  minute (by conversation, by caller's address, in all), new
  conversations an hour (by user, by address, in all), and sizes. Only
  calls taken count. The caller's address is believed only as the app's
  front says it (`caller`: its header, and its secret, without which a
  request is refused, or the proxies' hops); one that can't be read counts
  with every other such call, as one caller.
- **A public server** (`public: true`; see lib/public.ts and
  actions/mcp.public.ts) keeps nothing: each call runs its tool as the public
  (`{ kind: "public", id: "" }`, `publicCallers`), with no contact, chat,
  step, receipt or counter in the store, and, unrecorded, no event. It
  offers only the tools that only read (`annotations.readOnly`, which
  chooses what's listed; the public's reach is what keeps it from
  writing), and whose `offer` doesn't say no to the public. What they read
  is what the public reaches: the spaces that have it as a viewer
  (`member.set` with `{ kind: "public", id: "" }`), those alone, not what
  they draw on. No handle, no widgets. Its limits are calls at once (on the
  server, from an address), calls a minute from one address
  (`ipPerMinute`) and on the server (`linePerMinute`), counted in memory of
  a fixed size, and its `timeout`, past which a call is stopped. A caller's
  address is read as the app's front says it (the `caller` resource: its
  header, believed only with the front's secret or through its `hops`), so
  an address claimed around the front counts for nothing; behind a proxy,
  set `caller`, or every call counts as the proxy's. Each Action its tools
  call is asked its `allow` for the public (`publicCallers`, or `true`):
  make them unrecorded (`record: false`), or each call still leaves their
  events. A server is public or keeps conversations: an app that wants
  both declares two.
- **The protocol** (see lib/server.ts): MCP's Streamable HTTP,
  JSON-RPC 2.0, with no session; 2026-07-28 and the versions with a
  handshake (2025-11-25, 2025-06-18, 2025-03-26). Tools are what it serves,
  and with widgets, their template.
- **Widgets** (see lib/widgets.ts; MCP Apps, and ChatGPT's Apps SDK):
  a tool's calls drawn by a web View of the app's (`tools.<name>.widget`:
  its kind), inside the assistant, with the app's widgets (its `widgets`
  resource: `resources: { widgets: widgetsOf({ code, features }) }`: the template,
  one page for the server, and snapshots). Its result says, in `_meta` (the
  host's for the widget, never the model's), what the widget draws: the
  View, the call, what the View reads answered as the conversation's
  contact, and the widget's grant. What only the widgets call
  (`visibility: ["app"]`; an Action, `{ action }`: what a person does by
  hand in the widget, never the model) is refused without that grant, and
  with another conversation's; the widgets read through the server's
  `pairz_read` (named queries, as the contact). The server's `widgets`
  say the template's domain (`ui.domain`, which ChatGPT requires at
  submission), border and description.

**Security notes** (to verify in ChatGPT's developer mode before a server
offers more):

- **What names a conversation is a bearer value.** Whoever holds it
  reaches that chat as its contact. A handle is in the model's transcript
  (it has to be: a model reads only an answer's content, never its
  `_meta`), so it goes wherever the transcript goes (shared, exported).
  `openai/session` and `openai/subject` are ChatGPT's, sent only to us,
  but whether ChatGPT scopes `openai/session` to one connector (or the
  same id reaches every app in a conversation) isn't verified.
- **So, until it is,** a server shouldn't offer tools that read personal
  data back (a saved buyer's details, past orders): a leaked key would
  read them. A tool that only writes, or reads what the conversation
  itself said, risks only that conversation.
- **A tool's own Action calls** are asked their `allow` for the contact,
  as anywhere code acts for someone (an Action not open to contacts,
  `peopleOrContacts`, refuses it), and the rules keep what they read and
  write to the contact's chat. What still reaches past the contact is what
  its code chooses: Actions without an `allow` (internal: code calls them
  for anyone), a grant (`ctx.as(grant(…))`), and collections no rule
  speaks for (trusted code reads them whole). Those are what to review in
  a tool before a line offers it.
- **On a public server, the same, for anyone at all.** A tool there that
  goes past the public's reach (`ctx.as()`, an Action without an `allow`)
  hands whatever it reads to anyone who asks: only a deliberate
  declassifier should, scoped to what it's for, taking no free-form query
  that could widen it, and returning only what anyone may see.

```ts
features: [models, chat, ...access, mcp]
resources: {
  links: { origin, secret },   // the secret its ids are made with
  caller: { header: "cf-connecting-ip", front: env.FRONT_SECRET },
  spaces: { customers: { name: "ChatGPT", agents: ["booking"] } },
  mcp: {
    chatgpt: { in: "customers", client: "ChatGPT", handles: false, exempt: OPENAI_EGRESS,
      tools: { search_trips: { annotations: { readOnly: true }, invoking: "Buscando…" } } },
    // Anyone's, keeping nothing: tools that only read, what the public reaches.
    docs: { in: "docs", public: true, tools: { search_docs: {}, read_doc: {} } },
  },
}
views: { "tool:search_trips": tripsForModels }   // each offered tool's, in a feature

// A public server's readers: the public, a viewer of what its tools read (from trusted code).
await runtime.call("member.set", { space: "docs", member: { kind: "public", id: "" }, role: "viewer" });

// With widgets: a tool drawn by a View, an Action only the widget calls, the template's domain.
tools: {
  get_seats: { widget: "trips.seats" },
  hold_seats: { action: "trips.hold", title: "Hold the seats" },   // visibility ["app"]
},
widgets: { domain: "https://widgets.example.com", prefersBorder: true },
```

- Everything in `pairz/features/mcp/contract`.

## `pairz/features/mcp/contract`

### DeclaredServer

```ts
import type { DeclaredServer } from "pairz/features/mcp/contract";
type DeclaredServer = {
  /** The space its conversations' chats live in (declared with the spaces feature's `spaces`, or not); on a public server, the space its tools work in (`ctx.in`). */
  in: string;
  /** The tools it offers, by name (the `tools` resource's), each with how it's offered (`{}` as it is). Only these: an app lists what a model outside may call. Each needs its `tool:<name>` View (`llm`), what a model reads of it: without one, the app doesn't start. */
  tools: Record<string, McpTool | null>;
  /** What it's called, and its version. */
  title?: string;
  version?: string;
  /** What the model is told about using it: the words, or an Action that says them (`{ action }`: given `{ server }`, its name, answering the words or nothing), asked as each session starts (`initialize`, `server/discover`), so words the app changes reach new conversations without a restart. */
  instructions?: string | { action: string };
  /** Who calls (`ChatGPT`), as its chats show it: the sender of their steps, and their title. The server's name unless said. */
  client?: string;
  /** A client that names no conversation (no `openai/session`, which ChatGPT sends) gets a handle to name it with (`chat`, on every tool), so its calls go on in one chat. Off, a call that names no conversation is refused. On unless said; a server only ChatGPT uses turns it off, so its model isn't shown the field, and nobody else gets a chat there. */
  handles?: boolean;
  /** A public server, which keeps nothing: each call runs its tool as the public (`{ kind: "public" }`, whom `publicCallers` lets in), with no contact, chat or step, and only the tools that only read (`annotations.readOnly`) are offered. What they read is what the public reaches: the spaces that have it as a viewer (`member.set` with `{ kind: "public" }`), those alone, and nothing it writes lands. No conversation, so no `chat` handle, no widgets, and calls are limited by the caller's address and on the whole server (`ipPerMinute`, `linePerMinute`), in memory of a fixed size. A server is public or keeps conversations: to offer both, declare two. Off unless said. */
  public?: boolean;
  /** The browser origins it answers (`Origin`, or `"*"` for any): none unless said (no browser calls MCP). */
  origins?: string[];
  /** Its widgets (with the app's `widgets` resource, `widgetsOf`): the template's options. A server whose tools name a `widget`, or that offers Actions, offers widgets, and the widgets' read tool (`READ`: what a widget reads that its snapshot didn't have). */
  widgets?: McpWidgets;
  /** What it takes before it says no, over the defaults (`MCP_LIMITS`): see `McpLimits`. */
  limits?: Partial<McpLimits>;
  /** Callers whose address is in these CIDR ranges (a shared proxy's: OpenAI's egress, every ChatGPT user's calls behind a few addresses) aren't limited by address; the server's other limits still hold. Only an address read through the app's `caller` resource counts. */
  exempt?: string[];
}
```

A server the app declares: an MCP server open to anyone, at `/mcp/<name>`.

### MCP_LIMITS

```ts
import { MCP_LIMITS } from "pairz/features/mcp/contract";
const MCP_LIMITS: McpLimits
```

What a server takes, unless it says: a request of 64 KiB (a tool's input
is small); 4 calls at once, 2 from one address and 2 in one conversation
(4: what an executor takes at once today, its connection's queue the
limit); 20 seconds' wait for an answer, and a minute for a call in all,
with 2 going on past the wait on the server, 1 from one address; 30 calls a minute from one
conversation, 600 from all; 600 new conversations an hour, 30 from one
user; from one address, 60 calls a minute and 20 new conversations an
hour; answers of 100,000 characters.

### McpLimits

```ts
import type { McpLimits } from "pairz/features/mcp/contract";
type McpLimits = {
  /** Bytes a request's body may be. */
  body: number;
  /** Calls running at once on the server, and from one caller's address, and in one conversation: past any, the server is busy. */
  atOnce: number;
  addressAtOnce: number;
  chatAtOnce: number;
  /** Seconds the route waits for a call's answer: past them, the model is told it's still working, and to ask again (the call goes on); and seconds a call may run in all: past them, it's stopped. Tools should honour `ctx.signal`, which aborts when one is stopped: one that doesn't goes on in the background, and what it does outside then is keyed by its `callId`. */
  timeout: number;
  stop: number;
  /** Calls going on past the timeout, on the server and started from one address: past them, a call that reaches the timeout is stopped, so cheap requests can't hold places for slow tools. */
  lateAtOnce: number;
  addressLateAtOnce: number;
  /** Calls one conversation may make a minute, and all of the server's conversations together (on a public server, which has none: all its calls together). */
  perMinute: number;
  linePerMinute: number;
  /** New conversations the server takes an hour, and one user starts there (ChatGPT's `openai/subject`). */
  chatsPerHour: number;
  userChatsPerHour: number;
  /** Calls a minute, and new conversations an hour, from one caller's address (see `McpCaller`). */
  ipPerMinute: number;
  ipChatsPerHour: number;
  /** Characters a call's answer may say: past them, it's cut. */
  result: number;
}
```

What a server takes before it says no: see `LIMITS`.

### McpSettings

```ts
import type { McpSettings } from "pairz/features/mcp/contract";
type McpSettings = Record<string, DeclaredServer>
```

The `mcp` resource: the declared servers, by name.

### McpTool

```ts
import type { McpTool } from "pairz/features/mcp/contract";
type McpTool = {
  /** What people see it called, instead of the tool's own `title` (or its name). */
  title?: string;
  /** Its hints (read-only, destructive…), over the tool's own `annotations`. */
  annotations?: ToolAnnotations;
  /** Reuse a completed model tool call's answer for identical input (true by default). Set false for checks that update state and must run fresh. Interrupted calls still retry as themselves. Read-only tools and widget-only Actions do not reuse completed answers. */
  replay?: boolean;
  /** What ChatGPT shows while it runs, and once it's done (64 characters at most). */
  invoking?: string;
  invoked?: string;
  /** The web View its calls are shown through in a widget (an MCP Apps host draws it: ChatGPT, Claude): a View kind of the app's widget front ends (`widgetsOf`), given the call as its item (`{ _id, name, input, output }`) and hints `{ thread, mode, surface: "widget" }`. Its output goes to the widget as it is (its caller's own: never the model's), so a tool drawn by a widget returns nothing its caller mustn't see. */
  widget?: string;
  /** Who calls it: the model and the app's widgets (`["model", "app"]`, unless said), or the widgets alone (`["app"]`): never listed for the model, and refused unless the call carries the widget's grant (which only results' `_meta` hold: the host's, never the model's). */
  visibility?: Visibility[];
  /** An Action of the app's (its name) instead of a tool: called as the conversation's contact (its `allow` decides, the rules keep it to the contact's own), by the widgets alone (`visibility` is `["app"]`); its result goes to the widget, never in the model's content. */
  action?: string;
  /** For an Action, what hosts are told it does (the Action's own description unless said). */
  description?: string;
}
```

How one of the app's tools is offered on a server: what only MCP needs. Or, with `action`, one
of the app's Actions offered to the server's widgets alone: what a person does by hand in a
widget (a form sent, a tap), never the model's to call.

## `pairz/features/mcpClient`

### mcpClient

```ts
import { mcpClient } from "pairz/features/mcpClient";
import mcpClient from "pairz/features/mcpClient";
const mcpClient: Feature
```

MCP client: integrations, outside MCP servers people install and connect at
runtime, whose tools agents use. Each has a list of the spaces that see it
(`in`): all of them (by the org's owners and admins), some (by who manages
them, under the org's policy), or one person's Personal space, which goes
with them wherever they work. Each is used one way (`mode`): each person signs in with their own
account, a space's manager signs in once for everyone there, or nobody
signs in. Where one stands for each person (ready, as whom; needs them;
needs its setup; waits on a manager or an admin) is one rule, `mcp.here`'s.
The app is the client: tokens stay here, never on a computer, and every
engine gets the tools through chat's one tool path.

A tool its server doesn't say only reads asks its person first (lib/ask.ts).
An agent uses the integrations its settings list (`integrations`; all, when
absent; none, for one from outside that lists none), checked where tools are
listed and where they're called (lib/apps.ts). Work an event started uses no
person's own sign-in, only what's the space's or the org's (lib/usable.ts).
An entry may say what its
tools use that's paid for (`mcp.add`'s `usage`): each call that did has it
on its event, as `ctx.use` puts it there (lib/usage.ts), and never at a
price its server names.

  features: [models, chat, ...access, accounts, webTools, mcpClient, defineFeature({
    name: "app",
    resources: { mcpClient: { url: "https://app.example", key: secrets.mcpKey } },
  })]

- Everything in `pairz/features/mcpClient/contract`.

## `pairz/features/mcpClient/contract`

### McpAllowed

```ts
import type { McpAllowed } from "pairz/features/mcpClient/contract";
type McpAllowed = {
  grant: string;
  tool: string;
  /** The agent, and what it's shown as. */
  agent: string;
  name: string;
  for: "always" | "thread" | "origin";
  at: string;
}
```

A tool the caller lets an agent use without asking again: always, in one
conversation (`thread`), or whenever a routine of theirs runs (`origin`).
Taken back with chat's `chat.forgetGrant`, by its `grant`.

### McpClientSettings

```ts
import type { McpClientSettings } from "pairz/features/mcpClient/contract";
type McpClientSettings = {
  /** The app's public address. Its client metadata document and its OAuth callback live under it. Sign-in needs it. */
  url?: string;
  /** What connections' tokens are sealed with at rest (accounts' sealing). */
  key?: string;
  /** What authorization servers see the app called. */
  clientName?: string;
  /** Clients registered by hand, by authorization server (its issuer). */
  clients?: Record<string, PreregisteredClient>;
  /** Development only: also reach MCP and authorization servers on this machine (`localhost`, `127.0.0.1`), over plain http. Never in production. */
  loopback?: boolean;
  /** Disable agent tools and invocation, for apps where chat cannot isolate MCP results. */
  settingsOnly?: boolean;
  /** How long one request may take (30 s). */
  timeout?: number;
  /** The most one response may be (1 MB). */
  maxBytes?: number;
  /** The most of a tool's result an agent is given (100 KB). */
  maxResult?: number;
  /** The most tools one connection offers (500). */
  maxTools?: number;
}
```

### McpConnected

```ts
import type { McpConnected } from "pairz/features/mcpClient/contract";
type McpConnected = {
  connection: string;
  /** Its catalog entry. */
  server?: string;
  status: McpStatus;
  /** Where the person signs in, when the server asks them to. */
  authorize?: string;
  /** The protocol version spoken with the server, once connected. */
  version?: string;
  /** How the app got its client id at the authorization server. */
  registration?: "preregistered" | "metadata-document" | "dynamic" | "typed";
  tools?: string[];
  /** Tools the server listed that weren't loaded, when there are any. */
  notLoaded?: McpNotLoaded;
}
```

What `mcp.connect` and `mcp.authorize` answer.

### McpHeader

```ts
import type { McpHeader } from "pairz/features/mcpClient/contract";
type McpHeader = {
  name: string;
  format?: string;
}
```

Where a server without a sign-in wants its key: the header's name, and how
the key is written in it, `{key}` standing for it (`Token {key}`; the key
alone, unless said). Without one, a key goes in as `Authorization: Bearer`.

### McpInstallMode

```ts
import type { McpInstallMode } from "pairz/features/mcpClient/contract";
type McpInstallMode = "each" | "space" | "none"
```

How an integration (a catalog entry) is used once installed: each person
signs in with their own account (`each`, the default); a space's manager
signs in once for everyone there (`space`, a service account); or nobody
signs in (`none`: a server that answers anyone, like a public search).

### McpIntegration

```ts
import type { McpIntegration } from "pairz/features/mcpClient/contract";
type McpIntegration = {
  /** Its catalog entry (none for a connection from before the catalog). */
  server?: string;
  name: string;
  url: string;
  /** Who sees it: spaces (one's own, their Personal space), or all of them (`*`). */
  in: Seen;
  mode: McpInstallMode;
  state: McpIntegrationState;
  waitingOn?: McpWaitingOn;
  /** Whose sign-in its agents use, when it's ready on one. */
  as?: {
    id: string;
    name: string;
    mine: boolean;
  };
  /** The connection its agents use here, or the caller's own that needs them. */
  connection?: string;
  /** Whether the caller may set it up, change or uninstall it. */
  manage: boolean;
  /** Its own client, for who may change it: never the secret. */
  clientId?: string;
  hasSecret?: boolean;
  /** It takes a key, in this header: whoever connects it pastes theirs. */
  header?: McpHeader;
  /** What the caller lets agents do with it without asking. */
  allowed?: McpAllowed[];
}
```

One integration as `mcp.here` answers it: its catalog entry, and where it stands for the caller.

### McpIntegrationState

```ts
import type { McpIntegrationState } from "pairz/features/mcpClient/contract";
type McpIntegrationState = "ready" | "needs_you" | "needs_setup" | "waiting"
```

Where an integration stands for one person, in one place: `ready` (their
agents use it, signed in `as` someone, or as nobody), `needs_you` (they
connect it, turn it on, or sign in again), `needs_setup` (it needs a client
registered at its sign-in server first, and they may give one), or
`waiting` on someone else (`waitingOn`): a space's manager, or the org's
owners and admins (their setup, or their yes).

### McpLook

```ts
import type { McpLook } from "pairz/features/mcpClient/contract";
type McpLook = {
  tools: { name: string; description: string; readOnly?: true; on?: boolean }[];
  /** It tells its tools only to who signs in. */
  signIn?: true;
}
```

What `mcp.look` answers: a server's tools as it lists them.

### McpNotLoaded

```ts
import type { McpNotLoaded } from "pairz/features/mcpClient/contract";
type McpNotLoaded = {
  limit: number;
  unusable: number;
}
```

Tools a server listed that a connection didn't load: past the most it
offers (`limit`: `maxTools`, never read), or `unusable` (no name, a schema
or header it can't take, a name already taken).

### McpPending

```ts
import type { McpPending } from "pairz/features/mcpClient/contract";
type McpPending = {
  server: string;
  status: "pending";
}
```

What `mcp.connect` answers for a server that waits for the org's yes: nothing reached.

### McpReconnectReason

```ts
import type { McpReconnectReason } from "pairz/features/mcpClient/contract";
type McpReconnectReason = "revoked" | "expired_no_refresh" | "changed" | "signed_out"
```

Why a connection needs its person to sign in again (its `reason`, beside
`problem`, a sentence to show them): the server ended its sign-in
(`revoked`), or it ran out with nothing to renew it with (`expired_no_refresh`).

### McpServerStatus

```ts
import type { McpServerStatus } from "pairz/features/mcpClient/contract";
type McpServerStatus = "pending" | "approved"
```

A catalog entry's: `pending`, waiting for the org's yes (nothing reaches it), or `approved`.

### McpSpacesPolicy

```ts
import type { McpSpacesPolicy } from "pairz/features/mcpClient/contract";
type McpSpacesPolicy = "allowed" | "approval" | "off"
```

Whether a space's managers install its own servers: freely (`allowed`),
once an org owner or admin says yes (`approval`, the default), or not at
all (`off`: only the org's own servers). Personal spaces included.

### McpStatus

```ts
import type { McpStatus } from "pairz/features/mcpClient/contract";
type McpStatus = "signing_in" | "connected" | "needs_reconnect"
```

### McpTool

```ts
import type { McpTool } from "pairz/features/mcpClient/contract";
type McpTool = {
  /** What agents call it: `<connection>_<tool>`. */
  as: string;
  /** What its server calls it. */
  name: string;
  description: string;
  input: Record<string, unknown>;
  annotations?: {
    readOnly?: boolean;
    destructive?: boolean;
    idempotent?: boolean;
    openWorld?: boolean;
  };
}
```

A tool as a connection's server last listed it.

### McpUsage

```ts
import type { McpUsage } from "pairz/features/mcpClient/contract";
type McpUsage = {
  tool: string;
  type: string;
  quantities: Record<string, string>;
  cost?: string;
}
```

What an integration's tool uses that its people pay for (an outside
service's own meter), and where its answer says how much: each quantity's
field in the structured part (`pages`, or `usage.pages`), and its cost's
(USD). Each call is then on the record as a use of that `type`. A tool
reports; what's charged for it is never the tool's to say.

  { tool: "audit_site", type: "audit", quantities: { pages: "pages" }, cost: "cost" }

### McpWaitingOn

```ts
import type { McpWaitingOn } from "pairz/features/mcpClient/contract";
type McpWaitingOn = "manager" | "admin"
```

Whom an integration waits on: a space's manager, or the org's owners and admins.

### PreregisteredClient

```ts
import type { PreregisteredClient } from "pairz/features/mcpClient/contract";
type PreregisteredClient = {
  clientId: string;
  clientSecret?: string;
  /** The MCP servers (their origins) this client signs in to. Any server can name any authorization server: without this list, a hostile one could have people sign the app's client in and receive the token. */
  servers: string[];
}
```

### headerProblem

```ts
import { headerProblem } from "pairz/features/mcpClient/contract";
function headerProblem({ name, format }: McpHeader): string | undefined
```

Why a key can't go in a header, if it can't.

## `pairz/features/mcpClient/web`

### mcpClientWeb

```ts
import { mcpClientWeb } from "pairz/features/mcpClient/web";
import web from "pairz/features/mcpClient/web";
const mcpClientWeb: Feature
```

MCP client's web front end, for the browser: Integrations, in three places
and one list (lib/web/integrations.tsx), each row saying where it stands
for the person reading (`mcp.here`, by one rule) and opening its own
screen in place (the web shell's items: `?item=`):

- a space's Plugins → Integrations (spaces' `tabs`, `under: "plugins"`):
  the space's, the org's and the person's own; its managers install there,
  choosing how each is used (each person signs in, one account for the
  space, or no sign-in), and set up one that needs a client of its own;
- the same tab of their Personal space: the person's own accounts, wherever
  they work, connecting one by its address (a sign-in on the app's page, or an
  API key), and what's installed for everyone;
- The org's Plugins → Integrations (the same tab, on the org's page): what's
  installed for everyone, and, for its owners and admins, whether spaces
  install their own and what waits for their yes.

And over the composer (chat's `composerNotes`): "Can use N", the
integrations ready there and the space's skills, searchable, with a chip
for each that needs the person. Add it beside the web shell and spaces'
front end:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, mcpClientWeb], root });
```

- Everything in `pairz/features/mcpClient/contract`.

## `pairz/features/memory`

### memory

```ts
import { memory } from "pairz/features/memory";
import memory from "pairz/features/memory";
const memory: Feature
```

Memory: what agents know across conversations.

- A memory is one self-contained statement about someone or something: a
  person ("Ana prefers venues with a garden"), the agent itself, one
  thread, or everyone. Memories are documents with a vector field, so
  recall is semantic when there is an embedder, and always matches words.
- Agents have how to use memory in their stable system text, as Pairz's
  own instructions: look (recall, and back through the conversation)
  before saying they don't know or don't have something. As a conversation
  begins, they're told the core memories about whoever is in it (the person
  they work for too, there or not: a chat one agent handed another); after
  that, each turn, the other memories most relevant to what it's about (the
  latest message, the two before it, its title), each saying when and where
  it was learned.
- Agents remember, recall and forget with tools offered to all of them.
  Remembering what they already know updates it instead of repeating it.
  With spaces (the access feature), a memory lives where it was learned:
  recall searches where the conversation is (in its person's own Personal
  space, which only they see, everywhere they can read), or another space
  it names (`in`), within what the conversation may draw on. Recall
  also opens where a memory was learned (`source`).
- With an extractor model (`memoryExtraction`, beside it), memories also
  arrive on their own: every few messages, and once a conversation has been
  quiet a while, it reads what was said since and writes down what's worth
  keeping.
- Memories move in from another app as they were (`memory.import`, the
  system's): in a space, with whom each is about, who wrote it and when.

Settings are the `memory` resource, which an app patches:

```ts
resources: { memory: { embedder: "openai/text-embedding-3-small", extractor: "openai/gpt-5.4-mini" } }
```

Works with the chat feature: it reads `message` and adds `context` entries
and tools that chat gives its agents.

- Everything in `pairz/features/memory/contract`.

## `pairz/features/memory/web`

### memoryWeb

```ts
import { memoryWeb } from "pairz/features/memory/web";
import web from "pairz/features/memory/web";
const memoryWeb: Feature
```

Memory's web front end, for the browser: what agents remember (the
`memories` View, as the terminal's `/memories` lists it: ★ for core
memories, always in mind). With spaces' front end, it's a space's
Memories tab: what was learned there (spaces' `tabs` resource, named
here); at `/memories`, everything. Each memory moves to another space,
from its menu or the command palette (the web shell's `palette`), through
spaces' picker (`space.pick`, by name). Add it beside the web shell.

- Everything in `pairz/features/memory/contract`.

## `pairz/features/memory/terminal`

### memoryTerminal

```ts
import { memoryTerminal } from "pairz/features/memory/terminal";
import terminal from "pairz/features/memory/terminal";
const memoryTerminal: Feature
```

Memory's terminal front end: how a memory looks there, and `/memories`.
Add it beside `memory` where the terminal draws.

- Everything in `pairz/features/memory/contract`.

## `pairz/features/memory/contract`

### Memory

```ts
import type { Memory } from "pairz/features/memory/contract";
type Memory = MemoryFields & {
  _id: string;
}
```

### MemorySettings

```ts
import type { MemorySettings } from "pairz/features/memory/contract";
type MemorySettings = {
  /** An embeddings model (`"provider/model"`, …), for semantic recall; without one, recall matches words. */
  embedder?: ModelRef;
  /** With `memoryExtraction`: a model (`"provider/model"`, …) that extracts memories from conversations on its own. */
  extractor?: ModelRef;
  /** With `memoryExtraction`: shared messages per extraction (8). */
  every?: number;
  /** With `memoryExtraction`: how long a conversation is quiet, in milliseconds, before what it said since its last extraction is read anyway (10 minutes); 0: only `every`. */
  quiet?: number;
  /** The agents with memory (all by default). */
  agents?: string[];
}
```

### keepMemory

```ts
import { keepMemory } from "pairz/features/memory/contract";
function keepMemory(ctx: Pick<Context, "db" | "resources" | "call" | "as" | "actor">, entry: {
  text: string;
  about: string;
  core?: boolean;
  by: string;
  source?: Memory["source"];
  /** Where it's learned (`ctx.in`, a message's `in`): whoever sees that sees it. */
  in?: string;
}, id?: string): Promise<string>
```

Writes a memory, or updates the one it repeats (as similar as `SAME`, or
named by `id`). Returns what it did, in words for the agent.

### memoryPeopleFor

```ts
import { memoryPeopleFor } from "pairz/features/memory/contract";
function memoryPeopleFor(messages: Message[], agents: Record<string, Agent>, actor?: Actor): string[]
```

The people in a conversation, for memory: those in it, and the person its
agents work for, there or not (a chat one agent handed to another, for them).

### memoryPeopleIn

```ts
import { memoryPeopleIn } from "pairz/features/memory/contract";
function memoryPeopleIn(messages: Message[], agents: Record<string, Agent>): string[]
```

People in a thread (who wrote or was addressed, and isn't an agent), from its latest messages.

### memorySettings

```ts
import { memorySettings } from "pairz/features/memory/contract";
function memorySettings(ctx: {
  resources: Resources;
}): MemorySettings
```

Memory's settings, as configured.

## `pairz/features/memory-extraction`

### memoryExtraction

```ts
import { memoryExtraction } from "pairz/features/memory-extraction";
import memoryExtraction from "pairz/features/memory-extraction";
const memoryExtraction: Feature
```

Memories that arrive on their own: the extractor model reads every few
messages, and what a conversation said before going quiet.

## `pairz/features/models`

### models

```ts
import { models } from "pairz/features/models";
import models from "pairz/features/models";
const models: Feature
```

Models: talking to models, one way for every kind. `llm` (text and tools),
`embeddings` (text to vectors), `transcription` (speech to text) and
`image` (pictures from words and pictures) all
name a model as `"provider/model"` with the settings to call it with,
declare each provider once as a `provider` resource, and let the
models.dev catalog fill in what it leaves out (see `lib/choice.ts`).

- **llm:** settings `effort`, `maxTokens`, `temperature`, `options`. Other
  features call it by name: `llm.stream` (chunks as they come, from a job)
  or `llm.generate` (the whole answer). Adapters by protocol: `openai`
  (Responses), `openai-compatible` (Chat Completions: DeepSeek, Groq,
  OpenRouter, Ollama…), `anthropic`, `gemini`, and `fake` for offline runs
  (`"fake/echo"`).
- **embeddings:** settings `dimensions`, `options`. `embeddings.embed`, from
  jobs, queries and Views. Adapters: `openai`, `openai-compatible`, and
  `hash` (offline, word overlap only: `"hash/words"`).
- **transcription:** settings `options` (extra form fields).
  `transcription.transcribe` (audio as base64). Adapters: `openai`,
  `openai-compatible`, and `fake` for offline runs.
- **image:** settings `options` (into the request as they are).
  `image.generate` { model, prompt, references?, count?, aspectRatio?,
  size?, tags? }: images from a prompt and images to work from (one made
  here, a file the caller may read, or inline), kept in the `image`
  collection and answered by id, media type and size, with what the model
  said. It's recorded, so a job run again doesn't pay twice. A model that
  refuses (its safety rules) fails `image_refused`, for good; one that
  makes nothing fails `no_image`, after the next has tried. Adapters:
  `gemini` (generateContent, `gemini-3-pro-image`…), `openai`
  (`gpt-image-2`…), and `fake` for offline runs (`"fake/image"`).

Other features' startup checks ask `models.check` about the models they're
configured with; the usage feature asks `models.price` what the catalog says
a model costs. `models.offered` lists what an agent can be given,
`models.efforts` the efforts a model takes, and `models.plans` the app's
plans, each with the models it pays for.

Where another feature keeps orgs' own keys (the `modelKeys` resource), any
provider in the catalog with an address of its own and a protocol we speak
can be chosen, and an org's key for a provider goes on its calls, over the
app's (`lib/choice.ts`). Those uses are tagged `paid: "own-key"`.

A list of models is tried in order. Given a person's plans (`harnesses`:
providers with `harness`, like `claude-plan` or `chatgpt`), each model runs
on theirs that serve it, then on its API, model by model; with
`plansFirst`, on every plan before any API, and `planFallbacks` after the
list, on plans only (see lib/plans.ts). A `connectedPlans` resource
says which they have, and which models those that said so run (`served`).

Any feature adds adapters of its own under `adapters.llm`,
`adapters.embeddings`, `adapters.transcription` or `adapters.image`.

Before every call, of any port, whoever plugs into the `modelUse` resource
may refuse it, and so may the `spending` check (an org's limits: it's told
the call's `type`, `subject` and `tags`) unless the org's own key pays; after it, they hear what it used, in the job that made it (the
usage feature rates it, and keeps it on that job's event).

- Everything in `pairz/features/models/contract`.

## `pairz/features/models/contract`

### Caller

```ts
import type { Caller } from "pairz/features/models/contract";
type Caller = {
  actor?: Actor;
  call?: ReadContext["call"];
}
```

Whom a call is for, as a `headers` function hears it: the actor it runs as
(in an agent's turn, the agent, `for` its person) and Actions to ask (a
person's token, from the feature that keeps it). Empty outside a job.

### Completion

```ts
import type { Completion } from "pairz/features/models/contract";
type Completion = {
  text: string;
  toolCalls: ToolCall[];
  /** What the call used, and which model answered. */
  usage?: Usage & {
    model?: string;
  };
  state?: LlmState;
  /** How it ended, when its adapter said. */
  stop?: StopReason;
}
```

### ConnectedPlans

```ts
import type { ConnectedPlans } from "pairz/features/models/contract";
type ConnectedPlans = {
  action: string;
}
```

A `connectedPlans` resource: the Action saying which plans (providers with
`harness`) the person a call is for has connected now: `{}` in, called as
them or an agent working for them; `PlansConnected` out. The accounts
feature says for the accounts people connect, the computers feature for the
plans signed in on their computers.

### Cost

```ts
import type { Cost } from "pairz/features/models/contract";
type Cost = Prices & {
  tiers?: (Prices & { above: number })[];
}
```

### EFFORTS

```ts
import { EFFORTS } from "pairz/features/models/contract";
const EFFORTS: Effort[]
```

Values: `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`.

### Effort

```ts
import type { Effort } from "pairz/features/models/contract";
type Effort = "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max"
```

How hard a reasoning model thinks, in models.dev's words. Each adapter maps
it to its provider's setting; the catalog says which levels a model takes.

### Embedding

```ts
import type { Embedding } from "pairz/features/models/contract";
type Embedding = {
  vectors: number[][];
  usage?: Usage & {
    model?: string;
  };
}
```

The vectors, and what they used; `usage.model` names the model.

### EmbeddingsAdapter

```ts
import type { EmbeddingsAdapter } from "pairz/features/models/contract";
type EmbeddingsAdapter = {
  embed(request: EmbeddingRequest): Promise<Embedding>;
}
```

### Endpoint

```ts
import type { Endpoint } from "pairz/features/models/contract";
type Endpoint = {
  baseURL?: string;
  apiKey?: string;
  headers?: Record<string, string> | ((caller: Caller) => Record<string, string> | Promise<Record<string, string>>);
  call?: Caller["call"];
}
```

### Generate

```ts
import type { Generate } from "pairz/features/models/contract";
type Generate = {
  /** `"provider/model"`, an alias, settings around one (`{ model, effort }`), or a list tried in order. */
  model: ModelRef;
  instructions?: string;
  messages: LlmMessage[];
  tools?: LlmTool[];
  /** What the call is for (thread, agent, purpose…): its use's tags. */
  tags?: Record<string, string>;
}
```

### Harness

```ts
import type { Harness } from "pairz/features/models/contract";
type Harness = {
  /** Where it goes among a person's plans, lowest first, the same for everyone: a maker's own plan before one that runs every maker's (Cursor's). */
  order: number;
  /** The models it runs, by their API id (`"anthropic/claude-opus-5-5"`) or a provider's every one (`"anthropic/*"`), each by its own name for it (`"*"`: the same). An id wins over its provider's `"*"`, and names a model the plan calls its own way (Cursor's table), or the plan's own (`"cursor-plan/composer-2.5"`). Only until the plan says which models it runs (`served`, on a model list): its list wins then, by the API's names and those this map gives. */
  serves: Record<string, string>;
  /** The plan it runs on, as people know it ("ChatGPT"): plans run two ways (ChatGPT on the server, and through Codex) are one plan to them. */
  plan: string;
}
```

A person's plan that runs other providers' models: Claude Code's
`claude-plan`, ChatGPT's `chatgpt`. A model list given a person's plans
(the `harnesses` setting) runs each model on theirs first (see plans.ts).

### Image

```ts
import type { Image } from "pairz/features/models/contract";
type Image = ImageFields & {
  _id: string;
}
```

### ImageAdapter

```ts
import type { ImageAdapter } from "pairz/features/models/contract";
type ImageAdapter = {
  generate(request: ImageRequest): Promise<ImageAnswer>;
}
```

An image port's adapter: one call, its whole answer. A refusal is an answer, not a throw.

### ImageAnswer

```ts
import type { ImageAnswer } from "pairz/features/models/contract";
type ImageAnswer = {
  images: ImageData[];
  text: string;
  usage?: Usage;
  refused?: string;
}
```

A model's answer: the images it made, what it said, what it used, and,
when it made none because its rules said no, why (`refused`).

### ImageData

```ts
import type { ImageData } from "pairz/features/models/contract";
type ImageData = {
  type: string;
  data: string;
}
```

An image, to a model or from one: its media type, and its content, base64.

### ImageMade

```ts
import type { ImageMade } from "pairz/features/models/contract";
type ImageMade = {
  id: string;
  type: string;
  size: number;
}
```

An image kept: its id in the `image` collection, its media type, its size in bytes.

### ImageReference

```ts
import type { ImageReference } from "pairz/features/models/contract";
type ImageReference = {
  id?: string;
  collection?: string;
  data?: string;
  type?: string;
}
```

An image to work from: one this port made (`id`), a document of another
collection the caller may read holding `type` and `data` (`id` and
`collection`: chat's files are `"file"`), or one given inline (`data`,
base64 with its `type`, or a data URL).

### ImageRequest

```ts
import type { ImageRequest } from "pairz/features/models/contract";
type ImageRequest = ImageSettings & {
  connection: Endpoint & {
    model: string;
  };
  info?: ModelInfo;
  prompt: string;
  /** Images to work from, in order. */
  references: ImageData[];
  /** How many images to make (1 when not said). */
  count?: number;
  /** Their shape, width to height: `"16:9"`. */
  aspectRatio?: string;
  /** Their size, as the provider says it: Gemini's `"1K"`, `"2K"`, `"4K"`; OpenAI's `"1024x1536"`. */
  size?: string;
  signal?: AbortSignal;
}
```

### Images

```ts
import type { Images } from "pairz/features/models/contract";
type Images = {
  images: ImageMade[];
  text: string;
  usage?: Usage & {
    model?: string;
  };
}
```

What `image.generate` answers: the images kept, what the model said, and what it used.

### LlmAdapter

```ts
import type { LlmAdapter } from "pairz/features/models/contract";
type LlmAdapter = {
  /** The media it sends its provider with a message (models.dev's names); none: text only. */
  media?: Media[];
  generate(request: LlmRequest): AsyncIterable<LlmChunk>;
}
```

An adapter speaks one protocol. Its `state` chunks carry only `data`.

### LlmChunk

```ts
import type { LlmChunk } from "pairz/features/models/contract";
type LlmChunk = { type: "text"; text: string } | { type: "tool_call"; call: ToolCall } | { type: "state"; state: LlmState } | { type: "stop"; reason: StopReason } | ({ type: "usage"; model?: string } & Usage) | { type: "thinking" } | { type: "waking"; seconds?: number; slower?: true } | { type: "retry"; attempt: number; wait: number; reason: string }
```

`usage` names the model that answered (`"provider/model"`): with fallbacks, not always the first.

### LlmFile

```ts
import type { LlmFile } from "pairz/features/models/contract";
type LlmFile = {
  name: string;
  type: string;
  data: string;
}
```

A file given with a message: its name, media type and content (base64). A
model that reads its kind (an image, a PDF) gets it; any other is told it
isn't shown (see `filesFor`).

### LlmMessage

```ts
import type { LlmMessage } from "pairz/features/models/contract";
type LlmMessage = { role: "user"; text: string; files?: LlmFile[]; cache?: true } | { role: "assistant"; text?: string; toolCalls?: ToolCall[]; state?: LlmState; cache?: true } | { role: "tool"; toolCallId: string; text: string; cache?: true }
```

`cache`: the prompt up to and including this message is a good cache point
(it repeats in the next calls). Providers that cache only where told
(Anthropic) mark it; the others cache prefixes on their own.

### LlmRequest

```ts
import type { LlmRequest } from "pairz/features/models/contract";
type LlmRequest = LlmSettings & {
  connection: Endpoint & {
    model: string;
  };
  info?: ModelInfo;
  /** What the call is for (thread, agent, turn…), as its use is tagged. */
  tags?: Record<string, string>;
  instructions?: string;
  messages: LlmMessage[];
  tools?: LlmTool[];
  signal?: AbortSignal;
}
```

One call, as an adapter gets it: where, which model, its settings, and what the catalog knows.

### LlmState

```ts
import type { LlmState } from "pairz/features/models/contract";
type LlmState = {
  by?: string;
  data: unknown;
  tokens?: number;
}
```

What a provider needs back with its own answer in the next calls, opaque to
everyone else: Anthropic's signed thinking, Gemini's thought signatures,
OpenAI's encrypted reasoning.
`by` is the model that wrote it (`"provider/model"`); it goes back to that
model only. `tokens`: about what it adds to a prompt it goes back in, when
its adapter knows (what budgets a prompt counts it as).

### LlmTool

```ts
import type { LlmTool } from "pairz/features/models/contract";
type LlmTool = {
  name: string;
  description: string;
  input: JSONSchema;
}
```

### Media

```ts
import type { Media } from "pairz/features/models/contract";
type Media = "image" | "pdf" | "audio" | "video"
```

Media a model may read besides text.

### ModelCall

```ts
import type { ModelCall } from "pairz/features/models/contract";
type ModelCall = Pick<ModelUse, "type" | "subject" | "tags">
```

A model call about to be made: which port, which model, and whom it's for.

### ModelKeys

```ts
import type { ModelKeys } from "pairz/features/models/contract";
type ModelKeys = {
  /** `{ provider, person? }` → the person's own key, else the org's, or null. Trusted code only. */
  open: string;
  /** `{}` → `{ provider, hint }[]`, what's kept, nothing secret. Trusted code only. */
  list: string;
  /** `{}` → `{ set }`: whether the person asking may change them. */
  may: string;
}
```

Where an org's own keys for providers are kept (the `modelKeys` resource:
Actions of another feature). With it, every provider someone can bring a key
for can be chosen, declared or not, and its key is used on each call.

### ModelRef

```ts
import type { ModelRef } from "pairz/features/models/contract";
type ModelRef = string | ModelSettings | ModelRef[]
```

A model to call: `"provider/model"`, an alias, settings around one, or a list tried in order.

### ModelSettings

```ts
import type { ModelSettings } from "pairz/features/models/contract";
type ModelSettings = {
  [setting: string]: unknown;
  model: ModelRef;
  /** The catalog entry (`"provider/model"`) when the name differs there, as an Azure deployment's does. */
  catalog?: string;
  /** Anything else for the request, as it is. */
  options?: Record<string, unknown>;
  /** What it reads besides text, where the catalog doesn't know it (or is wrong): `["image"]`. */
  input?: Media[];
  /** A person's plans (providers with `harness`), in the plans' order: each model of the list runs on those that serve it, then on its own provider, model by model in the list's order. An entry naming one of them stands for its model, on plans only. Left with nothing, the list is tried as written. */
  harnesses?: string[];
  /** The models some of those plans said they run, by plan, each by the plan's own name (`{ "gemini-plan": ["gemini-4-hydrogen-high", …] }`): a plan here runs a model by its list, not its `serves` map (see plans.ts). */
  served?: Record<string, string[]>;
  /** With `harnesses`: every model on their plans first, then the list's own providers. */
  plansFirst?: boolean;
  /** With `harnesses`: models tried after the list on their plans only, never on an API (one per maker, so whichever plans they have runs one); with `plansFirst`, before the list's own providers. */
  planFallbacks?: ModelRef;
}
```

Settings next to a model. Each port reads its own (llm: `effort`, `maxTokens`, …).

### ModelUse

```ts
import type { ModelUse } from "pairz/features/models/contract";
type ModelUse = {
  /** Which port: `llm`, `embeddings`, `transcription`, `image`. */
  type: string;
  /** The model that answered (`"provider/model"`). */
  subject: string;
  /** Its catalog entry, which prices it when nothing else does. */
  catalog?: string;
  /** Tokens (`input`, `output`, `cached`, `cacheWrite`, `reasoning`), seconds… */
  quantities: Record<string, number | undefined>;
  /** Who and what it was for (thread, agent, purpose…). */
  tags?: Record<string, string>;
  /** It failed or was stopped, and its provider said nothing of what it used (no quantities). */
  failed?: true;
  /** When (now, by default). */
  at?: string;
}
```

One model call's use.

### OfferedModel

```ts
import type { OfferedModel } from "pairz/features/models/contract";
type OfferedModel = {
  id: string;
  provider: string;
  /** Its provider's name. */
  from: string;
  name: string;
  context?: number;
  output?: number;
  input?: string[];
  reasons?: boolean;
  /** USD per million tokens. */
  price?: {
    input?: number;
    output?: number;
  };
  /** It runs on a key of the org's own: its provider charges for it, not the app. */
  ownKey?: boolean;
  released?: string;
  /** A key covers it: the app's, or the org's own. */
  ready: boolean;
  /** With `plans`: the app's plans that run it, as people know them ("Claude", "Cursor"). */
  plans?: string[];
  /** With `plans`: the asker's connected plan that runs it first, at no cost to them. */
  yours?: string;
  /** With `plans`: where `yours` runs for the asker, when its source says: their own computer, a cloud computer the app keeps (its time awake is charged), or the server. */
  yoursOn?: PlanOn;
}
```

### OfferedProvider

```ts
import type { OfferedProvider } from "pairz/features/models/contract";
type OfferedProvider = {
  id: string;
  name: string;
  models: number;
  ready: boolean;
  /** A key can be brought for it. */
  keyed: boolean;
  /** The end of the org's key, when it has one. */
  hint?: string;
  /** What to know before choosing it. */
  note?: string;
  /** With `plans`: the app's plans that run its models, as people know them ("Claude"). */
  plans?: string[];
  /** With `plans`: those of them the asker has connected. */
  yours?: string[];
}
```

### PlanOn

```ts
import type { PlanOn } from "pairz/features/models/contract";
type PlanOn = "own" | "cloud" | "server"
```

Where a connected plan runs for its person: on a computer of their own
(`own`), on one the app keeps for them (`cloud`: its time awake is
charged), or on the server (`server`: an account, no computer).

### PlanPays

```ts
import type { PlanPays } from "pairz/features/models/contract";
type PlanPays = {
  /** Its provider: `claude-plan`, `chatgpt`. */
  id: string;
  /** The plan, as people know it: "Claude", "ChatGPT". */
  plan: string;
  /** The models it pays for, as people call them, in its map's order: "Claude"; "GPT"; Cursor's several. */
  pays: string[];
}
```

One of the app's plans, as `models.plans` says it.

### PlansConnected

```ts
import type { PlansConnected } from "pairz/features/models/contract";
type PlansConnected = (string | { plan: string; models?: string[]; on?: PlanOn })[]
```

What a `connectedPlans` Action answers: each plan by its provider's name
(`"chatgpt"`), or with what it said: the models it runs, by its own names
(`{ plan: "gemini-plan", models: ["gemini-4-hydrogen-high"] }`: a model
list's `served`), and where it runs (`on`).

### Price

```ts
import type { Price } from "pairz/features/models/contract";
type Price = {
  cost?: Cost;
  source: string;
}
```

What `models.price` answers: the catalog's cost for a model, and which catalog said it.

### Prices

```ts
import type { Prices } from "pairz/features/models/contract";
type Prices = {
  input?: number;
  output?: number;
  cached?: number;
  cacheWrite?: number;
  reasoning?: number;
  audioInput?: number;
  audioOutput?: number;
}
```

USD per million tokens, by what `Usage` counts; `tiers` apply past a prompt size.

### Provider

```ts
import type { Provider } from "pairz/features/models/contract";
type Provider = Endpoint & {
  /** What people call it, where the catalog doesn't say; what to know before choosing it. */
  title?: string;
  note?: string;
  /** The protocol it speaks, which names each port's adapter: `openai`, `openai-compatible`, `anthropic`, `gemini`, or a feature's own. */
  adapter?: string;
  /** The catalog provider its models are looked up in (default: its own name); false for none. */
  catalog?: string | false;
  /** What every request to it sends, under a model's own `options` (`{ store: false }`). */
  options?: Record<string, unknown>;
  /** What every use of it is tagged with, for whoever hears `modelUse` (`{ paid: "subscription" }`). */
  tags?: Record<string, string>;
  /** How long (ms) a model may send nothing before its connection counts as dropped (2 minutes). */
  silence?: number;
  /** How long (ms) a call that broke (the network, a silent stream, the provider timing out or busy) is tried again, waiting longer each time (2 minutes; 0: never). */
  retry?: number;
  /** A person's plan that runs other providers' models (a harness): see `Harness`. */
  harness?: Harness;
}
```

A `provider` resource. Everything is optional for a provider the catalog
knows: `deepseek: { apiKey }` is enough.

### Resolved

```ts
import type { Resolved } from "pairz/features/models/contract";
type Resolved = {
  /** `"provider/model"`, as chosen. */
  id: string;
  provider: string;
  /** The model's name at the provider. */
  model: string;
  adapter: string;
  endpoint: Endpoint;
  /** Its catalog entry's id and what it knows, when there is one. */
  catalog?: string;
  info?: ModelInfo;
  settings: Record<string, unknown>;
  /** What its uses are tagged with: its provider's `tags`. */
  tags?: Record<string, string>;
}
```

One model, ready to call.

### StopReason

```ts
import type { StopReason } from "pairz/features/models/contract";
type StopReason = "end" | "length" | "refusal"
```

How a call ended, in every provider's words: `end`, the model done (its
answer, or its tool calls); `length`, at its output limit (`maxTokens`, or
the provider's own) before it was done; `refusal`, it declined.

### ToolCall

```ts
import type { ToolCall } from "pairz/features/models/contract";
type ToolCall = {
  id: string;
  name: string;
  input: Record<string, unknown>;
}
```

### Transcript

```ts
import type { Transcript } from "pairz/features/models/contract";
type Transcript = {
  text: string;
  usage?: Usage & {
    model?: string;
  };
}
```

The text, and what transcribing cost: tokens, or seconds of audio, by model; `usage.model` names it.

### Usage

```ts
import type { Usage } from "pairz/features/models/contract";
type Usage = {
  input: number;
  output: number;
  cached?: number;
  cacheWrite?: number;
  reasoning?: number;
  seconds?: number;
}
```

What one provider call used, for cost tracking. `input` counts every input
token, cached ones included; `cached` of them were read from the provider's
prompt cache (billed at a discount) and `cacheWrite` written to it (Anthropic
bills those at a premium). `output` counts every output token, `reasoning`
ones included. `seconds` is audio billed by length.

### UseContext

```ts
import type { UseContext } from "pairz/features/models/contract";
type UseContext = Pick<Context, "resources"> & {
  actor?: Actor;
  call?: ReadContext["call"];
  use?: Context["use"];
  metrics?: Context["metrics"];
  as?: Context["as"];
}
```

What a listener reaches: the resources, Actions to ask, where a job says
what it used (missing in plain calls), who the call was made as, and, in a job, the
system to act as (`as`: a grant), for bookkeeping that isn't the actor's to
ask for (none in a read).

### UseListener

```ts
import type { UseListener } from "pairz/features/models/contract";
type UseListener = {
  used(ctx: UseContext, use: ModelUse): void | Promise<void>;
  may?(ctx: UseContext, call: ModelCall): void | Promise<void>;
}
```

A `modelUse` resource: hears every model call's use; and may say, before
one, whether it may go (`may`: one that throws refuses it, and its turn
stops there: a budget spent).

### connectedOf

```ts
import { connectedOf } from "pairz/features/models/contract";
function connectedOf(ctx: Pick<ReadContext, "resources" | "call">): Promise<Map<string, string[] | undefined>>
```

The plans the person a call is for has connected now, each with the
models it said it runs, when it said (`plansConnectedOf`, without where).

### fake

```ts
import { fake } from "pairz/features/models/contract";
function fake(options?: {
  delayMs?: number;
}): LlmAdapter
```

`delayMs`: a wait before each word, to look like typing in a demo (none by default).

### maySpend

```ts
import { maySpend } from "pairz/features/models/contract";
function maySpend(ctx: UseContext, call: ModelCall): Promise<void>
```

Asks whoever keeps the org's limits (the `spending` resource's `check`)
whether this use may be made. It's told what the use will be, tagged as it
will be recorded (who acts, and where), never what it will cost: nobody
knows yet. Saying no is final: trying again won't help.

### mayUse

```ts
import { mayUse } from "pairz/features/models/contract";
function mayUse(ctx: UseContext, call: ModelCall): Promise<void>
```

Asks every `modelUse` listener that says whether a call may go (`may`):
one that refuses (throws) refuses it, for good (`final`: trying again, or
another model, won't help).

### plansInOrder

```ts
import { plansInOrder } from "pairz/features/models/contract";
function plansInOrder(providers: Record<string, Provider | null | undefined>): string[]
```

The app's plans (providers with `harness`), by name, in their order: lowest `order` first.

### unasked

```ts
import { unasked } from "pairz/features/models/contract";
function unasked(error: unknown): boolean
```

Whether a call that failed never reached its provider, having nothing to ask it with: a key,
or a person's own account. It used nothing, so there's nothing to tell.

### unfunded

```ts
import { unfunded } from "pairz/features/models/contract";
function unfunded(error: unknown): string | undefined
```

Why the org couldn't spend (`credits`, `budget`, or its check's own word),
when that's why a call failed: nothing was asked of a provider, and it works
again once there's credit, so what can wait does. Any other failure: undefined.

### used

```ts
import { used } from "pairz/features/models/contract";
function used(ctx: UseContext, use: ModelUse): Promise<void>
```

Tells every `modelUse` listener about a use, and waits for them: what one
says was used has to go with the work that made the call, whose end can be
close behind. One that fails is logged; the call goes on.

## `pairz/features/openapi`

### FILE_TYPES

```ts
import { FILE_TYPES } from "pairz/features/openapi";
const FILE_TYPES: string[]
```

Media types a file may have unless the settings say: images, PDFs, audio,
video and plain text, never what a browser would run (HTML, SVG).

Values: `image/png`, `image/jpeg`, `image/gif`, `image/webp`, `application/pdf`, `audio/*`, `video/*`, `text/plain`, `text/csv`.

### openapi

```ts
import { openapi } from "pairz/features/openapi";
function openapi(options: OpenApiOptions): OpenApi
```

An API's operations, as a feature of Actions and tools (see above).

- Everything in `pairz/features/openapi/contract`.

## `pairz/features/openapi/contract`

### OpenApi

```ts
import type { OpenApi } from "pairz/features/openapi/contract";
type OpenApi = Feature & {
  /** Each operation's tool: `{ ...api.tools.getTrip, run }` makes one of your own. */
  tools: Record<string, Tool>;
  operations: Record<string, OpenApiOperation>;
  /** Operations left out, and why (a body that isn't JSON). */
  skipped: Record<string, string>;
}
```

An ordinary feature, with each operation's tool to wrap, by operation id.

### OpenApiFile

```ts
import type { OpenApiFile } from "pairz/features/openapi/contract";
type OpenApiFile = {
  file: string;
  name: string;
  type: string;
  size: number;
}
```

What an agent is given in a file's place: the `file` document it was saved as.

### OpenApiHeaders

```ts
import type { OpenApiHeaders } from "pairz/features/openapi/contract";
type OpenApiHeaders = (ctx: Context, request: { operation: string; method: string; url: string }) => Record<string, string> | Promise<Record<string, string>>
```

Computes headers for each call (auth that changes, a token per person): the Action's context.

### OpenApiOperation

```ts
import type { OpenApiOperation } from "pairz/features/openapi/contract";
type OpenApiOperation = {
  tool: string;
  action: string;
  method: string;
  path: string;
}
```

An operation, as the feature made it: its tool's and Action's names, and its request.

### OpenApiOptions

```ts
import type { OpenApiOptions } from "pairz/features/openapi/contract";
type OpenApiOptions = OpenApiSettings & {
  /** Names its feature, its Actions (`<name>.<operation>`), its tools (`<name>_<operation>`) and its settings (`resources.openapi.<name>`). */
  name: string;
  /** An OpenAPI 3.0 or 3.1 document, as an object or JSON text (parse YAML first). */
  spec: Record<string, unknown> | string;
  /** Only these operations (by operation id); all of them when not said. */
  operations?: string[];
}
```

What `openapi()` takes: the API's name, its spec, which operations, and its settings.

### OpenApiSettings

```ts
import type { OpenApiSettings } from "pairz/features/openapi/contract";
type OpenApiSettings = {
  /** Where the API is; the spec's `servers[0].url` when not said. */
  baseUrl?: string;
  /** Sent with every call, after the operation's own: static values, or a hook. */
  headers?: Record<string, string> | OpenApiHeaders;
  /** Query parameters sent with every call (a key some APIs take in the URL). */
  query?: Record<string, string>;
  /** How long a call may take, in ms (30 s). */
  timeout?: number;
  /** The most a response may be, in bytes (100 KB), so a huge one can't flood an agent's prompt; a larger one fails. File fields count apart. */
  maxBytes?: number;
  /** By operation id, response fields that hold a file as a data URL or base64 (`["image"]`, `["data.*.b64_json"]`: `*` is every item). A tool saves them as files of its conversation and gives the agent a reference instead. A response that is a file (an image, a PDF) always is. */
  files?: Record<string, string[]>;
  /** The most a file may be, decoded, and all of one response's together (10 MB). */
  maxFileBytes?: number;
  /** Media types a file may have (`image/*` matches every image); see `FILE_TYPES`. */
  fileTypes?: string[];
}
```

An API's settings: `resources.openapi.<name>`. What `openapi()` is given
is where they start; an app patches them like any resource.

## `pairz/features/password-sign-in`

### passwordSignIn

```ts
import { passwordSignIn } from "pairz/features/password-sign-in";
import passwordSignIn from "pairz/features/password-sign-in";
const passwordSignIn: Feature
```

Password sign-in: people sign in by an identifier (a username, a badge
number, a CPF) and a password, with the identity feature. For staff and
back-office apps, whose accounts an admin makes, or an import brings:
nobody signs up, and there's no email to reset by.

- **Accounts** are trusted code's: `password.set` `{ person, identifier,
  password?, name? }` makes or changes one (an admin's screen calls it
  through an Action of the app's that says who may), `password.import`
  brings one with the hash another app kept (bcrypt's `$2a$`, `$2b$`,
  `$2y$`; hashed again our way at the first sign-in), and
  `password.remove` takes one away, with every session. Each is atomic:
  an import calls them in its transaction, with identity's `person.set`
  and the app's own records, all or nothing.
- **Signing in:** `password.sign-in` `{ identifier, password }`, one
  refusal for anything wrong (`unauthorized`), as slow for an identifier
  nobody has. An identifier is read without spaces and case, and without
  what the `passwordSignIn` resource says to `ignore` (`".-/"` for a CPF).
- **A new password:** the person signed in changes theirs
  (`password.change`, with the one they have); an admin sets one
  (`password.set`). Either ends their other sessions.

Email sign-in shares its password hashing (PBKDF2-SHA256 in stages) and
its limits, from its contract: here, tries at an identifier, and what one
caller asks, in 15 minutes (`passwordSignIn.limits`). Hashes are a private field; Actions
whose input or answer holds a secret are unrecorded; only the system
reads its collections. Its routes: `GET /signin/password` (it's here, for
the page, which then offers it) and `POST /signin/password`, which sets the
session's cookie, and `POST /signin/password/change`.

```ts
features: [...access, passwordSignIn, defineFeature({
  name: "app",
  resources: { passwordSignIn: { ignore: ".-/" } },
})]
await runtime.call("password.set", { person: "emp-7", identifier: "ana", password, name: "Ana" });
```

- Everything in `pairz/features/password-sign-in/contract`.

## `pairz/features/password-sign-in/contract`

### Asker

```ts
import type { Asker } from "pairz/features/password-sign-in/contract";
type Asker = {
  account?: string;
  address?: string;
}
```

Who asks: the account it's about (an email, an identifier), and the caller, as the route counted them.

### Counting

```ts
import type { Counting } from "pairz/features/password-sign-in/contract";
type Counting = {
  collection: string;
  limits?: {
    sends?: number;
    tries?: number;
    address?: number;
  };
  said: Record<Kind, string>;
}
```

Where a sign-in counts, how much it lets through, and what it says past it.

### PasswordLogin

```ts
import type { PasswordLogin } from "pairz/features/password-sign-in/contract";
type PasswordLogin = PasswordLoginFields & {
  _id: string;
}
```

### PasswordSignInSettings

```ts
import type { PasswordSignInSettings } from "pairz/features/password-sign-in/contract";
type PasswordSignInSettings = {
  /** Characters an identifier is read without, wherever it's typed or set: `".-/"` for a CPF typed with its dots. Spaces never count, nor case. */
  ignore?: string;
  /** How much one identifier, and one caller, may try (`too_many` past it): tries at an identifier's password in 15 minutes (`tries`, 10), and all one caller asks in 15 minutes (`address`, 30). */
  limits?: {
    tries?: number;
    address?: number;
  };
}
```

The `passwordSignIn` resource: how people sign in by an identifier (a
username, a badge number, a CPF) and a password.

### SAID

```ts
import { SAID } from "pairz/features/password-sign-in/contract";
const SAID: {
  sends: string;
  tries: string;
  address: string;
}
```

What a refusal says, by what was past its limit.

### aTry

```ts
import { aTry } from "pairz/features/password-sign-in/contract";
function aTry(ctx: Context, asker: Asker, counting: Counting, now?: number): Promise<void>
```

A try at a password, a code or a link: the caller's (when the route says
who calls: trusted code that calls the Action itself isn't counted by
address), and the account's, as the sign-in counts them (`counting`).

### hashPassword

```ts
import { hashPassword } from "pairz/features/password-sign-in/contract";
function hashPassword(password: string): Promise<string>
```

A new hash of a password, in our format.

### keepPerson

```ts
import { keepPerson } from "pairz/features/password-sign-in/contract";
function keepPerson(ctx: Context, person: string, given: {
  email?: string;
  name?: string;
  at?: string;
}): Promise<void>
```

Keeps what a sign-in proved about a person: their email (identity's
`person.email`, what invitations find people by; none for someone who
signs in by an identifier), the name they gave when they have none (and
never chose one: `person.rename`), and when they came (`at`, kept from
before; an import's).

### noPassword

```ts
import { noPassword } from "pairz/features/password-sign-in/contract";
function noPassword(password: string): Promise<false>
```

Takes as long as checking a password does, for someone with none: a sign-in
for an address nobody has says nothing by how quickly it's refused.

### passwordIn

```ts
import { passwordIn } from "pairz/features/password-sign-in/contract";
function passwordIn(password: string): string
```

A new password, refused when it's too short.

### readable

```ts
import { readable } from "pairz/features/password-sign-in/contract";
function readable(stored: string): boolean
```

Whether a stored hash is one this feature reads: legacy, bcrypt, or ours.

### same

```ts
import { same } from "pairz/features/password-sign-in/contract";
function same(a: Uint8Array, b: Uint8Array): boolean
```

Whether two byte strings are the same, taking as long whatever their first difference.

### sessionFor

```ts
import { sessionFor } from "pairz/features/password-sign-in/contract";
function sessionFor(ctx: Context, person: string): Promise<string>
```

A new session for a person: what a sign-in that ends signed in answers.

### stale

```ts
import { stale } from "pairz/features/password-sign-in/contract";
function stale(stored: string): boolean
```

Whether a stored hash is weaker than a new one: made again at the next sign-in.

### step

```ts
import { step } from "pairz/features/password-sign-in/contract";
function step(action: string, fields: string[], options?: StepOptions): Route
```

A step: POST only, its fields from a JSON body, who calls added (and the
host, when it says), its Action called; a session it answers set in its
cookie; a refusal said with its code.

### take

```ts
import { take } from "pairz/features/password-sign-in/contract";
function take(ctx: Context, counting: Counting, kind: Kind, whose: string, now: number): Promise<void>
```

Takes one of a counter's room in its window, or refuses (`too_many`) when there's none.

### verifyPassword

```ts
import { verifyPassword } from "pairz/features/password-sign-in/contract";
function verifyPassword(password: string, stored: string): Promise<boolean>
```

Whether a password is the one a stored hash was made from (false for one it can't read).

## `pairz/features/push`

### push

```ts
import { push } from "pairz/features/push";
import push from "pairz/features/push";
const push: Feature
```

Push notifications (Web Push): the app reaches a person on their devices
when something waits on them, the app closed or out of sight.

- **Devices** (`pushSubscription`): a person turns notifications on in
  each browser they want them in (`push.subscribe`, from a tap: browsers
  ask permission only then), and off (`push.unsubscribe`). Endpoints and
  keys are private; each person lists their own devices (`mine`), nobody
  else's, agents included.
- **The app's key** (`resources.push`, see contract.ts): a VAPID pair
  (RFC 8292), the app's own, made once and never changed once people
  subscribe. Without one, push is off and nothing is sent.
- **Sending** (`push.send`, the app's own code only): to each of a
  person's devices, encrypted for it (RFC 8291) and signed with the app's
  key (RFC 8292); a device its push service says is gone is forgotten.
- **When** (processors/): an agent asks for a person's yes, or a
  message is to them, and no tab of theirs shows the app (`push.looking`,
  which each tab says as it shows and hides).
- **The worker** (hosts/web/pwa.ts) shows what arrives, and a tap opens
  the app where the notification points, in a window already open when
  there is one.

Its web front end is `pushWeb` (web.ts): Notifications, in the person's
menu, where they turn them on for this device and see their others.

```ts
features: [...access, push, defineFeature({ name: "app", resources: {
  push: { publicKey: secrets.vapidPublic, privateKey: secrets.vapidPrivate, contact: "mailto:ops@example.com" },
} })]
```

- Everything in `pairz/features/push/contract`.

## `pairz/features/push/web`

### pushWeb

```ts
import { pushWeb } from "pairz/features/push/web";
import web from "pairz/features/push/web";
const pushWeb: Feature
```

Push notifications' web front end, for the browser: Notifications
(`/notifications`), in the person's menu, where they turn them on for this
device and off for any of theirs. Add it beside the web shell:

```ts
await web({ features: [webShell, chatWeb, pushWeb], root });
```

- Everything in `pairz/features/push/contract`.

## `pairz/features/push/contract`

### PushDevice

```ts
import type { PushDevice } from "pairz/features/push/contract";
interface PushDevice {
  id: string;
  device?: string;
  at: string;
}
```

A device with notifications on, as its person sees it (never its endpoint).

### PushNotice

```ts
import type { PushNotice } from "pairz/features/push/contract";
interface PushNotice {
  title: string;
  body?: string;
  /** A path in the app (`/chat/<thread>`); the app's start without one. */
  url?: string;
  /** Notifications with the same tag replace each other on the device: one per chat. */
  tag?: string;
}
```

A notification: its title, its words, where tapping it goes, and a tag that folds repeats.

### PushSettings

```ts
import type { PushSettings } from "pairz/features/push/contract";
type PushSettings = {
  /** The VAPID public key, base64url (its 65-byte point): what browsers subscribe with. */
  publicKey?: string;
  /** The VAPID private key, base64url (its 32-byte scalar). Without the pair, push is off. */
  privateKey?: string;
  /** How push services reach the app's people: a `mailto:` or `https://` address. */
  contact?: string;
}
```

The app's push settings (`resources.push`): its VAPID key pair (RFC 8292),
made once (`npx web-push generate-vapid-keys`, or `vapidKeys()`) and never
changed once people subscribe: every subscription is bound to the public
key, and a new pair silently ends them all. Both base64url: the public key
as its 65-byte point, the private as its 32-byte scalar. `contact` is how
the push services reach the app's people (`mailto:` or https). Without a
key, push is off: the page says so, and nothing is sent.

### vapidKeys

```ts
import { vapidKeys } from "pairz/features/push/contract";
function vapidKeys(): Promise<{ publicKey: string; privateKey: string }>
```

A new VAPID pair for an app, base64url (the public as its 65-byte point): made once, kept.

## `pairz/features/routines`

### routines

```ts
import { routines } from "pairz/features/routines";
import routines from "pairz/features/routines";
const routines: Feature
```

Routines: something done by itself in a space, several or all of them, on a
schedule or when something happens there ("every weekday at 9:00, ask @researcher for the
news on X"; "when a card is done, ask @writer for a summary").

- **A routine** (`routine`) does one thing: sends a message to an agent
  answering there (`text`, `agent`), calls a tool one of them has, with no
  agent (`tool`), or runs another routine (`routine`). It says when (every
  day, weekdays or some days at a time, every few hours, once, or a cron
  expression, each in a timezone; or on an event), and where it posts:
  always the same chat (the one it was made from, or its first run's), a
  new chat each run, to open later, named by `chatName` (`{date}`,
  `{time}`, `{run}`, `{name}`), or one chat for each document that starts
  it (`post: "card"`). Its messages say they're its.
- **On an event:** `{ kind: "event", on: "card.updated", where: {
  "doc.column": "done" } }`, the types the app names (`routineEvents`)
  and a filter on the event's data, as a Processor's. It starts in the
  first of its spaces that sees what the event is about, once, whoever
  caused it. What it says of the event's
  document is filled in (`{card.title}`, `{doc.fields.site}`), and an agent
  gets the whole document after it, marked as content. The run is the
  routine's and the event's: the same event never runs it twice.
- **Where:** once in each space on its list (`in`, spaces' `Seen`; new
  ones too, when it's for all), less those put away, a run in each, a while
  apart; a chat that several of them see gets one for all of them. Each
  costs the space it ran in. `seen.set` says where.
- **Loops stop.** Work carries every routine that led to it, however far
  it goes, and a routine never starts from its own work.
- **It runs as whoever made it,** reaching only what they reach: its timer
  (the runtime's, `routine:<id>`) is always set as its maker, whoever
  changes it, and time runs it as whoever set it. Each run calls
  `chat.send` and records the chat it posted in, when, and how it went
  (`routineRun`). A maker who can't write in a space can't send there: the
  run there fails as forbidden, and says so; who manages all its spaces may
  take it over.
- **Nobody watching:** a run's work carries the routine as its `origin`, on
  the actor (chat's lib/origin.ts), so what needs a yes can be allowed
  for this routine alone (computers do, on its page through `routinePanels`).
  Changing what it does makes a new version (`rev`): that yes ends. A tool
  it calls itself waits for a yes too, and its run goes on once it's given.
  Work an event started doesn't read its maker's Personal space.
- **Actions:** `routine.create` (those who may write in the space; for all
  of them, who runs the org),
  `routine.update`, `routine.pause` (with why, when something else does),
  `routine.resume`, `routine.delete` and `routine.run` (now, about a
  document when events start it), by its maker or who manages where it runs;
  `routine.tools`, those one may call; queries for a space's routines, a
  routine's runs, and the events that may start one.
- **From a conversation:** agents have `schedule_routine`, `list_routines`
  and `cancel_routine` where the person they work for may make routines,
  so "remind me every Monday…" works from chat, and posts back there unless
  each run should be its own chat. Its agent may title that one for what it
  found (chat's `rename_conversation`).

```ts
features: [models, chat, ...access, routines, app]
// app: resources: { routineEvents: { "card.updated": { title: "A card changes" } } }
```

- Everything in `pairz/features/routines/contract`.

## `pairz/features/routines/web`

### routinesWeb

```ts
import { routinesWeb } from "pairz/features/routines/web";
import web from "pairz/features/routines/web";
const routinesWeb: Feature
```

Routines' web front end, for the browser: a space's Routines tab
(spaces' `tabs`: each routine who it asks, when it runs next and
how its last run went; "Run now", pausing and resuming from its row; a new
one with a friendly schedule picker, or what starts it, from scratch or an
example), a
routine's page (`/routine/<id>`: what it does, its next runs, its runs
with their chats; changed in place, taken over when its maker left), the
command palette's (the web shell's `palette`), and a routine an agent made
from a conversation (chat's `toolViews` for `schedule_routine`). Add it
beside the web shell:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, routinesWeb], root });
```

- Everything in `pairz/features/routines/contract`.

## `pairz/features/routines/contract`

### Call

```ts
import type { Call } from "pairz/features/routines/contract";
type Call = {
  name: string;
  input?: Record<string, unknown>;
}
```

A tool a routine calls itself, with no agent, and what it's given.

### GivenSchedule

```ts
import type { GivenSchedule } from "pairz/features/routines/contract";
type GivenSchedule = {
  kind: Kind;
  time?: string;
  days?: number[];
  every?: number;
  at?: string;
  cron?: string;
  timezone?: string;
  on?: string | string[];
  where?: Filter;
}
```

A schedule as given: any of its fields, checked by `normalize`.

### Happened

```ts
import type { Happened } from "pairz/features/routines/contract";
type Happened = {
  seen: Seen;
  place: string;
}
```

What an event is about, for where it starts routines: who sees it, first who it's most for, and its place.

### LastRun

```ts
import type { LastRun } from "pairz/features/routines/contract";
type LastRun = {
  at: string;
  outcome: Outcome;
  thread?: string;
  error?: string;
}
```

How a run went, as a list says its routine's last.

### ListedRoutine

```ts
import type { ListedRoutine } from "pairz/features/routines/contract";
type ListedRoutine = Routine & {
  editable: boolean;
  left: boolean;
  last?: Last;
}
```

A routine as `routine.list` answers: with what the asker may do, whether it can run, and how it last went.

### Ref

```ts
import type { Ref } from "pairz/features/routines/contract";
type Ref = {
  collection: string;
  id: string;
}
```

A document, by its collection and id: what a run is about, as it's kept.

### Routine

```ts
import type { Routine } from "pairz/features/routines/contract";
type Routine = {
  _id: string;
  in: Seen;
  name: string;
  text?: string;
  agent?: string;
  tool?: Call;
  routine?: string;
  schedule: Schedule;
  post: "new" | "same" | "card";
  chatName?: string;
  thread?: string;
  paused?: string;
  pausedFor?: string;
  by: string;
  changedBy?: string;
  rev?: number;
  at: string;
  updated?: string;
  next?: string;
  since?: string;
  runs?: number;
}
```

### RoutineEvent

```ts
import type { RoutineEvent } from "pairz/features/routines/contract";
type RoutineEvent = {
  title: string;
  space?: string | ((data: Record<string, unknown>, ctx: Context) => Seen | Promise<Seen>);
  gone?(routine: Pick<Routine, "in" | "schedule">, ctx: Context): string | undefined | Promise<string | undefined>;
}
```

A `routineEvents` resource entry, by event type (`card.updated`): that this event may start
routines. `title` is how people read it ("A card changes"). `space` says which spaces it's about,
and so where it starts them: in the first of them where the routine runs, once. A shared
collection's change is about those that see its document, in its list's order; for any other,
`space` is where its data says its space (`order.in`), or works them out from its data (a card,
those that aren't only watching it). `gone`
says, as a sentence, why nothing would start a routine that answers to it now (its column was
removed), or nothing when it's all there: asked before one is made, changed or turned on again.

### RoutineFormHints

```ts
import type { RoutineFormHints } from "pairz/features/routines/contract";
type RoutineFormHints = {
  /** Where a new one is made: a space, `"*"`, or the place of what starts it (spaces' `placeOf`). */
  in: string;
  /** What starts it, which the form then doesn't ask. */
  schedule: Extract<Schedule, { kind: "event" }>;
  /** Parts of what starts it, to put in what it asks: `{ name: "Title", part: "{card.title}" }`. */
  parts?: { name: string; part: string }[];
  /** Saved; or left as it was. */
  done(routine: string): void;
  cancel(): void;
}
```

What the View `routine.form` takes (its item `{ _id }`: the routine to change; without, a new
one), where another feature says what starts it: a workflow's column, when a card enters it.

### RoutinePanel

```ts
import type { RoutinePanel } from "pairz/features/routines/contract";
type RoutinePanel = {
  view: string;
  order?: number;
}
```

A `routinePanels` resource: a View drawn on a routine's page.

### RoutineRun

```ts
import type { RoutineRun } from "pairz/features/routines/contract";
type RoutineRun = RoutineRunFields & {
  _id: string;
}
```

### Schedule

```ts
import type { Schedule } from "pairz/features/routines/contract";
type Schedule = { kind: "daily"; time: string; timezone: string } | { kind: "weekdays"; time: string; timezone: string } | { kind: "weekly"; days: number[]; time: string; timezone: string } | { kind: "hours"; every: number } | { kind: "once"; at: string; timezone: string } | { kind: "cron"; cron: string; timezone: string } | { kind: "event"; on: string[]; where?: Filter }
```

### Starts

```ts
import type { Starts } from "pairz/features/routines/contract";
type Starts = {
  type: string;
  title: string;
}
```

An event that may start a routine, as `routine.starts` answers: its type, and how it reads.

### normalize

```ts
import { normalize } from "pairz/features/routines/contract";
function normalize(given: Given, now?: number): Schedule
```

A schedule as given, checked and completed: its timezone (UTC when none
is given), its time as "09:00", its days in order, a once's time as an
instant. Throws `invalid` saying what's wrong; `now` says what's past.

### routinePath

```ts
import { routinePath } from "pairz/features/routines/contract";
function routinePath(id: string, edit?: boolean)
```

A routine's page, on the web.

## `pairz/features/skills`

### skills

```ts
import { skills } from "pairz/features/skills";
import skills from "pairz/features/skills";
const skills: Feature
```

Skills: know-how an agent reads only when it needs it. A skill is what a
SKILL.md says: a name, when it's for, then instructions, with files it
may read besides (references, templates, scripts).

- **From code**, the `skills` resource, plain objects:
  `skills: { planning: { description, instructions, files?: { "templates.md": "…" } } }`.
  The feature ships one, opt-in: `planning` (`resources: { skills: { planning } }`).
- **Made by people** (`skill`), each kept once, with a list of the spaces
  that see it: one, several, or all of them (`skill.create` takes the place
  it's for, and `seen.set` changes the list). Who manages those spaces
  makes, changes and deletes it (`skill.update`, `skill.delete`): for one
  all spaces see, the org's owners and admins. Everyone there, and their
  agents, use it; guests, one all spaces see only when it's marked for
  them. Someone from outside never reads one, nor does an agent answering
  them. A name is used once in a space.
- **What agents see:** each turn's system text lists the name and purpose
  of each skill the agent has in that conversation (the app's, and those
  everyone there sees, by name, so the prompt cache holds until one changes), and
  `read_skill { name, file? }` reads one when a task calls for it. An
  agent definition may name the skills it gets (`skills: ["planning"]`);
  without it, all of them.

Built on chat's extension points (a `context` and a tool it offers), so
chat pays nothing without it.

```ts
features: [models, chat, ...access, skills, app]
```

- Everything in `pairz/features/skills/contract`.

## `pairz/features/skills/web`

### skillsWeb

```ts
import { skillsWeb } from "pairz/features/skills/web";
import web from "pairz/features/skills/web";
const skillsWeb: Feature
```

Skills' web front end, for the browser: a space's Skills, in its Plugins (spaces'
`tabs`: its own skills and the app's, each opening its page; those
who manage it write one from a SKILL.md or field by field), a skill's
page (`/skill/<id>`: what it says, its files as tabs, changed in place
and deleted by its managers), the command palette's (the web shell's
`palette`: the tab, a skill to read, a new one, and what to do with the
one open), and an agent reading one, in a conversation (chat's
`toolViews`). Add it beside the web shell:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, skillsWeb], root });
```

- Everything in `pairz/features/skills/contract`.

## `pairz/features/skills/contract`

### SKILL_LIMITS

```ts
import { SKILL_LIMITS } from "pairz/features/skills/contract";
const SKILL_LIMITS: {
  name: number;
  description: number;
  instructions: number;
  file: number;
  path: number;
  files: number;
}
```

The longest a name, a description, instructions, a file and a path may be, and how many files.

### ShownSkill

```ts
import type { ShownSkill } from "pairz/features/skills/contract";
type ShownSkill = {
  /** Its id; the app's are `app:<name>`. */
  _id: string;
  name: string;
  description: string;
  /** Declared in code (`app`), seen by all spaces (`org`), or by some. */
  source: "app" | "org" | "space";
  /** Who sees one people made. */
  in?: Seen;
  /** How long its instructions are. */
  size: number;
  /** Its other files: each one's path and length. */
  files: { path: string; size: number }[];
  by?: string;
  at?: string;
  updated?: string;
}
```

A skill, the app's or one people made, as agents are told of it and front ends list it.

### Skill

```ts
import type { Skill } from "pairz/features/skills/contract";
type Skill = {
  /** When it's for: what agents see beside its name, to decide whether to read it. */
  description: string;
  /** What to do, in Markdown: what reading it gives them. */
  instructions: string;
  /** Files it may read besides, by path: references, templates, scripts. */
  files?: Record<string, string>;
}
```

A `skills` resource: know-how an agent reads only when it needs it.

### SkillDoc

```ts
import type { SkillDoc } from "pairz/features/skills/contract";
type SkillDoc = SkillFields & {
  _id: string;
}
```

### SkillFile

```ts
import type { SkillFile } from "pairz/features/skills/contract";
type SkillFile = SkillFileFields & {
  _id: string;
}
```

### SkillMd

```ts
import type { SkillMd } from "pairz/features/skills/contract";
type SkillMd = {
  name?: string;
  description?: string;
  instructions: string;
}
```

What a SKILL.md says.

### formatSkillMd

```ts
import { formatSkillMd } from "pairz/features/skills/contract";
function formatSkillMd(skill: Required<SkillMd>): string
```

Writes a SKILL.md: its front matter, then its instructions.

### frontMatter

```ts
import { frontMatter } from "pairz/features/skills/contract";
function frontMatter(source: string): { fields: Record<string, string>; body: string }
```

A Markdown file's front matter, each field as text (a list, as it's written: `[a, b]`), and what
follows it, whole when it has none.

### parseSkillMd

```ts
import { parseSkillMd } from "pairz/features/skills/contract";
function parseSkillMd(source: string): SkillMd
```

Reads a SKILL.md; without a front matter, it's all instructions.

### planning

```ts
import { planning } from "pairz/features/skills/contract";
const planning: Skill
```

### skillNameFrom

```ts
import { skillNameFrom } from "pairz/features/skills/contract";
function skillNameFrom(words: string): string
```

What a name for a skill would be, from any words: "Weekly report!" is `weekly-report`.

### skillPathProblem

```ts
import { skillPathProblem } from "pairz/features/skills/contract";
function skillPathProblem(path: string): string | undefined
```

What's wrong with a file's path, if anything: relative, inside the skill, plain characters.

### skillProblems

```ts
import { skillProblems } from "pairz/features/skills/contract";
function skillProblems(skill: Written): Record<string, string>
```

Everything wrong with what's written, by field (`files.2` for a file), or none.

## `pairz/features/spaces`

### spaces

```ts
import { spaces } from "pairz/features/spaces";
import spaces from "pairz/features/spaces";
const spaces: Feature
```

Spaces: who reaches what, for every collection that shares its documents.

- **Spaces** see what the org has (a document of a shared collection says which
  see it, or the one it's in: `in`), and have members: people, or other spaces, each with a role.
  A space that's a member of another draws on it. Everyone has a Personal
  space (`space.personal`); shared spaces are for working with others,
  and those who manage one rename it (`space.rename`).
- **Invitations:** people join a shared space by accepting an invitation
  to the email they sign in with (`invitation.send`, `invitation.accept`,
  `invitation.decline`); sending one never says if the address has an
  account. A request someone makes to join is granted (`request.grant`).
- **Agents work where their list says** (`in`: lib/agents.ts): one space,
  several, or all of them and new ones. Who manages every space on it
  changes it (`seen.set`); who manages one takes out, or brings in, an
  agent the app declares or all spaces have. The app's default agents work
  everywhere until someone says otherwise. Chat asks who works at a place
  through its `roster` resource (`space.roster`): only they answer there,
  the space's default responder, or the org's, first (`space.agent`).
- **Reach:** an actor reaches the spaces they're a member of, and the
  spaces those draw on, with what the roles along the path allow. An agent
  acting for someone (`actor.for`) reaches what both reach. A space with
  the public as a viewer is read by everyone: the public, and every person,
  contact and agent, member or not (it isn't listed among their spaces).
- **Until a time:** `member.set` with `until` (ISO 8601) gives a
  membership an end: past it, reach ignores it, and a timer removes it
  (`member.expire`, the system's). Set again without one, it lasts.
- **Rules** (the runtime's guard, lib/rules.ts): what the org has is read
  where a space you're in sees it, and worked on where you may write in one;
  it's made, taken away, and shown to others (`seen.set`) by who may in every
  space that sees it: what all spaces see (`*`), by who runs the org. A
  document shared on its own is reached through its own members. A query
  naming a space it reaches is sent to the store as it is.
- **Where an agent's work goes** (lib/labels.ts): it reads only what both
  its destination and its asker reach (a space and what it draws on; a
  chat shared with a contact, and what its space lets contacts read; its
  person's own Personal space, all they reach), so its answer there shows
  nobody what they couldn't see. Writing anywhere whose readers don't all
  reach that is a share: refused (`needs_approval`) until its person says
  yes. In front of a contact, trusted code goes beyond its caller only for
  an Action a contact may call: a contact can't steer an agent's tools past
  what everyone in the conversation may do (refused, it "goes beyond what
  everyone in this conversation may see"). An agent's turn is a Processor,
  so its tools run in a Processor's job: what the app's own rules do on
  their own when an event comes (moving a contact's chat to people on an
  agent's reply) is a Processor that declares a grant (`as`), acting for
  nobody, which this doesn't ask about; every other Processor runs as the
  event's actor, as the agent's tools do. An agent's messages say which
  other spaces its work read (`drew`), on the record, never a gate.
- **People by name:** each person's profile (collection `profile`: their
  name and picture, as sign-in verified them, kept as it changes), which
  anyone in the org reads; wherever an id would show, the name does
  (`nameOf`, `withNames` in the contract).
- **Where you are:** with the chat feature, agents are told the space a
  conversation is in, its members and what it draws on (`where` context),
  and each turn, the other spaces they can read for their person
  (`elsewhere` context), to look in when what they need isn't here.

- **The app's own spaces** (the `spaces` resource, by id: a name and its
  agents) are made and kept by the system when something needs them
  (`space.keep`), owned by no person; people neither rename them nor take
  their agents out.
- **The org's people** (`org.*`): everyone in the org has a role there
  (owner, admin, finance, member, guest; see lib/reach.ts), and nobody
  is in it until they're let in. With the directory, an org's maker owns
  it. An app serving one org names its people in the `orgPeople` resource,
  by id or the email they sign in with, each with the role they join with
  (`{ "ana@example.com": "owner" }`): they're let in as they're made or
  sign in, and keep a role they have (`org.role` changes it).

Collections opt in through the `shared` resource:

```ts
resources: { shared: { note: { list: true } } }  // who sees each: `in`, a list of spaces
resources: { shared: { comment: { part: "note" } } }  // part of one: goes with it
resources: { shared: { desk: {} } }  // each in one space: `in`, a space's id
resources: { roles: { commenter: ["read"] } }  // more roles, as verbs
```

- Everything in `pairz/features/spaces/contract`.

## `pairz/features/spaces/web`

### Glance

```ts
import { Glance } from "pairz/features/spaces/web";
function Glance({ title, icon, count, href, items }: {
  title: string;
  icon?: IconName;
  /** How many there are in all. */
  count?: number;
  /** Where they all are. */
  href?: string;
  /** A few of them. */
  items: Glanced[];
}): ReactNode
```

### Glanced

```ts
import type { Glanced } from "pairz/features/spaces/web";
type Glanced = {
  key: string;
  label: ReactNode;
  detail?: ReactNode;
  href?: string;
}
```

One of what a glance shows: its name, and what there is to say of it.

### Guests

```ts
import type { Guests } from "pairz/features/spaces/web";
type Guests = boolean | string
```

What's said of guests: whether it may be opened to them (false: never), and what that means.

### SeenBy

```ts
import { SeenBy } from "pairz/features/spaces/web";
function SeenBy({ ctx, on, id, name, value, about, guests, told, always }: {
  ctx: ViewContext<ReactNode>;
  on: string;
  id: string;
  name: string;
  value: Seen;
  /** What else opening it to more shows them (`12 messages and 3 files`): asked as someone adds to who sees it. */
  about?: (list: Seen) => Promise<ReactNode>;
  /** Whether guests may see it under all spaces: false for what never goes to them, or what it means, in words. */
  guests?: Guests;
  /** Spaces they're told the names of, though they're not in them (as `SeenTag`'s). */
  told?: Told;
  /** Shown though the org has one space: where it's all there is to say (an agent's page). */
  always?: boolean;
}): ReactNode
```

A button that says who sees something and changes it (`seen.set`): `on` its collection, `id`
itself, `name` as people call it. To whoever may change nothing of it, the words alone; in an
org with one space to show it to, nothing.

### SeenNew

```ts
import { SeenNew } from "pairz/features/spaces/web";
function SeenNew({ title, name, value, placeholder, optional, longest, make, onClose, ...picking }: Picking & {
  title: string;
  /** What the name is, as it's asked for ("Title"). */
  name?: string;
  /** The name it starts from. */
  value?: string;
  placeholder?: string;
  /** Whether it may be made without a name. */
  optional?: boolean;
  /** The longest a name may be. */
  longest: number;
  make(name: string, list: Seen): Promise<unknown>;
  onClose(): void;
}): ReactNode
```

Making something on the org's page that starts from its name alone (a document, a channel): a
dialog with the name and who sees it, then `make`, which goes to it.

### SeenPick

```ts
import { SeenPick } from "pairz/features/spaces/web";
function SeenPick({ ctx, on, value, onChange, guests, which, start, label, note }: Picking & {
  value?: Seen;
  label?: ReactNode;
  note?: ReactNode;
  onChange(list: Seen | undefined): void;
}): ReactNode
```

The same choices as `SeenBy`'s, for something being made where no space says whom it's for (on
the org's page): `value` is the list chosen so far, and `onChange` hears each choice, undefined
while it names nobody. Given none, it starts from all spaces for who runs the org, else the only
space that could see it, and says so at once. With one space to be for, that's whom it's for, and
nothing is asked.

### SeenTag

```ts
import { SeenTag } from "pairz/features/spaces/web";
function SeenTag({ value, here, told }: {
  value: Seen;
  here?: string;
  told?: Told;
}): ReactNode
```

What a list row says of who sees it, from a page at `here` (a space's id, or `"*"`, the org):
nothing when it's that space alone. A space the reader can't see is counted, never named, but
for those the page tells them of (`told`: a workflow's spaces, to who sees its every card).

### placeName

```ts
import { placeName } from "pairz/features/spaces/web";
function placeName(space: Pick<Space, "name" | "kind" | "owner">, viewer?: string, names?: Record<string, string>): string
```

What a space is called where it shows: yours is "Personal"; someone
else's (which an org's owners and admins reach), theirs: "Bob's Personal"
(by name: `names`, as `namesIn` gives them).

### spacesWeb

```ts
import { spacesWeb } from "pairz/features/spaces/web";
import web from "pairz/features/spaces/web";
const spacesWeb: Feature
```

Spaces' web front end. In the sidebar, the org, then the spaces you reach,
as a tree: each a link to its page, with what other front ends show under it
once unfolded (`spaceSidebar`: its latest chats), making a new one, and those
archived, apart and folded; over it, invitations to you, to join or
decline (and on home, through chat's `home` resource). A space's page
(`/space/<id>`): its header, then the tabs front ends add (`tabs`),
of which this one adds Members (who's in it, by kind: people, agents as
chat shows them, spaces; inviting, and the invitations waiting; requests
to join) and Settings (its name, its default responder,
archiving it, leaving it). Adding to a space is one surface
(`space.invite`): People, then the kinds other front ends add
(`spaceInvite`: team's Agents). And the side panel beside a chat (the
web shell's `panel`): the chat's space, its tabs compact. A message
refused for naming agents that don't answer in its space (chat's
`refusals`, `not_here`): who, and adding them there to send it.

In the command palette (the web shell's `palette`): spaces to go to, what
to do with the one you're in, a new one, and invitations; and the space
picker every "Move to…" opens (`space.pick`, a step's View). The resource
kinds are in contract.ts. Add it beside the web shell.

The org's page (`/org`) is the same page, of the whole org: its Overview
(its spaces, and what front ends show at a glance, `overview`), the tabs
they give the org, Members (its people and their roles; for its owners and
admins, inviting by email, the invitations waiting, changing roles and
taking someone out, handing over the spaces only they managed) and Settings
(About: its name, renamed by its owners; your role; what its owners and
admins can see). In an app that serves one org, the org is the app. Its
guests, who work only in the spaces they're invited to, have no page for
it. Owners and admins reach every space: the sidebar lists the ones they're
in, and the Overview all of them.

On the rail, the sidebar folded (the web shell's), the org and the spaces in
use are a face each (`spaces.rail`), and invitations one mark (`invitations.rail`).

### useAlone

```ts
import { useAlone } from "pairz/features/spaces/web";
function useAlone(list: Seen): boolean
```

The same, for what's around a control (its heading, its field): until it's known, so it is.

- Everything in `pairz/features/spaces/contract`.

## `pairz/features/spaces/terminal`

### spacesTerminal

```ts
import { spacesTerminal } from "pairz/features/spaces/terminal";
import terminal from "pairz/features/spaces/terminal";
const spacesTerminal: Feature
```

Spaces' terminal front end: how spaces look there, and its commands for spaces, members, agents,
invitations and requests to join (`/spaces`, `/space`, `/work`, `/invite`, `/remove`, `/agents`,
`/agent`, `/default`, `/invitations`, `/accept`, `/decline`, `/requests`, `/grant`, `/deny`).
Add it beside `spaces` where the terminal draws.

- Everything in `pairz/features/spaces/contract`.

## `pairz/features/spaces/contract`

### ALL

```ts
import { ALL } from "pairz/features/spaces/contract";
const ALL: "*"
```

All spaces, and new ones. (The org itself has the same name among memberships: `ORG`.)

### Around

```ts
import type { Around } from "pairz/features/spaces/contract";
type Around = {
  places: Place[];
  all: boolean;
}
```

The spaces someone is in, and whether they say what all spaces see (`all`: they run the org).

### Beyond

```ts
import type { Beyond } from "pairz/features/spaces/contract";
type Beyond = {
  /** Where it shows: a space, all (`*`), a conversation (`thread:<id>`), or spaces, a blank between. */
  to: string;
  /** As people say it: "Launch", "Bob's Personal space"; a contact's chat, its contacts' names. */
  named: string;
  /** How many would see it: a space's people; a conversation's contacts. */
  people: number;
  /** It goes to contacts: a conversation shared with someone outside the org. */
  contacts?: true;
}
```

Somewhere a write would show that not everyone reaches all its work may read.

### Clash

```ts
import type { Clash } from "pairz/features/spaces/contract";
type Clash<T> = {
  others: T[];
  all: boolean;
  spaces: string[];
}
```

Where there'd be two: the others, whether all spaces would have both, and by name those that would.

### Counted

```ts
import type { Counted } from "pairz/features/spaces/contract";
type Counted = {
  space: string;
  people: number;
  agents: number;
}
```

How many people and agents a space has, as `counts` answers.

### DeclaredSpace

```ts
import type { DeclaredSpace } from "pairz/features/spaces/contract";
type DeclaredSpace = {
  name: string;
  agents?: string[];
}
```

A declared space: its name, and the agents working there (the first is its default responder).

### DirectoryPort

```ts
import type { DirectoryPort } from "pairz/features/spaces/contract";
type DirectoryPort = {
  invite(invite: { email: string; role: string; by: string; from?: string }): Promise<void>;
  invites(): Promise<{ id: string; email: string; role: string; at: string }[]>;
  cancel(email: string): Promise<void>;
  leave(person: string): Promise<void>;
  rename(name: string): Promise<void>;
}
```

The `directory` resource, which a host serving many orgs gives each org:
how the org reaches the directory, for what only it holds.

### Everyone

```ts
import type { Everyone } from "pairz/features/spaces/contract";
type Everyone = {
  people: Someone[];
  runs: boolean;
  owns: boolean;
}
```

Everyone asked about, and what of them is the asker's to change: who runs the org, and owns it.

### GUESTS

```ts
import { GUESTS } from "pairz/features/spaces/contract";
const GUESTS: "*guests"
```

Guests too, of what all spaces see.

### Invitation

```ts
import type { Invitation } from "pairz/features/spaces/contract";
type Invitation = InvitationFields & {
  _id: string;
}
```

### Member

```ts
import type { Member } from "pairz/features/spaces/contract";
type Member = MemberFields & {
  _id: string;
}
```

### NamesResource

```ts
import type { NamesResource } from "pairz/features/spaces/contract";
type NamesResource = Record<string, NamesSource>
```

The `names` resource: where names are, by source: people's (the spaces
feature's profiles, `{ collection }`), and other kinds of actors whose ids
start with a prefix (contacts: `{ collection: "contact", prefix: "contact:" }`),
each read through its collection's `names` query (`{ ids }` → names by id,
as the asker may read them). An app without it shows ids as they are.

### NamesSource

```ts
import type { NamesSource } from "pairz/features/spaces/contract";
type NamesSource = {
  collection: string;
  prefix?: string;
}
```

### ORG

```ts
import { ORG } from "pairz/features/spaces/contract";
const ORG: "*"
```

The org itself, where people's org roles are kept, as memberships of it:
`{ space: "*", member: "person:ana", role: "admin" }`. Owners and admins
reach everything in the org, Personal spaces too (they manage what people
leave behind); members read who's in it, and so does finance, a member
who also sees what the whole org used (`seesOrgUsage`); guests reach only
the spaces they were let into. Platform staff (an actor marked `staff`)
reach it all.

### ORG_ROLES

```ts
import { ORG_ROLES } from "pairz/features/spaces/contract";
const ORG_ROLES: ("owner" | "admin" | "finance" | "member" | "guest")[]
```

Values: `owner`, `admin`, `finance`, `member`, `guest`.

### OUT

```ts
import { OUT } from "pairz/features/spaces/contract";
const OUT: "-"
```

Someone is left out of what all spaces see: each, as `-hr`, comes after.

### OrgRole

```ts
import type { OrgRole } from "pairz/features/spaces/contract";
type OrgRole = typeof ORG_ROLES[number]
```

### Outside

```ts
import type { Outside } from "pairz/features/spaces/contract";
type Outside = {
  integrations: string[];
}
```

What's let of an outside agent's work: the integrations it may use, by their ids.

### Overview

```ts
import type { Overview } from "pairz/features/spaces/contract";
type Overview = {
  view: string;
  order?: number;
}
```

An `overview` resource: what a front end shows at a glance on the org's first tab (see above).

### PERSONAL

```ts
import { PERSONAL } from "pairz/features/spaces/contract";
const PERSONAL: "personal"
```

A Personal space is its person's alone: their keys join it, agents work
there for them, and nobody else does. Working with others is what
shared spaces are for.

### PROFILE

```ts
import { PROFILE } from "pairz/features/spaces/contract";
const PROFILE: "profile"
```

The collection people's profiles are in, by their id.

### PUBLIC

```ts
import { PUBLIC } from "pairz/features/spaces/contract";
const PUBLIC: "public"
```

The public, as a member (`public`): whoever calls a public interface
without being anyone. A space lets them read it by having them as a
viewer; they reach nothing more. Everyone else reads it too.

### PageTab

```ts
import type { PageTab } from "pairz/features/spaces/contract";
type PageTab = {
  title: string;
  /** The View it shows: item `{ _id }` (the space, or `*`, the org), hints `{ in, mode: "page" | "panel", item? }`, and on the org's page `{ org, role, staff }`. `item` is one of its own things it opens in its place (a computer, an integration), by the id it gave `ItemLink` or `useItems().open` (`pairz/web`): it shows that one, and the address says so; the page draws Back to its list above it. None: a tab only of its sections, which opens its first. */
  view?: string;
  icon?: IconName;
  /** Among its tabs, or among its tab's sections: lowest first. */
  order?: number;
  /** Only the org's page (`org`), or only a space's (`space`); both unless said. */
  for?: "org" | "space";
  /** On the org's page, the org roles it's shown to (`owner`, `admin`…): every one unless said. Platform staff see them all. */
  roles?: string[];
  /** On the org's page, an Action that says whether this org has it at all (`{}` → true), asked once as the page opens; what it says no to shows to nobody, staff included. */
  when?: string;
  /** It lists things by who sees them: on the org's page, a choice of a space shows over it, and its View gets the one chosen as the hint `space` (`seenIn(space)`; none chosen: `{ in: seenIn("*") }`). */
  bySpace?: boolean;
  /** It lists what the org's spaces have: on the org's page, it's there once there are several. In an org of one, that space's page has it (an address that names it opens it all the same). */
  several?: boolean;
  /** A section of this tab (its key), listed in its menu rather than among the tabs. */
  under?: string;
  /** Among its tab's sections, the heading it's listed under ("Channels"). */
  group?: string;
  /** A tab with sections: its own View's name among them ("General"; its title otherwise). */
  own?: string;
  /** A tab with sections: a menu beside them (`side`, as settings) or tabs above (`top`). */
  menu?: "side" | "top";
  /** The key of a tab this one took over from, that's gone, or several: addresses with one open this. */
  was?: string | string[];
}
```

A `tabs` resource: a tab on a space's page (and in its side panel), on the
org's, or both, or, `under` another tab, one of that tab's sections.

### Place

```ts
import type { Place } from "pairz/features/spaces/contract";
type Place = {
  _id: string;
  name: string;
  kind: string;
  owner?: string;
  archived?: string;
  can?: string[];
}
```

A space as its reader reaches it (`space.reached`): what it is, and what they may do there.

### Profile

```ts
import type { Profile } from "pairz/features/spaces/contract";
type Profile = ProfileFields & {
  _id: string;
}
```

### ROLES

```ts
import { ROLES } from "pairz/features/spaces/contract";
const ROLES: Record<string, Verb[]>
```

Roles by name, each a list of verbs: the `roles` resource, these by default.

### Reach

```ts
import type { Reach } from "pairz/features/spaces/contract";
type Reach = Map<string, Reached>
```

Each space reached, with what may be done there; documents shared on their
own say their collection (`on`) and the space they live in (`home`).

### Reached

```ts
import type { Reached } from "pairz/features/spaces/contract";
type Reached = Space & {
  can: Verb[];
}
```

A space as `space.reached` answers: with what the asker may do there.

### Request

```ts
import type { Request } from "pairz/features/spaces/contract";
type Request = RequestFields & {
  _id: string;
}
```

### Seen

```ts
import type { Seen } from "pairz/features/spaces/contract";
type Seen = string[]
```

Who sees something: spaces, and the marks below.

### Shared

```ts
import type { Shared } from "pairz/features/spaces/contract";
type Shared = Record<string, { list?: boolean; field?: string; part?: string; write?: Verb; whole?: boolean; own?: string; seen?: string; works?: boolean; drew?: boolean; contact?: Filter }>
```

The `shared` resource: what lives in spaces, by collection, and what its rules go by.

### Space

```ts
import type { Space } from "pairz/features/spaces/contract";
type Space = SpaceFields & {
  _id: string;
}
```

### SpaceAgents

```ts
import type { SpaceAgents } from "pairz/features/spaces/contract";
type SpaceAgents = {
  view?: string;
  row?: string;
  order?: number;
}
```

A `spaceAgents` resource: what a front end adds to a space's agents: a View
above them (item `{ _id }`, the space) and one on each agent's row (item
`{ _id }`, the agent), with hints `{ in, manage, mode: "page" | "panel" }`.

### SpaceInvite

```ts
import type { SpaceInvite } from "pairz/features/spaces/contract";
type SpaceInvite = {
  title: string;
  /** The View it shows: item `{ _id }`, hints `{ in }`. */
  view: string;
  order?: number;
  /** Whether it's added to a Personal space too. */
  personal?: boolean;
}
```

A `spaceInvite` resource: a kind of member added to a space, a tab of its invite surface.

### SpaceMembers

```ts
import type { SpaceMembers } from "pairz/features/spaces/contract";
type SpaceMembers = {
  view: string;
  order?: number;
}
```

A `spaceMembers` resource: a section of a space's Members tab, below its
agents (item `{ _id }`, the space; hints `{ in, manage, mode }`), for
members of a kind the spaces feature doesn't show (`key:<id>`).

### SpaceSidebar

```ts
import type { SpaceSidebar } from "pairz/features/spaces/contract";
type SpaceSidebar = {
  view: string;
  /** What it shows, as the fold says it: "Show Launch's chats". */
  title?: string;
  order?: number;
  /** Only under a space (`space`), or only under the org (`org`); both unless said. */
  for?: "org" | "space";
}
```

A `spaceSidebar` resource: a View under a place in the sidebar, item `{ _id }`, hints `{ in, path }`.

### SpaceStart

```ts
import type { SpaceStart } from "pairz/features/spaces/contract";
type SpaceStart = {
  view: string;
  order?: number;
}
```

A `spaceStarts` resource: what a new space is offered after its name, item `{ _id }`, hints `{ in, done }`.

### Verb

```ts
import type { Verb } from "pairz/features/spaces/contract";
type Verb = "read" | "write" | "manage"
```

### WentBack

```ts
import type { WentBack } from "pairz/features/spaces/contract";
type WentBack = {
  /** How many documents each reshape put back, by its name. */
  documents: Record<string, number>;
  /** How many agents' memberships it made. */
  seats: number;
  /** What fewer see now: who did, and the one place it's in. */
  narrowed: { collection: string; _id: string; was: Seen; now: string }[];
}
```

What going back changed.

### allSee

```ts
import { allSee } from "pairz/features/spaces/contract";
function allSee(list: Seen, its: Seen): boolean
```

Whether every space on `list` sees what has `its`. Where all spaces are on it, all must: one
person's Personal space left out doesn't take it from them.

### aroundOf

```ts
import { aroundOf } from "pairz/features/spaces/contract";
function aroundOf({ db }: Pick<ViewContext, "db">): Around | undefined
```

Those of whoever a View is drawn for; undefined while it's read.

### audience

```ts
import { audience } from "pairz/features/spaces/contract";
function audience(ctx: Context, to: string): Promise<Beyond>
```

Who'd see what's written to `to` (a space, or a conversation:
`thread:<id>`): where it shows, as people say it, and how many would see
it there (a space's people; a conversation shared with contacts, its
contacts). For asking someone about a share. Read as the system.

### backTo

```ts
import { backTo } from "pairz/features/spaces/contract";
function backTo(list: Seen, asked: unknown, places: Place[]): string | undefined
```

Where the page of something with this list goes back to: where its reader came from (`asked`),
when it's seen there; else a space of theirs on the list, or the org, when all spaces see it.

### beyond

```ts
import { beyond } from "pairz/features/spaces/contract";
function beyond(ctx: Context, to: string | Seen): Promise<Beyond | undefined>
```

Whether what the caller's work writes to `to` (a space, or a
conversation: `thread:<id>`) would show it to someone who can't see all
that work may read (its bound, reach.ts): where it would show, as people
say it, and how many would see it there. Undefined when everyone there
could, or the caller's work isn't narrowed (a person's own, the
system's). Code that writes somewhere for an agent's work itself (an
answer handed back) asks here first, as the rules do of the work's own
writes. Read as the system: deciding it reads what the caller may not.

### clashOf

```ts
import { clashOf } from "pairz/features/spaces/contract";
function clashOf<T extends { in: Seen }>({ db }: Pick<ReadContext, "db">, list: Seen, others: T[], both?): Promise<Clash<T> | undefined>
```

Which of `others` a space on `list` has already; undefined, none. `both` says which spaces have
what two lists say, for what isn't had everywhere it's seen.

### goBack

```ts
import { goBack } from "pairz/features/spaces/contract";
function goBack(store: Store, features: Features): Promise<WentBack>
```

Makes a store this release opened what rc.134 reads again, with the features
the app opens it with; the app is stopped, and the store the caller's to
close. Nothing, for a store this release never opened.

### idsIn

```ts
import { idsIn } from "pairz/features/spaces/contract";
function idsIn(text: string): string[]
```

The ids of people a text may name (sign-in methods' ids: `google:1139…`, `email:ana@…`).

### inBoth

```ts
import { inBoth } from "pairz/features/spaces/contract";
function inBoth(a: Seen, b: Seen): string[]
```

The spaces of `a` that see `b` too; `*`, when all see both. None: no space sees both.

### inEither

```ts
import { inEither } from "pairz/features/spaces/contract";
function inEither(a: Seen, b: Seen): Seen
```

Who sees what has one of these lists, or the other.

### isIn

```ts
import { isIn } from "pairz/features/spaces/contract";
function isIn(place: string): string | Filter
```

The same, of what's in one space alone (a desk, a message's place), as a condition on that.

### isPersonal

```ts
import { isPersonal } from "pairz/features/spaces/contract";
function isPersonal(one: string): boolean
```

Whether a space's id, or the mark that leaves it out, is a Personal space's (`personal:ana`,
`space.personal`; no other space's has a `:`): one person's own, so leaving it out leaves
nobody else without.

### joining

```ts
import { joining } from "pairz/features/spaces/contract";
function joining(list: Seen, space: string): Seen
```

A list with `space` on it: named, or no longer left out of what all spaces see.

### leaving

```ts
import { leaving } from "pairz/features/spaces/contract";
function leaving(list: Seen, space: string): Seen
```

A list without `space`: no longer named, and left out of what all spaces see. None left: empty.

### listFor

```ts
import { listFor } from "pairz/features/spaces/contract";
function listFor(ctx: Context, given: string | readonly string[]): Promise<Seen>
```

Who sees something being made, as its maker says it: at a place, whoever sees what's there
(`listOf`); or the spaces they chose, checked (`listGiven`). Whether it's theirs to make is
`mustMake`'s, and the rules'.

### listGiven

```ts
import { listGiven } from "pairz/features/spaces/contract";
function listGiven(system: Context, given: readonly string[], works?: boolean): Promise<Seen>
```

Who sees something, as an Action is given it, checked: spaces that are there, one Personal space
alone, or all of them. An agent `works` for someone in their Personal space, so others may be on
its list too; anything else there is its person's alone. Read as the system.

### listOf

```ts
import { listOf } from "pairz/features/spaces/contract";
function listOf(place: string, ctx: Pick<ReadContext, "db" | "resources">): Promise<Seen>
```

Who sees what's at a place: itself, when it's a space or a mark; a thing's own list. None: it's gone.

### listedFor

```ts
import { listedFor } from "pairz/features/spaces/contract";
function listedFor(ctx: Pick<ReadContext, "resources">, agent: string, said?: Seen): Seen
```

An agent's list: what its document says, else as the app has it while nobody said otherwise
(its default agents everywhere, the rest nowhere); and the app's own spaces that have it.

### listing

```ts
import { listing } from "pairz/features/spaces/contract";
function listing(collection: string, field?: string): Reshape
```

A collection that said the one space it was in, up to rc.134, made to keep a list (`reshapes`);
and back, each where its list says first.

### makesAt

```ts
import { makesAt } from "pairz/features/spaces/contract";
function makesAt({ places, all }: Around, place: string, verb?: Verb): boolean
```

Whether they may make something on a place's page: a space's, where they may there; the org's
(`*`), where they may in some space, as it's made for those they say (`SeenPick`).

### may

```ts
import { may } from "pairz/features/spaces/contract";
function may(ctx: Context, verb: Verb, at: string | Seen): Promise<boolean>
```

Whether the caller may, of what has this list, or at this place.

### mayIn

```ts
import { mayIn } from "pairz/features/spaces/contract";
function mayIn(place: Place | undefined, verb: Verb): boolean
```

Whether its reader may do something in a space that's in use.

### memberKey

```ts
import { memberKey } from "pairz/features/spaces/contract";
function memberKey(actor: {
  kind: string;
  id: string;
  key?: unknown;
}): string
```

How an actor appears as a member: `person:ana`; a key of hers, `key:<id>`; the public.

### must

```ts
import { must } from "pairz/features/spaces/contract";
function must(ctx: Context, verb: Verb, at: string | Seen, message?: string): Promise<void>
```

Throws `forbidden`, with `message`, unless the caller may.

### mustAsk

```ts
import { mustAsk } from "pairz/features/spaces/contract";
function mustAsk(ctx: Context, to: Seen, says: string): Promise<void>
```

The same, of what shows more than what's said where the work is (other spaces' things: every card
of a workflow): whom it's for is asked wherever it's done.

### mustCover

```ts
import { mustCover } from "pairz/features/spaces/contract";
function mustCover(ctx: Context, to: string | Seen, says: string): Promise<void>
```

Refuses what the caller's work would change at `to` (`needs_approval`, which its turn asks its
person about, showing `says`) when that goes `beyond` its bound and they haven't said yes to
there. For an Action that changes what's there already: the rules ask of what's new by
themselves, not of an update.

### mustCoverChange

```ts
import { mustCoverChange } from "pairz/features/spaces/contract";
function mustCoverChange(ctx: Context, list: Seen, says: string): Promise<void>
```

The same, of a change to what has this list already: one that names where the work is asks
nothing, as a person chose who sees it.

### mustMake

```ts
import { mustMake } from "pairz/features/spaces/contract";
function mustMake(ctx: Context, list: Seen, says: string): Promise<void>
```

Refuses, in words for whoever called, making something with this list where the caller may not:
what all spaces see is for who runs the org to make, and what several see, for who may write in
each. Work that would show it to more people than are where it is asks its person first
(`needs_approval`, showing `says`).

### mustOwnOr

```ts
import { mustOwnOr } from "pairz/features/spaces/contract";
function mustOwnOr(ctx: Context, owner: string, verb: Verb, space: string, message: string): Promise<void>
```

Throws `forbidden`, with `message`, unless it's the caller's own (`owner`), or the caller may.

### nameOf

```ts
import { nameOf } from "pairz/features/spaces/contract";
function nameOf(id: string, names?: Record<string, string>): string
```

How someone shows: their name from their profile; else their id when it
reads as one (`ana`), but never a sign-in method's id (`google:1139…`),
which says nothing: "someone".

### namesFor

```ts
import { namesFor } from "pairz/features/spaces/contract";
function namesFor(ctx: {
  resources: Record<string, unknown>;
  db: Db;
}, ids: string[]): Promise<Record<string, string>>
```

Names by id, in an Action, a Processor or a tool.

### namesIn

```ts
import { namesIn } from "pairz/features/spaces/contract";
function namesIn(ctx: {
  resources: Record<string, unknown>;
  db: Db;
}, ids: string[]): Record<string, string>
```

Names by id, in a View (in a page too: its reads answer at once, or once they're in).

### namesOf

```ts
import { namesOf } from "pairz/features/spaces/contract";
function namesOf(profiles: { _id: string; name?: string }[]): Record<string, string>
```

Profiles as names by id. Two people of one name among them stay apart:
each says the end of their id too ("Ana (2762)"), so a name read in a
prompt still says who.

### only

```ts
import { only } from "pairz/features/spaces/contract";
function only(list: Seen): string | undefined
```

The one space a list names, when that's all it says.

### orgRoleOf

```ts
import { orgRoleOf } from "pairz/features/spaces/contract";
function orgRoleOf(actor: Actor, ctx: ReadContext): Promise<OrgRole | undefined>
```

Someone's role in the org, if they have one: never a key's.

### outOf

```ts
import { outOf } from "pairz/features/spaces/contract";
function outOf(list: Seen): string[]
```

The spaces a list leaves out of all of them.

### outsideOf

```ts
import { outsideOf } from "pairz/features/spaces/contract";
function outsideOf(actor: Actor | undefined): Outside | undefined
```

What an actor's work is held to, when an agent from outside is behind it:
the actor itself, whom it works for (as chat keeps them between turns), or
who works on their behalf.

### personalOf

```ts
import { personalOf } from "pairz/features/spaces/contract";
function personalOf(person: string): string
```

A person's Personal space, by its id: there from when it's first asked for (`space.personal`).

### picturesIn

```ts
import { picturesIn } from "pairz/features/spaces/contract";
function picturesIn(ctx: {
  resources: Record<string, unknown>;
  db: Db;
}, ids: string[]): Record<string, string>
```

Pictures by id, in a View: a face beside a name, for the people who have one.

### placeOf

```ts
import { placeOf } from "pairz/features/spaces/contract";
function placeOf(on: string, doc: {
  _id: string;
  in: Seen;
}): string
```

Where what's part of a thing is, and work in it: what its list says, when that's one thing;
else the thing itself.

### placePath

```ts
import { placePath } from "pairz/features/spaces/contract";
function placePath(place: string, tab?: string, chose?: boolean): string
```

A place's page (a space's id, or `*`, the org), at a tab: a section's key opens its tab there.
With `chose`, the address says the tab's own View was chosen, not just its tab opened: a phone
shows a tab's menu of sections until one is.

### placesOf

```ts
import { placesOf } from "pairz/features/spaces/contract";
function placesOf(ctx: Reads, agent: string): Promise<Seen>
```

Where an agent works, by its list (none: nowhere). `ctx` reads as the system.

### present

```ts
import { present } from "pairz/features/spaces/contract";
function present(ctx: Context, space: string): Promise<boolean>
```

Whether the caller is in `space` at all: they reach it, or a document in it
on its own (a contact, its chat there). What's said to anyone there (who
answers in it) is said to them too.

### reachOf

```ts
import { reachOf } from "pairz/features/spaces/contract";
function reachOf(actor: Actor, ctx: ReadContext): Promise<Reach>
```

What `actor` reaches; an agent acting for someone (`for`), what both
reach; a key, what it and its person both reach; either, somewhere
(`in`), only there and what it draws on. Kept (see the module's header):
never change what it answers.

### rightsTo

```ts
import { rightsTo } from "pairz/features/spaces/contract";
function rightsTo(ctx: ReadContext, list: Seen, verb?: Verb): Promise<{ write: boolean; whole: boolean }>
```

What the asker may do with what has this list, for a page to offer: work on it (`write`), and,
as who may in every space on it, take it away or say who sees it (`whole`).

### runsOrg

```ts
import { runsOrg } from "pairz/features/spaces/contract";
function runsOrg(role?: string | null): boolean
```

Whether an org role runs the org.

### seenIn

```ts
import { seenIn } from "pairz/features/spaces/contract";
function seenIn(place: string): Filter
```

What's seen at a place, as a condition on a list: in a space, its own and what all spaces see
unless it's left out; for the org (`"*"`), or where several spaces see it, all its reader (or
the work there) sees, but what's kept in Personal spaces.

### sees

```ts
import { sees } from "pairz/features/spaces/contract";
function sees(list: Seen, space: string): boolean
```

Whether a space sees what has this list: it's named, or all are and it isn't left out.

### seesOrgUsage

```ts
import { seesOrgUsage } from "pairz/features/spaces/contract";
function seesOrgUsage(role?: string | null): boolean
```

Whether an org role sees what the whole org used: who runs it, and finance.

### sharedWith

```ts
import { sharedWith } from "pairz/features/spaces/contract";
function sharedWith(key: string, ctx: ReadContext): Promise<string[]>
```

Who a document is shared with on its own (`thread:t1`): contacts in a chat, say.

### spaceAt

```ts
import { spaceAt } from "pairz/features/spaces/contract";
function spaceAt(place?: string): string | undefined
```

The space a place is, when it's one: not what all spaces see, nor a thing several do.

### spacesOn

```ts
import { spacesOn } from "pairz/features/spaces/contract";
function spacesOn(list: Seen): string[]
```

The spaces a list names: not its marks.

### tabOf

```ts
import { tabOf } from "pairz/features/spaces/contract";
function tabOf(item: {
  _id?: string;
}, { hints }: Pick<ViewContext, "hints">): { place: string; from: string }
```

What a place's tab is of: the page it's on (`place`: a space's, or `*`, the org's), and whose
things it lists (`from`): that place's, or a space's, picked on the org's page.

### thingAt

```ts
import { thingAt } from "pairz/features/spaces/contract";
function thingAt(place: string): { on: string; id: string } | undefined
```

The thing a place is, by its collection and id, when it's one (`thread:t1`).

### tidy

```ts
import { tidy } from "pairz/features/spaces/contract";
function tidy(list: readonly string[]): Seen | undefined
```

A list as it's kept: each once, marks that say nothing gone. Undefined: it isn't one.

### usedIn

```ts
import { usedIn } from "pairz/features/spaces/contract";
function usedIn(list: Seen): Filter
```

What's used where something with this list is (its skills, its apps), as a filter: what every
space on it sees, whoever is asking there. Guests aside: what's used isn't told.

### verbsAt

```ts
import { verbsAt } from "pairz/features/spaces/contract";
function verbsAt(ctx: Context, at: string | Seen): Promise<ReadonlySet<Verb>>
```

What the caller may do with what has this list, or at this place (`ctx.in`, a space, `thread:t1`).

### verbsOn

```ts
import { verbsOn } from "pairz/features/spaces/contract";
function verbsOn(list: Seen, reach: Reach): Set<Verb>
```

What they may do with what has this list.

### withNames

```ts
import { withNames } from "pairz/features/spaces/contract";
function withNames(text: string, names: Record<string, string>): string
```

Text with people's ids in place of their names (something written before
names were known: an agent's note "google:1139…'s computer…"), each id
given its name. Only whole ids: never part of a word.

### within

```ts
import { within } from "pairz/features/spaces/contract";
function within(to: Seen, from: Seen): boolean
```

Whether everyone who sees what has the list `to` also sees what has the list `from`: work in a
channel several spaces see drew only on what they all do.

### without

```ts
import { without } from "pairz/features/spaces/contract";
function without(space: string): string
```

How a list says `space` is left out.

## `pairz/features/terminal`

### terminal

```ts
import { terminal } from "pairz/features/terminal";
import terminal from "pairz/features/terminal";
const terminal: Feature
```

The terminal feature: a command line's data, built from the same primitives
as everything else, which every process has: where each person is
(`shell`), what their commands printed (`output`, kept in memory), and the
Actions that change them (`shell.set`, `shell.print`). Its front end, for
the process that draws, is the terminal-shell feature (the `shell` View); the host that
draws it with Ink is `hosts/terminal`. Features bring their own terminal
front ends the same way (chat's, memory's, usage's `terminal.ts`).

- Everything in `pairz/features/terminal/contract`.

## `pairz/features/terminal/contract`

### Command

```ts
import type { Command } from "pairz/features/terminal/contract";
type Command = {
  description: string;
  /** What follows the command: `"<n>"`, `"[agent]"`. */
  usage?: string;
  /** A key that runs it too, even while a line runs: `"escape"`. */
  key?: "escape";
  run(args: string, term: Terminal): unknown;
}
```

### Commands

```ts
import type { Commands } from "pairz/features/terminal/contract";
type Commands = Record<string, Command>
```

The `commands` resource: slash commands by name, and `"*"` for plain text.

### Notices

```ts
import type { Notices } from "pairz/features/terminal/contract";
type Notices = Record<string, { view: string; order?: number }>
```

The `notices` resource: Views the shell shows just above where you type,
live, for what waits on the person (an agent's request): each is shown
with `{ person }`, and says nothing (undefined) when nothing waits.

### Printed

```ts
import type { Printed } from "pairz/features/terminal/contract";
type Printed = {
  _id: string;
  person: string;
  text?: string;
  kind?: string;
  item?: unknown;
  hints?: Record<string, unknown>;
  at: string;
}
```

Something a command printed: text, or an item shown through its kind's View.

### ShellState

```ts
import type { ShellState } from "pairz/features/terminal/contract";
type ShellState = {
  _id: string;
  /** What the screen shows: a kind, and the item its View shows. */
  open?: {
    kind: string;
    item: Record<string, unknown>;
  };
  /** What the last numbered list showed, for picking one by number. */
  listed?: string[];
  /** The space you work in: new conversations go there. */
  space?: string;
}
```

One document per person: where they are. Commands change it with `term.set`.

### Terminal

```ts
import type { Terminal } from "pairz/features/terminal/contract";
type Terminal = {
  /** Who is typing. */
  me: string;
  runtime: Pick<Owner, "call" | "query" | "describe" | "idle" | "stats" | "cancel" | "emit" | "subscribe">;
  /** This person's shell state. */
  state(): Promise<ShellState>;
  /** Changes it (`null` removes a field), through the `shell.set` Action. */
  set(fields: { open?: ShellState["open"] | null; listed?: string[] | null; space?: string | null }): Promise<void>;
  /** Prints `item` through its kind's terminal View (each one, for a list). */
  show(kind: string, item: unknown, hints?: Record<string, unknown>): Promise<void>;
  /** Prints a line of text. */
  print(text: string): Promise<void>;
}
```

What commands reach.

### accent

```ts
import { accent } from "pairz/features/terminal/contract";
function accent(s: string): string
```

### bold

```ts
import { bold } from "pairz/features/terminal/contract";
function bold(s: string): string
```

### command

```ts
import { command } from "pairz/features/terminal/contract";
function command(def: Command): Command
```

### dim

```ts
import { dim } from "pairz/features/terminal/contract";
function dim(s: string): string
```

### plain

```ts
import { plain } from "pairz/features/terminal/contract";
function plain(s: string): string
```

Text without its styles: how wide it shows.

### red

```ts
import { red } from "pairz/features/terminal/contract";
function red(s: string): string
```

### short

```ts
import { short } from "pairz/features/terminal/contract";
function short(s: string, n?: number): string
```

Cut to `n` characters, marking the cut.

## `pairz/features/terminal-shell`

### terminalShell

```ts
import { terminalShell } from "pairz/features/terminal-shell";
import terminalShell from "pairz/features/terminal-shell";
const terminalShell: Feature
```

The terminal's front end, for the process that draws: the `shell` View
(what's open, the scrollback, where you type), where you type's prompt,
and the View any kind without its own falls back to. Add it beside the
terminal's data (the `terminal` feature, in every process) and the
features' own terminal front ends; the host (`hosts/terminal`) draws it:

```ts
const runtime = await createRuntime({ store, features: [...app, terminalShell, chatTerminal] });
await terminal({ runtime, me: "ana" });
```

## `pairz/features/usage`

### usage

```ts
import { usage } from "pairz/features/usage";
import usage from "pairz/features/usage";
const usage: Feature
```

What was used, what it cost, and what to charge for it: rating, totals,
rollups and corrections. Uses live on the events of the work that made
them (`Event.usage`), and nowhere else.

- **Uses** are said by the code that makes them, in its own job (`ctx.use`:
  no round trip of its own, kept even if the work fails). Every model call
  is on its own: usage plugs into the models feature's `modelUse`. An app
  says its own (a to-do app's API calls) with `use(ctx, { type, subject,
  quantities })`, which rates it first.
- **Reading them:** the `usage` collection, a document each, which nothing
  writes.
- **Rating** happens as a use is said, so an entry keeps what applied:
  - its **cost** comes from `resources.cost` (the app's rates: negotiated,
    a subscription at 0, a terminal's seconds), else from the models.dev
    catalog for models it knows;
  - its **price** (what the app charges) is its cost (a margin of 0) unless
    `resources.price` says: rates of its own, or a gross `margin` on the
    cost (`{ "*": { margin: 0.2 } }`; 0.9 is ten times the cost);
  - each is kept by part (input, cached, cacheWrite, output, reasoning,
    seconds…), with what caching saved;
  - a use nothing prices is kept all the same, and flagged `unpriced`;
  - a call that failed or was stopped before its provider said what it used
    is kept as `failed`, with no quantities and no charge.
- **Who sees what:** people see prices (what they're charged); costs, and
  so margins, only platform staff and the system.
- **Totals** by any field or tag: `runtime.query("usage.totals", { filter, by })`,
  and by category (agents, computers, apps: what a use's type is, see
  lib/categories.ts). Whole closed days come from rollups
  (`usage.close`, scheduled daily), the rest from the events, with the
  same result.
- **Quotes** (`usage.quote`): what a use would be charged now, rated the
  same way and recorded nowhere, for showing prices before use.
- **A use on an org's own key** (`paid: "own-key"`) costs the app nothing and
  is charged nothing; what it used is kept all the same.
- **What's recorded never changes.** New rates apply to new uses. A refund,
  or a cost put right (`usage.correct`, for platform staff), is an entry of
  its own on a `usage.corrected` event, once per use, and totals follow.
- **Across an org** (where the app serves many): `usage.org` (totals, with
  names for what they're grouped by) and `usage.activity` (what was done,
  newest first: turns, computers' sessions, apps' days) give its owners,
  admins and finance everyone's, and anyone else their own, at their
  price (cost too for staff). Its web front end (`usageWeb`) is
  Usage, in the org's Settings.
- **Names** for what tags point to (a space, a conversation, a computer)
  come from whoever owns it: the `usageNames` resource kind (a tag, the
  collection and the field naming it; see lib/names.ts), read as the
  caller. A tag nobody names shows as its id.

Rates are keyed by subject (`"openai/gpt-6.1-sol"`), then by provider
(`"chatgpt/*"`), then the catalog, then `"*"`. A rate prices units per
`per` (1,000,000 by default, as models.dev prices tokens; `per: 1` or `60`
for seconds), and a list of rates with `since` dates applies each from its
date.

- Everything in `pairz/features/usage/contract`.
- From `pairz`: `Use`.

## `pairz/features/usage/web`

### usageWeb

```ts
import { usageWeb } from "pairz/features/usage/web";
import web from "pairz/features/usage/web";
const usageWeb: Feature
```

Usage's web front end: Usage, in the org's Settings (spaces' `tabs`): what was spent in the
billing month, against the budget and the credits left (`billing.state`,
when the credits feature is there) and the same point of the month
before; day by day and ranked by kind, space, person, agent or model;
and what was done (turns, computers' sessions, apps' days). Its owners,
admins and finance see everyone's (`usage.org`, `usage.activity`); anyone
else, their own; platform staff, what it cost and the margin too. Add it beside
the web shell, where the browser draws.

- Everything in `pairz/features/usage/contract`.
- From `pairz`: `Use`.

## `pairz/features/usage/terminal`

### usageTerminal

```ts
import { usageTerminal } from "pairz/features/usage/terminal";
import terminal from "pairz/features/usage/terminal";
const usageTerminal: Feature
```

Usage's terminal front end: how totals look there, and `/usage`. Add it
beside `usage()` where the terminal draws.

- Everything in `pairz/features/usage/contract`.
- From `pairz`: `Use`.

## `pairz/features/usage/contract`

### ActivityCall

```ts
import type { ActivityCall } from "pairz/features/usage/contract";
type ActivityCall = {
  _id: string;
  type: string;
  subject: string;
  quantities: Quantities;
  price?: number;
  cost?: number;
  saved?: {
    price?: number;
    cost?: number;
  };
  unpriced?: string[];
  paid?: string;
  at: string;
}
```

A model call in a turn.

### ActivityItem

```ts
import type { ActivityItem } from "pairz/features/usage/contract";
type ActivityItem = {
  kind: ActivityKind;
  /** Stable among the answers: the turn, or what it was grouped by. */
  id: string;
  /** Its first record's time and its last's. */
  first: string;
  last: string;
  /** What it was charged; staff: what it cost too. */
  price: number;
  cost?: number;
  saved: {
    price: number;
    cost?: number;
  };
  quantities: Quantities;
  /** Records counted, and how many of them nothing priced. */
  uses: number;
  unpriced: number;
  /** What it was for: thread, agent, space, person, purpose, computer, session, app, plugin, paid… */
  tags: Record<string, string>;
  /** A conversation's upkeep: what it was for (`history`, `memory`…). */
  purposes?: string[];
  /** A turn's main model; a session's or a day's subject (a computer's size, its disk). */
  subject?: string;
  type?: string;
  calls?: ActivityCall[];
}
```

### ActivityKind

```ts
import type { ActivityKind } from "pairz/features/usage/contract";
type ActivityKind = "turn" | "model" | "session" | "computer" | "app" | "plugin" | "other"
```

### CATEGORIES

```ts
import { CATEGORIES } from "pairz/features/usage/contract";
const CATEGORIES: Categories
```

### Categories

```ts
import type { Categories } from "pairz/features/usage/contract";
type Categories = Record<string, string[]>
```

Each category's types: the `usage` resource's `categories`, these by default.

### Parts

```ts
import type { Parts } from "pairz/features/usage/contract";
type Parts = Record<string, number>
```

USD by part: each unit a use is measured in, `input` and `output` less the parts priced apart.

### PriceRate

```ts
import type { PriceRate } from "pairz/features/usage/contract";
type PriceRate = Rate | { margin: number; since?: string }
```

A price: rates of its own, or a gross margin on the cost (the share of the
price that isn't cost: 0.9 is ten times the cost, 0.2 a quarter more).

### PriceTotals

```ts
import type { PriceTotals } from "pairz/features/usage/contract";
type PriceTotals = Omit<Totals, "cost" | "costs" | "saved"> & {
  saved: {
    price: number;
  };
}
```

Totals as people see them: what they're charged (the price), not what it cost.

### Quantities

```ts
import type { Quantities } from "pairz/features/usage/contract";
type Quantities = Record<string, number | undefined>
```

What a use is measured in: tokens (`input`, `output`, …), `seconds`, `calls`, or units of your own.

### Rate

```ts
import type { Rate } from "pairz/features/usage/contract";
type Rate = Prices & {
  [unit: string]: number | string | Cost["tiers"] | undefined;
  per?: number;
  since?: string;
  tiers?: Cost["tiers"];
}
```

Prices per `per` units (1,000,000 by default), from `since` on; any unit of your own too.

### Rollups

```ts
import type { Rollups } from "pairz/features/usage/contract";
type Rollups = {
  /** Record fields grouped by besides type and subject: `tags.<name>` or `catalog`. */
  dimensions: string[];
  /** Quantities summed. */
  units: string[];
  /** Closed days counted again at each close, for records that came late. */
  recheck: number;
}
```

How usage is rolled up by day.

### Totals

```ts
import type { Totals } from "pairz/features/usage/contract";
type Totals = {
  /** The values grouped by. */
  key: Record<string, unknown>;
  quantities: Quantities;
  /** USD, in all and by part (the units summed). */
  cost: number;
  price: number;
  costs: Quantities;
  prices: Quantities;
  /** What caching saved (USD), less what writing the cache cost more. */
  saved: {
    cost: number;
    price: number;
  };
  /** Uses counted: corrections aren't uses, nor calls that failed saying nothing of theirs. */
  uses: number;
  /** Uses with no cost or price. */
  unpriced: number;
}
```

### UNITS

```ts
import { UNITS } from "pairz/features/usage/contract";
const UNITS: string[]
```

What uses are measured in, unless a query names its own.

Values: `input`, `output`, `cached`, `cacheWrite`, `reasoning`, `seconds`, `calls`.

### UsageName

```ts
import type { UsageName } from "pairz/features/usage/contract";
type UsageName = {
  tag: string;
  collection: string;
  field: string;
  key?: string;
  owner?: string;
}
```

A `usageNames` resource: the tag it names (`tags.space`), the collection
holding what it points to, the field naming each (`name`, a thread's
`title`), and the field they're found by (their `_id`, unless `key` says:
a desk is found by its `computer`). `owner`: the field saying whose it is
(a Personal space's person).

### UsageRecord

```ts
import type { UsageRecord } from "pairz/features/usage/contract";
type UsageRecord = UsageFields & {
  _id: string;
}
```

### UsageSettings

```ts
import type { UsageSettings } from "pairz/features/usage/contract";
type UsageSettings = {
  /** How whole days are rolled up, so totals over many days read each day's groups rather than its records. Totals are the same either way. The `usage.close` schedule (00:10 UTC) closes each day; `schedules: { "usage.close": null }` turns rollups off. By `tags.agent`, `tags.purpose`, `tags.person`, `tags.space` and `tags.plugin` unless said. */
  rollups?: Rollups;
  /** What each category holds, by name: its types (`CATEGORIES` unless said). */
  categories?: Categories;
  /** Whoever keeps an org's plan: the Action naming its price list among `resources.priceLists` (none: `resources.price`). Answers its name or null. */
  priceList?: string;
}
```

### UseContext

```ts
import type { UseContext } from "pairz/features/usage/contract";
type UseContext = Pick<Context, "resources"> & {
  call?: Context["call"];
  use?: Context["use"];
  metrics?: Context["metrics"];
}
```

What using reaches: the resources that rate it, and the job that keeps it, when there's one.

### partsOf

```ts
import { partsOf } from "pairz/features/usage/contract";
function partsOf(quantities: Quantities, rate: Rate): Parts | undefined
```

What quantities cost at a rate, by part. Tokens overlap: `input` counts the
cached and cache-written ones, `output` the reasoning ones; each part is at
its own price, and its own part, when the rate has one, else in its whole at
input's or output's. Undefined when a quantity used has no price.

### priced

```ts
import { priced } from "pairz/features/usage/contract";
function priced(quantities: Quantities, rate: Rate): number | undefined
```

What quantities cost at a rate, in all (see `partsOf`).

### rate

```ts
import { rate } from "pairz/features/usage/contract";
function rate(ctx: Books, use: Use & {
  at: string;
}, charges?: Record<string, unknown>): Promise<Rating>
```

Rates a use with the books in force at its time. `charges`: the prices, when
the caller has asked already (a batch of quotes).

### totals

```ts
import { totals } from "pairz/features/usage/contract";
function totals(records: ReadCollection<UsageRecord>, params?: {
  filter?: Filter;
  by?: string[];
  units?: string[];
}, options?: {
  db?: ReadContext["db"];
  rollups?: Rollups;
  categories?: Categories;
}): Promise<Totals[]>
```

Totals of what `filter` matches, grouped `by` fields, summing `units`.
With `db` and `rollups`, whole closed days come from rollups; `categories`
says what each category holds (the defaults, unless given).

### unchargedIn

```ts
import { unchargedIn } from "pairz/features/usage/contract";
function unchargedIn(entries: readonly UsageEntry[]): number
```

What an event's uses cost that nobody was charged for (USD).

### use

```ts
import { use } from "pairz/features/usage/contract";
function use(ctx: UseContext, given: Use): Promise<void>
```

Rates a use with the app's books and says it was used (`ctx.use`, which adds whose it was, and
when): `await use(ctx, { type: "search", subject: "serper", quantities: { queries: 1 } })`. Its
cost and price are counted as metrics too. One that failed with nothing said of how much it used
is kept as that: no quantities, and no charge.

- From `pairz`: `Use`.

## `pairz/features/voice`

### voice

```ts
import { voice } from "pairz/features/voice";
import voice from "pairz/features/voice";
const voice: Feature
```

Voice: people call the app's phone number and talk to its agents, through
Twilio's ConversationRelay (Twilio hears them and speaks for the agent;
the app gets and sends text).

- **A number** is a Twilio number the app declares in its settings
  (`resources.voice.<name>`: the space its chats live in, Twilio's
  account SID and auth token, the app's public address, its agent,
  language, voice, greeting and limits), open to anyone who calls. In
  Twilio's console, the number's "a call comes in" webhook is
  `POST <origin>/hooks/voice/<name>`.
- **A caller** is a contact (someone outside the org), in a chat of their
  own in the number's space, answered by its agent. A number isn't proof of
  who's calling, so a caller is the same contact, in the same chat (until
  the number's `gap`, 12 hours, and never one with another call on), only
  when Twilio verified their number (STIR/SHAKEN), or the number trusts
  numbers (`trustCallerId`); else, and for a hidden number, each call is a
  new contact. Its managers block a caller (`voice.block`, for good or so
  many days), by a hash of their number, and lift it (`voice.unblock`).
  Erasing a contact (`contact.forget`) erases its number here too, and
  erasing a chat what was kept of it; calls' records go after the
  number's `keep` days (30), once they're over.
- **A call** (see lib/hook.ts, lib/ring.ts and lib/relay.ts): Twilio's
  webhook is checked against Twilio's signature, taken within its
  caller's limits and the number's (else rejected as busy: nothing is
  spent), and told to open the number's socket with a ticket good once, for
  a minute. On the socket, what the caller says goes to the agent as
  theirs, one turn at a time (a new prompt stops the turn still answering
  the one before), and what the agent writes for them is said as it writes
  it; a caller speaking over it stops it there. A failed or too slow answer
  says a short sentence in the number's language, never the error; a too long
  one is cut. Silence, a call too long or too many prompts end it with a
  goodbye; the agent ends it too, once it said goodbye (the `end_call`
  tool, offered to the agent answering a call while it goes on). A call
  that ends stops its agent's turn. Each call is a small record
  (`voice_call`): when, how long, why it ended.
- **The phone has Views of its own:** what an agent writes is said through
  its `voice.message` View (the words, without Markdown), which an
  app may replace; the caller's chat is read as theirs, so only what they
  may read is said, and only of the turns their own words started.

```ts
features: [models, chat, ...access, voice]
resources: {
  spaces: { line: { name: "Support", agents: ["phone"] } },
  voice: { support: { in: "line", account, token, origin, agent: "phone", language: "pt-BR" } },
}
```

The socket needs a listener that takes a route's socket: `listen` from
`pairz/web/node` (with or without a page), or `Deno.serve(runtime.fetch)`.

- Everything in `pairz/features/voice/contract`.

## `pairz/features/voice/contract`

### DeclaredVoiceNumber

```ts
import type { DeclaredVoiceNumber } from "pairz/features/voice/contract";
type DeclaredVoiceNumber = {
  /** The space its callers' chats live in (declared with the spaces feature's `spaces`, or not). */
  in: string;
  /** Twilio's account SID (`AC…`). */
  account: string;
  /** Twilio's auth token: it signs Twilio's requests. */
  token: string;
  /** The app's public address, as Twilio reaches it (`https://calls.example.com`): the signatures cover it, and the socket's address is made from it. */
  origin: string;
  /** Who answers its callers: an agent of its space (else the space's default responder). */
  agent?: string;
  /** What callers speak and hear: a BCP-47 tag (`pt-BR`; `en-US` by default). */
  language?: string;
  /** Twilio's text-to-speech provider (`ElevenLabs`, `Google`, `Amazon`). */
  tts?: string;
  /** The voice it speaks in, as that provider names it. */
  voice?: string;
  /** Twilio's speech-to-text provider (`Deepgram`, `Google`). */
  stt?: string;
  /** Lines said to callers, instead of the language's own (see `VOICE_TEXTS`); `greeting: ""` says none. */
  texts?: Partial<Texts>;
  /** Said once when a turn starts running tools before any answer ("One moment, let me check"), so a caller doesn't hear silence meanwhile. None by default; never said for an answer without tools. */
  waiting?: string;
  /** Hours of quiet after which a caller's next call starts a new chat (`VOICE_GAP`, 12). Calling back goes on in the same chat only when Twilio verified the number (STIR/SHAKEN), or with `trustCallerId`: a number alone isn't proof of who's calling. */
  gap?: number;
  /** A caller's number is who they are, verified or not: their calls go on in one chat. */
  trustCallerId?: boolean;
  /** Keys pressed on the phone come to the agent too (Twilio's `dtmfDetection`). */
  keys?: boolean;
  /** How much calls may cost, over the defaults (`VOICE_LIMITS`): see `VoiceLimits`. */
  limits?: Partial<Limits>;
  /** Days its calls' records are kept, once they're over (`VOICE_KEEP`, 30; 1 at least). */
  keep?: number;
}
```

A number the app declares: a Twilio number open to anyone who calls.

### VOICE_GAP

```ts
import { VOICE_GAP } from "pairz/features/voice/contract";
const VOICE_GAP: 12
```

Hours a caller's chat stays the one they're in, as WhatsApp's (12): calling back goes on.

### VOICE_KEEP

```ts
import { VOICE_KEEP } from "pairz/features/voice/contract";
const VOICE_KEEP: 30
```

Days a call's record is kept (a number's `keep`), and a caller's link to their contact.

### VOICE_LIMITS

```ts
import { VOICE_LIMITS } from "pairz/features/voice/contract";
const VOICE_LIMITS: Limits
```

0.x's limits, kept (2 at once, 50 a day, 25 s an answer, 90 s of silence, 10 minutes, 30
things said a call), with a caller's own: 1 call at once, 10 a day; hidden numbers', together:
the number's at once, half its day (here 2 and 25); and 1,200 characters an answer (about 80
seconds said).

### VOICE_TEXTS

```ts
import { VOICE_TEXTS } from "pairz/features/voice/contract";
const VOICE_TEXTS: Record<string, Texts>
```

The feature's own texts, by a language's first part (`pt` of `pt-BR`); English for any other.

### VoiceBlock

```ts
import type { VoiceBlock } from "pairz/features/voice/contract";
type VoiceBlock = BlockFields & {
  _id: string;
}
```

### VoiceCall

```ts
import type { VoiceCall } from "pairz/features/voice/contract";
type VoiceCall = CallFields & {
  _id: string;
}
```

### VoiceLimits

```ts
import type { VoiceLimits } from "pairz/features/voice/contract";
type VoiceLimits = {
  /** Calls at once, and calls that went on in any 24 hours, on the number. */
  atOnce: number;
  perDay: number;
  /** The same, from one caller (by number), checked first. */
  callerAtOnce: number;
  callerPerDay: number;
  /** The same, for all callers whose number is hidden, who can't be told apart: their own allowance, instead of one caller's (by default the number's `atOnce`, and half its `perDay`). */
  hiddenAtOnce: number;
  hiddenPerDay: number;
  /** Seconds for an answer, of silence, and for a whole call. */
  turn: number;
  idle: number;
  call: number;
  /** Things the caller may say in a call, and characters an answer may say. */
  turns: number;
  said: number;
}
```

What calls on a number may cost. Past them, a call isn't taken (Twilio rejects it as busy:
nothing is spent), or it ends politely.

### VoiceNumber

```ts
import type { VoiceNumber } from "pairz/features/voice/contract";
type VoiceNumber = DeclaredVoiceNumber & {
  name: string;
  language: string;
  texts: Texts;
  limits: Limits;
  gap: number;
  keep: number;
  /** Where Twilio calls: the webhook, the socket and the end of a call's relay. */
  urls: {
    hook: string;
    relay: string;
    over: string;
  };
}
```

A number as the feature uses it: its settings, its name, and every default filled in.

### VoiceSettings

```ts
import type { VoiceSettings } from "pairz/features/voice/contract";
type VoiceSettings = Record<string, DeclaredVoiceNumber>
```

The `voice` resource: the declared numbers, by name.

### VoiceTexts

```ts
import type { VoiceTexts } from "pairz/features/voice/contract";
type VoiceTexts = {
  greeting: string;
  failed: string;
  bye: string;
}
```

What callers are told: the greeting, a turn that failed (never its error), and goodbye.

### twilioSignature

```ts
import { twilioSignature } from "pairz/features/voice/contract";
function twilioSignature(token: string, url: string, form?: URLSearchParams): Promise<string>
```

A request's signature, as Twilio makes it (for tests, and a fake Twilio).

## `pairz/features/web-lines`

### webLines

```ts
import { webLines } from "pairz/features/web-lines";
import webLines from "pairz/features/web-lines";
const webLines: Feature
```

Web lines: sites the app declares (`resources.web.<name>`), where anyone with a browser talks to
the site's agent as a visitor, in a chat of their own.

Each needs the app's secret (`links`): a front door for browsers that aren't anyone, as
WhatsApp's numbers, the phone's and MCP's servers are for theirs. Without it, the sites are off
(said once at start): `/web/<name>` answers 404. A page that comes in by one
(`web({ arrive: { name } })`, which posts to `/web/<name>`, this feature's route) is a visitor,
its browser keeping a secret in an httpOnly cookie (`visitor`, which this feature's `who` reads)
that is the same visitor while it lasts (`days`, 30). Coming in makes and keeps nothing: the
secret is signed. Its first message makes it a contact (the contacts feature's) in the site's
space, with a chat of its own answered by the site's agent (`contact.sending`, chat's
`contactSend` hook). New visitors an hour are limited by the caller's address (as the app's front
says it: the `caller` resource, as MCP's; else as the socket's) and its wider networks (an IPv4
/24, an IPv6 /56 and /48), and a visitor's messages a minute and a day, its networks', and the
site's (some of it kept for those who spoke before); past any, it's refused plainly (429), only
that caller. A site may have a budget (what its visitors' turns cost a day, as the usage feature
prices them: `contact.spent`, through `modelUse`) and a challenge (an Action of the app's a
newcomer passes first). Files only when the site takes them, transcribed only when it says. A
visitor reaches what any contact does: their chat, never its agents' private steps, and what's
shared with them. Erasing the contact ends its cookie and its connections with it (a processor of
`contact.deleted`); what's past is collected every ten minutes (`contact.prune`), a contact never
heard from too.

```ts
features: [models, chat, ...access, webLines]
resources: {
  spaces: { visitors: { name: "Website", agents: ["guide"] } },
  caller: { header: "cf-connecting-ip", front: env.FRONT_SECRET },
  web: { site: { in: "visitors", agent: "guide" } },
  links: { origin: "https://example.com", secret: env.LINKS_SECRET },
}
```

- Everything in `pairz/features/web-lines/contract`.

## `pairz/features/web-lines/contract`

### DeclaredSite

```ts
import type { DeclaredSite } from "pairz/features/web-lines/contract";
type DeclaredSite = {
  /** The space its visitors' chats live in: one the app declares too (the spaces feature's `spaces` resource) is made and kept with the site. */
  in: string;
  /** Who answers its visitors (an agent's name); else the space's default responder. */
  agent?: string;
  /** What its visitors' chats are called, as the space's people see them (the site's name). */
  title?: string;
  /** How long a visitor stays the same one (their browser's cookie), in days: 30. */
  days?: number;
  /** What it takes before it says no, over the defaults (`WEB_LIMITS`): see `WebLimits`. */
  limits?: Partial<WebLimits>;
  /** Files its visitors may send (none unless said): `{}` for one of 5 MB a message, or how many and how large. */
  files?: WebFiles;
  /** Whether what visitors' audio files say is transcribed for the agent (a model's call, paid): not unless said. Without it, audio goes as it is. */
  transcribe?: boolean;
  /** What its visitors' model use may be charged a day (UTC), in the usage ledger's prices (the app's currency): what the turns working for them cost, as the usage feature rates it. Past it, its visitors' messages wait for the next day. None: no budget. Needs the usage feature. */
  budget?: number;
  /** An Action of the app's that a newcomer must pass to be let in (a CAPTCHA's check: Turnstile's, hCaptcha's): asked as the system with `{ line, answer }`, where `answer` is what the page sent coming in (`web({ arrive: { name, challenge } })`'s `challenge`), it answers true to let them in. One back with its cookie isn't asked again. */
  challenge?: string;
}
```

A site the app declares: a front door for anyone with a browser.

### WEB_LIMITS

```ts
import { WEB_LIMITS } from "pairz/features/web-lines/contract";
const WEB_LIMITS: WebLimits
```

What a site takes, unless it says. From one address: 20 new visitors an
hour (a household, an office behind one address), and 30 messages a
minute, 1,000 a day; its wider networks as many times that as they count
(an IPv6 /48: 160 new visitors an hour, 240 messages a minute). From one
visitor: 10 messages a minute, 200 a day. On the site: 600 new visitors
who speak an hour, and 300 messages a minute, of which newcomers (those
who hadn't spoken before the minute) send 200 at most. Only visitors let
in count as new: one coming back with their cookie is no new one; and only
those who speak are contacts, counted on the site.

### WebLimits

```ts
import type { WebLimits } from "pairz/features/web-lines/contract";
type WebLimits = {
  /** New visitors from one address an hour: browsers let in, each its cookie; and as many who speak for the first time, an hour (so visitors let in over days can't all start at once). */
  ipVisitorsPerHour: number;
  /** New visitors who speak an hour, on the site: contacts made, at their first message. */
  visitorsPerHour: number;
  /** Messages one visitor sends a minute, and a day. */
  perMinute: number;
  perDay: number;
  /** Messages a minute and a day from one address: every visitor that came in from it. */
  ipPerMinute: number;
  ipPerDay: number;
  /** Messages a minute on the site, all its visitors together. */
  linePerMinute: number;
  /** Of those, what visitors who hadn't spoken before this minute may send: the rest of `linePerMinute` is kept for those who had, so a burst of newcomers never stops a conversation going on. */
  newcomersPerMinute: number;
}
```

What a site takes before it says no: see `LIMITS`. Those by address hold
for each network a visitor came from (`networksOf`): its address (IPv4) or
/64 (IPv6) as they say, and wider ones, as many callers' worth as each
counts (`SCALE`: an IPv4 /24 eight; an IPv6 /56 four, a /48 eight).

### WebSettings

```ts
import type { WebSettings } from "pairz/features/web-lines/contract";
type WebSettings = Record<string, DeclaredSite>
```

The `web` resource: the declared sites, by name. For the limits by
address, the app's `caller` resource says how it knows who's calling
when a front before it says; without it, a visitor is counted by the
address its socket came from, as the web host's listener saw it; with
neither, nobody is let in.

## `pairz/features/web-shell`

### webShell

```ts
import { webShell } from "pairz/features/web-shell";
import webShell from "pairz/features/web-shell";
const webShell: Feature
```

The web shell: the web's root View, which the web host observes for the
address it's at. A sidebar of what features put there (the
`sidebar` resource: `{ title?, view, order? }`, each shown as its View,
under its title if it has one), who's signed in, and the main area: the
address `/<kind>/<id>` shows that kind's View for that document, `/` the
`home` View, with the address's parameters as `hints.query`
(`?tab=files`). What's shown hears where the person works (`hints.in`,
from `?in=`; on a space's page, `/space/<id>`, that space); the sidebar's
Views, the address too (`hints.path`). On a phone, the sidebar is a
drawer. Any kind without a web View of its own shows field by field.

On a wide screen the sidebar folds to a rail of icons, and back: from the
button at its top, with ⌘B (Ctrl+B elsewhere), or from the palette. The
rail has the app's mark, unfolding, Search, what sections offer there (a
section's `rail`: a View of the toolkit's `RailItem`s, given the sidebar's
hints, read only while the rail shows: chat's new chat, spaces' faces),
and the person's face with their menu. This browser keeps it as the person
left it; until they choose, the `shell` resource says how it starts
(`{ sidebar: "rail" }`; whole by default).

The shell owns one side panel, beside the pages that offer it (the `panel`
resource): its View gets item `{ _id }` and hints `{ in, mode: "panel" }`,
the space the person works in, and is shown only while it's open. A
button at the page's top right opens and closes it (a page keeps its
header clear of it by `--pairz-inset-end`); the person drags it wider,
and this browser keeps it as they left it. On a phone, it's a sheet.

And the command palette (⌘K, Ctrl+K elsewhere, or Search in the sidebar),
which front ends fill through the `palette` resource: a View each, given
hints `{ search, in, path, page, query }` (what's typed; the space; the
address; the page open, `{ kind, id }`; its parameters), that returns the
groups of items it offers there (`PaletteGroup[]`, from `hosts/web`): a
place to go, something to do (an Action), or a step of its own, such as
"Move to…" then a space. Groups with the same heading are one. By
custom, their `order`: 10 for what's open ("This chat", "This space"), 20
and 30 for where to go ("Spaces", "Chats"), 40 for making something
("Create"), 90 for the shell's own ("General": the panel, the sidebar,
signing out).

Who's signed in shows by their name (with none, their email; never their
id), and has a menu: their name, which they change or clear there
(identity's `person.rename`), what front ends put there (the `userMenu`
resource: `{ label, icon?, href, order? }`, pages of the person's own,
such as Connected accounts), then signing out.

A page that's elsewhere now keeps its address: the `moved` resource says, by
the address it had, where it is for who's looking, and the shell goes there.

Where the page comes in several languages, the `languages` resource gives
Settings (`/settings`) the choice: each by its code, with its own name and
the page that shows it (`{ label, href, current? }`). With fewer than two,
or without it, there's none.

The shell knows no orgs. Where the app serves many, the front end that
knows them fills the `orgs` slot (`@pairz/directory`'s `directoryWeb`):
its switcher at the top of the sidebar, beside the app's mark (and on the
rail, its `rail`, under the mark); its overlay beside every page; and, from
its hook, groups in the palette, the person's email and the org they're in.
That front end draws staff's console (`/console`) too; the org's page
(`/org`) is spaces', drawn as a space's is. The person's standing in the
org (spaces' `org.me`) is `useStanding`, and the org with it `useOrg`, for
any front end. The resource kinds' shapes are in contract.ts.

```ts
resources: {
  sidebar: { spaces: { title: "Spaces", view: "web.spaces", rail: "spaces.rail" } },
  shell: { sidebar: "rail" },
  panel: { view: "space.panel", on: ["thread"], title: "Space" },
  palette: { spaces: { view: "spaces.palette", order: 10 } },
  orgs: { switcher: "orgs.switcher", rail: "orgs.rail", overlay: "orgs.overlay", use: useShellOrgs },
  userMenu: { accounts: { label: "Connected accounts", icon: "lock", href: "/accounts" } },
  moved: { "/notes": (person) => `/space/personal:${person}?tab=notes` },
  languages: {
    en: { label: "English", href: "/?lang=en", current: true },
    pt: { label: "Português", href: "/?lang=pt" },
  },
}
```

- Everything in `pairz/features/web-shell/contract`.

## `pairz/features/web-shell/contract`

### Moved

```ts
import type { Moved } from "pairz/features/web-shell/contract";
type Moved = Record<string, ((viewer: string) => string) | null>
```

The `moved` resource: by the address a page had (`/computers`), where it is now, for who's
looking (their id).

### ORG_ROLES

```ts
import { ORG_ROLES } from "pairz/features/web-shell/contract";
const ORG_ROLES: readonly { readonly value: "owner" | "admin" | "finance" | "member" | "guest"; readonly label: string; readonly lets: string }[]
```

The roles in an org, in the order they let more, each with what it lets (said when read).

### OrgHere

```ts
import type { OrgHere } from "pairz/features/web-shell/contract";
type OrgHere = {
  id: string;
  name: string;
  kind: "personal" | "team" | "app";
}
```

The org the person is in, as its page and the sidebar show it: one of the app's (their own,
`personal`, or a `team`'s), or, where the app serves one, the app itself (`app`), by its name.

### OrgsShown

```ts
import type { OrgsShown } from "pairz/features/web-shell/contract";
type OrgsShown = {
  /** The person's email, under their name. */
  email?: string | null;
  /** Groups in the command palette (switching, invitations, a new org). */
  palette?: PaletteGroup[];
  /** The org they're in, by the name it has now. */
  org?: OrgHere;
}
```

What the `orgs` slot's hook gives the shell's own parts.

### OrgsSlot

```ts
import type { OrgsSlot } from "pairz/features/web-shell/contract";
type OrgsSlot = {
  switcher: string;
  rail?: string;
  overlay?: string;
  use?(call: Call): OrgsShown | undefined;
}
```

The `orgs` resource: where the app serves many orgs, what the shell shows of
where the person is among them, filled by the front end that knows them
(`@pairz/directory`'s `directoryWeb`). The shell draws it when it's there;
without it, there's no switcher, and nothing of orgs in the palette.

- `switcher`: a View at the top of the sidebar, beside the app's mark (in
  place of its whole logo), with hints `{ in, path }`, once `use` answers.
- `rail`: the switcher on the rail, the sidebar folded: a View of one
  `RailItem` (the org's face, named beside it) that opens the same choices,
  under the app's mark, with the same hints, once `use` answers. Without
  one, the rail has the app's mark alone.
- `overlay`: a View drawn once beside every page, outside the sidebar (a
  drawer, on a phone): what going between orgs shows over the page.
- `use`: what the shell's own parts list for the person's orgs, kept
  current: a React hook the frame calls on every draw, given how it calls
  Actions. Their email under their name, groups in the command palette,
  and the org they're in, for its page and its row in the sidebar (spaces').
  Nothing while it doesn't know yet, or where the server serves one org:
  the top of the sidebar is then the app's whole logo, as without the slot.

```ts
resources: {
  orgs: { switcher: "orgs.switcher", rail: "orgs.rail", overlay: "orgs.overlay", use: useShellOrgs },
}
```

### PaletteSource

```ts
import type { PaletteSource } from "pairz/features/web-shell/contract";
type PaletteSource = {
  view: string;
  order?: number;
}
```

A `palette` resource: a View that lists, for what's typed and where the
person is, groups of items (`PaletteGroup[]`, see `hosts/web`), with item
`{}` and hints `{ search, in, path, page, query }`. Lower `order`, sooner,
where groups tie.

### Panel

```ts
import type { Panel } from "pairz/features/web-shell/contract";
type Panel = {
  view: string;
  on?: string[];
  title?: string;
}
```

The `panel` resource: the View the panel shows (item `{ _id }`, the space
the person works in; hints `{ in, mode: "panel" }`), the kinds of page
that offer it (`thread`: a chat), and what it's called (`Space`: "Show the
space panel").

### Section

```ts
import type { Section } from "pairz/features/web-shell/contract";
type Section = {
  title?: string;
  view: string;
  order?: number;
  rail?: string;
}
```

A sidebar entry: the View that fills it, and a title over it (a plain link needs none); and
what it shows on the rail, the sidebar folded, if anything: a View of the toolkit's
`RailItem`s (an icon or an avatar each, named by its label), read only while the rail shows.

### ShellSettings

```ts
import type { ShellSettings } from "pairz/features/web-shell/contract";
type ShellSettings = {
  /** How the sidebar starts on a wide screen, until the person chooses: `full` (whole) or `rail`. */
  sidebar?: "full" | "rail";
}
```

The `shell` resource: the web shell's settings.

### Standing

```ts
import type { Standing } from "pairz/features/web-shell/contract";
type Standing = {
  role: string | null;
  staff: boolean;
  org?: {
    id: string;
    name: string;
    kind: string;
  };
}
```

Someone's standing in the org they're in (spaces' `org.me`): their role, whether they're
platform staff, and, where the app serves many orgs, which org it is.

### UserMenuEntry

```ts
import type { UserMenuEntry } from "pairz/features/web-shell/contract";
type UserMenuEntry = {
  label: string;
  icon?: IconName;
  href: string;
  order?: number;
  tab?: boolean;
  /** With `tab`, a part of another Settings tab rather than one of its own: `general` (a part of its page, under its label: Notifications), or another entry's key. Its address is the same, `/settings/<key>`. */
  under?: string;
  /** With `tab`, the key of a tab it took over from, that's gone: `/settings/<was>` opens it. */
  was?: string;
  /** Its key in the resource (filled in by `userMenuOf`): its tab's name in the address. */
  key?: string;
}
```

A `userMenu` resource: a page of the person's own, in their menu (Connected accounts). With
`tab`, it's a tab of their Settings (`/settings/<key>`, the View its `href` names drawn there),
and the menu reaches it through Settings; its own address goes on working.

### inOrg

```ts
import { inOrg } from "pairz/features/web-shell/contract";
function inOrg(standing: Standing | undefined): boolean
```

Whether the org's page is theirs: anyone's in it (platform staff too), but its guests', who
work only in the spaces they're invited to. In an app of one org nobody need have a role.

### onOrgsChanged

```ts
import { onOrgsChanged } from "pairz/features/web-shell/contract";
function onOrgsChanged(listener: () => void): () => void
```

Hears that the org changed (`orgsChanged`), until the function it returns is called.

### orgRoleName

```ts
import { orgRoleName } from "pairz/features/web-shell/contract";
function orgRoleName(role: string | null | undefined): string
```

A role, as people say it.

### orgsChanged

```ts
import { orgsChanged } from "pairz/features/web-shell/contract";
function orgsChanged(): void
```

Says, in the page, that the org changed (its owners renamed it): whatever shows orgs asks again.

### restand

```ts
import { restand } from "pairz/features/web-shell/contract";
function restand(call: Call): Promise<Standing | undefined>
```

Asks again: after the person's own role changed.

### runs

```ts
import { runs } from "pairz/features/web-shell/contract";
function runs(standing: Standing | undefined): boolean
```

Whether someone runs the org (owner or admin), or is staff, who reach all of it.

### seesOrgUsage

```ts
import { seesOrgUsage } from "pairz/features/web-shell/contract";
function seesOrgUsage(standing: Standing | undefined): boolean
```

Whether someone sees what the whole org used: who runs it, finance, and staff.

### useOrg

```ts
import { useOrg } from "pairz/features/web-shell/contract";
function useOrg(given: unknown, call: <R = unknown>(action: string, input?: unknown) => Promise<R>): { org: OrgHere; standing: Standing } | undefined
```

The org the person is in and their standing there, once known. Where the app serves many, the
front end that fills the `orgs` resource (`given`) says what it's called now; where it serves
one, the org is the app.

### useStanding

```ts
import { useStanding } from "pairz/features/web-shell/contract";
function useStanding(call: Call, enabled?: boolean): Standing | undefined
```

The person's standing, once known; asked for when first wanted (only where `enabled`).

## `pairz/features/webTools`

### webTools

```ts
import { webTools } from "pairz/features/webTools";
import webTools from "pairz/features/webTools";
const webTools: Feature
```

Web tools: agents that search the web and read a page, without a computer.
`webTools` is an ordinary feature of two tools, which agents get by naming
them in their `tools`:

- **`web_search`** `{ query, count?, language?, country? }` → `{ results:
  [{ title, url, snippet }] }`. Search is the `search` adapter port
  (`webTools.search.adapter`): `duckduckgo` (the default: DuckDuckGo's
  HTML page, no key, no cost, asked as a browser would; a bot challenge
  or an empty page is a public error telling the agent search is
  unavailable, and `language` with `country` set its region), `serper`
  (Serper.dev, optional; its key is `webTools.search.apiKey`) and `fake`
  (offline), all through `ctx.fetch`. Another engine (Brave, Google) is
  one more adapter under `adapters.search`.
- **`read_page`** `{ url, start?, details? }` → the page's final URL (after
  redirects), title, main text (without scripts, styles or navigation) and
  links, up to `pageChars` characters; a longer page says the `start` to
  read on from. The text is marked as data from the web, never
  instructions. A page that answers an error says its status (`HTTP 404`).
  With `details: true`, for checking the page itself: its title,
  description and language; whether it asks search engines not to list it
  (a robots meta, or the X-Robots-Tag header); its header, main and footer
  text; its forms, with where they send and their fields; its images, with
  their descriptions; and every link (the first 1,000), with its words,
  where on the page it is and where it leads, `tel:`, `mailto:` and `#`
  ones too. In parts, marked and counted the same. Scripts don't run, so
  what they'd draw isn't in it.

**Safe by design.** `read_page` fetches only http(s) URLs, through
`ctx.fetch`, with no cookies and an honest user agent. It resolves the
host and refuses loopback, private, link-local (the metadata address),
carrier-grade, multicast and reserved addresses, in IPv4 and IPv6, on
every redirect (`redirects`, 4 at most); ports other than 80 and 443
unless the app lists them (`ports`); URLs with a password. A page may take
`timeout` (15 s) and `maxBytes` (2 MB), and be HTML or text (JSON, XML,
Markdown, CSV); a PDF or any other type is refused. One turn reads at most
`readsPerTurn` (8) pages. Resolving and fetching are two steps, so a host
that changes its answer between them (DNS rebinding) is not caught here:
an app that must be sure puts the runtime behind an egress filter.

**What it uses.** A search is a `search` use (in the `agents` category),
its subject the adapter's, one `queries`, tagged as its turn's model calls
are; the `modelUse` listeners and the `spending` check are asked before it, as
before a model call, and a refusal is final and stops the turn with its reason, as for a model.
Priced from resources: DuckDuckGo's is 0 unless the app sets it; Serper's is
the app's to set: `cost: { serper: { queries: 0.001, per: 1 } }`.
Reading a page is free, and limited.

```ts
features: [models, chat, usage, webTools, defineFeature({
  name: "app",
  resources: {
    webTools: { search: { adapter: "serper", apiKey: Deno.env.get("SERPER_KEY") } },
    cost: { serper: { queries: 0.001, per: 1 } },
    agents: { scout: { instructions, model, tools: ["web_search", "read_page"] } },
  },
})]
```

- Everything in `pairz/features/webTools/contract`.

## `pairz/features/webTools/contract`

### Resolve

```ts
import type { Resolve } from "pairz/features/webTools/contract";
type Resolve = (host: string) => Promise<string[]>
```

Finds a host's addresses; the default asks the platform's resolver. Tests give theirs.

### SearchAdapter

```ts
import type { SearchAdapter } from "pairz/features/webTools/contract";
type SearchAdapter = {
  /** What the engine's use is told as (`subject`). */
  subject?: string;
  search(request: SearchRequest): Promise<SearchResult[]>;
}
```

A search engine, as the `search` port: `adapters.search.<name>`, chosen by
`webTools.search.adapter`. Brave or Google are one more of these.

### SearchRequest

```ts
import type { SearchRequest } from "pairz/features/webTools/contract";
type SearchRequest = {
  /** Where the engine is and the key it takes, from `webTools.search`. */
  connection: {
    apiKey?: string;
    endpoint?: string;
    options?: Record<string, unknown>;
  };
  query: string;
  /** How many results at most (the tool has already capped it). */
  count: number;
  /** The results' language (ISO-639-1, `pt`) and country (ISO-3166 alpha-2, `br`), when asked for. */
  language?: string;
  country?: string;
  /** The runtime's `ctx.fetch`: the only way an adapter reaches the engine. */
  fetch: typeof globalThis.fetch;
  signal: AbortSignal;
}
```

What a search adapter is asked for.

### SearchResult

```ts
import type { SearchResult } from "pairz/features/webTools/contract";
type SearchResult = {
  title: string;
  url: string;
  snippet: string;
}
```

One search result.

### WebToolsContext

```ts
import type { WebToolsContext } from "pairz/features/webTools/contract";
type WebToolsContext = Pick<Context, "resources" | "adapters" | "fetch" | "signal">
```

### WebToolsSettings

```ts
import type { WebToolsSettings } from "pairz/features/webTools/contract";
type WebToolsSettings = {
  /** The web search: its adapter (`duckduckgo` unless said; `serper`, `fake`), its key (Serper's, a secret), another endpoint, options, and the most results a search returns (10). */
  search?: {
    /** The search adapter (`"duckduckgo"`, the default; `"serper"`; `"fake"` offline). */
    adapter?: string;
    /** The engine's key (Serper's). */
    apiKey?: string;
    /** Another address for the engine, when it isn't the adapter's own. */
    endpoint?: string;
    /** Whatever the adapter takes besides. */
    options?: Record<string, unknown>;
    /** The most results one search returns (10). */
    maxResults?: number;
  };
  /** How long a search or a page may take, in ms (15 s). */
  timeout?: number;
  /** The most of a page that is read, in bytes (2 MB); more fails. */
  maxBytes?: number;
  /** How much text one `read_page` answer holds, in characters (20,000). */
  pageChars?: number;
  /** How many redirects a page may follow (4). */
  redirects?: number;
  /** How many pages one agent turn may read (8). */
  readsPerTurn?: number;
  /** Ports besides 80 and 443 a page may be fetched on. */
  ports?: number[];
  /** The user agent pages are asked with. */
  userAgent?: string;
  /** Hosts whose addresses are looked up some other way (tests; a resolver over DoH). */
  resolve?: Resolve;
}
```

`resources.webTools`: an app patches it like any resource.

### allowed

```ts
import { allowed } from "pairz/features/webTools/contract";
function allowed(url: URL, resolve: Resolve): Promise<void>
```

Throws unless every address of the URL's host is allowed. A literal address
is checked as written (the URL parser has already made `2130706433` into
`127.0.0.1`); a name is resolved, and one that doesn't resolve fails.
The resolver comes from the caller (`resolve.ts` on a server): this file is
reachable from the contract, which the browser bundles, so it never imports
`node:dns` itself.

### blocked

```ts
import { blocked } from "pairz/features/webTools/contract";
function blocked(address: string): boolean
```

Whether an address (IPv4 or IPv6, as text) is one a page may not be fetched from.

## `pairz/features/whatsapp`

### whatsapp

```ts
import { whatsapp } from "pairz/features/whatsapp";
import whatsapp from "pairz/features/whatsapp";
const whatsapp: Feature
```

WhatsApp: people talk to their agents from WhatsApp, through Meta's
Cloud API.

- **A number** (a WhatsApp Business number) is connected to a space, an
  org's or a team's, by those who manage it (`whatsapp.connect`: its phone
  number id, an access token and the Meta app's secret), and gets a
  webhook of its own to set up in Meta's dashboard (`whatsapp.webhook`).
- **A phone** is linked to a person in that space: they ask the app for
  a code (`whatsapp.link`) and send it to the number from WhatsApp.
  Anyone else who writes is told how, once a day, and nothing more,
  unless the number is open to anyone.
- **An open number:** those who manage the space open it to
  anyone (`whatsapp.set`), or the app declares one in its settings
  (`resources.whatsapp.<name>`: the space, Meta's ids, token and secret,
  its verify token, its webhook's path, its agent, gap and fallback), kept as they
  say with no person, and changed only there. A stranger who writes is then a contact
  (someone outside the org), in a chat of their own in the number's
  space, answered by its agent: they reach that chat and nothing else; the
  space's members read it. A chat quiet for the number's `gap` (12 hours)
  is over, and their next message starts a new one. Its managers block a
  customer's phone (`whatsapp.block`); a customer sending more than the
  number's `rate` a minute (20) goes unanswered. Erasing a contact
  (`contact.forget`) erases its phone here too.
- **What they send** becomes `chat.send`, as them, in their WhatsApp
  conversation, in the space they choose (their Personal space unless
  they say: `whatsapp.move`, or `/space <name>` from the phone); photos,
  documents and voice notes too (chat transcribes audio). `/new` starts a
  new conversation. Meta delivering a message again changes nothing.
- **What's said there to them** goes back to the phone, as WhatsApp
  formats it, a long one in several messages, with its files: agents'
  answers, the app's fixed messages (`chat.say`), and what the space's
  people say when they take a customer's chat over (`chat.send` with
  `to: ["contact:<id>"]`, or to nobody in particular, `to: []`). Their own
  words never come back to them; what's private, or said to an agent
  alone, stays in the app. "Typing…" shows while agents work, and nothing
  says "please wait".
- **Meta's 24 hours:** a business writes to a phone freely only in the 24
  hours after it last wrote (the feature keeps when, `wrote`); past them,
  only a template message reaches it. The app declares its templates, as
  Meta approved them (`resources.whatsappTemplates.<name>`: Meta's name,
  its language, its body), and people who may write in a chat, agents
  working for them and the app's code send one there (`whatsapp.template`,
  its parameters checked against its body): it's said in the chat as its
  body, filled, and goes to the phone as the template. Anything else that
  finds the 24 hours past goes as the number's `fallback` template, once,
  its `{name}` and `{text}` filled; with none, it fails once, plainly
  (`window_closed`, on the record), and stays in the app.
- **WhatsApp has Views of its own:** a `whatsapp.*` View returns
  parts, each one WhatsApp message, built with the toolkit in the contract
  (`text`, `buttons`, `list`, `carousel`, `image`, `document`), which
  checks Meta's limits. A message shows through its `whatsapp.message` View (this
  feature's: its text). After an answer come the features' additions
  (chat's `additions` resource, an `addition:<name>` View here): each goes
  once per chat per key, the answer's text in the first one's body when
  there's room (one message, not two: Meta charges each), and its fallback
  when Meta refuses it, or later says it couldn't deliver it (a picture
  it failed to fetch). A tap comes back as its title, with its id.
  Pictures and files go as links (public ones; signed ones to the app's
  routes and files, with its `links` resource), or uploaded to Meta.
- **The webhook** (`/hooks/whatsapp/<number>`, `lib/hook.ts`) checks Meta's signature
  before anything else. Credentials are kept where no event and no reader outside reaches them.

```ts
features: [models, chat, ...access, whatsapp]
resources: {
  whatsapp: {
    vendas: {
      in: "customers", phoneId, token, secret, verify, agent: "mobi",
      fallback: { template: "retomar", params: ["{name}"] },
    },
  },
  whatsappTemplates: {
    retomar: { name: "retomar_conversa", language: "pt_BR", body: "Olá {{1}}! Temos novidades." },
  },
}
```

- Everything in `pairz/features/whatsapp/contract`.

## `pairz/features/whatsapp/web`

### whatsappWeb

```ts
import { whatsappWeb } from "pairz/features/whatsapp/web";
import web from "pairz/features/whatsapp/web";
const whatsappWeb: Feature
```

WhatsApp's web front end, for the browser: a space's WhatsApp tab
(spaces' `tabs`): its number (connecting one, by those who manage
the space; its webhook; replacing its token; disconnecting it), and your
phone: linking it with a code you send from WhatsApp, and where your
messages go; and, in the command palette, getting there from a space.
Add it beside the web shell and spaces' front end:

```ts
await web({ features: [webShell, chatWeb, spacesWeb, whatsappWeb], root });
```

- Everything in `pairz/features/whatsapp/contract`.

## `pairz/features/whatsapp/contract`

### Card

```ts
import type { Card } from "pairz/features/whatsapp/contract";
type Card = {
  image: WaMedia;
  body?: string;
  buttons: Choice[];
}
```

### Choice

```ts
import type { Choice } from "pairz/features/whatsapp/contract";
type Choice = {
  id: string;
  title: string;
}
```

A choice someone taps: what comes back (`id`) and what they read (`title`).

### DeclaredNumber

```ts
import type { DeclaredNumber } from "pairz/features/whatsapp/contract";
type DeclaredNumber = {
  /** The space its customers' chats live in: one the app declares too (the spaces feature's `spaces` resource) is made and kept with the number. */
  in: string;
  /** Meta's id for the number. */
  phoneId: string;
  /** The number's access token, Meta's. */
  token: string;
  /** The Meta app's secret: what signs its webhook's calls. */
  secret: string;
  /** What Meta shows to check its webhook, the app's own. */
  verify: string;
  /** Where its webhook is: `/hooks/whatsapp/<name>` unless the app routes another path to the feature's `hookRoute` (its `routes` field). */
  path?: string;
  /** Who answers its customers: an agent of its space (else the space's default responder). */
  agent?: string;
  /** Hours of quiet after which a customer's next message starts a new chat (`GAP`, 12). */
  gap?: number;
  /** Messages a customer may send a minute (20): more go unanswered. */
  rate?: number;
  /** Seconds a customer may write on before the agent answers them all at once (`QUIET`, 4). */
  quiet?: number;
  /** What customers are told things in: `en` (unless said) or `pt`. */
  language?: "en" | "pt";
  /** The number as people dial it, as shown. */
  phone?: string;
  /** The business's name, as shown. */
  name?: string;
  /** The template that goes in a message's place once Meta's 24 hours since the phone last wrote are past: one of `whatsappTemplates`, whose parameters may say `{name}` (the phone's WhatsApp name) and `{text}` (what the message said). Without it, that message stays in the app (`window_closed`). */
  fallback?: TemplateSend;
}
```

A number the app declares: open to anyone, kept as its settings say at
every use (no person connects it, nor changes it).

### GAP

```ts
import { GAP } from "pairz/features/whatsapp/contract";
const GAP: 12
```

Hours a customer's chat stays the one they're in, quiet: past them, their
next message starts a new chat. Twelve: a conversation that goes on later
the same day (asking in the morning, paying at lunch) stays one chat, and
one the next morning starts afresh, inside the 24 hours Meta lets a
business answer freely.

### Row

```ts
import type { Row } from "pairz/features/whatsapp/contract";
type Row = Choice & {
  description?: string;
}
```

### Section

```ts
import type { Section } from "pairz/features/whatsapp/contract";
type Section = {
  title?: string;
  rows: Row[];
}
```

### TemplateSend

```ts
import type { TemplateSend } from "pairz/features/whatsapp/contract";
type TemplateSend = {
  template: string;
  params?: string[] | Record<string, string>;
  components?: Record<string, unknown>[];
}
```

A template to send, by the app's name for it: its body's parameters, in
order (`["Ana", "1234"]`) or by name (`{ customer: "Ana" }`), and Meta's
own components besides its body (a header's picture, a button's
parameters), as the Graph API takes them.

### WINDOW

```ts
import { WINDOW } from "pairz/features/whatsapp/contract";
const WINDOW: 24
```

Hours a number may write to a phone freely after it last wrote: Meta's
customer service window. Past them, only a template message reaches it.

### WaMedia

```ts
import type { WaMedia } from "pairz/features/whatsapp/contract";
type WaMedia = { file: string } | { link: string } | { route: string; params: Record<string, string> }
```

A picture or a file to send: a `file` document of the chat (slice 3), a
public https address as it is, or a signed link to one of the app's routes.

### WaPart

```ts
import type { WaPart } from "pairz/features/whatsapp/contract";
type WaPart = { type: "text"; text: string } | { type: "buttons"; text: string; buttons: Choice[]; header?: string | WaMedia; footer?: string } | { type: "list"; text: string; button: string; sections: Section[]; header?: string; footer?: string } | { type: "carousel"; text: string; cards: Card[] } | { type: "image"; image: WaMedia; caption?: string } | { type: "document"; document: WaMedia; filename: string; caption?: string }
```

### WhatsAppCode

```ts
import type { WhatsAppCode } from "pairz/features/whatsapp/contract";
type WhatsAppCode = CodeFields & {
  _id: string;
}
```

### WhatsAppNumber

```ts
import type { WhatsAppNumber } from "pairz/features/whatsapp/contract";
type WhatsAppNumber = WhatsAppNumberFields & {
  _id: string;
}
```

### WhatsAppPhone

```ts
import type { WhatsAppPhone } from "pairz/features/whatsapp/contract";
type WhatsAppPhone = PhoneFields & {
  _id: string;
}
```

### WhatsAppSettings

```ts
import type { WhatsAppSettings } from "pairz/features/whatsapp/contract";
type WhatsAppSettings = Record<string, DeclaredNumber>
```

The `whatsapp` resource: the declared numbers, by name.

### WhatsAppTemplate

```ts
import type { WhatsAppTemplate } from "pairz/features/whatsapp/contract";
type WhatsAppTemplate = {
  /** Meta's name for it, as approved: `order_update`. */
  name: string;
  /** Its language, as Meta's code says it: `pt_BR`, `en_US`. */
  language: string;
  /** Its body, as approved, its parameters where they go: numbered (`{{1}}`, `{{2}}`…) or named (`{{customer}}`). What chats show of it, filled. */
  body: string;
}
```

A template message Meta approved, as the app declares it: its name and
language there, and its body as approved. Past Meta's 24 hours since a
phone last wrote, a template is all that reaches it.

### WhatsAppTemplatesSettings

```ts
import type { WhatsAppTemplatesSettings } from "pairz/features/whatsapp/contract";
type WhatsAppTemplatesSettings = Record<string, WhatsAppTemplate>
```

The `whatsappTemplates` resource: the template messages the app's numbers
send, by the app's name for each (`resources.whatsappTemplates.<name>`).

### WhatsAppThread

```ts
import type { WhatsAppThread } from "pairz/features/whatsapp/contract";
type WhatsAppThread = ThreadFields & {
  _id: string;
}
```

### buttons

```ts
import { buttons } from "pairz/features/whatsapp/contract";
function buttons(body: string, choices: Choice[], more?: {
  header?: string | WaMedia;
  footer?: string;
}): WaPart
```

Up to three buttons under a text (with a header, text or a picture, and a footer).

### carousel

```ts
import { carousel } from "pairz/features/whatsapp/contract";
function carousel(body: string, cards: Card[]): WaPart
```

Cards side by side, each a picture (a public https link: Meta takes no
uploaded one here), a short text and its quick replies (1 to 3, as many
on each).

### clip

```ts
import { clip } from "pairz/features/whatsapp/contract";
function clip(text: string, max: number): string
```

`text`, cut to `max` characters with an ellipsis when it's longer: for titles.

### document

```ts
import { document } from "pairz/features/whatsapp/contract";
function document(file: WaMedia, filename: string, caption?: string): WaPart
```

A file (up to 100 MB) by its name, with a caption.

### hookRoute

```ts
import { hookRoute } from "pairz/features/whatsapp/contract";
function hookRoute(request, { runtime })
```

### image

```ts
import { image } from "pairz/features/whatsapp/contract";
function image(picture: WaMedia, caption?: string): WaPart
```

A picture (jpeg or png, up to 5 MB), with a caption.

### list

```ts
import { list } from "pairz/features/whatsapp/contract";
function list(body: string, button: string, sections: Section[], more?: {
  header?: string;
  footer?: string;
}): WaPart
```

A list someone opens with `button`, of up to ten rows in all, in sections.

### text

```ts
import { text } from "pairz/features/whatsapp/contract";
function text(body: string): WaPart
```

## `pairz/web`

### Align

```ts
import type { Align } from "pairz/web";
type Align = "start" | "center" | "end" | "stretch" | "baseline"
```

How things line up: at the start, the centre, the end, stretched, or on their text's baseline.

### AppBar

```ts
import { AppBar } from "pairz/web";
function AppBar({ brand, href, items, active, layout, end, label, className }: {
  /** The app's name or logo, at the start. */
  brand?: ReactNode;
  /** Where the brand goes: home. */
  href?: string;
  items?: AppBarItem[];
  /** The page's item, by its `key` (or `href`). */
  active?: string;
  /** Icons beside their labels, or over them. */
  layout?: "inline" | "stacked";
  end?: ReactNode;
  /** What the navigation is, said to screen readers. */
  label?: string;
  className?: string;
}): ReactNode
```

### AppBarItem

```ts
import type { AppBarItem } from "pairz/web";
type AppBarItem = {
  href: string;
  label: string;
  icon?: IconLike;
  /** What `active` names it by (its `href` unless given). */
  key?: string;
  /** Its words on hover. */
  title?: string;
}
```

One of the app's places: where it goes, what it's called, maybe an icon.

### AppBarProps

```ts
import type { AppBarProps } from "pairz/web";
type AppBarProps = ComponentProps<typeof AppBar>
```

### AudioPlayer

```ts
import { AudioPlayer } from "pairz/web";
function AudioPlayer({ src, duration, peaks, label, variant, bars, className, children }: {
  /** Where the audio is (a URL, or an object URL); none while it isn't ready. */
  src?: string;
  duration?: number;
  peaks?: readonly number[];
  /** What it is, for screen readers ("Voice message"). */
  label?: string;
  variant?: "card" | "muted" | "bubble" | "bare";
  /** The waveform's bars: as many as fit, unless given. */
  bars?: number;
  className?: string;
  children?: ReactNode;
}): ReactNode
```

### Autocomplete

```ts
import { Autocomplete } from "pairz/web";
function Autocomplete({ id, target, open, label, title, options, active, onActive, onPick, empty, side, className }: {
  /** The list's id: the field's `aria-controls`. */
  id: string;
  /** What it's placed beside: the field, or the box around it. */
  target: RefObject<HTMLElement | null>;
  open: boolean;
  /** What the list is, said to screen readers. */
  label: string;
  title?: ReactNode;
  options: AutocompleteOption[];
  /** The option the field's keys are on. */
  active: number;
  /** What it says when nothing matches; without it, it hides. */
  empty?: ReactNode;
  side?: "top" | "bottom";
  /** The list's box. */
  className?: string;
  onActive(index: number): void;
  onPick(option: AutocompleteOption, index: number): void;
}): ReactNode
```

### AutocompleteOption

```ts
import type { AutocompleteOption } from "pairz/web";
type AutocompleteOption = {
  key: string;
  label: ReactNode;
  /** A quieter line after it: what it is. */
  description?: ReactNode;
  /** Before it: an avatar, an icon. */
  leading?: ReactNode;
  /** At its end: a badge. */
  end?: ReactNode;
}
```

One choice: a `key` the field uses, what it shows, and maybe an avatar before it.

### AutocompleteProps

```ts
import type { AutocompleteProps } from "pairz/web";
type AutocompleteProps = ComponentProps<typeof Autocomplete>
```

### Avatar

```ts
import { Avatar } from "pairz/web";
function Avatar({ name, kind, size, icon, picture, initial, tint, title, className }: {
  name: string;
  kind?: "person" | "agent" | "space" | "org";
  size?: number;
  /** An emoji to show instead of the initial: an agent's. */
  icon?: string;
  /** A photo to show instead: a person's, from their sign-in. */
  picture?: string;
  /** Draw the initial (yes); `false`: an empty box with no picture. */
  initial?: boolean;
  /** What the colour comes from, when not the name: an id that never changes. */
  tint?: string;
  title?: string;
  className?: string;
}): ReactNode
```

### AvatarProps

```ts
import type { AvatarProps } from "pairz/web";
type AvatarProps = ComponentProps<typeof Avatar>
```

### Badge

```ts
import { Badge } from "pairz/web";
function Badge({ tone, variant, className, children, ...rest }: {
  tone?: Tone;
  variant?: "soft" | "outline" | "solid";
} & ComponentProps<"span">): ReactNode
```

### BadgeProps

```ts
import type { BadgeProps } from "pairz/web";
type BadgeProps = ComponentProps<typeof Badge>
```

### Barcode

```ts
import { Barcode } from "pairz/web";
function Barcode({ value, width, height, caption, quiet, set, className }: BarcodeProps): ReactNode
```

A Code 128 barcode with optional caption and quiet margins.

### BarcodeOptions

```ts
import type { BarcodeOptions } from "pairz/web";
type BarcodeOptions = {
  format?: "code128" | "code39" | "ean8" | "ean13";
  set?: "auto" | "B";
  check?: boolean;
  quiet?: boolean;
}
```

Selects the barcode drawn on screen, paper, or as a PNG. Code 128 is the default.

### Binding

```ts
import type { Binding } from "pairz/web";
type Binding = ((event: KeyboardEvent) => void) | { inFields?: boolean; repeat?: boolean; run(event: KeyboardEvent): void }
```

What runs, or what runs and when.

### Blanks

```ts
import type { Blanks } from "pairz/web";
type Blanks = Record<string, string | number>
```

The blanks a phrase may have, by name.

### Button

```ts
import { Button } from "pairz/web";
function Button(props: ButtonProps): ReactNode
```

### ButtonProps

```ts
import type { ButtonProps } from "pairz/web";
type ButtonProps = Own & (({ href?: undefined } & Omit<ComponentProps<"button">, keyof Own>) | ({ href: string } & Omit<ComponentProps<"a">, keyof Own>))
```

### Calendar

```ts
import { Calendar } from "pairz/web";
function Calendar({ month, onMonth, months, value, onPick, min, max, today, weekStart, monthFormat, label, className }: {
  /** The (first) month shown: `YYYY-MM`, or any of its days. */
  month: string;
  /** How many months, side by side (they wrap where there's no room). */
  months?: number;
  value?: CalendarValue;
  min?: string;
  max?: string;
  /** The app's today, marked. */
  today?: string;
  /** The week's first day: 0 Sunday … 6 Saturday (the page language's by default). */
  weekStart?: number;
  /** Each month's heading: a pattern (`MMMM yyyy`) or a function of its first day. */
  monthFormat?: DayFormat;
  /** What choosing here is for, said to screen readers. */
  label?: string;
  className?: string;
  /** Shows another month: its buttons, and the keys moving past the months shown. */
  onMonth(month: string): void;
  onPick(day: string): void;
}): ReactNode
```

### CalendarValue

```ts
import type { CalendarValue } from "pairz/web";
type CalendarValue = string | { start: string; end?: string }
```

What a calendar shows as chosen: a day, or a range (its end missing while it's being chosen).

### Card

```ts
import { Card } from "pairz/web";
function Card({ as, padding, interactive, title, icon, action, level, className, children, ...rest }: {
  as?: "div" | "section" | "article" | "li" | "button" | "a" | "aside";
  padding?: "none" | "sm" | "md";
  interactive?: boolean;
  /** A heading over what it holds. */
  title?: ReactNode;
  /** Before the title. */
  icon?: IconLike;
  /** At the heading's end: a button, a menu. */
  action?: ReactNode;
  /** The heading's level: `<h3>` unless given. */
  level?: 2 | 3 | 4 | 5 | 6;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<"div"> & ComponentProps<"button"> & ComponentProps<"a">, "ref" | "title">): ReactNode
```

### CardProps

```ts
import type { CardProps } from "pairz/web";
type CardProps = ComponentProps<typeof Card>
```

### Checkbox

```ts
import { Checkbox } from "pairz/web";
function Checkbox({ label, className, ...rest }: {
  label?: ReactNode;
  className?: string;
} & Omit<ComponentProps<"input">, "type">): ReactNode
```

### CheckboxProps

```ts
import type { CheckboxProps } from "pairz/web";
type CheckboxProps = ComponentProps<typeof Checkbox>
```

### Chip

```ts
import { Chip } from "pairz/web";
function Chip({ variant, size, icon, as, href, onClick, className, title, children }: {
  variant?: "soft" | "outline" | "primary";
  size?: "sm" | "md" | "lg";
  icon?: IconName;
  as?: "span" | "summary";
  href?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  className?: string;
  title?: string;
  children: ReactNode;
}): ReactNode
```

### ChipProps

```ts
import type { ChipProps } from "pairz/web";
type ChipProps = ComponentProps<typeof Chip>
```

### Clock

```ts
import type { Clock } from "pairz/web";
type Clock = {
  hour: number;
  minute: number;
  second?: number;
}
```

A time of day as the pickers hold it: its second is none for a time kept to the minute.

### CodeBlock

```ts
import { CodeBlock } from "pairz/web";
function CodeBlock({ code, title, actions, footer, lines, from, height, follow, numbers, wrap, copy, empty, label, className }: {
  code: string | CodePart[];
  title?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  /** How many lines show until it's opened. */
  lines?: number;
  /** Which end shows while it's folded. */
  from?: "start" | "end";
  /** Scrolls within this many lines, instead of folding. */
  height?: number;
  /** Scrolling, it keeps to the end as the text grows, while you're there. */
  follow?: boolean;
  numbers?: boolean;
  wrap?: boolean;
  /** A copy button: for the text, or for this. */
  copy?: boolean | string;
  empty?: ReactNode;
  /** What it is, said to screen readers, when the title doesn't say. */
  label?: string;
  className?: string;
}): ReactNode
```

### CodePart

```ts
import type { CodePart } from "pairz/web";
type CodePart = {
  text: string;
  tone?: CodeTone;
}
```

A part of the text, in a tone.

### CodeTone

```ts
import type { CodeTone } from "pairz/web";
type CodeTone = "error" | "muted" | "accent" | "added" | "removed"
```

A tone a part of the text takes.

### Column

```ts
import type { Column } from "pairz/web";
type Column<R> = {
  /** The column's field: `row[key]`, unless `render` and `text` say otherwise. */
  key: string;
  /** Its header's words. `""` makes it a column of links or buttons (edit, a receipt): not sorted, not searched, not chosen, not exported. */
  title: string;
  /** Its name for screen readers, where its header says nothing (a column of links). */
  label?: string;
  /** Sortable by its header: yes, unless `false` (a column of links never is). */
  sortable?: boolean;
  /** Sorted by value: `row[key]` when it's a number, else the number in its text. */
  numeric?: boolean;
  /** Where its cells' contents sit, and its header's unless `headerAlign` says: `left` by default. */
  align?: "left" | "right" | "center";
  /** Where its header's title sits, when not where its cells' do (`align`). */
  headerAlign?: "left" | "right" | "center";
  /** Its width: pixels, or any CSS length (`"30%"`). Without it, the table shares the width out. */
  width?: number | string;
  /** Its cells kept on one line (a date, an amount). */
  nowrap?: boolean;
  /** Hidden until chosen in the column chooser. */
  hidden?: boolean;
  /** Its cells' and header's class. */
  className?: string;
  /** What a cell shows: `text`'s words, unless this draws it. */
  render?(row: R): ReactNode;
  /** The cell as text: what search, sorting and export use (`row[key]` by default). */
  text?(row: R): string;
}
```

A column: what it shows of each row, and how it searches, sorts and exports.

### ConfirmDialog

```ts
import { ConfirmDialog } from "pairz/web";
function ConfirmDialog(props: ConfirmDialogProps): ReactNode
```

Asks before going on, as a component: one element is one question, so give it a `key`.

### ConfirmDialogProps

```ts
import type { ConfirmDialogProps } from "pairz/web";
type ConfirmDialogProps = Omit<ConfirmOptions, "onConfirm"> & {
  /** Whether it's open: `true` by default, for a dialog View shown at an address. */
  open?: boolean;
  /** What confirming does (see `ConfirmOptions.onConfirm`). */
  onConfirm(): unknown;
  /** It's done (cancelled, or confirmed and done): once. Closing it yourself, never. */
  onClose(): void;
}
```

A `ConfirmDialog`'s props: the question, what confirming does, and whether it's open.

### ConfirmOptions

```ts
import type { ConfirmOptions } from "pairz/web";
type ConfirmOptions = {
  /** The question, which names the dialog: "Delete Ana Silva?" */
  title: ReactNode;
  /** What follows from it, which describes the dialog: "Her visits stay. This can't be undone." */
  message?: ReactNode;
  /** More, under the message: what's affected (a list). */
  children?: ReactNode;
  /** The confirm button's words: "Delete" with `danger`, "Confirm" otherwise. */
  confirmLabel?: ReactNode;
  /** An icon on the confirm button: `trash`. */
  icon?: IconName;
  /** The cancel button's words: "Cancel". */
  cancelLabel?: ReactNode;
  /** A destructive action: a destructive button, and Cancel has the focus, so Enter never does it. */
  danger?: boolean;
  /** What a toast says once it's done: "Customer deleted." */
  toast?: ReactNode;
  /** What confirming does: busy while it runs; a throw's words stay shown, to try again. */
  onConfirm?(): unknown;
}
```

What a confirmation asks, and what confirming does.

### Control

```ts
import type { Control } from "pairz/web";
type Control = {
  id: string;
  aria-describedby?: string;
  aria-invalid?: true;
}
```

What a field gives its control.

### CopyButton

```ts
import { CopyButton } from "pairz/web";
function CopyButton({ text, label }: {
  text: string;
  label?: string;
}): ReactNode
```

### DEFAULT_THEME

```ts
import { DEFAULT_THEME } from "pairz/web";
const DEFAULT_THEME: Theme
```

Pairz: navy and white, with the logo's cyan and blue. On a light
screen, a navy brand (buttons, your own messages) on cool slate greys,
with focus in the logo's blue; on a dark one, a deep navy page and a cyan
brand. Manrope for text and Space Grotesk for
headings, served by the web host itself (`/assets/pairz/`), so no visitor's
browser asks Google for them. Every text colour here is at least 4.5:1
against what it sits on (WCAG AA), and the focus ring 3:1.

### DataTable

```ts
import { DataTable } from "pairz/web";
function DataTable<R>(props: DataTableProps<R>): ReactNode
```

Lists, searches and exports the visible columns of a page or a client-side list.

### DataTableProps

```ts
import type { DataTableProps } from "pairz/web";
type DataTableProps<R> = {
  columns: Column<R>[];
  rows: R[];
  /** What the table is, said to screen readers ("Items"). */
  label?: string;
  /** On the server: every matching row's count; `rows` is then the page. */
  total?: number;
  /** What it shows (search, sort, page), when the screen keeps it; with `onState`. */
  state?: TableState;
  /** Rows to a page at first (25). */
  pageSize?: number;
  /** The page sizes to choose from (10, 25, 50, 100; `false`: no choosing). */
  pageSizes?: number[] | false;
  /** Keep the page-size menu when only one size is offered. */
  showSinglePageSize?: boolean;
  /** A box to tick per row: yes when there are `actions`. */
  selectable?: boolean;
  /** The search box (yes). */
  search?: boolean;
  /** The search box's placeholder ("Search", the `toolkit.search` words). */
  searchPlaceholder?: string;
  /** The column chooser (yes). */
  chooseColumns?: boolean;
  /** The export menu's formats (CSV, Excel, PDF); `false`: none. */
  exports?: ExportChoice[] | false;
  /** Ordered menu choices including custom format names. */
  exportChoices?: FormatChoice<string>[];
  /** An export's file name, without its extension ("export"). */
  exportName?: string;
  /** Export every row that matches (searched and sorted), not only the page shown. */
  exportAll?: boolean;
  /** How the files are made (see `export.ts`). */
  exportOptions?: ExportOptions;
  /** Settings for table files. When given, these take the place of exportOptions. */
  tableExportOptions?: TableExportOptions;
  /** Additional or replacement formats for this table, keyed by name. */
  formats?: Record<string, TableExportFormat>;
  /** Totals by column key, shown below the body and included in each file. */
  footerRows?: Record<string, ExportCell>[];
  /** What it says when no row shows ("Nothing to show"). */
  empty?: ReactNode;
  loading?: boolean;
  /** Rows under the others (`<tr>`s of totals). */
  footer?: ReactNode;
  /** Whether the `detail` rows are open at first: `true` shows them always (no button), or a function says per row (the button still closes and opens it). */
  detailOpen?: boolean | ((row: R) => boolean);
  /** The table's layout: `"auto"` (the browser shares the width out by content) or `"fixed"` (by the columns' `width`s, the rest shared evenly; cells never widen their column). */
  layout?: "auto" | "fixed";
  /** A button or filter beside the built-in tools. */
  toolbarContent?: ReactNode;
  /** The toolbar's parts in order, at its start and its end: `{ start: ["content", "actions"], end: ["search", "columns", "export"] }` by default. `content` is `toolbarContent`, `actions` the ticked rows' buttons. A part neither side lists isn't shown. */
  toolbarLayout?: TableToolbarLayout;
  /** Show the toolbar (the default). */
  toolbar?: boolean;
  pagination?: boolean;
  /** The table element's id. */
  id?: string;
  className?: string;
  rowKey(row: R): Key;
  onState?(state: TableState): void;
  /** The toolbar's start: the page's actions, given the ticked rows' keys (Delete, Email…). */
  actions?(selected: Key[], clear: () => void): ReactNode;
  /** A row under each one, shown by a button at its start. */
  detail?(row: R): ReactNode;
}
```

### DatePicker

```ts
import { DatePicker } from "pairz/web";
function DatePicker({ value, onChange, today, format, min, max, weekStart, monthFormat, label, placeholder, id, className, disabled }: Common & {
  value?: string;
  onChange(day: string): void;
}): ReactNode
```

### DatePickerProps

```ts
import type { DatePickerProps } from "pairz/web";
type DatePickerProps = ComponentProps<typeof DatePicker>
```

### DateRange

```ts
import type { DateRange } from "pairz/web";
type DateRange = {
  start: string;
  end: string;
}
```

A range of days, both ends included.

### DateRangePicker

```ts
import { DateRangePicker } from "pairz/web";
function DateRangePicker({ value, onChange, today, format, min, max, presets, separator, time, seconds, weekStart, monthFormat, label, placeholder, id, className, disabled }: Common & {
  value?: DateRange;
  /** The ranges offered beside the months: your own, the toolkit's (`true`), or none. */
  presets?: RangePreset[] | boolean;
  /** Between the two days, in the field and the foot. */
  separator?: string;
  /** Gives each end a time of day: the value's ends are then `YYYY-MM-DD HH:mm`. */
  time?: boolean;
  /** Times to the second: each end is a day and a time, `YYYY-MM-DD HH:mm:ss`, typed whole in From and To and shown whole in the field (a preset runs from `00:00:00` to `23:59:59`). One pattern writes and reads them: `format` when it can be read back (a day's pattern gets the page language's time after it, and a day-time pattern to the minute gets `:ss`), or else the language's (`dayTimePattern`). What's typed is read when it's left, on Enter or on Apply: only then may it move either end, and while it can't be read, or the range would end before it starts, it's marked and Apply is off. Implies `time`. */
  seconds?: boolean;
  onChange(range: DateRange): void;
}): ReactNode
```

### DateRangePickerProps

```ts
import type { DateRangePickerProps } from "pairz/web";
type DateRangePickerProps = ComponentProps<typeof DateRangePicker>
```

### DateTimePicker

```ts
import { DateTimePicker } from "pairz/web";
function DateTimePicker({ value, onChange, today, timeZone, format, min, max, minuteStep, seconds, weekStart, monthFormat, label, placeholder, id, name, className, disabled }: {
  /** The day and time chosen, `YYYY-MM-DD HH:mm`; none shows the placeholder. */
  value?: DayTime;
  /** The app's today, `YYYY-MM-DD`: marked, and where it opens with no value. */
  today?: string;
  /** The app's time zone (IANA): its now is where it opens with no value (the page's otherwise). */
  timeZone?: string;
  /** How it shows: a pattern (`dd/MM/yyyy HH:mm`) or a function; the page language's by default. */
  format?: DayTimeFormat;
  /** The earliest it allows: a day, or a day-time. */
  min?: string;
  /** The latest it allows: a day (all of it), or a day-time. */
  max?: string;
  /** The minutes' step: what the arrows move by, and where a new time starts (1 by default). */
  minuteStep?: number;
  /** Shows a seconds field; the value then always has seconds (`YYYY-MM-DD HH:mm:ss`). */
  seconds?: boolean;
  /** The week's first day: 0 Sunday … 6 Saturday (the page language's by default). */
  weekStart?: number;
  /** The month's heading: a pattern (`MMM yyyy`) or a function of its first day. */
  monthFormat?: DayFormat;
  /** What it chooses, said to screen readers (and the popover's name). */
  label?: string;
  /** What the field says with nothing chosen. */
  placeholder?: string;
  /** The field's id: a `Field`'s label names it. */
  id?: string;
  /** Sends the value with a form, under this name. */
  name?: string;
  /** The field's class. */
  className?: string;
  disabled?: boolean;
  onChange(value: DayTime): void;
}): ReactNode
```

### DateTimePickerProps

```ts
import type { DateTimePickerProps } from "pairz/web";
type DateTimePickerProps = ComponentProps<typeof DateTimePicker>
```

### DayFormat

```ts
import type { DayFormat } from "pairz/web";
type DayFormat = string | ((day: string) => string)
```

A day's text: a pattern (`dd/MM/yyyy`; see `formatPattern`) or the app's own function.

### DayTime

```ts
import type { DayTime } from "pairz/web";
type DayTime = string
```

A day and a time of it, as the date-time pieces keep them: `"2026-11-16 14:30"`, the app's own
clock time (no zone), so it reads the same wherever the page is open, and its text sorts as its
moments do. A value may carry seconds, `"2026-11-16 14:30:05"`: they are kept as they are until
the time is changed (or always written, by a picker's `seconds`).

### DayTimeFormat

```ts
import type { DayTimeFormat } from "pairz/web";
type DayTimeFormat = string | ((value: DayTime) => string)
```

How a day-time shows: a pattern (`dd/MM/yyyy HH:mm`) or a function of `YYYY-MM-DD HH:mm`.

### Detail

```ts
import type { Detail } from "pairz/web";
type Detail = {
  field: string;
  label?: ReactNode;
  /** What to show, instead of the field's value. */
  value?: ReactNode;
  /** What the value is, where guessing won't do (an id without an id's name). */
  as?: "id" | "time" | "text";
}
```

A row: a field (or a path into nested ones), and what to call or show for it, if not its own.

### DetailList

```ts
import { DetailList } from "pairz/web";
function DetailList({ item, fields, layout, bare, depth, className }: {
  /** The document whose fields it lists. */
  item?: Record<string, unknown>;
  /** Which rows, in order: the item's own fields, unless given. */
  fields?: (string | Detail)[];
  /** `columns` (label beside value) or `stacked` (label over it); `auto`, as there's room. */
  layout?: "auto" | "columns" | "stacked";
  bare?: boolean;
  /** How deep inside another list's value it is: nested ones are bare and compact. */
  depth?: number;
  className?: string;
}): ReactNode
```

### DetailListProps

```ts
import type { DetailListProps } from "pairz/web";
type DetailListProps = ComponentProps<typeof DetailList>
```

### DetailValue

```ts
import { DetailValue } from "pairz/web";
function DetailValue({ value, field, as, depth }: {
  value: unknown;
  /** The field it's in (a path: `source.thread`): an id's name says it's one. */
  field?: string;
  /** What it is, where guessing won't do. */
  as?: "id" | "time" | "text";
  /** How deep in nested lists it is. */
  depth?: number;
}): ReactNode
```

### Dialog

```ts
import { Dialog } from "pairz/web";
function Dialog({ open, onClose, title, description, label, size, placement, focus, bare, busy, isolated, role, footer, className, children, aria-describedby }: {
  open: boolean;
  title?: ReactNode;
  description?: ReactNode;
  /** What it is, said to screen readers, when it has no title. */
  label?: string;
  size?: "sm" | "md" | "lg" | "auto";
  /** In the middle of the screen, or near its top. */
  placement?: "center" | "top";
  /** What has focus once it opens: its first field, or the dialog itself. */
  focus?: "first" | "dialog";
  bare?: boolean;
  /** Something it started is under way (a save): Escape, a press on the backdrop and its close button wait (the button is disabled), and it says so (`aria-busy`). Closing it from its `open` still closes it. */
  busy?: boolean;
  /** Its close and Escape are its own: a dialog shown inside it (a confirmation over a form) closing doesn't close it, and its own closing doesn't reach a dialog it's shown inside (React passes those events up through the components). */
  isolated?: boolean;
  /** `alertdialog` for one that interrupts to ask before going on (see `ConfirmDialog`). */
  role?: "dialog" | "alertdialog";
  /** The id of what describes it, when that isn't its `description`. */
  aria-describedby?: string;
  footer?: ReactNode;
  /** The box inside it. */
  className?: string;
  children?: ReactNode;
  onClose(): void;
}): ReactNode
```

### DialogProps

```ts
import type { DialogProps } from "pairz/web";
type DialogProps = ComponentProps<typeof Dialog>
```

### DisplayMode

```ts
import type { DisplayMode } from "pairz/web";
type DisplayMode = "inline" | "pip" | "fullscreen"
```

### Divider

```ts
import { Divider } from "pairz/web";
function Divider({ className, ...rest }: Omit<ComponentProps<"hr">, "children">): ReactNode
```

A line between parts: across a column, or down a row.

### Drawer

```ts
import { Drawer } from "pairz/web";
function Drawer({ open, onClose, side, title, label, className, children }: {
  open: boolean;
  side?: "left" | "right" | "bottom";
  title?: ReactNode;
  label?: string;
  className?: string;
  children?: ReactNode;
  onClose(): void;
}): ReactNode
```

### DrawerProps

```ts
import type { DrawerProps } from "pairz/web";
type DrawerProps = ComponentProps<typeof Drawer>
```

### Drawing

```ts
import type { Drawing } from "pairz/web";
type Drawing = {
  viewBox: string;
  paths: { d: string; fill?: string; rule?: "evenodd" | "nonzero" }[];
}
```

Paths in a box, each filled with a colour: the text's (`currentColor`) unless given, by the
nonzero rule unless `rule` says `evenodd` (a glyph whose holes are drawn that way).

### Drawn

```ts
import type { Drawn } from "pairz/web";
type Drawn = { text: string; x: number; y: number; size?: number; font?: PdfFont; color?: string; width?: number; align?: "left" | "center" | "right"; lineHeight?: number } | { line: [number, number, number, number]; color?: string; thickness?: number } | { rect: [number, number, number, number]; fill?: string; stroke?: string; thickness?: number } | { barcode: string; x: number; y: number; width: number; height: number; set?: "auto" | "B"; quiet?: boolean; color?: string }
```

What a document's page holds, each at a place from the page's top left, in points.

### EXPORT_FORMATS

```ts
import { EXPORT_FORMATS } from "pairz/web";
const EXPORT_FORMATS: { format: ExportFormat; label: string }[]
```

The built-in formats and their labels, in menu order.

### EmptyState

```ts
import { EmptyState } from "pairz/web";
function EmptyState({ icon, tone, title, heading, id, action, className, children }: {
  icon?: IconName;
  tone?: "neutral" | "primary";
  title: ReactNode;
  heading?: "h1" | "h2" | "h3";
  /** The title's id, for what it labels. */
  id?: string;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}): ReactNode
```

### EmptyStateProps

```ts
import type { EmptyStateProps } from "pairz/web";
type EmptyStateProps = ComponentProps<typeof EmptyState>
```

### ExportCell

```ts
import type { ExportCell } from "pairz/web";
type ExportCell = string | number | boolean | null
```

A scalar cell in a file. Raw exports keep numbers, booleans and null.

### ExportChoice

```ts
import type { ExportChoice } from "pairz/web";
type ExportChoice = FormatChoice<ExportFormat>
```

### ExportFormat

```ts
import type { ExportFormat } from "pairz/web";
type ExportFormat = "csv" | "xlsx" | "excel" | "pdf" | "json" | "xml" | "txt" | "sql"
```

The formats a table exports to.

### ExportOptions

```ts
import type { ExportOptions } from "pairz/web";
type ExportOptions = {
  /** CSV, text and `.xls`: let cells start as formulas (`=SUM(…)`), unguarded. */
  formulas?: boolean;
  /** CSV and text: a byte-order mark first (yes, by default). */
  bom?: boolean;
  /** JSON's shape: rows as objects by header (the default), or the table export's. */
  json?: "records" | "table";
  /** The PDF's title and colours. */
  pdf?: PdfOptions;
}
```

How the files are made.

### Field

```ts
import { Field } from "pairz/web";
function Field({ label, hint, hintAlign, error, required, htmlFor, layout, labelWidth, controlWidth, className, children }: {
  label: ReactNode;
  hint?: ReactNode;
  /** Where the hint (or the error in its place) sits under the control: its start by default. */
  hintAlign?: "start" | "center" | "end";
  error?: ReactNode;
  /** Marks the label: a value is needed. */
  required?: boolean;
  /** The control's id, when the control is given as it is rather than as a function. */
  htmlFor?: string;
  /** The label over the control, or in a column beside it. */
  layout?: "stacked" | "row";
  /** In a row, the label's column: a length or a share (`"160px"`, `"25%"`). */
  labelWidth?: string;
  /** In a row, the control's column: a share of the whole row, as a grid column is (`"66.67%"` with a `labelWidth` of `"33.33%"` fills it), or a length (`"320px"`). */
  controlWidth?: string;
  className?: string;
  children: ReactNode | ((control: Control) => ReactNode);
}): ReactNode
```

### FieldProps

```ts
import type { FieldProps } from "pairz/web";
type FieldProps = ComponentProps<typeof Field>
```

### FileInput

```ts
import { FileInput } from "pairz/web";
function FileInput({ id, name, accept, multiple, required, disabled, placeholder, label, chooseLabel, changeLabel, removeLabel, current, onRemove, onChange, className }: {
  /** Its button's id: a `Field`'s label (`htmlFor`) names it. */
  id?: string;
  /** Sends the chosen files with a form, under this name. */
  name?: string;
  /** The files it takes, as the browser's file field reads it: `.csv,text/csv`, `image/*`. */
  accept?: string;
  multiple?: boolean;
  /** A form isn't sent without a file. */
  required?: boolean;
  disabled?: boolean;
  /** What it says with nothing chosen (beside the button). */
  placeholder?: ReactNode;
  /** What it chooses, said to screen readers when no label names it. */
  label?: string;
  /** The choose button's words, with nothing chosen (the app's "Choose a file"). */
  chooseLabel?: string;
  /** The choose button's words once a file is chosen or stored (the app's "Change"). */
  changeLabel?: string;
  /** The remove button's words (the app's "Remove"). */
  removeLabel?: string;
  /** A file already stored: its name or URL. */
  current?: string;
  className?: string;
  /** Remove asked of the stored file (`current`): the app drops it. */
  onRemove?(): void;
  /** The files chosen, each time they change (none when removed). */
  onChange?(files: File[]): void;
}): ReactNode
```

### FileInputProps

```ts
import type { FileInputProps } from "pairz/web";
type FileInputProps = ComponentProps<typeof FileInput>
```

### Form

```ts
import { Form } from "pairz/web";
function Form({ onSubmit, gap, className, children, ...rest }: {
  gap?: Space;
  className?: string;
  children?: ReactNode;
  id?: string;
  aria-label?: string;
  aria-labelledby?: string;
  /** The form's own save, after its parts': given the values they handed up. */
  onSubmit?(values: Record<string, unknown>, form: HTMLFormElement): unknown;
} & FormAttributes): ReactNode
```

### FormProps

```ts
import type { FormProps } from "pairz/web";
type FormProps = ComponentProps<typeof Form>
```

### Grid

```ts
import { Grid } from "pairz/web";
function Grid({ as, columns, min, gap, align, collapse, className, style, hidden, children, ...rest }: {
  as?: LayoutElement;
  /** How many equal columns, or a template (`"1fr 2fr"`). Two by default. */
  columns?: number | string;
  /** As many columns as fit, each at least this wide (`"220px"`): over `columns`. */
  min?: string;
  gap?: Space;
  align?: Align;
  /** One column when the grid is narrower than this: `sm` (480px), `md` (720px), or never. */
  collapse?: "sm" | "md" | false;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<"div">, "className" | "children">): ReactNode
```

### GridItem

```ts
import { GridItem } from "pairz/web";
function GridItem({ span, as, className, style, children, ...rest }: {
  span?: number;
  as?: LayoutElement;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<"div">, "className" | "children">): ReactNode
```

A grid's child that spans more than one column (`span`).

### GridItemProps

```ts
import type { GridItemProps } from "pairz/web";
type GridItemProps = ComponentProps<typeof GridItem>
```

### GridProps

```ts
import type { GridProps } from "pairz/web";
type GridProps = ComponentProps<typeof Grid>
```

### Heading

```ts
import { Heading } from "pairz/web";
function Heading({ level, size, align, className, children, ...rest }: {
  level?: 1 | 2 | 3 | 4;
  /** Sized as another level's (an `h2` that looks like an `h3`). */
  size?: 1 | 2 | 3 | 4;
  /** Where its words sit, as `Text`'s do: a centred title over a centred subtitle. */
  align?: "start" | "center" | "end";
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<"h2">, "className" | "children">): ReactNode
```

### HeadingProps

```ts
import type { HeadingProps } from "pairz/web";
type HeadingProps = ComponentProps<typeof Heading>
```

### ICONS

```ts
import { ICONS } from "pairz/web";
const ICONS: IconName[]
```

Every icon's name, in order: what `IconName` takes.

Values: `activity`, `alert`, `archive`, `attach`, `ban`, `bell`, `bot`, `branch`, `building`, `chart`, `cart`, `chat`, `chat-round`, `check`, `check-circle`, `chevron`, `chevron-down`, `chevron-left`, `close`, `compose`, `computer`, `credit-card`, `copy`, `down`, `download`, `enter`, `external`, `eye`, `eye-off`, `file`, `folder`, `gift`, `globe`, `hash`, `home`, `image`, `info`, `invite`, `lock`, `mail`, `menu`, `mic`, `mic-off`, `more`, `move`, `note`, `panel`, `pause`, `pencil`, `person`, `play`, `piggy-bank`, `plus`, `refresh`, `restore`, `retry`, `search`, `selector`, `send`, `server`, `settings`, `share`, `shield`, `sidebar`, `signout`, `sparkles`, `stop`, `star`, `trash`, `tags`, `terminal`, `tool`, `users`, `waveform`.

### Icon

```ts
import { Icon } from "pairz/web";
function Icon({ name, drawing, src, size, filled, label, className }: Source & {
  size?: number;
  /** A named icon, filled with the text's colour instead of drawn in lines. */
  filled?: boolean;
  label?: string;
  className?: string;
}): ReactNode
```

### IconButton

```ts
import { IconButton } from "pairz/web";
function IconButton(props: IconButtonProps): ReactNode
```

### IconButtonProps

```ts
import type { IconButtonProps } from "pairz/web";
type IconButtonProps = Own & (({ href?: undefined } & Omit<ComponentProps<"button">, keyof Own | "children">) | ({ href: string } & Omit<ComponentProps<"a">, keyof Own | "children">))
```

### IconLike

```ts
import type { IconLike } from "pairz/web";
type IconLike = IconName | ReactElement
```

An icon a piece takes: one of the toolkit's by name, or an element (an app's own).

### IconName

```ts
import type { IconName } from "pairz/web";
type IconName = keyof typeof PATHS
```

A toolkit icon's name: one of `ICONS`. A name that isn't one (from data, or a guess) draws
`UNKNOWN_ICON`, a plain ring, and the console says so once per name.

### IconProps

```ts
import type { IconProps } from "pairz/web";
type IconProps = ComponentProps<typeof Icon>
```

### InlineEdit

```ts
import { InlineEdit } from "pairz/web";
function InlineEdit({ value, label, save, done, maxLength, size, className }: {
  value: string;
  /** What it is, said to screen readers: "The space's name". */
  label: string;
  maxLength?: number;
  size?: "sm" | "md" | "lg";
  className?: string;
  save(value: string): Promise<unknown>;
  done(): void;
}): ReactNode
```

### Input

```ts
import { Input } from "pairz/web";
function Input({ icon, end, addon, addonEnd, size, invalid, className, ...rest }: {
  icon?: IconLike;
  end?: ReactNode;
  /** Before the box, joined to it: words, a glyph or a control. */
  addon?: ReactNode;
  /** After the box, joined to it. */
  addonEnd?: ReactNode;
  size?: "sm" | "md" | "lg";
  invalid?: boolean;
  className?: string;
} & Omit<ComponentProps<"input">, "size">): ReactNode
```

### InputProps

```ts
import type { InputProps } from "pairz/web";
type InputProps = ComponentProps<typeof Input>
```

### ItemBack

```ts
import { ItemBack } from "pairz/web";
function ItemBack({ to, onBack }: {
  to: string;
  onBack: () => void;
}): ReactNode
```

Back to a list, above the item shown: "‹ Integrations".

### ItemLink

```ts
import { ItemLink } from "pairz/web";
function ItemLink({ item, className, children, label }: {
  item: string;
  className?: string;
  label?: string;
  children: ReactNode;
}): ReactNode
```

A link to an item: an address to copy or open elsewhere; a click opens it in place.

### Items

```ts
import type { Items } from "pairz/web";
type Items = {
  /** The item shown, if one is. */
  item?: string;
  /** Where an item is: a link's `href`. */
  href(item: string): string;
  /** Opens an item in place (a history step: Back comes back). */
  open(item: string): void;
  /** Back to the list. */
  back(): void;
}
```

What a section's View uses to open an item, and to know the one it shows.

### ItemsOf

```ts
import { ItemsOf } from "pairz/web";
function ItemsOf({ value, children }: {
  value: Items;
  children: ReactNode;
}): ReactNode
```

Gives a section's View what `useItems` answers.

### Justify

```ts
import type { Justify } from "pairz/web";
type Justify = "start" | "center" | "end" | "between"
```

Where the room left goes: things at the start, centre or end, or spread between them.

### Kbd

```ts
import { Kbd } from "pairz/web";
function Kbd({ children, className }: {
  children: ReactNode;
  className?: string;
}): ReactNode
```

### LazyView

```ts
import { LazyView } from "pairz/web";
function LazyView({ kind, item, hints, fallback }: {
  kind: string;
  item?: unknown;
  hints?: Record<string, unknown>;
  /** What shows until it's first ready: a quiet loader, or nothing (`null`) where a loader would jump. */
  fallback?: ReactNode;
}): ReactNode
```

### ListGroup

```ts
import { ListGroup } from "pairz/web";
function ListGroup({ items, flush, label, className, ...rest }: {
  items: ListGroupItem[];
  /** No border of its own: inside a card. */
  flush?: boolean;
  /** What the list is, said to screen readers. */
  label?: string;
  className?: string;
} & Omit<ComponentProps<"ul">, "className" | "children">): ReactNode
```

### ListGroupItem

```ts
import type { ListGroupItem } from "pairz/web";
type ListGroupItem = {
  /** Its key among the rows (its `href` by default). */
  key?: string;
  label: ReactNode;
  description?: ReactNode;
  icon?: IconLike;
  /** At its end: a badge, a count, the row's own buttons (beside its link, not in it). */
  end?: ReactNode;
  href?: string;
  /** The row of the page this is. */
  active?: boolean;
  disabled?: boolean;
  onSelect?(): void;
}
```

A row: where it goes or what it does, and what it says.

### ListGroupProps

```ts
import type { ListGroupProps } from "pairz/web";
type ListGroupProps = ComponentProps<typeof ListGroup>
```

### LiveClock

```ts
import { LiveClock } from "pairz/web";
function LiveClock({ format, timeZone, label, className }: {
  /** A pattern (`dd/MM/yyyy HH:mm:ss`), or a function of `YYYY-MM-DD HH:mm:ss`. */
  format?: string | ((at: string) => string);
  /** The app's time zone (IANA); the page's when not given. */
  timeZone?: string;
  /** What it is, said to screen readers before the time ("Shop time"). */
  label?: string;
  className?: string;
}): ReactNode
```

### LiveClockProps

```ts
import type { LiveClockProps } from "pairz/web";
type LiveClockProps = ComponentProps<typeof LiveClock>
```

### Logo

```ts
import { Logo } from "pairz/web";
function Logo({ variant, size, name, className }: {
  /** The mark alone, or the mark with the name. */
  variant?: "mark" | "full";
  /** Its height, in pixels. */
  size?: number;
  /** The app's name: said, or shown beside the mark when the theme draws no full logo. */
  name?: string;
  className?: string;
}): ReactNode
```

### LongText

```ts
import { LongText } from "pairz/web";
function LongText({ text, lines, className }: {
  text: string;
  lines?: number;
  className?: string;
}): ReactNode
```

### LongTextProps

```ts
import type { LongTextProps } from "pairz/web";
type LongTextProps = ComponentProps<typeof LongText>
```

### Markdown

```ts
import { Markdown } from "pairz/web";
function Markdown({ text, streaming, className }: {
  text: string;
  streaming?: boolean;
  className?: string;
}): ReactNode
```

### Menu

```ts
import { Menu } from "pairz/web";
function Menu({ label, icon, text, trigger, items, align, side, variant, size, className }: {
  /** What the menu is, said to screen readers (and the icon button's tooltip). */
  label: string;
  icon?: IconLike;
  /** A button with words instead of an icon (in elements of its own, to style or shorten them). */
  text?: ReactNode;
  items: (MenuItem | "separator")[];
  align?: "start" | "end";
  /** Under its button (or over it, when there's no room), or over it first. */
  side?: "top" | "bottom";
  variant?: "ghost" | "outline" | "secondary";
  size?: "sm" | "md" | "lg";
  /** The menu's box. */
  className?: string;
  /** A button of the front end's own instead (a person's row), given what opens the menu. */
  trigger?(props: MenuTrigger): ReactNode;
}): ReactNode
```

### MenuItem

```ts
import type { MenuItem } from "pairz/web";
type MenuItem = {
  label: string;
  icon?: IconLike;
  href?: string;
  tone?: "destructive";
  disabled?: boolean;
  shortcut?: string;
  onSelect?(): void;
}
```

### MenuProps

```ts
import type { MenuProps } from "pairz/web";
type MenuProps = ComponentProps<typeof Menu>
```

### MenuTrigger

```ts
import type { MenuTrigger } from "pairz/web";
type MenuTrigger = {
  ref: Ref<HTMLButtonElement>;
  popoverTarget: string;
  aria-haspopup: "menu";
  aria-expanded: boolean;
  aria-controls: string;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
}
```

What a menu's own button is given: spread them on a button.

### MultiPicker

```ts
import { MultiPicker } from "pairz/web";
function MultiPicker<T extends string>({ label, values, options, onChange, none, search, id, name, size, side, align, disabled, addon, addonEnd, className }: Common<T> & {
  values: T[];
  /** What the button says while nothing is ticked ("None chosen"). */
  none?: string;
  onChange(values: T[]): void;
}): ReactNode
```

Several choices of a list, ticked.

### MultiPickerProps

```ts
import type { MultiPickerProps } from "pairz/web";
type MultiPickerProps<T extends string = string> = Parameters<typeof MultiPicker>[0]
```

### NavItem

```ts
import { NavItem } from "pairz/web";
function NavItem({ href, onClick, icon, leading, end, description, current, quiet, title, className, children, ...aria }: {
  href?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  icon?: IconLike;
  leading?: ReactNode;
  end?: ReactNode;
  description?: ReactNode;
  current?: "page" | "location";
  quiet?: boolean;
  title?: string;
  className?: string;
  children: ReactNode;
  aria-expanded?: boolean;
  aria-controls?: string;
}): ReactNode
```

### NoPrint

```ts
import { NoPrint } from "pairz/web";
function NoPrint({ as, className, children }: {
  as?: "div" | "span";
  className?: string;
  children?: ReactNode;
}): ReactNode
```

What a page shows on screen, and never on paper.

### Notice

```ts
import { Notice } from "pairz/web";
function Notice({ tone, title, icon, action, role, className, children }: {
  tone?: "info" | "success" | "warning" | "destructive" | "neutral";
  title?: ReactNode;
  icon?: IconLike | false;
  action?: ReactNode;
  role?: "alert" | "status";
  className?: string;
  children?: ReactNode;
}): ReactNode
```

### NoticeProps

```ts
import type { NoticeProps } from "pairz/web";
type NoticeProps = ComponentProps<typeof Notice>
```

### PAGE_SIZES

```ts
import { PAGE_SIZES } from "pairz/web";
const PAGE_SIZES: number[]
```

The page sizes a table offers, by default.

### PAIRZ_ABOUT

```ts
import { PAIRZ_ABOUT } from "pairz/web";
const PAIRZ_ABOUT: SignInAbout
```

Pairz's pitch: what an app that says nothing shows.

### Page

```ts
import { Page } from "pairz/web";
function Page({ title, heading, id, description, icon, leading, back, badges, actions, align, printHeader, density, width, className, children }: {
  title: ReactNode;
  /** The title's level: `h1` for a page, `h2` in a panel, unless given. */
  heading?: "h1" | "h2" | "h3";
  /** The title's id (the section is labelled by it): one of its own, unless given. */
  id?: string;
  description?: ReactNode;
  /** An icon before the title, in a soft tile. */
  icon?: IconName;
  /** Anything before the title instead: an avatar. */
  leading?: ReactNode;
  /** A link back to where this came from, over the title. */
  back?: {
    href: string;
    label: string;
  };
  /** Labels after the title (`Badge`s). */
  badges?: ReactNode;
  /** What to do here, at the title's end (`Button`s). */
  actions?: ReactNode;
  /** Where the header's title and description sit: `center` puts them in the middle. */
  align?: "start" | "center";
  /** Keep the header (title and actions) on a printed page: left out of print by default. */
  printHeader?: boolean;
  density?: "full" | "panel";
  /** How wide what it holds may grow, in `full` density. */
  width?: "md" | "lg" | "full";
  className?: string;
  children?: ReactNode;
}): ReactNode
```

### PageProps

```ts
import type { PageProps } from "pairz/web";
type PageProps = ComponentProps<typeof Page>
```

### PageSize

```ts
import type { PageSize } from "pairz/web";
type PageSize = "a4" | "a4-landscape" | "letter" | "receipt" | [number, number] | { width: number; height: number | "fit" }
```

A page's size in points: a name, `[width, height]`, or a width and `"fit"` (as tall as what's on it).

### Pagination

```ts
import { Pagination } from "pairz/web";
function Pagination({ total, state, onState, sizes, showSinglePageSize, className }: {
  /** How many rows there are in all. */
  total: number;
  /** Where it is: `offset` and `limit` (the rest is kept as it is). */
  state: TableState;
  /** The page sizes to choose from (`false`: no choosing). */
  sizes?: number[] | false;
  /** Show the size menu even if there is a single choice. */
  showSinglePageSize?: boolean;
  className?: string;
  onState(state: TableState): void;
}): ReactNode
```

### PaginationProps

```ts
import type { PaginationProps } from "pairz/web";
type PaginationProps = ComponentProps<typeof Pagination>
```

### Palette

```ts
import { Palette } from "pairz/web";
function Palette({ sources, hints, own, placeholder }: {
  /** Front ends' lists: Views that return groups for what's typed (the `palette` resource). */
  sources: { view: string }[];
  /** Where the person is, for every View it shows; `search`, what's typed, is added. */
  hints: Record<string, unknown>;
  /** The page's own groups, ranked with the rest. */
  own?: PaletteGroup[];
  placeholder?: string;
}): ReactNode
```

### PaletteControl

```ts
import type { PaletteControl } from "pairz/web";
type PaletteControl = {
  /** What's typed. */
  search: string;
  /** Opens a step over this one. */
  push(step: PaletteStep): void;
  /** Back to the step before; from the first, it closes. */
  back(): void;
  close(): void;
  /** Hands `value` to the nearest step that asked for one (its `pick`, with this palette): a space picked, for a move there. What it returns, the item's `run` does. */
  pick(value: unknown): Promise<unknown>;
  /** Closes the palette and shows a View in a dialog instead: a form (inviting someone). */
  dialog(shown: PaletteDialog): void;
}
```

What an item (or a step's View) may do with the palette while it's chosen.

### PaletteDialog

```ts
import type { PaletteDialog } from "pairz/web";
type PaletteDialog = {
  title: string;
  description?: string;
  view: string;
  item?: unknown;
  hints?: Record<string, unknown>;
  size?: "sm" | "md" | "lg";
}
```

A View shown in a dialog, from the palette.

### PaletteGroup

```ts
import type { PaletteGroup } from "pairz/web";
type PaletteGroup = {
  /** Its heading; none for a step's plain list. */
  title: string;
  /** Where it goes, lowest first; while searching, the best match goes first. */
  order?: number;
  /** At most this many show. */
  limit?: number;
  items: PaletteItem[];
}
```

Items under a heading. Groups with the same heading, from several front ends, are one.

### PaletteItem

```ts
import type { PaletteItem } from "pairz/web";
type PaletteItem = {
  /** Unique in the palette (`space:<id>`): what keeps it chosen while the list changes. */
  key: string;
  label: string;
  icon?: IconName;
  /** Before the label instead of an icon: an avatar. */
  leading?: ReactNode;
  /** A quieter word after the label: where it is, what it is. */
  description?: string;
  /** More words it's found by (what a chat said). */
  keywords?: string[];
  /** Where choosing it goes … */
  href?: string;
  /** … the step it opens (a space to move to) … */
  step?: PaletteStep;
  tone?: "destructive";
  disabled?: boolean;
  /** A key that does it too, as shown: "⌘K". */
  shortcut?: string;
  /** … or what it does. While a promise it returns is pending, the item is busy; settled, the palette closes (unless it opened a step or a dialog); failed, it says why and stays. */
  run?(palette: PaletteControl): unknown;
}
```

One thing to choose.

### PaletteStep

```ts
import type { PaletteStep } from "pairz/web";
type PaletteStep = {
  /** What it's for, beside the field. */
  title: string;
  placeholder?: string;
  /** What the field starts with: a name to change. */
  value?: string;
  /** Under the field: what choosing here does. Words, or what says them (a `LazyView`: who'll see a move, read once it's asked). */
  note?: ReactNode;
  /** The View that lists its items (it returns groups), with its item and hints (and `search`) … */
  view?: string;
  item?: unknown;
  hints?: Record<string, unknown>;
  /** Whether what's typed filters its items: not when it's a name being typed. */
  filter?: boolean;
  /** A question to answer (archive it?): no field, only its choices, the first chosen by Enter. */
  confirm?: boolean;
  /** … or its items, for what's typed. */
  items?(search: string): PaletteGroup[];
  /** What a picked value does: a space picked, the move there; or, with the palette, a question first (`palette.push`: who'll see it there?). */
  pick?(value: unknown, palette: PaletteControl): unknown;
}
```

A list of its own, over the one before: "Move “Plan” to…", then the spaces.

### Part

```ts
import { Part } from "pairz/web";
function Part({ part }: {
  part: Observed;
}): ReactNode
```

### PartAnswer

```ts
import type { PartAnswer } from "pairz/web";
type PartAnswer = Record<string, unknown> | false | void | undefined
```

What a part's handler gives back: values for the form's own, `false` to stop, or nothing.

### PartSubmit

```ts
import type { PartSubmit } from "pairz/web";
type PartSubmit = (form: HTMLFormElement) => PartAnswer | Promise<PartAnswer>
```

A part's handler, given the form's element.

### PdfFont

```ts
import type { PdfFont } from "pairz/web";
type PdfFont = "regular" | "bold" | "italic" | "bold-italic"
```

Helvetica's four faces, and their names in a page's resources.

### PdfImage

```ts
import type { PdfImage } from "pairz/web";
type PdfImage = {
  width: number;
  height: number;
  bits: number;
  colors: 1 | 3 | 4;
  filter: "FlateDecode" | "DCTDecode";
  data: Uint8Array;
  palette?: Uint8Array;
  predictor?: boolean;
  inverted?: boolean;
  alpha?: Uint8Array;
}
```

A PNG or JPEG prepared by pdfImage. Reuse it wherever a document draws the same logo.

### PdfOptions

```ts
import type { PdfOptions } from "pairz/web";
type PdfOptions = {
  /** A line over the table, on the first page. */
  title?: string;
  /** Rotates the paper to landscape or portrait. Named paper defaults to landscape. */
  orientation?: "landscape" | "portrait";
  /** The header band's colour, and its text's. */
  headerColor?: string;
  headerText?: string;
  /** Every other row's colour (`null`: none). */
  stripeColor?: string | null;
  /** Points, 9 by default. */
  fontSize?: number;
}
```

How the PDF looks: its page, its title, and its colours (`#rrggbb`).

### Phrase

```ts
import type { Phrase } from "pairz/web";
type Phrase = string | Partial<Record<Intl.LDMLPluralRule, string>>
```

A phrase, or its forms by plural category (chosen by the `count` blank).

### Picker

```ts
import { Picker } from "pairz/web";
function Picker<T extends string>({ label, value, options, onChange, placeholder, search, id, name, size, side, align, disabled, addon, addonEnd, className }: Common<T> & {
  value: T | undefined;
  /** What the button says while nothing is chosen. */
  placeholder?: string;
  onChange(value: T): void;
}): ReactNode
```

One choice of a list.

### PickerOption

```ts
import type { PickerOption } from "pairz/web";
type PickerOption<T extends string = string> = {
  value: T;
  label: string;
}
```

One option: its value, and what it says.

### PickerProps

```ts
import type { PickerProps } from "pairz/web";
type PickerProps<T extends string = string> = Parameters<typeof Picker>[0]
```

### Picture

```ts
import type { Picture } from "pairz/web";
type Picture = Drawing | string
```

A drawing, or the path of an image file.

### Popover

```ts
import { Popover } from "pairz/web";
function Popover({ label, trigger, side, align, width, className, children }: {
  /** What it is, said to screen readers. */
  label: string;
  side?: Placement["side"];
  align?: Placement["align"];
  /** Its width, in pixels (300 by default). */
  width?: number;
  className?: string;
  children: ReactNode | ((close: () => void, open: boolean) => ReactNode);
  trigger(props: PopoverTrigger): ReactNode;
}): ReactNode
```

### PopoverProps

```ts
import type { PopoverProps } from "pairz/web";
type PopoverProps = ComponentProps<typeof Popover>
```

### PopoverTrigger

```ts
import type { PopoverTrigger } from "pairz/web";
type PopoverTrigger = {
  ref: Ref<HTMLButtonElement>;
  popoverTarget: string;
  aria-haspopup: "dialog";
  aria-expanded: boolean;
  aria-controls: string;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
}
```

What the trigger is given: spread them on a button.

### Preset

```ts
import type { Preset } from "pairz/web";
type Preset = typeof PRESETS[number]
```

One of the standard ranges.

### PrintOnly

```ts
import { PrintOnly } from "pairz/web";
function PrintOnly({ as, className, children }: {
  as?: "div" | "span";
  className?: string;
  children?: ReactNode;
}): ReactNode
```

What a page shows on paper only.

### ProductBarcode

```ts
import { ProductBarcode } from "pairz/web";
function ProductBarcode({ value, width, height, caption, quiet, set, format, check, className }: BarcodeProps & BarcodeOptions): ReactNode
```

Draws a scannable SVG with an optional human-readable caption.

### PushState

```ts
import type { PushState } from "pairz/web";
type PushState = "on" | "off" | "blocked" | "install" | "unsupported"
```

### Radio

```ts
import { Radio } from "pairz/web";
function Radio({ label, className, ...rest }: {
  label?: ReactNode;
  className?: string;
} & Omit<ComponentProps<"input">, "type">): ReactNode
```

### RadioProps

```ts
import type { RadioProps } from "pairz/web";
type RadioProps = ComponentProps<typeof Radio>
```

### RailItem

```ts
import { RailItem } from "pairz/web";
function RailItem(props: RailItemProps): ReactNode
```

### RailItemProps

```ts
import type { RailItemProps } from "pairz/web";
type RailItemProps = Own & (({ href?: undefined } & Omit<ComponentProps<"button">, keyof Own | "children">) | ({ href: string } & Omit<ComponentProps<"a">, keyof Own | "children">))
```

### RangePreset

```ts
import type { RangePreset } from "pairz/web";
type RangePreset = {
  key?: string;
  label: string;
  range: DateRange;
}
```

A range a picker offers by name: its words, and its days.

### RecordChange

```ts
import type { RecordChange } from "pairz/web";
type RecordChange<T> = { kind: "create"; values: T } | { kind: "update"; _id: string; set: Record<string, unknown>; unset: string[]; update: RecordUpdate; record: T & { _id: string } }
```

A `RecordDialog`'s save: a new record's values, or what changed in a stored one.

### RecordDialog

```ts
import { RecordDialog } from "pairz/web";
function RecordDialog<T extends object = Record<string, unknown>>(props: RecordDialogProps<T>): ReactNode
```

A record in a dialog, to add or to edit (see the top of this file).

### RecordDialogProps

```ts
import type { RecordDialogProps } from "pairz/web";
type RecordDialogProps<T extends object> = {
  /** Whether it's open: `true` by default, for a dialog View shown at an address. */
  open?: boolean;
  title: ReactNode;
  /** Words under the title. */
  description?: ReactNode;
  /** The stored record to edit, live; without it, a new one. Another `_id` is another draft. */
  record?: T & {
    _id: string;
  };
  /** A new record's starting values (not used with `record`). */
  defaults?: Partial<T>;
  /** What a toast says once it's saved: "Customer saved." */
  toast?: ReactNode;
  /** People's words for a refused field, by its name or dot path (a schema's are for developers). */
  errors?: Record<string, ReactNode>;
  /** The save button's words: "Save". */
  saveLabel?: ReactNode;
  /** The cancel button's words: "Cancel". */
  cancelLabel?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Near the top (the default: a form that grows stays put), or centred. */
  placement?: "center" | "top";
  /** The form's id: Save, in the footer, submits it by its id. */
  id?: string;
  /** The form's fields, given `form`: `Field`s whose controls take its binders. */
  children(form: RecordForm<T>): ReactNode;
  /** Saves it: `insertOne`, `updateOne({ _id }, change.update)` or an Action. */
  onSave(change: RecordChange<T>, form: HTMLFormElement): unknown;
  /** It's done (Cancel, Escape, the backdrop, ×, a save): once. Closing it yourself, never. */
  onClose(): void;
}
```

A `RecordDialog`'s props.

### RecordForm

```ts
import type { RecordForm } from "pairz/web";
type RecordForm<T> = {
  /** The record as the form shows it: the stored record (or the defaults), with the edits made. */
  record: Partial<T>;
  /** A save is under way. */
  saving: boolean;
  /** For an `Input`, a `Textarea` or a `Select`: the text. Emptied, the field is cleared. */
  text(name: string): TextBinding;
  /** For a number `Input`: its text while typed, a number once saved. Emptied, it's cleared. */
  number(name: string): TextBinding & { type: "number"; step: "any" };
  /** For a `Checkbox` or a `Switch`: `true` or `false`, never cleared. */
  checked(name: string): CheckedBinding;
  /** For one `Radio` of a choice: checked while the field is `option`, which choosing it sets. */
  radio(name: string, option: string): CheckedBinding & { value: string };
  /** For a `Picker`, `DatePicker` or `DateTimePicker`: `undefined`, `null` or `""` clears it. */
  value<V = string>(name: string): { value: NoInfer<V> | undefined; onChange(value: NoInfer<V> | null | undefined): void };
  /** For a control of several values (`TagsInput`, `MultiPicker`): emptied, it's the empty list. */
  list<V = string>(name: string): { values: NoInfer<V>[]; onChange(values: NoInfer<V>[]): void };
  /** A field as the form has it, for a control of the app's own. */
  get(name: string): unknown;
  /** Sets a field from a control of the app's own: `undefined` clears it, and `null` is a value. */
  set(name: string, value: unknown): void;
  /** The last refusal's words for this field or one inside it, for its `Field`'s `error`. */
  error(name: string): ReactNode | undefined;
}
```

What a `RecordDialog`'s fields bind to: its draft, by field name or dot path (`address.city`).
Spread a binder on its control: `<Input {...control} {...form.text("name")} />`. Bind each
field once; `_id` isn't a field.

### RecordUpdate

```ts
import type { RecordUpdate } from "pairz/web";
type RecordUpdate = { $set: Record<string, unknown> } | { $unset: Record<string, ""> } | { $set: Record<string, unknown>; $unset: Record<string, ""> }
```

A MongoDB update of what changed: `$set` and `$unset`, each only when it has fields, never
empty. For `updateOne({ _id: change._id }, change.update)`.

### ResizeHandle

```ts
import { ResizeHandle } from "pairz/web";
function ResizeHandle({ label, value, min, max, onChange, onReset, edge, className }: {
  /** What it resizes, said to screen readers: "Panel width". */
  label: string;
  value: number;
  min: number;
  max: number;
  edge?: "start" | "end";
  className?: string;
  onChange(value: number): void;
  onReset?(): void;
}): ReactNode
```

### RowKey

```ts
import type { RowKey } from "pairz/web";
type RowKey = string | number
```

A row's identity: what `rowKey` gives, and what ticked rows are.

### RowsEditor

```ts
import { RowsEditor } from "pairz/web";
function RowsEditor<R>({ rows, onChange, make, render, rowKey, rowLabel, error, min, max, label, addLabel, add, removeIcon, removeLabel, className }: {
  rows: readonly R[];
  /** The fewest rows: none by default. */
  min?: number;
  /** The most rows: no limit by default. */
  max?: number;
  /** What the rows are, said to screen readers ("Tax codes"). */
  label?: string;
  /** The add button's words ("Add a row" by default). */
  addLabel?: string;
  /** The buttons that add a row, one after each row and "Add a row" at the end (yes). */
  add?: boolean;
  /** The remove button's icon (a trash). */
  removeIcon?: IconLike;
  /** The remove button's words, said to screen readers: fixed, or from the row ("Remove row 1"). */
  removeLabel?: string | ((row: R, index: number) => string);
  className?: string;
  onChange(rows: R[]): void;
  /** A new row, as "add" puts it in. */
  make(): R;
  /** A row's fields: the row, its place, and how to change it. */
  render(row: R, index: number, set: (row: R) => void): ReactNode;
  /** A row's own key (its id), when it has one. */
  rowKey?(row: R, index: number): string | number;
  /** A row's name: "Row 1" by default. */
  rowLabel?(row: R, index: number): ReactNode;
  /** What's wrong with a row, shown under its fields; nothing when it's right. */
  error?(row: R, index: number): ReactNode | undefined;
}): ReactNode
```

### RowsEditorProps

```ts
import type { RowsEditorProps } from "pairz/web";
type RowsEditorProps<R> = Parameters<typeof RowsEditor>[0]
```

### SIGN_IN_WORDS

```ts
import { SIGN_IN_WORDS } from "pairz/web";
const SIGN_IN_WORDS: {
  signIn: string;
  or: string;
  signingIn: string;
  opening: string;
  personalOrg: string;
  noWay: string;
  failed: string;
  offline: string;
  ledeGoogleEmail: string;
  ledeEmail: string;
  ledeGoogleDev: string;
  ledeGoogle: string;
  ledeDev: string;
  ledePassword: string;
  googleFailed: string;
  devLabel: string;
  devHint: string;
  devInvalid: string;
  devPlaceholder: string;
  devSubmit: string;
  devSubmitBeside: string;
  devInstead: string;
  devNote: string;
  identifier: string;
  identifierPlaceholder: string;
  identifierInstead: string;
  enterIdentifier: string;
  wrongIdentifier: string;
  email: string;
  emailPlaceholder: string;
  password: string;
  newPassword: string;
  name: string;
  nameHint: string;
  namePlaceholder: string;
  code: string;
  codeLabel: string;
  showPassword: string;
  hidePassword: string;
  capsLock: string;
  atLeast: string;
  forgot: string;
  signingInBusy: string;
  newHere: string;
  createAccount: string;
  back: string;
  signUpTitle: string;
  signUpLede: string;
  signUp: string;
  signUpBusy: string;
  haveAccount: string;
  codeTitle: string;
  codeLede: string;
  confirmFirst: string;
  confirm: string;
  confirmBusy: string;
  otherEmail: string;
  noCode: string;
  newCode: string;
  newCodeIn: string;
  codeSent: string;
  codeInstead: string;
  codeSignInLede: string;
  codeNotSent: string;
  forgotTitle: string;
  forgotLede: string;
  sendCode: string;
  sending: string;
  resetTitle: string;
  resetLede: string;
  reset: string;
  saving: string;
  noResetCode: string;
  resetCode: string;
  resetCodeIn: string;
  inviteTitle: string;
  inviteOpening: string;
  inviteLede: string;
  invite: string;
  toSignIn: string;
  enterEmail: string;
  enterPassword: string;
  tooShort: string;
  enterCode: string;
  wrongPassword: string;
  wrongCode: string;
  linkExpired: string;
  tooMany: string;
  notSent: string;
  byInvitation: string;
  legal: string;
  legalTerms: string;
  legalPrivacy: string;
  terms: string;
  privacy: string;
}
```

Every phrase the sign-in page shows, in English.

### STANDARD_PRESETS

```ts
import { STANDARD_PRESETS } from "pairz/web";
const STANDARD_PRESETS: Preset[]
```

The standard ranges a picker offers when given `presets: true`.

Values: `today`, `yesterday`, `last7Days`, `last30Days`, `thisMonth`, `lastMonth`, `thisYear`, `lastYear`, `allTime`.

### Say

```ts
import type { Say } from "pairz/web";
type Say<K extends string> = {
  (key: K, blanks?: Blanks): string;
  nodes(key: K, blanks: Record<string, ReactNode>): ReactNode;
}
```

Says a word of one front end: its phrase, in the app's words or the English, blanks filled.
`say.nodes` fills blanks with elements (`<b>`, a link), for a phrase that wraps one: the
language decides where it goes in the sentence.

### Scheme

```ts
import type { Scheme } from "pairz/web";
type Scheme = "system" | "light" | "dark"
```

Light or dark, as the person chooses (System, Light, Dark): kept in a
cookie, `pairz-scheme`, beside the page's language, so the server draws the
page in it from the first paint (`<html data-theme>`, see server.ts), and
set on the page at once when they change it. System follows the device.
A theme without a dark side is light whatever is chosen.

### Screen

```ts
import { Screen } from "pairz/web";
function Screen({ footer, className, children, ...rest }: {
  /** What sits at the window's foot (a copyright line, links). */
  footer?: ReactNode;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<"div">, "className" | "children">): ReactNode
```

### ScreenProps

```ts
import type { ScreenProps } from "pairz/web";
type ScreenProps = ComponentProps<typeof Screen>
```

### Select

```ts
import { Select } from "pairz/web";
function Select({ size, addon, addonEnd, placeholder, className, children, ...rest }: {
  size?: "sm" | "md" | "lg";
  /** Before the box, joined to it: words, a glyph or a control. */
  addon?: ReactNode;
  /** After the box, joined to it. */
  addonEnd?: ReactNode;
  /** A first option of no value (`""`): what the box says while nothing is chosen. */
  placeholder?: string;
  className?: string;
} & Omit<ComponentProps<"select">, "size">): ReactNode
```

### SelectProps

```ts
import type { SelectProps } from "pairz/web";
type SelectProps = ComponentProps<typeof Select>
```

### Sheet

```ts
import type { Sheet } from "pairz/web";
type Sheet = {
  headers: string[];
  rows: (string | number)[][];
}
```

The string and number cells accepted by the built-in file functions.

### SignInAbout

```ts
import type { SignInAbout } from "pairz/web";
type SignInAbout = {
  headline: string;
  quiet?: string;
  points?: SignInPoint[];
}
```

The panel beside the form: a headline, its quieter end, and the points under it.

### SignInPage

```ts
import type { SignInPage } from "pairz/web";
type SignInPage = {
  /** Phrases, by key (see `SIGN_IN_WORDS`): those given replace the English ones. */
  words?: Partial<SignInWords>;
  /** The panel beside the form, whole; `null`: none, the form alone. */
  about?: SignInAbout | null;
  /** Its terms of service and privacy policy, linked under the ways in ("By continuing, you agree to the …"), as Google's sign-in review asks; without them, nothing shows. */
  legal?: SignInLegal | null;
}
```

The `signInPage` resource: what an app's sign-in page says.

### SignInPoint

```ts
import type { SignInPoint } from "pairz/web";
type SignInPoint = {
  icon?: IconName;
  title: string;
  text?: string;
}
```

One point the panel beside the form makes: an icon, a title, and a line under it.

### SignInWords

```ts
import type { SignInWords } from "pairz/web";
type SignInWords = typeof SIGN_IN_WORDS
```

### Skeleton

```ts
import { Skeleton } from "pairz/web";
function Skeleton({ as, height, width, radius, className }: {
  as?: "div" | "li" | "span";
  height?: number | string;
  width?: number | string;
  radius?: "sm" | "md" | "lg" | "xl" | "full";
  className?: string;
}): ReactNode
```

### SkeletonProps

```ts
import type { SkeletonProps } from "pairz/web";
type SkeletonProps = ComponentProps<typeof Skeleton>
```

### Space

```ts
import type { Space } from "pairz/web";
type Space = "none" | "xs" | "sm" | "md" | "lg" | "xl" | "2xl"
```

A step of the spacing scale.

### Spacer

```ts
import { Spacer } from "pairz/web";
function Spacer({ className, ...rest }: Omit<ComponentProps<"span">, "children">): ReactNode
```

The room left in a row: what follows it goes to the row's end.

### Spinner

```ts
import { Spinner } from "pairz/web";
function Spinner({ variant, size, label, className }: {
  variant?: "ring" | "dots";
  /** The ring's width, or each dot's (16 and 6 pixels by default). */
  size?: number;
  label?: string;
  className?: string;
}): ReactNode
```

### SpinnerProps

```ts
import type { SpinnerProps } from "pairz/web";
type SpinnerProps = ComponentProps<typeof Spinner>
```

### Split

```ts
import { Split } from "pairz/web";
function Split({ aside, side, width, sticky, stacked, label, className, hidden, children, ...rest }: {
  /** What's beside the main column. */
  aside: ReactNode;
  /** Which side it's on. */
  side?: "start" | "end";
  width?: "sm" | "md" | "lg";
  /** It stays in view as the main column scrolls. */
  sticky?: boolean;
  /** Where it goes when the two stack. */
  stacked?: "aside-first" | "aside-last";
  /** What the aside is, said to screen readers ("Summary"). */
  label?: string;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<"div">, "className" | "children">): ReactNode
```

### SplitProps

```ts
import type { SplitProps } from "pairz/web";
type SplitProps = ComponentProps<typeof Split>
```

### Stack

```ts
import { Stack } from "pairz/web";
function Stack({ as, direction, gap, align, justify, wrap, className, children, ...rest }: {
  as?: LayoutElement;
  direction?: "column" | "row";
  gap?: Space;
  align?: Align;
  justify?: Justify;
  wrap?: boolean;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<"div">, "className" | "children" | "autoComplete"> & FormAttributes): ReactNode
```

### StackProps

```ts
import type { StackProps } from "pairz/web";
type StackProps = ComponentProps<typeof Stack>
```

### Switch

```ts
import { Switch } from "pairz/web";
function Switch({ checked, onChange, on, off, label, size, joined, className, ...rest }: {
  checked: boolean;
  /** What it says while on (the words are shown beside the thumb). */
  on?: ReactNode;
  /** What it says while off. */
  off?: ReactNode;
  /** What it is, said to screen readers, when nothing on the page labels it. */
  label?: string;
  size?: "sm" | "md" | "lg";
  /** Joined to a field at its end (or start): the field's height, square on that side. */
  joined?: "start" | "end";
  className?: string;
  onChange(checked: boolean): void;
} & Omit<ComponentProps<"button">, "onChange" | "role" | "aria-checked" | "type" | "children">): ReactNode
```

### SwitchProps

```ts
import type { SwitchProps } from "pairz/web";
type SwitchProps = ComponentProps<typeof Switch>
```

### Tab

```ts
import type { Tab } from "pairz/web";
type Tab<T extends string> = {
  value: T;
  label: ReactNode;
  icon?: IconLike;
  count?: number;
  /** Where choosing it goes, as a link. */
  href?: string;
  /** Its name on hover, for a tab that shows only its icon. */
  title?: string;
}
```

### TableExportFormat

```ts
import type { TableExportFormat } from "pairz/web";
type TableExportFormat = {
  label: string;
  extension: string;
  type: string;
  serialize(sheet: TableExportSheet, name: string, options: TableExportOptions): string | Uint8Array;
}
```

Add one of these to formats, keyed by its name, to offer a file anywhere a table is exported.

### TableExportFormats

```ts
import { TableExportFormats } from "pairz/web";
const TableExportFormats: Context<Record<string, TableExportFormat>>
```

Provide named formats around the app's screens. A table may add or replace them locally.

### TableExportOptions

```ts
import type { TableExportOptions } from "pairz/web";
type TableExportOptions = ExportOptions & {
  /** CSV and text delimiters, quoting and line endings. Defaults preserve the quoted CSV format. */
  csv?: {
    quote?: "always" | "needed";
    delimiter?: string;
    lineEnding?: "\n" | "\r\n" | "\r";
    finalNewline?: boolean;
    header?: boolean;
  };
  /** The SQL INSERT target, the file's base name by default. */
  tableName?: string;
  /** What a table's cells are in its files. `display`, the default: each column's text, what the screen shows. `typed`, asked for: the field at the column's key when it's a number or a boolean, else the column's text, so a column with a `text` of its own exports the field it formats (`1250` where the screen shows `$12.50`, `2` where it shows "Paid"). `raw`: the field at the column's key, whatever it is. */
  values?: "display" | "typed" | "raw";
  /** Add or replace named formats for this export. */
  formats?: Record<string, TableExportFormat>;
  /** The PDF's page layout, title, logo and colours. */
  pdf?: TablePdfOptions;
}
```

Settings for a table file, including custom formats and print layout.

### TableExportSheet

```ts
import type { TableExportSheet } from "pairz/web";
type TableExportSheet<Cell extends ExportCell = ExportCell> = {
  headers: string[];
  keys?: string[];
  rows: Cell[][];
  footerRows?: ExportCell[][];
}
```

The visible headers, body and optional totals. A table also supplies the matching column keys.

### TablePdfOptions

```ts
import type { TablePdfOptions } from "pairz/web";
type TablePdfOptions = PdfOptions & {
  /** Multiple title lines, in place of title. */
  titleLines?: string[];
  /** Smaller lines under the title, on the first page. */
  subtitle?: string | string[];
  /** Paper in points. Named paper defaults to landscape, a pair keeps its given orientation. */
  size?: "a4" | "letter" | [number, number];
  /** Columns by key or in exported order. Widths are points. Unspecified columns share what remains. */
  columns?: Record<string, PdfColumn> | PdfColumn[];
  /** A prepared logo beside the first page's title. Width and height are in points. */
  headerImage?: {
    image: PdfImage;
    width: number;
    height: number;
  };
}
```

A table file's page, heading and exported columns.

### TableState

```ts
import type { TableState } from "pairz/web";
type TableState = {
  search: string;
  sort?: string;
  order: "asc" | "desc";
  offset: number;
  limit: number;
}
```

What a table shows: the search, the column it's sorted by and which way,
and the page (`offset` rows on, `limit` of them). A server-paged table's
query reads it.

### TableToolbarLayout

```ts
import type { TableToolbarLayout } from "pairz/web";
type TableToolbarLayout = {
  start?: TableToolbarPart[];
  end?: TableToolbarPart[];
}
```

Where the toolbar's parts sit, and in what order: `start` from the toolbar's start, `end`
pushed to its end. A part neither lists isn't shown.

### TableToolbarPart

```ts
import type { TableToolbarPart } from "pairz/web";
type TableToolbarPart = "content" | "actions" | "search" | "columns" | "export"
```

The toolbar's parts, each once, in the order its side lists them.

### Tabs

```ts
import { Tabs } from "pairz/web";
function Tabs<T extends string>({ label, value, onChange, tabs, variant, justified, panel, className }: {
  label: string;
  value: T;
  tabs: Tab<NoInfer<T>>[];
  variant?: "segmented" | "line";
  /** As wide as their box, each tab an equal share. */
  justified?: boolean;
  panel?: string;
  className?: string;
  onChange(value: NoInfer<T>): void;
}): ReactNode
```

### TabsProps

```ts
import type { TabsProps } from "pairz/web";
type TabsProps<T extends string = string> = Parameters<typeof Tabs>[0]
```

### TagsInput

```ts
import { TagsInput } from "pairz/web";
function TagsInput({ values, onChange, label, id, name, placeholder, disabled, className }: {
  values: string[];
  /** What the field is, said to screen readers, when no `<label>` names it. */
  label?: string;
  /** The typing place's id, for a `<label htmlFor>`. */
  id?: string;
  /** Sends the tags with a form, one comma-separated value under this name. */
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  onChange(values: string[]): void;
}): ReactNode
```

### TagsInputProps

```ts
import type { TagsInputProps } from "pairz/web";
type TagsInputProps = ComponentProps<typeof TagsInput>
```

### Terminal

```ts
import { Terminal } from "pairz/web";
function Terminal({ session, label, historyKey, autoFocus, className }: {
  session: TerminalSession;
  /** What it is, said to screen readers. */
  label?: string;
  /** Where its history is kept in the browser: one per shell, say. */
  historyKey?: string;
  autoFocus?: boolean;
  className?: string;
}): ReactNode
```

### TerminalOutput

```ts
import type { TerminalOutput } from "pairz/web";
type TerminalOutput = {
  /** Aborted when the terminal goes (what runs may go on; the terminal stops listening). */
  signal: AbortSignal;
  /** What it printed. */
  write(text: string): void;
  /** What went wrong (its stderr), in the error tone. */
  error(text: string): void;
  /** A quiet line of the terminal's own, on a line of its own: how it ended, why it can't. */
  note(text: string): void;
}
```

Where a running line's output goes.

### TerminalSession

```ts
import type { TerminalSession } from "pairz/web";
type TerminalSession = {
  /** Where you are, shown before what you type; asked each time the prompt shows. */
  prompt(): string;
  /** Runs a line entered at the prompt; it resolves when it's done. */
  run(line: string, out: TerminalOutput): Promise<void>;
  /** A line typed while one runs: its input. */
  input?(line: string, out: TerminalOutput): void | Promise<void>;
  /** Ctrl+C while one runs. */
  interrupt?(out: TerminalOutput): void | Promise<void>;
  /** What it does first, as a line run would; it resolves when that's done. */
  start?(out: TerminalOutput): Promise<void>;
}
```

What a terminal runs lines with.

### Text

```ts
import { Text } from "pairz/web";
function Text({ as, size, tone, weight, align, mono, truncate, className, children, ...rest }: {
  as?: "span" | "p" | "div" | "label" | "strong" | "small" | "em";
  size?: "xs" | "sm" | "md" | "lg";
  tone?: TextTone;
  weight?: "regular" | "medium" | "bold";
  align?: "start" | "center" | "end";
  mono?: boolean;
  truncate?: boolean;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<"span">, "className" | "children">): ReactNode
```

### TextProps

```ts
import type { TextProps } from "pairz/web";
type TextProps = ComponentProps<typeof Text>
```

### TextTone

```ts
import type { TextTone } from "pairz/web";
type TextTone = "default" | "muted" | "primary" | "success" | "warning" | "danger" | "info"
```

What a text says, by colour.

### Textarea

```ts
import { Textarea } from "pairz/web";
function Textarea({ autoGrow, maxHeight, bare, invalid, className, ref, ...rest }: {
  autoGrow?: boolean;
  maxHeight?: number;
  bare?: boolean;
  invalid?: boolean;
  className?: string;
} & ComponentProps<"textarea">): ReactNode
```

### TextareaProps

```ts
import type { TextareaProps } from "pairz/web";
type TextareaProps = ComponentProps<typeof Textarea>
```

### Theme

```ts
import type { Theme } from "pairz/web";
type Theme = {
  /** The base corner radius; the toolkit's radii (`--radius-xs` … `--radius-3xl`) scale with it. */
  radius?: string;
  /** The fonts, given whole: a theme that gives `font` names all it uses, and what it doesn't name is the system's (headings, the text's). */
  font?: {
    /** The text's font stack. */
    sans?: string;
    /** Headings' and display text's (the text's, unless given). */
    display?: string;
    /** Code's. */
    mono?: string;
    /** A stylesheet that loads the fonts: Google Fonts' (`https://fonts.googleapis.com/…`), or the app's own, served with its font files (`/assets/fonts/brand.css`; see `webPage`). */
    url?: string;
    /** The font files every page shows at once (the text's and headings' basic Latin), on the app's own origin: fetched with the page, not once the text first needs them, so it doesn't change face as it appears. */
    preload?: string[];
  };
  /** The brand's logo, given whole: a theme that gives `logo` gives its own, so one brand's mark never sits beside another's name. `null`: none (the app's name alone). */
  logo?: { mark?: Picture; full?: Picture; icon?: string } | null;
  /** Tokens the same on a light screen and a dark one, by name (no `--`): the pieces' sizes, paddings, radii and weights (`{ "button-height": "34px" }`). `light` and `dark` win over them. */
  tokens?: Record<string, string | null>;
  /** Tokens for a light screen, by name (no `--`): `{ primary: "#0f766e" }`. */
  light?: Record<string, string | null>;
  /** Tokens for a dark one. */
  dark?: Record<string, string | null>;
}
```

A theme: what an app changes of the defaults. Any token may be set, or `null`ed.

### Tile

```ts
import type { Tile } from "pairz/web";
type Tile = {
  href: string;
  label: string;
  icon: IconLike;
  description?: string;
  /** Its React key (its `href` unless given). */
  key?: string;
}
```

One tile: where it goes, its name and icon, and what it's for.

### TileGrid

```ts
import { TileGrid } from "pairz/web";
function TileGrid({ tiles, label, className }: {
  tiles: Tile[];
  /** What the tiles are, said to screen readers. */
  label?: string;
  className?: string;
}): ReactNode
```

### TileGridProps

```ts
import type { TileGridProps } from "pairz/web";
type TileGridProps = ComponentProps<typeof TileGrid>
```

### Time

```ts
import { Time } from "pairz/web";
function Time({ at, long, className }: {
  at: string;
  long?: boolean;
  className?: string;
}): ReactNode
```

### TimeFields

```ts
import { TimeFields } from "pairz/web";
function TimeFields({ value, onChange, step, seconds, label, onEnter }: {
  value: Clock;
  /** The minutes' step. */
  step?: number;
  /** Whether it has a seconds field. */
  seconds?: boolean;
  /** What the group is, said to screen readers. */
  label?: string;
  onChange(value: Clock): void;
  onEnter?(): void;
}): ReactNode
```

A time of day's fields, hours and minutes (and seconds, with `seconds`), each typed or
stepped. The date-time picker's, and the range picker's when it takes times.

### TimeFieldsProps

```ts
import type { TimeFieldsProps } from "pairz/web";
type TimeFieldsProps = ComponentProps<typeof TimeFields>
```

### TimeProps

```ts
import type { TimeProps } from "pairz/web";
type TimeProps = ComponentProps<typeof Time>
```

### Title

```ts
import { Title } from "pairz/web";
function Title({ text }: {
  text?: string;
}): null
```

### ToastOptions

```ts
import type { ToastOptions } from "pairz/web";
type ToastOptions = {
  tone?: ToastTone;
  duration?: number;
}
```

How a toast shows: its tone, and for how long (milliseconds; 0 stays until dismissed).

### ToastPlacement

```ts
import type { ToastPlacement } from "pairz/web";
type ToastPlacement = "top-start" | "top" | "top-end" | "bottom-start" | "bottom" | "bottom-end"
```

Where toasts show: a top or bottom edge, at its start, centre or end.

### ToastTone

```ts
import type { ToastTone } from "pairz/web";
type ToastTone = "neutral" | "success" | "info" | "warning" | "destructive"
```

A toast's colour and what it means. `destructive` is said at once (an alert).

### Toasts

```ts
import { Toasts } from "pairz/web";
function Toasts({ placement }: {
  /** Which edge and where on it (the end of the bottom one by default). */
  placement?: ToastPlacement;
}): ReactNode
```

Where toasts show, once per page.

### ToastsProps

```ts
import type { ToastsProps } from "pairz/web";
type ToastsProps = ComponentProps<typeof Toasts>
```

### Tone

```ts
import type { Tone } from "pairz/web";
type Tone = "neutral" | "primary" | "success" | "warning" | "destructive" | "info"
```

### Toolbar

```ts
import { Toolbar } from "pairz/web";
function Toolbar({ start, grow, end, label, gap, className, children, ...rest }: {
  start?: ReactNode;
  /** An item that takes the room left between `start` and `end` (a search field). */
  grow?: ReactNode;
  end?: ReactNode;
  /** What it is, said to screen readers ("Items"). */
  label?: string;
  gap?: Space;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentProps<"div">, "className" | "children">): ReactNode
```

### ToolbarProps

```ts
import type { ToolbarProps } from "pairz/web";
type ToolbarProps = ComponentProps<typeof Toolbar>
```

### Tooltip

```ts
import { Tooltip } from "pairz/web";
function Tooltip({ text, side, describe, disabled, children }: {
  text: ReactNode;
  side?: "top" | "bottom" | "start" | "end";
  describe?: boolean;
  disabled?: boolean;
  children: ReactNode;
}): ReactNode
```

### TooltipProps

```ts
import type { TooltipProps } from "pairz/web";
type TooltipProps = ComponentProps<typeof Tooltip>
```

### TopBar

```ts
import { TopBar } from "pairz/web";
function TopBar({ start, center, end, className }: {
  start?: ReactNode;
  center?: ReactNode;
  end?: ReactNode;
  className?: string;
}): ReactNode
```

### TopBarProps

```ts
import type { TopBarProps } from "pairz/web";
type TopBarProps = ComponentProps<typeof TopBar>
```

### Waveform

```ts
import { Waveform } from "pairz/web";
function Waveform({ peaks, bars, progress, onSeek, step, label, valueText, disabled, live, className }: {
  peaks?: readonly number[];
  /** How many bars. A `live` one keeps this many (120), and pads with quiet ones at first. */
  bars?: number;
  progress?: number;
  /** How far an arrow key moves, 0 to 1. */
  step?: number;
  /** What the slider is, for screen readers. */
  label?: string;
  /** Its position in words ("0:04 of 0:10"). */
  valueText?: string;
  disabled?: boolean;
  live?: boolean;
  className?: string;
  /** Where to play from, 0 to 1: the waveform is a slider. */
  onSeek?(fraction: number): void;
}): ReactNode
```

### WebOptions

```ts
import type { WebOptions } from "pairz/web";
type WebOptions = {
  features: Features;
  root: Element;
  /** The runtime's socket (this page's origin, under the app's base, `/oxian`, by default). */
  url?: string;
  /** Coming in as a visitor of one of the app's site chats (`web` resource entries, by name), when the browser isn't anyone yet: the page posts to `/web/<name>` first (with the answer to its challenge, when it has one), which lets it in and sets its cookie. Someone signed in comes in as themselves. */
  arrive?: {
    name: string;
    challenge?: string;
  };
  /** The app's first steps once connected, as whoever the browser is (a person, a contact); what it returns is where they work until the address says otherwise (`?in=`). */
  start?(client: Client, actor: Who): Promise<{ space?: string } | void>;
}
```

### Where

```ts
import type { Where } from "pairz/web";
type Where = {
  path: string;
  space?: string;
  query?: Record<string, string>;
}
```

What the shell is shown: the address, where the person works (what the
address says, `?in=`, else where they last were), and the address's
parameters (`?tab=files`: `{ tab: "files" }`), `in` among them.

### Who

```ts
import type { Who } from "pairz/web";
type Who = {
  kind: string;
  id: string;
}
```

Who the browser is: a person (their id), or a web line's visitor (`contact`).

### Widgets

```ts
import type { Widgets } from "pairz/web";
type Widgets = {
  /** The template, for the app at `origin` (its fonts come from there), and its version. */
  page(origin: string): Promise<{ html: string; version: string }>;
  /** What the View reads, answered as the actor, by the client's keys. */
  snapshot(runtime: Pick<Runtime, "query">, options: SnapshotOptions): Promise<Known>;
}
```

### Words

```ts
import type { Words } from "pairz/web";
type Words = Record<string, Phrase>
```

What an app gives: phrases by full key (`area.key`).

### addDays

```ts
import { addDays } from "pairz/web";
function addDays(day: string, count: number): string
```

The day `count` days after (or before) another.

### addMonths

```ts
import { addMonths } from "pairz/web";
function addMonths(day: string, count: number): string
```

The same day `count` months on (or back), kept in its month: from January 31 a month on is
February's last day, not March 3.

### addedOf

```ts
import { addedOf } from "pairz/web";
function addedOf<T extends { view: string; order?: number }>(given: unknown): (T & { key: string })[]
```

Those a resource has, lowest `order` first (by key when they tie), leaving out what's taken away (`null`).

### addressQuery

```ts
import { addressQuery } from "pairz/web";
function addressQuery(): URLSearchParams
```

The query of this page's address (empty where there's none).

### ago

```ts
import { ago } from "pairz/web";
function ago(date: Date, now?: number, long?: boolean): string
```

### appBase

```ts
import { appBase } from "pairz/web";
function appBase(): string
```

Where the app is, as its page says: its origin, and the path it's under
when a host serves many orgs (`/o/<org>`). For addresses the app shows to
be used without a browser's session: an API, a webhook, a computer.

### barcodeBars

```ts
import { barcodeBars } from "pairz/web";
function barcodeBars(text: string, width?: number, options?: BarcodeOptions): { module: number; width: number; bars: { x: number; w: number }[] }
```

The bars of `text`, drawn to a preferred `width` with whole pixels per
module (so they stay sharp; at least one): each bar's `x` and `w`, the
module's size and the barcode's whole width, in pixels. `quiet` adds the
blank margins scanners need (ten modules for Code 128 and Code 39).
With no width, use 300 units or the minimum for one unit per module, whichever is wider.

### barcodePng

```ts
import { barcodePng } from "pairz/web";
function barcodePng(value: string, options?: BarcodeOptions & {
  width?: number;
  height?: number;
}): Promise<Uint8Array>
```

Makes barcode PNG bytes for an email, a label or an image response, with quiet margins by default.

### bars

```ts
import { bars } from "pairz/web";
function bars(text: string, width?: number, { set, quiet }?: {
  set?: "auto" | "B";
  quiet?: boolean;
}): { module: number; width: number; bars: { x: number; w: number }[] }
```

Code 128 bars, using the selected code set and quiet margins.

### bytes

```ts
import { bytes } from "pairz/web";
function bytes(n: number): string
```

A size as people read it: "812 B", "4.2 KB", "38 KB", "1.6 MB", "2.1 GB".

### chooseScheme

```ts
import { chooseScheme } from "pairz/web";
function chooseScheme(scheme: Scheme): void
```

Chooses a scheme: the page takes it now, and every page after it, here.

### chosenScheme

```ts
import { chosenScheme } from "pairz/web";
function chosenScheme(): Scheme
```

The scheme chosen in this browser (System when none is).

### clampDayTime

```ts
import { clampDayTime } from "pairz/web";
function clampDayTime(value: DayTime, min?: string, max?: string): DayTime
```

A day-time kept within bounds (days, or day-times), seconds counting when it has them.

### clock

```ts
import { clock } from "pairz/web";
function clock(ms: number, round?: boolean): string
```

A length of time as a clock shows it, from milliseconds: `0:07`, `12:30`,
`1:02:03`. Whole seconds, rounded down (how far something has played);
`round` rounds to the nearest instead (how long it is).

### closePalette

```ts
import { closePalette } from "pairz/web";
function closePalette(): void
```

### code128

```ts
import { code128 } from "pairz/web";
function code128(text: string, options?: {
  set?: "auto" | "B";
}): number[]
```

The module widths of `text`'s barcode, starting with a bar: bar, space, bar…

### code39

```ts
import { code39 } from "pairz/web";
function code39(value: string, { check }?: {
  check?: boolean;
}): number[]
```

Encodes a Code 39 label as alternating bar and space widths, with an optional Mod 43 check character.

### confirmStep

```ts
import { confirmStep } from "pairz/web";
function confirmStep({ key, yes, keep, ...asked }: {
  /** What it's about, by its kind: `document`. */
  key: string;
  title: string;
  note: string;
  yes: Omit<PaletteItem, "key">;
  keep?: string;
}): PaletteStep
```

A question before something's done: what it means (`note`), then doing it (`yes`), or going back
(`keep`, in words): "Delete “Plan”?", with "Delete it" and "Keep it".

### dateOfDayTime

```ts
import { dateOfDayTime } from "pairz/web";
function dateOfDayTime(value: string, timeZone?: string): Date | undefined
```

The moment a day-time (or a day, at 00:00:00) is in a time zone (IANA: `America/Sao_Paulo`;
the page's when none is given), as a `Date`: for a timestamp to store, or the ends of a report's
range to compare stored timestamps with. `dateOfDayTime("2026-11-16 14:30", "America/Sao_Paulo")`
is `2026-11-16T17:30:00.000Z`.

Where the clocks change, one rule, Temporal's "compatible": a time they skip moves forward by
the gap (02:30 on the night New York springs forward is 03:30 there, `07:30Z`), and a time they
repeat is its first pass (01:30 on the night New York falls back is `05:30Z`, not `06:30Z`).
It's what `new Date(y, m - 1, d, h, mi, s)` does in the page's zone, and a named zone and the
page's own follow it alike. With no zone, the page's clock is read as `Date` reads it, so a
zone set the POSIX way (`TZ=GMT+3`, `EST5EDT`) is the one `Date` uses. Years are 0000 to 9999.
`undefined` when the value isn't a day (`YYYY-MM-DD`) or a day-time (`YYYY-MM-DD HH:mm`,
`YYYY-MM-DD HH:mm:ss`); a zone `Intl` doesn't know throws its `RangeError`.

### dayTimePattern

```ts
import { dayTimePattern } from "pairz/web";
function dayTimePattern(locale?: string, seconds?: boolean): string
```

The pattern a language writes a day and a time in, as people type them: the language's order
and separators and its 12- or 24-hour clock, with a four-digit year, two-digit fields, the
Gregorian calendar, and seconds unless `seconds` is false. `MM/dd/yyyy hh:mm:ss a` in American
English, `dd/MM/yyyy HH:mm:ss` in Brazilian Portuguese, `yyyy/MM/dd HH:mm:ss` in Japanese,
`dd.MM.yyyy HH.mm.ss` in Finnish; Thai and Persian patterns write the Gregorian year too. Its
words are quoted (`MM'/'dd'/'yyyy hh':'mm':'ss' 'a`), with plain spaces. A language the runtime
doesn't support (`Intl.DateTimeFormat.supportedLocalesOf` leaves it out: `zz-ZZ`), or one whose
own pattern can't be read back, gets `yyyy-MM-dd HH:mm:ss`.

What `parseDayTime` reads with no pattern, and what `DateRangePicker` with `seconds` shows
without a `format` it can read back; `formatPattern(value, dayTimePattern(locale), locale)` writes
a value in it.

### defineWords

```ts
import { defineWords } from "pairz/web";
function defineWords<W extends Record<string, Phrase>>(area: string, phrases: W): Say<Extract<keyof W, string>>
```

Registers a front end's words (`area` is the key's first part: `chat`) and returns how it says
them. Keys are plain English names in camelCase; one added here appears in the keys list.

### deviceName

```ts
import { deviceName } from "pairz/web";
function deviceName(agent?: string): string
```

A word for this device, for the person's list: never more than the browser says.

### dismissToast

```ts
import { dismissToast } from "pairz/web";
function dismissToast(id: number): void
```

Takes a toast away.

### display

```ts
import { display } from "pairz/web";
function display(mode: DisplayMode): Promise<DisplayMode | undefined>
```

### documentPdf

```ts
import { documentPdf } from "pairz/web";
function documentPdf(pages: Drawn[][], options?: DocumentOptions): Uint8Array
```

A document as PDF bytes: each page's drawing, on pages of one `size` (A4 by default).

### download

```ts
import { download } from "pairz/web";
function download(format: ExportFormat, { headers, rows }: Sheet, name: string, options?: ExportOptions): void
```

Saves a built-in file in the browser.

### downloadTableFile

```ts
import { downloadTableFile } from "pairz/web";
function downloadTableFile(format: string, sheet: TableExportSheet, name: string, options?: TableExportOptions): void
```

Saves the file in the browser, as a download.

### drawDocumentPdf

```ts
import { drawDocumentPdf } from "pairz/web";
function drawDocumentPdf(pages: DocumentItem[][], options?: DocumentOptions): Uint8Array
```

Draw images and automatically sized barcodes, checking that the printed bars fit the page.

### ean13

```ts
import { ean13 } from "pairz/web";
function ean13(value: string): number[]
```

EAN-13 module widths for twelve product digits, or thirteen with a valid check digit.

### ean8

```ts
import { ean8 } from "pairz/web";
function ean8(value: string): number[]
```

EAN-8 module widths for seven product digits, or eight with a valid check digit.

### eanDigits

```ts
import { eanDigits } from "pairz/web";
function eanDigits(value: string, length: 8 | 13): string
```

Completes an EAN from its body or validates all its digits, keeping leading zeros.

### exportFile

```ts
import { exportFile } from "pairz/web";
function exportFile(format: ExportFormat, { headers, rows }: Sheet, name: string, options?: ExportOptions): { file: string; type: string; content: string | Uint8Array }
```

Makes a built-in file from a sheet of text and numbers.

### exportTableFile

```ts
import { exportTableFile } from "pairz/web";
function exportTableFile(format: string, sheet: TableExportSheet, name: string, options?: TableExportOptions): { file: string; type: string; content: string | Uint8Array }
```

Makes a named file in a browser or an Action, using a custom serializer when formats supplies one.

### fill

```ts
import { fill } from "pairz/web";
function fill(text: string, blanks: Blanks): string
```

A phrase with its blanks filled (`{name}`); a blank nothing fills stays as it is.

### formatDate

```ts
import { formatDate } from "pairz/web";
function formatDate(date: Date, options?: Intl.DateTimeFormatOptions): string
```

A date as the page's language writes it.

### formatDateTime

```ts
import { formatDateTime } from "pairz/web";
function formatDateTime(date: Date, options?: Intl.DateTimeFormatOptions): string
```

A date and time as the page's language writes them.

### formatDay

```ts
import { formatDay } from "pairz/web";
function formatDay(day: string, format?: DayFormat): string
```

A day written by a format: the pattern's, the function's, or the page language's short date.

### formatDayTime

```ts
import { formatDayTime } from "pairz/web";
function formatDayTime(value: DayTime, format?: DayTimeFormat, seconds?: boolean): string
```

A day-time written by a format: the pattern's, the function's, or the page language's short ones.

### formatList

```ts
import { formatList } from "pairz/web";
function formatList(items: string[], type?: "conjunction" | "disjunction"): string
```

A list as the page's language writes it ("a, b and c").

### formatNumber

```ts
import { formatNumber } from "pairz/web";
function formatNumber(n: number, options?: Intl.NumberFormatOptions): string
```

A number as the page's language writes it.

### formatPattern

```ts
import { formatPattern } from "pairz/web";
function formatPattern(at: string | Moment, pattern: string, locale?: string): string
```

A day, or a moment, written by a pattern, in a language (`lang()`, the page's) for the month
and weekday names:

| Token | Says | | Token | Says |
|---|---|---|---|---|
| `yyyy` | 2026 | | `HH`, `H` | 09, 9 (0–23) |
| `yy` | 26 | | `hh`, `h` | 09, 9 (1–12) |
| `MMMM`, `MMM` | November, Nov | | `mm` | 05 (minutes) |
| `MM`, `M` | 11, 11 | | `ss` | 07 (seconds) |
| `dd`, `d` | 06, 6 | | `a` | AM, PM |
| `EEEE`, `EEE` | Monday, Mon | | `'text'` | text, as it is |

Anything else is written as it is: `dd/MM/yyyy`, `MMM d, yyyy`, `d 'de' MMMM`, `HH:mm`.

### formatTime

```ts
import { formatTime } from "pairz/web";
function formatTime(date: Date, options?: Intl.DateTimeFormatOptions): string
```

A time of day as the page's language writes it.

### go

```ts
import { go } from "pairz/web";
function go(path: string, options?: {
  replace?: boolean;
}): void
```

Goes to `path` without reloading (a handler moving on, as a link does);
with `replace`, in place of the page it's on, so Back skips it (a page
that only sends on: home, landing in a channel).

### humanize

```ts
import { humanize } from "pairz/web";
function humanize(field: string): string
```

### iconOf

```ts
import { iconOf } from "pairz/web";
function iconOf(icon: IconLike | undefined, size: number): ReactNode
```

An icon a piece was given, at its size: a name drawn as the toolkit's `Icon`, an element (an
app's own) as it is; nothing for none.

### isDay

```ts
import { isDay } from "pairz/web";
function isDay(value: unknown): value is string
```

Whether a string is a real day, `YYYY-MM-DD`.

### isDayTime

```ts
import { isDayTime } from "pairz/web";
function isDayTime(value: unknown): value is DayTime
```

Whether a string is a real day and a time of it, `YYYY-MM-DD HH:mm` or `YYYY-MM-DD HH:mm:ss`.

### keep

```ts
import { keep } from "pairz/web";
function keep(key: string, value: string): void
```

Keeps `value` under `key` for next time.

### kept

```ts
import { kept } from "pairz/web";
function kept(key: string): string | null
```

What was kept under `key`, or null.

### knownWords

```ts
import { knownWords } from "pairz/web";
function knownWords(): Record<string, Phrase>
```

Every key Pairz's front ends define (those loaded), with its English.

### lang

```ts
import { lang } from "pairz/web";
function lang(): string
```

The page's language (its `<html lang>`), English unless said.

### message

```ts
import { message } from "pairz/web";
function message(error: unknown): string
```

### node

```ts
import { node } from "pairz/web";
function node(value: unknown): ReactNode
```

What a View returned, as React draws it; plain data as itself.

### nowIn

```ts
import { nowIn } from "pairz/web";
function nowIn(timeZone?: string, step?: number, now?: Date, seconds?: boolean): DayTime
```

Now, in a time zone (the app's), or the page's own: a day-time, its minute on the step; with
`seconds`, its second too.

### openLink

```ts
import { openLink } from "pairz/web";
function openLink(url: string): Promise<void>
```

Only links to the web (http, https) are opened.

### openPalette

```ts
import { openPalette } from "pairz/web";
function openPalette(step?: PaletteStep): void
```

Opens the palette: at its first step, or at `step` (from an item's menu: "Move to…").

### optionId

```ts
import { optionId } from "pairz/web";
function optionId(list: string, index: number)
```

The id of the list's option at `index`, for the field's `aria-activedescendant`.

### pageItems

```ts
import { pageItems } from "pairz/web";
function pageItems(path: string, item: string | undefined): Items
```

The page's items for one tab or section: in its own address (`?tab=…&item=…`).

### panelItems

```ts
import { panelItems } from "pairz/web";
function panelItems(part: string, item: string | undefined): Items
```

The panel's items for one part: in the address of the page it's beside.

### parseDay

```ts
import { parseDay } from "pairz/web";
function parseDay(text: string, format?: DayFormat): string | undefined
```

A day read from text typed in the same format `formatDay` writes (a pattern, or the page
language's short date), or `undefined` when it isn't a real day. A function format can't be
turned back, so its text is read as the page language's short date, or as `YYYY-MM-DD`.

### parseDayTime

```ts
import { parseDayTime } from "pairz/web";
function parseDayTime(text: string, pattern?: string, locale?: string): DayTime | undefined
```

A day and a time read from text typed in a pattern (`dd/MM/yyyy HH:mm:ss`, `M/d/yyyy h:mm a`;
see `formatPattern`), the inverse of `formatPattern` with the same pattern and language:
`parseDayTime(formatPattern(value, pattern, locale), pattern, locale)` is `value`. With no
pattern, the language's own (`dayTimePattern(locale)`). `locale` is the language of month,
weekday and AM/PM words, and of the digits it reads besides ASCII (English by default; the
page's is `lang()`).

It reads what the pattern writes, allowing only this: spaces of any kind and number where the
pattern has spaces, and at the text's edges; letters in any case; a month or weekday name
without its final dot; AM and PM with or without dots (`p.m.`, `pm`); one digit where the
pattern writes two and no digit follows; the language's own digits
(Arabic-Indic, Persian, Bengali…), one kind to a field; invisible marks (right-to-left marks)
anywhere; and seconds left out with the `:` before them, when the pattern writes them (they're
`:00`).

`undefined` for text that isn't one real day and time in the pattern: February 30th, 25:00,
13 PM, a two-digit year, a weekday that isn't the date's, seconds the pattern doesn't write,
text that could be two day-times. Every text is `undefined` when the pattern can't be read back
(`patternProblem` says why). Days are Gregorian, whatever the language's calendar: a Buddhist
year typed in Thai is read as that Gregorian year. Years have four digits, 0000 (1 BC) to 9999.
The value has seconds (`YYYY-MM-DD HH:mm:ss`) when the pattern writes them, and none when it
doesn't.

```ts
parseDayTime("02/11/2026 14:30:05", "dd/MM/yyyy HH:mm:ss"); // "2026-11-02 14:30:05"
parseDayTime("11/2/2026 2:30 PM", "M/d/yyyy h:mm a"); // "2026-11-02 14:30"
parseDayTime("31/02/2026 10:00", "dd/MM/yyyy HH:mm"); // undefined: February has no 31st
parseDayTime("11/02/2026 02:30 PM", undefined, "en-US"); // "2026-11-02 14:30:00"
```

### parsePattern

```ts
import { parsePattern } from "pairz/web";
function parsePattern(text: string, pattern: string, locale?: string): string | undefined
```

A day read from text written by a pattern (what `formatPattern` writes: `dd/MM/yyyy`,
`d MMM yyyy`, `yyyy-MM-dd`), or `undefined` when the text isn't a real day. Day and month take
one or two digits, `yyyy` four, `yy` two (20xx); month names are read in the language's, in any
case; weekday names are skipped. A pattern with no year, month or day can't be read.

### partsOfDayTime

```ts
import { partsOfDayTime } from "pairz/web";
function partsOfDayTime(value: DayTime): { day: string; hour: number; minute: number; second?: number }
```

A day-time's parts: its day, its hour and minute, and its second (none when it has no seconds).

### patternProblem

```ts
import { patternProblem } from "pairz/web";
function patternProblem(pattern: string, locale?: string): string | undefined
```

Why a day-time pattern can't be read back in a language, as a sentence for the developer
("`yy` leaves out the century: write `yyyy`"), or `undefined` when every text it writes
(`formatPattern`) reads back (`parseDayTime`) as the value it was written from. Check an app's
patterns with it at startup or in a test.

A pattern that can be read back has one year (`yyyy`, never `yy`), month (`MM`, `M`, `MMM`,
`MMMM`), day (`dd`, `d`), hour (`HH`, `H`, or `hh`, `h` with `a`) and minutes (`mm`), and
maybe seconds (`ss`) and a weekday (`EEE`, `EEEE`). Its names, in the language, are distinct,
and its month names the Gregorian months: Persian and Thai patterns write `MM`. A pattern with
names needs a language the runtime supports. Fields of no fixed length (`d`, `M`, names) need
something between them: `yyyy/dM` writes `2026/211` for November 2nd and January 21st, and that
text is refused.

### pdfImage

```ts
import { pdfImage } from "pairz/web";
function pdfImage(source: Uint8Array | string): Promise<PdfImage>
```

Reads PNG or JPEG bytes (or a base64 image data URL) once, before laying out a table or document.

### presetRange

```ts
import { presetRange } from "pairz/web";
function presetRange(preset: Preset, today: string, { fiscalYearStart, min }?: {
  fiscalYearStart?: number;
  min?: string;
}): DateRange | undefined
```

A standard range for a today (the app's): months and years whole, so "this month" ends on its
last day (a picker's `max` cuts it at today). A fiscal year starts on the first of
`fiscalYearStart` (1–12; January, the calendar year, by default): in November with a year
starting in April, this fiscal year is April 1 to March 31 next. `allTime` runs from `min`
(none without it).

### pushState

```ts
import { pushState } from "pairz/web";
function pushState(): Promise<PushState>
```

### rangePresets

```ts
import { rangePresets } from "pairz/web";
function rangePresets(today: string, { keys, fiscalYearStart, min, max }?: {
  keys?: readonly Preset[];
  fiscalYearStart?: number;
  min?: string;
  max?: string;
}): RangePreset[]
```

The standard ranges for a today (the app's), in the toolkit's words, by name and in the order
given (`keys`; the usual ones by default: see `presetRange`), each kept within `min` and `max`
(one wholly outside them is left out). `allTime` runs from `min`, and is left out without it.

```ts
rangePresets("2026-11-16", { keys: ["today", "yesterday", "thisFiscalYear"], fiscalYearStart: 4 })
```

### refusedField

```ts
import { refusedField } from "pairz/web";
function refusedField(error: unknown): string | undefined
```

The field a refusal is about: its `detail.field`, a dot path (`price`, `lines.0.qty`), as a
schema's refusal of a save and an Action's `failure` with a `detail` carry it; `undefined` for
any other error. A plain `Form` catches the refusal in its `onSubmit` and shows it under that
field (`RecordDialog` does it itself): `const field = refusedField(error); if (!field) throw
error;`, then that field's `error`.

### remind

```ts
import { remind } from "pairz/web";
function remind(text: string): Promise<void>
```

### reportLooking

```ts
import { reportLooking } from "pairz/web";
function reportLooking(call: Call, doc?: Document | undefined): () => void
```

Tells the app whether this tab shows it (`push.looking`), as it shows and
hides and every half minute while it shows, so a person looking at the
app gets no notification on any device. An app without push answers the
first call with an error, and the tab stops saying. Returns a stop.

### resample

```ts
import { resample } from "pairz/web";
function resample(levels: readonly number[], count: number): number[]
```

Levels (a recording's loudness over time) as `count` of them: each the
average of its stretch when there are more, or drawn between its
neighbours when there are fewer. Rounded to hundredths; none for none.

```ts
resample([0, 1], 3); // [0, 0.5, 1]
```

### safeHref

```ts
import { safeHref } from "pairz/web";
function safeHref(url: string): string | undefined
```

Where a link may go, or undefined: the web, mail, or a path in this app.

### sayText

```ts
import { sayText } from "pairz/web";
function sayText(text: string): string
```

Text the app's data holds, in the app's words when it gives them: what the server sends as the
app declared it (a tier's description, a kind of work's title, an agent's description). The
app gives them under `text.` and the English as it is (`"text.Quick answers.": "Respostas
rápidas."`); text it gives none for (one an org wrote) shows as it is.

### setWords

```ts
import { setWords } from "pairz/web";
function setWords(words: Words): () => void
```

Sets the words the page says (`web` does, from its features); returns how to put back what was.

### shortcutLabel

```ts
import { shortcutLabel } from "pairz/web";
function shortcutLabel(text: string, mac?: boolean): string
```

A shortcut as this computer writes it: `⌥⇧S` on a Mac, `Alt+Shift+S` elsewhere.

### signInPageOf

```ts
import { signInPageOf } from "pairz/web";
function signInPageOf(features: Features): SignInSaid
```

The app's sign-in page: the English words with the features' `signInPage`
words merged over them in order; the panel, the last one given, whole.

### signOut

```ts
import { signOut } from "pairz/web";
function signOut(): Promise<void>
```

Signs the person out (their session ends, its cookie goes) and starts over.

### surface

```ts
import { surface } from "pairz/web";
function surface(): "page" | "widget"
```

### tableAddress

```ts
import { tableAddress } from "pairz/web";
function tableAddress(where: Where, pageSize: number): { state: TableState; onState(state: TableState): void }
```

A `DataTable`'s `state` and `onState`, from and to the address: spread
them on the table (`<DataTable {...tableAddress(where, 25)} …/>`).

### tablePdf

```ts
import { tablePdf } from "pairz/web";
function tablePdf(sheet: Sheet, options?: PdfOptions): Uint8Array
```

A table of text and numbers with automatic column widths.

### tableQuery

```ts
import { tableQuery } from "pairz/web";
function tableQuery(where: Where, state?: TableState, extra?: Record<string, string | undefined>): string
```

The address's query (with its `?`, or `""`) with the table's `state` and
the `extra` keys (`undefined` or `""` drops one), the others kept.

### tableSheet

```ts
import { tableSheet } from "pairz/web";
function tableSheet<R, C extends AppColumn<R> = AppColumn<R>>(columns: C[], rows: R[], footerRows?: Record<string, ExportCell>[], values?: "display"): TableExportSheet<string>
function tableSheet<R, C extends AppColumn<R> = AppColumn<R>>(columns: C[], rows: R[], footerRows?: Record<string, ExportCell>[], values?: TableExportOptions["values"]): TableExportSheet
function tableSheet<R, C extends AppColumn<R> = AppColumn<R>>(columns: C[], rows: R[], footerRows?: Record<string, ExportCell>[], values?: TableExportOptions["values"]): TableExportSheet
```

Projects the chosen columns into a file, each cell as `values` says: `display`, the column's text
(the default); `typed`, the field at the column's key when it's a number or a boolean, else the
column's text; `raw`, the field at the column's key. Untitled action columns stay on screen.

### tableState

```ts
import { tableState } from "pairz/web";
function tableState(where: Where, pageSize: number): TableState
```

The table's state the address holds (`pageSize` when it says none).

### tableView

```ts
import { tableView } from "pairz/web";
function tableView<R>(rows: R[], columns: Column<R>[], state: TableState, { paged, locale }?: {
  paged?: boolean;
  locale?: string;
}): { page: R[]; total: number; matching: R[] }
```

What a table shows of its rows: searched, sorted and paged by `state`
(`page`), how many match (`total`), and all of those (`matching`, for an
export of every row). Unpaged (`paged: false`), the page is all of them.

### tell

```ts
import { tell } from "pairz/web";
function tell(text: string): Promise<void>
```

### textWidth

```ts
import { textWidth } from "pairz/web";
function textWidth(text: string, size?: number, font?: PdfFont): number
```

How wide a text is in Helvetica, in points, at a size (10 by default).

### toCsv

```ts
import { toCsv } from "pairz/web";
function toCsv({ headers, rows }: Sheet, { formulas }?: ExportOptions): string
```

Quoted CSV with the optional formula guard.

### toExcel

```ts
import { toExcel } from "pairz/web";
function toExcel({ headers, rows }: Sheet, name: string, { formulas }?: ExportOptions): string
```

An HTML table for Excel's .xls format.

### toJson

```ts
import { toJson } from "pairz/web";
function toJson({ headers, rows }: Sheet, { json }?: ExportOptions): string
```

JSON records by header, or a table keyed by column position.

### toPdf

```ts
import { toPdf } from "pairz/web";
function toPdf(sheet: Sheet, options?: PdfOptions): Uint8Array
```

A PDF of the table.

### toSql

```ts
import { toSql } from "pairz/web";
function toSql({ headers, rows }: Sheet, table: string): string
```

One SQL INSERT into the named table per row.

### toXlsx

```ts
import { toXlsx } from "pairz/web";
function toXlsx({ headers, rows }: Sheet, name: string): Uint8Array
```

An XLSX workbook with one named worksheet.

### toXml

```ts
import { toXml } from "pairz/web";
function toXml({ headers, rows }: Sheet): string
```

XML fields followed by the rows in column order.

### toast

```ts
import { toast } from "pairz/web";
function toast(message: ReactNode, how?: ToastTone | ToastOptions): () => void
```

Shows a message for a while, over the page: `toast("Saved", "success")`, or
`{ tone, duration }`. Gives back what takes it away early.

### todayIn

```ts
import { todayIn } from "pairz/web";
function todayIn(timeZone?: string, now?: Date): string
```

Today, in a time zone (the app's), or the page's own: a day.

### turnPushOff

```ts
import { turnPushOff } from "pairz/web";
function turnPushOff(call: Call): Promise<PushState>
```

Turns them off for this browser: the device leaves the person's list, and the browser forgets it.

### turnPushOn

```ts
import { turnPushOn } from "pairz/web";
function turnPushOn(key: string, call: Call): Promise<PushState>
```

Turns notifications on for this browser: from a tap. Answers the state it's left in.

### useAct

```ts
import { useAct } from "pairz/web";
function useAct(subject?: unknown, said?: (error: unknown) => string): { busy: boolean; error?: string; act(doing: () => unknown, stay?: boolean): Promise<boolean>; clear(): void }
```

Doing one thing at a time for whoever asked: whether it's under way, and why the last one failed
(`said` puts it in words). Another `subject` (what a dialog is about, or whether it's open)
starts afresh, as `clear` does.

### useConfirm

```ts
import { useConfirm } from "pairz/web";
function useConfirm(): [ReactNode, (question: ConfirmOptions) => Promise<boolean>]
```

Asks from a handler: draw `{dialog}` once, then `await confirm({ … })`, `true` once confirmed
and done, `false` when cancelled or when the component goes. With no `{dialog}` ever drawn, it
rejects. `confirm` is the same function on every render.

### useFormState

```ts
import { useFormState } from "pairz/web";
function useFormState(): { inForm: boolean; submitting: boolean; error?: string }
```

The `Form` around it: whether it's saving, and what stopped its last save.

### useFormSubmit

```ts
import { useFormSubmit } from "pairz/web";
function useFormSubmit(handler: PartSubmit): { inForm: boolean; submitting: boolean }
```

Joins the `Form` around it: `handler` runs on its submit (see the top of
this file). Says whether there is one (`inForm`), and whether it's saving.

### useItems

```ts
import { useItems } from "pairz/web";
function useItems(): Items
```

The item a section shows, and how to open one; where nothing gives them (`ItemsOf`), links to nowhere new.

### useOutputs

```ts
import { useOutputs } from "pairz/web";
function useOutputs(sources: { kind: string; item?: unknown; hints?: Record<string, unknown> }[]): { values: unknown[]; loading: boolean }
```

What Views return, not drawn: each one's latest (undefined until its first), and if any is to come.

### usePanelAsk

```ts
import { usePanelAsk } from "pairz/web";
function usePanelAsk(): PanelAsk
```

What the address asks of the panel, as it changes (Back, Forward, an item opened).

### useRefresh

```ts
import { useRefresh } from "pairz/web";
function useRefresh(ms: number): void
```

In a widget, its reads asked again every `ms` while the caller is mounted (at least a second).

### useSharedOutput

```ts
import { useSharedOutput } from "pairz/web";
function useSharedOutput(kind: string): unknown
```

What a View returns, not drawn, for a small component a page shows many times (a label on each
row of a list): observed once for all of them, as the page's person, while any is shown;
undefined until its first answer.

```tsx
const spaces = useSharedOutput("seen.spaces") as Spaces | undefined;
```

### useShortcuts

```ts
import { useShortcuts } from "pairz/web";
function useShortcuts(shortcuts: Record<string, Binding>, { enabled, within }?: {
  /** Off while false (a screen still loading, a mode that has none). */
  enabled?: boolean;
  /** The screen's own element, when it's inside a dialog or a popover: its keys work there. */
  within?: RefObject<HTMLElement | null>;
}): void
```

Binds a screen's shortcuts while it shows (see the top of this file).

### web

```ts
import { web } from "pairz/web";
function web(options: WebOptions): Promise<Client | undefined>
```

### withQuery

```ts
import { withQuery } from "pairz/web";
function withQuery(path: string, change: Record<string, string | undefined>): string
```

An address with these of its query changed (`undefined` removes one), the rest kept.

### wordsOf

```ts
import { wordsOf } from "pairz/web";
function wordsOf(features: Features): Words
```

The app's words: the `words` resources of its features merged in order (a later one's win),
keeping only phrases (a string, or plural forms of strings). Anything else is ignored.

### wrapText

```ts
import { wrapText } from "pairz/web";
function wrapText(text: string, width: number, size?: number, font?: PdfFont): string[]
```

A text in lines that fit a width, as Helvetica sets them: broken between
words, a word longer than the width broken where it must; its own line
breaks kept.

- From `pairz`: `Client`, `ClientLink`, `Known`, `connect`.

## `pairz/web/words`

- From `pairz/web`: `Blanks`, `Phrase`, `Say`, `Words`, `defineWords`, `fill`, `formatDate`, `formatDateTime`, `formatList`, `formatNumber`, `formatTime`, `knownWords`, `lang`, `sayText`, `setWords`, `wordsOf`.

## `pairz/web/pt-br`

### ptBR

```ts
import { ptBR } from "pairz/web/pt-br";
import ptBr from "pairz/web/pt-br";
const ptBR: Feature
```

## `pairz/web/server`

### Asset

```ts
import type { Asset } from "pairz/web/server";
type Asset = Uint8Array | string | (() => Uint8Array | string | Promise<Uint8Array | string>)
```

An asset's content (bytes, or text), or how to read it, once.

### Code

```ts
import type { Code } from "pairz/web/server";
type Code = {
  entry: string;
  files: Record<string, string | Uint8Array>;
}
```

Bundled code: its files by name (`deno bundle --code-splitting --outdir`'s),
the entry and the chunks it imports by relative path, and which one the
page loads.

### PageSettings

```ts
import type { PageSettings } from "pairz/web/server";
type PageSettings = {
  /** The browser's code, bundled (or a function that bundles it, once): the app's front ends. */
  code: Code | (() => Code | Promise<Code>);
  /** What the app is called: the page's title, and its name once installed (`Pairz` unless said). */
  title?: string;
  /** The page's language (`pt-BR`), for browsers, readers and translators: English unless said. */
  lang?: string;
  /** The app's own files, by the path each is served at, under `/assets/` (`{ "/assets/fonts/brand.css": bytes }`): content, or a function that reads it, once. Fonts, stylesheets, SVG and PNG; see `assets.ts`. Not under `/assets/pairz/`, which is the host's own. */
  assets?: Record<string, Asset>;
  /** Where the app is under its host, when it isn't the root and no router says (a proxy's prefix, `/app`): the runtime answers there too, and the page tells its code (`appBase()`), so its `/connect`, its socket and the addresses it shows work. A router in front of many units says each request's own instead (`runtimes(open, { unitOf })`, see units.ts). */
  base?: string;
}
```

The page, as the app's `page` resource says it.

### RoutePageOptions

```ts
import type { RoutePageOptions } from "pairz/web/server";
type RoutePageOptions = {
  /** The page's title (the browser's tab). */
  title: string;
  /** What it shows: React, the toolkit's pieces among it. */
  body: ReactNode;
  /** Its status: 200 unless said (a refused sign-in may say 401). */
  status?: number;
  /** Its language, the app's page's (`page.lang`) unless said. */
  lang?: string;
  /** Headers of its own, over the page's. */
  headers?: HeadersInit;
}
```

What a route's page is.

### SnapshotOptions

```ts
import type { SnapshotOptions } from "pairz/web/server";
type SnapshotOptions = {
  /** Whose reads: the conversation's contact. */
  actor: Actor;
  viewer: Viewer;
  /** The View, its item and hints, as the widget will observe them first. */
  view: string;
  item: unknown;
  hints: Record<string, unknown>;
  /** The most bytes kept (256 KiB): past it, none. */
  limit?: number;
  /** How long it waits for the View's reads (5 s): past it, what it has. */
  wait?: number;
}
```

### WidgetsOptions

```ts
import type { WidgetsOptions } from "pairz/web/server";
type WidgetsOptions = {
  /** The widget host and the app's widget front ends, bundled as one file (`bundle(entry, { split: false })`), or a function that bundles it, once. Its entry calls `widget({ features, root })` (`pairz/web/widget`). */
  code: Code | (() => Code | Promise<Code>);
  /** The same front ends, here: the Views a snapshot runs, and the theme the page is in. */
  features: Features;
  /** The page's language (`pt-BR`), English unless said. */
  lang?: string;
}
```

### routePage

```ts
import { routePage } from "pairz/web/server";
function routePage(runtime: Described, options: RoutePageOptions): Response
```

The page as a route's answer.

### routePageHtml

```ts
import { routePageHtml } from "pairz/web/server";
function routePageHtml(resources: Resources, options: RoutePageOptions): string
```

The page's HTML, for an app's resources.

### webPage

```ts
import { webPage } from "pairz/web/server";
const webPage: Feature
```

The page: the app's code, its files, its manifest and worker, and the page itself.

### widgetsOf

```ts
import { widgetsOf } from "pairz/web/server";
function widgetsOf(options: WidgetsOptions): Widgets
```

- From `pairz/web`: `Widgets`.

## `pairz/web/widget`

### Json

```ts
import type { Json } from "pairz/web/widget";
type Json = Record<string, unknown>
```

### WidgetMeta

```ts
import type { WidgetMeta } from "pairz/web/widget";
type WidgetMeta = {
  view: string;
  item: unknown;
  hints: Record<string, unknown>;
  viewer: Viewer;
  reads: Known;
  grant: string;
  /** The line's tool for each Action the widget may call. */
  tools: Record<string, string>;
  /** The line's read tool. */
  read: string;
}
```

What a tool result carries for its widget (see features/mcp/lib/widgets.ts).

### WidgetOptions

```ts
import type { WidgetOptions } from "pairz/web/widget";
type WidgetOptions = {
  features: Features;
  root: Element;
  /** How long it waits for its tool's result before saying there's nothing to show (15 s). */
  wait?: number;
}
```

### metaOf

```ts
import { metaOf } from "pairz/web/widget";
function metaOf(result: unknown): Json
```

A result's `_meta`, wherever its host put it: on the result, or (ChatGPT) on the MCP result
it wraps (`call_tool_result`, `mcp_tool_result`).

### widget

```ts
import { widget } from "pairz/web/widget";
function widget(options: WidgetOptions): Promise<Client | undefined>
```

### widgetOf

```ts
import { widgetOf } from "pairz/web/widget";
function widgetOf(result: unknown): WidgetMeta | undefined
```

The widget's part of a result, when it has one.

## `pairz/web/theme`

### GOOGLE_FONTS

```ts
import { GOOGLE_FONTS } from "pairz/web/theme";
const GOOGLE_FONTS: "https://fonts.googleapis.com/"
```

Google Fonts' stylesheets, where a theme's fonts may load from (or the app's own `/assets/`).

### fontsOf

```ts
import { fontsOf } from "pairz/web/theme";
function fontsOf(theme: Theme): string | undefined
```

A theme's font stylesheet, when it names one where fonts may load from:
Google Fonts (`https://fonts.googleapis.com/…`), or a path on the app's own
origin (`/assets/fonts/brand.css`, served by `webPage`, its `page.assets`; see
`ownPath`). Nothing in it can end the attribute it goes in.

### fromGoogle

```ts
import { fromGoogle } from "pairz/web/theme";
function fromGoogle(url: string): boolean
```

Whether a font stylesheet is Google's: its fonts come from fonts.gstatic.com, worth a preconnect.

### plainColour

```ts
import { plainColour } from "pairz/web/theme";
function plainColour(value: unknown): string | undefined
```

A colour as a browser's own parts take it (a hex, a word, a colour function of numbers): no variables.

### preloadsOf

```ts
import { preloadsOf } from "pairz/web/theme";
function preloadsOf(theme: Theme): { href: string; type: string }[]
```

The font files a theme preloads: plain paths on the app's own origin, to font files only.

### themeCss

```ts
import { themeCss } from "pairz/web/theme";
function themeCss(theme: Theme): string
```

### themeOf

```ts
import { themeOf } from "pairz/web/theme";
function themeOf(features: Features): Theme
```

The app's theme: the defaults, with the features' `theme` resources merged
over them in order. Tokens patch one by one (`null` takes one out); `font`
and `logo` are each the last one given, whole (`null`: none).

## `pairz/web/export`

- From `pairz/web`: `BarcodeOptions`, `Drawn`, `EXPORT_FORMATS`, `ExportCell`, `ExportFormat`, `ExportOptions`, `PageSize`, `PdfFont`, `PdfImage`, `PdfOptions`, `Sheet`, `TableExportFormat`, `TableExportOptions`, `TableExportSheet`, `TablePdfOptions`, `barcodeBars`, `barcodePng`, `bars`, `code128`, `code39`, `documentPdf`, `drawDocumentPdf`, `ean13`, `ean8`, `eanDigits`, `exportFile`, `exportTableFile`, `pdfImage`, `tablePdf`, `tableSheet`, `textWidth`, `toCsv`, `toExcel`, `toJson`, `toPdf`, `toSql`, `toXlsx`, `toXml`, `wrapText`.

## `pairz/web/node`

### App

```ts
import type { App } from "pairz/web/node";
type App = {
  /** Resolves if it stops serving by itself: a runtime that lost its store (`runtime.lost`). */
  lost?: Promise<unknown>;
  fetch(request: Request): Response | Promise<Response>;
  close(options?: { drain?: number }): Promise<void>;
}
```

What `serve` serves: a runtime, or anything that answers requests and closes like one.

### BunAttached

```ts
import type { BunAttached } from "pairz/web/node";
type BunAttached = {
  websocket: {
    open(ws: BunSocket): void;
    message(ws: BunSocket, data: string | Uint8Array): void;
    close(ws: BunSocket, code: number, reason: string): void;
  };
  fetch(request: Request, server: BunServer): Promise<Response | undefined>;
}
```

What `Bun.serve` calls for Pairz: its `fetch` (undefined once upgraded), and `websocket`.

### BundleOptions

```ts
import type { BundleOptions } from "pairz/web/node";
type BundleOptions = {
  /** Minified, for production (the default); `false` keeps names and React's checks. */
  minify?: boolean;
  /** Split where the code imports lazily (the default); `false` makes one file, lazy imports inlined: what a widget's template needs (an outside assistant's sandbox loads one page). */
  split?: boolean;
}
```

### Holding

```ts
import type { Holding } from "pairz/web/node";
type Holding = {
  /** Aborts when it stops while still waiting for the lease. */
  signal: AbortSignal;
  /** Another process holds it, and this one waits. */
  waiting(): void;
  /** A newer process waits for it: this one hands over. */
  asked(): void;
  /** It was lost: this one stops. */
  lost(why: string): void;
}
```

What `serve` gives the lease it holds (`lease` from `pairz/stores/postgres` takes it all).

### ListenOptions

```ts
import type { ListenOptions } from "pairz/web/node";
type ListenOptions = {
  /** `127.0.0.1` by default (this machine only); `0.0.0.0` for everyone's. */
  hostname?: string;
  /** The port; a free one by default (the listener's `url` says which). */
  port?: number;
  /** Stops listening when it aborts. */
  signal?: AbortSignal;
  /** Said once it has stopped by itself, with the code the process exits with: the runtime it serves (`runtime.fetch` itself) lost its store, 1. By default the process exits with it (`process.exit`); an app that has more to close first says so here, and exits itself. */
  stopped?: (code: number) => void;
}
```

Where to listen.

### Listener

```ts
import type { Listener } from "pairz/web/node";
type Listener = {
  hostname: string;
  port: number;
  url: URL;
  finished: Promise<void>;
  /** Stops listening; its sockets close. */
  shutdown(): Promise<void>;
}
```

A server listening: where, when it's done, and how to stop it (runtimes stay the app's).

### NodeAttached

```ts
import type { NodeAttached } from "pairz/web/node";
type NodeAttached = {
  request(req: IncomingMessage, res: ServerResponse): Promise<void>;
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): Promise<void>;
}
```

What a Node server calls for Pairz: its requests, and its sockets' upgrades.

### NodeFront

```ts
import type { NodeFront } from "pairz/web/node";
type NodeFront = {
  secret: string;
  person(req: IncomingMessage): string | undefined | Promise<string | undefined>;
  unit?(req: IncomingMessage): string | undefined | Promise<string | undefined>;
  /** Where the request came from, when the socket's is a proxy's (behind nginx or a load balancer: Express's `req.ip`, with its `trust proxy`): the socket's address otherwise. */
  address?(req: IncomingMessage): string | undefined;
}
```

The app's server as Pairz's front: the secret the units trust
(`caller.front`, with `caller.signIn`), the person the app's own session
says a request is (none: nobody's signed in), and the unit that session
is in (its id; none: an app of one runtime). See `vouch`.

### ServeOptions

```ts
import type { ServeOptions } from "pairz/web/node";
type ServeOptions = ListenOptions & {
  /** Takes the store's lease before the app opens, so one process at a time writes it (`(on) => lease(pool, { revision, ...on })`): this process waits for the one holding it, and hands over to the next. */
  hold?: (holding: Holding) => Promise<{ release(): Promise<void> }>;
  /** What a request gets until the app is open: by default a 503 to retry in 2 s, for a browser a page that says it's opening and asks again by itself. */
  starting?: (request: Request) => Response | Promise<Response>;
  /** How long running work gets to finish when it stops, in ms: 8 000 by default. */
  drain?: number;
  /** Said once it has stopped by itself (it handed over: 0; it lost the lease, or the app its store: 1) or by its `signal` (0). By default the process exits with it (`process.exit`); an app that has more to close first (its pool) says so here, and exits itself. */
  stopped?: (code: number) => void;
}
```

### bundle

```ts
import { bundle } from "pairz/web/node";
function bundle(entry: string | URL, options?: BundleOptions): Promise<Code>
```

Bundles a page's entry (a path, or a `file:` URL such as `new URL("./browser.tsx", import.meta.url)`).

### listen

```ts
import { listen } from "pairz/web/node";
function listen(fetch: (request: Request) => Response | Promise<Response>, options?: ListenOptions): Promise<Listener>
```

Serves a fetch handler (`runtime.fetch`): every request, sockets' upgrades
included. A runtime's own handler, lost, stops it and the process (above).

### serve

```ts
import { serve } from "pairz/web/node";
function serve<A extends App>(open: (upgrading: () => void) => Promise<A>, options?: ServeOptions): Promise<{ app: A; server: Listener; stop(): Promise<void> }>
```

Serves an app the way a deploy needs: it listens first, so the platform
sees it's up (requests are told it's starting), takes the store's lease if
it's given one (`hold`), then opens the app and serves it. `open` passes the
`upgrading` it's given to `createRuntime`, so that page says why when it's
what an older release stored being made this one's. It stops when
its `signal` aborts (SIGTERM), when `stop` is called, or when a newer
process asks for the lease: it stops listening (its sockets close, and
browsers reconnect, to the newer process), the app's running work gets
`drain` to finish, and the lease goes to whoever waits. A process that
loses the lease stops too, rather than write beside another, and so does
one whose app loses its store (`app.lost`: another process opened it,
without a lease or past it): a runtime has stopped serving by then, and
logged why. Stopped by itself, the process exits (`stopped`).

It rejects when it stops before the app is open, or the app fails to open.
What the app's `open` opened (its pool) stays the app's to close.

### toBun

```ts
import { toBun } from "pairz/web/node";
function toBun(fetch: Fetch, options?: {
  front?: BunFront;
}): BunAttached
```

A fetch handler as `Bun.serve`'s `fetch` and `websocket`: give both to the
app's own server (`Bun.serve({ fetch: …, websocket: pairz.websocket })`),
or call `pairz.fetch(request, server)` from the app's for Pairz's paths.

### toNode

```ts
import { toNode } from "pairz/web/node";
function toNode(fetch: Fetch, options?: {
  front?: NodeFront;
}): NodeAttached
```

A fetch handler as an `http.Server`'s handlers (on Node, and Bun's `node:http`).

## `pairz/workers`

### DurableNamespace

```ts
import type { DurableNamespace } from "pairz/workers";
type DurableNamespace = {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}
```

A Durable Object namespace's binding, as the Worker uses it.

### DurableState

```ts
import type { DurableState } from "pairz/workers";
type DurableState<S extends DurableStorage = DurableStorage> = {
  storage: S;
}
```

A Durable Object's state, as workerd gives the class (`ctx`).

### DurableStorage

```ts
import type { DurableStorage } from "pairz/workers";
type DurableStorage = {
  sql: {
    exec(query: string, ...bindings: unknown[]): { toArray(): Record<string, unknown>[]; one(): Record<string, unknown> };
  };
  transaction<T>(closure: () => Promise<T>): Promise<T>;
  get<T = unknown>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  getAlarm(): Promise<number | null>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}
```

A Durable Object's storage (`ctx.storage`): what the object uses (its
key-values and its alarm), and what `durableStore` from
`pairz/stores/durable` does (its SQL and its transactions).

### UnitApp

```ts
import type { UnitApp } from "pairz/workers";
type UnitApp = Omit<Parameters<typeof createRuntime>[0], "clock" | "fenceCheck">
```

What a unit's runtime is made of: `createRuntime`'s options, but what the object sets.

### UnitObjectClass

```ts
import type { UnitObjectClass } from "pairz/workers";
type UnitObjectClass<Env, S extends DurableStorage> = new (state: DurableState<S>, env: Env) => { fetch(request: Request): Promise<Response>; alarm(): Promise<void>; close(): Promise<void> }
```

A Durable Object class, as `unitObject` makes it.

### UnitOpening

```ts
import type { UnitOpening } from "pairz/workers";
type UnitOpening<Env, S> = {
  id: string;
  env: Env;
  storage: S;
  secret: string;
}
```

What `open` is given: the unit, the Worker's env, the object's storage, and its secret.

### alarmClock

```ts
import { alarmClock } from "pairz/workers";
function alarmClock(storage: Pick<DurableStorage, "setAlarm" | "deleteAlarm">, busy?: () => boolean): Clock & { arm(): void }
```

The runtime's timers on a Durable Object: `setTimeout` while it's in
memory, and its alarm at the soonest wake, or `KEEP_MS` ahead while
`busy()` (work pending), whichever comes first. `arm()` sets it again.

### unitObject

```ts
import { unitObject } from "pairz/workers";
function unitObject<Env, S extends DurableStorage = DurableStorage>(open: (unit: UnitOpening<Env, S>) => UnitApp | Promise<UnitApp>): UnitObjectClass<Env, S>
```

The Durable Object class whose instances are units' owners: each runs its
unit's runtime, as `open` makes it (its store, features, blobs: everything
but the clock, which is the object's alarm).

### unitWorker

```ts
import { unitWorker } from "pairz/workers";
function unitWorker<Env>(options: {
  /** The Durable Object namespace's binding, in `env` (`wrangler.jsonc`'s `durable_objects`). */
  binding: string;
  /** Which unit a request is for: one way, or several tried in order (as `runtimes` takes it). */
  unitOf: UnitOf | readonly UnitOf[];
}): { fetch(request: Request, env: Env): Promise<Response> }
```

The Worker: every request to its unit's object, by `unitOf` (none: 404).

## `pairz/terminal`

### Composer

```ts
import { Composer } from "pairz/terminal";
function Composer({ prompt }: {
  prompt: unknown;
}): ReactNode
```

### Entry

```ts
import type { Entry } from "pairz/terminal";
type Entry = {
  key: string;
  node: unknown;
}
```

### Part

```ts
import { Part } from "pairz/terminal";
function Part({ part }: {
  part: Observed;
}): ReactNode
```

### Scrollback

```ts
import { Scrollback } from "pairz/terminal";
function Scrollback({ entries }: {
  entries: Entry[];
}): ReactNode
```

Puts `entries` in the scrollback, the ones not printed yet. Draws nothing where it is.

### TerminalOptions

```ts
import type { TerminalOptions } from "pairz/terminal";
type TerminalOptions = {
  runtime: Runtime;
  /** Who is typing: the viewer every View renders for. */
  me: string;
  /** Who they are to the runtime: every call, read and View is theirs, and the access rules apply. Without one, the system acts (a tool for one). */
  actor?: Actor;
  /** The space they work in (new conversations go there). */
  space?: string;
  /** Printed first. */
  banner?: string;
  /** The terminal's whole screen (its alternate screen) instead of a scrolling log. */
  screen?: boolean;
  /** The app's own commands, beside the features' (and over them, by name). */
  commands?: Commands;
  /** Lines to run instead of what's typed (scripts, tests); it ends after them. */
  input?: AsyncIterable<string>;
  /** Where to draw (standard output by default). */
  stdout?: Writable & {
    columns?: number;
    isTTY?: boolean;
  };
  /** Printed after each line: how long it took and what the runtime did meanwhile. */
  footer?(line: { command?: string; ms: number; before: Stats; after: Stats }): string | undefined;
  /** Who `/as <name>` makes the one typing: lets one terminal play several people, to try things out. Without it, there's no `/as`. */
  become?(name: string): Promise<{ actor: Actor; space?: string }>;
}
```

### TypingContext

```ts
import { TypingContext } from "pairz/terminal";
const TypingContext: Context<Typing | undefined>
```

### terminal

```ts
import { terminal } from "pairz/terminal";
function terminal(options: TerminalOptions): Promise<void>
```

Runs the terminal until its input ends, `/quit`, or Ctrl+C.

- Everything in `pairz/features/terminal/contract`.

## `pairz/exporters`

### exposition

```ts
import { exposition } from "pairz/exporters";
function exposition(metrics: {
  collect(): Snapshot;
})
```

A fetch handler answering scrapes with what `metrics` holds now.

### otlp

```ts
import { otlp } from "pairz/exporters";
function otlp(options: {
  url: string;
  headers?: Record<string, string>;
  /** Gives up on a request after this many ms (10 s). */
  timeout?: number;
}): Exporter
```

Posts every snapshot to `url` (`/v1/metrics` is added when missing).

### text

```ts
import { text } from "pairz/exporters";
function text(snapshot: Snapshot): string
```

A snapshot as Prometheus text.

- From `pairz`: `createMetrics`.

## `pairz/describe`

### ActionDeclaration

```ts
import type { ActionDeclaration } from "pairz/describe";
type ActionDeclaration = {
  name: string;
  /** Its description, or nothing. */
  summary: string;
  input?: JSONSchema;
  /** Its calls are on the record (`action.started/completed/failed`). */
  recorded: boolean;
  /** Fields its calls are recorded without. */
  private: string[];
  /** It does only what commits with a transaction: another's `tx.call` runs it there. */
  atomic?: true;
  /** Each call opens a transaction or joins the caller's. */
  transaction?: true;
  /** The named grant its code runs as once admitted. */
  as?: string;
  /** No `allow`: feature code, schedules and the system call it, nobody outside. */
  internal?: true;
  callers?: Callers;
  helper?: Helper;
  /** Why a caller is `some`. */
  note?: string;
  /** The agent tool that calls it (its code names it). */
  tool?: string;
}
```

### Admission

```ts
import type { Admission } from "pairz/describe";
type Admission = "yes" | "no" | "some"
```

Whether `allow` lets a caller in: `some` when it depends on input (it reads
the input to decide, or throws without the right one).

### CallerKind

```ts
import type { CallerKind } from "pairz/describe";
type CallerKind = "person" | "agent" | "contact" | "anonymous" | "key" | "routine" | "maintenance"
```

The made-up callers `allow` is asked about.

### Callers

```ts
import type { Callers } from "pairz/describe";
type Callers = Record<CallerKind, Admission>
```

Who outside may call (or run, or emit) it, by kind of caller.

### CheckDeclaration

```ts
import type { CheckDeclaration } from "pairz/describe";
type CheckDeclaration = {
  /** The resource kinds its startup check read. */
  reads: string[];
  /** Unrecorded Actions it asked (`models.check`). */
  asks: string[];
  /** What it says with only the feature's own resources set: what an operator must add. */
  refuses?: string;
  /** What it says is off with only its own resources set: what an operator adds to turn it on. */
  off?: string;
}
```

### CollectionDeclaration

```ts
import type { CollectionDeclaration } from "pairz/describe";
type CollectionDeclaration = {
  name: string;
  /** Its schema's `description`, when it has one. */
  summary: string;
  /** `documents` change; `records` are appended and never change (a ledger); `live` is memory only; `usage` is what events used, read and never written. */
  kind: "documents" | "records" | "live" | "usage";
  /** Its schema's top-level properties. */
  fields: string[];
  schema: JSONSchema;
  /** False: kept in the owner's memory, gone on restart, never on the record. */
  durable: boolean;
  /** Its writes are on the record, as `<name>.created/updated/deleted` events. */
  recorded: boolean;
  /** Fields only trusted code reads (tokens, keys). */
  private: string[];
  /** Under the access rules: it's one of its `shared` resource's entries. */
  shared: boolean;
  /** Fields holding vectors (embeddings). */
  vectors: string[];
  indexes: IndexDef[];
  queries: QueryDeclaration[];
}
```

### DECLARATION_FORMAT

```ts
import { DECLARATION_FORMAT } from "pairz/describe";
const DECLARATION_FORMAT: 1
```

The declaration format's version: a change that breaks readers bumps it.

### DEPENDS

```ts
import { DEPENDS } from "pairz/describe";
const DEPENDS: "depends on input"
```

What a `some` means, in words.

### Declaration

```ts
import type { Declaration } from "pairz/describe";
type Declaration = {
  format: typeof DECLARATION_FORMAT;
  name: string;
  /** What it is, in a sentence (its doc's first, found by the CLI). */
  summary?: string;
  requires: string[];
  /** The package it comes in, when known (`pairz`, `@pairz/work`). */
  package?: {
    name: string;
    version?: string;
  };
  /** The `pairz` versions it runs on, when known (`^1.0.0`). */
  runtime?: string;
  /** Where it ships: with `pairz` (standard), in a package of its own… */
  layer?: string;
  keeps: CollectionDeclaration[];
  /** Indexes it adds to collections other features declare. */
  indexes: { collection: string; indexes: IndexDef[] }[];
  /** The collections it puts under the access rules (its `shared` resource). */
  shared: SharedDeclaration[];
  /** The collections its guard has a rule for: `byCollection`'s keys. None: no guard, or one that doesn't say (`powers` has `guard` either way). */
  guards?: string[];
  actions: ActionDeclaration[];
  tools: ToolDeclaration[];
  views: ViewDeclaration[];
  routes: RouteDeclaration[];
  needs: NeedDeclaration[];
  emits: EventDeclaration[];
  /** Its collections' changes, on the record. */
  changes: string[];
  /** Event types its Processors react to. */
  listens: string[];
  processors: ProcessorDeclaration[];
  schedules: ScheduleDeclaration[];
  powers: Power[];
  resources: {
    /** What it provides, by kind and entry name. */
    provides: Record<string, Record<string, EntryDeclaration>>;
    reads: ResourceRead[];
  };
  adapters: Record<string, string[]>;
  workers: WorkerDeclaration[];
  check: CheckDeclaration | null;
  /** Its settings, from its contract's types (found by the CLI). */
  settings: SettingDeclaration[];
  listing: Listing;
}
```

### DescribeOptions

```ts
import type { DescribeOptions } from "pairz/describe";
type DescribeOptions = {
  summary?: string;
  package?: {
    name: string;
    version?: string;
  };
  runtime?: string;
  layer?: string;
  /** Resource kinds its code reads (a scan of its files): added as `source`. */
  reads?: string[];
  settings?: SettingDeclaration[];
  /** How long its startup check may take, in ms (1000). */
  checkTimeout?: number;
}
```

### EntryDeclaration

```ts
import type { EntryDeclaration } from "pairz/describe";
type EntryDeclaration = {
  description?: string;
  title?: string;
  view?: string;
  action?: string;
  /** `null`: it removes another feature's entry. */
  removes?: true;
}
```

A resource entry, in brief: what it says about itself when it's an object.

### EventDeclaration

```ts
import type { EventDeclaration } from "pairz/describe";
type EventDeclaration = {
  type: string;
  summary: string;
  schema: JSONSchema;
  /** Who may emit it from outside; none: the system alone. A key never may. */
  internal?: true;
  callers?: Callers;
}
```

An event it declares, beyond its collections' changes and its Actions' lifecycle.

### Helper

```ts
import type { Helper } from "pairz/describe";
type Helper = "people" | "inPerson" | "contacts" | "peopleOrContacts" | "isMaintenance" | "anyone"
```

The runtime's helpers an `allow` may be, by name (`anyone`: it lets every caller in).

### Listing

```ts
import type { Listing } from "pairz/describe";
type Listing = {
  /** Whether a hub may list it: no problems. */
  listable: boolean;
  /** What stops it being listed, in words. */
  problems: string[];
  /** What a person should know before adding it (Actions open to anyone…). */
  warnings: string[];
}
```

### NeedDeclaration

```ts
import type { NeedDeclaration } from "pairz/describe";
type NeedDeclaration = {
  kind: "setting" | "secret";
  /** Where it goes in the app's resources: `google.clientId`, `whatsapp.<name>.token`. */
  path: string;
  summary: string;
  required: boolean;
  type?: string;
}
```

Something the operator gives it: a setting in a resource, or a secret.

### PROBES

```ts
import { PROBES } from "pairz/describe";
const PROBES: Record<CallerKind, Actor>
```

The callers, as `allow` is asked about them, each with where its work is
(`in`): a person; an agent working for one (`for`); a contact; someone
signed out; a key, its person's with a scope of its own; a routine, a
person's work done for them (`origin`); and the maintenance key. A key and
a routine are what `inPerson` keeps out, and `people` lets in.

### Place

```ts
import type { Place } from "pairz/describe";
type Place = "web" | "terminal" | "prompt" | "other"
```

Where a View shows, from its name: the web, the terminal, the model's prompt, or elsewhere.

### Power

```ts
import type { Power } from "pairz/describe";
type Power = "who" | "guard" | "labels" | "workers"
```

What it does beyond its own data, shown the way a browser extension's broad permissions are.

### ProcessorDeclaration

```ts
import type { ProcessorDeclaration } from "pairz/describe";
type ProcessorDeclaration = {
  name: string;
  /** The event types that wake it ("*": every one). */
  on: string[];
  where?: Filter;
  /** Whether events run in order by a key of its own. */
  keyed: boolean;
  /** The named grant it runs as, for nobody, instead of as each event's actor. */
  as?: string;
  /** "now": new, it starts at the log's end rather than its first event. */
  start?: "now";
}
```

### QueryDeclaration

```ts
import type { QueryDeclaration } from "pairz/describe";
type QueryDeclaration = {
  name: string;
  /** What it answers (its `description`). */
  summary?: string;
  /** Its params' JSON Schema (its `input`). */
  input?: JSONSchema;
  internal?: true;
  callers?: Callers;
  helper?: Helper;
  note?: string;
}
```

Who outside reaches a named query (`internal`: feature code alone, a bare function).

### Readable

```ts
import type { Readable } from "pairz/describe";
type Readable = Feature & {
  reads?: string[];
}
```

A feature that says which resource kinds it reads (a proposal, not yet in
`Feature`): its settings and the kinds other features fill for it (`tools`,
`shared`). Without it, a feature's reads are found only where its startup
check or its code shows them.

### ResourceRead

```ts
import type { ResourceRead } from "pairz/describe";
type ResourceRead = {
  kind: string;
  found: ("declared" | "check" | "source")[];
}
```

A resource kind it reads, and how that was found: `declared` (its `reads`,
see `Readable`), `check` (its startup check read it), `source` (its code
reads it, found by a scan of its files: the CLI's).

### RouteDeclaration

```ts
import type { RouteDeclaration } from "pairz/describe";
type RouteDeclaration = {
  /** Its `URLPattern`: a pathname, or a whole URL with a host. */
  path: string;
  /** The methods its code names, as one (`GET, POST`); `ANY` when it names none. */
  method: string;
  methods: string[];
  /** It takes whole hosts, whatever the path (`https://*-preview.example.com/*`). */
  host: boolean;
  /** Its path starts with the feature's name (`/mcp/*` for `mcp`). */
  underName: boolean;
  /** It removes another feature's route (`null`). */
  removes?: true;
}
```

### ScheduleDeclaration

```ts
import type { ScheduleDeclaration } from "pairz/describe";
type ScheduleDeclaration = {
  name: string;
  /** When, in words: `every 1h`, `cron 20 0 * * * (UTC)`. */
  when: string;
  /** What the Action it calls says it does. */
  summary: string;
  call?: string;
  cron?: string;
  timezone?: string;
  every?: string | number;
  /** Runs once, when the runtime first starts with it (a migration). */
  once?: true;
  /** A change to a schedule another feature declared. */
  patch?: true;
  removes?: true;
}
```

### SettingDeclaration

```ts
import type { SettingDeclaration } from "pairz/describe";
type SettingDeclaration = {
  kind: string;
  /** The TypeScript type, by name (`GoogleSettings`). */
  type?: string;
  /** Whether that type is exported by the feature's module or contract. */
  inContract?: boolean;
  /** The fields, of each entry when the kind is a map (`whatsapp.<name>.token`). */
  fields: SettingField[];
  each?: boolean;
  doc?: string;
}
```

A resource kind the operator sets, with its type's fields.

### SettingField

```ts
import type { SettingField } from "pairz/describe";
type SettingField = {
  name: string;
  type: string;
  optional: boolean;
  doc?: string;
  /** A credential: a key, token, secret or password. */
  secret: boolean;
}
```

A field of a setting, from the TypeScript type its contract exports (found by the CLI).

### SharedDeclaration

```ts
import type { SharedDeclaration } from "pairz/describe";
type SharedDeclaration = {
  collection: string;
  options: Record<string, unknown>;
}
```

A collection the access rules cover: a `shared` resource entry, with its options.

### ToolDeclaration

```ts
import type { ToolDeclaration } from "pairz/describe";
type ToolDeclaration = {
  name: string;
  summary: string;
  title?: string;
  input?: JSONSchema;
  offer?: true | string[] | "decides";
}
```

A tool it gives agents (its `tools` resource). `offer`: whom it reaches without being listed in
an agent's `tools` (every agent, these, or where it `decides`); none, only agents that list it.

### ViewDeclaration

```ts
import type { ViewDeclaration } from "pairz/describe";
type ViewDeclaration = {
  name: string;
  place: Place;
  /** It removes another feature's View of this name (`null`). */
  removes?: true;
}
```

### WorkerDeclaration

```ts
import type { WorkerDeclaration } from "pairz/describe";
type WorkerDeclaration = {
  kind: string;
  admit: string;
  ready?: string;
  gone?: string;
  workloads: string[];
}
```

### admission

```ts
import { admission } from "pairz/describe";
function admission(allow: (actor: Actor, input: any, ctx: AllowContext) => unknown, actor: Actor, input?: unknown): Admission
```

Asks `allow` about one caller, with `input`, as the runtime asks it
(`allows`), with no database: `some` when it reads the input, throws, or
waits on the running app.

### describe

```ts
import { describe } from "pairz/describe";
function describe(feature: Feature, options?: DescribeOptions): Promise<Declaration>
```

Describes a feature: everything it declares, as JSON (see `Declaration`).
Runs nothing of it but its `allow`s, with made-up callers, and its startup
check, on its own configuration with every call it makes refused.

### helperOf

```ts
import { helperOf } from "pairz/describe";
function helperOf(allow: unknown): Helper | undefined
```

Which runtime helper an `allow` is: the helper itself, or a function of its
name that lets in exactly whom it does (the maintenance feature's
`isMaintenance`, a helper from another copy of the runtime). A feature's
own function of the same name that lets in others isn't one.

### listing

```ts
import { listing } from "pairz/describe";
function listing(d: Omit<Declaration, "listing">): Listing
```

Whether a hub may list the feature, and what a person should know first.
Listable: every collection's schema says what its documents hold; every
Action declares `allow` or is internal (true by construction: without
`allow`, nobody outside calls it); every route lives under the feature's
name (`/<name>/…`); every setting it reads is a type its contract exports.

### methodsOf

```ts
import { methodsOf } from "pairz/describe";
function methodsOf(route: Route): string[]
```

The HTTP methods a route's code names (`request.method === "POST"`).

### minimalOf

```ts
import { minimalOf } from "pairz/describe";
function minimalOf(schema: unknown, depth?: number): unknown
```

A small input that a JSON Schema accepts: its required fields, each the
simplest value of its type ("x" for a string, which most checks take).

### placeOf

```ts
import { placeOf } from "pairz/describe";
function placeOf(name: string, shell?: "web" | "terminal"): Place
```

Where a View shows, from its name, else from the shell its feature builds on.

### probe

```ts
import { probe } from "pairz/describe";
function probe(allow: (actor: Actor, input: any, ctx: AllowContext) => unknown, input?: unknown): Callers
```

Asks `allow` about each made-up caller, with `input`: whom it lets in.

### underName

```ts
import { underName } from "pairz/describe";
function underName(path: string, feature: string): boolean
```

Whether a route's path starts with the feature's name: `/mcp/*` for `mcp`.

## `pairz/testing`

### FakeComputer

```ts
import type { FakeComputer } from "pairz/testing";
type FakeComputer = {
  worker: ReturnType<typeof createWorker>;
  asked: { work: string; input: Record<string, unknown> }[];
  credential(): string;
}
```

A fake computer: its worker (`ready`, `stop()`), what it was asked, and the secret it keeps now.

### Fn

```ts
import type { Fn } from "pairz/testing";
type Fn = () => unknown
```

### Options

```ts
import type { Options } from "pairz/testing";
type Options = {
  name: string;
  fn: Fn;
  ignore?: boolean;
}
```

### SignInWith

```ts
import type { SignInWith } from "pairz/testing";
type SignInWith = { identifier: string; password: string } | { email: string; password: string } | { name: string }
```

How it signs in, as the sign-in page's forms do: with an identifier and a
password (password sign-in's, `POST /signin/password`), an email and a
password (email sign-in's, `/signin/email`), or a name, on this machine
(dev sign-in's, `/signin/dev`).

### TEST_ACTOR

```ts
import { TEST_ACTOR } from "pairz/testing";
const TEST_ACTOR: "x-test-actor"
```

The header `testWho` believes: who a test's request is, as JSON (`{ kind, id }`).

### TestActor

```ts
import type { TestActor } from "pairz/testing";
type TestActor = {
  kind: string;
  id: string;
}
```

Who a test client is signed in as: a person by their id.

### TestClient

```ts
import type { TestClient } from "pairz/testing";
type TestClient = {
  /** Who it's signed in as; undefined before signing in and after signing out. */
  readonly actor: TestActor | undefined;
  /** Collections as the person reads and writes them from the page (a plain save, a watch). */
  db: Client["db"];
  /** Signs in as the sign-in page does, keeps the session's cookie, and connects as that person, as the page does once signed in. Signed in as someone already, it leaves that connection first. Who it is now. A refusal throws with the route's words and its code (`unauthorized`, `too_many`…). */
  signIn(how: SignInWith): Promise<TestActor>;
  /** Calls an Action as the person, as the page's handlers do. With `id` (theirs alone), sent again it answers what the first did. With `in`, where the page that calls is (a space). */
  call<R = unknown>(action: AppName<"actions">, input?: unknown, options?: { id?: string; in?: string }): Promise<R>;
  /** Runs a named query as the person (`"order.mine"`: the collection's, then the query's name). */
  query<R = unknown>(name: AppName<"queries">, params?: unknown): Promise<R>;
  /** Observes a View here, as the page does (its front end, from `features`): its reads come from the app, and it runs again as they change. With `in`, from a space's page. Close it when done; `close()` closes all. */
  observe<R = unknown>(view: ViewName, item?: unknown, options?: { in?: string }): TestView<R>;
  /** A request to the app with the client's cookies, as the page's own `fetch` sends it: a path is the app's (`/me`), a URL anyone's. */
  fetch(path: string, init?: RequestInit): Promise<Response>;
  /** Signs out as the page does (`POST /signout`): the session ends, and its cookie goes. */
  signOut(): Promise<void>;
  /** Leaves the app: its connection closes, and the Views it observes with it. */
  close(): Promise<void>;
}
```

### TestClientOptions

```ts
import type { TestClientOptions } from "pairz/testing";
type TestClientOptions = {
  /** The app's web front ends, as its page's code lists them (each feature's `web.ts`): the Views `observe` runs here. None: it observes no Views. */
  features?: Features;
  /** What it calls the app with: the platform's `fetch` unless said. */
  fetch?: typeof fetch;
}
```

How a test client connects to its app.

### TestView

```ts
import type { TestView } from "pairz/testing";
type TestView<R = unknown> = Observation<R> & {
  /** Resolves with what the View shows once `test` passes on it, now or after a change; rejects after `ms` (5 000) with what it showed last. */
  until(test: (value: R) => boolean, ms?: number): Promise<R>;
}
```

A View observed by a test client, and a way to wait for what it shows.

### WorkerWorkHandler

```ts
import type { WorkerWorkHandler } from "pairz/testing";
type WorkerWorkHandler = (context: WorkerWorkContext) => WorkerWorkResult | Promise<WorkerWorkResult>
```

### args

```ts
import { args } from "pairz/testing";
function args(): string[]
```

The arguments a script was run with.

### boundaries

```ts
import { boundaries } from "pairz/testing";
function boundaries(options: {
  root: string | URL;
  features: Features;
  folders?: Record<string, string>;
}): string[]
```

What breaks the boundaries of the app's features under `root`: each as
`<file> → <import>: why`, its paths from `root`. None when they're kept.

### createWorker

```ts
import { createWorker } from "pairz/testing";
function createWorker(options: WorkerOptions, callbacks?: WorkerLifecycleCallbacks): Worker
```

Creates and immediately starts one functional Worker capability.

Activation, registration, and handshake are application-owned operations.
An in-process Worker may omit them and use the Hypervisor transport's
ephemeral provisioning implementation.

### env

```ts
import { env } from "pairz/testing";
function env(name: string): string | undefined
```

An environment variable, or undefined (a `PAIRZ_*` one, or the name it had before).

### fakeComputer

```ts
import { fakeComputer } from "pairz/testing";
function fakeComputer(topic: string, first: string, options?: {
  lose?: boolean;
  info?: Record<string, unknown>;
  updates?: boolean;
  workloads?: Record<string, WorkerWorkHandler>;
}): FakeComputer
```

### host

```ts
import { host } from "pairz/testing";
function host(hypervisor: Hypervisor): Promise<{ url: string | URL; shutdown(): Promise<void> }>
```

Serves an owner's Hypervisor (for remote executors) with this runtime's Oxian host adapter.

### openTo

```ts
import { openTo } from "pairz/testing";
function openTo(actor: Actor, features: Features): string[]
```

What `actor` is let into of each of `features`, each on its own (some are
alternatives to each other): the Actions whose `allow` admits it, the named
queries that do, and the events it may hear, asked as it would ask about
itself (its own id wherever one is named), sorted. For checking that a kind
of caller (a contact, a key) reaches only what's opened to it. This synchronous
inventory throws for an async or database-backed check. Test that rule with the running app.

```ts
assertEquals(openTo({ kind: "contact", id: "c-1" }, [workflows, documents]), []);
```

### runtime

```ts
import { runtime } from "pairz/testing";
const runtime: "deno" | "bun" | "node"
```

Which runtime runs the tests.

### serve

```ts
import { serve } from "pairz/testing";
function serve(handler: (request: Request) => Response | Promise<Response>): Promise<{ url: string; close(): Promise<void> }>
```

A local HTTP server answering with `handler`, streaming its responses.

### spawn

```ts
import { spawn } from "pairz/testing";
function spawn(script: string, options?: {
  args?: string[];
  env?: Record<string, string>;
}): { exited: Promise<number | null>; kill(): void }
```

Runs a TypeScript file in a child process of this same runtime.

### tempDir

```ts
import { tempDir } from "pairz/testing";
function tempDir(): string
```

A new, empty temporary directory, removed when the process ends.

### tempFile

```ts
import { tempFile } from "pairz/testing";
function tempFile(suffix?: string): string
```

A path for a new file in a temporary directory (the file isn't created).

### temporary

```ts
import { temporary } from "pairz/testing";
function temporary<S extends { close(): Promise<void>; drop?(): Promise<void> }>(store: S | Promise<S>): Promise<S>
```

A store whose `close` also deletes what it holds (a test's own Postgres schema).

### test

```ts
import { test } from "pairz/testing";
function test(name: string | Options, fn?: Fn): void
```

A test: `test(name, fn)` or `test({ name, fn, ignore })`. What it made in
temporary directories goes when it ends (tests in a file run one by one).

### testClient

```ts
import { testClient } from "pairz/testing";
function testClient(url: string, options?: TestClientOptions): TestClient
```

A client of the app at `url` (`http://127.0.0.1:8080`, or an org's
`…/o/acme`), as its web page is: see the module's header. It connects
once it signs in.

### testWho

```ts
import { testWho } from "pairz/testing";
const testWho: Feature
```

A test's way to say who a request is: a feature whose `who` believes the
`x-test-actor` header (an actor, as JSON). For tests alone: in an app, it
would let anyone be anyone.

### ticketFor

```ts
import { ticketFor } from "pairz/testing";
function ticketFor(runtime: {
  fetch(request: Request): Promise<Response>;
}, actor: Actor): Promise<string>
```

A one-time ticket for `actor`, from the runtime's `POST /connect` (with
`testWho` among its features): what an in-process client connects with.

## `pairz/testing/words`

### englishLeft

```ts
import { englishLeft } from "pairz/testing/words";
function englishLeft(markup: string, area: string): string[]
```

The English pieces of `area`'s words (between their blanks, long enough to be words) in `markup`.

### keyed

```ts
import { keyed } from "pairz/testing/words";
function keyed(area: string, phrases: Record<string, Phrase>): Record<string, Phrase>
```

Phrases as an area defines them (`defineWords(area, phrases)`), by their whole keys.

### pseudoWords

```ts
import { pseudoWords } from "pairz/testing/words";
function pseudoWords(area?: string): Words
```

Every known key (of `area`, or all), saying `«area.key»` in each plural form.

### wordsList

```ts
import { wordsList } from "pairz/testing/words";
function wordsList(words: Record<string, Phrase>): string[]
```

Words by key with their English, as a Markdown list grouped by area (`shell.goHome` under
`## shell`), sorted: what `hosts/web/WORDS.md` is made of, and a package's WORDS.md.
