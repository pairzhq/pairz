/** Where and as whom an agent's turn works: for whom it started, in its conversation's space. */
import { type Actor, type Context, principalOf } from "../../../runtime/mod.ts";
import { type Outside, outsideOf } from "../../spaces/contract.ts";
import type { Thread } from "../collections/thread.ts";
import { placeIn } from "./chat-of.ts";
import type { Agent } from "./types.ts";

/**
 * What an agent's turn is held to when one from outside is behind it: itself
 * (`agent`), with the integrations it lists, or whoever set the turn going
 * (`by`: another handed it on); both, what both are let.
 */
function heldTo(agent?: Agent, by?: Actor): Outside | undefined {
  const from = outsideOf(by);
  if (!agent?.outside) return from;
  const mine = agent.integrations ?? [];
  return { integrations: from ? mine.filter((id) => from.integrations.includes(id)) : mine };
}

/**
 * A turn someone started (a person, or a contact in its chat) acts as its
 * agent, for them, where its conversation is (`in`, the thread's place) and
 * in it (`thread`): with the access feature, it reaches only what both reach
 * there, and what everyone the conversation is shared with reaches (an agent
 * is a member of spaces, like a person), and its tools know where they are
 * (`ctx.in`). The places its person said yes to sharing into, for one call,
 * it carries (`approved`). Without anyone, it runs as the system; but one
 * from outside (`agent.outside`), or set going by one, always as itself, with
 * what it's held to (`outside`).
 *
 * Whom it works for, it keeps as they are, with who works on their behalf
 * (`behalf`), never their past: the runtime's `acting` makes it so. So the
 * agent's actor is as large on its hundredth turn of a loop (a job it waits
 * on, told as its person, starting its next turn) as on its first. Where its
 * code goes on (as its person, as the system), what it makes keeps the agent
 * as who works on their behalf (`behalfOf`), however far it goes.
 */
export const asAgent = (
  ctx: Context,
  name: string,
  thread: string,
  where?: string,
  approved: string[] = [],
  /** Whose writing set the turn going: by default, the event's (`ctx.actor`). */
  by = ctx.actor,
  /** What the agent is, once it's known. */
  agent?: Agent,
): Context => {
  const principal = principalOf(by);
  const outside = heldTo(agent, by);
  return principal || outside
    ? ctx.as({
      kind: "agent",
      id: name,
      ...(principal ? { for: principal } : {}),
      in: where,
      thread,
      ...(approved.length ? { approved } : {}),
      ...(outside ? { outside } : {}),
    })
    : ctx;
};

/** Where a thread is (`placeIn`), and its turns work: what they write elsewhere needs a person. */
export const placeOfThread = async (ctx: Context, thread: string) =>
  placeIn(await ctx.as().db.collection<Thread>("thread").findOne({ _id: thread }));
