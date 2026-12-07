/**
 * `read_tool_result`: the rest of one of the agent's own tool results in this
 * conversation, which was kept cut (`RESULTS.chars`, `kept`): from an offset,
 * or from where a word is found. It reads the whole of it from the file it was
 * kept in, so its offsets are the cut's.
 */
import { type File, text as textOf } from "../collections/file.ts";
import type { Message } from "../collections/message.ts";
import { cutFile, RESULTS } from "../shared/kept.ts";
import { type Step, tool } from "../shared/types.ts";

/** The most one read returns (characters: under the cut, with its first line), and the steps it looks back through. */
const READ = { most: RESULTS.chars - 200, steps: 400 };

export const readToolResult = tool({
  title: "Read a tool result",
  annotations: { readOnly: true },
  // Offered once one of the agent's results here was cut, and only then: an agent with no tools
  // still only answers (its words read as they're written), and one whose results fit isn't told
  // of a tool it can't use.
  offer: (agent, thread, ctx) =>
    (ctx.db.collection<Message>("message").query<Message[]>("visible", {
      thread: thread._id,
      agent,
    }).value ?? []).some((m) =>
      m.from === agent &&
      ((m.toolCalls ?? []) as Step[]).some((c) =>
        cutFile(String(c.output ?? "")) !== undefined
      )
    ),
  description: "Read more of one of your tool results in this conversation that was cut " +
    '(it ends with "[Cut: …]"): from offset, or from where search is found. Give call as ' +
    "the cut says.",
  input: {
    type: "object",
    properties: {
      call: { type: "string", minLength: 1, description: "The call's id, as the cut says." },
      offset: { type: "integer", minimum: 0, description: "Where to start (characters)." },
      limit: {
        type: "integer",
        minimum: 1,
        maximum: READ.most,
        description: `How much (characters; ${READ.most} at most).`,
      },
      search: {
        type: "string",
        minLength: 1,
        maxLength: 512,
        description: "Start where this is next found, at offset or after.",
      },
    },
    required: ["call"],
  },
  run: async ({ call, offset, limit, search }, ctx) => {
    const id = String(call);
    const steps = await ctx.db.collection<Message>("message").find(
      { thread: ctx.thread, from: ctx.agent, toolCalls: { $exists: true } },
      { sort: { at: -1 }, limit: READ.steps },
    );
    const step = steps.flatMap((m) => (m.toolCalls ?? []) as Step[]).find((c) => c.id === id);
    if (!step) return `Error: no result of a call "${id}" of yours in this conversation.`;
    const whole = cutFile(String(step.output ?? ""));
    if (!whole) return `The result of "${id}" wasn't cut: it's all in the conversation.`;
    const file = await ctx.db.collection<File>("file").findOne({ _id: whole });
    if (!file) return `Error: the whole result of "${id}" isn't kept anymore.`;
    const text = textOf(file.data);
    let from = Math.max(0, Math.min(Number(offset ?? 0), text.length));
    if (search !== undefined) {
      const found = text.indexOf(String(search), from);
      if (found < 0) {
        return `Not found after offset ${from} (the result is ${text.length} characters).`;
      }
      from = found;
    }
    const most = Math.max(1, Math.min(Number(limit ?? READ.most), READ.most));
    const part = text.slice(from, from + most);
    const next = from + part.length;
    return `[Characters ${from} to ${next} of ${text.length}` +
      (next < text.length ? `; offset ${next} reads on]` : `; the end]`) + `\n${part}`;
  },
});
