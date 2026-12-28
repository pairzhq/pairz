/**
 * The replies an agent takes in while it works (`chat.turn`), as its next
 * prompt will have them: each through its View, saying where it was written.
 */
import type { ViewContext } from "../../../runtime/mod.ts";
import type { LlmMessage } from "../../models/contract.ts";
import { fromItself, type Message, type Visible } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { placed } from "../lib/places.ts";

export default function newsView(
  { thread, messages }: { thread: Thread; messages: Message[] },
  ctx: ViewContext,
): LlmMessage[] {
  const agent = ctx.viewer?.name ?? "";
  const seen = messages.map((m): Visible => {
    const read: Visible = m.thread === thread._id ? m : { ...m, elsewhere: true };
    return fromItself(read, { thread: thread._id, agent }) ? { ...read, self: true } : read;
  });
  return placed(thread, seen, ctx, false).messages
    .flatMap((m) => (ctx.show("llm.message", m) ?? []) as LlmMessage[]);
}
