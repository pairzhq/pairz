/**
 * Skills (`skill.create`), kept in the space for the agents there. A name
 * the space or the app has already is given a number (`triage-2`), and
 * `{{skill.triage}}` says which one it got.
 */
import type { Context } from "pairz";
import type { Skill } from "pairz/features/skills/contract";
import { filled } from "../names.ts";
import { madeSince, type Part, type PartKind, type Place } from "./kind.ts";

type Its = Part & { said: Skill };
type Kept = { name: string; description: string };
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

const nameOf = async (ctx: Context, id: string) =>
  (await ctx.db.collection<Kept>("skill").findOne({ _id: id }))?.name;

export const skills: PartKind<Its> = {
  kind: "skills",
  on: (app) => !!app.actions["skill.create"],
  parts: ({ manifest, skills }) =>
    (manifest.skills ?? []).flatMap((key) =>
      Object.hasOwn(skills, key)
        ? [{ key, title: key, at: `skills/${key}/SKILL.md`, said: skills[key] }]
        : []
    ),
  action: "skill.create",
  input: (part, place) => ({ ...input(part, place), in: place.space }),
  holds: ({ said }) => said,
  async create(ctx, part, place, tried) {
    const here = await ctx.db.collection("skill").query<Kept[]>("list", { in: place.space });
    for (let n = 1;; n++) {
      const name = n === 1 ? part.key : `${part.key}-${n}`;
      const made = tried && await madeSince(ctx, "skill", place, name, tried);
      if (made) return { id: made };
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
  update: (ctx, id, part, place) => {
    // The name it got stays its name.
    const { name: _, ...its } = input(part, place);
    return ctx.call("skill.update", { ...its, skill: id });
  },
  remove: (ctx, id) => ctx.call("skill.delete", { skill: id }),
};
