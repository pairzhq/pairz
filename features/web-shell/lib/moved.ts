/**
 * Pages that are elsewhere now (the `moved` resource): an address someone kept, or a message
 * says, goes on to where what it showed is, with its parameters, and leaves no step behind it.
 */
import { withQuery } from "../../../hosts/web/mod.ts";

/**
 * The `moved` resource: by the address a page had (`/computers`), where it is now, for who's
 * looking (their id).
 */
export type Moved = Record<string, ((viewer: string) => string) | null>;

/** Where an address is now, for someone, with the parameters it came with; nothing when it's where it was. */
export function movedTo(
  given: unknown,
  path: string,
  viewer: string | undefined,
  query: Record<string, string> = {},
): string | undefined {
  const all = (given ?? {}) as Moved;
  const from = path.replace(/\/+$/, "");
  const to = viewer && Object.hasOwn(all, from) ? all[from]?.(viewer) : undefined;
  return to === undefined ? undefined : withQuery(to, query);
}
