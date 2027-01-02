/**
 * Whose a card is, and who sees it. A card says its own spaces (`own`): the one it was made in,
 * several, or all. Who sees it (`in`) is those, and the spaces its workflow has see every card
 * (`watch`), which are there only to watch. Pure.
 */
import { ALL, GUESTS, OUT, type Seen, sees, spacesOn, tidy } from "pairz/features/spaces/contract";
import { invalid } from "./errors.ts";

/** Who sees a card that's `own`'s, in a workflow these see every card of. */
export const seenBy = (own: Seen, watch: string[] = []): Seen =>
  tidy([...own, ...watch.filter((space) => !sees(own, space))])!;

/**
 * `given` as a card of a workflow seen by `on` keeps it: what the workflow's list leaves out, the
 * card's does too. Undefined: it says nobody, or someone who doesn't see the workflow.
 */
export function ownOf(given: Seen, on: Seen): Seen | undefined {
  const own = tidy([...given, ...(given.includes(ALL) ? on.filter((o) => o.startsWith(OUT)) : [])]);
  return own && spacesOn(own).every((space) => sees(on, space)) &&
      [ALL, GUESTS].every((mark) => !own.includes(mark) || on.includes(mark))
    ? own
    : undefined;
}

/** The spaces that are to see every card of a workflow, each once; refused unless they see it. */
export function watchersOf(given: string[], workflow: { name: string; in: Seen }): string[] {
  const watch = [...new Set(given)].sort();
  if (watch.every((space) => spacesOn([space]).length && sees(workflow.in, space))) return watch;
  throw invalid(`Only a space that sees “${workflow.name}” can see its every card.`);
}
