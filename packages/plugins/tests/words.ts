/**
 * The keys of plugins' front-end words, as a Markdown list:
 * `deno run -A packages/plugins/tests/words.ts` writes its WORDS.md; its words test fails when
 * the file is out of date.
 */
import { writeFileSync } from "node:fs";
import { keyed, wordsList } from "pairz/testing/words";
import { PHRASES as plugins } from "../features/plugins/lib/web/words.ts";

export const PHRASES = { plugins };

export function wordsDoc(): string {
  const words = Object.assign({}, ...Object.entries(PHRASES).map(([area, p]) => keyed(area, p)));
  return [
    "# @pairz/plugins' words",
    "",
    "Every word plugins' web front end shows, by key, with its English. An app changes any of them",
    'with a `words` resource (see Pairz\'s README, "Words"). `{name}` is a blank; a phrase in braces',
    "`{one, other}` has plural forms, chosen by the `{count}` blank. Every one of them is said in",
    "Brazilian Portuguese by `pluginsPtBr` (features/plugins-pt-br).",
    "",
    "Generated: `deno run -A packages/plugins/tests/words.ts`.",
    "",
    ...wordsList(words),
  ].join("\n") + "\n";
}

if (import.meta.main) {
  writeFileSync(new URL("../WORDS.md", import.meta.url), wordsDoc());
}
