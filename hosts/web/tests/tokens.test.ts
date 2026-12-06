/**
 * The toolkit's component tokens: each piece's sizes, radii, fonts and own
 * colours are CSS variables a theme sets (`theme.tokens`, `light`, `dark`),
 * each written with its default where it's used (`var(--button-height,
 * 36px)`). So every one has a default, the toolkit's guide lists every one
 * with that default, and a theme's own tokens (`primary`, `radius`…) are
 * never given a default in a piece: those always come from the theme.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { assertEquals } from "@std/assert";
import { test } from "../../../testing/mod.ts";
import { DEFAULT_THEME } from "../theme/default.ts";

// A path, not the URL's: on Windows a URL's pathname is "/D:/…".
const toolkit = fileURLToPath(new URL("../toolkit/", import.meta.url));
const guide = readFileSync(
  new URL("../../../docs/guides/the-web-toolkit.md", import.meta.url),
  "utf8",
);

/** Every toolkit source file's text. */
const sources = () =>
  (readdirSync(toolkit, { recursive: true }) as string[])
    .filter((file) => /\.(ts|tsx)$/.test(file))
    .map((file) => ({ file, text: readFileSync(join(toolkit, file), "utf8") }));

/**
 * The variables a piece uses with a default, by name: where first, and each default it's given, as
 * written up to the bracket that closes its `var(` (the piece's own `--pairz-*` aside).
 */
const defaults = () => {
  const found = new Map<string, { file: string; values: Set<string> }>();
  for (const { file, text } of sources()) {
    for (const match of text.matchAll(/var\(--([a-z][a-z0-9-]*)\s*,/g)) {
      const name = match[1];
      if (name.startsWith("pairz-")) continue;
      const start = match.index + match[0].length;
      let end = start;
      for (let depth = 0; end < text.length && (text[end] !== ")" || depth > 0); end++) {
        if (text[end] === "(") depth++;
        if (text[end] === ")") depth--;
      }
      if (!found.has(name)) found.set(name, { file, values: new Set() });
      found.get(name)!.values.add(text.slice(start, end).replace(/\s+/g, " ").trim());
    }
  }
  return found;
};

/** Each token's default as the guide's tables give it ("Every piece's tokens"). */
const tables = guide.slice(guide.indexOf("## Every piece's tokens"));
const documented = new Map(
  [...tables.matchAll(/^\| `([a-z][a-z0-9-]*)` +\| `(.+)` +\|$/gm)].map(([, name, v]) => [name, v]),
);

/** The theme's own tokens: its colours, radii and fonts. */
const THEME = new Set([
  ...Object.keys(DEFAULT_THEME.light ?? {}),
  ...Object.keys(DEFAULT_THEME.dark ?? {}),
  "radius",
  "radius-xs",
  "radius-sm",
  "radius-md",
  "radius-lg",
  "radius-xl",
  "radius-2xl",
  "radius-3xl",
  "radius-full",
  "font-sans",
  "font-display",
  "font-mono",
]);

// A default made in JavaScript (`${RADIUS}`) is no default the guide can show: each is written out.
test("every component token is in the toolkit's guide (docs/guides/the-web-toolkit.md), with its default", () => {
  const wrong = [...defaults()]
    .filter(([name, { values }]) =>
      !values.has(documented.get(name) ?? "") || [...values].some((value) => value.includes("${"))
    )
    .map(([name, { file, values }]) => ({
      name,
      file,
      guide: documented.get(name),
      defaults: [...values],
    }));
  assertEquals(wrong, []);
});

test("a theme's own tokens are never given a default in a piece", () => {
  const defaultedThemeTokens = [...defaults()].filter(([name]) => THEME.has(name))
    .map(([name, { file }]) => `${name} (${file})`);
  assertEquals(defaultedThemeTokens, []);
});

// A default that names another token may follow where it's used (a Select's disabled background
// falls back to the Select's background, an Input's to the Input's); a plain value may not.
test("a component token has the same plain default everywhere it's used", () => {
  const differing = [...defaults()]
    .map(([name, { values }]) => ({ name, plain: [...values].filter((v) => !v.includes("(")) }))
    .filter(({ plain }) => plain.length > 1);
  assertEquals(differing, []);
});
