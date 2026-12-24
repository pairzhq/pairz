/**
 * Where a thread's messages turn whole (the outline before it), for chat to
 * read only those for the prompt: from its first message while its outline
 * has weighed them all and not yet cut (`""`), from where it cut after that.
 * A thread whose outline came later (or has none yet) gets chat's own window
 * (`undefined`); `null` while the outline is still being read. While older
 * messages wait for credit to be summarized, from where they're sent.
 */
import type { ViewContext } from "../../../runtime/mod.ts";
import type { Outline } from "../collections/outline.ts";
import type { Outlined } from "../lib/lines.ts";
import { hasLines } from "../lib/summarized.ts";

export default (thread: Outlined, ctx: ViewContext): string | null | undefined => {
  const state = ctx.db.collection<Outline>("outline").findOne({ _id: thread._id });
  if (state.status !== "ready") return null;
  const outline = state.value;
  if (outline?.waiting) return outline.waiting.from;
  if (hasLines(outline)) return outline.since;
  return state.value?.complete ? "" : undefined;
};
