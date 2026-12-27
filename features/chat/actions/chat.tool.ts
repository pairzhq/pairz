/**
 * `chat.tool`: one tool call, on the record: an agent's, in its turn, or a
 * model's outside (an MCP server's `tools/call`). It runs the tool as chat's
 * runner does (`runTool`: its input checked, its result kept small, a
 * failure in words), as whoever calls it (an agent working for its person),
 * where `at` says: so a retried turn answers a call that returned from the
 * log, and runs one cut short again as itself (`callId`), with `retry` true.
 * `send_message` is a call too: its message goes through `chat.post`,
 * unrecorded, so nothing is on the record twice.
 *
 * It answers what the record keeps of the call (`Ran`): its output, a
 * failure's words, a write refused as a share (its person is asked first),
 * and what it sent: a message, a question to its person (`question`), and the
 * replies its step waits for. Called by a run with no agent (`run`: a routine
 * that calls a tool itself), it answers whether it waits for someone's yes
 * (`waiting`): it's called again, as `<callId>:again`, once they answer. A
 * tool that's an Action (`{ action }`) is
 * called as that Action, on the record too, under this call.
 *
 * Internal: no `allow`, so only code calls it.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import type { Approval } from "../collections/approval.ts";
import type { Posted } from "./chat.post.ts";
import { SEND } from "../lib/agents.ts";
import { posting, type Ran, ranOf, runTool } from "../lib/tools.ts";
import type { Integer } from "../lib/types.ts";

// Where the call runs (lib/tools.ts's `ToolAt`). Its comments are `//`: a doc comment would be a
// description its schema never had.
type At = {
  // The agent calling it, the thread it works in, the message it answers, and the call's own id.
  agent: string;
  thread: string;
  trigger: string;
  callId: string;
  // In an agent's turn: the turn, its hops, the step this call is in, the chat its thread
  // belongs to, and the thread's space (where its messages are written; the tool works where its
  // agent's work is, `ctx.in`).
  turn?: string;
  hops?: Integer;
  step?: string;
  chat?: string;
  in?: string;
  // Run again as itself after it was cut short where nothing recorded it (MCP's receipt).
  retry?: boolean;
  // Where its person said yes to this call writing, beyond what the work's bound shows.
  approved?: string[];
  // Called by a run with no agent, which goes on once a yes is given: its id.
  run?: string;
  // Called from run_code's code: what would ask its person fails instead.
  code?: boolean;
};

export default defineAction({
  description: "One tool call, on the record",
  run: async (
    ctx,
    input: { name: string; input?: Record<string, unknown>; at: At },
  ): Promise<Ran> => {
    const { name, at } = input;
    if (name === SEND) return await sent(ctx, input.input ?? {}, at);
    // What it sends as it runs (a question to its person) goes with what it returns.
    const posts: Posted[] = [];
    const ran = ranOf(await runTool(posting(ctx, posts), name, input.input ?? {}, at), posts);
    return at.run && await waits(ctx, at.callId) ? { ...ran, waiting: true } : ran;
  },
});

/** Whether a call asked for a yes that nobody has given yet (chat's `ask`). */
const waits = async (ctx: Context, call: string) =>
  !!await ctx.as().db.collection<Approval>("approval").findOne({ call, status: "pending" });

/** A `send_message` call: its message, sent as `chat.post` sends what a run sends. */
async function sent(ctx: Context, message: Record<string, unknown>, at: At): Promise<Ran> {
  const posted = await ctx.call<Posted>("chat.post", {
    run: at.turn,
    step: at.step,
    agent: at.agent,
    thread: at.thread,
    ...(at.in ? { in: at.in } : {}),
    trigger: at.trigger,
    hops: at.hops ?? 0,
    chat: at.chat,
    message,
    call: at.callId,
    ...(at.approved?.length ? { approved: at.approved } : {}),
  });
  return {
    output: posted.output,
    ...(posted.message ? { sent: posted.message } : {}),
    ...(posted.awaits?.length ? { awaits: posted.awaits } : {}),
    ...(posted.owed?.length ? { owed: posted.owed } : {}),
    ...(posted.share ? { share: posted.share } : {}),
  };
}
