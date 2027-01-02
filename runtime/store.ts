/**
 * The storage port. The runtime persists exactly five things, events, nodes
 * (documents), edges, vectors and blobs, and speaks MongoDB's API to the
 * adapter. Each adapter executes it natively: JavaScript in memory, SQL over
 * jsonb in PostgreSQL, JSON functions in SQLite.
 */

import type { Plan } from "./aggregate.ts";
import type { JSONSchema } from "json-schema-to-ts";
import type { WriteOp } from "./ops.ts";

/** A document of a collection. `_id` is its node id. */
export type Doc = { _id: string; [field: string]: unknown };

/** A MongoDB filter: field paths (dot notation) to values or `$` operators. */
export type Filter = Record<string, unknown>;

/** A MongoDB update: `$set`, `$unset`, `$inc`, `$push`, `$pull`, `$addToSet`. */
export type Update = Record<string, Record<string, unknown>>;

export type FindOptions = {
  /** `{ field: 1 }` ascending, `{ field: -1 }` descending. */
  sort?: Record<string, 1 | -1>;
  limit?: number;
  skip?: number;
  /**
   * The fields to keep (`{ name: 1, size: 1 }`, `_id` too unless `_id: 0`)
   * or to leave out (`{ data: 0 }`), as MongoDB's `find` takes them. The
   * owner applies it as it reads, before it loads any large value: a field
   * left out costs no blob read (a file's metadata, without its content).
   * Stores are never given one.
   */
  projection?: Projection;
};

/** Which fields a read keeps (`{ field: 1 }`) or leaves out (`{ field: 0 }`): see `FindOptions`. */
export type Projection = Record<string, 0 | 1 | boolean>;

/** An immutable fact. `seq` is its position in the owner's log. */
/**
 * Who acts: bound once by an outside call (a person, a key, a device, a
 * channel), carried by everything it causes. The runtime gives it no meaning
 * beyond `kind` and `id`, and `in`, where the work is, which it only carries
 * (see actor.ts), and `via`, whose work brought it here (code acting as
 * someone, `ctx.as`), as they are: who came before them is the record's
 * (each event's `cause`), and what the rules read of it is worked out as the
 * actor is made (`behalf`). Features (access) give it meaning. None: the
 * system.
 *
 * Fields Pairz sets on an actor code makes from another (`ctx.as`), never an
 * app: `behalf` (who works on the principal's behalf, `null` for nobody),
 * `principal` (in one it keeps, whose work theirs was) and `root` (the job
 * it was made in, a digest of that job's actor: in `ctx.actor` inside a job,
 * so app code that stores or returns `ctx.actor` keeps it too, which is
 * harmless; the record and timers never do). See actor.ts.
 */
export type Actor = { kind: string; id: string; in?: string; via?: Actor; [more: string]: unknown };

export type Event = {
  seq: number;
  id: string;
  type: string;
  data: Record<string, unknown>;
  /** The event that caused this one. */
  cause?: string;
  /** Who did it: the log is the audit trail. None: the system. */
  actor?: Actor;
  /**
   * What the work it records used, and what that cost: read as rows of `sys.usage` (see
   * usage-rows.ts). Never in `data`, so nothing that copies an event's data shows a cost.
   */
  usage?: UsageEntry[];
  at: string;
};

/**
 * One use: what of, how much, for whom and at what money (USD). Written once,
 * with its event, and never changed: a correction is another event's entry,
 * which names the one it corrects.
 */
export type UsageEntry = {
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
  saved?: { cost?: number; price?: number };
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
  /**
   * When. One later than the event that records it is given that event's time, and an event
   * keeps its entries in order of theirs (reads by time find them by both).
   */
  at: string;
  [field: string]: unknown;
};

/** A directed relation between two documents. */
export type Edge = { from: string; type: string; to: string; data?: Record<string, unknown> };

/** Content stored by its hash (`sha256-…`): the same content is stored once. */
export type Blob = { id: string; data: Uint8Array; type?: string };

/** One document a write changed: `before` is null when created, `after` when deleted. */
export type Change = { _id: string; before: Doc | null; after: Doc | null };

/** The embedding held in one vector field of one document. */
export type Vector = { collection: string; doc: string; field: string; embedding: number[] };

/** A document `nearest` found, with its cosine similarity to the query (-1 to 1). */
export type Scored = Doc & { _score: number };

/**
 * Reads, available inside and outside a transaction. `find`, `findOne`,
 * `count` and `aggregate` read committed events' usage too, as the documents
 * of the collection `sys.usage`: one a use, `{ _id, event, ...entry }`, its
 * `_id` the event's id, `#` and the entry's place in it (see usage-rows.ts).
 */
export type Reader = {
  find(collection: string, filter?: Filter, options?: FindOptions): Promise<Doc[]>;
  /**
   * The documents matching `filter` whose `field` vector is nearest `vector`
   * (cosine similarity), best first; ties keep insertion order. Vectors of
   * another length don't take part.
   */
  nearest(
    collection: string,
    field: string,
    vector: number[],
    options?: { filter?: Filter; limit?: number },
  ): Promise<Scored[]>;
  findOne(collection: string, filter?: Filter, options?: FindOptions): Promise<Doc | null>;
  count(collection: string, filter?: Filter): Promise<number>;
  /** Groups and totals matching documents (see aggregate.ts); the plan is already checked. */
  aggregate(collection: string, plan: Plan): Promise<Doc[]>;
  edges(query: { from?: string; type?: string; to?: string }): Promise<Edge[]>;
  blob(id: string): Promise<Blob | null>;
  events(after: number, limit?: number): Promise<Event[]>;
  /** The event with this id and the events it caused, of these types, in log order. */
  related(id: string, types: string[]): Promise<Event[]>;
};

/**
 * One owner command. Writes are visible to its own reads and commit atomically.
 * Each write reports the documents it actually changed; a write that leaves a
 * document as it was reports nothing for it.
 */
export type Transaction = Reader & {
  /**
   * Inserts documents; an `_id` that exists fails the transaction, or with
   * `ifAbsent` is left as it is (and reports no change).
   */
  insert(
    collection: string,
    docs: Doc[],
    options?: { ifAbsent?: boolean },
  ): Promise<{ changes: Change[] }>;
  update(
    collection: string,
    filter: Filter,
    update: Update,
    options?: { many?: boolean; upsert?: boolean },
  ): Promise<{ matched: number; modified: number; upsertedId?: string; changes: Change[] }>;
  replace(
    collection: string,
    filter: Filter,
    doc: Omit<Doc, "_id">,
    options?: { upsert?: boolean },
  ): Promise<{ matched: number; upsertedId?: string; changes: Change[] }>;
  delete(
    collection: string,
    filter: Filter,
    options?: { many?: boolean },
  ): Promise<{ deleted: number; changes: Change[] }>;
  /**
   * Writes documents the collection has, by `_id`, each whole, in one go, and
   * says nothing of what they were: for changing how very many are stored
   * (reshape.ts). One it hasn't is left out. Nothing records it.
   */
  rewrite(collection: string, docs: Doc[]): Promise<void>;
  /**
   * Deletes a whole collection (its documents and their vectors) in one go,
   * reading none of them, and says how many documents it had: for moving a
   * collection's data elsewhere. Nothing records it.
   */
  clear(collection: string): Promise<number>;
  link(edge: Edge): Promise<void>;
  unlink(edge: Omit<Edge, "data">): Promise<void>;
  /** Idempotent: the id is the content's hash. */
  putBlob(blob: Blob): Promise<void>;
  /** Sets (or replaces) a document's vector for one field. */
  putVector(vector: Vector): Promise<void>;
  /** Removes these documents' vectors: every field's, or one field's. */
  deleteVectors(collection: string, docs: string[], field?: string): Promise<void>;
  /** Appends an event; it gets its `seq` when the transaction commits. */
  emit(event: Emitted): void;
  /**
   * Appends events now, ahead of those emitted, and answers them, for moving
   * very many: the transaction holds none of them, nor answers them itself
   * (`events`). One whose id is in the log already isn't among them.
   */
  append(events: Emitted[]): Promise<Event[]>;
  /**
   * Optional, for the owner's retention sweep (retain.ts): drops what calls
   * of these Actions recorded before `before` (a time as `at` holds it)
   * were given and answered: `data.input` of each `action.started`, and
   * `data.result` of each `action.completed`, each then marked `dropped:
   * true`. Nothing else changes: every other field stays (`usage` too), no
   * event goes and no `seq` moves. At most `limit` events, none already dropped. Answers
   * how many, and the calls among them whose result had private fields
   * (`data.private`), kept whole apart for the owner to drop too. A SQL
   * store finds them by an index that holds only what's left to drop.
   */
  dropPayloads?(
    drop: { actions: string[]; before: string; limit: number },
  ): Promise<{ dropped: number; private: string[] }>;
  /**
   * Optional, for maintenance only (runtime/maintain.ts): runs one SQL
   * statement as it is, in this transaction, and says how many rows it
   * changed. It bypasses schemas and per-document events, so it runs only in
   * a `maintenance` transaction, and a statement that changes the store's own
   * state (its fencing epoch, Processors' positions) is refused. A SQL store
   * has it, where SQL can reach nothing but this store's own data.
   */
  execute?(sql: string, params?: unknown[], options?: { timeout?: number }): Promise<Executed>;
};

/** A row a SQL statement returned, as the database driver gives it. */
export type Row = Record<string, unknown>;

/**
 * What a maintenance read returned: its rows; `cut` when it stopped before
 * a row that would pass its bytes (more may follow); `inline` when it ran on
 * the store's own connection, with no timeout (a SQLite store that can't
 * read apart).
 */
export type Inspected = Row[] & { cut?: true; inline?: true };

/** What a maintenance statement did: rows it returned (`RETURNING`), and rows it changed. */
export type Executed = { rows: Row[]; changed: number };

/**
 * A declared index: its fields, each a scalar of one type. One of them may hold a list of them
 * (`list`): the index then has an entry for each of its values.
 */
export type IndexSpec = {
  fields: { path: string; type: ScalarType; list?: true }[];
  /** The documents it holds, when not all (`CollectionDef.indexes`), and the scalars that asks of. */
  where?: { filter: Filter; fields: { path: string; type: ScalarType }[] };
};
export type ScalarType = "string" | "number" | "boolean";

/** An event to record, as a write or an emit asks for it. */
export type Emitted = {
  id?: string;
  type: string;
  data: Record<string, unknown>;
  cause?: string;
  actor?: Actor;
  /** What the work it records used (see `Event.usage`). */
  usage?: UsageEntry[];
  /**
   * When it happened, for an event that moves an older record into the log:
   * its `seq` is still the next one. None: now, as it commits.
   */
  at?: string;
};

/**
 * Writes and events, in order, which a store may run as a single atomic
 * command instead of a transaction (see `Store.command`).
 */
export type Command = {
  /**
   * Each write is validated, with large values already offloaded to `blobs`.
   * With `record`, it records `<collection>.created/updated/deleted` for each
   * document it changes, right after it: `{ _id, doc }`, plus `changed` and
   * `removed` (sorted) for updates. The documents it records go without the
   * collection's `private` fields (dot paths), as the log always does.
   */
  steps: ({ write: WriteOp; record: boolean; private?: string[] } | { emit: Emitted })[];
  cause?: string;
  /** Who the recorded events' writes were done by. */
  actor?: Actor;
  /** Blobs the writes refer to; ids already in the store are skipped. */
  blobs: Blob[];
  positions?: Record<string, number>;
};

export type Store = Reader & {
  /** Claims ownership: bumps the fencing epoch. A previous owner can no longer commit. */
  open(): Promise<{ epoch: number }>;
  /**
   * Runs `work` as one atomic, fenced transaction and returns its result with
   * the committed events. Throws `fenced` if another owner claimed the store.
   * `positions` (Processor positions) are saved with the commit.
   * `maintenance`: a transaction for maintenance SQL (`execute`). It runs
   * alone (the writes running end first, and the next wait for it), and a
   * store may run it on a connection of its own.
   */
  transaction<T>(
    epoch: number,
    work: (tx: Transaction) => Promise<T>,
    options?: { positions?: Record<string, number>; maintenance?: boolean },
  ): Promise<{ result: T; events: Event[] }>;
  /** Each Processor's saved position: the last event it has finished with. */
  positions(): Promise<Record<string, number>>;
  /**
   * Optional: runs writes with their events as a single fenced, atomic
   * command. Returns what the collection API reports for each write, the
   * committed events and, for each write, the documents it changed (so the
   * owner's cache can follow them). Returns undefined when it can't run these
   * writes that way; the owner then uses a transaction.
   */
  command?(
    epoch: number,
    command: Command,
  ): Promise<{ results: unknown[]; events: Event[]; changes: Change[][] }> | undefined;
  /** Optional: lets an adapter present each collection natively, for example as a SQL view. */
  describe?(collections: Record<string, JSONSchema>): void | Promise<void>;
  /**
   * Optional, for maintenance and inspection tools: runs one read-only SQL
   * statement on committed state, with `params` bound ($1, ?1…), and returns
   * at most `limit` rows, fetching none that would pass `bytes`; `timeout`
   * (ms) cancels it.
   * A SQL store has it, refusing it where SQL could reach other tenants' data,
   * and leaving nothing of it on a connection the store's other work shares.
   */
  inspect?(
    sql: string,
    params?: unknown[],
    options?: { limit?: number; timeout?: number; bytes?: number },
  ): Promise<Inspected>;
  /**
   * Makes the declared indexes (and drops ones no longer declared). A field's
   * type is what its schema guarantees, so a filter on it may compare it as
   * that type alone. Answers once the store serves, with `rest` where some are
   * still to make over much that's there already: the owner calls it once it's
   * open, and reads do without them until they're made.
   */
  index?(
    collections: Record<string, IndexSpec[]>,
  ): void | Promise<void | { rest(): Promise<void> }>;
  /**
   * Optional, for the owner's retention sweep (retain.ts): makes what
   * `Transaction.dropPayloads` finds calls by (a SQL store's index on them),
   * where it's missing or a build cut short left it unusable. The owner asks
   * before it first sweeps, and only when some Action has `retain`: a log
   * no one sweeps never pays for it. Asked again, once it's there, it does
   * nothing.
   */
  indexPayloads?(): Promise<void>;
  /**
   * Optional, for the owner as it starts (actor-migration.ts): rewrites the
   * actors on the record made before actors kept their facts (1.0.0-rc.100
   * and older: one that came `via` someone and says no `behalf`, or works
   * `for` someone who did; a store may hand `rewrite` more, it says which
   * are). Each such event's `actor`, and a `processor.failed` event's
   * `data.actor`, becomes what `rewrite` answers for it (undefined: it
   * stays; it never throws). A batch at a time, so a long log and its
   * largest actors are never held at once, each fenced as a commit is (by
   * `owner`, the epoch `open` gave). It keeps the last event it looked at,
   * and asked again looks only after it: what an owner wrote since, one of
   * before rolled back to included. Answers how many events it changed.
   */
  migrateActors?(owner: number, rewrite: (actor: Actor) => Actor | undefined): Promise<number>;
  /** Round trips to the backing database (0 for memory), for measurement. */
  roundTrips(): number;
  close(): Promise<void>;
};

/** Cosine similarity; 0 when either vector has no length. */
export function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/**
 * Raised when another owner claimed the store; this owner must stop writing.
 * A store says which it is (`sqlite /data/app.sqlite`, `postgres schema
 * "app", tenant "acme"`) and the epoch it's at, when it knows them: the
 * owner logs it as it stops (see `Owner.lost`).
 */
export function fenced(store?: string, epoch?: number): Error {
  const which = store ? ` (${store})` : "";
  const at = epoch !== undefined && Number.isFinite(epoch) ? ` at epoch ${epoch}` : "";
  return Object.assign(
    new Error(`This owner was fenced: another owner holds the store${which}${at}.`),
    { code: "fenced" },
  );
}
