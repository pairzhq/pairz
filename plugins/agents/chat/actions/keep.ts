/**
 * `chat.keep`: tool results saved before results were kept small (`kept`, as
 * `runTool` keeps them now), kept small: each file written in one becomes the
 * conversation's file, and a long one keeps its start, the whole of it a file.
 * It runs by itself once, as the runtime first starts with it (chat's
 * `chat.keep` schedule: a deploy), and operators call it
 * (`POST /maintenance/actions/chat.keep`), with `dryRun` to see first what it
 * would do: how many steps and results, and how many characters they'd lose.
 *
 * Safe to run again, and at once with the app's own traffic: a step at a time,
 * as the system; a result kept small has nothing left to take out, and its
 * files' ids are their content's, so a second run changes nothing.
 */
import { defineAction } from "../../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { kept, RESULTS } from "../shared/kept.ts";
import type { Step } from "../shared/types.ts";
import { isMaintenance } from "../../../interfaces/maintenance/contract.ts";

/** Whether a result kept before needs keeping small: a file in it, or too long. */
const heavy = (output: unknown) =>
  typeof output === "string" &&
  (output.length > RESULTS.chars + 1_000 || /data:[\w.+-]+\/[\w.+-]+;base64,/.test(output));

export const keepAction = defineAction({
  description: "Keeps tool results saved before small: their files and long text become files",
  input: {
    type: "object",
    properties: {
      /** Only reads, and says what it would do. */
      dryRun: { type: "boolean" },
      /** Steps read at a time (20). */
      batch: { type: "integer", minimum: 1, maximum: 200 },
    },
    additionalProperties: false,
  },
  allow: isMaintenance,
  run: async (ctx, input) => {
    const system = ctx.as();
    const messages = system.db.collection<Message>("message");
    const dryRun = input.dryRun === true;
    const batch = input.batch ?? 20;
    let after = "";
    let steps = 0, results = 0, before = 0, now = 0;
    const touched: string[] = [];
    for (;;) {
      // One batch at a time: a step's results can be megabytes each.
      const page = await messages.find(
        { toolCalls: { $exists: true }, ...(after ? { _id: { $gt: after } } : {}) },
        { sort: { _id: 1 }, limit: batch },
      );
      if (!page.length) break;
      after = page[page.length - 1]._id;
      for (const m of page) {
        const calls = (m.toolCalls ?? []) as Step[];
        if (!calls.some((c) => heavy(c.output))) continue;
        const at = { thread: m.thread, ...(m.in ? { in: m.in } : {}) };
        const small = await Promise.all(calls.map(async (c) => {
          if (!heavy(c.output)) return c;
          results++;
          before += c.output.length;
          const output = dryRun ? c.output : await kept(system, at, c.id, c.output);
          now += output.length;
          return { ...c, output };
        }));
        steps++;
        touched.push(m._id);
        if (!dryRun) await messages.updateOne({ _id: m._id }, { $set: { toolCalls: small } });
      }
    }
    if (ctx.scheduled !== undefined && !steps) return { steps: 0 };
    if (steps) {
      console.log(
        `chat.keep${dryRun ? " (dry run)" : ""}: ${results} results in ${steps} steps, ` +
          `${before} characters${dryRun ? "" : ` to ${now}`}`,
      );
    }
    return {
      dryRun,
      steps,
      results,
      characters: { before, ...(dryRun ? {} : { after: now }) },
      touched,
    };
  },
});
