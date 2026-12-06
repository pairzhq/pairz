/**
 * Units: what one store holds, the app's to choose (an org, a project, a
 * customer, a shop), each a runtime of its own with its own owner, many
 * behind one address. A router finds the unit a request is for (`UnitOf`),
 * and the request goes to that unit's runtime (`runtimes(open, { unitOf
 * }).fetch`; on Workers, `unitWorker` from `pairz/workers`, by the same
 * `UnitOf`).
 *
 * A unit found is its id and its base: the path its page, its `/connect`,
 * its socket and the addresses it shows for use without a browser's session
 * (its API, its webhooks, its computers) are under, "/" at the root. The
 * unit travels with each request (`setUnit`), since one unit may be reached
 * several ways: `/o/acme/…` under `/o/acme`, a host it claimed at the root.
 * The unit's runtime takes the base off the paths under it, and takes any
 * other path as it is.
 *
 * - `atPath("/o")`: `/o/<id>` and `/o/<id>/…`, under `/o/<id>`.
 * - `byHost(find)`: the unit `find(host)` says, at the root.
 * - `byCookie("org", "/o")`: the unit a cookie names, under `/o/<id>`
 *   (without `at`, at the root).
 *
 * An id read from the request (its path, a cookie) is one a name, a path
 * and a file name can hold (`UNIT_ID`); anything else is no unit.
 */
/** A unit a request is for: its id, and the path it's reached under ("/": the root). */
export type Unit = { id: string; base: string };

/** What says which unit a request is for: the unit, its id alone (at the root), or none. */
export type UnitOf = (
  request: Request,
) => Unit | string | undefined | null | Promise<Unit | string | undefined | null>;

/** An id a request may name: letters, digits, `_`, `-` and `.`, a letter or digit first, 128 at most. */
export const UNIT_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;

/** A base: "/" (the root), or a path without a trailing slash (`/o/acme`). */
const BASE = /^(\/[^/?#\s]+)+$/;

/** The units a router found for requests. */
const found = new WeakMap<Request, Unit>();

/** A base, checked. */
function baseFrom(base: unknown): string {
  if (base !== "/" && !(typeof base === "string" && BASE.test(base))) {
    throw new Error(`A unit's base is "/" or a path such as "/o/acme": not "${base}"`);
  }
  return base;
}

/** The unit as given, checked: its id, and its base ("/" when it's an id alone). */
export function unitFrom(found: Unit | string): Unit {
  const unit = typeof found === "string" ? { id: found, base: "/" } : found;
  if (typeof unit.id !== "string" || !unit.id) throw new Error("A unit has an id");
  return { id: unit.id, base: baseFrom(unit.base) };
}

/**
 * Says the unit a request is for, and the path it reached it under ("/":
 * the root), for the unit's runtime: it takes the base off the paths under
 * it, its page says it, and a person its front vouches for is that unit's
 * alone (see site.ts). Returns the request.
 */
export function setUnit(request: Request, unit: Unit | string): Request {
  found.set(request, unitFrom(unit));
  return request;
}

/** The fetch handlers of runtimes a pool opened: reached with no unit, a front signs no one there. */
export const pooled: WeakSet<object> = new WeakSet();

/** The unit a router set on a request, if any. */
export const unitIn = (request: Request): Unit | undefined => found.get(request);

/** The base a router set on a request (undefined: none set; "": the root). */
export function baseIn(request: Request): string | undefined {
  const base = found.get(request)?.base;
  return base === undefined ? undefined : base === "/" ? "" : base;
}

/** The first unit the ways find for a request, in order; undefined when none does. */
export async function findUnit(
  request: Request,
  ways: UnitOf | readonly UnitOf[],
): Promise<Unit | undefined> {
  for (const way of Array.isArray(ways) ? ways : [ways as UnitOf]) {
    const found = await way(request);
    if (found !== undefined && found !== null) return unitFrom(found);
  }
  return undefined;
}

/** An id read from a request, if it's one a unit may have. */
const idOf = (given: string | undefined): string | undefined => {
  if (given === undefined) return undefined;
  let id: string;
  try {
    id = decodeURIComponent(given);
  } catch {
    return undefined;
  }
  return UNIT_ID.test(id) ? id : undefined;
};

/** A path prefix, checked: `/o`, `/s/units`. */
const prefixOf = (prefix: string): string => {
  if (!BASE.test(prefix)) {
    throw new Error(`A unit's path is under a prefix such as "/o": not "${prefix}"`);
  }
  return prefix;
};

/** `<prefix>/<id>` and `<prefix>/<id>/…`: that unit, under `<prefix>/<id>`. */
export function atPath(prefix: string): UnitOf {
  const at = prefixOf(prefix);
  return (request) => {
    const path = new URL(request.url).pathname;
    if (!path.startsWith(`${at}/`)) return undefined;
    const segment = path.slice(at.length + 1).split("/")[0];
    const id = idOf(segment);
    return id ? { id, base: `${at}/${segment}` } : undefined;
  };
}

/** The unit `find` says a request's host is (its name, without the port), at the root. */
export function byHost(
  find: (host: string) => string | undefined | null | Promise<string | undefined | null>,
): UnitOf {
  return async (request) => {
    const id = await find(new URL(request.url).hostname.toLowerCase());
    return id ? { id, base: "/" } : undefined;
  };
}

/**
 * The unit a cookie names (`name`, or `__Host-<name>` over https), under
 * `<at>/<id>` (`at`: the prefix `atPath` reaches it by, so its page shows
 * the address that needs no cookie), or at the root without `at`.
 */
export function byCookie(name: string, at?: string): UnitOf {
  const prefix = at === undefined ? undefined : prefixOf(at);
  const names = new Set([name, `__Host-${name}`]);
  return (request) => {
    for (const pair of (request.headers.get("cookie") ?? "").split(/;\s*/)) {
      const equals = pair.indexOf("=");
      if (equals < 1 || !names.has(pair.slice(0, equals).trim())) continue;
      const value = pair.slice(equals + 1).trim();
      const id = idOf(value);
      if (!id) continue;
      return { id, base: prefix ? `${prefix}/${encodeURIComponent(id)}` : "/" };
    }
    return undefined;
  };
}
