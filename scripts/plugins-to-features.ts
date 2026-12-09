#!/usr/bin/env node
/**
 * Moves an app made before 1.0.0-rc.96 from plugins to features, once. Pairz
 * renamed them: `definePlugin` is `defineFeature`, the `Plugin` type is
 * `Feature`, `app.ts` exports `features()`, `createRuntime` and `web` take
 * `features`, an app's `plugins/<name>/` folders are `features/<name>/` (with
 * `feature.ts` and `feature.web.ts`), and Pairz's `pairz/plugins/*` entry
 * points are `pairz/features/*`. The old names are gone, so an app moves once,
 * with this script, then runs `pairz gen`. Node 24 or newer, no dependencies:
 *
 *   node plugins-to-features.ts <app> --dry-run   # what it would change, writing nothing
 *   node plugins-to-features.ts <app>             # changes it, and says what it changed
 *   npx pairz gen                                 # then: the build, names and SURFACE.md
 *
 * What it does, in the folder given and every folder under it:
 *
 * - **Moves** the `plugins/` folder beside each `app.ts` to `features/`, and
 *   each feature's `plugin.ts`, `plugin.web.ts` and `plugin.terminal.ts` to
 *   `feature.ts`, `feature.web.ts` and `feature.terminal.ts`.
 * - **Rewrites code** (`.ts`, `.tsx`, `.js`, `.jsx` and their `m`/`c` kinds):
 *   every name that says plugin (`definePlugin`, `Plugin`, `plugins()`,
 *   `{ plugins }`, the app's own `settingsPlugin`…) says feature, keeping its
 *   case; and in strings, paths: `pairz/plugins/` and `#pairz/plugins/` (and
 *   the `copilotz` ones), `./plugins/`, `plugin.ts`. Comments are left as
 *   they are.
 * - **Rewrites paths** in `package.json`, `deno.json(c)` and `tsconfig*.json`
 *   (an ejected feature's `#pairz/plugins/<name>/*` import).
 * - **Leaves other tools' plugins alone:** in a `*.config.*` file, or one that
 *   imports a tool with plugins of its own (Vite, esbuild, Rollup, ESLint,
 *   Prettier, Babel, Tailwind, PostCSS, remark, Chart.js…) and not Pairz,
 *   plain `plugin` and `plugins` stay, and so does `Plugin` imported from
 *   anything but Pairz; names such as `remarkPlugins` stay everywhere. Each
 *   one kept is listed, to check, and so is each plain `plugins` renamed in a
 *   file that imports both (a test that bundles with esbuild).
 * - **Skips** `node_modules`, `.pairz`, `.git` (and `.copilotz`, `dist`,
 *   `coverage`), never touches a CHANGELOG, and reads no `.env`.
 *
 * Last, it lists every "plugin" left in prose (comments, strings, Markdown,
 * other files) for a person to fix: AGENTS.md's lines about the app's layout,
 * say. (Pairz as a plugin of a coding tool, and other tools' plugins, keep the
 * word.)
 */
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

/** Folders never entered. */
const SKIPPED = new Set(["node_modules", ".pairz", ".copilotz", ".git", "dist", "coverage"]);
const CODE = /\.[cm]?[jt]sx?$/;
const CONFIG = /^(?:package\.json|deno\.jsonc?|tsconfig(?:\.[\w-]+)?\.json)$/;
/** Lockfiles: other packages' names, never prose to fix. */
const LOCKS = /^(?:package-lock\.json|deno\.lock|bun\.lockb?|pnpm-lock\.yaml|yarn\.lock)$/;
const CHANGELOG = /^changelog/i;
const BINARY =
  /\.(?:png|jpe?g|gif|ico|webp|avif|svg|woff2?|ttf|otf|pdf|zip|gz|tgz|wasm|db|sqlite)$/i;

/** Modules from Pairz (or from Copilotz, its old name), whose names follow it. */
const PAIRZ =
  /^(?:pairz|copilotz)(?:\/|$)|^@(?:pairz|copilotz)\/|^#(?:pairz|copilotz)\/|^(?:jsr|npm):@?(?:pairz|copilotz)\b/;
/** Tools with plugins of their own: in a file that imports one, plain `plugins` is theirs. */
const TOOLS =
  /^(?:vite|vitest|@vitejs\/|esbuild|rollup|@rollup\/|webpack|eslint|@eslint\/|typescript-eslint|prettier|@babel\/|babel-|tailwindcss|@tailwindcss\/|postcss|unplugin|remark|rehype|unified|markdown-it|prosemirror|@tiptap\/|@codemirror\/|lexical|@lexical\/|chart\.js|react-chartjs|fastify|@fastify\/|astro|@astrojs\/|svelte|@sveltejs\/|nuxt|next|gatsby|@docusaurus\/|dayjs|@fullcalendar\/|@hapi\/|vue|@vue\/|bun-plugin)/;
/** Other libraries' names, kept wherever they are. */
const THEIRS = new Set([
  "remarkPlugins",
  "rehypePlugins",
  "PluginOption",
  "PluginBuild",
  "PluginObj",
  "PluginItem",
  "PluginPass",
  "PluginKey",
  "PluginSpec",
  "PluginView",
  "PluginAPI",
  "PluginCreator",
]);

const caseOf = (word: string) =>
  word.replace(
    /plugin|Plugin|PLUGIN/g,
    (m) => m === "PLUGIN" ? "FEATURE" : m[0] === "P" ? "Feature" : "feature",
  );

/** A path in a string: `pairz/plugins/x`, `#pairz/plugins/x`, `./plugins/x`, `./plugin.ts`. */
const pathsIn = (text: string) =>
  text.replace(/(^|\/)plugins\//g, "$1features/")
    .replace(/(^|\/)plugin(\.web|\.terminal)?(\.[cm]?[jt]sx?)(?=$|[?#])/g, "$1feature$2$3");

type Part = { kind: "code" | "string" | "comment" | "regex"; text: string };

/** JavaScript or TypeScript (JSX too) as code, strings, comments and regular expressions. */
export function lex(source: string): Part[] {
  const parts: Part[] = [];
  const push = (kind: Part["kind"], text: string) => {
    if (!text) return;
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += text;
    else parts.push({ kind, text });
  };
  /** The brace depth at each template literal's open `${`. */
  const templates: number[] = [];
  let depth = 0;
  let previous = ""; // the last code character that isn't space
  let i = 0;
  const template = () => {
    // From just after "`" or "}": up to the closing "`" or the next "${".
    let j = i;
    while (
      j < source.length && source[j] !== "`" && !(source[j] === "$" && source[j + 1] === "{")
    ) {
      j += source[j] === "\\" ? 2 : 1;
    }
    push("string", source.slice(i, j));
    if (source[j] === "`") {
      push("code", "`");
      i = j + 1;
    } else if (j < source.length) {
      push("code", "${");
      templates.push(depth);
      depth++;
      i = j + 2;
    } else i = j;
    previous = "`";
  };
  while (i < source.length) {
    const c = source[i], next = source[i + 1];
    if (c === "/" && next === "/") {
      const end = source.indexOf("\n", i);
      push("comment", source.slice(i, end < 0 ? source.length : end));
      i = end < 0 ? source.length : end;
    } else if (c === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      const stop = end < 0 ? source.length : end + 2;
      push("comment", source.slice(i, stop));
      i = stop;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < source.length && source[j] !== c && source[j] !== "\n") {
        j += source[j] === "\\" ? 2 : 1;
      }
      push("code", c);
      push("string", source.slice(i + 1, Math.min(j, source.length)));
      if (source[j] === c) push("code", c);
      i = source[j] === c ? j + 1 : j;
      previous = c;
    } else if (c === "`") {
      push("code", "`");
      i++;
      template();
    } else if (c === "}" && templates.at(-1) === depth - 1) {
      templates.pop();
      depth--;
      push("code", "}");
      i++;
      template();
    } else if (c === "/" && /^$|[(,=:[!&|?{;+\-*%~^]$/.test(previous)) {
      // A regular expression, when it closes on its line; else a division (or JSX's `</`).
      let j = i + 1, inClass = false;
      while (j < source.length && source[j] !== "\n") {
        if (source[j] === "\\") j++;
        else if (source[j] === "[") inClass = true;
        else if (source[j] === "]") inClass = false;
        else if (source[j] === "/" && !inClass) break;
        j++;
      }
      if (source[j] === "/") {
        while (/[a-z]/.test(source[j + 1] ?? "")) j++;
        push("regex", source.slice(i, j + 1));
        i = j + 1;
        previous = "/";
      } else {
        push("code", c);
        i++;
        previous = c;
      }
    } else {
      if (c === "{") depth++;
      else if (c === "}") depth--;
      push("code", c);
      if (!/\s/.test(c)) previous = c;
      i++;
    }
  }
  return parts;
}

/** The module specifiers a file imports or re-exports. */
const importsOf = (source: string) =>
  [...source.matchAll(
    /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)["']([^"']+)["']/gm,
  )]
    .map((m) => m[1]);

type Said = { line: number; name: string };

/**
 * What a code file says once moved: its new text, the names it kept as another tool's, and the
 * plain `plugin`s it renamed in a file that also imports such a tool (`checked`), with their lines.
 */
export function rewriteCode(
  source: string,
  file: string,
): { text: string; kept: Said[]; checked: Said[] } {
  const imports = importsOf(source);
  const tool = imports.some((spec) => !PAIRZ.test(spec) && TOOLS.test(spec));
  // A file that uses a tool with plugins, and Pairz too (a test bundling with esbuild): its plain
  // `plugins` are most likely Pairz's, so they're renamed, and listed to check. A tool's own
  // config, or a file that uses only the tool: they're the tool's.
  const pairz = imports.some((spec) => PAIRZ.test(spec)) ||
    /import\s+(?:type\s+)?\{[^}]*plugin[^}]*\}\s*from\s*["'][.#/]/i.test(source);
  const config = /\.config\.[cm]?[jt]sx?$/.test(basename(file));
  const tooling = config || (tool && !pairz);
  // A name with plugin in it imported from another package (`Plugin` from "vite"): that package's.
  // The app's own files (`./front.ts`, `#pairz/…`) are moving too.
  const foreign = new Set<string>();
  for (const m of source.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
    if (PAIRZ.test(m[2]) || /^[.#/]/.test(m[2])) continue;
    for (const name of m[1].split(",")) {
      const local = name.replace(/^\s*type\s+/, "").split(/\s+as\s+/).at(-1)!.trim();
      if (/plugin/i.test(local)) foreign.add(local);
    }
  }
  const kept: Said[] = [];
  const checked: Said[] = [];
  let line = 1; // renaming never adds or removes a line
  const text = lex(source).map((part) => {
    const at = line;
    line += part.text.split("\n").length - 1;
    if (part.kind === "string") return pathsIn(part.text);
    if (part.kind !== "code") return part.text;
    return part.text.replace(/[A-Za-z_$][\w$]*/g, (word, index: number) => {
      if (!/plugin/i.test(word)) return word;
      const said = { line: at + part.text.slice(0, index).split("\n").length - 1, name: word };
      if (THEIRS.has(word) || foreign.has(word) || (tooling && /^plugins?$/.test(word))) {
        kept.push(said);
        return word;
      }
      if (tool && /^plugins?$/.test(word)) checked.push(said);
      return caseOf(word);
    });
  }).join("");
  return { text, kept, checked };
}

/**
 * A config file's paths: `#pairz/plugins/<name>/*`, `./plugins/…`, `plugins/**`, and those in a
 * script's command (`node --test \"plugins/orders/tests/x.test.ts\"`).
 */
export const rewriteConfig = (source: string): string =>
  source.replace(
    /"((?:\\.|[^"\\\n])*)"/g,
    (_, inner: string) =>
      `"${
        pathsIn(inner).replace(/(^|\s|\\")plugins\//g, "$1features/")
          .replace(
            /(^|\s|\\")plugin(\.web|\.terminal)?(\.[cm]?[jt]sx?)(?=$|\s|\\")/g,
            "$1feature$2$3",
          )
      }"`,
  );

type Move = { from: string; to: string };
export type Result = {
  /** Folders and files moved, relative to the app. */
  moved: Move[];
  /** How many files move or change, or both. */
  files: number;
  /** Files whose contents changed, by their new path relative to the app. */
  rewritten: string[];
  /** Names left as other tools' (`path:line: name`). */
  kept: string[];
  /** Plain `plugin`s renamed in a file that also imports a tool with plugins, to check. */
  checked: string[];
  /** Every "plugin" left, for a person (`path:line: text`). */
  remaining: string[];
};

/** Every file under `dir`, but in skipped folders. */
function filesIn(dir: string): string[] {
  const out: string[] = [];
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : 1)) {
    if (SKIPPED.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesIn(path));
    else if (entry.isFile()) out.push(path);
  }
  return out;
}

/** `path:line: …` entries, by path, then line. */
const byPlace = (a: string, b: string) => {
  const [, pa, la] = /^(.*?):(\d+):/.exec(a)!;
  const [, pb, lb] = /^(.*?):(\d+):/.exec(b)!;
  return pa < pb ? -1 : pa > pb ? 1 : Number(la) - Number(lb);
};
const lineOf = (text: string, index: number) => text.slice(0, index).split("\n").length;
const posix = (path: string) => path.split(sep).join("/");

/** Moves an app's plugins to features: dry (nothing written) unless `write`. */
export function migrate(app: string, options: { write?: boolean } = {}): Result {
  const root = resolve(app);
  if (!existsSync(root) || !lstatSync(root).isDirectory()) throw new Error(`${app} isn't a folder`);
  const files = filesIn(root);

  // 1. What moves: each app.ts's plugins/ folder, and its features' plugin*.ts files, in the
  // order they're done (`steps`).
  const moved: Move[] = [];
  const steps: [string, string][] = [];
  const where = new Map<string, string>(); // a file's path → where it ends up
  for (const file of files) where.set(file, file);
  for (const appTs of files.filter((f) => basename(f) === "app.ts")) {
    const from = join(dirname(appTs), "plugins");
    if (!existsSync(from) || !lstatSync(from).isDirectory()) continue;
    const to = join(dirname(appTs), "features");
    if (existsSync(to)) throw new Error(`${relative(root, to)} is there already: move it first`);
    moved.push({ from: posix(relative(root, from)) + "/", to: posix(relative(root, to)) + "/" });
    steps.push([from, to]);
    for (const [file, now] of where) {
      if (!now.startsWith(from + sep)) continue;
      let next = to + now.slice(from.length);
      const own = /^plugin(\.web|\.terminal)?\.ts$/.exec(basename(next));
      if (own && dirname(dirname(next)) === to) {
        const renamed = join(dirname(next), `feature${own[1] ?? ""}.ts`);
        moved.push({ from: posix(relative(root, file)), to: posix(relative(root, renamed)) });
        steps.push([next, renamed]);
        next = renamed;
      }
      where.set(file, next);
    }
  }

  // 2. What each file says, once moved.
  const rewritten: string[] = [];
  const kept: string[] = [];
  const checked: string[] = [];
  const remaining: string[] = [];
  const writes: [string, string][] = [];
  let changed = 0;
  for (const [file, now] of where) {
    const name = basename(file);
    if (CHANGELOG.test(name) || BINARY.test(name) || name.startsWith(".env")) continue;
    const source = readFileSync(file, "utf8");
    if (source.includes("\u0000")) continue;
    const at = posix(relative(root, now));
    let text = source;
    const theirs = new Set<number>();
    if (CODE.test(name)) {
      const out = rewriteCode(source, name);
      text = out.text;
      for (const { line, name } of out.kept) {
        kept.push(`${at}:${line}: ${name}`);
        theirs.add(line);
      }
      for (const { line, name } of out.checked) {
        checked.push(`${at}:${line}: ${name} → ${caseOf(name)}`);
      }
    } else if (CONFIG.test(name)) text = rewriteConfig(source);
    if (text !== source) {
      rewritten.push(at);
      writes.push([now, text]);
    }
    if (text !== source || now !== file) changed++;
    if (LOCKS.test(name)) continue;
    const lines = text.split("\n");
    let last = 0;
    for (const m of text.matchAll(/plugin/gi)) {
      const line = lineOf(text, m.index!);
      if (line === last || theirs.has(line)) continue;
      remaining.push(`${at}:${line}: ${lines[line - 1].trim().slice(0, 160)}`);
      last = line;
    }
  }

  if (options.write) {
    // Folders first (each app's plugins/), then the files in them, then contents.
    for (const [from, to] of steps) {
      mkdirSync(dirname(to), { recursive: true });
      renameSync(from, to);
    }
    for (const [path, text] of writes) writeFileSync(path, text);
  }
  return {
    moved,
    files: changed,
    rewritten: rewritten.sort(),
    kept: kept.sort(byPlace),
    checked: checked.sort(byPlace),
    remaining: remaining.sort(byPlace),
  };
}

/** What a run says. */
export function report(result: Result, dry: boolean): string {
  const out = [
    `${dry ? "Would move" : "Moved"} (${result.moved.length}):`,
    ...result.moved.map((m) => `  ${m.from} → ${m.to}`),
    `${dry ? "Would rewrite" : "Rewrote"} (${result.rewritten.length}):`,
    ...result.rewritten.map((f) => `  ${f}`),
  ];
  if (result.kept.length) {
    out.push(
      `Left as other tools' plugins (${result.kept.length}), to check:`,
      ...result.kept.map((k) => `  ${k}`),
    );
  }
  if (result.checked.length) {
    out.push(
      `Renamed beside a tool with plugins of its own (${result.checked.length}), to check:`,
      ...result.checked.map((k) => `  ${k}`),
    );
  }
  out.push(
    `Still says "plugin" (${result.remaining.length}), for a person to fix:`,
    ...result.remaining.map((r) => `  ${r}`),
    "",
    `${dry ? "Would change" : "Changed"} ${result.files} files` +
      ` (${result.moved.length} moves, ${result.rewritten.length} rewritten).` +
      (dry ? " Nothing written: run it without --dry-run." : " Now run `pairz gen`."),
  );
  return out.join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dry = args.includes("--dry-run");
  const app = args.find((a) => !a.startsWith("--"));
  if (!app) {
    console.error("Usage: node plugins-to-features.ts <app folder> [--dry-run]");
    process.exit(1);
  }
  try {
    console.log(report(migrate(app, { write: !dry }), dry));
  } catch (error) {
    console.error(`plugins-to-features: ${(error as Error).message}`);
    process.exit(1);
  }
}
