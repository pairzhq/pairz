/**
 * An app's surface: what its own features let callers do, read from their declarations
 * (`describe`), written as `SURFACE.md` at the app's root, a fact a line, the riskiest first. The
 * file is committed, so a change to who may do what shows as its diff. `pairz gen` writes it, and
 * `pairz gen --check` fails when it's stale.
 *
 * Only the app's own features: those named as their folder in `features/`, as `gen --check` compares
 * names. Never Pairz's or an installed package's: a newer release would change them, and every
 * app's file with them.
 *
 * Besides the declaration, a scan of each feature's own files (its folder, tests left out) finds
 * what its code does past the caller (`.as(…)`, `grant(…)`) and the resource kinds and keys it
 * reads (`resources.<kind>.<key>`), and which of its unrecorded Actions write, with the reason
 * each file gives (`offTheRecord`). The scan reads text, not types: what it can't see is in the
 * compiler guide's "Reviewing a change: the surface first".
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Feature } from "../runtime/define.ts";
import { type Callers, type Declaration, DEPENDS, describe } from "../runtime/describe.ts";

/** The file, at the app's root. */
export const SURFACE = "SURFACE.md";

/**
 * The app's own features: those named as a folder in its `features/` (generated or written by hand),
 * by name; one listed twice, in the app's order.
 */
export function ownFeatures(root: string, features: Feature[]): Feature[] {
  const dir = join(root, "features");
  const folders = new Set(existsSync(dir) ? readdirSync(dir) : []);
  return features.filter((feature) => folders.has(feature.name)).sort(byName);
}

const byName = <T extends { name: string }>(a: T, b: T) =>
  a.name < b.name ? -1 : a.name > b.name ? 1 : 0;

// ---------------------------------------------------------------------------
// What a feature's files show

/** Source without its comments (strings that look like them are rare enough here). */
export const uncommented = (source: string): string =>
  source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");

/** The resource kinds code reads: `resources.<kind>`, `resources?.<kind>`, `resources["<kind>"]`. */
export function readsIn(source: string): string[] {
  const code = uncommented(source);
  const kinds = [
    ...code.matchAll(/\bresources\s*\??\.\s*([A-Za-z_$][\w$]*)/g),
    ...code.matchAll(/\bresources\s*\??\.?\s*\[\s*["'`]([A-Za-z_$][\w$]*)["'`]\s*\]/g),
  ].map(([, kind]) => kind);
  return [...new Set(kinds)].sort();
}

/** The keys of a kind code reads by name: `resources.<kind>.<key>` (or `?.`), as `kind.key`. */
export function keysIn(source: string): string[] {
  const keys = [
    ...uncommented(source).matchAll(
      /\bresources\s*\??\.\s*([A-Za-z_$][\w$]*)\s*\??\.\s*([A-Za-z_$][\w$]*)/g,
    ),
  ].map(([, kind, key]) => `${kind}.${key}`);
  return [...new Set(keys)].sort();
}

/** A call's arguments, from `from` (just past its parenthesis), on one line, as written. */
function argumentsAt(code: string, from: number): { text: string; end: number } {
  let depth = 0;
  for (let i = from; i < code.length && i < from + 240; i++) {
    if (code[i] === "(") depth++;
    else if (code[i] === ")" && depth-- === 0) {
      const text = code.slice(from, i).replace(/\s+/g, " ").trim().replace(/\s*,$/, "");
      return { text: text.replaceAll("`", "'"), end: i };
    }
  }
  // Longer than a few lines: listed, without its words.
  return { text: "…", end: from + 240 };
}

/**
 * What code does past its caller, as written: each `.as(…)` (`.as()` is the system,
 * `.as(grant("x"))` a named grant, `.as(person)` someone else), and each `grant(…)` made apart from
 * one (`const g = grant("x")`).
 */
export function actsIn(source: string): string[] {
  const code = uncommented(source);
  const found: string[] = [];
  const inside: [number, number][] = [];
  for (const match of code.matchAll(/\??\.\s*as\s*\(/g)) {
    const start = match.index + match[0].length;
    const { text, end } = argumentsAt(code, start);
    inside.push([start, end]);
    found.push(`.as(${text})`);
  }
  for (const match of code.matchAll(/\bgrant\s*\(/g)) {
    if (inside.some(([start, end]) => match.index >= start && match.index < end)) continue;
    found.push(`grant(${argumentsAt(code, match.index + match[0].length).text})`);
  }
  return [...new Set(found)].sort();
}

/** A collection's write methods, as code calls them, or a transaction opened. */
const WRITES =
  /\.\s*(?:insertOne|insertMany|updateOne|updateMany|replaceOne|deleteOne|deleteMany|findOneAndUpdate|findOneAndReplace|findOneAndDelete|bulkWrite|transaction)\s*\(/;

/** Whether code writes collections: it calls their write methods, or opens a transaction. */
export const writesIn = (source: string): boolean => WRITES.test(uncommented(source));

/**
 * Why an Action is off the record, as its file says: the comment just above its `record: false`
 * (`//` lines, or a block), or after it on its line, as one line. Undefined when it says none.
 */
export function reasonIn(source: string): string | undefined {
  const lines = source.split(/\r?\n/);
  const at = lines.findIndex((line) => /^\s*record\s*:\s*false\b/.test(line));
  if (at < 0) return undefined;
  const after = /\/\/(.*)$/.exec(lines[at])?.[1];
  const said: string[] = after ? [after] : [];
  if (!after && lines[at - 1]?.trim().endsWith("*/")) {
    let i = at - 1;
    while (i > 0 && !lines[i].includes("/*")) i--;
    said.push(
      ...lines.slice(i, at).map((line) =>
        line.replace(/\*+\//, "").replace(/\/\*+/, "").replace(/^\s*\*+/, "")
      ),
    );
  } else if (!after) {
    for (let i = at - 1; i >= 0 && /^\s*\/\//.test(lines[i]); i--) {
      said.unshift(lines[i].replace(/^\s*\/\/+/, ""));
    }
  }
  const reason = said.join(" ").replace(/\s+/g, " ").trim();
  return reason || undefined;
}

/** An Action that writes off the record: its file in the feature's folder, and why, if it says. */
export type OffRecord = { action: string; file: string; reason?: string };

/**
 * Which of a feature's unrecorded Actions write, by what their own files call
 * (`actions/<name>.ts`), each with the reason its file gives (`reasonIn`). A write in a helper it
 * imports isn't seen, nor an Action with no such file (a feature written by hand).
 */
export function offTheRecord(dir: string, unrecorded: string[]): OffRecord[] {
  return unrecorded.flatMap((action) => {
    const file = `actions/${action}.ts`;
    const path = join(dir, file);
    const source = existsSync(path) ? readFileSync(path, "utf8") : "";
    if (!writesIn(source)) return [];
    const reason = reasonIn(source);
    return [{ action, file, ...(reason ? { reason } : {}) }];
  });
}

/** A feature folder's own code files, by their path in it (posix), tests left out. */
function codeFiles(dir: string, at = ""): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(join(dir, at), { withFileTypes: true }).flatMap((entry) => {
    const path = at ? `${at}/${entry.name}` : entry.name;
    if (entry.name.startsWith(".") || entry.name === "node_modules") return [];
    if (entry.isDirectory()) return entry.name === "tests" ? [] : codeFiles(dir, path);
    return /\.[cm]?[jt]sx?$/.test(entry.name) && !/\.test\.[cm]?[jt]sx?$/.test(entry.name)
      ? [path]
      : [];
  }).sort();
}

/** What a feature's files show: the kinds and keys they read, and what they do past the caller. */
export type Scan = { reads: string[]; keys: string[]; acts: { file: string; call: string }[] };

export function scan(dir: string): Scan {
  const reads = new Set<string>();
  const keys = new Set<string>();
  const acts: Scan["acts"] = [];
  for (const file of codeFiles(dir)) {
    const source = readFileSync(join(dir, file), "utf8");
    for (const kind of readsIn(source)) reads.add(kind);
    for (const key of keysIn(source)) keys.add(key);
    for (const call of actsIn(source)) acts.push({ file, call });
  }
  return { reads: [...reads].sort(), keys: [...keys].sort(), acts };
}

// ---------------------------------------------------------------------------
// The file

const CALLERS: [keyof Callers, string][] = [
  ["person", "person"],
  ["agent", "agent"],
  ["contact", "contact"],
  ["anonymous", "public"],
  ["key", "key"],
];
const MARK = { yes: "✓", no: "✗", some: DEPENDS } as const;

const code = (text: string) => "`" + text.replaceAll("`", "'") + "`";

/** Who may call it, by kind of caller; internal when it has no `allow`. */
const who = (callers?: Callers) =>
  callers
    ? CALLERS.map(([kind, label]) => `${label} ${MARK[callers[kind]]}`).join(" · ")
    : "internal (no `allow`: only the app's code calls it)";

const plain = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** A field's type, in brief: its `type`, its values when it has a few, or its options'. */
function typeOf(schema: unknown): string {
  if (!plain(schema)) return "any";
  if ("const" in schema) return JSON.stringify(schema.const);
  if (Array.isArray(schema.enum)) return schema.enum.map((v) => JSON.stringify(v)).join(" | ");
  if (Array.isArray(schema.type)) return schema.type.join(" | ");
  if (typeof schema.type === "string") return schema.type;
  for (const key of ["anyOf", "oneOf"]) {
    const options = schema[key];
    if (Array.isArray(options)) return [...new Set(options.map(typeOf))].join(" | ");
  }
  if (typeof schema.$ref === "string") return schema.$ref;
  return "any";
}

const offered = (offer: Declaration["tools"][number]["offer"]) =>
  offer === true
    ? "offered to every agent"
    : Array.isArray(offer)
    ? `offered to ${offer.map(code).join(", ")}`
    : offer === "decides"
    ? "offered where its `offer` decides"
    : "only for agents that list it";

/** What an Action that writes off the record says why, on its line. */
const unrecorded = (off?: OffRecord) =>
  !off
    ? ""
    : off.reason
    ? ` · writes off the record: ${off.reason.replaceAll("`", "'")}`
    : " · writes off the record, saying no reason";

/** The sections, riskiest first, each a fact a line. */
function sections(d: Declaration, found: Scan, off: OffRecord[]): [string, string[]][] {
  const queries = d.keeps
    .flatMap((c) => c.queries.map((q) => ({ ...q, name: `${c.name}.${q.name}` }))).sort(byName);
  const may = [
    ...d.actions.map((a) =>
      `Action ${code(a.name)}: ${who(a.callers)}${a.tool ? ` · tool ${code(a.tool)}` : ""}${
        unrecorded(off.find((o) => o.action === a.name))
      }`
    ),
    ...queries.map((q) => `query ${code(q.name)}: ${who(q.callers)}`),
    ...d.emits.filter((e) => e.callers).map((e) =>
      `event ${code(e.type)}, emitted: ${who(e.callers)}`
    ),
  ];
  const past = [
    ...d.actions.filter((a) => a.as).map((a) =>
      `Action ${code(a.name)} runs as grant ${code(a.as!)}`
    ),
    ...d.processors.filter((p) => p.as).map((p) =>
      `Processor ${code(p.name)} runs as grant ${code(p.as!)}`
    ),
    ...found.acts.map(({ file, call }) =>
      `${code(file)}: ${code(call)}${
        call === ".as()" ? ", the system, which no rule restricts" : ""
      }`
    ),
  ];
  const rules = [
    ...d.powers.includes("who") ? ["`who`: it says who a request's caller is"] : [],
    ...d.powers.includes("guard")
      ? d.guards
        ? d.guards.map((c) => `guard on ${code(c)}`)
        : ["guard: one function for every collection (not `byCollection`, so it names none)"]
      : [],
    ...d.shared.map(({ collection, options }) => {
      const said = Object.keys(options).sort().map((k) =>
        code(`${k}: ${JSON.stringify(options[k])}`)
      );
      return `shared ${code(collection)}: ${said.length ? said.join(" · ") : "in a space"}`;
    }),
  ];
  const data = d.keeps.flatMap((c) => {
    const schema = c.schema as Record<string, unknown>;
    const properties = plain(schema.properties) ? schema.properties : {};
    const required = new Set(Array.isArray(schema.required) ? schema.required : []);
    const kind = c.kind === "records"
      ? ", records (appended, never changed)"
      : c.kind === "live"
      ? ", in memory only"
      : c.kind === "usage"
      ? ", what events used (read, never written)"
      : "";
    return [
      `${code(c.name)}: ${schema.additionalProperties === false ? "closed" : "open"} schema${kind}`,
      ...Object.keys(properties).sort().map((field) =>
        `${code(`${c.name}.${field}`)}: ${typeOf(properties[field])}${
          required.has(field) ? ", required" : ""
        }${c.private.includes(field) ? ", private" : ""}`
      ),
    ];
  });
  const reacts = [
    ...d.processors.map((p) =>
      `Processor ${code(p.name)}: hears ${p.on.map(code).join(", ")}${
        p.as ? ` · runs as grant ${code(p.as)}` : ""
      }`
    ),
    ...d.schedules.map((s) =>
      `schedule ${code(s.name)}: ${
        s.removes
          ? "removes another feature's schedule"
          : s.patch
          ? "changes another feature's schedule"
          : `${s.when}, calls ${code(s.call!)}`
      }`
    ),
  ];
  const routes = d.routes.map((r) =>
    `${code(r.path)}: ${
      r.removes ? "removed" : r.methods.length ? r.methods.join(", ") : "any method"
    }${r.host ? " (whole hosts)" : ""}`
  );
  const tools = d.tools.map((t) => {
    const calls = d.actions.filter((a) => a.tool === t.name).map((a) => `Action ${code(a.name)}`);
    return `${code(t.name)}: ${calls.length ? `calls ${calls.join(", ")}` : "its own code"} · ${
      offered(t.offer)
    }`;
  });
  const settings = [...new Set([...d.resources.reads.map((r) => r.kind), ...found.keys])].sort()
    .map(code);
  return [
    ["Who may do what", may],
    ["Goes past the caller", past],
    ["Rules", rules],
    ["Data", data],
    ["What reacts", reacts],
    ["Routes", routes],
    ["Tools for agents", tools],
    ["Settings it reads", settings],
  ];
}

const HEADER = `# SURFACE.md

<!-- Written by pairz gen from the app's own features. Don't edit it: run pairz gen. -->

What the app's own features (\`features/<name>/\`) let callers do, as they declare it: a fact a line,
the riskiest first. Reviewing a change, read this file's diff first, then the code behind its risky
lines. Callers: person · agent · contact · public · key, each ✓ (let in), ✗ (kept out) or
"${DEPENDS}". Pairz's features and installed packages' aren't here.
`;

/**
 * The app's `SURFACE.md`: its own features, by name, each section in order of risk. And its
 * Actions that write off the record without saying why (`features/<name>/actions/<action>.ts`),
 * which `pairz gen` warns of and `pairz gen --check` fails on.
 */
export async function surface(
  root: string,
  features: Feature[],
): Promise<{ text: string; unsaid: string[] }> {
  const parts = [HEADER];
  const unsaid: string[] = [];
  for (const feature of ownFeatures(root, features)) {
    const dir = join(root, "features", feature.name);
    const found = scan(dir);
    const declaration = await describe(feature, { reads: found.reads });
    const off = offTheRecord(
      dir,
      declaration.actions.filter((a) => !a.recorded).map((a) => a.name),
    );
    for (const { file, reason } of off) {
      if (!reason) unsaid.push(`features/${feature.name}/${file}`);
    }
    parts.push(`## ${code(feature.name)}\n`);
    for (const [title, lines] of sections(declaration, found, off)) {
      parts.push(
        `### ${title}\n`,
        (lines.length ? lines : ["none"]).map((l) => `- ${l}`).join("\n") + "\n",
      );
    }
  }
  return { text: parts.join("\n"), unsaid };
}

/** What `pairz gen` says of the Actions, by file, that write off the record and say no reason. */
export const unsaidIn = (files: string[]): string =>
  [
    "These Actions write with `record: false`, and say no reason:",
    ...files.map((file) => `- ${file}`),
    "Every business write is on the record. Drop `record: false` (to keep a password or a large " +
    "field out of the log, name it in `private`), or say why it's off in a comment just above " +
    "it: working state, or a secret in its input or answer.",
  ].join("\n");
