/**
 * The keys of work's front-end words, as a Markdown list:
 * `deno run -A packages/work/tests/words.ts` writes its WORDS.md; its words test fails when
 * the file is out of date.
 */
import { writeFileSync } from "node:fs";
import { keyed, wordsList } from "pairz/testing/words";
import { PHRASES as workflows } from "../features/workflows/lib/web/words.ts";
import { PHRASES as columnActions } from "../features/column-actions/lib/web/words.ts";
import { PHRASES as documents } from "../features/documents/lib/web/words.ts";

export const PHRASES = { workflows, columnActions, documents };

export function wordsDoc(): string {
  const words = Object.assign({}, ...Object.entries(PHRASES).map(([area, p]) => keyed(area, p)));
  return [
    "# @pairz/work's words",
    "",
    "Every word work's web front ends show (workflows', column actions', documents'), by key, with its English. An",
    'app changes any of them with a `words` resource (see Pairz\'s README, "Words"). `{name}` is a',
    "blank; a phrase in braces `{one, other}` has plural forms, chosen by the `{count}` blank.",
    "Every one of them is said in Brazilian Portuguese by `workPtBr` (features/work-pt-br).",
    "",
    "Generated: `deno run -A packages/work/tests/words.ts`.",
    "",
    ...wordsList(words),
  ].join("\n") + "\n";
}

if (import.meta.main) {
  writeFileSync(new URL("../WORDS.md", import.meta.url), wordsDoc());
}
