/**
 * The keys of every front end's words, as a Markdown list: `deno run -A hosts/web/tests/keys.ts`
 * writes `hosts/web/WORDS.md`; the words test fails when the file is out of date.
 */
import { writeFileSync } from "node:fs";
import "../../../features/chat/web.ts";
import "../../../features/chat-channels/mod.ts";
import "../../../features/chat-channels-pt-br/mod.ts";
import "../../../features/memory/web.ts";
import "../../../features/skills/web.ts";
import "../../../features/routines/web.ts";
import "../../../features/spaces/web.ts";
import "../../../features/accounts/web.ts";
import "../../../features/contacts/web.ts";
import "../../../features/usage/web.ts";
import "../../../features/computers/web.ts";
import "../../../features/web-shell/mod.ts";
import "../../../features/api/web.ts";
import "../../../features/push/web.ts";
import "../../../features/mcpClient/web.ts";
import "../../../features/whatsapp/web.ts";
import "../mod.ts";
import { knownWords, type Phrase } from "../words.ts";
import { wordsList } from "../../../testing/words.ts";

/**
 * Every front end's words, by key, with its English: what `knownWords` holds, less the words a
 * test defines for itself (`demo`, in words.test.ts) and a package's, which lists its own
 * (`plugins`, in examples/plugins/page.test.tsx, work's, in examples/workflows/page.test.tsx, and
 * the team's, in examples/team/agents-web.test.tsx).
 * On Bun, test files share one process, so the tests after those know their words too.
 */
export const frontEndWords = (): Record<string, Phrase> =>
  Object.fromEntries(
    Object.entries(knownWords()).filter(([key]) =>
      !/^(demo|plugins|workflows|columnActions|documents|team|tiers)\./.test(key)
    ),
  );

export function keysDoc(): string {
  const lines = [
    "# Front-end words",
    "",
    "Every word Pairz's web front ends show, by key, with its English. An app changes any of",
    'them with a `words` resource (see the README, "Words"). `{name}` is a blank; a phrase in',
    "braces `{one, other}` has plural forms, chosen by the `{count}` blank. Every one of them is",
    "said in Brazilian Portuguese by `ptBR`, from `pairz/web/pt-br` (hosts/web/pt-br/).",
    "",
    "Generated: `deno run -A hosts/web/tests/keys.ts`.",
    "",
  ];
  lines.push(...wordsList(frontEndWords()));
  return lines.join("\n") + "\n";
}

if (import.meta.main) {
  writeFileSync(new URL("../WORDS.md", import.meta.url), keysDoc());
}
