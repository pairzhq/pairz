// Told when the conversation begins, and kept there: core memories about who's
// here, as it began knowing them. What's learned since comes up in recall.
import type { ViewContext } from "../../../../runtime/mod.ts";
import type { Thread } from "../../../chat/contract.ts";
import type { Memory } from "../../collections/memory.ts";
import { began } from "../../lib/context.ts";
import { marked, scopeOf } from "../../lib/scope.ts";
import { applies } from "../../lib/settings.ts";

export default (thread: Thread, ctx: ViewContext) => {
  const scope = scopeOf(thread, ctx);
  if (!scope || !applies(ctx, scope.agent)) return undefined;
  const start = began(thread, ctx);
  if (start === null) return undefined;
  const core = ctx.db.collection<Memory>("memory").query<Memory[]>("core", {
    agent: scope.agent,
    thread: scope.thread,
    people: scope.people,
    ...(scope.in ? { in: scope.in } : {}),
    ...(scope.everywhere ? { everywhere: true } : {}),
    ...(scope.personal ? { personal: scope.personal } : {}),
    ...(start ? { before: start } : {}),
  });
  if (core.status !== "ready" || !core.value.length) return undefined;
  return [
    "What you remember about the people here, yourself and everyone (memories can be " +
    "out of date: what's said in the conversation wins):",
    ...marked(core.value, (m) => String(ctx.show("llm.memory", m)), scope),
  ].join("\n");
};
