/**
 * A folder from outside turned into a plugin's own (../plugin.ts), as data:
 * plugins written for Claude Code (`.claude-plugin/plugin.json`) and for
 * Codex (`.codex-plugin/plugin.json`, `.agents/skills/`), and a skill's
 * folder by itself. No network, and nothing of it runs: skills and commands
 * become skills, agents become agents without the tools and the model of the
 * app they were written for, servers with a web address become integrations
 * (./servers.ts), and all the rest is left out, each with why (./left.ts).
 *
 * What it writes is only ever those: whatever the folder says of prices,
 * boards, routines or tools of this app isn't read, so it can't be asked for.
 */
import { failure } from "pairz";
import {
  formatSkillMd,
  frontMatter,
  parseSkillMd,
  SKILL_LIMITS,
  skillNameFrom,
  skillPathProblem,
  skillProblems,
} from "pairz/features/skills/contract";
import type { IntegrationSaid } from "../manifest.ts";
import { inside, LIMITS, type OutsideFolder, several } from "./folder.ts";
import { plainWords, storable } from "./hidden.ts";
import { type Left, whyNothing } from "./left.ts";
import { integrationOf, type ServerSaid } from "./servers.ts";

/** A plugin made from a folder: the files of ours it is, and what a person is told of it. */
export type Turned = {
  /** Its files as a plugin's (`pluginOf`), but for the name and version, which its source says. */
  files: Record<string, string>;
  manifest: {
    /** What the folder calls it, as a name; ./source.ts makes it one no other source has. */
    name: string;
    /** As the folder says it, if it does. */
    version?: string;
    title: string;
    description?: string;
    maker?: string;
    skills: string[];
    agents: string[];
    integrations: IntegrationSaid[];
  };
  /** What its license is, as its files say it; none, nothing says. */
  license?: string;
  left: Left[];
  /** Files of its skills that are programs: agents read them, and nothing runs them. */
  scripts: string[];
};

type Json = Record<string, unknown>;

const object = (value: unknown): Json | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Json : undefined;

const parsed = (text: string | undefined): unknown => {
  try {
    return text === undefined ? undefined : JSON.parse(text.replace(/^\ufeff/, ""));
  } catch {
    return undefined;
  }
};

const MANIFESTS = [".claude-plugin/plugin.json", ".codex-plugin/plugin.json", "plugin.json"];
/** Where skills are looked for, each in a folder of its own. */
const SKILLS = ["skills", ".agents/skills", ".claude/skills"];
/** How many files are asked for at the same time. */
const AT_ONCE = 8;
const NOT_TEXT =
  /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|svgz|heic|mp[34]|m4a|wav|ogg|webm|mov|pdf|zip|gz|tgz|bz2|xz|7z|rar|jar|wasm|exe|dll|so|dylib|woff2?|ttf|otf|eot|docx?|xlsx?|pptx?|sqlite|db|mcpb|dxt|pyc|class)$/i;
const SCRIPT = /\.(py|sh|bash|zsh|fish|js|mjs|cjs|ts|mts|rb|pl|php|ps1|bat|cmd|go|rs|lua|r|jl)$/i;

/** Hooks that can stop what's about to happen: taken away, that protection is gone. */
const GUARDS = new Set([
  "PreToolUse",
  "PermissionRequest",
  "UserPromptSubmit",
  "Stop",
  "SubagentStop",
  "PreCompact",
  "ConfigChange",
  "TaskCompleted",
]);

/** What only their own app has: a manifest's parts, and what their files are kept in. */
const NOMATCH: Record<string, string[]> = {
  apps: [".app.json"],
  bin: ["bin/"],
  lspServers: [".lsp.json"],
  outputStyles: ["output-styles/"],
  workflows: ["workflows/"],
  themes: ["themes/"],
  monitors: ["monitors/"],
  channels: [],
  dependencies: [],
  userConfig: [],
  // A plugin written for this app: what it does by itself isn't brought from outside.
  boards: [],
  routines: [],
  uses: [],
};

/** Whether a manifest says something of a part: `"hooks": {}` says there's none. */
const says = (part: unknown) => Object.keys(Object(part ?? {})).length > 0;

/** Each path a manifest gives, whether one, several, or none; what isn't a path aside. */
const pathsIn = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter((one) => typeof one === "string");

/** A Markdown file of ours: its name and what it's for, then what it says. */
const written = (name: string, description = "", instructions: string) =>
  storable(formatSkillMd({
    // Before it's quoted: what can't be stored would come through as an escape.
    name: storable(name),
    description: storable(description),
    instructions,
  }));

/** The first words of a text that say something: past its headings. */
const firstWords = (body: string) =>
  body.split("\n").map((line) => line.trim()).find((line) => line && !/^[#<`>|-]/.test(line)) ?? "";

/** `commit-commands` as people read it: `Commit commands`. */
const asTitle = (name: string) => {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Turns a folder into a plugin; refused when nothing in it can be used here. */
export async function turned(folder: OutsideFolder): Promise<Turned> {
  const left: Left[] = [];
  const leave = (what: string, why: Left["why"], detail?: string) => {
    if (left.some((one) => one.what === what && one.why === why && one.detail === detail)) return;
    left.push({
      what: plainWords(what, 300),
      why,
      ...(detail ? { detail: plainWords(detail, 500) } : {}),
    });
  };
  /** The folder's files that can be read, by path; and those said something of already. */
  const files = new Map<string, number>();
  const told = new Set<string>();
  for (const { path, is, size = 0 } of folder.entries) {
    if (is !== "file") leave(path, "path");
    else if (inside(path) !== path) leave(plainWords(path, 200), "path");
    else files.set(path, size);
  }
  let total = 0;
  const long = `At most ${LIMITS.file / 1000} kB.`;
  /** A file's text, told of when it hasn't one. */
  const read = async (path: string): Promise<string | undefined> => {
    told.add(path);
    if (NOT_TEXT.test(path)) return void leave(path, "nottext");
    if (files.get(path)! > LIMITS.file) return void leave(path, "unfit", long);
    const text = await folder.text(path);
    if (text === undefined || text.includes("\0")) return void leave(path, "nottext");
    if (text.length > LIMITS.file) return void leave(path, "unfit", long);
    total += text.length;
    if (total > LIMITS.total) {
      throw failure(
        "too_large",
        `“${folder.name}” is too large to bring here whole: say a folder inside it.${
          several([...files.keys()])
        }`,
        { public: true },
      );
    }
    return text;
  };
  const under = (at: string) =>
    [...files.keys()].filter((path) => !at || path.startsWith(`${at}/`));
  /** Paths a manifest names, inside the folder: one that leaves it is left out, and said. */
  const named = (value: unknown, what: string): string[] =>
    pathsIn(value).flatMap((path) => {
      if (/^\.?\/?$/.test(path)) return [""];
      const at = inside(path);
      if (at === undefined || path.startsWith("/")) leave(`${what}: ${path}`, "path");
      return at === undefined || path.startsWith("/") ? [] : [at];
    });

  const at = MANIFESTS.find((path) => files.has(path));
  const said = object(parsed(at && await read(at))) ?? {};
  for (const other of MANIFESTS) told.add(other);
  const out: Record<string, string> = {};
  const skills: string[] = [];
  const agents: string[] = [];
  const scripts: string[] = [];
  /** A name nothing here has yet, nor every object. */
  const free = (name: string, taken: string[]) => {
    for (let n = 1;; n++) {
      const one = n === 1 ? name : `${name.slice(0, SKILL_LIMITS.name - 4)}-${n}`;
      if (!taken.includes(one) && !(one in {})) return one;
    }
  };
  /** What one is for, which others read in a list: cut where it's longer, and said. */
  const about = (what: string, words: string, most: number) => {
    if (words.length <= most) return words;
    leave(what, "unfit", `Its description is cut at ${most} characters.`);
    return plainWords(words, most);
  };
  /** Code its own app runs as things happen: said with its events, and that a protection is gone where it was one. */
  const hooked = (what: string, events: string[]) => {
    const guards = events.some((event) => GUARDS.has(event));
    // One nobody could read may have been there to stop something.
    leave(what, guards || !events.length ? "guard" : "hook", events.join(", "));
  };
  /** Another app's tools and model, which a file asks for by its own names; and its hooks. */
  const theirs = (what: string, fields: Record<string, string>) => {
    if (fields.hooks) hooked(what, fields.hooks.match(/\b[A-Z][A-Za-z]+(?=:)/g) ?? []);
    const asked = [
      "tools",
      "allowed-tools",
      "disallowedTools",
      "disallowed-tools",
      "model",
      "permissionMode",
    ]
      .filter((field) => fields[field]).map((field) =>
        `${field}: ${plainWords(fields[field], 200)}`
      );
    if (asked.length) leave(what, "tools", asked.join("; "));
  };

  /** A skill, from its text and the files beside it; left out whole when it can't be one here. */
  const skill = async (
    { what, name, description = "", body, beside = [] }: {
      what: string;
      name: string;
      description?: string;
      body: string;
      beside?: { path: string; as: string }[];
    },
  ) => {
    const its = free(skillNameFrom(name) || "skill", skills);
    const kept: { path: string; text: string }[] = [];
    const words = about(what, description, SKILL_LIMITS.description);
    // A picture or a font doesn't come, so it isn't one too many.
    if (beside.filter(({ path }) => !NOT_TEXT.test(path)).length > SKILL_LIMITS.files) {
      for (const { path } of beside) told.add(path);
      return leave(what, "unfit", `At most ${SKILL_LIMITS.files} files.`);
    }
    const wrong = Object.values(
      skillProblems({ name: its, description: words, instructions: body }),
    )[0];
    if (wrong) {
      for (const { path } of beside) told.add(path);
      return leave(what, "unfit", wrong);
    }
    const plain = beside.filter(({ path, as }) => {
      if (!skillPathProblem(as)) return true;
      told.add(path);
      leave(plainWords(path, 200), "path");
      return false;
    });
    for (let at = 0; at < plain.length; at += AT_ONCE) {
      const some = await Promise.all(
        plain.slice(at, at + AT_ONCE).map(async ({ path, as }) => ({
          path: as,
          text: await read(path),
        })),
      );
      kept.push(...some.flatMap(({ path, text }) => text === undefined ? [] : [{ path, text }]));
    }
    skills.push(its);
    out[`skills/${its}/SKILL.md`] = written(its, words, body);
    for (const { path, text } of kept) {
      out[`skills/${its}/${path}`] = text;
      if (SCRIPT.test(path) || text.startsWith("#!")) scripts.push(`skills/${its}/${path}`);
    }
  };

  /** A folder with a SKILL.md, made a skill. */
  const skillAt = async (at: string) => {
    const file = at ? `${at}/SKILL.md` : "SKILL.md";
    if (told.has(file)) return;
    const text = await read(file);
    if (text === undefined) return;
    const { fields } = frontMatter(text);
    const { name, description, instructions } = parseSkillMd(text);
    theirs(file, fields);
    const mine = under(at).filter((path) => at || !told.has(path));
    await skill({
      what: file,
      name: name ?? at.split("/").at(-1) ?? folder.name,
      description,
      body: instructions,
      beside: mine.filter((path) => path !== file)
        // Hidden files are how someone's tools are set, not a skill's.
        .filter((path) => at || !/(^|\/)\./.test(path))
        .map((path) => ({ path, as: at ? path.slice(at.length + 1) : path })),
    });
  };

  const others = named(said.skills, "skills");
  const alone = files.has("SKILL.md") && !under("skills").length &&
    (said.skills === undefined || others.includes(""));
  if (alone && !at) {
    // With no manifest it's a skill and no plugin: its `agents/` or `themes/` are its own to read.
    await skillAt("");
    for (const path of told) files.delete(path);
  }

  if (said.prices !== undefined) leave("prices", "price");
  const more = { ...object(said.experimental), ...said };
  for (const [part, its] of Object.entries(NOMATCH)) {
    const there = [
      ...(says(more[part]) ? [part] : []),
      ...its.filter((path) =>
        path.endsWith("/") ? under(path.slice(0, -1)).length : files.has(path)
      ),
    ];
    if (there.length) leave(part, "nomatch");
    for (const path of files.keys()) if (its.some((one) => path.startsWith(one))) told.add(path);
  }

  for (const root of [...SKILLS, ...others]) {
    const start = root && `${root}/`;
    if (files.has(`${start}SKILL.md`)) {
      if (root) await skillAt(root);
      continue;
    }
    const each = new Set(under(root).map((path) => path.slice(start.length).split("/")[0]));
    for (const one of [...each].sort()) {
      if (files.has(`${start}${one}/SKILL.md`)) await skillAt(`${start}${one}`);
    }
  }

  /** The Markdown files a manifest names (files, or folders of them), else a folder's. */
  const markdown = (value: unknown, what: string) => {
    const roots = value === undefined ? [what] : named(value, what);
    return roots.flatMap((root) =>
      files.has(root) ? [{ path: root, name: root.split("/").at(-1)! }] : under(root).sort()
        .map((path) => ({ path, name: path.slice(root.length + 1) }))
    ).filter(({ path }) => /\.md$/i.test(path) && !/(^|\/)README\.md$/i.test(path))
      .map(({ path, name }) => ({ path, name: name.replace(/\.md$/i, "").replaceAll("/", "-") }));
  };

  const command = async (what: string, name: string, text: string, said?: unknown) => {
    const { fields, body } = frontMatter(text);
    theirs(what, fields);
    const words = plainWords(said, SKILL_LIMITS.file) || fields.description ||
      plainWords(firstWords(body), 300) || asTitle(name);
    await skill({ what, name, description: words, body });
  };
  const map = object(said.commands);
  for (const { path, name } of map ? [] : markdown(said.commands, "commands")) {
    const text = await read(path);
    if (text !== undefined) await command(path, name, text);
  }
  for (const [name, one] of Object.entries(map ?? {})) {
    const { source, content, description } = object(one) ?? {};
    const what = `commands: ${plainWords(name, 80)}`;
    const [file] = named(source, what);
    const text = typeof content === "string"
      ? content
      : file && files.has(file)
      ? await read(file)
      : undefined;
    if (text !== undefined) await command(file ?? what, name, text, description);
  }

  for (const { path, name: called } of markdown(said.agents, "agents")) {
    const text = await read(path);
    if (text === undefined) continue;
    const { fields, body } = frontMatter(text);
    const name = plainWords(fields.name, 60) || plainWords(called, 60);
    if (!body.trim()) {
      leave(path, "unfit", "It has no instructions.");
      continue;
    }
    theirs(path, fields);
    const description = about(path, plainWords(fields.description, SKILL_LIMITS.file), 500);
    const key = free(skillNameFrom(called) || skillNameFrom(name) || "agent", agents);
    agents.push(key);
    out[`agents/${key}.md`] = written(name, description, body);
  }

  const servers: Record<string, ServerSaid>[] = [];
  /** Servers said by name, inside `mcpServers` or not; or a file of them. */
  const serversOf = async (value: unknown): Promise<void> => {
    if (Array.isArray(value)) {
      for (const one of value) await serversOf(one);
    } else if (typeof value === "string") {
      if (/^https?:/.test(value) || /\.(mcpb|dxt)$/i.test(value)) return leave(value, "local");
      const [path] = named(value, "mcpServers");
      if (path && files.has(path) && !told.has(path)) await serversOf(parsed(await read(path)));
    } else if (object(value)) {
      const all = object((value as Json).mcpServers) ?? value as Json;
      servers.push(Object.fromEntries(
        Object.entries(all).flatMap(([name, one]) =>
          object(one) ? [[name, one as ServerSaid]] : []
        ),
      ));
    }
  };
  if (files.has(".mcp.json")) await serversOf("./.mcp.json");
  await serversOf(said.mcpServers);
  const integrations: IntegrationSaid[] = [];
  // One said again later is the one that counts, as its own app reads them.
  const all = new Map(servers.flatMap((some) => Object.entries(some)));
  for (const [name, one] of all) {
    const made = await integrationOf(plainWords(name, 80), one);
    if ("why" in made) leave(made.what, made.why, made.detail);
    else if (integrations.some((had) => had.url === made.url)) continue;
    else {
      // Its app is known to the server already: here, whoever connects it signs in or gives a key.
      if (says(one.oauth)) leave(`${made.name}: oauth`, "setting");
      const taken = integrations.map((had) => had.name);
      let its = made.name;
      for (let n = 2; taken.includes(its); n++) its = `${made.name.slice(0, 21)}-${n}`;
      integrations.push({ ...made, name: its });
    }
  }

  const events = new Set<string>();
  const hooksOf = async (value: unknown): Promise<void> => {
    if (Array.isArray(value)) {
      for (const one of value) await hooksOf(one);
    } else if (typeof value === "string") {
      const [path] = named(value, "hooks");
      if (path && files.has(path) && !told.has(path)) await hooksOf(parsed(await read(path)));
    } else {
      const its = object(object(value)?.hooks) ?? object(value) ?? {};
      for (const event of Object.keys(its)) events.add(plainWords(event, 40));
    }
  };
  const hookFiles = ["hooks/hooks.json", "hooks.json"].filter((path) => files.has(path));
  for (const path of hookFiles) await hooksOf(path);
  await hooksOf(said.hooks);
  if (events.size || hookFiles.length || says(said.hooks) || under("hooks").length) {
    hooked("hooks", [...events]);
    for (const path of under("hooks")) told.add(path);
  }

  // A folder with nothing but a SKILL.md at its top is that skill, with all that's beside it.
  if (alone) await skillAt("");

  for (const path of files.keys()) {
    if (told.has(path) || path === folder.license?.path) continue;
    const [top, ...rest] = path.split("/");
    if (NOT_TEXT.test(path)) leave(path, "nottext");
    else leave(rest.length ? `${top}/` : top, "unused");
  }

  if (!skills.length && !agents.length && !integrations.length) {
    throw failure(
      "invalid",
      `“${folder.name}” has nothing to bring here: no skill, no agent, and no server with a web ` +
        `address.${whyNothing(left)}`,
      { public: true },
    );
  }

  const face = object(said.interface) ?? {};
  const called = typeof said.name === "string" && said.name ||
    (alone && skills[0]) || folder.name;
  const name = skillNameFrom(called) || "plugin";
  const maker = object(said.author)?.name ?? said.author ?? face.developerName;
  const description = plainWords(said.description ?? face.shortDescription, 500) ||
    (alone ? plainWords(parseSkillMd(out[`skills/${skills[0]}/SKILL.md`]).description, 500) : "");
  const license = licenseOf(
    said.license ?? (alone ? await licenseIn(folder) : undefined),
    folder.license,
  );
  return {
    files: out,
    manifest: {
      name,
      ...(typeof said.version === "string" ? { version: plainWords(said.version, 40) } : {}),
      title: plainWords(said.displayName ?? face.displayName, 80) || plainWords(asTitle(name), 80),
      ...(description ? { description } : {}),
      ...(plainWords(maker, 80) ? { maker: plainWords(maker, 80) } : {}),
      skills,
      agents,
      integrations,
    },
    ...(license ? { license } : {}),
    left,
    scripts,
  };
}

/** The license a folder names; where it names only a file, or nothing, how the license's file begins too. */
function licenseOf(said: unknown, file: OutsideFolder["license"]): string {
  const name = plainWords(object(said)?.type ?? said, 80);
  const names = file && name.split(/[\s,:;]+|\.$/).includes(file.path);
  if (!file || name && !names) return name;
  const begins = file.text.slice(0, 2_000).split("\n").map((line) => line.replace(/^[\s#*=-]+/, ""))
    .filter((line) => line.trim()).slice(0, 2).join(", ");
  return plainWords([name, begins].filter(Boolean).join(": "), 200);
}

/** What a skill by itself says its license is, in its own front matter. */
const licenseIn = async (folder: OutsideFolder) =>
  frontMatter(await folder.text("SKILL.md") ?? "").fields.license;
