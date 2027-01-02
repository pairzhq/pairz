/** A thread's latest messages, continued through the threads it forked from. */
import type { Collection } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { HISTORY } from "./agents.ts";

type Reads = {
  collection<T>(name: string): Pick<Collection<T>, "find" | "findOne" | "countDocuments">;
};

/** What everyone in a thread reads. */
export const SAID = { private: { $ne: true } };
/** What its sender reads alone, an agent's steps: found by who sent it. */
export const ALONE = { private: true };
/** Of that, what an agent it's to reads too: that a turn ended with nothing to say. */
export const TOLD = { ...ALONE, "to.0": { $exists: true } };

/** What was sent with files in it: few, however much was said. */
export const SENT = { files: { $exists: true }, private: { $ne: true } };

/** Messages that say what other spaces they drew on: few, however much was said. */
export const DREW = { "drew.0": { $exists: true } };

/** What people read: all that's said, and agents' steps; not what an agent alone is told. */
export const SHOWN = { $or: [SAID, { toolCalls: { $exists: true } }] };

/** Only a guard: from `since` on, a summarized history's budget is what bounds them. */
const WHOLE = 5_000;

/**
 * Where an agent's window of a thread starts when nothing summarizes it: it
 * holds from HISTORY to twice that, and drops HISTORY at a time, so between
 * drops each prompt starts as the last one did (and the provider's cache
 * holds it).
 */
export const windowStart = (total: number) =>
  total <= 2 * HISTORY ? 0 : total - HISTORY - ((total - HISTORY) % HISTORY);

/**
 * Where an agent's window starts by age (its `history.maxAge`, ms), back
 * from the newest message it sees: on a grid of a tenth of `maxAge`, rounded
 * up. Nothing older than `maxAge` is sent, everything younger than nine
 * tenths of it is, and between steps each prompt starts as the last one did.
 */
export function ageStart(newest: string, maxAge: number): string {
  const step = Math.max(1, Math.ceil(maxAge / 10));
  return new Date(Math.ceil((Date.parse(newest) - maxAge) / step) * step).toISOString();
}

/** The latest `n` of several reads, each newest first; at one time, an earlier read's first. */
const newest = (reads: Message[][], n: number) =>
  reads.flat().sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : 0).slice(0, n);

/**
 * A thread's messages, oldest first. A fork continues with its parent's, up
 * to the message it started at, and so on up the lineage; nothing is copied.
 * `agent` limits them to what that agent sees: the shared ones, its own
 * private steps, and what's to it alone; `shown`, to what people read. Which of an agent's own:
 *
 * - `since` (where a summarized history turns whole, `""` before it does):
 *   every one from then on, and the latest HISTORY of what it inherited;
 * - `batched` (an agent's, unsummarized): the window `windowStart` says, and
 *   the latest HISTORY of what it inherited while that window starts at its
 *   first message;
 * - else the latest `limit` (HISTORY), through the lineage.
 *
 * Each level is one query the owner keeps cached: of a fixed size (the
 * window is sliced from the latest 2 × HISTORY), so the cache holds one entry
 * per thread and agent, not one per turn.
 */
export async function lineage(
  db: Reads,
  id: string,
  options: {
    agent?: string;
    shown?: boolean;
    limit?: number;
    since?: string;
    batched?: boolean;
  } = {},
): Promise<Message[]> {
  const { agent, since } = options;
  const threads = db.collection<Thread>("thread");
  const messages = db.collection<Message>("message");
  /** What anyone reads of a thread; what an agent does beside, its own and what it's told. */
  const said = agent ? SAID : options.shown ? SHOWN : {};
  const own = { ...ALONE, from: agent };
  const told = { ...TOLD, to: agent, from: { $ne: agent } };
  /**
   * The latest `n` messages it sees in a thread, of those `at` says, newest first. An agent's are
   * read apart, each through its own index: what's said is one read for every agent there, and no
   * read goes past another's steps. What it's told is few: from the day the others start, so the
   * same read serves while they move on.
   */
  const latest = async (thread: string, n: number, at?: { $gte?: string; $lte?: string }) => {
    const read = (which: Record<string, unknown>, at?: Record<string, string>) =>
      messages.find({ thread, ...(at ? { at } : {}), ...which }).sort({ at: -1 }).limit(n);
    if (!agent) return await read(said, at);
    const seen = newest(await Promise.all([read(said, at), read(own, at)]), n);
    const day = seen[n - 1]?.at.slice(0, "2026-12-30".length);
    return newest([seen, await read(told, day ? { $gte: day, ...at } : at)], n);
  };

  let level: Message[];
  let left: number;
  // How many of a parent's are read: HISTORY for an agent, as many as asked for a reader.
  const inherited = since !== undefined || options.batched ? HISTORY : options.limit ?? HISTORY;
  if (since !== undefined) {
    level = await latest(id, WHOLE, { $gte: since });
    left = HISTORY;
  } else if (options.batched) {
    const counts = (agent ? [said, own, told] : [said]).map((which) =>
      messages.countDocuments({ thread: id, ...which })
    );
    const total = (await Promise.all(counts)).reduce((sum, n) => sum + n, 0);
    const start = windowStart(total);
    const recent = await latest(id, 2 * HISTORY);
    // Whole while its window starts at its first message: one that came since the count would
    // push that first one out, which may be what the agent is asked.
    level = start ? recent.slice(0, total - start) : recent;
    left = start ? 0 : HISTORY;
  } else {
    const limit = options.limit ?? HISTORY;
    level = await latest(id, limit);
    left = limit - level.length;
  }
  const levels: Message[][] = [level];
  for (let current = await threads.findOne({ _id: id }); left > 0;) {
    if (!current?.fork || !current.parent) break;
    const { thread, message } = current.parent;
    const from = await messages.findOne({ _id: message });
    if (!from) break;
    // The parent's latest window usually reaches back to the fork point; when
    // it doesn't, ask for the messages up to it.
    const window = await latest(thread, inherited);
    level = window.filter((m) => m.at <= from.at);
    if (window.length === inherited && level.length < left) {
      level = await latest(thread, inherited, { $lte: from.at });
    }
    level = level.slice(0, left);
    levels.push(level);
    left -= level.length;
    current = await threads.findOne({ _id: thread });
  }
  // Each level is newest first, and older than the one before it.
  return levels.flat().reverse();
}
