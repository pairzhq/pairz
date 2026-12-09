/** What the memory contexts' Views read: what an agent was told here, and when a conversation began. */
import type { ViewContext } from "../../../runtime/mod.ts";
import type { Message, Thread } from "../../agents/chat/contract.ts";

/**
 * The memories this agent was told here (its `recall` contexts) that it still
 * has whole (after where history summarizes, when it does): not told again.
 * "" when none; null while they're read.
 */
export function toldHere(thread: Thread, agent: string, ctx: ViewContext): string | null {
  const since = ctx.show("history.since", thread);
  if (since === null) return null;
  const mine = ctx.db.collection<Message>("message").find(
    { thread: thread._id, from: agent, ...(since ? { at: { $gte: since } } : {}) },
    { sort: { at: -1 }, limit: 50 },
  );
  if (mine.status !== "ready") return null;
  return mine.value.flatMap((m) => (m.told ?? []) as { name: string; text: string }[])
    .filter((c) => c.name === "recall").map((c) => c.text).join("\n");
}

/** When a conversation began: its first shared message's time (none yet: undefined; null while read). */
export function began(thread: Thread, ctx: ViewContext): string | undefined | null {
  if (!thread.opened) return undefined;
  const first = ctx.db.collection<Message>("message").findOne({ _id: thread.opened });
  return first.status === "ready" ? first.value?.at : null;
}
