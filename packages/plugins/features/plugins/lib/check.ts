/**
 * What's wrong with a plugin, all of it together: fields the format doesn't
 * have, files that are missing, tools, agents and events the app doesn't
 * have, columns and fields its workflows don't, names nobody answers to, prices
 * that can't work, and parts of a kind this app can't make. Pure, on plain
 * data: a plugin's maker runs it in a test against the app
 * (`check(plugin, appOf(runtime.describe()))`), and an install runs it
 * before anything is made.
 */
import type { App } from "./app.ts";
import { KINDS } from "./kinds.ts";
import type { Place } from "./kinds/kind.ts";
import { MANIFEST, type Manifest } from "./manifest.ts";
import { isName, named, type Names, namesIn, NONE, texts } from "./names.ts";
import { keyFrom } from "./ids.ts";
import type { Plugin, Problem } from "./plugin.ts";
import { NO_FIELD, type Unfit, unfit } from "./unfit.ts";

const LISTS = [
  "skills",
  "agents",
  "uses",
  "integrations",
  "workflows",
  "routines",
  "prices",
] as const;

/** What the format called something up to rc.134, and what to write now. */
const WAS: Record<string, string> = {
  ".boards":
    "it's called `workflows` now: `{{workflow.<key>}}` is one's id, and `doc.workflow` a card's",
};

/**
 * The manifest without what can't be read on, which is told already: a list
 * that isn't one, an item that lacks what makes it one. And where a list's
 * items were (`was`), for what's told of those left.
 */
function readable(manifest: Manifest, shape: Unfit[]) {
  const broken = shape.filter((p) => p.odd).map((p) => `${p.at}.`.replaceAll("[", ".["));
  const was: Record<string, number[]> = {};
  const lists = LISTS.map((list) => {
    const said: unknown = manifest[list];
    const items = Array.isArray(said) ? said : [];
    was[list] = [...items.keys()].filter((i) =>
      !broken.some((at) => at.startsWith(`.${list}.[${i}].`))
    );
    return [list, was[list].map((i) => items[i])];
  });
  return { manifest: { ...manifest, ...Object.fromEntries(lists) } as Manifest, was };
}

/** Names that stand for the plugin's parts while there are none: each, itself. */
function standing({ skills, agents, uses, workflows, routines }: Manifest): Names {
  const each = (names: string[] = []) => Object.fromEntries(names.map((name) => [name, name]));
  return {
    skill: each(skills),
    agent: each([...agents ?? [], ...uses ?? []]),
    workflow: each(workflows?.map((b) => b.key)),
    routine: each(routines?.map((r) => r.key ?? keyFrom(r.name))),
    agents: agents ?? [],
  };
}

/** The files the manifest names and those there are: each has to be both. */
function files({ skills, agents }: Manifest, plugin: Plugin, tell: (p: Problem) => void) {
  const kinds = [
    ["skills", skills, plugin.skills, (name: string) => `skills/${name}/SKILL.md`],
    ["agents", agents, plugin.agents, (name: string) => `agents/${name}.md`],
  ] as const;
  for (const [list, said = [], there, at] of kinds) {
    for (const name of said.filter((one) => !Object.hasOwn(there, one))) {
      tell({ at: at(name), message: "the file is missing" });
    }
    for (const name of Object.keys(there).filter((one) => !said.includes(one))) {
      tell({ at: at(name), message: `plugin.json doesn't name it in ${list}` });
    }
  }
}

/** Every name in braces nobody answers to. In a Markdown file, braces that aren't a plugin's are its own. */
function braces(manifest: Manifest, plugin: Plugin, names: Names, tell: (p: Problem) => void) {
  const look = (at: string, value: unknown, others: boolean) => {
    for (const { at: inside, text } of texts(value)) {
      for (const name of namesIn(text)) {
        if (!isName(name) && !others) continue;
        if (named(names, name) === undefined) {
          tell({ at: `${at}${inside}`, message: `nothing in the plugin is called {{${name}}}` });
        }
      }
    }
  };
  look("plugin.json: ", manifest, true);
  for (const [path, text] of Object.entries(plugin.files)) {
    if (path !== "plugin.json") look(path, text, false);
  }
}

/** Everything wrong with a plugin for this app, each said once; none when it can be installed. */
export function check(plugin: Plugin, app: App): Problem[] {
  const problems: Problem[] = [...plugin.problems ?? []];
  const tell = (problem: Problem) => {
    const at = problem.at.replace(": .", ": ").replace(/: $/, "");
    if (!problems.some((p) => p.at === at && p.message === problem.message)) {
      problems.push({ at, message: problem.message });
    }
  };
  if (!Object.keys(plugin.manifest).length) return problems;
  const shape = unfit(MANIFEST, plugin.manifest);
  for (const { at, message } of shape) {
    tell({
      at: `plugin.json: ${at}`,
      message: message === NO_FIELD ? WAS[at] ?? message : message,
    });
  }

  const { manifest, was } = readable(plugin.manifest, shape);
  /** Where a part is said, in the manifest as it's written. */
  const where = (at: string) =>
    at.startsWith("plugin.json")
      ? at.replace(/(\w+)\[(\d+)\]/, (_, list, i) => `${list}[${was[list][i]}]`)
      : `${at}: `;
  // In one from outside, braces are always its own: nothing in it is called by them.
  const names = plugin.outside ? NONE : standing(manifest);
  files(manifest, plugin, tell);
  if (!plugin.outside) braces(plugin.manifest, plugin, names, tell);
  const { answers } = manifest;
  if (typeof answers === "string" && !Object.hasOwn(names.agent, answers)) {
    tell({
      at: "plugin.json: answers",
      message: `the plugin has no agent "${answers}": it's one of agents or uses`,
    });
  }

  const place: Place = {
    in: "space",
    list: ["space"],
    install: "install",
    at: "",
    plugin: { ...plugin, manifest },
    names,
    called: names,
    running: false,
    apps: [],
  };
  for (const kind of KINDS) {
    const parts = kind.parts(place.plugin);
    if (!parts.length) continue;
    if (!kind.on(app)) {
      tell({ at: `plugin.json: ${kind.kind}`, message: `this app can't install ${kind.kind} yet` });
    }
    const keys = new Set<string>();
    for (const part of parts) {
      const at = where(part.at);
      if (keys.has(part.key)) tell({ at, message: `two are called "${part.key}"` });
      // Its id is kept under it, and every object has one of these already.
      if (part.key in {}) tell({ at, message: `"${part.key}" can't be a name: pick another` });
      keys.add(part.key);
      kind.check?.(part, place, app, (inside, message) => tell({ at: `${at}${inside}`, message }));
      const takes = kind.action && app.actions[kind.action]?.input;
      if (!takes || !kind.input) continue;
      for (const { at: inside, message } of unfit(takes, kind.input(part, place))) {
        tell({
          at: `${at}${inside}`,
          message: message === NO_FIELD ? `this app's ${kind.kind} don't take it yet` : message,
        });
      }
    }
  }
  return problems;
}

/** Problems as people read them, a line each. */
export const problemsSaid = (problems: Problem[]): string =>
  problems.map(({ at, message }) => `- ${at}: ${message}`).join("\n");
