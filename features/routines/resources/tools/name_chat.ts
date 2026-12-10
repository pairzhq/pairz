/**
 * `name_chat`, only in a chat a routine's run started: the agent names it
 * for what it found, so a list of runs reads at a glance.
 */
import { personOf } from "../../../../runtime/mod.ts";
import { tool } from "../../../chat/contract.ts";
import { whereFor } from "../../lib/tools.ts";

export default tool({
  // Only in a chat a routine's run started, for its agent to name.
  offer: (_agent, thread, ctx) => !!thread.renamable && !!personOf(ctx.actor),
  description: "Name this chat for what you found, once you have: people pick a run from a list " +
    'by its name ("Nov 2 · Competitor cut 8%, we hold"). One short line, with the conclusion.',
  run: async ({ name }: {
    /**
     * @minLength 1
     * @maxLength 120
     */
    name: string;
  }, ctx) => {
    const where = await whereFor(ctx);
    if ("missing" in where) return where.missing;
    const title = String(name).replace(/\s+/g, " ").trim().slice(0, 120);
    if (!title) return "A name says something.";
    await where.as.db.collection("thread").updateOne({ _id: ctx.thread }, { $set: { title } });
    return `Named it "${title}".`;
  },
});
