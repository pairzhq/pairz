/**
 * The skills feature's contract: what features built on it may import: the
 * shape of a skill an app declares (the `skills` resource), of one a space
 * keeps (`skill`, and its text, `skillFile`), and of a skill as front ends
 * list it; reading a SKILL.md (`parseSkillMd`) and writing one (`formatSkillMd`), or reading any Markdown file with a
 * front matter (`frontMatter`); what a skill may be (`skillProblems`, `skillPathProblem`,
 * `skillNameFrom`), for a feature that makes them; and the example skill it ships (`planning`). The
 * rest is reached by name: its queries (`skill.list`, `skill.read`), its Actions
 * (`skill.create`, `skill.update`, `skill.delete`) and the tool agents read
 * skills with (`read_skill`).
 */
export type { SkillDoc } from "./collections/skill.ts";
export type { SkillFile } from "./collections/skillFile.ts";
export type { Shown as ShownSkill, Skill } from "./lib/skills.ts";
export { formatSkillMd, frontMatter, parseSkillMd, type SkillMd } from "./lib/skill-md.ts";
export {
  LIMITS as SKILL_LIMITS,
  nameOf as skillNameFrom,
  pathProblem as skillPathProblem,
  problems as skillProblems,
} from "./lib/check.ts";
/** An example skill, opt-in: planning work so others can act on it (`skills: { planning }`). */
export { planning } from "./lib/planning.ts";
