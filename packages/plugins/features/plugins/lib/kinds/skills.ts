/**
 * Skills (`skill.create`), for the agents of the spaces the install is for. A
 * name one of those spaces or the app has already is given a number
 * (`triage-2`), and `{{skill.triage}}` says which one it got.
 */
import type { Context } from "pairz";
import { type Skill, skillPathProblem } from "pairz/features/skills/contract";
import { type Seen, shared } from "pairz/features/spaces/contract";
import { filled } from "../names.ts";
import type { Part, PartKind, Place } from "./kind.ts";

type Its = Part & { said: Skill };
type Kept = { _id: string; in: Seen; name: string; description: string };
type File = { path: string; text: string };

const input = ({ key, said }: Its, { called }: Place) => ({
  name: key,
  description: filled(said.description, called),
  instructions: filled(said.instructions, called),
  files: Object.entries(said.files ?? {}).map(([path, text]) => ({
    path,
    text: filled(text, called),
  })),
});

const nameOf = async (ctx: Context, id: string) =>
  (await ctx.db.collection<Kept>("skill").findOne({ _id: id }))?.name;

export const skills: PartKind<Its> = {
  kind: "skills",
  of: "skill",
  on: (app) => !!app.actions["skill.create"],
  parts: ({ manifest, skills }) =>
    (manifest.skills ?? []).flatMap((key) =>
      Object.hasOwn(skills, key)
        ? [{ key, title: key, at: `skills/${key}/SKILL.md`, said: skills[key] }]
        : []
    ),
  action: "skill.create",
  input: (part, place) => ({ ...input(part, place), in: place.in }),
  check({ said }, _place, _app, tell) {
    for (const path of Object.keys(said.files ?? {})) {
      const wrong = skillPathProblem(path);
      if (wrong) tell("files", wrong.replace(/\.$/, ""));
    }
  },
  authored: true,
  async create(ctx, part, place) {
    // The app's, and those any space of it has.
    const here = [
      ...await ctx.db.collection("skill").query<Pick<Kept, "name">[]>("list", { in: place.in }),
      ...(await ctx.as().db.collection<Kept>("skill").find({}, { projection: { name: 1, in: 1 } }))
        .filter((one) => shared(one.in, place.list).length),
    ];
    for (let n = 1;; n++) {
      const name = n === 1 ? part.key : `${part.key}-${n}`;
      if (here.some((one) => one.name === name)) continue;
      const given = { ...input(part, place), in: place.in, name };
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
