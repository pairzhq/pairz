/** Where and as whom an agent's turn works: for whom it started, in its conversation's space. */
import { type Context, principalOf } from "../../../runtime/mod.ts";
import type { Thread } from "../collections/thread.ts";

/**
 * A turn someone started (a person, or a contact in its chat) acts as its
 * agent, for them, where its conversation is (`in`, the thread's space) and
 * in it (`thread`): with the access feature, it reaches only what both reach
 * there, and what everyone the conversation is shared with reaches (an agent
 * is a member of spaces, like a person), and its tools know where they are
 * (`ctx.in`). The places its person said yes to sharing into, for one call,
 * it carries (`approved`). Without anyone, it runs as the system.
 */
export const asAgent = (
  ctx: Context,
  agent: string,
  thread: string,
  where?: string,
  approved: string[] = [],
  /** Whose writing set the turn going: by default, the event's (`ctx.actor`). */
  by = ctx.actor,
): Context => {
  const principal = principalOf(by);
  return principal
    ? ctx.as({
      kind: "agent",
      id: agent,
      for: principal,
      in: where,
      thread,
      ...(approved.length ? { approved } : {}),
    })
    : ctx;
};

/** The space a thread is in, where its turns work: what they write elsewhere needs a person. */
export const spaceOf = async (ctx: Context, thread: string) =>
  (await ctx.as().db.collection<Thread>("thread").findOne({ _id: thread }))?.in;
