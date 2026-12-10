/**
 * `pairz gen --package`: a package of features (Pairz's own, a product
 * package's) gets each feature's entry modules in its own folder, committed:
 * named exports, its contracts re-exported (its web side's by web.ts alone),
 * the runtime by path or by name,
 * and a check that fails while one is stale. These features declare no
 * Action or collection, so no TypeScript compiler is needed.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { folders, GENERATED, identifierOf, modules } from "../folders.ts";
import { generatePackage } from "../generate.ts";
import { tempDir, test } from "../../testing/mod.ts";

/** A package's root with these files in it. */
const pkg = (files: Record<string, string>) => {
  const root = tempDir();
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
};

const FILES = {
  "features/sign-in/feature.ts":
    '/** Sign-in: people say who they are. */\nexport default { requires: ["identity"] };\n',
  "features/sign-in/contract.ts": 'export const COOKIE = "session";\n',
  "features/sign-in/contract.web.ts": "export const signedIn = () => true;\n",
  "features/sign-in/contract.server.ts": 'export const secret = () => "s";\n',
  "features/sign-in/routes/signin/dev.ts": "export default () => new Response();\n",
  "features/sign-in/routes/me.ts": "export default () => new Response();\n",
  "features/sign-in/routes/hooks/[name].ts": "export default () => new Response();\n",
  "features/sign-in/routes/hooks/[name]/over.ts": "export default () => new Response();\n",
  "features/sign-in/routes/files/[...path].ts": "export default () => new Response();\n",
  "features/sign-in/resources/web/names.ts": "export default { person: {} };\n",
  "features/sign-in/views/context/who.ts": 'export default () => "Ana";\n',
  "features/sign-in/tests/sign-in.test.ts": "// Its tests, beside it.\n",
  "features/sign-in/lib/cookie.ts": "export const read = () => undefined;\n",
  // A feature still assembled by hand: left alone.
  "features/manual/mod.ts": 'export default { name: "manual" };\n',
  "features/manual/notes.md": "Anything goes here.\n",
};

const read = (root: string, path: string) => readFileSync(join(root, path), "utf8");

test("a package's feature gets its entries in its folder: by name, with its contract and doc", async () => {
  const root = pkg({ ...FILES, "runtime/mod.ts": "export const defineFeature = (f) => f;\n" });
  await generatePackage(root, { runtime: "runtime/mod.ts" });
  const mod = read(root, "features/sign-in/mod.ts");
  assert.ok(mod.startsWith(GENERATED));
  assert.match(mod, /run `pairz gen --package --runtime runtime\/mod.ts`/);
  assert.match(
    mod,
    /^import \{ defineFeature, type Feature \} from "\.\.\/\.\.\/runtime\/mod.ts";$/m,
  );
  assert.match(
    mod,
    /^export \* from "\.\/contract.ts";\nexport \* from "\.\/contract.server.ts";$/m,
  );
  // What only the browser loads stays out of the server's entry.
  assert.doesNotMatch(mod, /contract\.web\.ts/);
  assert.match(
    mod,
    /\/\*\* Sign-in: people say who they are\. \*\/\nexport const signIn: Feature = defineFeature\(\{/,
  );
  assert.match(mod, /^export default signIn;$/m);
  // Routes nest by folder, \`[name]\` a parameter and \`[...name]\` the rest; a View's folder is a colon.
  assert.match(
    mod,
    /routes: \{\n {4}"\/files\/:path\*": routeFilesPath,\n {4}"\/hooks\/:name\/over": routeHooksNameOver,\n {4}"\/hooks\/:name": routeHooksName,\n {4}"\/me": routeMe,\n {4}"\/signin\/dev": routeSigninDev,/,
  );
  assert.match(mod, /"context:who": viewContextWho,/);
  assert.doesNotMatch(mod, /AppDocuments|tests\//);
  const web = read(root, "features/sign-in/web.ts");
  assert.match(web, /^export \* from "\.\/contract.ts";\nexport \* from "\.\/contract.web.ts";$/m);
  // …and what only the server loads, out of the browser's.
  assert.doesNotMatch(web, /contract\.server\.ts/);
  assert.match(
    web,
    /export const signInWeb: Feature = defineFeature\(\{\n {2}name: "sign-in-web",/,
  );
  // Nothing for the terminal: no entry for it.
  assert.ok(!existsSync(join(root, "features/sign-in/terminal.ts")));
  assert.ok(!existsSync(join(root, "features/manual/web.ts")));
  // Written again, it reads its own entries as the compiler's, not as declarations.
  await generatePackage(root, { runtime: "runtime/mod.ts", check: true });
  assert.equal(folders(root, true).length, 1);
  assert.equal(folders(root).length, 0);
});

test("a product package's entries import pairz by name", async () => {
  const root = pkg({ ...FILES, "deno.json": '{ "imports": { "pairz": "jsr:@pairz/pairz@1" } }' });
  await generatePackage(root);
  assert.match(read(root, "features/sign-in/mod.ts"), /\} from "pairz";\n/);
});

test("the package check fails on an entry that's stale, missing or left behind, and writes nothing", async () => {
  const root = pkg(FILES);
  await assert.rejects(generatePackage(root, { check: true }), /features[\\/]sign-in[\\/]mod.ts/);
  assert.ok(!existsSync(join(root, "features/sign-in/mod.ts")));
  await generatePackage(root);
  await generatePackage(root, { check: true });
  // A declaration more: its entry is stale until it's written again.
  writeFileSync(join(root, "features/sign-in/resources/shared.ts"), "export default {};\n");
  await assert.rejects(generatePackage(root, { check: true }), /Stale.*sign-in[\\/]mod.ts/);
  await generatePackage(root);
  // Its web declarations gone, its web entry is left behind: the check says so, gen removes it.
  rmSync(join(root, "features/sign-in/resources/web"), { recursive: true });
  await assert.rejects(generatePackage(root, { check: true }), /sign-in[\\/]web.ts/);
  assert.ok(existsSync(join(root, "features/sign-in/web.ts")));
  await generatePackage(root);
  assert.ok(!existsSync(join(root, "features/sign-in/web.ts")));
  // A hand-written entry beside generated ones is a misplaced file, as in an app.
  writeFileSync(join(root, "features/sign-in/terminal.ts"), "export default {};\n");
  await assert.rejects(generatePackage(root), /Unexpected declaration .*terminal.ts/);
});

test("a resource kind's folder gathers its entries, a file each, and an entry's input goes on it", () => {
  const root = pkg({
    "features/trips/resources/names.ts": "export default { trip: {} };\n",
    "features/trips/resources/commands/book.ts": "export default { run() {} };\n",
    "features/trips/resources/commands/cancel.ts": "export default { run() {} };\n",
    "features/trips/resources/web/palette/trips.ts": "export default { view: 'trips' };\n",
  });
  const [folder] = folders(root, true);
  const book = join(folder.source, "resources/commands/book.ts");
  const input = { type: "object", properties: {}, additionalProperties: false } as const;
  const files = modules(folder, folder.source, new Map([[book, { schema: input }]]), "pairz");
  const mod = files.get(join(folder.source, "mod.ts"))!;
  assert.match(mod, /^import resourceCommandsBook from "\.\/resources\/commands\/book.ts";$/m);
  assert.ok(
    mod.includes(
      [
        "  resources: {",
        '    "commands": {',
        '      "book": {',
        "        ...resourceCommandsBook,",
        "        input: {",
        '          "type": "object",',
        '          "properties": {},',
        '          "additionalProperties": false',
        "        },",
        "      },",
        '      "cancel": resourceCommandsCancel,',
        "    },",
        '    "names": resourceNames,',
        "  },",
      ].join("\n"),
    ),
    mod,
  );
  // In a host's folder too: that host's.
  assert.match(
    files.get(join(folder.source, "web.ts"))!,
    /resources: \{\n {4}"palette": \{\n {6}"trips": resourcePaletteTrips,\n {4}\},/,
  );
  // A kind is a file of entries or a folder of them: not both.
  writeFileSync(join(root, "features/trips/resources/commands.ts"), "export default {};\n");
  assert.throws(() => folders(root, true), /resources "commands" is both a file and a folder/);
  // A folder in a kind's folder is no declaration.
  rmSync(join(root, "features/trips/resources/commands.ts"));
  mkdirSync(join(root, "features/trips/resources/commands/more"));
  assert.throws(() => folders(root, true), /Unexpected declaration .*commands[\\/]more/);
});

test("a feature's name is the identifier a package exports it by", () => {
  assert.equal(identifierOf("dev-sign-in"), "devSignIn");
  assert.equal(identifierOf("contacts-web"), "contactsWeb");
  assert.equal(identifierOf("mcpClient"), "mcpClient");
});
