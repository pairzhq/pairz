/**
 * The one-off move from the themes' entry points to each feature's own
 * (scripts/themes-to-features.ts): an import, case by case, and an app, where
 * a dry run writes nothing and prose is left for a person.
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { migrate, report, rewrite } from "../themes-to-features.ts";
import { tempDir, test } from "../../testing/mod.ts";

/** `[what, before, after, what it says for a person]`. */
const CASES: [string, string, string, string[]?][] = [
  [
    "one import from a theme is one per feature",
    `import { devSignIn, emailSignIn, googleSignIn, identity, spaces } from "pairz/features/access";`,
    `import { devSignIn } from "pairz/features/dev-sign-in";
import { emailSignIn } from "pairz/features/email-sign-in";
import { googleSignIn } from "pairz/features/google-sign-in";
import { identity } from "pairz/features/identity";
import { spaces } from "pairz/features/spaces";`,
  ],
  [
    "a feature's own old entry, and its front ends",
    `import { chat, tool } from "pairz/features/agents/chat";
import { chatWeb, memoryWeb } from "pairz/features/agents/web";
import { computersTerminal } from "pairz/features/compute/terminal";`,
    `import { chat, tool } from "pairz/features/chat";
import { chatWeb } from "pairz/features/chat/web";
import { memoryWeb } from "pairz/features/memory/web";
import { computersTerminal } from "pairz/features/computers/terminal";`,
  ],
  [
    "`...access` is its three features",
    `import { access, devSignIn } from "pairz/features/access";
const features = [...access, devSignIn];`,
    `import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
import { devSignIn } from "pairz/features/dev-sign-in";
const features = [spaces, identity, contacts, devSignIn];`,
  ],
  [
    "any other use of `access` gets the array",
    `import { access } from "pairz/features/access";
console.log(access.length);`,
    `import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";

const access = [spaces, identity, contacts];
console.log(access.length);`,
    [
      "1: `access` is `[spaces, identity, contacts]`, declared after the import: its uses are as " +
      "written, to check",
    ],
  ],
  [
    "`access` in another scope, a call on it or an object: the array, every use as written",
    `import { access } from "pairz/features/access";
export const features = [...access.filter((f) => f)];
export function check(access: string[]) { return [...access]; }
export const copy = { ...access };`,
    `import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";

const access = [spaces, identity, contacts];
export const features = [...access.filter((f) => f)];
export function check(access: string[]) { return [...access]; }
export const copy = { ...access };`,
    [
      "1: `access` is `[spaces, identity, contacts]`, declared after the import: its uses are as " +
      "written, to check",
    ],
  ],
  [
    "one of `access`'s the file declares itself comes under another name",
    `import { access } from "pairz/features/access";
const start = () => [...access];
const spaces = () => [];`,
    `import { spaces as spacesFeature } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
const start = () => [spacesFeature, identity, contacts];
const spaces = () => [];`,
    ["1: `spaces` is a name the file uses already: imported as `spacesFeature`"],
  ],
  [
    "a feature imported already isn't imported again",
    `import { spaces } from "pairz/features/spaces";
import { access } from "pairz/features/access";
const features = [...access];`,
    `import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
const features = [spaces, identity, contacts];`,
  ],
  [
    "renamed names, in the code too",
    `import { usageFeature } from "pairz/features/billing";
import { chatChannelsPtBR } from "pairz/features/agents/web";
import { accessTerminal } from "pairz/features/access/terminal";
const features = [usageFeature, chatChannelsPtBR, accessTerminal];`,
    `import { usage } from "pairz/features/usage";
import { chatChannelsPtBr } from "pairz/features/chat-channels-pt-br";
import { spacesTerminal } from "pairz/features/spaces/terminal";
const features = [usage, chatChannelsPtBr, spacesTerminal];`,
  ],
  [
    "a rename that could change what the file means (an export's name) keeps the old one",
    `import { usageFeature } from "pairz/features/billing";
export { usageFeature };
export const all = [usageFeature];`,
    `import { usage as usageFeature } from "pairz/features/usage";
export { usageFeature };
export const all = [usageFeature];`,
    [
      "1: `usageFeature` is `usage` now: imported as `usage as usageFeature`, as the file has it " +
      "where a rename could change what it means (a key, an export's name, a declaration of its own)",
    ],
  ],
  [
    "a rename is the import's, not another module's name",
    `import { WhatsAppSection } from "pairz/features/interfaces/contract";
import { WhatsAppSection as WS } from "./ui.tsx";
type Both = [WhatsAppSection, WS];`,
    `import { Section } from "pairz/features/whatsapp/contract";
import { WhatsAppSection as WS } from "./ui.tsx";
type Both = [Section, WS];`,
  ],
  [
    "a new name the file has already keeps the old one",
    `import { terminal } from "pairz/terminal";
import { terminalFeature } from "pairz/features/interfaces";
await terminal({ features: [terminalFeature] });`,
    `import { terminal } from "pairz/terminal";
import { terminal as terminalFeature } from "pairz/features/terminal";
await terminal({ features: [terminalFeature] });`,
  ],
  [
    "the old terminal entry: the host's, and the shell's",
    `import { plain, terminal, terminalShell } from "pairz/features/interfaces/terminal";`,
    `import { plain, terminal } from "pairz/terminal";
import { terminalShell } from "pairz/features/terminal-shell";`,
  ],
  [
    "contracts' types, both `Profile`s",
    `import type { AccountProfile, Profile } from "pairz/features/access/contract";
import { type WhatsAppSection } from "pairz/features/interfaces/contract";
type Both = [AccountProfile, Profile, WhatsAppSection];`,
    `import type { Profile as AccountProfile } from "pairz/features/accounts/contract";
import type { Profile } from "pairz/features/spaces/contract";
import { type Section } from "pairz/features/whatsapp/contract";
type Both = [AccountProfile, Profile, Section];`,
  ],
  [
    "the theme's `Profile` was accounts'",
    `import type { Profile } from "pairz/features/access";`,
    `import type { Profile } from "pairz/features/accounts";`,
  ],
  [
    "computers' code, and Google's tokens",
    `import { computers, googleToken } from "pairz/features/compute";
import { startPool } from "pairz/features/compute/program";`,
    `import { computers } from "pairz/features/computers";
import { googleToken } from "pairz/google";
import { startPool } from "pairz/features/computers";`,
  ],
  [
    "JSR and npm specifiers keep their prefix and version",
    `import { chat, history } from "jsr:@pairz/pairz@1.0.0-rc.96/features/agents";
import { usage } from "npm:pairz@^1.0.0-rc.96/features/billing";`,
    `import { chat } from "jsr:@pairz/pairz@1.0.0-rc.96/features/chat";
import { history } from "jsr:@pairz/pairz@1.0.0-rc.96/features/history";
import { usage } from "npm:pairz@^1.0.0-rc.96/features/usage";`,
  ],
  [
    "re-exports, an alias kept",
    `export { chatWeb, memoryWeb as mine } from "pairz/features/agents/web";
export type { Thread } from "pairz/features/agents/contract";`,
    `export { chatWeb } from "pairz/features/chat/web";
export { memoryWeb as mine } from "pairz/features/memory/web";
export type { Thread } from "pairz/features/chat/contract";`,
  ],
  [
    "a namespace of one feature moves; one of a theme is for a person",
    `import * as chatAll from "pairz/features/agents/chat";
import * as agents from "pairz/features/agents";
const later = await import("pairz/features/access");`,
    `import * as chatAll from "pairz/features/chat";
import * as agents from "pairz/features/agents";
const later = await import("pairz/features/access");`,
    [
      '2: `import * as agents from "pairz/features/agents"`: its names are in several entry points now',
      '3: `import("pairz/features/access")`: its names are in several entry points now',
    ],
  ],
  [
    "`directory.member` is `directoryMember`",
    `import { directory } from "@pairz/directory";
const member = directory.member(dir, org);`,
    `import { directory, directoryMember } from "@pairz/directory";
const member = directoryMember(dir, org);`,
  ],
  [
    "the directory's browser half is its web entry's; its contract keeps its own",
    `import { directoryMember, useOrgs, type Orgs } from "@pairz/directory/contract";
import type { DirectorySettings } from "jsr:@pairz/directory@1.0.0-rc.97/contract";`,
    `import { directoryMember } from "@pairz/directory/contract";
import { useOrgs, type Orgs } from "@pairz/directory/web";
import type { DirectorySettings } from "jsr:@pairz/directory@1.0.0-rc.97/contract";`,
  ],
  [
    "new entries, comments and strings are left as they are",
    `import { chat } from "pairz/features/chat";
// was pairz/features/agents
const where = "pairz/features/agents";`,
    `import { chat } from "pairz/features/chat";
// was pairz/features/agents
const where = "pairz/features/agents";`,
  ],
];

for (const [name, before, after, said = []] of CASES) {
  test(`rewrite: ${name}`, () => {
    const out = rewrite(before + "\n");
    assert.equal(out.text, after + "\n");
    assert.deepEqual(out.said.map((s) => `${s.line}: ${s.text}`), said);
  });
}

const APP: Record<string, string> = {
  "app.ts": `import { models } from "pairz/features/models";
import { chat } from "pairz/features/agents";
import { access, devSignIn } from "pairz/features/access";

export function features() {
  return [models, chat, ...access, devSignIn];
}
`,
  "web.tsx": `import { web } from "pairz/web";
import { chatWeb } from "pairz/features/agents/web";
import { spacesWeb } from "pairz/features/access/web";
import { webShell } from "pairz/features/interfaces/web";

await web({ features: [webShell, chatWeb, spacesWeb] });
`,
  "AGENTS.md": "The features come from `pairz/features/agents`.\n",
  "CHANGELOG.md": "- Imports `pairz/features/agents`.\n",
  "node_modules/x/index.ts": `export * from "pairz/features/agents";\n`,
};

function app(): string {
  const root = tempDir();
  for (const [path, text] of Object.entries(APP)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const read = (root: string, path: string) => readFileSync(join(root, path), "utf8");

test("a dry run says what would change, and writes nothing", () => {
  const root = app();
  const result = migrate(root);
  assert.deepEqual(result.rewritten, ["app.ts", "web.tsx"]);
  assert.deepEqual(result.said, []);
  // Prose is a person's; a CHANGELOG is history, and node_modules isn't the app's.
  assert.deepEqual(result.remaining, [
    "AGENTS.md:1: The features come from `pairz/features/agents`.",
  ]);
  for (const path of Object.keys(APP)) assert.equal(read(root, path), APP[path]);
  assert.match(report(result, true), /Would change 2 files\. Nothing written/);
});

test("an old entry with a version, in an import map, a URL or a require, is listed", () => {
  const root = tempDir();
  const files: Record<string, string> = {
    "deno.json": JSON.stringify({
      imports: { access: "jsr:@pairz/pairz@^1.0.0-rc.97/features/access" },
    }),
    "cdn.tsx": `import { chatWeb } from "https://esm.sh/pairz@1.0.0-rc.97/features/agents/web";\n`,
    "old.cjs": `const { chat } = require("npm:pairz@1.0.0-rc.97/features/agents");\n`,
    "page.svelte":
      `<script>import { chatWeb } from "jsr:@pairz/pairz@1.0.0-rc.97/features/agents/web";</script>\n`,
  };
  for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text);
  const result = migrate(root);
  assert.deepEqual(result.remaining.map((r) => r.split(":")[0]), [
    "cdn.tsx",
    "deno.json",
    "old.cjs",
    "page.svelte",
  ]);
  assert.match(report(result, true), /pins Pairz's version .* needs 1\.0\.0-rc\.98 or later/);
});

test("a run rewrites the app's imports, and a second finds nothing to do", () => {
  const root = app();
  migrate(root, { write: true });
  assert.equal(
    read(root, "app.ts"),
    `import { models } from "pairz/features/models";
import { chat } from "pairz/features/chat";
import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
import { devSignIn } from "pairz/features/dev-sign-in";

export function features() {
  return [models, chat, spaces, identity, contacts, devSignIn];
}
`,
  );
  assert.equal(
    read(root, "web.tsx"),
    `import { web } from "pairz/web";
import { chatWeb } from "pairz/features/chat/web";
import { spacesWeb } from "pairz/features/spaces/web";
import { webShell } from "pairz/features/web-shell";

await web({ features: [webShell, chatWeb, spacesWeb] });
`,
  );
  assert.equal(read(root, "CHANGELOG.md"), APP["CHANGELOG.md"]);
  assert.equal(read(root, "node_modules/x/index.ts"), APP["node_modules/x/index.ts"]);
  assert.deepEqual(migrate(root).rewritten, []);
});
