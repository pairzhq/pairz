/**
 * What a run waits on. It answers once, when everything it asked for is back.
 * A step that sent messages in `await` mode (or whose tools asked questions)
 * waits there; one that sent them in `notify` mode goes on, keeping what it's
 * owed (`owed`), and waits with its last words, once it has nothing left to do.
 * The step it waits at keeps, in `awaits`, one entry for each reply still to
 * come: the message, and who owes the reply (`awaitOf`). Each reply
 * checks its entry off in the commit that writes it (lib/delivery.ts
 * `deliver`, through `chat.replied`), and the run resumes once none is
 * left: one resume, however many replies check off at once (its event's id
 * is the step's). Entries are strings, so taking one off is a single write
 * on every store (`$pull` of a value).
 */
import type { Context, ReadContext } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { NO_ANSWER } from "./agents.ts";
import type { Step } from "./types.ts";

/** The entry a step keeps for a reply it waits for: to `message`, from `from`. */
export const awaitOf = (message: string, from: string): string => `${message}\n${from}`;

/** A run's steps, of what it wrote (`mine`): its tool calls, and the words it waited with. */
export const stepsOf = (mine: Message[]): Message[] =>
  mine.filter((m) => m.toolCalls !== undefined || m.awaits !== undefined);

/** Whose reply an entry waits for. */
export const owedBy = (entry: string): string => entry.slice(entry.indexOf("\n") + 1);

/** Only an addressee can check off the reply that they owe. */
export const owedOf = (sent: Pick<Message, "to">, reply: Pick<Message, "from">) =>
  sent.to.includes(reply.from) ? reply.from : undefined;

/** Where what comes back to a run goes: its thread, what it answers, its hops, whom it works for. */
export type Home = NonNullable<Message["home"]>;

/**
 * Of `sent` (messages runs sent), those a run still waits on `person` to answer: questions
 * still open. One read, of the steps that sent them, as `db` reads them.
 */
export async function awaitedOf(
  db: Pick<ReadContext["db"], "collection">,
  sent: Message[],
  person: string,
): Promise<Message[]> {
  const asked = sent.filter((m) => m.mode === "await" && m.step);
  if (!asked.length) return [];
  const steps = await db.collection<Message>("message").find({
    _id: { $in: [...new Set(asked.map((m) => m.step!))] },
  });
  const open = new Set(steps.flatMap((s) => s.awaits ?? []));
  return asked.filter((m) => open.has(awaitOf(m._id, person)));
}

/**
 * Checks `entry` off the step where `run` waits for it, wherever it was sent from. False: `run`
 * isn't waiting for it yet, so it checks what came meanwhile once it is (`early`).
 */
export async function settle(
  system: Context,
  run: string,
  entry: string,
  home: Home,
): Promise<boolean> {
  const step = await system.db.collection<Message>("message").findOne({ turn: run, awaits: entry });
  return step ? await checkOff(system, step._id, [entry], home) : false;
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
  step: string,
  awaits: string[],
  home: Home,
) {
  const system = ctx.as();
  const sent = [...new Set(awaits.map((entry) => entry.slice(0, entry.indexOf("\n"))))];
  const replies = await system.db.collection<Message>("message").find({ replyTo: { $in: sent } });
  const came = replies.flatMap((reply) => {
    if (reply.private || !reply.to.includes(agent)) return [];
    const to = awaits.filter((entry) => entry.startsWith(`${reply.replyTo}\n`)).map(owedBy);
    const owed = owedOf({ to }, reply);
    return owed ? [awaitOf(reply.replyTo!, owed)] : [];
  });
  if (came.length) await checkOff(system, step, [...new Set(came)], home);
}
