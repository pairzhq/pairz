/**
 * `boundaries`, for an app's tests: a feature imports another of the app's
 * features only through its contract.ts, and only one it requires.
 */
import { assertEquals } from "@std/assert";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { defineFeature } from "../runtime/mod.ts";
import { boundaries, tempDir, test } from "./mod.ts";

/** An app's features folder, as files. */
function app(files: Record<string, string>): string {
  const root = join(tempDir(), "features");
  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), source);
  }
  return root;
}

test("an app's feature imports another's contract only, and requires it", () => {
  const root = app({
    "billing/contract.ts": "export type Invoice = { total: number };",
    "billing/lib/money.ts": "export const cents = (n: number) => n * 100;",
    "sales/actions/close.ts": [
      'import type { Invoice } from "../../billing/contract.ts";',
      'import { cents } from "../../billing/lib/money.ts";',
      'import { open } from "../lib/open.ts";',
      '// import { never } from "../../billing/lib/never.ts";',
    ].join("\n"),
    "sales/lib/open.ts": "export const open = 1;",
    "sales/tests/close.test.ts": 'import { cents } from "../../billing/lib/money.ts";',
  });
  const billing = defineFeature({ name: "billing" });
  assertEquals(boundaries({ root, features: [billing, defineFeature({ name: "sales" })] }), [
    `sales/actions/close.ts → ../../billing/contract.ts: "sales" builds on "billing": add it to requires`,
    "sales/actions/close.ts → ../../billing/lib/money.ts: another feature's code; import its contract.ts",
  ]);
  const sales = defineFeature({ name: "sales", requires: ["billing"] });
  assertEquals(boundaries({ root, features: [billing, sales] }), [
    "sales/actions/close.ts → ../../billing/lib/money.ts: another feature's code; import its contract.ts",
  ]);
  // A folder named otherwise is mapped to its feature.
  assertEquals(
    boundaries({
      root,
      features: [defineFeature({ name: "money" }), sales],
      folders: { billing: "money" },
    })
      .length,
    2,
  );
});
