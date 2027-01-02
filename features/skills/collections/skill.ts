/**
 * Skills people make, each seen by the spaces on its list (`in`, seen.ts of
 * the spaces feature: one, several, or all of them): its name (what agents call it by),
 * when it's for, and the files it has besides its instructions (each path
 * and size); the instructions and files themselves are `skillFile`
 * documents, read only when wanted. Who manages every space on its list makes,
 * changes and deletes it (the access feature's rules); everyone there, and
 * their agents, use it. One all spaces see is its owners' and admins' to
 * change. Its queries, for front ends:
 *
 * - `list`: the skills where the asker is (`{ in }`: a space, a chat's place, or
 *   `*`, all they see): the app's, then those people made, each by name and said the same
 *   way (`Shown`);
 * - `read`: one of them (`{ skill, file? }`), with its instructions, or a
 *   file of it;
 * - `files`: the text of each of its other files (`{ skill }`), to change them.
 */
import { defineCollection, people, type ReadContext } from "../../../runtime/mod.ts";
import { appSkills, BY_NAME, type Shown, shownApp, shownMade } from "../lib/skills.ts";
import { SKILL_MD } from "../lib/check.ts";
import { ALL, listOf, seenIn, usedIn } from "../../spaces/contract.ts";
import type { SkillFile } from "./skillFile.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface SkillFields {
  // Who sees it: spaces, or all of them (`*`).
  in: string[];
  // What agents call it by: `weekly-report`.
  name: string;
  // When it's for: what agents see beside its name, to decide whether to read it.
  description: string;
  // How long its instructions are.
  /** @integer */
  size: number;
  // Its other files: each one's path and length.
  files: {
    path: string;
    /** @integer */
    size: number;
    [field: string]: unknown;
  }[];
  // Who made it: `person:ana`.
  by?: string;
  at: string;
  updated?: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export type SkillDoc = SkillFields & { _id: string };

/** A skill's text, the app's or one people made: its instructions, or one of its files. */
async function textOf(ctx: ReadContext, skill: Shown, file: string): Promise<string | undefined> {
  if (skill.source === "app") {
    const declared = appSkills(ctx)[skill.name];
    return file === SKILL_MD ? declared?.instructions : declared?.files?.[file];
  }
  const found = await ctx.db.collection<SkillFile>("skillFile").findOne({
    _id: `${skill._id}:${file}`,
  });
  return found?.text;
}

export default defineCollection<SkillFields>({
  indexes: [["in", "name"], { fields: ["at"], where: { "in.1": { $exists: true } } }],
  queries: {
    list: {
      description: "The skills where the asker is: the app's, then those people made",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (skills, given = {}, ctx) => {
        const params = given as { in?: string };
        const made = params.in
          ? await skills.find(
            params.in === ALL ? { in: seenIn(ALL) } : usedIn(await listOf(params.in, ctx)),
            BY_NAME,
          )
          : [];
        const app = Object.entries(appSkills(ctx)).map(([name, s]) => shownApp(name, s))
          .sort((a, b) => a.name.localeCompare(b.name));
        return [...app, ...made.map((doc) => shownMade(doc as SkillDoc))];
      },
    },
    read: {
      description: "One skill, with its instructions, or one of its files",
      allow: people,
      run: async (skills, given, ctx) => {
        const params = given as { skill: string; file?: string };
        const app = params.skill.startsWith("app:")
          ? appSkills(ctx)[params.skill.slice(4)]
          : undefined;
        const shown = app
          ? shownApp(params.skill.slice(4), app)
          : await skills.findOne({ _id: params.skill }).then((doc) =>
            doc ? shownMade(doc as SkillDoc) : undefined
          );
        if (!shown) return null;
        const file = params.file ?? SKILL_MD;
        const text = await textOf(ctx, shown, file);
        return text === undefined ? { skill: shown, file, missing: true } : {
          skill: shown,
          file,
          text,
        };
      },
    },
    files: {
      description: "The text of each of a skill's other files, to change them",
      allow: people,
      run: async (skills, given, ctx) => {
        const params = given as { skill: string };
        if (params.skill.startsWith("app:")) {
          const declared = appSkills(ctx)[params.skill.slice(4)];
          return Object.entries(declared?.files ?? {}).map(([path, text]) => ({ path, text }))
            .sort((a, b) => a.path.localeCompare(b.path));
        }
        if (!await skills.findOne({ _id: params.skill })) return [];
        const texts = await ctx.db.collection<SkillFile>("skillFile").find({ skill: params.skill });
        return texts.filter((f) => f.path !== SKILL_MD).map((f) => ({ path: f.path, text: f.text }))
          .sort((a, b) => a.path.localeCompare(b.path));
      },
    },
  },
});
