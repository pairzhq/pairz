/**
 * Which test files a change needs: the tests whose imports reach a changed file, directly or
 * through any number of modules (Deno's own graph of every test file, `deno info --json`, made
 * now: nothing kept by hand). What the graph can't see runs more, never less:
 *
 * - The shared ground (`runtime/`, `testing/`, `stores/`, the configs, lock files and workflows),
 *   or a changed file nothing imports outside a known home (`features/<x>`, `packages/<x>`,
 *   `hosts/<x>`), or a module the graph couldn't resolve: every test.
 * - A file nothing imports inside such a home (a `.md`, a `.json`, a `.css` read at run time):
 *   every test that imports anything from that home.
 * - The tests that read the tree themselves (the repository's files, `docs/`, `deno.json`) run
 *   with any change at all.
 * - Docs (`docs/`, `design/`, a top-level `.md`, `llms.txt`) select nothing else.
 *
 *   deno run -A scripts/affected.ts [<base>] [<head>]   (base: origin/main; head: HEAD)
 *     --why       each selected test with the changed file that selected it
 *     --json      {"all": bool, "files": [...], "reasons": [...]}
 *     --all       every test file (what a tag, the night and a run on demand take)
 *     --files=a,b these as the change, instead of git's diff
 *
 * The Test workflow runs these on a push to main; a release tag's commit, and every night, run
 * everything (publish.yml takes only a full run's pass).
 */
import { fromFileUrl, relative } from "jsr:@std/path@^1";

const ROOT = fromFileUrl(new URL("../", import.meta.url));
const args = Deno.args.filter((a) => !a.startsWith("--"));
const flags = new Set(Deno.args.filter((a) => a.startsWith("--")).map((a) => a.split("=")[0]));
const base = args[0] ?? "origin/main";
const head = args[1] ?? "HEAD";

/** The shared ground: a change here runs every test. */
const EVERYTHING = [
  /^runtime\//,
  /^testing\/(?!.*\.test\.tsx?$)/,
  /^stores\//,
  /^\.github\//,
  /^(deno|package|tsconfig|jsr)\.json$/,
  /^(deno\.lock|package-lock\.json|\.npmrc)$/,
  /^scripts\/affected\.ts$/,
];
/** Read by no test (the tree readers aside): nothing else runs for them. */
const DOCS = [/^docs\//, /^design\//, /^[^/]+\.md$/, /^llms\.txt$/, /^LICENSE$/, /^\.gitignore$/];
/** A test that reads the repository itself, not only what it imports. */
const READS_THE_TREE =
  /ls-files|expandGlob|walk\(|readdirSync\(ROOT|new URL\("(\.\.\/){2,}|join\(ROOT|ROOT = /;

function git(...a: string[]): string {
  const out = new Deno.Command("git", { args: a, cwd: ROOT, stdout: "piped", stderr: "inherit" })
    .outputSync();
  if (!out.success) throw new Error(`git ${a.join(" ")} failed`);
  return new TextDecoder().decode(out.stdout);
}
const lines = (s: string) => s.split("\n").filter(Boolean);

/** Every test file, as the workflow lists them. */
export const tests = lines(git("ls-files", "*.test.ts", "*.test.tsx"))
  .filter((f) => !f.startsWith("testing/fixtures/compiler/"));

/** Changed files, both sides of a rename, deleted ones too (or `--files=a,b`, to ask "what if"). */
const given = Deno.args.find((a) => a.startsWith("--files="))?.slice("--files=".length);
const changed = given ? given.split(",").filter(Boolean) : [
  ...new Set(
    lines(git("diff", "--name-status", "--no-renames", `${base}...${head}`))
      .map((l) => l.split("\t").pop()!),
  ),
].filter((f) => !bumpOnly(f));

/**
 * A release's version bump: a `.json` whose changed lines only carry Pairz's own version, old
 * or new (deno.json, package.json, the lock, the packages' configs). The tests that check
 * versions read the tree, so they run anyway; nothing else does for it.
 */
function bumpOnly(f: string): boolean {
  if (!f.endsWith(".json")) return false;
  const version = (ref: string) => {
    try {
      return JSON.parse(git("show", `${ref}:deno.json`)).version as string;
    } catch {
      return undefined;
    }
  };
  const mine = [version(base), version(head)].filter((v): v is string => !!v);
  if (!mine.length) return false;
  const diff = lines(git("diff", "-U0", `${base}...${head}`, "--", f))
    .filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l));
  return diff.length > 0 &&
    diff.every((l) => /^[+-]\s*"[^"]+":\s*"[^"]*",?$/.test(l) && mine.some((v) => l.includes(v)));
}

/** Each test's local modules, through Deno's graph of all of them at once. */
function graph(): { reach: Map<string, Set<string>>; broken: string[] } {
  const entry = Deno.makeTempFileSync({ dir: ROOT, prefix: ".affected-", suffix: ".ts" });
  try {
    Deno.writeTextFileSync(
      entry,
      tests.map((t) => `import "./${t}";`).join("\n") + "\n",
    );
    const out = new Deno.Command(Deno.execPath(), {
      args: ["info", "--json", entry],
      cwd: ROOT,
      stdout: "piped",
      stderr: "piped",
    }).outputSync();
    if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
    const info = JSON.parse(new TextDecoder().decode(out.stdout)) as {
      modules: {
        specifier: string;
        error?: string;
        dependencies?: { code?: { specifier?: string }; type?: { specifier?: string } }[];
      }[];
      redirects?: Record<string, string>;
    };
    const local = (s: string) =>
      s.startsWith("file:") ? relative(ROOT, fromFileUrl(s)).replaceAll("\\", "/") : null;
    const redirect = (s: string) => info.redirects?.[s] ?? s;
    const deps = new Map<string, string[]>();
    const broken: string[] = [];
    for (const m of info.modules) {
      const me = local(m.specifier);
      if (m.error) broken.push(`${me ?? m.specifier}: ${m.error}`);
      if (!me) continue;
      deps.set(
        me,
        (m.dependencies ?? []).flatMap((d) =>
          [d.code?.specifier, d.type?.specifier].filter((s): s is string => !!s)
            .map((s) => local(redirect(s))).filter((s): s is string => !!s)
        ),
      );
    }
    const reach = new Map<string, Set<string>>();
    for (const t of tests) {
      const seen = new Set<string>([t]);
      const todo = [t];
      while (todo.length) {
        for (const d of deps.get(todo.pop()!) ?? []) {
          if (!seen.has(d)) seen.add(d), todo.push(d);
        }
      }
      reach.set(t, seen);
    }
    return { reach, broken };
  } finally {
    Deno.removeSync(entry);
  }
}

/** `features/chat`, `packages/team`, `hosts/web`: a file's home, where it has one. */
const homeOf = (f: string) => f.match(/^((?:features|packages|hosts)\/[^/]+)\//)?.[1];

export function select() {
  const reasons: string[] = [];
  const picked = new Map<string, string>();
  const everything = (why: string) => ({ all: true, files: tests, reasons: [why] });

  const real = changed.filter((f) => !DOCS.some((r) => r.test(f)));
  if (changed.length === 0) return { all: false, files: [], reasons: ["no change"] };
  const shared = real.find((f) => EVERYTHING.some((r) => r.test(f)));
  if (shared) return everything(`${shared}: shared ground`);

  const { reach, broken } = graph();
  if (broken.length) return everything(`unresolved: ${broken[0]}`);
  const imported = new Set([...reach.values()].flatMap((s) => [...s]));

  for (const t of tests) {
    const source = Deno.readTextFileSync(`${ROOT}/${t}`);
    if (READS_THE_TREE.test(source)) picked.set(t, "reads the tree");
  }
  for (const f of real) {
    if (imported.has(f) || tests.includes(f)) {
      for (const [t, mods] of reach) if (mods.has(f) && !picked.has(t)) picked.set(t, f);
      continue;
    }
    const home = homeOf(f);
    if (!home) return everything(`${f}: imported by no test, outside a feature or package`);
    reasons.push(`${f}: imported by no test, so every test of ${home} or importing it`);
    for (const [t, mods] of reach) {
      if (picked.has(t)) continue;
      if ([...mods].some((m) => m.startsWith(home + "/"))) picked.set(t, f);
    }
  }
  const files = tests.filter((t) => picked.has(t));
  return {
    all: files.length === tests.length,
    files,
    reasons: [...reasons, ...files.map((t) => `${t} <- ${picked.get(t)}`)],
  };
}

if (import.meta.main) {
  const result = flags.has("--all") ? { all: true, files: tests, reasons: ["--all"] } : select();
  if (flags.has("--json")) console.log(JSON.stringify(result));
  else if (flags.has("--why")) {
    console.log(
      `${result.files.length} of ${tests.length} test files${result.all ? " (all)" : ""}`,
    );
    for (const r of result.reasons) console.log("  " + r);
  } else console.log(result.files.join("\n"));
}
