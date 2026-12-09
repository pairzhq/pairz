/**
 * A feature's CSS, as files: each `.css` file gets a module beside it, `x.css` → `x.css.ts`, whose
 * default export is its text, so a component imports `./x.css.ts` and renders it (`<style href
 * precedence>`) on every runtime, with no loader, bundler plugin or import attribute. A file's
 * opening `/** … *\/` is for whoever edits it and stays out of the text; its other comments stay.
 * `pairz gen` writes them for the `.css` files in each feature's `lib/`, and Pairz's own features
 * through the same function. They're committed: in check mode a stale or missing one fails, and
 * nothing is written.
 */
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

/** A `.css` file's module: its text (line breaks as `\n`), as a template literal. */
export function cssModule(css: string, name: string): string {
  const text = css.replaceAll("\r\n", "\n").replace(/^\/\*\*[\s\S]*?\*\/\n?/, "");
  const literal = text.replaceAll("\\", "\\\\").replaceAll("`", "\\`").replaceAll("${", "\\${");
  return `// ${name}'s text, generated from it: edit ${name}.\nexport default \`${literal}\`;\n`;
}

/** The `.css` files and their modules under a folder, at any depth. */
function walk(dir: string, found: { css: string[]; modules: string[] }) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && !entry.name.startsWith(".")) walk(path, found);
    } else if (entry.name.endsWith(".css")) found.css.push(path);
    else if (entry.name.endsWith(".css.ts")) found.modules.push(path);
  }
  return found;
}

/**
 * Writes the module of every `.css` file under these folders and removes those whose `.css` is
 * gone. Returns the files that were stale: in check mode, nothing is written or removed.
 */
export function writeCss(dirs: string[], check = false): string[] {
  const stale: string[] = [];
  for (const dir of dirs.filter((d) => existsSync(d))) {
    const { css, modules } = walk(dir, { css: [], modules: [] });
    for (const file of css) {
      const body = cssModule(readFileSync(file, "utf8"), basename(file));
      const path = file + ".ts";
      const had = existsSync(path) ? readFileSync(path, "utf8").replaceAll("\r\n", "\n") : null;
      if (had === body) continue;
      stale.push(path);
      if (!check) writeFileSync(path, body);
    }
    for (const path of modules.filter((m) => !css.includes(m.slice(0, -3)))) {
      stale.push(path);
      if (!check) rmSync(path);
    }
  }
  return stale;
}
