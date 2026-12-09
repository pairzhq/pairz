/**
 * The one-off move from plugins to features (scripts/plugins-to-features.ts),
 * on a small app as `pairz init` made it before: what moves, what's
 * rewritten, what's left as other tools', and that a dry run writes nothing.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { migrate } from "../plugins-to-features.ts";
import { tempDir, test } from "../../testing/mod.ts";

const OLD: Record<string, string> = {
  "app.ts": `import { identity } from "pairz/plugins/access/identity";
import orders from "#pairz/plugins/orders/mod.ts";

export function plugins() {
  return [identity, orders];
}
`,
  "plugins/orders/plugin.ts": `import { people, type Plugin } from "pairz";

export default { defaults: { allow: people } } satisfies Partial<Plugin>;
`,
  "plugins/orders/plugin.web.ts": `export default { requires: ["web-shell"] };\n`,
  "plugins/orders/actions/order.ship.ts": `// The orders plugin's one Action.
export default { run: () => "plugin.ts" };
`,
  "server.ts": `import { createRuntime, definePlugin } from "pairz";
import { plugins } from "./app.ts";

const settingsPlugin = definePlugin({ name: "settings" });
await createRuntime({ plugins: [...plugins(), settingsPlugin] });
`,
  "front.tsx": `import Markdown from "react-markdown";
import orders from "#pairz/plugins/orders/web.ts";

export const plugins = [orders];
export const Note = () => <Markdown remarkPlugins={[]}>{"x"}</Markdown>;
`,
  "tests/web.test.ts": `import { build } from "esbuild";
import { plugins } from "../app.ts";

await build({ entryPoints: [] });
console.log(plugins());
`,
  "vite.config.ts": `import react from "@vitejs/plugin-react";

export default { plugins: [react()] };
`,
  "package.json": JSON.stringify({
    imports: { "#pairz/plugins/orders/*": "./plugins/orders/*" },
    scripts: { test: 'node --test "plugins/*/tests/*.test.ts"' },
  }),
  "AGENTS.md": "`app.ts` lists the plugins in order.\n",
  "CHANGELOG.md": "- A plugin.\n",
  "node_modules/x/index.ts": `export const definePlugin = 1;\n`,
  ".pairz/build/plugins/orders/mod.ts":
    `import plugin from "../../../../plugins/orders/plugin.ts";\n`,
};

function app(): string {
  const root = tempDir();
  for (const [path, text] of Object.entries(OLD)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const read = (root: string, path: string) => readFileSync(join(root, path), "utf8");

test("a dry run says what would change and writes nothing", () => {
  const root = app();
  const result = migrate(root);
  assert.deepEqual(result.moved, [
    { from: "plugins/", to: "features/" },
    { from: "plugins/orders/plugin.ts", to: "features/orders/feature.ts" },
    { from: "plugins/orders/plugin.web.ts", to: "features/orders/feature.web.ts" },
  ]);
  assert.deepEqual(result.rewritten, [
    "app.ts",
    "features/orders/actions/order.ship.ts",
    "features/orders/feature.ts",
    "front.tsx",
    "package.json",
    "server.ts",
    "tests/web.test.ts",
  ]);
  assert.equal(result.files, 8);
  for (const [path, text] of Object.entries(OLD)) assert.equal(read(root, path), text);
  assert.equal(existsSync(join(root, "features")), false);
});

test("an app's plugins become features: folders, files, names and paths", () => {
  const root = app();
  migrate(root, { write: true });
  assert.equal(existsSync(join(root, "plugins")), false);
  assert.equal(
    read(root, "app.ts"),
    `import { identity } from "pairz/features/access/identity";
import orders from "#pairz/features/orders/mod.ts";

export function features() {
  return [identity, orders];
}
`,
  );
  assert.match(read(root, "features/orders/feature.ts"), /type Feature \}.*Partial<Feature>/s);
  assert.ok(existsSync(join(root, "features/orders/feature.web.ts")));
  assert.equal(
    read(root, "server.ts"),
    `import { createRuntime, defineFeature } from "pairz";
import { features } from "./app.ts";

const settingsFeature = defineFeature({ name: "settings" });
await createRuntime({ features: [...features(), settingsFeature] });
`,
  );
  // A string's path moves; a comment stays, for a person.
  assert.equal(
    read(root, "features/orders/actions/order.ship.ts"),
    `// The orders plugin's one Action.\nexport default { run: () => "feature.ts" };\n`,
  );
  assert.deepEqual(JSON.parse(read(root, "package.json")), {
    imports: { "#pairz/features/orders/*": "./features/orders/*" },
    scripts: { test: 'node --test "features/*/tests/*.test.ts"' },
  });
});

test("other tools' plugins, CHANGELOGs, prose and skipped folders stay", () => {
  const root = app();
  const result = migrate(root, { write: true });
  assert.equal(read(root, "vite.config.ts"), OLD["vite.config.ts"]);
  assert.match(read(root, "front.tsx"), /export const features = \[orders\];.*remarkPlugins/s);
  assert.deepEqual(result.kept, [
    "front.tsx:5: remarkPlugins",
    "vite.config.ts:3: plugins",
  ]);
  // A file that bundles with esbuild and uses the app: its plain `plugins` are Pairz's, to check.
  assert.match(read(root, "tests/web.test.ts"), /import \{ features \}.*features\(\)/s);
  assert.deepEqual(result.checked, [
    "tests/web.test.ts:2: plugins → features",
    "tests/web.test.ts:5: plugins → features",
  ]);
  assert.equal(read(root, "CHANGELOG.md"), OLD["CHANGELOG.md"]);
  assert.equal(read(root, "node_modules/x/index.ts"), OLD["node_modules/x/index.ts"]);
  assert.equal(
    read(root, ".pairz/build/plugins/orders/mod.ts"),
    OLD[".pairz/build/plugins/orders/mod.ts"],
  );
  assert.deepEqual(result.remaining, [
    "AGENTS.md:1: `app.ts` lists the plugins in order.",
    "features/orders/actions/order.ship.ts:1: // The orders plugin's one Action.",
    'vite.config.ts:1: import react from "@vitejs/plugin-react";',
  ]);
});
