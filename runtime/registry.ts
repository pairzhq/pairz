/**
 * Merges features into one registry of primitives. The owner and every
 * executor build the same registry from the same features.
 */
import { missingSchema } from "./collection.ts";
import { Validator } from "@cfworker/json-schema";
import type {
  ActionDef,
  Adapters,
  CollectionDef,
  Context,
  Description,
  EventDef,
  Feature,
  Features,
  Guard,
  Labels,
  Merged,
  ProcessorDef,
  ReadContext,
  Resources,
  Route,
  Views,
  Who,
  WorkerKind,
} from "./define.ts";
import type { ScheduleDef } from "./schedules.ts";
import type { Actor } from "./store.ts";
import { acting, allows, grant } from "./actor.ts";
import { failure, invalid } from "./errors.ts";
import { retention } from "./retain.ts";
import { MOVED } from "./use.ts";
import type { Reshape } from "./reshape.ts";

/** Everything crossing the runtime boundary is JSON: undefined fields disappear. */
export const json = <T>(value: T): T =>
  value === undefined ? value : JSON.parse(JSON.stringify(value));

export { invalid };

/** JSON with object keys sorted, so equal values serialize equally. */
export const canonical = (value: unknown): string =>
  JSON.stringify(
    value,
    (_key, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
        : v,
  );

/**
 * Whether two JSON values are equal as `canonical` sees them (key order and
 * undefined fields don't count), compared in place: nothing is serialized or
 * copied, and the first difference ends it.
 */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const other = b as unknown[];
    return a.length === other.length && a.every((v, i) => sameJson(v ?? null, other[i] ?? null));
  }
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const keys = Object.keys(x).filter((k) => x[k] !== undefined);
  if (keys.length !== Object.keys(y).filter((k) => y[k] !== undefined).length) return false;
  return keys.every((k) => Object.hasOwn(y, k) && sameJson(x[k], y[k]));
}

/**
 * A copy of `value` without the private fields at these (dotted) paths: a
 * collection's (see `CollectionDef.private`) or an Action's (`ActionDef.private`).
 */
export function unprivate<T>(value: T, fields: string[]): T {
  if (!fields.length || !value || typeof value !== "object") return value;
  const copy = structuredClone(value) as Record<string, unknown>;
  for (const path of fields) {
    const keys = path.split(".");
    let at: Record<string, unknown> | undefined = copy;
    for (const key of keys.slice(0, -1)) at = at?.[key] as Record<string, unknown> | undefined;
    if (at && typeof at === "object") delete at[keys.at(-1)!];
  }
  return copy as T;
}

/** A short hash identifying an action call by what it does: its action and input. */
export function fingerprint(action: string, input: unknown): Promise<string> {
  return fingerprintOf(canonical([action, input ?? null]));
}

/** `fingerprint`, of a call's canonical `[action, input]` already worked out. */
export async function fingerprintOf(text: string): Promise<string> {
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
  return Array.from(hash.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function compile(schema: unknown, label: string): (value: unknown) => void {
  const validator = new Validator(schema as never, "2020-12", false);
  return (value: unknown) => {
    const result = validator.validate(value);
    if (!result.valid) {
      const why = deepest(result.errors);
      throw schemaFailure(
        label,
        why?.error ?? "invalid",
        why?.instanceLocation ?? "#",
        why?.keyword,
        allowedFields(schema, result.errors, why),
      );
    }
  };
}

type Unit = { instanceLocation: string; keyword: string; keywordLocation: string; error: string };

/**
 * For a field a closed object refuses (`additionalProperties: false`), the fields that object
 * does take, so the refusal can list them: read from the object's own schema, found by the
 * `additionalProperties` error the validator gives beside the refusal (through local `$ref`s).
 * `undefined` when the refusal isn't of a field, or its object's schema can't be found.
 */
export function allowedFields(
  schema: unknown,
  errors: Unit[],
  why: Unit | undefined,
): string[] | undefined {
  if (why?.keyword !== "false") return undefined;
  const at = why.instanceLocation.split("/");
  const parent = at.slice(0, -1).join("/");
  const key = unescapePointer(at.at(-1) ?? "");
  const closed = errors.find((e) =>
    e.keyword === "additionalProperties" && e.instanceLocation === parent &&
    e.error.includes(`"${key}"`)
  );
  if (!closed) return undefined;
  const object = pointed(schema, closed.keywordLocation.replace(/\/additionalProperties$/, ""));
  const properties = (object as { properties?: unknown } | undefined)?.properties;
  return plain(properties) ? Object.keys(properties) : plain(object) ? [] : undefined;
}

/** The schema a validator's keyword location names, following the local `$ref`s on its way. */
function pointed(root: unknown, location: string): unknown {
  let node = root;
  for (
    const part of location.replace(/^#\/?/, "").split("/").filter(Boolean).map(unescapePointer)
  ) {
    if (!node || typeof node !== "object") return undefined;
    if (part === "$ref") {
      const ref = (node as { $ref?: unknown }).$ref;
      if (typeof ref !== "string" || !ref.startsWith("#")) return undefined;
      node = pointed(root, ref);
    } else node = (node as Record<string, unknown>)[part];
  }
  return node;
}

/**
 * Of a validation's errors, the one that says what's wrong: about the innermost value (the field
 * itself, not its parent), and of those, from the innermost rule (its `minLength`, not the `$ref`
 * it's under, nor the `additionalProperties: false` the validator also tries a failed field on).
 */
export const deepest = <E extends { instanceLocation: string; keywordLocation: string }>(
  errors: E[],
): E | undefined => {
  const depth = (e: E) => [e.instanceLocation, e.keywordLocation].map((at) => at.split("/").length);
  return errors.reduce<E | undefined>((best, e) => {
    if (!best) return e;
    const [value, rule] = depth(e), [bestValue, bestRule] = depth(best);
    return value > bestValue || (value === bestValue && rule > bestRule) ? e : best;
  }, undefined);
};

/**
 * A document that doesn't fit its schema: `invalid`, saying where (`#/price`),
 * with the field it's about in `detail.field` (a dot path; for a required
 * field that's missing, that field), for a form to show it there. Marked
 * `schema`, so writes from outside can say it to their caller (see owner.ts).
 * `rule` is the validator's keyword; a `false` schema's says the value is
 * "not allowed", and, given the fields its object takes (`allowed`, from
 * `allowedFields`), names the field and lists them.
 */
export function schemaFailure(
  label: string,
  error: string,
  location: string,
  rule?: string,
  allowed?: string[],
): Error & { code: string; detail?: { field: string }; schema: true } {
  const path = location.replace(/^#\/?/, "").split("/").filter(Boolean).map(unescapePointer);
  const missing = rule === "required" ? /property "([^"]+)"/.exec(error)?.[1] : undefined;
  const field = [...path, ...(missing ? [missing] : [])].join(".");
  const words = rule !== "false"
    ? error
    : allowed && path.length
    ? notAField(path, allowed)
    : "not allowed";
  return Object.assign(invalid(`${label}: ${words} (${location})`), {
    ...(field ? { detail: { field } } : {}),
    schema: true as const,
  });
}

const unescapePointer = (part: string) => part.replaceAll("~1", "/").replaceAll("~0", "~");

/**
 * A field a closed object doesn't take, named, with the ones it does: `field "zip" is not
 * allowed; the allowed fields are name, city`, or `…of "address" are…` inside one.
 */
export function notAField(path: string[], allowed: string[]): string {
  const where = path.length > 1 ? ` of "${path.slice(0, -1).join(".")}"` : "";
  const list = allowed.length
    ? `the allowed fields${where} are ${allowed.join(", ")}`
    : `no fields are allowed${where ? ` in "${path.slice(0, -1).join(".")}"` : " here"}`;
  return `field "${path.join(".")}" is not allowed; ${list}`;
}

export type Registry = {
  collections: Record<string, CollectionDef>;
  actions: Record<string, ActionDef>;
  events: Record<string, EventDef>;
  processors: Record<string, ProcessorDef>;
  views: Views;
  resources: Resources;
  adapters: Adapters;
  schedules: Record<string, ScheduleDef>;
  /** The Actions that upgrade a store as the owner starts, in the order they run (`Feature.upgrades`). */
  upgrades: string[];
  /** How a store's documents of before become what this release reads (`Feature.reshapes`). */
  reshapes: Record<string, Reshape>;
  /** The features' startup checks, run by `checked` once the runtime has what they ask. */
  checks: { name: string; check: NonNullable<Feature["check"]> }[];
  /** Who reaches what: every feature's rules, which restrict together. */
  guards: Guard[];
  /** Which feature each guard is (by position in `guards`). */
  guardFeatures: string[];
  /**
   * Each collection's feature, and whether it says who reaches it (its own
   * guard, or its own `shared` entry): a rule of another's alone opening it
   * is warned of (owner.ts).
   */
  ruledBy: Record<string, { feature: string; own: boolean }>;
  /** What looks wrong at startup, though the app runs (see `warningsOf`): logged once. */
  warnings: string[];
  /** What reads reveal to writes: the last feature's. */
  labels?: Labels;
  /** Kinds of worker, by name. */
  workers: Record<string, WorkerKind>;
  /** Features' routes, by pattern, each with the feature that declares it (see runtime/routes.ts). */
  routes: Record<string, { route: Route; feature: string }>;
  /** Features' `who`, in feature order: the first that answers says who a request is. */
  whos: { feature: string; who: Who }[];
  /** What each feature builds on, by name (its `requires`). */
  requires: Record<string, string[]>;
};

const plain = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));

/**
 * A later value applied over an earlier one, as a JSON Merge Patch (RFC 7386):
 * plain objects merge field by field, `null` removes a field, and anything
 * else (strings, numbers, arrays, functions) replaces it.
 */
export function patch(target: unknown, value: unknown): unknown {
  if (!plain(value)) return value;
  const out: Record<string, unknown> = plain(target) ? { ...target } : {};
  for (const [key, v] of Object.entries(value)) {
    if (v === null) delete out[key];
    else out[key] = patch(out[key], v);
  }
  return out;
}

/** Whether a schema says what its documents hold: fields, or the shapes they may take. */
export const says = (schema: unknown): boolean =>
  plain(schema) &&
  (plain(schema.properties) && Object.keys(schema.properties).length > 0 ||
    ["anyOf", "oneOf", "allOf"].some((key) => Array.isArray(schema[key])) ||
    plain(schema.additionalProperties) || plain(schema.patternProperties));

/**
 * What looks wrong, though the app runs: a collection whose schema names no
 * fields (its documents may hold anything, and writes check nothing); one
 * that another feature's `shared` rule alone opens to outsiders (its own
 * feature says nothing of who may reach it). A guard can't be read without
 * running it, so only `shared` entries are looked at.
 */
function warningsOf(
  features: Feature[],
  registry: Registry,
  declaredBy: Map<string, Feature>,
): string[] {
  const out: string[] = [];
  for (const [name, def] of Object.entries(registry.collections)) {
    if (!says(def.schema)) {
      out.push(
        `Collection "${name}" (${declaredBy.get(name)?.name}) has a schema that names no fields: ` +
          "its documents may hold anything, and writes check nothing. Name its fields.",
      );
    }
  }
  const sharedOf = (p: Feature) =>
    plain(p.resources?.shared) ? Object.keys(p.resources.shared as object) : [];
  for (const other of features) {
    for (const name of sharedOf(other)) {
      const own = declaredBy.get(name);
      if (!own || own === other || own.guard || sharedOf(own).includes(name)) continue;
      out.push(
        `Collection "${name}" (${own.name}) is opened to outsiders by ${other.name}'s ` +
          `"shared" rule alone: say who reaches it in ${own.name}.`,
      );
    }
  }
  return out;
}

/** A collection that isn't stored has nothing to index. */
const unstored = (name: string, from: string) =>
  invalid(`"${name}" isn't stored (from: "${from}"), so it takes no indexes: leave them out`);

/** Checks a collection read from what others keep (`from`): it says what it reads, and no more. */
function derived(name: string, def: CollectionDef) {
  if (def.from !== "usage") {
    throw invalid(`Collection "${name}" can only be read from "usage", not "${def.from}"`);
  }
  if (def.indexes?.length) throw unstored(name, def.from);
  for (const field of ["records", "events", "durable", "private", "vectors"] as const) {
    if (def[field] !== undefined) {
      throw invalid(`Collection "${name}" isn't stored (from: "usage"): it takes no \`${field}\``);
    }
  }
}

/** Checks a collection of price rules (`prices`): stored documents, which a grant writes. */
function pricing(name: string, def: CollectionDef) {
  if (typeof def.prices !== "string" || !def.prices.trim()) {
    throw invalid(
      `Collection "${name}" holds price rules: \`prices\` names the grant writing them`,
    );
  }
  if (def.from !== undefined || def.records || def.durable === false) {
    throw invalid(`Collection "${name}" holds price rules: they're documents, stored and changed`);
  }
}

/** Every named query, as `collection.query`. */
export const queriesOf = (registry: Pick<Registry, "collections">): string[] =>
  Object.entries(registry.collections).flatMap(([name, def]) =>
    Object.keys(def.queries ?? {}).map((query) => `${name}.${query}`)
  );

/** An unknown name refused, with the closest known one when there's one near it. */
export function unknown(kind: string, name: string, known: Iterable<string>): Error {
  const near = closest(name, known);
  return invalid(`Unknown ${kind} "${name}"${near ? ` (did you mean "${near}"?)` : ""}`);
}

/** The known name nearest `name`, within two edits (a quarter of a long name's letters). */
export function closest(name: string, known: Iterable<string>): string | undefined {
  let best: string | undefined;
  let score = Infinity;
  for (const candidate of known) {
    const d = distance(name, candidate);
    if (d < score) [best, score] = [candidate, d];
  }
  return best !== undefined && score <= Math.max(2, Math.floor(name.length / 4)) ? best : undefined;
}

/** Levenshtein distance. */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const was = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = was;
    }
  }
  return row[b.length];
}

/**
 * Features merge in order. Collections, Actions and Processors are unique: two
 * of one name are a mistake, as is an upgrade named twice (upgrades run in
 * features' order, each list's in its order). Everything else is configuration a later feature
 * may change: resources and schedules patch entry by entry (see `patch`), and
 * a later View, adapter or route replaces an earlier one of its name; `null`
 * removes any of them. Each feature's `who` is kept, in order. What each feature `requires` must be there, except in a
 * client's (`elsewhere`), which loads front ends whose features live with the
 * owner. Each feature's startup check runs later (`checked`).
 */
export function merge(list: Features, options: { elsewhere?: boolean } = {}): Registry {
  const features = (list as unknown[]).flat(Infinity) as Feature[];
  const registry: Registry = {
    collections: {},
    actions: {},
    events: {},
    processors: {},
    views: {},
    resources: {},
    adapters: {},
    schedules: {},
    upgrades: [],
    reshapes: {},
    checks: [],
    guards: [],
    guardFeatures: [],
    ruledBy: {},
    warnings: [],
    workers: {},
    routes: {},
    whos: [],
    requires: {},
  };
  const into = <T>(
    target: Record<string, T>,
    source: Record<string, T> | undefined,
    what: string,
  ) => {
    for (const [name, value] of Object.entries(source ?? {})) {
      if (name in target) throw invalid(`Duplicate ${what} "${name}"`);
      target[name] = value;
    }
  };
  const replace = (target: Record<string, unknown>, source: Record<string, unknown>) => {
    for (const [name, value] of Object.entries(source)) {
      if (value === null) delete target[name];
      else target[name] = value;
    }
  };
  // Which feature declared each collection, for the warnings below.
  const declaredBy = new Map<string, Feature>();
  for (const feature of features) {
    for (const [name, def] of Object.entries(feature.collections ?? {})) {
      if ("schema" in def) {
        if (def.schema === missingSchema) {
          throw invalid(
            `Collection "${name}" has no schema: run \`pairz gen\` or write \`schema\`.`,
          );
        }
        if (def.from !== undefined) derived(name, def);
        if (def.prices !== undefined) pricing(name, def);
        const allow = feature.defaults?.allow;
        const queries = allow && def.queries && Object.fromEntries(
          Object.entries(def.queries).map(([key, q]) => [
            key,
            typeof q === "function" ? { allow, run: q } : { ...q, allow: q.allow ?? allow },
          ]),
        );
        into(registry.collections, { [name]: queries ? { ...def, queries } : def }, "collection");
        declaredBy.set(name, feature);
        continue;
      }
      // A patch: indexes on a collection an earlier feature declared (its definition stays as it is).
      const declared = registry.collections[name];
      if (!declared) {
        throw invalid(
          `${feature.name} adds indexes to "${name}", which no earlier feature declares`,
        );
      }
      if (declared.from !== undefined) throw unstored(name, declared.from);
      registry.collections[name] = {
        ...declared,
        indexes: [...declared.indexes ?? [], ...def.indexes],
      };
    }
    for (const [name, def] of Object.entries(feature.actions ?? {})) {
      if (def.as !== undefined && (typeof def.as !== "string" || !def.as.trim())) {
        throw invalid(`Action "${name}" needs a named grant in as`);
      }
      if (def.retain !== undefined && def.retain !== false) {
        if (def.record === false) {
          throw invalid(
            `Action "${name}" isn't recorded (record: false): it has nothing to retain`,
          );
        }
        retention(def.retain, `Action "${name}"`);
      }
      const allow = def.allow ?? feature.defaults?.allow;
      into(registry.actions, { [name]: allow === def.allow ? def : { ...def, allow } }, "action");
    }
    for (const [name, def] of Object.entries(feature.events ?? {})) {
      if (def.schema === missingSchema) {
        throw invalid(`Event "${name}" has no schema: run \`pairz gen\` or write \`schema\`.`);
      }
    }
    into(registry.events, feature.events, "event");
    for (const [name, def] of Object.entries(feature.processors ?? {})) {
      if (def.as !== undefined && (typeof def.as !== "string" || !def.as.trim())) {
        throw invalid(`Processor "${name}" needs a named grant in as`);
      }
      if (def.start !== undefined && def.start !== "now") {
        throw invalid(`Processor "${name}" start can only be "now": without it, the first event`);
      }
    }
    into(registry.processors, feature.processors, "processor");
    replace(registry.views, feature.views ?? {});
    for (const [kind, entries] of Object.entries(feature.resources ?? {})) {
      registry.resources[kind] = patch(registry.resources[kind], entries) as Record<
        string,
        unknown
      >;
    }
    for (const [port, entries] of Object.entries(feature.adapters ?? {})) {
      replace(registry.adapters[port] ??= {}, entries);
    }
    into(registry.workers, feature.workers, "worker kind");
    if (feature.guard) {
      registry.guards.push(feature.guard);
      registry.guardFeatures.push(feature.name);
    }
    if (feature.who) registry.whos.push({ feature: feature.name, who: feature.who });
    for (const [key, route] of Object.entries(feature.routes ?? {})) {
      if (route === null) delete registry.routes[key];
      else registry.routes[key] = { route, feature: feature.name };
    }
    if (feature.labels) registry.labels = feature.labels;
    for (const [name, entry] of Object.entries(feature.schedules ?? {})) {
      if (entry === null) delete registry.schedules[name];
      else registry.schedules[name] = patch(registry.schedules[name], entry) as ScheduleDef;
    }
    into(registry.reshapes, feature.reshapes, "reshape");
    for (const name of feature.upgrades ?? []) {
      if (registry.upgrades.includes(name)) throw invalid(`Duplicate upgrade "${name}"`);
      registry.upgrades.push(name);
    }
  }
  // What a Processor hears by a resource: its keys, once every feature has had its say.
  for (const [name, def] of Object.entries(registry.processors)) {
    if (typeof def.on === "string" || Array.isArray(def.on)) continue;
    registry.processors[name] = {
      ...def,
      on: Object.keys(registry.resources[def.on.resource] ?? {}),
    };
  }
  // The runtime's own events aren't anyone's to declare.
  for (const type of Object.keys(registry.events)) {
    const [owner, change] = [
      type.slice(0, type.lastIndexOf(".")),
      type.slice(type.lastIndexOf(".") + 1),
    ];
    if (
      /^(action|processor|job)\./.test(type) || type === MOVED ||
      (owner in registry.collections && ["created", "updated", "deleted"].includes(change))
    ) {
      throw invalid(`Event "${type}" is the runtime's own: it can't be declared`);
    }
  }
  // A worker kind's Actions are there (where the owner runs them).
  for (const [kind, def] of options.elsewhere ? [] : Object.entries(registry.workers)) {
    if (kind.includes(":")) throw invalid(`Worker kind "${kind}" can't have ":" in its name`);
    for (const action of [def.admit, def.ready, def.gone]) {
      if (action && !registry.actions[action]) {
        throw invalid(`Worker kind "${kind}" names "${action}", which no feature declares`);
      }
    }
  }
  // An upgrade is an Action that's there (where the owner runs it).
  for (const name of options.elsewhere ? [] : registry.upgrades) {
    if (!registry.actions[name]) {
      throw invalid(`Upgrade "${name}" names no Action a feature declares`);
    }
  }
  // What each feature builds on is there.
  const names = new Set(features.map((p) => p.name));
  for (const feature of options.elsewhere ? [] : features) {
    const missing = (feature.requires ?? []).filter((name) => !names.has(name));
    if (missing.length) throw invalid(`${feature.name} needs ${missing.join(", ")}: add it too`);
  }
  registry.checks = features.flatMap((p) => p.check ? [{ name: p.name, check: p.check }] : []);
  if (!options.elsewhere) registry.warnings = warningsOf(features, registry, declaredBy);
  for (const [name, feature] of declaredBy) {
    const shared = feature.resources?.shared;
    registry.ruledBy[name] = {
      feature: feature.name,
      own: !!feature.guard || (plain(shared) && Object.hasOwn(shared, name)),
    };
  }
  registry.requires = Object.fromEntries(features.map((p) => [p.name, p.requires ?? []]));
  return registry;
}

/**
 * Runs every feature's startup check on the merged configuration, in order;
 * the first that throws stops the runtime from starting. What their checks
 * say is off (a part waiting on a setting), by feature, to be told.
 */
export async function checked(registry: Registry, call: Merged["call"]): Promise<string[]> {
  const merged: Merged = {
    resources: registry.resources,
    adapters: registry.adapters,
    actions: registry.actions,
    views: Object.keys(registry.views),
    call,
  };
  const off: string[] = [];
  for (const { name, check } of registry.checks) {
    try {
      const said = await check(merged);
      if (typeof said === "string" && said) off.push(`${name}: ${said}`);
    } catch (error) {
      // A feature's own words at startup, for its developer: not a request's.
      throw failure(
        "invalid",
        `${name}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return off;
}

/** Each registry's description, made once. */
const descriptions = new WeakMap<Registry, Description>();

/** What a registry's features declare (see `Description`), made once and kept. */
export function described(registry: Registry): Description {
  let made = descriptions.get(registry);
  if (made) return made;
  made = {
    collections: Object.fromEntries(
      Object.entries(registry.collections).map(([name, def]) => [name, { schema: def.schema }]),
    ),
    actions: Object.fromEntries(
      Object.entries(registry.actions).map(([name, def]) => [name, {
        ...(def.description ? { description: def.description } : {}),
        ...(def.input ? { input: def.input } : {}),
        ...(def.record === false ? { record: false as const } : {}),
      }]),
    ),
    events: [
      ...Object.entries(registry.collections).flatMap(([name, def]) =>
        def.events === false
          ? []
          : ["created", "updated", "deleted"].map((change) => `${name}.${change}`)
      ),
      ...["started", "retried", "completed", "failed"].map((state) => `action.${state}`),
      ...Object.keys(registry.events),
    ],
    views: Object.keys(registry.views),
    resources: registry.resources,
  };
  descriptions.set(registry, made);
  return made;
}

/** Each unrecorded Action's input check, made once. */
const inputChecks = new WeakMap<ActionDef, (value: unknown) => void>();

/** A declared grant is checked before feature code can pass it on to another Action or read. */
export function runAction<R>(
  registry: Registry,
  name: string,
  ctx: Context,
  input: unknown,
  check?: (who: Actor, name: string) => Promise<unknown>,
): R | Promise<R> {
  const def = registry.actions[name];
  if (def.as) {
    ctx = ctx.as(grant(def.as));
    if (ctx.actor?.via && registry.labels?.elevate) {
      if (!check) throw invalid(`This context cannot check the grant for "${name}"`);
      return check(ctx.actor, name).then(() => def.run(ctx, input) as R);
    }
  }
  return def.run(ctx, input) as R;
}

/**
 * Calls an unrecorded Action from a read (a query, a View, a startup
 * check): inline, with a read-only context made from what the read reaches.
 * It reads and records; anything it would write fails.
 */
export async function readCall<R>(
  registry: Registry,
  reads: Omit<ReadContext, "call"> & { signal?: AbortSignal },
  call: ReadContext["call"],
  name: string,
  input: unknown = {},
  actingAs?: (who?: Actor, action?: string) => ReadContext,
  checkGrant?: (who: Actor, action: string) => Promise<unknown>,
): Promise<R> {
  const def = registry.actions[name];
  if (!def) throw unknown("action", name, Object.keys(registry.actions));
  if (def.record !== false) {
    throw invalid(`"${name}" is recorded: a read calls only unrecorded Actions`);
  }
  const normalized = json(input);
  if (def.input) {
    let check = inputChecks.get(def);
    if (!check) inputChecks.set(def, check = compile(def.input, `action "${name}" input`));
    check(normalized);
  }
  // A read for someone calls what lets them, as any code acting for them does.
  const { actor } = reads;
  if (
    def.allow && actor && actor.kind !== "system" &&
    !await allows(def.allow, actor, normalized, (who) => {
      if (who === actor) return reads;
      if (!actingAs) throw invalid("This read can't check another actor's permission");
      return actingAs(who);
    })
  ) {
    throw Object.assign(new Error(`${actor.kind} ${actor.id} may not call "${name}".`), {
      code: "forbidden",
    });
  }
  const refuse = () => {
    throw invalid(`"${name}" was called from a read: it can't write`);
  };
  /** A read-only Context over what a reader reaches: reads and records; anything else fails. */
  const contextOf = (
    over: Omit<ReadContext, "call"> & { signal?: AbortSignal },
    calls: ReadContext["call"],
  ): Context => {
    const ctx = {
      ...over,
      call: calls,
      describe: () => described(registry),
      signal: reads.signal ?? new AbortController().signal,
      retry: false,
      emit: refuse,
      transaction: refuse,
      schedule: refuse,
      unschedule: refuse,
      cancel: refuse,
      queued: refuse,
      disconnect: refuse,
      stream: refuse,
      graph: { ...over.graph, link: refuse, unlink: refuse },
    } as unknown as Context;
    // Acting as someone else (the system, a grant) reads as them, as from an Action; where
    // the read can't (a startup check), it fails rather than read less than asked.
    const as = (other?: Actor): Context => {
      // Already who it would act as: the same actor, or the system for the system.
      const self = over.actor;
      if (
        other
          ? self && other.kind === self.kind && other.id === self.id
          : !self || self.kind === "system" && self.id === "system" && !self.via
      ) return whole;
      if (!actingAs) {
        throw invalid(
          `"${name}" was called from a read: it can't act as ` +
            `${other ? `${other.kind} ${other.id}` : "the system"} there. Call it from an Action`,
        );
      }
      const them = actingAs(acting(self, other), name);
      return contextOf(them, them.call);
    };
    const whole = { ...ctx, as, branch: () => whole } as Context;
    return whole;
  };
  if (def.transaction) throw invalid(`"${name}" needs a transaction: a read can't start one`);
  const callee = actingAs?.(actor, name);
  const ctx = contextOf(callee ?? reads, callee?.call ?? call);
  return await runAction<R>(registry, name, ctx, normalized, checkGrant);
}

/**
 * Checks an event a feature emits: declared, and its data as declared. Each
 * schema is compiled the first time its type is emitted.
 */
export function events(
  registry: Pick<Registry, "events">,
): (type: string, data: unknown) => EventDef {
  const checks = new Map<string, (value: unknown) => void>();
  return (type, data) => {
    const def = registry.events[type];
    if (!def) throw invalid(`Undeclared event "${type}": a feature declares it in its events`);
    let check = checks.get(type);
    if (!check) checks.set(type, check = compile(def.schema, `event "${type}"`));
    check(data);
    return def;
  };
}
