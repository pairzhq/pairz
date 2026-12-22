// After the conversation, each turn: memories relevant to the latest message,
// what came just before it, or what the conversation is about (core ones too,
// learned since it began), with when and where each was learned.
import type { ViewContext } from "../../../../runtime/mod.ts";
import type { Thread } from "../../../chat/contract.ts";
import type { Memory } from "../../collections/memory.ts";
import { began, toldHere } from "../../lib/context.ts";
import { learnedOf, marked, scopeOf } from "../../lib/scope.ts";
import { applies } from "../../lib/settings.ts";

/** The most of a message the search for relevant memories reads (characters). */
const READ = 4_000;

export default (thread: Thread, ctx: ViewContext) => {
  const scope = scopeOf(thread, ctx);
  if (!scope?.latest?.text || !applies(ctx, scope.agent)) return undefined;
  const start = began(thread, ctx);
  if (start === null) return undefined;
  const text = [scope.latest, ...scope.before ?? []].map((m) => m.text ?? "")
    .concat(thread.title ?? "").map((t) => t.slice(0, READ));
  const relevant = ctx.db.collection<Memory>("memory").query<Memory[]>("relevant", {
    agent: scope.agent,
    thread: scope.thread,
    people: scope.people,
    ...(scope.in ? { in: scope.in } : {}),
    ...(scope.everywhere ? { everywhere: true } : {}),
    ...(scope.personal ? { personal: scope.personal } : {}),
    text,
    ...(start ? { since: start } : {}),
  });
  if (relevant.status !== "ready" || !relevant.value.length) return undefined;
  // What it was told here and still has whole isn't told again: only what's new.
  const told = toldHere(thread, scope.agent, ctx);
  if (told === null) return undefined;
  const fresh = relevant.value.filter((m) => !told.includes(String(ctx.show("llm.memory", m))));
  if (!fresh.length) return undefined;
  // The conversations they were learned in, by title, where it can read them.
  const from = [...new Set(fresh.flatMap((m) => m.source?.thread ?? []))]
    .filter((id) => id !== thread._id);
  const found = from.length
    ? ctx.db.collection<Thread>("thread").find({ _id: { $in: from } })
    : undefined;
  if (found && found.status !== "ready") return undefined;
  const titles = Object.fromEntries((found?.value ?? []).map((t) => [t._id, t.title ?? ""]));
  return "Memories that may be relevant to the latest message:\n" +
    marked(
      fresh,
      (m) => `${ctx.show("llm.memory", m)} (${learnedOf(m, titles, thread._id)})`,
      scope,
    ).join("\n");
};
