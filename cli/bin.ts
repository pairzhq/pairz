#!/usr/bin/env node
/** Builds feature entry points for an app. Run `pairz gen` in the directory containing app.ts. */
import { watchApp } from "./watch.ts";
import { regenerate } from "./run.ts";
import { resolve } from "node:path";
import process from "node:process";
import { init } from "./init.ts";
import { eject, generate, generatePackage } from "./generate.ts";
import { bundleTo } from "./bundle.ts";
import { docs } from "./docs.ts";

const USAGE = "Usage: pairz gen [--check | --watch | --eject [feature]] | " +
  "pairz gen --package [--runtime <path>] [--check] | pairz init [dir] | " +
  "pairz bundle <entry> --out <file.json> [--single] | pairz docs [topic or name]";

async function main(args: string[]) {
  if (args[0] === "--help" || args[0] === "-h") return console.log(USAGE);
  const root = process.cwd();
  if (args[0] === "docs") return await docs(args.slice(1));
  if (args[0] === "bundle") {
    const [, entry, ...flags] = args;
    const out = flags[flags.indexOf("--out") + 1];
    const known = flags.every((flag, i) =>
      flag === "--out" || flag === "--single" || flags[i - 1] === "--out"
    );
    if (entry && !entry.startsWith("--") && flags.includes("--out") && out && known) {
      return await bundleTo(root, entry, out, { single: flags.includes("--single") });
    }
  }
  // A package's features, each entry written into its folder: Pairz's own name the runtime's path.
  const flags = args[0] === "gen" ? args.slice(1) : args;
  if (flags.includes("--package")) {
    const runtime = flags[flags.indexOf("--runtime") + 1];
    const known = flags.every((flag, i) =>
      ["--package", "--check", "--runtime"].includes(flag) || flags[i - 1] === "--runtime"
    );
    if (known && (!flags.includes("--runtime") || (runtime && !runtime.startsWith("--")))) {
      return await generatePackage(root, {
        check: flags.includes("--check"),
        ...flags.includes("--runtime") ? { runtime } : {},
      });
    }
    throw new Error(USAGE);
  }
  const [command = "gen", option, name, ...rest] = args[0]?.startsWith("--")
    ? ["gen", ...args]
    : args;
  if (command === "init" && !name) {
    const dir = resolve(root, option ?? ".");
    init(dir);
    return regenerate(dir, import.meta.url);
  }
  if (command === "gen" && option === "--eject" && !rest.length) {
    await eject(root, name);
    return regenerate(root, import.meta.url);
  }
  if (command === "gen" && !name) {
    if (!option || option === "--check") return await generate(root, option === "--check");
    if (option === "--watch") return watchApp(root, import.meta.url);
  }
  throw new Error(USAGE);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
