/**
 * Seen by: who sees something, said in a few words (`SeenTag`, in lists), and
 * changed (`SeenBy`, where it's open), the same for everything that keeps a
 * list of it.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import type { Seen } from "../seen.ts";

/** What a list row says of who sees it, from a page at `here` (a space's id, or `"*"`): nothing when it's that space alone. */
export function SeenTag(
  _: { ctx: ViewContext<ReactNode>; value: Seen; here?: string },
): ReactNode {
  return null;
}

/** A button that says who sees it, and changes it: `on` its collection, `id` itself, `name` as people call it. */
export function SeenBy(
  _: {
    ctx: ViewContext<ReactNode>;
    on: string;
    id: string;
    name: string;
    value: Seen;
    /** What else opening it says first (`12 messages and 3 files`): asked as someone adds to who sees it. */
    about?: (list: Seen) => Promise<ReactNode>;
  },
): ReactNode {
  return null;
}
