/**
 * The chat a thread belongs to: a conversation's own thread, the one lists of
 * chats show and `chat.archive` puts away. Staff notes belong to the chat
 * they're about (`about`); a subthread (`send_message`'s, `<message>:sub`)
 * to the chat it hangs from, up every level. Any other thread is a chat of
 * its own: a fork (`chat.fork`), replies held from one (`held`), one a
 * hand-over opened in another space.
 */
import type { Collection, Context, ViewContext } from "../../../runtime/mod.ts";
import {
  ALL,
  GUESTS,
  listFor,
  listOf,
  mustMake,
  placeOf,
  type Seen,
} from "../../spaces/contract.ts";
import type { Thread } from "../collections/thread.ts";

/**
 * Where what's in a thread is, and work in it (`message.in`, `ctx.in`): its place (spaces'
 * `placeOf`); none, in an app without spaces.
 */
export const placeIn = (
  thread: Pick<Thread, "_id" | "in"> | null | undefined,
): string | undefined =>
  thread?.in ? placeOf("thread", { _id: thread._id, in: thread.in }) : undefined;

/**
 * Who sees a thread made at `place` (a space, all of them, or a channel several see): its list, as
 * it's stored. Read as the system: who sees a channel is its own to say.
 */
export const seenAt = async (
  ctx: Pick<Context, "as">,
  place?: string,
): Promise<{ in?: Seen }> => place ? { in: await listOf(place, ctx.as()) } : {};

/**
 * The same, of a conversation its maker starts at `place`, or for whom they say (a list): refused, in
 * words, where that's not theirs to start (what all spaces see, or several do); `says`, what it would
 * show, when its person is asked.
 */
export async function madeAt(
  ctx: Context,
  place: string | string[] | undefined,
  says: string,
): Promise<{ in?: Seen }> {
  if (!place) return {};
  const list = await listFor(ctx, place);
  if (typeof place !== "string" || !spaceAt(place)) await mustMake(ctx, list, says);
  return { in: list };
}

/** The space a place is, when it's one: not what all spaces see, nor a thread several do. */
export const spaceAt = (place?: string): string | undefined =>
  place && place !== ALL && place !== GUESTS && !place.startsWith("thread:") ? place : undefined;

/** The space a thread is in, when only that one sees it. */
export const spaceIn = (thread: Pick<Thread, "_id" | "in"> | null | undefined) =>
  spaceAt(placeIn(thread));

/**
 * Who sees a thread, inside a View: its list; of one in a channel several spaces see, the
 * channel's (`undefined` while it's read, and in an app without spaces).
 */
export function seenOf(
  ctx: Pick<ViewContext, "db">,
  thread: Pick<Thread, "in"> | null | undefined,
): Seen | undefined {
  const [at] = thread?.in ?? [];
  return thread?.in?.length === 1 && at.startsWith("thread:")
    ? ctx.db.collection<Thread>("thread").findOne({ _id: at.slice("thread:".length) }).value?.in
    : thread?.in;
}

/** Where usage says it was: its space; what several see, the org's (`*`), as its reports say. */
export const usedAt = (place?: string): { space?: string } =>
  place ? { space: spaceAt(place) ?? ALL } : {};

/** A subthread's id: the message that opened it, `<message>:sub` (see send.ts). */
export const subthreadOf = (message: string): string => `${message}:sub`;

/** The message a subthread's id says it hangs from; none for another thread. */
export const rootOf = (thread: string): string | undefined =>
  thread.endsWith(":sub") ? thread.slice(0, -":sub".length) : undefined;

/** What a thread says of where it hangs from. */
export type Hangs = Pick<Thread, "_id" | "about" | "parent" | "fork">;

/** Whether a thread is a subthread: a fork hanging from a message (`<message>:sub`). */
export const isSubthread = (thread: Pick<Thread, "_id" | "parent" | "fork">): boolean =>
  !!thread.fork && !!thread.parent?.message && thread._id === subthreadOf(thread.parent.message);

type Reads = { collection<T>(name: string): Pick<Collection<T>, "findOne"> };

/** The most levels of subthreads it goes up (a thread whose parents loop stops there). */
const DEEPEST = 32;

/**
 * The id of the chat `thread` belongs to: its own for a chat, its chat's for
 * notes or a subthread. Read with `db`, the system's: only where threads hang
 * from, which never changes, and nothing anyone is shown. No read for a chat
 * or its notes; one for each level of subthread.
 */
export async function chatOf(db: Reads, thread: Hangs): Promise<string> {
  let at = thread;
  for (let level = 0; level < DEEPEST; level++) {
    if (at.about) return at.about;
    const parent = isSubthread(at) ? at.parent!.thread : undefined;
    if (!parent) return at._id;
    const up = await db.collection<Thread>("thread").findOne({ _id: parent });
    if (!up) return parent;
    at = up;
  }
  return at._id;
}

/** The chat the thread `id` belongs to, read first; the id itself when there's no such thread. */
export async function chatOfId(db: Reads, id: string): Promise<string> {
  const thread = await db.collection<Thread>("thread").findOne({ _id: id });
  return thread ? await chatOf(db, thread) : id;
}
