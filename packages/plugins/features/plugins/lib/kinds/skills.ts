/**
 * Skills (`skill.create`), kept in the space for the agents there; those of
 * a plugin of the whole org's, once, for every space's. A name
 * the space or the app has already is given a number (`triage-2`), and
 * `{{skill.triage}}` says which one it got.
 */
import type { Context } from "pairz";
import { type Skill, skillPathProblem } from "pairz/features/skills/contract";
import { ORG } from "pairz/features/spaces/contract";
import { filled } from "../names.ts";
import { type Attempt, madeBy, type Part, type PartKind, type Place } from "./kind.ts";

type Its = Part & { said: Skill };
type Kept = { _id: string; name: string; description: string };
type File = { path: string; text: string };

const input = ({ key, said }: Its, { names }: Place) => ({
  name: key,
  description: filled(said.description, names),
  instructions: filled(said.instructions, names),
  files: Object.entries(said.files ?? {}).map(([path, text]) => ({
    path,
    text: filled(text, names),
  })),
});

/** One a stopped attempt made, called what it asked for or that with a number. */
const stray = async (ctx: Context, space: string, { by, at, as }: Attempt) =>
  (await ctx.db.collection<Kept>("skill").find({ in: space, ...madeBy(by), at: { $gte: at } }))
    .find(({ name }) => name.replace(/-\d+$/, "") === as.replace(/-\d+$/, ""))?._id;

const nameOf = async (ctx: Context, id: string) =>
  (await ctx.db.collection<Kept>("skill").findOne({ _id: id }))?.name;

export const skills: PartKind<Its> = {
  kind: "skills",
  org: true,
  on: (app) => !!app.actions["skill.create"],
  parts: ({ manifest, skills }) =>
    (manifest.skills ?? []).flatMap((key) =>
      Object.hasOwn(skills, key)
        ? [{ key, title: key, at: `skills/${key}/SKILL.md`, said: skills[key] }]
        : []
    ),
  action: "skill.create",
  input: (part, place) => ({ ...input(part, place), in: place.space }),
  check({ said }, _place, _app, tell) {
    for (const path of Object.keys(said.files ?? {})) {
      const wrong = skillPathProblem(path);
      if (wrong) tell("files", wrong.replace(/\.$/, ""));
    }
  },
  authored: true,
  stray: (ctx, { space }, tried) => stray(ctx, space, tried),
  async create(ctx, part, place, tried) {
    const made = tried && await stray(ctx, place.space, tried);
    if (made) return { id: made };
    const here = await ctx.db.collection("skill").query<Kept[]>("list", { in: place.space });
    // The org's is read everywhere, so its name is no space's either.
    if (place.space === ORG) here.push(...await ctx.db.collection<Kept>("skill").find({}));
    for (let n = 1;; n++) {
      const name = n === 1 ? part.key : `${part.key}-${n}`;
      if (here.some((one) => one.name === name)) continue;
      const given = { ...input(part, place), in: place.space, name };
      return { id: (await ctx.call<{ skill: string }>("skill.create", given)).skill };
    }
  },
  called: async (ctx, id) => await nameOf(ctx, id) ?? id,
  async read(ctx, id) {
    const doc = await ctx.db.collection<Kept>("skill").findOne({ _id: id });
    const files = await ctx.db.collection<File>("skillFile").find({ skill: id }, {
      sort: { path: 1 },
    });
    return doc
      ? {
        name: doc.name,
        description: doc.description,
        files: Object.fromEntries(files.map((file) => [file.path, file.text])),
      }
      : undefined;
  },
  // The name it got stays its name.
  would: (part, place) => {
    const { description, instructions, files } = input(part, place);
    return {
      description,
      files: Object.fromEntries([
        ["SKILL.md", instructions],
        ...files.map(({ path, text }) => [path, text]),
      ]),
    };
  },
  update: (ctx, id, part, place) => {
    const { name: _, ...its } = input(part, place);
    return ctx.call("skill.update", { ...its, skill: id });
  },
  remove: (ctx, id) => ctx.call("skill.delete", { skill: id }),
};
