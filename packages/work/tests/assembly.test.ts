/**
 * Work's features are laid out as an app's (`features/<name>/`, a file per
 * declaration), and `pairz gen` assembles them into `.pairz/build/`, which
 * the package ships: this fails when a declaration changed and the assembly
 * didn't (run `deno run -A ../../cli/mod.ts gen` here), or its committed
 * `SURFACE.md` (what its features let callers do) is stale. It runs gen and
 * compares, leaving them as it found them. On Deno, which loads the web
 * Views' TSX as the compiler links them.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { runtime, test } from "pairz/testing";

const home = fileURLToPath(new URL("../", import.meta.url));
const build = join(home, ".pairz", "build");
const cli = fileURLToPath(new URL("../../../cli/mod.ts", import.meta.url));

/** Every file of the assembly, by its path, with what it says, and the surface beside it. */
const assembly = () =>
  new Map(
    readdirSync(build, { recursive: true, encoding: "utf8" }).map((path) => join(build, path))
      .filter((path) => statSync(path).isFile()).concat(join(home, "SURFACE.md"))
      .map((path) => [path, readFileSync(path, "utf8")]),
  );

test({
  name: "the package's assembly and its SURFACE.md are what pairz gen makes of its folders",
  ignore: runtime !== "deno",
  fn: () => {
    const shipped = assembly();
    const run = spawnSync(process.execPath, ["run", "-A", cli, "gen"], {
      cwd: home,
      encoding: "utf8",
    });
    const made = assembly();
    // As it was, whatever gen made of it.
    for (const path of made.keys()) if (!shipped.has(path)) rmSync(path);
    for (const [path, text] of shipped) writeFileSync(path, text);
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.deepEqual(made, shipped, "Run `deno run -A ../../cli/mod.ts gen` in packages/work.");
  },
});
