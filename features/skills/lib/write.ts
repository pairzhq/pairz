/**
 * Writing a space's skill: its fields as the Actions take them, what's
 * refused (a name the app's skills or another of the space's have), and its
 * files as documents (its instructions as `SKILL.md`, then the others).
 */
import type { Context } from "../../../runtime/mod.ts";
import { invalid } from "../../../runtime/mod.ts";
import { ORG } from "../../spaces/contract.ts";
import type { SkillDoc } from "../collections/skill.ts";
import { SKILL_MD } from "./check.ts";
import { appSkills } from "./skills.ts";

// A skill's other file, as `skill.create` and `skill.update` take it. Their inputs' limits are
// `LIMITS`, written out: a schema from a type takes numbers, not names. Its comments are `//`: a
// doc comment would be a description its schema never had.
export type FileInput = {
  /**
   * @minLength 1
   * @maxLength 200
   */
  path: string;
  /** @maxLength 500000 */
  text: string;
};

export { invalid };

/** Who may change a space's skills, said when someone else tries. */
export const managersOnly = () =>
  Object.assign(new Error("Only those who manage this space make and change its skills."), {
    code: "forbidden",
  });

/** A refusal by the rules (a space the person doesn't manage), said in words. */
export const said = (error: unknown): never => {
  if ((error as { code?: string }).code === "forbidden") throw managersOnly();
  throw error;
};

/**
 * Throws unless `name` is free in `space`: no skill of the app's, nor another
 * of the space's or the org's; for one of the org's (`*`), of any space's.
 */
export async function free(ctx: Context, space: string, name: string, self?: string) {
  if (appSkills(ctx)[name]) {
    throw invalid(`"${name}" is the name of one of the app's skills: pick another.`);
  }
  const where = space === ORG ? {} : { in: { $in: [space, ORG] } };
  const others = { name, ...where, ...(self ? { _id: { $ne: self } } : {}) };
  const taken = await ctx.db.collection<SkillDoc>("skill").findOne(others);
  if (!taken) return;
  throw invalid(
    taken.in === space
      ? `There's already a skill called "${name}" here.`
      : taken.in === ORG
      ? `"${name}" is the name of one of the org's skills: pick another.`
      : `A space has a skill called "${name}" already: pick another.`,
  );
}

/** A skill's file, as a document. */
export const fileDoc = (skill: string, space: string, path: string, text: string) => ({
  _id: `${skill}:${path}`,
  skill,
  in: space,
  path,
  text,
});

/** The other files' paths and lengths, as the skill lists them. */
export const listed = (files: { path: string; text: string }[]) =>
  files.map((f) => ({ path: f.path, size: f.text.length }))
    .sort((a, b) => a.path.localeCompare(b.path));

export { SKILL_MD };
