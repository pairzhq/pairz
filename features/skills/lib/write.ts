/**
 * Writing a skill: its fields as the Actions take them, what's refused (a
 * name the app's skills, or another that one of its spaces sees, have), and its
 * files as documents (its instructions as `SKILL.md`, then the others).
 */
import type { Context } from "../../../runtime/mod.ts";
import { invalid } from "../../../runtime/mod.ts";
import { ALL, only, PERSONAL, type Seen, shared } from "../../spaces/contract.ts";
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

/** Who may change a skill, said when someone else tries. */
export const managersOnly = () =>
  Object.assign(
    new Error(
      "Only those who manage every space that sees a skill make and change it: " +
        "the org's owners and admins, for one all spaces see.",
    ),
    { code: "forbidden" },
  );

/** A refusal by the rules (a space the person doesn't manage), said in words. */
export const said = (error: unknown): never => {
  if ((error as { code?: string }).code === "forbidden") throw managersOnly();
  throw error;
};

/** Throws unless `name` is free where `list` says: the app has no skill by it, nor has a space there. */
export async function free(ctx: Context, list: Seen, name: string, self?: string) {
  if (appSkills(ctx)[name]) {
    throw invalid(`"${name}" is the name of one of the app's skills: pick another.`);
  }
  // Read as the system: what its maker can't see is taken all the same.
  const { db } = ctx.as();
  const others = await db.collection<SkillDoc>("skill").find({
    name,
    ...(self ? { _id: { $ne: self } } : {}),
  });
  const taken = others.map((one) => shared(list, one.in)).find((both) => both.length);
  if (!taken) return;
  if (taken.includes(ALL)) {
    throw invalid(`All spaces have a skill called "${name}" already: pick another name.`);
  }
  const found = taken[0] === only(list)
    ? []
    : await db.collection<{ name: string; kind: string }>("space").find({ _id: { $in: taken } });
  const named = new Set(found.map((one) => one.kind === PERSONAL ? "a Personal space" : one.name));
  const where = named.size ? `in ${[...named].sort().join(", ")}` : "here";
  throw invalid(`There's already a skill called "${name}" ${where}: pick another name.`);
}

/** A skill's file, as a document: part of it, where it is (`place`). */
export const fileDoc = (skill: string, place: string, path: string, text: string) => ({
  _id: `${skill}:${path}`,
  skill,
  in: place,
  path,
  text,
});

/** The other files' paths and lengths, as the skill lists them. */
export const listed = (files: { path: string; text: string }[]) =>
  files.map((f) => ({ path: f.path, size: f.text.length }))
    .sort((a, b) => a.path.localeCompare(b.path));

export { SKILL_MD };
