/**
 * Proves a change left Pairz's features as they were: every feature that a
 * baseline (a git ref, `origin/main` unless `--base` says) exports, and the
 * working tree's, compared by name.
 *
 *   deno run -A scripts/same-features.ts                  # every feature, against origin/main
 *   deno run -A scripts/same-features.ts contacts identity  # only these, by feature name
 *   deno run -A scripts/same-features.ts --base v1.0.0-rc.97 [--tmp <dir>] [--verbose]
 *
 * Each tree is read in a Deno process of its own, as that tree resolves its
 * imports: the baseline is extracted with `git archive` into a temporary
 * folder (`--tmp`, else the system's), removed after. A tree's features are
 * those its entry points export (`deno.json`'s `exports` under
 * `./features/`, and every entry of each `packages/<name>/deno.json`):
 * features, and arrays of them; a function that makes one isn't compared.
 *
 * For each feature, two things must be the same:
 *
 * - `describe(feature)`, by that tree's `runtime/describe.ts`: its
 *   collections with their schemas, indexes, named queries (inputs and
 *   callers) and flags, its Actions with their inputs and who may call
 *   them (probed by kind of caller), events, Views, routes, resources by
 *   entry, adapters, Processors, schedules, its startup check…;
 * - its data: the feature object as JSON, a function as `ƒ`, for what
 *   `describe` doesn't show (a resource entry's values, `defaults`, an
 *   Action's other options). What `describe` shows whole is left out.
 *
 * JSON Schema doesn't order a schema's `required` and `enum`, nor its
 * `anyOf` and `oneOf`, and the compiler sorts them, so they're compared as
 * sets; so is a collection's `fields` (its properties' names). An enum
 * without a `type` is the same as one with it when that type takes every
 * member, `{ enum: ["a", "b"] }` and `{ type: "string", enum: ["a", "b"] }`
 * (all strings with `string`, all numbers with `number`, all whole numbers
 * with `integer`): what a type gives for a bare enum written by hand. Each
 * one taken as the same is counted and printed. Every entry point's exports
 * (values and types, by `deno doc`) must still be there: in the entry, or
 * where `scripts/themes-to-features.ts` moves an app's imports of it (an
 * entry removed since, or a name that left one).
 *
 * Prints each difference, by feature and path, and exits 1 on any, on a
 * baseline feature or export the working tree lacks, and on a feature it
 * adds. A tree that can't be read (an entry that doesn't import, `deno doc`
 * failing) is no difference: it prints what failed and exits 2. `--dump
 * <root>` prints one tree's reading as JSON (what each side runs).
 *
 * Both trees are read from their real paths: a workspace's members (the
 * packages, resolving `pairz` to the tree's own) are found only when the
 * root's path and theirs agree, and the system's temporary folder may be a
 * link (`/var` to `/private/var` on macOS).
 */
import { parseArgs } from "@std/cli";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** What a feature declares, besides its name: what makes an object one. */
const KEYS = [
  "collections",
  "actions",
  "events",
  "processors",
  "views",
  "resources",
  "adapters",
  "schedules",
  "routes",
  "who",
  "guard",
  "workers",
  "check",
  "requires",
  "defaults",
  "labels",
];

type Feature = { name: string } & Record<string, unknown>;

const isFeature = (value: unknown): value is Feature =>
  !!value && typeof value === "object" && !Array.isArray(value) &&
  typeof (value as Feature).name === "string" && KEYS.some((key) => key in (value as object));

/** One tree's reading. */
export type Dump = {
  /** Each feature, by name: where it's exported, its declaration and its data. */
  features: Record<string, { from: string[]; describe: unknown; data: unknown }>;
  /** Each entry point (`pairz/features/spaces`), with every name it exports. */
  exports: Record<string, string[]>;
  /** What couldn't be read. */
  failures: string[];
};

const readJson = async (path: string) => JSON.parse(await Deno.readTextFile(path));

/**
 * The entry points, `[name as imported, file, whether its features count]`: Pairz's (those under
 * `./features/` export features) and the packages'.
 */
async function entriesOf(root: string): Promise<[string, string, boolean][]> {
  const entries: [string, string, boolean][] = [];
  const own = await readJson(join(root, "deno.json"));
  const npm = (await readJson(join(root, "package.json"))).name as string;
  for (const [key, path] of Object.entries(own.exports as Record<string, string>)) {
    entries.push([npm + key.slice(1), join(root, path), key.startsWith("./features/")]);
  }
  const packages = join(root, "packages");
  const homes = [];
  for (const entry of existsSync(packages) ? Deno.readDirSync(packages) : []) {
    if (entry.isDirectory) homes.push(join(packages, entry.name));
  }
  for (const home of homes.sort()) {
    const config = await readJson(join(home, "deno.json")).catch(() => undefined);
    for (const [key, path] of Object.entries((config?.exports ?? {}) as Record<string, string>)) {
      entries.push([config.name + key.slice(1), join(home, path), true]);
    }
  }
  return entries;
}

/** A value as JSON: functions as `ƒ`; maps and sets as objects and lists. */
const plain = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value, (_key, v) =>
      typeof v === "function"
        ? "ƒ"
        : typeof v === "bigint"
        ? String(v)
        : v instanceof Map
        ? Object.fromEntries(v)
        : v instanceof Set
        ? [...v]
        : v) ?? "null",
  );

/** A feature's data, without what `describe` shows whole (schemas, inputs, descriptions, indexes). */
function dataOf(feature: Feature): unknown {
  const data = plain(feature) as Record<string, Record<string, Record<string, unknown>>>;
  for (const def of Object.values(data.collections ?? {})) {
    delete def.schema;
    delete def.indexes;
    for (const query of Object.values((def.queries ?? {}) as Record<string, unknown>)) {
      if (query && typeof query === "object") {
        delete (query as Record<string, unknown>).input;
        delete (query as Record<string, unknown>).description;
      }
    }
  }
  for (const def of Object.values(data.actions ?? {})) {
    delete def.input;
    delete def.description;
  }
  for (const def of Object.values(data.events ?? {})) {
    delete def.schema;
    delete def.description;
  }
  return data;
}

/** Reads the tree at `root`: run in a process of its own, with that tree's imports. */
async function dump(root: string): Promise<Dump> {
  const { describe } = await import(pathToFileURL(join(root, "runtime/describe.ts")).href);
  const out: Dump = { features: {}, exports: {}, failures: [] };
  const found = new Map<string, { feature: Feature; from: string[] }>();
  const entries = await entriesOf(root);
  for (const [name, file] of entries.filter(([, , features]) => features)) {
    let module: Record<string, unknown>;
    try {
      module = await import(pathToFileURL(file).href);
    } catch (error) {
      out.failures.push(`${name}: can't be imported: ${(error as Error).message}`);
      continue;
    }
    for (const [key, value] of Object.entries(module)) {
      const at = `${name}#${key}`;
      for (const feature of (Array.isArray(value) ? value : [value]).filter(isFeature)) {
        const had = found.get(feature.name);
        if (!had) found.set(feature.name, { feature, from: [at] });
        else if (had.feature === feature) had.from.push(at);
        else {
          out.failures.push(
            `two different features are named "${feature.name}": ${had.from[0]} and ${at}`,
          );
        }
      }
    }
  }
  const described = await Promise.all(
    [...found.values()].map(async ({ feature }) => await describe(feature)),
  );
  [...found.values()].forEach(({ feature, from }, i) => {
    out.features[feature.name] = {
      from: from.sort(),
      describe: plain(described[i]),
      data: dataOf(feature),
    };
  });
  // Every name each entry exports, types too.
  const doc = await new Deno.Command(Deno.execPath(), {
    args: ["doc", "--json", ...new Set(entries.map(([, file]) => file))],
    cwd: root,
    stdout: "piped",
    stderr: "piped",
  }).output();
  if (!doc.success) {
    out.failures.push(`deno doc failed: ${errorOf(new TextDecoder().decode(doc.stderr))}`);
  } else {
    const nodes = JSON.parse(new TextDecoder().decode(doc.stdout)).nodes as Record<
      string,
      { symbols?: { name: string }[] }
    >;
    for (const [name, file] of entries) {
      const symbols = nodes[pathToFileURL(file).href]?.symbols ?? [];
      out.exports[name] = [...new Set(symbols.map((s) => s.name))].sort();
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Comparing

/** Arrays whose order means nothing, by the key that holds them. */
const UNORDERED = new Set(["required", "enum", "anyOf", "oneOf", "fields"]);

/** A value with its unordered arrays sorted, so only what they hold is compared. */
function normal(value: unknown, key?: string): unknown {
  if (Array.isArray(value)) {
    const items = value.map((item) => normal(item));
    return key && UNORDERED.has(key)
      ? items.sort((a, b) => {
        const [x, y] = [JSON.stringify(a), JSON.stringify(b)];
        return x < y ? -1 : x > y ? 1 : 0;
      })
      : items;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, normal(v, k)]),
    );
  }
  return value;
}

const short = (value: unknown) => {
  const text = value === undefined ? "(none)" : JSON.stringify(value);
  return text.length > 140 ? text.slice(0, 137) + "…" : text;
};

/** The key that names each item of a list of declarations (`name`, `type`, `path`…), if one does. */
function keyOf(a: unknown[], b: unknown[]): string | undefined {
  const all = [...a, ...b];
  if (!all.length || !all.every((x) => x && typeof x === "object" && !Array.isArray(x))) return;
  return ["name", "type", "path", "collection", "kind"].find((key) =>
    all.every((x) => typeof (x as Record<string, unknown>)[key] === "string") &&
    new Set(a.map((x) => (x as Record<string, unknown>)[key])).size === a.length &&
    new Set(b.map((x) => (x as Record<string, unknown>)[key])).size === b.length
  );
}

/** Whether `typed` is `bare` with a `type` that takes each of its enum's members. */
function typedEnum(typed: Record<string, unknown>, bare: Record<string, unknown>): boolean {
  if (!("type" in typed) || "type" in bare || !Array.isArray(typed.enum)) return false;
  if (JSON.stringify(typed.enum) !== JSON.stringify(bare.enum)) return false;
  const takes = {
    string: (v: unknown) => typeof v === "string",
    number: (v: unknown) => typeof v === "number",
    integer: (v: unknown) => Number.isInteger(v),
  }[String(typed.type)];
  return !!takes && typed.enum.every(takes);
}

/**
 * Every difference between `a` (before) and `b` (now), as `path: before → now`. An enum with a
 * `type` that takes all its members is the same as without it: its path goes into `normalized`.
 */
export function differences(
  a: unknown,
  b: unknown,
  path = "",
  normalized: string[] = [],
): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  const out: string[] = [];
  const object = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  if (Array.isArray(a) && Array.isArray(b)) {
    const key = keyOf(a, b);
    if (key) {
      const before = new Map(a.map((x) => [(x as Record<string, string>)[key], x]));
      const now = new Map(b.map((x) => [(x as Record<string, string>)[key], x]));
      for (const name of [...new Set([...before.keys(), ...now.keys()])].sort()) {
        out.push(...differences(before.get(name), now.get(name), `${path}[${name}]`, normalized));
      }
      return out;
    }
    if (a.length === b.length) {
      a.forEach((x, i) => out.push(...differences(x, b[i], `${path}[${i}]`, normalized)));
      return out;
    }
  } else if (object(a) && object(b)) {
    if (typedEnum(a, b) || typedEnum(b, a)) {
      normalized.push(path || "(whole)");
      const { type: _, ...untyped } = "type" in a ? a : b;
      return differences("type" in a ? untyped : a, "type" in b ? untyped : b, path, normalized);
    }
    for (const key of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      out.push(...differences(a[key], b[key], path ? `${path}.${key}` : key, normalized));
    }
    return out;
  }
  return [`${path || "(whole)"}: ${short(a)} → ${short(b)}`];
}

/** A tool's output from its first error on, without colors or the warnings before it. */
function errorOf(text: string): string {
  // deno-lint-ignore no-control-regex
  const plain = text.replace(/\x1b\[[0-9;]*m/g, "").trim();
  const at = plain.search(/^error/m);
  return at < 0 ? plain : plain.slice(at);
}

/**
 * Where a name an entry exported went (it, or the entry, removed since), as `[entry, name]`s
 * (none: nowhere); undefined for an entry that wasn't moved.
 */
export type Moved = (entry: string, name: string) => [string, string][] | undefined;

/**
 * What differs between two readings, by feature; only `names` when given. Each enum taken as the
 * same as its typed form goes into `normalized`, as `feature: part path`. A removed entry, or a
 * name an entry no longer exports, is no difference when every name is where `moved` says.
 */
export function compare(
  before: Dump,
  now: Dump,
  names: string[] = [],
  normalized: string[] = [],
  moved: Moved = () => undefined,
): string[] {
  const out: string[] = [];
  const wanted = (name: string) => !names.length || names.includes(name);
  const all = new Set([...Object.keys(before.features), ...Object.keys(now.features)]);
  for (const name of [...all].sort().filter(wanted)) {
    const [was, is] = [before.features[name], now.features[name]];
    if (!is) {
      out.push(`${name}: missing (exported before by ${was.from.join(", ")})`);
      continue;
    }
    if (!was) {
      out.push(`${name}: new (exported by ${is.from.join(", ")})`);
      continue;
    }
    for (const part of ["describe", "data"] as const) {
      const same: string[] = [];
      for (const line of differences(normal(was[part]), normal(is[part]), "", same)) {
        out.push(`${name}: ${part} ${line}`);
      }
      normalized.push(...same.map((path) => `${name}: ${part} ${path}`));
    }
  }
  if (names.some((name) => !all.has(name))) {
    out.push(`no feature named ${names.filter((name) => !all.has(name)).join(", ")}`);
  }
  // An entry's names: those of the entries that exported the features asked about, or all.
  const entries = new Set(
    Object.entries(before.features).filter(([name]) => wanted(name))
      .flatMap(([, f]) => f.from.map((at) => at.split("#")[0])),
  );
  for (const [entry, symbols] of Object.entries(before.exports)) {
    if (names.length && !entries.has(entry)) continue;
    const kept = now.exports[entry];
    if (!kept) {
      const to = symbols.map((symbol) => [symbol, moved(entry, symbol)] as const);
      if (to.some(([, where]) => !where)) {
        out.push(`entry ${entry}: missing`);
        continue;
      }
      const lost = to.filter(([, where]) =>
        !where!.length || where!.some(([at, name]) => !now.exports[at]?.includes(name))
      );
      if (lost.length) {
        out.push(
          `entry ${entry}: removed, and these aren't where the migration moves them: ${
            lost.map(([symbol, where]) =>
              `${symbol} (${
                where!.map(([at, name]) => `${name} from ${at}`).join(", ") || "nowhere"
              })`
            ).join(", ")
          }`,
        );
      }
      continue;
    }
    // A name the entry no longer has is none, where the migration moves an app's imports of it.
    const there = (symbol: string) => {
      const where = moved(entry, symbol);
      return !!where?.length && where.every(([at, name]) => now.exports[at]?.includes(name));
    };
    const lost = symbols.filter((symbol) => !kept.includes(symbol) && !there(symbol));
    if (lost.length) out.push(`entry ${entry}: no longer exports ${lost.join(", ")}`);
  }
  return out;
}

// ---------------------------------------------------------------------------

const decoder = new TextDecoder();

async function run(command: string, args: string[], cwd: string): Promise<string> {
  const output = await new Deno.Command(command, { args, cwd, stdout: "piped", stderr: "piped" })
    .output();
  if (!output.success) {
    throw new Error(`${command} ${args.join(" ")} failed:\n${decoder.decode(output.stderr)}`);
  }
  return decoder.decode(output.stdout);
}

/** One tree's reading, by this script run there (`--dump`), with that tree's own config. */
async function read(root: string): Promise<Dump> {
  const script = join(root, "scripts/same-features.ts");
  try {
    const text = await run(
      Deno.execPath(),
      ["run", "-A", "--config", join(root, "deno.json"), script, "--dump", root],
      root,
    );
    return JSON.parse(text);
  } catch (error) {
    return { features: {}, exports: {}, failures: [errorOf((error as Error).message)] };
  }
}

/** The baseline's files, from git, in a new folder under `tmp`. */
async function extract(ref: string, tmp?: string): Promise<{ dir: string; commit: string }> {
  const commit = (await run("git", ["rev-parse", "--verify", `${ref}^{commit}`], ROOT)).trim();
  const dir = await Deno.realPath(
    await Deno.makeTempDir({ ...(tmp ? { dir: tmp } : {}), prefix: "same-features-" }),
  );
  const git = new Deno.Command("git", {
    args: ["archive", "--format=tar", commit],
    cwd: ROOT,
    stdout: "piped",
    stderr: "inherit",
  }).spawn();
  const tar = new Deno.Command("tar", {
    args: ["-x", "-C", dir],
    stdin: "piped",
    stderr: "inherit",
  }).spawn();
  await git.stdout.pipeTo(tar.stdin);
  const [gitDone, tarDone] = await Promise.all([git.status, tar.status]);
  if (!gitDone.success || !tarDone.success) throw new Error(`can't extract ${ref}`);
  // This script, as it is now, reads the baseline too.
  await Deno.mkdir(join(dir, "scripts"), { recursive: true });
  await Deno.copyFile(fileURLToPath(import.meta.url), join(dir, "scripts/same-features.ts"));
  return { dir, commit };
}

if (import.meta.main) {
  const args = parseArgs(Deno.args, {
    string: ["base", "tmp", "dump"],
    boolean: ["help", "verbose"],
    default: { base: "origin/main" },
  });
  if (args.help) {
    console.log(
      "deno run -A scripts/same-features.ts [--base <ref>] [--tmp <dir>] [--verbose] [feature…]",
    );
    Deno.exit(0);
  }
  if (args.dump) {
    console.log(JSON.stringify(await dump(resolve(args.dump))));
    Deno.exit(0);
  }
  const names = args._.map(String);
  const { dir, commit } = await extract(args.base, args.tmp);
  const base = `${args.base} (${commit.slice(0, 8)})`;
  let before: Dump, now: Dump;
  try {
    [before, now] = await Promise.all([read(dir), read(await Deno.realPath(ROOT))]);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
  const unread = [[`the baseline, ${base}`, before], ["the working tree", now]] as const;
  if (unread.some(([, tree]) => tree.failures.length)) {
    for (const [tree, { failures }] of unread) {
      if (failures.length) console.error(`Can't read ${tree}:\n${failures.join("\n")}\n`);
    }
    console.error("Nothing compared: fix what can't be read, then run this again.");
    Deno.exit(2);
  }
  const count = Object.keys(before.features).filter((n) => !names.length || names.includes(n))
    .length;
  const normalized: string[] = [];
  // A removed entry's names, where an app's imports of them go (only this tree has the script).
  const { pairzMoves } = await import("./themes-to-features.ts");
  const found = compare(
    before,
    now,
    names,
    normalized,
    (entry, name) => pairzMoves(entry)?.to(name).map(({ spec, name }) => [spec, name]),
  );
  if (normalized.length) {
    const by = Map.groupBy(normalized, (line) => line.slice(0, line.indexOf(":")));
    console.error(
      `${normalized.length} enum${normalized.length === 1 ? "" : "s"} with a \`type\` taken as ` +
        `the same as without it (that type takes every member): ${
          [...by].map(([feature, lines]) => `${feature} ${lines.length}`).join(", ")
        }.${args.verbose ? "\n" + normalized.join("\n") : " --verbose lists them."}`,
    );
  }
  if (found.length) {
    console.log(found.join("\n"));
    console.error(`\n${found.length} difference${found.length === 1 ? "" : "s"} from ${base}.`);
    Deno.exit(1);
  }
  console.error(`${count} features, the same as ${base}.`);
}
