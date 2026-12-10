import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { specifier } from "../cli/folders.ts";
import { template } from "../cli/template.ts";
import { runtime, tempDir, test } from "./mod.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const cli = join(root, "cli", "mod.ts");
const fixture = join(root, "testing", "fixtures", "compiler");
const args = runtime === "deno"
  ? ["run", "-A", "--cached-only", "--node-modules-dir=manual", cli]
  : [cli];
const read = (dir: string, path: string) =>
  readFileSync(join(dir, path), "utf8").replaceAll("\r\n", "\n");

function app(copy = true) {
  const dir = tempDir();
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "junction");
  if (copy) {
    cpSync(fixture, dir, { recursive: true });
    const files = template("local", "app");
    for (const name of ["tsx.ts", "tsx-hooks.ts", "tsconfig.json"]) {
      writeFileSync(join(dir, name), files[name]);
    }
  }
  return dir;
}

function run(dir: string, command: string, args: string[], fails = false) {
  const child = spawnSync(command, args, { cwd: dir, encoding: "utf8" });
  if (child.error) throw child.error;
  const output = child.stdout + child.stderr;
  if (fails) assert.notEqual(child.status, 0, output);
  else assert.equal(child.status, 0, output);
  return output;
}

const gen = (dir: string, flags: string[] = [], fails = false) =>
  run(dir, process.execPath, [...args, "gen", ...flags], fails);
const verify = (dir: string) =>
  run(
    dir,
    process.execPath,
    runtime === "deno" ? [...args.slice(0, -1), "verify.ts"] : ["verify.ts"],
  );
const tsc = (dir: string, fails = false) =>
  run(dir, "node", [join(root, "node_modules/typescript/bin/tsc"), "--noEmit"], fails);
const host = ".pairz/build/features/orders";

test("gen assembles each host and gets the names of the composed app, including hand-written features", () => {
  const dir = app();
  gen(dir);
  for (const entry of ["mod", "web", "terminal"]) {
    assert.equal(
      read(dir, host + "/" + entry + ".ts"),
      read(fixture, "snapshots/" + entry + ".snap"),
    );
  }
  assert.equal(read(dir, "pairz-env.d.ts"), read(fixture, "snapshots/names.snap"));
  assert.ok(!existsSync(join(dir, ".pairz/build/features/manual")));
  assert.equal(
    specifier("..\\..\\features\\orders\\actions\\order.ship.ts"),
    "../../features/orders/actions/order.ship.ts",
  );
  tsc(dir);
  verify(dir);
  writeFileSync(
    join(dir, "typo.ts"),
    'import type { Runtime } from "pairz";\ndeclare const r: Runtime;\nr.call("oder.ship");\n',
  );
  // The error lists the names, and says what to do when the name is new: run gen.
  assert.match(tsc(dir, true), /"oder.ship"' is not assignable[^\n]*RunPairzGenIfNew/);
});

test("check writes the ignored build, fails on stale or missing names without writing them, and reports invalid input files", () => {
  const dir = app();
  gen(dir);
  const names = read(dir, "pairz-env.d.ts");
  // A fresh clone has the names it committed and no build.
  rmSync(join(dir, ".pairz"), { recursive: true });
  gen(dir, ["--check"]);
  assert.equal(read(dir, host + "/mod.ts"), read(fixture, "snapshots/mod.snap"));
  // Check rewrites a build another checkout left too.
  rmSync(join(dir, host, "web.ts"));
  writeFileSync(join(dir, host, "old.ts"), "");
  gen(dir, ["--check"]);
  assert.ok(existsSync(join(dir, host, "web.ts")));
  assert.ok(!existsSync(join(dir, host, "old.ts")));
  writeFileSync(join(dir, "pairz-env.d.ts"), "// old");
  assert.match(gen(dir, ["--check"], true), /pairz-env.d.ts is stale/);
  assert.equal(read(dir, "pairz-env.d.ts"), "// old");
  rmSync(join(dir, "pairz-env.d.ts"));
  assert.match(gen(dir, ["--check"], true), /pairz-env.d.ts is stale or missing/);
  assert.ok(!existsSync(join(dir, "pairz-env.d.ts")));
  gen(dir);
  assert.equal(read(dir, "pairz-env.d.ts"), names);
  for (const path of ["actions/ship.ts", "collections/README.md", "adapters/local.ts"]) {
    const file = join(dir, "features/orders", path);
    writeFileSync(file, "");
    assert.match(gen(dir, ["--check"], true), /Unexpected declaration/);
    rmSync(file);
  }
  writeFileSync(
    join(dir, "features/orders/views/web/screen/orders.tsx"),
    "export const screen = 1;",
  );
  assert.match(gen(dir, ["--check"], true), /default/i);
});

test("check compares the app's own names, and not a name a newer Pairz adds", () => {
  const dir = app();
  gen(dir);
  const names = read(dir, "pairz-env.d.ts");
  // Made on a Pairz before identity's `person.rename` and its `credential` collection.
  const older = names.replace('"person.rename" | ', "").replace('"credential" | ', "")
    .replace('"credential.actor" | ', "").replace('      "credential": "identity";\n', "");
  assert.notEqual(older, names);
  writeFileSync(join(dir, "pairz-env.d.ts"), older);
  gen(dir, ["--check"]);
  assert.equal(read(dir, "pairz-env.d.ts"), older);
  // A name of the app's own that's stale (its Action, renamed) still fails it.
  writeFileSync(join(dir, "pairz-env.d.ts"), older.replace('"order.ship"', '"order.send"'));
  assert.match(gen(dir, ["--check"], true), /pairz-env.d.ts is stale/);
  // So does one missing (the hand-written feature's View), and gen writes them all.
  writeFileSync(join(dir, "pairz-env.d.ts"), older.replace('"order.history" | ', ""));
  assert.match(gen(dir, ["--check"], true), /pairz-env.d.ts is stale/);
  gen(dir);
  assert.equal(read(dir, "pairz-env.d.ts"), names);
  // Made before the lists ended with RunPairzGenIfNew: still current, and gen adds it.
  const unhinted = names.replaceAll(' | import("pairz").RunPairzGenIfNew', "");
  assert.notEqual(unhinted, names);
  writeFileSync(join(dir, "pairz-env.d.ts"), unhinted);
  gen(dir, ["--check"]);
  assert.equal(read(dir, "pairz-env.d.ts"), unhinted);
  gen(dir);
  assert.equal(read(dir, "pairz-env.d.ts"), names);
});

test("gen writes SURFACE.md of the app's own features, the same each run, and check keeps it current", () => {
  const dir = app();
  gen(dir);
  const surface = read(dir, "SURFACE.md");
  assert.equal(surface, read(fixture, "snapshots/surface.snap"));
  // The features in features/, generated or by hand; not Pairz's identity, which app.ts lists first.
  assert.match(surface, /^## `manual`$/m);
  assert.doesNotMatch(surface, /identity|person\.rename/);
  const written = statSync(join(dir, "SURFACE.md")).mtimeMs;
  gen(dir);
  gen(dir, ["--check"]);
  assert.equal(statSync(join(dir, "SURFACE.md")).mtimeMs, written);
  // An Action added: check fails until gen runs, then the file has it, and what its code does as a
  // grant.
  writeFileSync(
    join(dir, "features/orders/actions/order.cancel.ts"),
    `import { defineAction, grant, inPerson } from "pairz";

export default defineAction({
  allow: inPerson,
  run: (ctx, { id }: { id: string }) =>
    ctx.as(grant("orders.cancel")).db.collection("order").deleteOne({ _id: id }),
});
`,
  );
  assert.match(gen(dir, ["--check"], true), /is stale or missing\. Run pairz gen\./);
  gen(dir);
  gen(dir, ["--check"]);
  const added = read(dir, "SURFACE.md");
  assert.ok(added.includes(
    "- Action `order.cancel`: person ✓ · agent ✗ · contact ✗ · public ✗ · key ✗\n",
  ));
  assert.ok(added.includes(
    '- `actions/order.cancel.ts`: `.as(grant("orders.cancel"))`\n',
  ));
  // Committed without it: check fails, and leaves it as it was.
  writeFileSync(join(dir, "SURFACE.md"), surface);
  assert.match(gen(dir, ["--check"], true), /SURFACE\.md is stale or missing\. Run pairz gen\./);
  assert.equal(read(dir, "SURFACE.md"), surface);
  // A change no name shows: who may ship an order. The names pass; the surface doesn't.
  gen(dir);
  const ship = "features/orders/actions/order.ship.ts";
  writeFileSync(
    join(dir, ship),
    read(dir, ship).replace(
      'import { defineAction } from "pairz";',
      'import { defineAction, inPerson } from "pairz";',
    )
      .replace(
        "export default defineAction({",
        "export default defineAction({\n  allow: inPerson,",
      ),
  );
  assert.match(gen(dir, ["--check"], true), /SURFACE\.md is stale/);
  gen(dir);
  assert.match(
    read(dir, "SURFACE.md"),
    /^- Action `order\.ship`: person ✓ · agent ✗ · contact ✗ · public ✗ · key ✗ · tool `ship_order`$/m,
  );
});

test("gen warns of an Action that writes off the record and says no reason; check fails until it does", () => {
  const dir = app();
  const file = "features/orders/actions/order.note.ts";
  writeFileSync(
    join(dir, file),
    `import { defineAction } from "pairz";

export default defineAction({
  record: false,
  run: (ctx, { id, note }: { id: string; note: string }) =>
    ctx.db.collection("order").updateOne({ _id: id }, { $set: { note } }),
});
`,
  );
  const said =
    /These Actions write with `record: false`, and say no reason:\n- features\/orders\/actions\/order\.note\.ts\n/;
  assert.match(gen(dir), said);
  assert.match(gen(dir, ["--check"], true), said);
  writeFileSync(
    join(dir, file),
    read(dir, file).replace(
      "  record: false,",
      "  // Working state: a note while it's being written.\n  record: false,",
    ),
  );
  assert.doesNotMatch(gen(dir), /say no reason/);
  gen(dir, ["--check"]);
  assert.match(
    read(dir, "SURFACE.md"),
    /^- Action `order\.note`: .* · writes off the record: Working state: a note while it's being written\.$/m,
  );
});

test("gen writes each feature's lib/ CSS as the module beside it, which check keeps current", async () => {
  const dir = app();
  const css = join(dir, "features/orders/lib/orders.css");
  const module = css + ".ts";
  // Its opening doc comment is for whoever edits it; the rest is its text, as it's written.
  writeFileSync(
    css,
    '/**\n * Orders\' layout.\n */\n\n.o::before { content: "`${a}` \\201C"; }\r\n',
  );
  gen(dir);
  const text = (await import(pathToFileURL(module).href)).default;
  assert.equal(text, '\n.o::before { content: "`${a}` \\201C"; }\n');
  // A changed .css: check fails, and leaves its module as it was.
  const written = read(dir, "features/orders/lib/orders.css.ts");
  writeFileSync(css, ".o { color: var(--primary); }\n");
  assert.match(gen(dir, ["--check"], true), /orders\.css\.ts is stale/);
  assert.equal(read(dir, "features/orders/lib/orders.css.ts"), written);
  gen(dir);
  gen(dir, ["--check"]);
  // A .css gone: so is its module.
  rmSync(css);
  assert.match(gen(dir, ["--check"], true), /orders\.css\.ts is stale/);
  gen(dir);
  assert.ok(!existsSync(module));
});

test("check rebuilds a changed type's schemas, and schema diagnostics leave all generated files alone", () => {
  const dir = app();
  gen(dir);
  const mod = host + "/mod.ts";
  const contract = "features/orders/contract.ts";
  const original = read(dir, contract);
  writeFileSync(join(dir, contract), original.replace("@minimum 1", "@minimum 3"));
  gen(dir, ["--check"]);
  assert.match(read(dir, mod), /"minimum": 3/);
  const extra = join(dir, host, "unreconciled.ts");
  writeFileSync(extra, "");
  writeFileSync(join(dir, contract), original.replace("quantity: number", "quantity: Date"));
  for (const flags of [[], ["--check"], ["--eject", "orders"]]) {
    const output = gen(dir, flags, true);
    assert.match(output, /invoice.issue.ts: input.quantity: Date/);
    assert.match(output, /invoice.ts: schema.quantity: Date/);
    assert.ok(existsSync(extra));
    assert.match(read(dir, mod), /"minimum": 3/);
    assert.ok(!existsSync(join(dir, "features/orders/mod.ts")));
  }
});

test("eject keeps the app's imports working and gen leaves both hand-written features alone", () => {
  const dir = app();
  gen(dir);
  gen(dir, ["--eject", "orders"]);
  const path = "features/orders/mod.ts";
  assert.match(read(dir, path), /from "\.\/actions\/order.ship.ts"/);
  assert.ok(!existsSync(join(dir, host)));
  const names = statSync(join(dir, "pairz-env.d.ts")).mtimeMs;
  const ejected = statSync(join(dir, path)).mtimeMs;
  gen(dir);
  gen(dir, ["--check"]);
  assert.equal(statSync(join(dir, "pairz-env.d.ts")).mtimeMs, names);
  assert.equal(statSync(join(dir, path)).mtimeMs, ejected);
  tsc(dir);
  verify(dir);
});

test("watch reloads the app's imported collection when its query changes", async () => {
  const dir = app();
  // Its own process group: what gen starts (an import map, a type's schema) stops with it, and
  // writes nothing into the directory as it's removed.
  const child = spawn(process.execPath, [...args, "gen", "--watch"], {
    cwd: dir,
    stdio: "ignore",
    detached: process.platform !== "win32",
  });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  const waitFor = async (word: string, output = "pairz-env.d.ts") => {
    const file = join(dir, output);
    const until = Date.now() + 12000;
    while (Date.now() < until) {
      if (existsSync(file) && readFileSync(file, "utf8").includes(word)) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.fail("watch did not generate " + word);
  };
  try {
    await waitFor("order.pending");
    const path = "features/orders/collections/order.ts";
    writeFileSync(join(dir, path), read(dir, path).replace("pending:", "unshipped:"));
    await waitFor("order.unshipped");
    const contract = "features/orders/contract.ts";
    const source = read(dir, contract);
    writeFileSync(join(dir, "invoice.ts"), source);
    writeFileSync(join(dir, contract), 'export type { Invoice, OrderId } from "../../invoice.ts";');
    writeFileSync(join(dir, "invoice.ts"), source.replace("@minimum 1", "@minimum 4"));
    await waitFor('"minimum": 4', host + "/mod.ts");
    writeFileSync(join(dir, "invoice.ts"), source.replace("@minimum 1", "@minimum 5"));
    await waitFor('"minimum": 5', host + "/mod.ts");
  } finally {
    try {
      if (process.platform !== "win32" && child.pid) process.kill(-child.pid, "SIGTERM");
      else child.kill();
    } catch { /* already gone */ }
    await exited;
  }
});

test("init uses the linked local package offline and makes a working checked TypeScript app", () => {
  const dir = app(false);
  run(dir, process.execPath, [...args, "init", dir]);
  // Named as its directory, on this version or a later compatible one.
  const made = JSON.parse(read(dir, "package.json"));
  assert.equal(made.name, basename(dir));
  assert.equal(made.dependencies.pairz, "^" + JSON.parse(read(root, "package.json")).version);
  // Quiet on Node 24: the server loads .env itself (--env-file-if-exists says when there's none),
  // and SQLite's experimental warning is off wherever the app runs.
  for (const command of [made.scripts.start, made.scripts.test, read(dir, "dev.ts")]) {
    assert.match(command, /--disable-warning=ExperimentalWarning/);
    assert.doesNotMatch(command, /--env-file/);
  }
  gen(dir, ["--check"]);
  tsc(dir);
  run(dir, "node", ["--import", "./tsx.ts", "--test", "tests/orders.test.ts"]);
  assert.match(run(dir, process.execPath, [...args, "init"], true), /empty directory/);
});

test("the npm entry dispatches through a symlink on early Node 24 and stays inert on import", () => {
  const dir = app(false);
  const entry = join(dir, "pairz.ts");
  // Windows npm uses a command shim, while POSIX uses a file symlink.
  const bin = process.platform === "win32" ? cli : entry;
  if (bin === entry) symlinkSync(cli, entry, "file");
  // Run the installed entry's code with the same missing metadata as Node 24.0 and 24.1.
  const hook = join(dir, "early-node.mjs");
  writeFileSync(
    hook,
    `import { registerHooks } from "node:module";
    registerHooks({load(url, context, next) {
      const loaded = next(url, context);
      if (url === ${JSON.stringify(new URL("../cli/mod.ts", import.meta.url).href)}) {
        return {...loaded, source: String(loaded.source).replaceAll("import.meta.main", "undefined")};
      }
      return loaded;
    }});`,
  );
  assert.match(
    run(dir, "node", ["--import", pathToFileURL(hook).href, bin, "unknown"], true),
    /Usage: pairz/,
  );
  const importer = join(dir, "import.mjs");
  writeFileSync(
    importer,
    `import ${JSON.stringify(new URL("../cli/mod.ts", import.meta.url).href)};`,
  );
  run(dir, "node", ["--import", pathToFileURL(hook).href, importer, "unknown"]);
});
