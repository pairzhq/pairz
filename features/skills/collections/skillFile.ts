/**
 * What a skill people made says: its instructions (`SKILL.md`) and each of
 * its other files, one document each (`<skill>:<path>`), part of the skill and
 * seen with it, so agents read one only when they need it.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface SkillFileFields {
  // The skill it belongs to.
  skill: string;
  // The skill's place: the space that sees it, or itself, when several do.
  in: string;
  // Where it is in the skill: `SKILL.md` for its instructions, `templates/plan.md`.
  path: string;
  text: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<SkillFileFields>({ indexes: [["skill"]] });

export type SkillFile = SkillFileFields & { _id: string };
