/**
 * `skill.seen`: who sees a skill, once `seen.set` checked who may: a name is
 * used once in a space, so one that has another by it refuses, and its files
 * say where it is from now on.
 */
import { defineAction, type Doc } from "../../../runtime/mod.ts";
import { placeOf } from "../../spaces/contract.ts";
import type { SkillDoc } from "../collections/skill.ts";
import { free } from "../lib/write.ts";

export default defineAction({
  description: "Changes which spaces see a skill, and its files with it",
  // No `allow`: only `seen.set` calls it.
  atomic: true,
  run: async (given, input: { id: string; in: string[] }) => {
    const ctx = given.as();
    const { id: _id, in: list } = input;
    const skill = (await ctx.db.collection<SkillDoc>("skill").findOne({ _id }))!;
    await free(ctx, list, skill.name, _id);
    await ctx.transaction(async (tx) => {
      await tx.db.collection("skill").updateOne({ _id }, { $set: { in: list } });
      await tx.db.collection<Doc>("skillFile").updateMany({ skill: _id }, {
        $set: { in: placeOf("skill", { _id, in: list }) },
      });
    });
    return {};
  },
});
