/**
 * Work's plugins are laid out as an app's (`plugins/<name>/`, a file per
 * declaration), and `pairz gen` assembles them into `.pairz/build/`, which
 * the package ships: this fails when a declaration changed and the assembly
 * didn't (run `deno run -A ../../cli/mod.ts gen` here). On Deno, which loads
 * the web Views' TSX as the compiler links them.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { runtime, test } from "pairz/testing";

const home = fileURLToPath(new URL("../", import.meta.url));
const cli = fileURLToPath(new URL("../../../cli/mod.ts", import.meta.url));

test({
  name: "the package's assembly is what pairz gen makes of its folders",
  ignore: runtime !== "deno",
  fn: () => {
    const run = spawnSync(process.execPath, ["run", "-A", cli, "gen", "--check"], {
      cwd: home,
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stdout + run.stderr);
  },
});
