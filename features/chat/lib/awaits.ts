/**
 * What a run waits on. A step that sent messages in `await` mode (and the
 * questions its tools asked) keeps, in `awaits`, one entry for each reply
 * it waits for: the message, and who owes the reply (`awaitOf`). Each reply
 * checks its entry off in the commit that writes it (lib/delivery.ts
 * `deliver`, through `chat.replied`), and the run resumes once none is
 * left: one resume, however many replies check off at once (its event's id
 * is the step's). Entries are strings, so taking one off is a single write
 * on every store (`$pull` of a value).
 */
import type { Context, ReadContext } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { NO_ANSWER } from "./agents.ts";
import { ALONE } from "./lineage.ts";
import type { Step } from "./types.ts";

/** The entry a step keeps for a reply it waits for: to `message`, from `from`. */
export const awaitOf = (message: string, from: string): string => `${message}\n${from}`;

/** Where what comes back to a run goes: its thread, what it answers, its hops, whom it works for. */
export type Home = NonNullable<Message["home"]>;

/** Of an agent's steps, those whose runs wait for a reply: few, however much was said. */
export const PARKED = { "awaits.0": { $exists: true } };

/**
 * The questions to `person` that a run still waits on them to answer, newest first, of those
 * `which` says: from the steps that wait, as `steps` reads them, never from all that was said.
 */
export async function questionsTo(
  db: Pick<ReadContext["db"], "collection">,
  person: string,
  which: Record<string, unknown> = {},
  steps = db,
): Promise<Message[]> {
  const parked = await steps.collection<Message>("message").find({ ...ALONE, ...PARKED });
  const owed = parked.flatMap((step) =>
    (step.awaits ?? []).flatMap((entry) => {
      const message = entry.slice(0, entry.indexOf("\n"));
      return entry === awaitOf(message, person) ? [message] : [];
    })
  );
  if (!owed.length) return [];
  return await db.collection<Message>("message").find({
    ...which,
    _id: { $in: owed },
    to: person,
    replyTo: { $exists: false },
    expectReply: { $ne: false },
  }).sort({ at: -1 });
}

/**
 * Checks `entries` off `step`'s `awaits`, as the system: once none is left, its run resumes,
 * at home, for whom it worked. In a reply's commit (`chat.replied`), the check-offs and the read
 * after them are one call, and the resume commits with the reply.
 *
 * False: it may have missed the step, not written yet, or written after its check-offs ran
 * (on PostgreSQL, a read in a transaction sees what committed since its writes): checked
 * nothing off, the entries are still there. Its caller checks again once its commit is in, and
 * the run checks the replies that came meanwhile itself once its step is (chat.turn's `early`):
 * whichever commits last sees the other.
 */
export async function checkOff(
  system: Context,
  step: string,
  entries: string[],
  home: Home,
): Promise<boolean> {
  const messages = system.db.collection<Message>("message");
  for (const entry of entries) {
    await messages.updateOne({ _id: step, awaits: entry }, { $pull: { awaits: entry } }, NO_ANSWER);
  }
  // Read after its own check-offs: of replies checked off at once, the last sees none left (on
  // PostgreSQL, a check-off waits for one before it on the same step to commit, then applies).
  const parked = await messages.findOne({ _id: step });
  if (!parked || entries.some((entry) => parked.awaits?.includes(entry))) return false;
  if (!parked.turn || parked.awaits?.length !== 0) return true;
  // The calls that asked run again first, as `<callId>:again` (see chat.turn's `againOf`).
  const asked = ((parked.toolCalls ?? []) as Step[]).some((c) => c.asked);
  await system.emit("turn.requested", {
    thread: parked.thread,
    agent: parked.from,
    trigger: home.trigger,
    hops: home.hops,
    turn: parked.turn,
    ...(asked ? { step } : {}),
    ...(home.by ? { by: home.by } : {}),
  }, { id: `${parked.turn}:${step}:resumed` });
  return true;
}

/**
 * The replies to what a step sent and asked that came before it was written (they found no
 * step to check off, see lib/delivery.ts), checked off now: if they were all, its run resumes.
 */
export async function early(
  ctx: Context,
  agent: string,
  step: Pick<Message, "_id" | "thread" | "at">,
  awaits: string[],
  home: Home,
) {
  const system = ctx.as();
  const sent = [...new Set(awaits.map((entry) => entry.slice(0, entry.indexOf("\n"))))];
  const messages = system.db.collection<Message>("message");
  // One replies to what started its turn, and to all its run took in as it worked.
  const replies = await Promise.all([
    messages.find({ to: agent, replyTo: { $in: sent } }),
    messages.find({ thread: step.thread, at: { $gte: step.at }, to: agent, took: { $in: sent } }),
  ]);
  const came = replies.flat().flatMap((reply) =>
    [reply.replyTo!, ...reply.took ?? []].map((message) => awaitOf(message, reply.from))
      .filter((entry) => awaits.includes(entry))
  );
  if (came.length) await checkOff(system, step._id, [...new Set(came)], home);
}
