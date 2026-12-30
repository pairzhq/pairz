/**
 * The replies an agent takes in while it works (`chat.turn`), as its next
 * prompt will have them: each through its View.
 */
import type { ViewContext } from "../../../runtime/mod.ts";
import type { LlmMessage } from "../../models/contract.ts";
import type { Message } from "../collections/message.ts";

export default function newsView(messages: Message[], ctx: ViewContext): LlmMessage[] {
  return messages.flatMap((m) =>
    (ctx.show("llm.message", m.from === ctx.viewer?.name ? { ...m, self: true } : m) ??
      []) as LlmMessage[]
  );
}
