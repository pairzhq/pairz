/**
 * A plugin, read from its folder's files into plain data: `plugin.json`,
 * its skills (`skills/<name>/SKILL.md` and the files beside it) and its
 * agents (`agents/<name>.md`, a front matter, then its instructions). Pure:
 * where the files come from (a disk: ./folder.ts; a bucket, a request) is
 * whoever reads them's business. Reading never refuses: what can't be read
 * is a problem, kept with the rest for `check` to say together.
 */
import { frontMatter, parseSkillMd, type Skill } from "pairz/features/skills/contract";
import type { Manifest } from "./manifest.ts";

/** Something wrong with a plugin: where (`plugin.json: prices[0].on`), and what, in words. */
export type Problem = { at: string; message: string };

/** An agent as its file says it. */
export type PluginAgent = {
  /** What it's shown as; what it's called by is made from it. */
  name: string;
  description?: string;
  instructions: string;
  /** Tools of the app's, by name. */
  tools?: string[];
  icon?: string;
  /** A model of its own, or the app's agent whose model it takes. */
  model?: string;
  effort?: string;
  like?: string;
  /** Of a plugin from outside: its integrations, by the plugin's names, and no others. */
  integrations?: string[];
};

/** A plugin's folder, read: what an app offers in its `plugins` resource. */
export type Plugin = {
  manifest: Manifest;
  /** By their folders' names. */
  skills: Record<string, Skill>;
  /** By their files' names. */
  agents: Record<string, PluginAgent>;
  /** Every file it was read from, by path: what an exact version is told by. */
  files: Record<string, string>;
  /** What couldn't be read. */
  problems?: Problem[];
  /**
   * It was brought from outside (./outside/): its agents are held to less
   * (chat's `Agent.outside`), and it has no prices, workflows or routines.
   */
  outside?: true;
};

const AGENT = ["name", "description", "tools", "icon", "model", "effort", "like"];

/** A list in a front matter, however it's written: `a, b`, `[a, b]` or lines of `- a`. */
const listed = (text: string): string[] =>
  text.trim().replace(/^\[([\s\S]*)\]$/, "$1").split(/,|(?:^|\s)-\s+/)
    .map((one) => one.trim().replace(/^(["'])(.*)\1$/, "$2")).filter(Boolean);

function agentOf(path: string, text: string, problems: Problem[]): PluginAgent {
  const { fields, body } = frontMatter(text);
  for (const field of Object.keys(fields).filter((f) => !AGENT.includes(f))) {
    problems.push({ at: path, message: `"${field}" isn't something an agent has` });
  }
  if (!fields.name) problems.push({ at: path, message: "it needs a name, in its front matter" });
  if (!body) problems.push({ at: path, message: "it needs instructions, under its front matter" });
  const { name = "", tools, ...rest } = fields;
  return {
    name,
    instructions: body,
    ...Object.fromEntries(
      Object.entries(rest).filter(([field, value]) => AGENT.includes(field) && value),
    ),
    ...(tools ? { tools: listed(tools) } : {}),
  };
}

/** How deep `plugin.json` may go: a filter in a filter, a formula in a formula. */
const DEEPEST = 20;

/** Whether a value goes deeper than that: what reads it goes down it, and mustn't run out of stack. */
function deep(value: unknown): boolean {
  let level = [value];
  for (let at = 0; level.length; at++) {
    if (at > DEEPEST) return true;
    level = level.flatMap((one) => one && typeof one === "object" ? Object.values(one) : []);
  }
  return false;
}

function manifestOf(text: string | undefined, problems: Problem[]): Manifest {
  const at = "plugin.json";
  if (text === undefined) {
    problems.push({ at, message: "the file is missing" });
    return {} as Manifest;
  }
  try {
    const said = JSON.parse(text);
    if (!said || typeof said !== "object" || Array.isArray(said)) {
      problems.push({ at, message: "it holds one object" });
    } else if (deep(said)) {
      problems.push({ at, message: `it's nested more than ${DEEPEST} deep` });
    } else return said;
  } catch (error) {
    problems.push({ at, message: `it isn't JSON: ${(error as Error).message}` });
  }
  return {} as Manifest;
}

/** A plugin from its folder's files, by path (`skills/triage/SKILL.md`), each its text. */
export function pluginOf(files: Record<string, string>): Plugin {
  const problems: Problem[] = [];
  // By names anyone may have written, so never on an object that has some already (`constructor`).
  const skills = new Map<string, Skill>();
  const agents = new Map<string, PluginAgent>();
  const beside = new Map<string, Record<string, string>>();
  for (const [path, text] of Object.entries(files)) {
    const agent = /^agents\/([^/]+)\.md$/.exec(path)?.[1];
    const [, skill, file] = /^skills\/([^/]+)\/(.+)$/.exec(path) ?? [];
    if (agent) agents.set(agent, agentOf(path, text, problems));
    else if (skill && file === "SKILL.md") {
      const { name, description = "", instructions } = parseSkillMd(text);
      if (name && name !== skill) {
        problems.push({ at: path, message: `it's named "${name}", and its folder "${skill}"` });
      }
      skills.set(skill, { description, instructions });
    } else if (skill) beside.set(skill, { ...beside.get(skill), [file]: text });
    else if (/^(agents|skills)\//.test(path)) {
      problems.push({
        at: path,
        message: "it's no agent (agents/<name>.md) nor a skill's (skills/<name>/SKILL.md)",
      });
    }
  }
  for (const [name, files] of beside) {
    const skill = skills.get(name);
    if (skill) skills.set(name, { ...skill, files });
  }
  return {
    manifest: manifestOf(files["plugin.json"], problems),
    skills: Object.fromEntries(skills),
    agents: Object.fromEntries(agents),
    files,
    ...(problems.length ? { problems } : {}),
  };
}
