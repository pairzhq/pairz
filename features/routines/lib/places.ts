/**
 * Where a routine runs: once in each space on its list (`in`). One for all
 * spaces runs in every shared space in use as its time comes, new ones too,
 * but those left out; never in a Personal space, unless that's where it is.
 * So nothing is kept per space: one put away, or taken off the list, just
 * isn't among them the next time.
 *
 * What posts in one chat that several of its spaces see (a channel of the
 * org's) runs there once, for all of them: work where that chat is, never
 * the same message again for each space.
 *
 * What something that happened starts runs once, not once per space: in the
 * first space that sees what it's about where the routine runs too
 * (`placeFor`); about what all spaces see, a routine for all of them runs
 * where they all are.
 */
import type { ReadContext } from "../../../runtime/mod.ts";
import { placeIn as chatPlace, type Thread } from "../../chat/contract.ts";
import type { Routine } from "../collections/routine.ts";
import {
  ALL,
  isPersonal,
  listOf,
  only,
  OUT,
  PERSONAL,
  placeOf,
  type Seen,
  sees,
  spacesOn,
} from "../../spaces/contract.ts";

/** What reads spaces and chats: as the system, or as whoever asks, of those they see. */
type Reads = Pick<ReadContext, "db" | "resources">;

/** A routine's own place, where what it may use is asked (who answers there, their tools). */
export const placeIn = (routine: Pick<Routine, "_id" | "in">): string =>
  placeOf("routine", routine);

/** Whether what has the list `other` is seen in every space that `list` says. */
export const covers = (list: Seen, other: Seen): boolean =>
  spacesOn(list).every((space) => sees(other, space)) &&
  (!list.includes(ALL) ||
    (other.includes(ALL) &&
      other.every((one) => one === OUT || !one.startsWith(OUT) || list.includes(one))));

/** The shared spaces in use, in order: what "all spaces" comes to, now. */
export const spacesInUse = async (reads: Reads): Promise<string[]> =>
  (await reads.db.collection("space").find(
    { kind: { $ne: PERSONAL }, archived: { $exists: false } },
    { sort: { _id: 1 }, projection: { _id: 1 } },
  )).map((space) => space._id);

/**
 * The places to ask what a routine seen by `list` may use (who answers, their tools), for what it
 * uses to be in every one: all spaces at once, or each on the list, of those in use.
 */
export const askedOf = (list: Seen, inUse: string[]): string[] =>
  only(list) !== undefined
    ? list
    : list.includes(ALL) && !list.includes(OUT)
    ? [ALL]
    : inUse.filter((space) => sees(list, space));

/** The spaces on a list that are in use; its only one, in use or not (its run says why it can't). */
export async function spacesFor(list: Seen, reads: Reads): Promise<string[]> {
  const one = only(list);
  return one === undefined
    ? (await spacesInUse(reads)).filter((space) => sees(list, space))
    : [one];
}

/** Everywhere a routine runs when its time comes, or "Run now": its spaces, or a chat they share. */
export async function placesOf(routine: Routine, reads: Reads): Promise<string[]> {
  const spaces = await spacesFor(routine.in, reads);
  const chat = routine.post === "same" && routine.thread
    ? await reads.db.collection<Thread>("thread").findOne({ _id: routine.thread })
    : null;
  const place = chatPlace(chat);
  if (place === undefined) return spaces;
  const seen = await listOf(place, reads);
  const there = (space: string) => sees(seen, space);
  // A chat of one space's is where that space runs it: the others have their own.
  return only(seen) !== undefined || !spaces.some(there)
    ? spaces
    : [place, ...spaces.filter((space) => !there(space))];
}

/**
 * Where something that happened runs a routine: what it's about is seen by `seen`, and is `place`.
 * Undefined: nowhere, as no space sees it where the routine runs.
 */
export async function placeFor(
  routine: Pick<Routine, "_id" | "in">,
  { seen, place }: { seen: Seen; place: string },
  inUse: () => Promise<string[]>,
): Promise<string | undefined> {
  const list = routine.in;
  const one = only(list);
  // A Personal space's starts on what's there, not on all that's seen from it.
  if (one !== undefined) {
    return (isPersonal(one) ? seen.includes(one) : sees(seen, one)) ? one : undefined;
  }
  const spaces = (await inUse()).filter((space) => sees(list, space));
  const named = spacesOn(seen).find((space) => spaces.includes(space));
  if (named !== undefined || !seen.includes(ALL)) return named;
  const first = spacesOn(list).find((space) => spaces.includes(space) && sees(seen, space));
  if (first !== undefined || !list.includes(ALL)) return first;
  // All see it, and it runs for all: where they all are, or as few as see either.
  return list.includes(OUT) ? placeIn(routine) : seen.includes(OUT) ? place : ALL;
}
