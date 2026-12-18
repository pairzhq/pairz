/**
 * `list_conversations`, for agents: the latest conversations in this space,
 * or another its work reaches, as the agent reads them, for its person, where
 * it works (design/work.md). An agent has it when its `tools` list it.
 */
import { tool } from "../../lib/types.ts";
import { workIn } from "../../lib/where.ts";
import { gist, type In, kindOf, type Recent, when } from "../../lib/conversations.ts";
import { chatOfId } from "../../lib/chat-of.ts";
import { idsIn, namesFor, withNames } from "../../../spaces/contract.ts";

export default tool({
  title: "List conversations",
  annotations: { readOnly: true },
  description: "List the other conversations in this space, latest first, and the subthreads " +
    "of this one: each one's id, how it opened, where it is now, and how many messages it has. " +
    "Read one with read_conversation before asking people to repeat what they said there; say " +
    "something in one with send_message's thread. In another space you can read, give in (its id).",
  run: async ({ limit, in: there }: {
    /**
     * How many (default 20).
     * @integer
     * @minimum 1
     * @maximum 50
     */
    limit?: number;
    in?: In;
  }, ctx) => {
    const where = await workIn(ctx, there);
    if (typeof where === "string") return where;
    const threads = ctx.db.collection("thread");
    const most = limit ?? 20;
    // Here, this conversation's subthreads too: those hanging from its chat's messages.
    const chat = where.in === ctx.in && ctx.thread
      ? await chatOfId(ctx.as().db, ctx.thread)
      : undefined;
    const [recent, subthreads] = await Promise.all([
      threads.query<Recent[]>("recent", { in: where.in, limit: most + 1 }),
      chat ? threads.query<Recent[]>("recent", { in: where.in, under: chat, limit: most + 1 }) : [],
    ]);
    const others = recent.filter((t) => t._id !== ctx.thread).slice(0, most);
    const hanging = subthreads.filter((t) => t._id !== ctx.thread).slice(0, most);
    if (!others.length && !hanging.length) {
      return `No other conversations in ${where.in === ctx.in ? "this" : "that"} space yet.`;
    }
    // What they open and end with, people by name (an id an agent wrote, too).
    const names = await namesFor(
      ctx,
      [...others, ...hanging].flatMap((t) => [...idsIn(t.first ?? ""), ...idsIn(t.last ?? "")]),
    );
    const said = (text?: string) => gist(text && withNames(text, names));
    const listed = (list: Recent[]) =>
      list.map((t) =>
        [
          `- ${t._id}${t.title ? ` “${gist(t.title, 80)}”` : ""}${kindOf(t)} · ` +
          `${t.messages ?? 0} messages · ` +
          `last ${when(t.at)}`,
          `  opened: ${said(t.first) || "(nothing to read)"}`,
          ...(t.last && t.latest !== t.opened ? [`  latest: ${said(t.last)}`] : []),
        ].join("\n")
      ).join("\n");
    if (!hanging.length) return listed(others);
    return [
      "Subthreads of this conversation:",
      listed(hanging),
      ...(others.length ? ["Other conversations:", listed(others)] : []),
    ].join("\n");
  },
});
