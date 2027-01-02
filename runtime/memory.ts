/**
 * In-memory storage adapter. Executes the MongoDB API in JavaScript. Fast and
 * dependency-free for local iteration; nothing survives the process.
 */
import { aggregate } from "./aggregate.ts";
import {
  type Actor,
  type Blob,
  type Change,
  cosine,
  type Doc,
  type Edge,
  type Emitted,
  type Event,
  fenced,
  type Filter,
  type FindOptions,
  type Reader,
  type Store,
  type Transaction,
  type Vector,
} from "./store.ts";
import { listRead } from "./lists.ts";
import { type Entries, entriesOf } from "./memory-lists.ts";
import { applyUpdate, check, matches, seedOf, sortAndPage } from "./mongo.ts";
import { checkBlobId } from "./blobs.ts";
import { pinned, reachOf, stamped, USAGE, usageRows } from "./usage-rows.ts";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The field of a call's event that retention drops (`Transaction.dropPayloads`), by its type. */
const PAYLOADS = new Map([["action.started", "input"], ["action.completed", "result"]]);

const edgeKey = (e: { from: string; type: string; to: string }) =>
  `${e.from}\u0000${e.type}\u0000${e.to}`;

const duplicateKey = (collection: string, id: string) =>
  Object.assign(new Error(`Duplicate _id "${id}" in "${collection}"`), { code: "duplicate_key" });

export function memoryStore(): Store {
  const collections = new Map<string, Map<string, Doc>>();
  /**
   * Where each committed document stands in its collection's order (its
   * Map's): numbered when its id comes in, forgotten when it goes. Documents
   * found by id are put back in that order.
   */
  const places = new Map<string, Map<string, number>>();
  let placed = 0;
  /** Each collection's indexes that hold a list, over its committed documents. */
  const lists = new Map<string, Entries[]>();
  const edges = new Map<string, Edge>();
  const blobs = new Map<string, Blob>();
  // By collection, document and field.
  const vectors = new Map<string, Vector>();
  const vectorKey = (v: Pick<Vector, "collection" | "doc" | "field">) =>
    JSON.stringify([v.collection, v.doc, v.field]);
  const log: Event[] = [];
  /** Each event's place in the log, by its id. */
  const logged = new Map<string, number>();
  let epoch = 0;
  /** The last event the actors' migration looked at (`Store.migrateActors`). */
  let actorsSeen = 0;
  const positions = new Map<string, number>();
  let queue = Promise.resolve();

  // A layer of pending changes over committed state; `null` marks a deletion.
  type Layer = {
    docs: Map<string, Map<string, Doc | null>>;
    edges: Map<string, Edge | null>;
    blobs: Map<string, Blob>;
    vectors: Map<string, Vector | null>;
    events: (Emitted & { id: string })[];
    /** Those appended before them (`Transaction.append`), as they'll be in the log. */
    appended: Event[];
    /** Committed events as `dropPayloads` leaves them, by `seq`. */
    dropped: Map<number, Event>;
  };

  const reader = (layer?: Layer): Reader => {
    /**
     * A collection's documents as the layer leaves them, in order: the
     * committed ones (one the layer changed, in its place; one it deleted,
     * gone), then those only the layer has, as it made them. Nothing copied.
     */
    function* docsOf(collection: string): Generator<Doc> {
      const committed = collections.get(collection);
      const staged = layer?.docs.get(collection);
      for (const [id, doc] of committed ?? []) {
        if (!staged?.has(id)) yield doc;
        else if (staged.get(id)) yield staged.get(id)!;
      }
      for (const [id, doc] of staged ?? []) if (doc && !committed?.has(id)) yield doc;
    }
    /** The documents there of these ids, each looked up (the layer first), in the collection's order. */
    const byIds = (collection: string, ids: string[]): Doc[] => {
      const committed = collections.get(collection);
      const staged = layer?.docs.get(collection);
      const found = [...new Set(ids)].flatMap((id) => {
        const doc = staged?.has(id) ? staged.get(id) : committed?.get(id);
        return doc ? [{ id, doc }] : [];
      });
      if (found.length < 2) return found.map((f) => f.doc);
      // Committed ones where they stand; those only the layer has after them, in its order.
      const order = places.get(collection);
      const late = new Map([...staged?.keys() ?? []].map((id, i) => [id, i]));
      const placeOf = (id: string) => order?.get(id) ?? placed + 1 + late.get(id)!;
      return found.sort((a, b) => placeOf(a.id) - placeOf(b.id)).map((f) => f.doc);
    };
    /** Committed events' usage, as documents, in the log's order: what the filter may match. */
    function* used(filter: Filter): Generator<Doc> {
      const { events, since = "", until } = reachOf(filter);
      const places = events?.flatMap((id) => logged.get(id) ?? []).sort((a, b) => a - b);
      for (const event of places ? places.map((place) => log[place]) : log) {
        if (!event.usage || event.at < since) continue;
        if (until === undefined || event.usage[0].at <= until) yield* usageRows(event);
      }
    }
    /** The documents a filter may match: by id when it keeps to some, else every one. */
    const candidates = (collection: string, filter: Filter): Iterable<Doc> => {
      if (collection === USAGE) return used(filter);
      const ids = pinned(filter, "_id");
      if (ids) return byIds(collection, ids);
      const read = through(collection, filter);
      return read
        ? [...read.index.among(read)].sort(([, a], [, b]) => a - b).map(([doc]) => doc)
        : docsOf(collection);
    };
    /** How a read goes through an index that holds a list, which has no document of the layer's. */
    const through = (collection: string, filter: Filter, sort?: FindOptions["sort"]) =>
      layer?.docs.get(collection)?.size
        ? undefined
        : listRead(lists.get(collection) ?? [], [], filter, sort);
    /**
     * What a filter matches, sorted and paged (the stored documents, not
     * copies); without a sort, it stops once the page is full.
     */
    const matching = (collection: string, filter: Filter = {}, options: FindOptions = {}) => {
      check(filter);
      const read = options.limit === undefined
        ? undefined
        : through(collection, filter, options.sort);
      if (read?.sorted) return read.index.page(read, filter, options);
      const enough = !options.sort && options.limit !== undefined
        ? (options.skip ?? 0) + options.limit
        : Infinity;
      const found: Doc[] = [];
      for (const doc of candidates(collection, filter)) {
        if (found.length >= enough) break;
        if (matches(doc, filter)) found.push(doc);
      }
      return sortAndPage(found, options);
    };
    // Async, as every store's: a filter it can't run rejects, never throws.
    const find = async (collection: string, filter: Filter = {}, options: FindOptions = {}) =>
      await Promise.resolve(
        matching(collection, filter, options).map((doc) => structuredClone(doc)),
      );
    const vectorOf = (key: string) =>
      layer?.vectors.has(key) ? layer.vectors.get(key) ?? undefined : vectors.get(key);
    return {
      find,
      async nearest(collection, field, vector, options = {}) {
        const scored = (await find(collection, options.filter ?? {})).flatMap((doc) => {
          const found = vectorOf(vectorKey({ collection, doc: doc._id, field }));
          return found && found.embedding.length === vector.length
            ? [{ ...doc, _score: cosine(found.embedding, vector) }]
            : [];
        });
        // Stable: equal scores keep insertion order.
        return scored.sort((a, b) => b._score - a._score).slice(0, options.limit ?? 10);
      },
      findOne: async (collection, filter, options) =>
        (await find(collection, filter, { ...options, limit: 1 }))[0] ?? null,
      count: async (collection, filter) =>
        await Promise.resolve(matching(collection, filter).length),
      // The reference itself, over what the filter finds.
      aggregate: async (collection, plan) => aggregate(await find(collection, plan.match), plan),
      edges: (query) => {
        const merged = new Map(edges);
        for (const [key, edge] of layer?.edges ?? []) {
          if (edge) merged.set(key, edge);
          else merged.delete(key);
        }
        return Promise.resolve(
          [...merged.values()].filter((e) =>
            (!query.from || e.from === query.from) && (!query.type || e.type === query.type) &&
            (!query.to || e.to === query.to)
          ),
        );
      },
      blob: async (id) => {
        checkBlobId(id);
        return layer?.blobs.get(id) ?? blobs.get(id) ?? null;
      },
      events: (after, limit = 1000) =>
        Promise.resolve(log.filter((e) => e.seq > after).slice(0, limit)),
      related: (id, types) =>
        Promise.resolve(
          log.filter((e) => (e.id === id || e.cause === id) && types.includes(e.type)),
        ),
    };
  };

  const transaction = (layer: Layer): Transaction => {
    const read = reader(layer);
    const staged = (collection: string) => {
      if (!layer.docs.has(collection)) layer.docs.set(collection, new Map());
      return layer.docs.get(collection)!;
    };
    const exists = async (collection: string, id: string) =>
      (await read.findOne(collection, { _id: id })) !== null;
    return {
      ...read,
      async insert(collection, docs, options = {}) {
        const changes: Change[] = [];
        for (const doc of docs) {
          if (await exists(collection, doc._id)) {
            if (options.ifAbsent) continue;
            throw duplicateKey(collection, doc._id);
          }
          staged(collection).set(doc._id, structuredClone(doc));
          changes.push({ _id: doc._id, before: null, after: structuredClone(doc) });
        }
        return { changes };
      },
      async update(collection, filter, update, options = {}) {
        const found = await read.find(collection, filter, options.many ? {} : { limit: 1 });
        const changes: Change[] = [];
        for (const doc of found) {
          const next = applyUpdate(doc, update);
          if (same(next, doc)) continue;
          staged(collection).set(doc._id, next);
          changes.push({ _id: doc._id, before: doc, after: structuredClone(next) });
        }
        if (found.length || !options.upsert) {
          return { matched: found.length, modified: changes.length, changes };
        }
        // Upsert: a new document, never one the filter didn't match.
        const seed = seedOf(filter);
        if (await exists(collection, seed._id)) throw duplicateKey(collection, seed._id);
        const created = applyUpdate(seed, update, true);
        staged(collection).set(seed._id, created);
        return {
          matched: 0,
          modified: 0,
          upsertedId: seed._id,
          changes: [{ _id: seed._id, before: null, after: structuredClone(created) }],
        };
      },
      async replace(collection, filter, doc, options = {}) {
        const current = await read.findOne(collection, filter);
        if (current) {
          const next = { ...structuredClone(doc), _id: current._id };
          if (same(next, current)) return { matched: 1, changes: [] };
          staged(collection).set(current._id, next);
          return {
            matched: 1,
            changes: [{ _id: current._id, before: current, after: structuredClone(next) }],
          };
        }
        if (!options.upsert) return { matched: 0, changes: [] };
        const id = seedOf(filter)._id;
        if (await exists(collection, id)) throw duplicateKey(collection, id);
        const created = { ...structuredClone(doc), _id: id };
        staged(collection).set(id, created);
        return {
          matched: 0,
          upsertedId: id,
          changes: [{ _id: id, before: null, after: structuredClone(created) }],
        };
      },
      async delete(collection, filter, options = {}) {
        const found = await read.find(collection, filter, options.many ? {} : { limit: 1 });
        for (const doc of found) staged(collection).set(doc._id, null);
        return {
          deleted: found.length,
          changes: found.map((doc) => ({ _id: doc._id, before: doc, after: null })),
        };
      },
      async rewrite(collection, docs) {
        for (const doc of docs) {
          if (await exists(collection, doc._id)) {
            staged(collection).set(doc._id, structuredClone(doc));
          }
        }
      },
      clear(collection) {
        const docs = staged(collection);
        let had = 0;
        for (const id of new Set([...collections.get(collection)?.keys() ?? [], ...docs.keys()])) {
          if (docs.get(id) !== null) had++;
          docs.set(id, null);
        }
        for (const key of new Set([...vectors.keys(), ...layer.vectors.keys()])) {
          if (JSON.parse(key)[0] === collection) layer.vectors.set(key, null);
        }
        return Promise.resolve(had);
      },
      link(edge) {
        layer.edges.set(edgeKey(edge), structuredClone(edge));
        return Promise.resolve();
      },
      unlink(edge) {
        layer.edges.set(edgeKey(edge), null);
        return Promise.resolve();
      },
      async putBlob(value) {
        layer.blobs.set(checkBlobId(value.id), structuredClone(value));
      },
      putVector(value) {
        layer.vectors.set(vectorKey(value), structuredClone(value));
        return Promise.resolve();
      },
      deleteVectors(collection, docs, field) {
        const ids = new Set(docs);
        for (const key of new Set([...vectors.keys(), ...layer.vectors.keys()])) {
          const [c, doc, f] = JSON.parse(key) as string[];
          if (c === collection && ids.has(doc) && (!field || f === field)) {
            layer.vectors.set(key, null);
          }
        }
        return Promise.resolve();
      },
      emit(event) {
        layer.events.push({ ...event, id: event.id ?? crypto.randomUUID() });
      },
      append(events) {
        const now = new Date().toISOString();
        const had = new Set(layer.appended.map((event) => event.id));
        const added: Event[] = [];
        for (const { id = crypto.randomUUID(), ...event } of events) {
          if (logged.has(id) || had.has(id)) continue;
          had.add(id);
          const seq = log.length + layer.appended.length + 1;
          const one = { ...stamped(structuredClone({ ...event, id }), now), seq };
          layer.appended.push(one);
          added.push(one);
        }
        return Promise.resolve(added);
      },
      dropPayloads({ actions, before, limit }) {
        const named = new Set(actions);
        const apart: string[] = [];
        let dropped = 0;
        // The whole log, in order: memory has no index, and needs none.
        for (const event of log) {
          if (dropped >= limit) break;
          const field = PAYLOADS.get(event.type);
          if (
            !field || event.at >= before || event.data.dropped !== undefined ||
            layer.dropped.has(event.seq) || !named.has(event.data.action as string)
          ) continue;
          const { [field]: _, ...data } = event.data;
          layer.dropped.set(event.seq, { ...event, data: { ...data, dropped: true } });
          if (field === "result" && event.data.private === true && event.cause) {
            apart.push(event.cause);
          }
          dropped++;
        }
        return Promise.resolve({ dropped, private: apart });
      },
    };
  };

  return {
    ...reader(),
    open() {
      epoch += 1;
      return Promise.resolve({ epoch });
    },
    positions: () => Promise.resolve(Object.fromEntries(positions)),
    transaction(owner, work, options = {}) {
      const run = async () => {
        if (owner !== epoch) throw fenced(undefined, epoch);
        const layer: Layer = {
          docs: new Map(),
          edges: new Map(),
          blobs: new Map(),
          vectors: new Map(),
          events: [],
          appended: [],
          dropped: new Map(),
        };
        const result = await work(transaction(layer));
        if (owner !== epoch) throw fenced(undefined, epoch);
        for (const [collection, docs] of layer.docs) {
          if (!collections.has(collection)) {
            collections.set(collection, new Map());
            places.set(collection, new Map());
          }
          const target = collections.get(collection)!;
          const order = places.get(collection)!;
          for (const [id, doc] of docs) {
            for (const entries of lists.get(collection) ?? []) {
              entries.put(id, doc ?? undefined, order.get(id) ?? placed + 1);
            }
            if (!doc) {
              target.delete(id);
              order.delete(id);
              continue;
            }
            // A new id goes last, as a Map puts it; one already there keeps its place.
            if (!target.has(id)) order.set(id, ++placed);
            target.set(id, doc);
          }
        }
        for (const [key, edge] of layer.edges) edge ? edges.set(key, edge) : edges.delete(key);
        for (const [id, value] of layer.blobs) blobs.set(id, value);
        for (const [key, value] of layer.vectors) {
          value ? vectors.set(key, value) : vectors.delete(key);
        }
        for (const [name, seq] of Object.entries(options.positions ?? {})) positions.set(name, seq);
        // A new object in its place: one read before keeps what it said.
        for (const [seq, event] of layer.dropped) log[seq - 1] = event;
        for (const event of layer.appended) {
          logged.set(event.id, log.length);
          log.push(event);
        }
        const at = new Date().toISOString();
        const committed: Event[] = [];
        for (const event of layer.events) {
          // An event id already in the log was committed by an earlier attempt.
          if (logged.has(event.id)) continue;
          logged.set(event.id, log.length);
          committed.push({ ...stamped(event, at), seq: log.length + 1 });
          log.push(committed.at(-1)!);
        }
        return { result, events: committed };
      };
      // One writer at a time, like the owner itself.
      const next = queue.then(run, run);
      queue = next.then(() => undefined, () => undefined);
      return next;
    },
    /** Only those that hold a list: the rest are read from every document, as ever. */
    index(declared) {
      lists.clear();
      for (const [collection, specs] of Object.entries(declared)) {
        const made = specs.filter((spec) => spec.fields.some((field) => field.list))
          .map(entriesOf);
        for (const [id, doc] of collections.get(collection) ?? []) {
          for (const entries of made) entries.put(id, doc, places.get(collection)!.get(id)!);
        }
        lists.set(collection, made);
      }
    },
    migrateActors(owner, rewrite) {
      const run = () => {
        if (owner !== epoch) throw fenced(undefined, epoch);
        let changed = 0;
        // Only what came after the last start looked.
        for (const [i, event] of log.entries()) {
          if (event.seq <= actorsSeen) continue;
          const actor = event.actor && rewrite(event.actor);
          const of = event.type === "processor.failed" ? event.data.actor : undefined;
          const failed = of && typeof of === "object" ? rewrite(of as Actor) : undefined;
          if (!actor && !failed) continue;
          log[i] = {
            ...event,
            ...(actor ? { actor } : {}),
            ...(failed ? { data: { ...event.data, actor: failed } } : {}),
          };
          changed++;
        }
        actorsSeen = log.at(-1)?.seq ?? actorsSeen;
        return Promise.resolve(changed);
      };
      // One writer at a time, like the owner itself.
      const next = queue.then(run, run);
      queue = next.then(() => undefined, () => undefined);
      return next;
    },
    roundTrips: () => 0,
    close: () => Promise.resolve(),
  };
}
