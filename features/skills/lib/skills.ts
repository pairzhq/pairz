/**
 * Skills as agents and front ends know them: the app's (its `skills`
 * resource) and those people made (the `skill` collection), each said the
 * same way (`Shown`), and which of them an agent has where a conversation is:
 * the app's, and those every space that sees the conversation does, by name,
 * those its definition names (`skills`), or all. The app's win a name both
 * have.
 */
import type { Context, Resources, ViewContext } from "../../../runtime/mod.ts";
import { agentsOf } from "../../chat/contract.ts";
import { ALL, listOf, type Seen, usedIn } from "../../spaces/contract.ts";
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

/** A skill, the app's or one people made, as agents are told of it and front ends list it. */
export type Shown = {
  /** Its id; the app's are `app:<name>`. */
  _id: string;
  name: string;
  description: string;
  /** Declared in code (`app`), seen by all spaces (`org`), or by some. */
  source: "app" | "org" | "space";
  /** Who sees one people made. */
  in?: Seen;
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

export const shownMade = (doc: SkillDoc): Shown => ({
  _id: doc._id,
  name: doc.name,
  description: doc.description,
  source: doc.in.includes(ALL) ? "org" : "space",
  in: doc.in,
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
  const taken = new Set(app.map((s) => s.name));
  return [...app, ...made.filter((doc) => !taken.has(doc.name)).map(shownMade)]
    .filter((s) => !allowed || allowed.includes(s.name))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** How those people made are read: by name. */
export const BY_NAME = { sort: { name: 1 } } as const;

/** Who sees what's at a place, inside a View: a thread of a shared channel says the channel. */
function seeing(ctx: ViewContext, at: Seen): Seen | undefined {
  const [channel] = at.length === 1 && at[0].startsWith("thread:") ? [at[0].slice(7)] : [];
  if (channel === undefined) return at;
  const found = ctx.db.collection<{ in: Seen }>("thread").find({ _id: channel });
  return found.value && (found.value[0]?.in ?? []);
}

/**
 * The skills `agent` has in `thread`, inside a View (its prompt): undefined
 * while it reads. Without a space, only the app's: it reads nothing.
 */
export function skillsShown(
  ctx: ViewContext,
  agent: string,
  thread: { in?: string | Seen },
): Shown[] | undefined {
  if (!thread.in) return merged(ctx, agent, []);
  const list = seeing(ctx, [thread.in].flat());
  const made = list && ctx.db.collection<SkillDoc>("skill").find(usedIn(list), BY_NAME).value;
  return made && merged(ctx, agent, made);
}

/** The skills `agent` has where a tool runs (`ctx.in`, its conversation's place). */
export async function skillsFor(ctx: Context, agent: string): Promise<Shown[]> {
  const list = ctx.in ? await listOf(ctx.in, ctx) : [];
  const made = ctx.db.collection<SkillDoc>("skill");
  return merged(ctx, agent, list.length ? await made.find(usedIn(list), BY_NAME) : []);
}
