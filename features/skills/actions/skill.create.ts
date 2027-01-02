/**
 * `skill.create`: a skill where they say (`in`: a space, or `*`, all of
 * them), made by someone who manages it (the rules say): its name, when it's for, its instructions and any files, all
 * in one commit.
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { listOf, placeOf } from "../../spaces/contract.ts";
import { checked } from "../lib/check.ts";
import { fileDoc, type FileInput, free, listed, said, SKILL_MD } from "../lib/write.ts";

export default defineAction({
  description: "Makes a skill in a space: know-how its agents read when a task needs it",
  allow: people,
  // Its limits are `LIMITS`, written out.
  atomic: true,
  run: async (ctx, input: {
    /** @minLength 1 */
    in: string;
    /**
     * @minLength 1
     * @maxLength 64
     */
    name: string;
    /**
     * @minLength 1
     * @maxLength 1024
     */
    description: string;
    /**
     * @minLength 1
     * @maxLength 100000
     */
    instructions: string;
    /** @maxItems 200 */
    files?: FileInput[];
  }) => {
    const files = input.files ?? [];
    const name = input.name.trim();
    checked({ ...input, name, files });
    const list = await listOf(input.in, ctx);
    await free(ctx, list, name);
    const skill = crypto.randomUUID();
    const place = placeOf("skill", { _id: skill, in: list });
    const at = new Date().toISOString();
    await ctx.transaction(async (tx) => {
      await tx.db.collection("skill").insertOne({
        _id: skill,
        in: list,
        name,
        description: input.description.trim(),
        size: input.instructions.length,
        files: listed(files),
        ...(ctx.actor ? { by: `${ctx.actor.kind}:${ctx.actor.id}` } : {}),
        at,
      });
      await tx.db.collection("skillFile").insertMany([
        fileDoc(skill, place, SKILL_MD, input.instructions),
        ...files.map((f) => fileDoc(skill, place, f.path, f.text)),
      ]);
    }).catch(said);
    return { skill, name };
  },
});
