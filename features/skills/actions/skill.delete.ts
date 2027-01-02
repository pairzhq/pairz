/**
 * `skill.delete`: removes a skill and its files, by someone who manages
 * every space that sees it (the rules say). Conversations that read it keep what
 * they read.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import type { SkillDoc } from "../collections/skill.ts";
import { invalid, said } from "../lib/write.ts";

export default defineAction({
  description: "Deletes a skill, with its files",
  allow: people,
  atomic: true,
  run: async (ctx, input: {
    /** @minLength 1 */
    skill: string;
  }) => {
    const found = await ctx.db.collection<SkillDoc>("skill").findOne({ _id: input.skill });
    if (!found) throw invalid("No such skill here: it may have been deleted already.");
    await ctx.transaction(async (tx) => {
      const gone = await tx.db.collection("skill").deleteOne({ _id: input.skill });
      if (!gone.deletedCount) throw Object.assign(new Error("kept"), { code: "forbidden" });
      await tx.db.collection("skillFile").deleteMany({ skill: input.skill });
    }).catch(said);
    return { deleted: input.skill, name: found.name };
  },
});
