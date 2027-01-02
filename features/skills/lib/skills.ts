/**
 * Skills as agents and front ends know them: the app's (its `skills`
 * resource) and those people made (the `skill` collection: a space's, and the
 * org's own, for every space), each said the same way (`Shown`), and which of
 * them an agent has where a conversation is: the app's, the org's and its
 * space's, by name, those its definition names (`skills`), or all. The app's
 * win a name both have, and then the space's.
 */
import type { Context, Resources, ViewContext } from "../../../runtime/mod.ts";
import { agentsOf, placeIn, type Thread } from "../../chat/contract.ts";
import { ORG } from "../../spaces/contract.ts";
import type { SkillDoc } from "../collections/skill.ts";

/** A `skills` resource: know-how an agent reads only when it needs it. */
export type Skill = {
  /** When it's for: what agents see beside its name, to decide whether to read it. */
  description: string;
  /** What to do, in Markdown: what reading it gives them. */
  instructions: string;
  /** Files it may read besides, by path: references, templates, scripts. */
  files?: Record<string, string>;
};

/** A skill, the app's or a space's, as agents are told of it and front ends list it. */
export type Shown = {
  /** A space's skill's id; the app's are `app:<name>`. */
  _id: string;
  name: string;
  description: string;
  /** Declared in code (`app`), made for every space (`org`), or in one. */
  source: "app" | "org" | "space";
  in?: string;
  /** How long its instructions are. */
  size: number;
  /** Its other files: each one's path and length. */
  files: { path: string; size: number }[];
  by?: string;
  at?: string;
  updated?: string;
};

/** The app's skills: its `skills` resource. */
export const appSkills = (ctx: { resources: Resources }): Record<string, Skill> =>
  Object.fromEntries(
    Object.entries((ctx.resources.skills ?? {}) as Record<string, Skill | null>)
      .filter((entry): entry is [string, Skill] => !!entry[1]),
  );

export const shownApp = (name: string, skill: Skill): Shown => ({
  _id: `app:${name}`,
  name,
  description: skill.description,
  source: "app",
  size: skill.instructions.length,
  files: Object.entries(skill.files ?? {}).map(([path, text]) => ({ path, size: text.length }))
    .sort((a, b) => a.path.localeCompare(b.path)),
});

export const shownSpace = (doc: SkillDoc): Shown => ({
  _id: doc._id,
  name: doc.name,
  description: doc.description,
  source: doc.in === ORG ? "org" : "space",
  ...(doc.in ? { in: doc.in } : {}),
  size: doc.size,
  files: doc.files,
  ...(doc.by ? { by: doc.by } : {}),
  at: doc.at,
  ...(doc.updated ? { updated: doc.updated } : {}),
});

/** The skills `agent` may use: those its definition names (`skills`), or all of them. */
const allowedFor = (ctx: { resources: Resources }, agent: string): string[] | undefined =>
  (agentsOf(ctx)[agent] as { skills?: string[] } | undefined)?.skills;

/** The app's skills and those `made` where it is, by name, as `agent` may use them. */
function merged(
  ctx: { resources: Resources },
  agent: string,
  made: SkillDoc[],
): Shown[] {
  const allowed = allowedFor(ctx, agent);
  const app = Object.entries(appSkills(ctx)).map(([name, s]) => shownApp(name, s));
  const own = new Set(made.filter((doc) => doc.in !== ORG).map((doc) => doc.name));
  const taken = new Set(app.map((s) => s.name));
  const kept = made.filter((doc) => !taken.has(doc.name) && (doc.in !== ORG || !own.has(doc.name)));
  return [...app, ...kept.map(shownSpace)]
    .filter((s) => !allowed || allowed.includes(s.name))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** How a space's skills are read, and the org's: the same wherever it's asked, so a render asks once. */
export const keptFor = (space: string) =>
  [{ in: { $in: [...new Set([ORG, space])] } }, { sort: { name: 1 as const } }] as const;

/**
 * The skills `agent` has in `thread`, inside a View (its prompt): undefined
 * while it reads. Without a space, only the app's: it reads nothing.
 */
export function skillsShown(
  ctx: ViewContext,
  agent: string,
  thread: Pick<Thread, "_id" | "in">,
): Shown[] | undefined {
  if (!thread.in) return merged(ctx, agent, []);
  const read = ctx.db.collection<SkillDoc>("skill").find(...keptFor(placeIn(thread)!));
  return read.value ? merged(ctx, agent, read.value) : undefined;
}

/** The skills `agent` has where a tool runs (`ctx.in`, its conversation's space). */
export async function skillsFor(ctx: Context, agent: string): Promise<Shown[]> {
  const space = ctx.in ? await ctx.db.collection<SkillDoc>("skill").find(...keptFor(ctx.in)) : [];
  return merged(ctx, agent, space);
}
