/** A turn that failed for good, or was stopped, still answers, so whoever waits on it resumes. */
import {
  type Actor,
  type Context,
  defineProcessor,
  type Event,
  principalOf,
} from "../../../runtime/mod.ts";
import type { Live } from "../collections/live.ts";
import type { Message } from "../collections/message.ts";
import { turnOf } from "../lib/agents.ts";
import { answer, isDone, tookBy } from "../lib/delivery.ts";
import { asAgent, placeOfThread } from "../lib/acting.ts";
import { cameWith } from "../lib/types.ts";

export default defineProcessor({
  on: "processor.failed",
  where: { processor: "chat.turn" },
  run: (ctx, event) => failed(ctx, event),
});

/**
 * Writes an answer for a turn that failed for good, so whoever waits on it
 * resumes, keeping the step it was taking as its live document showed it
 * (kept in the owner's memory: after a restart, there's none). A stopped turn
 * (`chat.stop`) answers with what it had written, when that was surely an
 * answer (its turn offered no tools). A refusal written for people (a failure
 * made public: the org's spending check, a web line's budget) answers in its
 * own words.
 *
 * Its answer is its agent's, working for whom its turn did (the failed
 * event's actor), as an answer that came is: an agent waiting on it goes on
 * for that person, with what's theirs (their plan, their reach), never as
 * the system.
 */
const failed = async (system: Context, event: Event) => {
  const { event: id, type, data, error, actor } = event.data as {
    event: string;
    type: string;
    data: Record<string, unknown>;
    error: { message?: string; code?: string; public?: true };
    actor?: Actor;
  };
  const t = turnOf({ type, data });
  // A resumed turn that failed is the logical turn it goes on: its answer is that one's.
  const run = t.turn ?? id;
  const by = t.by ?? actor;
  const where = principalOf(by) ? await placeOfThread(system, t.thread) : undefined;
  const ctx = asAgent(system, t.agent, t.thread, where, [], by);
  const messages = ctx.db.collection<Message>("message");
  // Answered already, or taken in by another run (this one was stopped before its turn came).
  const came = await messages.findOne({ _id: cameWith(t) });
  if (await isDone(ctx, t, run, came?.at ?? "")) return;
  // It answers all it took in, as its answer would have.
  const took = tookBy(await messages.find({ turn: run, took: { $exists: true } }));
  // The step it was taking, as it showed live: its calls, and what those that returned said.
  const written = await ctx.db.collection<Live>("live").findOne({ _id: run });
  const taking = written?.calls.length ? written : undefined;
  if (error.code === "cancelled") {
    // Text of a step it was taking stays that step's (the answer keeps it); so do words not yet
    // known to be an answer (its turn offers tools: they may have been a step's), which everyone in
    // the chat, a contact too, would read.
    const text = written?.text && written.open && !taking
      ? `${written.text} (stopped)`
      : "(stopped)";
    return await answer(ctx, t, run, text, { stopped: true, taking, took });
  }
  // A limit isn't the agent failing (the org's spending, a line's budget): it says what happened,
  // and who can change it, in words written for whoever's there.
  if (error.public || error.code === "credits" || error.code === "budget") {
    return await answer(ctx, t, run, error.message || "This org can't spend right now.", {
      failed: true,
      taking,
      took,
    });
  }
  await answer(ctx, t, run, `${t.agent} failed: ${toldOf(error)}`, { failed: true, taking, took });
};

/** What anyone in the chat reads of a failure, a customer too. */
const FAILED = "something went wrong, so it couldn't answer. Try again in a moment.";

/**
 * What anyone in the chat reads when its turn never finished: the app stopped
 * (or crashed) while it ran, and it was started again a few times, in vain.
 */
const INTERRUPTED = "it was interrupted before it could finish, so it stopped. Try again.";

/** What anyone in the chat reads when its models spent their whole output limit thinking. */
const OUT_OF_ROOM =
  "it ran out of room while thinking, so it couldn't answer. Try again, or ask for less at once.";

/**
 * What went wrong, as people are told it: a missing key says who can add one,
 * models that thought to their limit say so, and so does a turn cut short too
 * often; anything else (a provider's refusal and its body, a network error) is
 * for whoever runs the app, and stays in the `processor.failed` event.
 */
const toldOf = (error: { message?: string; code?: string }) =>
  error.code === "key_missing" && error.message
    ? error.message
    : error.code === "out_of_room"
    ? OUT_OF_ROOM
    : error.code === "interrupted"
    ? INTERRUPTED
    : FAILED;
