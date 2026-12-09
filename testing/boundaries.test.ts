/**
 * The layers, and what each may import:
 *
 * - `runtime/`, the engine and its ports: nothing outside it.
 * - `stores/` and `exporters/`, the ports' implementations (where the runtime
 *   keeps things; where measurements go): the runtime.
 * - `features/`, the standard features: the runtime, the hosts' toolkits, their
 *   own files, and other features' `contract.ts` (shapes, no code), or a web
 *   side's own, `contract.web.ts`. One feature
 *   reaches another only through the runtime, by name: its Actions, the
 *   resource kinds it reads, its events. The web host's toolkit is
 *   `hosts/web/mod.ts`, nothing deeper (plus `hosts/web/words.ts`, the words
 *   and formats, which draws nothing, so code that isn't React can use it). A
 *   theme's `contract.ts` gathers its features' contracts (in its folder, or
 *   in one of their own, `features/<name>/`), and nothing else. A feature
 *   that moved to `features/<name>/` may leave files at its old path that
 *   only re-export the new folder's entry points, for its old entry points.
 * - `hosts/`, the media the app is used through (a terminal): the runtime.
 * - `packages/`, the product features (see design/features.md): a package
 *   imports Pairz by its public entry points alone (`pairz`,
 *   `pairz/web`, `pairz/features/access/contract`…, as deno.json exports
 *   them) and other packages by their contracts (`@pairz/<name>/contract`),
 *   never a file outside itself; inside it, its features keep to the rule
 *   above. Nothing in the core (its tests included) imports a package.
 *
 * Tests, examples and a theme's own `mod.ts` and `terminal.ts` (a package's
 * too) compose the layers, so they may import anything they may reach.
 */
import { assertEquals } from "@std/assert";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "./mod.ts";

const ROOT = normalize(join(dirname(fileURLToPath(import.meta.url)), ".."));
const LAYERS = ["runtime", "stores", "exporters", "features", "hosts"];
/** The core, tests included: none of it imports a package. */
const CORE = [...LAYERS, "testing"];
const PACKAGES = join(ROOT, "packages");
/** A feature's public API: every side's, and its web side's own. */
const CONTRACTS = ["contract.ts", "contract.web.ts"];

/** The code files under `dir`, tests too when asked. */
function files(dir: string, tests = false): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === "node_modules" || (name === "tests" && !tests) ? [] : files(path, tests);
    }
    return /\.tsx?$/.test(name) && (tests || !/\.test\.tsx?$/.test(name)) ? [path] : [];
  });
}

/** Every module specifier a file imports or re-exports, as written (its comments aside). */
function specifiers(path: string): string[] {
  const source = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  // The keywords, not a string or a name that says them ("from" in a schema, `imported`).
  const found = [...source.matchAll(/(?:^|[\s}(=;,])(?:from|import)\s*\(?\s*(["'])([^"'\n]+)\1/g)];
  return found.map(([, , spec]) => spec);
}

/** Every relative import or re-export in a file, as a path from the root. */
function imports(path: string): string[] {
  return specifiers(path).filter((spec) => spec.startsWith("."))
    .map((spec) => relative(ROOT, normalize(join(dirname(path), spec))));
}

const PRIMITIVES = [
  "actions",
  "adapters",
  "collections",
  "events",
  "processors",
  "resources",
  "routes",
  "shared",
  "views",
];
const roots = new Map<string, string | undefined>();

/** Where a file's features live: `features` for the standard ones, or its package's folder. */
const homeOf = (path: string) =>
  path.startsWith(`packages${sep}`) ? path.split(sep).slice(0, 2).join(sep) : "features";
/** A theme's folder (features/access) or a package's: what may gather its features. */
const gatherer = (dir: string) => dirname(dir) === "features" || dir === homeOf(dir);

/**
 * The feature a file belongs to: the nearest folder laid out by primitive (or
 * with a contract.ts), in a theme of features/ or in a package. A theme's or a
 * package's own files (its mod.ts, web.tsx, the contract.ts gathering its
 * features') belong to none, unless the theme or package is one feature itself.
 */
function featureOf(path: string): string | undefined {
  const home = homeOf(path);
  if (!path.startsWith(home + sep)) return undefined;
  for (let dir = dirname(path); dir !== "features" && dir !== "."; dir = dirname(dir)) {
    if (!roots.has(dir)) {
      const names = readdirSync(join(ROOT, dir));
      const laidOut = names.some((name) =>
        PRIMITIVES.includes(name) && statSync(join(ROOT, dir, name)).isDirectory()
      );
      const own = names.includes("contract.ts") && !gatherer(dir);
      roots.set(dir, laidOut || own ? dir : undefined);
    }
    if (roots.get(dir)) return dir;
    if (dir === home) return undefined;
  }
  return undefined;
}

/**
 * A moved feature's old path, while its old entry points stay: a file that only re-exports
 * (`export … from`) a feature folder's entry (`features/<name>/mod.ts`, `web.ts`, `terminal.ts`,
 * `contract.ts`, in Pairz or a package). It composes, as a theme's mod.ts does.
 */
function forwarding(from: string, to: string): boolean {
  const parts = to.split(sep);
  const at = parts[0] === "packages" ? 2 : 0;
  if (
    parts.length !== at + 3 || parts[at] !== "features" ||
    !["mod.ts", "web.ts", "terminal.ts", "contract.ts"].includes(parts[at + 2])
  ) return false;
  return readFileSync(join(ROOT, from), "utf8").replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean)
    .every((s) => /^export\s[\s\S]*\sfrom\s+["'][^"']+["']$/.test(s));
}

/** A theme's or a package's contract.ts that gathers its features' (not a feature's own). */
const gathering = (path: string) =>
  basename(path) === "contract.ts" && gatherer(dirname(path)) && !featureOf(path);

/** What a file may not import, and why. */
function broken(from: string, to: string): string | undefined {
  const [top] = to.split(sep);
  const area = from.split(sep)[0];
  if (top === "packages") return "a package: the core imports none";
  if (top === area && area !== "features") return undefined;
  if (area === "runtime") return `the runtime imports nothing outside it, not ${top}/`;
  if (area === "stores" || area === "exporters" || area === "hosts") {
    return top === "runtime" ? undefined : `${area}/ imports only the runtime, not ${top}/`;
  }
  if (gathering(from)) {
    // Its features' contracts: in the theme's folder, or one of their own (features/<name>/).
    const feature = dirname(dirname(to));
    return CONTRACTS.includes(basename(to)) && (feature === dirname(from) || feature === "features")
      ? undefined
      : "a theme's contract.ts gathers its features' contract.ts, nothing else";
  }
  const mine = featureOf(from);
  if (!mine) return undefined; // A theme's mod.ts or terminal.ts: it composes its features.
  if (forwarding(from, to)) return undefined;
  if (
    to.startsWith(join("hosts", "web") + sep) && to !== join("hosts", "web", "mod.ts") &&
    to !== join("hosts", "web", "words.ts")
  ) {
    return "the web host's insides: import its toolkit from hosts/web/mod.ts";
  }
  if (top === "runtime" || top === "hosts") return undefined;
  if (top !== "features") return `a feature imports the runtime, hosts and contracts, not ${top}/`;
  const theirs = featureOf(to);
  if (theirs === mine) return undefined;
  if (theirs && CONTRACTS.some((name) => to === join(theirs, name))) return undefined;
  return "another feature's code: call it by name, or import its contract.ts";
}

test("each layer imports only what it may: features reach each other through the runtime", () => {
  const found = LAYERS.flatMap((dir) => files(join(ROOT, dir)))
    .flatMap((path) => {
      const from = relative(ROOT, path);
      return imports(path).flatMap((to) => {
        const why = broken(from, to);
        return why ? [`${from} → ${to}: ${why}`] : [];
      });
    });
  assertEquals(found, []);
});

/** The packages here, by folder (`packages/work`, published as `@pairz/work`). */
const packages = existsSync(PACKAGES)
  ? readdirSync(PACKAGES).filter((name) => existsSync(join(PACKAGES, name, "deno.json")))
  : [];

test("the core imports no package, its tests neither", () => {
  const named = /^(?:jsr:|npm:)?@pairz\/(?!pairz(?:[/@]|$))/;
  const found = CORE.flatMap((dir) => files(join(ROOT, dir), true)).flatMap((path) => {
    const from = relative(ROOT, path);
    return specifiers(path).flatMap((spec) => {
      const to = spec.startsWith(".") ? relative(ROOT, normalize(join(dirname(path), spec))) : "";
      return named.test(spec) || to.split(sep)[0] === "packages" ? [`${from} → ${spec}`] : [];
    });
  });
  assertEquals(found, []);
});

test("a package imports Pairz by its entry points, other packages by their contracts", () => {
  const deno = JSON.parse(readFileSync(join(ROOT, "deno.json"), "utf8")) as {
    exports: Record<string, string>;
    imports: Record<string, string>;
  };
  /** `pairz` and `pairz/<entry>`, as the core's deno.json exports them. */
  const entries = new Set(Object.keys(deno.exports).map((key) => `pairz${key.slice(1)}`));
  const mapped = (spec: string, map: Record<string, string> = {}) =>
    Object.keys(map).some((name) => spec === name || spec.startsWith(`${name}/`));
  const found = packages.flatMap((name) => {
    const home = join(ROOT, "packages", name);
    const own = JSON.parse(readFileSync(join(home, "deno.json"), "utf8")) as {
      name: string;
      imports?: Record<string, string>;
    };
    const problems = own.name === `@pairz/${name}`
      ? []
      : [`packages/${name}/deno.json: named ${own.name}, not @pairz/${name}`];
    for (const path of files(home, true)) {
      const from = relative(ROOT, path);
      for (const spec of specifiers(path)) {
        const other = /^@pairz\/([^/]+)/.exec(spec)?.[1];
        const why = spec.startsWith(".")
          ? within(relative(ROOT, home), from, relative(ROOT, normalize(join(dirname(path), spec))))
          : spec === "pairz" || spec.startsWith("pairz/")
          ? entries.has(spec) ? undefined : "not one of pairz's entry points"
          : other
          ? other !== name && packages.includes(other) && spec === `@pairz/${other}/contract`
            ? undefined
            : "another package's code: import its contract (@pairz/<name>/contract)"
          : spec.startsWith("node:") || mapped(spec, deno.imports) || mapped(spec, own.imports)
          ? undefined
          : "neither Pairz nor in the import map";
        if (why) problems.push(`${from} → ${spec}: ${why}`);
      }
    }
    return problems;
  });
  assertEquals(found, []);
});

/** Inside a package: its own files, its features reaching each other by their contracts. */
function within(home: string, from: string, to: string): string | undefined {
  if (!to.startsWith(home + sep)) {
    return "a file outside the package: import pairz's entry points";
  }
  if (gathering(from)) {
    return CONTRACTS.includes(basename(to))
      ? undefined
      : "a package's contract.ts gathers its features' contract.ts, nothing else";
  }
  const mine = featureOf(from);
  if (!mine) return undefined; // The package's mod.ts, web.tsx, terminal.ts, tests: they compose.
  if (forwarding(from, to)) return undefined;
  const theirs = featureOf(to);
  if (theirs === mine) return undefined;
  if (!theirs) return "the package's own entry points: a feature imports its own files";
  return CONTRACTS.some((name) => to === join(theirs, name))
    ? undefined
    : "another feature's code: call it by name, or import its contract.ts";
}
