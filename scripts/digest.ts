/**
 * Pairz's API, read from the code: every export of every entry point
 * (`deno.json`'s `exports`), as `deno doc` sees it, written twice.
 *
 * - `docs/digest.md`, the API in brief, within `BUDGET` (48 kB): each entry
 *   point's exports, with a short signature (a function's parameters, an
 *   object parameter's keys) and the types by name, then each doc's first
 *   sentence cut to what room is left: its first words, at today's 1,100-odd
 *   exports. An export that more entry points export is listed once, where
 *   it's from.
 * - `docs/reference/exports.md`, the whole of it: each export's import, its
 *   full signature with its members' docs, and its doc, under a heading of
 *   its own, for `pairz docs <name>` to print one at a time. Nobody reads it
 *   whole, so it isn't a page of the site's.
 *
 *   deno run -A scripts/digest.ts           # writes both
 *   deno run -A scripts/digest.ts --check   # fails when either is stale
 *
 * A constant that's a list of strings (the icons' names) shows its values.
 * The product packages (`packages/*`) aren't in it: they're packages of their own.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
export const DIGEST = "docs/digest.md";
export const EXPORTS = "docs/reference/exports.md";
/**
 * The digest's size it should stay under, in bytes: about what a model reads in one go, and room
 * for each export's line to keep the first words of its doc.
 */
export const BUDGET = 48_000;

// ---------------------------------------------------------------------------
// What `deno doc --json` says (its format 2), as far as this reads it

type Ts = {
  kind: string;
  repr?: string;
  value?: unknown;
  // keyValue and assign, in object patterns
  key?: string;
  left?: Param;
  arg?: Param;
  props?: Param[];
  elements?: (Param | null)[];
  name?: string;
  optional?: boolean;
  tsType?: Ts;
};
type Param = Ts;
type TypeParam = { name: string; constraint?: Ts; default?: Ts };
type Member = {
  name: string;
  kind?: string;
  optional?: boolean;
  computed?: boolean;
  readonly?: boolean;
  params?: Param[];
  returnType?: Ts;
  tsType?: Ts;
  typeParams?: TypeParam[];
  jsDoc?: { doc?: string };
};
type Literal = {
  properties?: Member[];
  methods?: Member[];
  callSignatures?: Member[];
  indexSignatures?: Member[];
};
type Declaration = {
  kind: string;
  location: { filename: string; line: number };
  jsDoc?: { doc?: string };
  def?: {
    params?: Param[];
    returnType?: Ts;
    typeParams?: TypeParam[];
    tsType?: Ts;
    kind?: string;
    target?: { filename: string; line: number };
    extends?: Ts[];
  } & Literal;
};
type DocSymbol = { name: string; isDefault?: boolean; declarations: Declaration[] };

/**
 * One export: its name (`default` for a default export with no other), whether it's the module's
 * default too, its declarations (overloads), and its values when it's a list of strings.
 */
export type Export = {
  name: string;
  key: string;
  declarations: Declaration[];
  default?: boolean;
  values?: string[];
};
/** One entry point: `pairz` or `pairz/<path>`, and what it exports. */
export type Entry = { spec: string; file: string; exports: Export[] };

// ---------------------------------------------------------------------------
// Types, as TypeScript writes them

const list = (items: string[], by = ", ") => items.join(by);

function literal(value: Record<string, unknown>): string {
  switch (value.kind) {
    case "string":
      return JSON.stringify(value.string);
    case "number":
    case "boolean":
    case "bigInt":
      return String(value[value.kind as string]);
    case "template":
      return "`…`";
    default:
      return "unknown";
  }
}

function typeParams(params: TypeParam[] | undefined): string {
  if (!params?.length) return "";
  return `<${
    list(params.map((p) =>
      p.name + (p.constraint ? ` extends ${type(p.constraint)}` : "") +
      (p.default ? ` = ${type(p.default)}` : "")
    ))
  }>`;
}

/** A union or a function inside an array or another union reads wrong without parentheses. */
const grouped = (t: Ts) =>
  ["union", "intersection", "fnOrConstructor", "conditional"].includes(t.kind)
    ? `(${type(t)})`
    : type(t);

function members(value: Literal): string[] {
  const out: string[] = [];
  for (const s of value.callSignatures ?? []) {
    out.push(`${typeParams(s.typeParams)}(${params(s.params)}): ${type(s.tsType)}`);
  }
  for (const s of value.indexSignatures ?? []) {
    out.push(`${s.readonly ? "readonly " : ""}[${params(s.params)}]: ${type(s.tsType)}`);
  }
  for (const p of value.properties ?? []) {
    const name = p.computed ? `[${p.name}]` : p.name;
    out.push(
      `${p.readonly ? "readonly " : ""}${name}${p.optional ? "?" : ""}: ${type(p.tsType)}`,
    );
  }
  for (const m of value.methods ?? []) {
    const name = m.kind === "getter"
      ? `get ${m.name}`
      : m.kind === "setter"
      ? `set ${m.name}`
      : m.name;
    out.push(
      `${name}${m.optional ? "?" : ""}${typeParams(m.typeParams)}(${params(m.params)}): ${
        type(m.returnType)
      }`,
    );
  }
  return out;
}

export function type(t: Ts | undefined): string {
  if (!t) return "unknown";
  const v = t.value as never;
  switch (t.kind) {
    case "keyword":
      return v;
    case "literal":
      return literal(v);
    case "typeRef": {
      const ref = v as { typeName: string; typeParams?: Ts[] };
      return ref.typeName + (ref.typeParams?.length ? `<${list(ref.typeParams.map(type))}>` : "");
    }
    case "union":
      return list((v as Ts[]).map(grouped), " | ");
    case "intersection":
      return list((v as Ts[]).map(grouped), " & ");
    case "array":
      return `${grouped(v)}[]`;
    case "tuple":
      return `[${list((v as Ts[]).map(type))}]`;
    case "rest":
      return `...${type(v)}`;
    case "optional":
      return `${type(v)}?`;
    case "parenthesized":
      return `(${type(v)})`;
    case "typeOperator": {
      const op = v as { operator: string; tsType: Ts };
      return `${op.operator} ${grouped(op.tsType)}`;
    }
    case "typeQuery":
      return `typeof ${typeof v === "string" ? v : t.repr}`;
    case "this":
      return "this";
    case "indexedAccess": {
      const at = v as { objType: Ts; indexType: Ts };
      return `${grouped(at.objType)}[${type(at.indexType)}]`;
    }
    case "conditional": {
      const c = v as { checkType: Ts; extendsType: Ts; trueType: Ts; falseType: Ts };
      return `${type(c.checkType)} extends ${type(c.extendsType)} ? ${type(c.trueType)} : ${
        type(c.falseType)
      }`;
    }
    case "infer": {
      const p = (v as { typeParam: TypeParam }).typeParam;
      return `infer ${p.name}` + (p.constraint ? ` extends ${type(p.constraint)}` : "");
    }
    case "mapped": {
      const m = v as {
        typeParam: TypeParam;
        nameType?: Ts;
        optional?: boolean | string;
        readonly?: boolean | string;
        tsType?: Ts;
      };
      const key = `[${m.typeParam.name} in ${type(m.typeParam.constraint)}${
        m.nameType ? ` as ${type(m.nameType)}` : ""
      }]`;
      return `{ ${m.readonly ? "readonly " : ""}${key}${m.optional ? "?" : ""}: ${
        type(m.tsType)
      } }`;
    }
    case "typeLiteral": {
      const all = members(v);
      return all.length ? `{ ${list(all, "; ")} }` : "{}";
    }
    case "fnOrConstructor": {
      const f = v as {
        constructor: boolean;
        tsType: Ts;
        params: Param[];
        typeParams?: TypeParam[];
      };
      return `${f.constructor ? "new " : ""}${typeParams(f.typeParams)}(${params(f.params)}) => ${
        type(f.tsType)
      }`;
    }
    case "typePredicate": {
      const p = v as { asserts?: boolean; param: { type: string; name?: string }; type?: Ts };
      const name = p.param.type === "this" ? "this" : p.param.name;
      return `${p.asserts ? "asserts " : ""}${name}${p.type ? ` is ${type(p.type)}` : ""}`;
    }
    case "importType": {
      const i = v as { specifier: string; qualifier?: string };
      return `import("${i.specifier}")${i.qualifier ? `.${i.qualifier}` : ""}`;
    }
    default:
      return t.repr || "unknown";
  }
}

/** A parameter's name as written: a name, a pattern of names, or a rest. */
function pattern(p: Param): string {
  switch (p.kind) {
    case "identifier":
      return p.name!;
    case "assign":
      return pattern(p.left!);
    case "rest":
      return `...${pattern(p.arg!)}`;
    case "object":
      return `{ ${
        list((p.props ?? []).map((prop) =>
          prop.kind === "rest" ? `...${pattern(prop.arg!)}` : prop.key!
        ))
      } }`;
    case "array":
      return `[${list((p.elements ?? []).map((e) => e ? pattern(e) : ""))}]`;
    default:
      return "_";
  }
}

const optional = (p: Param): boolean => p.kind === "assign" || !!p.optional;

function param(p: Param): string {
  const of = p.kind === "assign" ? p.left!.tsType ?? p.tsType : p.tsType;
  return `${pattern(p)}${optional(p) ? "?" : ""}${of ? `: ${type(of)}` : ""}`;
}

const params = (items: Param[] | undefined) => list((items ?? []).map(param));

// ---------------------------------------------------------------------------
// Signatures, whole: an object's members a line each, with their docs

const oneLine = (doc: string) => doc.replace(/\s+/g, " ").trim();

function block(value: Literal, indent: string): string {
  const lines: string[] = [];
  const documented = (m: Member, line: string) => {
    if (m.jsDoc?.doc) lines.push(`${indent}  /** ${oneLine(m.jsDoc.doc)} */`);
    lines.push(`${indent}  ${line};`);
  };
  for (const s of value.callSignatures ?? []) {
    documented(s, `${typeParams(s.typeParams)}(${params(s.params)}): ${type(s.tsType)}`);
  }
  for (const s of value.indexSignatures ?? []) {
    documented(s, `${s.readonly ? "readonly " : ""}[${params(s.params)}]: ${type(s.tsType)}`);
  }
  for (const p of value.properties ?? []) {
    const name = p.computed ? `[${p.name}]` : p.name;
    documented(
      p,
      `${p.readonly ? "readonly " : ""}${name}${p.optional ? "?" : ""}: ${
        whole(p.tsType, `${indent}  `)
      }`,
    );
  }
  for (const m of value.methods ?? []) {
    documented(
      m,
      `${m.name}${m.optional ? "?" : ""}${typeParams(m.typeParams)}(${params(m.params)}): ${
        type(m.returnType)
      }`,
    );
  }
  return lines.length ? `{\n${lines.join("\n")}\n${indent}}` : "{}";
}

/** A type, with an object literal's members a line each. */
function whole(t: Ts | undefined, indent = ""): string {
  if (t?.kind === "typeLiteral") return block(t.value as Literal, indent);
  if (t?.kind === "intersection") {
    return list((t.value as Ts[]).map((part) => whole(part, indent)), " & ");
  }
  return type(t);
}

function wholeParam(p: Param): string {
  const of = p.kind === "assign" ? p.left!.tsType ?? p.tsType : p.tsType;
  return `${pattern(p)}${optional(p) ? "?" : ""}${of ? `: ${whole(of)}` : ""}`;
}

/** The declaration as TypeScript writes it. */
export function signature(name: string, d: Declaration): string {
  const def = d.def ?? {};
  switch (d.kind) {
    case "function":
      return `function ${name}${typeParams(def.typeParams)}(${
        list((def.params ?? []).map(wholeParam))
      })${def.returnType ? `: ${type(def.returnType)}` : ""}`;
    case "variable":
      return `${def.kind ?? "const"} ${name}${def.tsType ? `: ${whole(def.tsType)}` : ""}`;
    case "typeAlias":
      return `type ${name}${typeParams(def.typeParams)} = ${whole(def.tsType)}`;
    case "interface": {
      const ext = def.extends?.length ? ` extends ${list(def.extends.map(type))}` : "";
      return `interface ${name}${typeParams(def.typeParams)}${ext} ${block(def, "")}`;
    }
    default:
      return `${d.kind} ${name}`;
  }
}

// ---------------------------------------------------------------------------
// Signatures, short: for the digest

/** The most keys an object parameter shows in the digest. */
const KEYS = 8;
/** The longest type the digest writes out; a longer one is left to `pairz docs`. */
const SHORT_TYPE = 24;

/** The names an object type has, `name?` when optional: what an option or a prop is called. */
function keys(t: Ts | undefined): string[] | undefined {
  if (!t) return undefined;
  if (t.kind === "typeLiteral") {
    const v = t.value as Literal;
    return [
      ...(v.properties ?? []).map((p) => p.name + (p.optional ? "?" : "")),
      ...(v.methods ?? []).map((m) => `${m.name}${m.optional ? "?" : ""}`),
    ];
  }
  if (t.kind === "intersection") {
    const parts = (t.value as Ts[]).map((part) => keys(part) ?? [`…${brief(part)}`]);
    return parts.flat();
  }
  if (t.kind === "parenthesized") return keys(t.value as Ts);
  return undefined;
}

/** A type, or its name alone when it's long. */
function brief(t: Ts): string {
  const written = type(t);
  if (written.length <= SHORT_TYPE) return written;
  return t.kind === "typeRef" ? `${(t.value as { typeName: string }).typeName}<…>` : "…";
}

const capped = (names: string[]) =>
  `{ ${list(names.length > KEYS ? [...names.slice(0, KEYS), "…"] : names)} }`;

/** A parameter, short: an object's keys, or its name. */
function shortParam(p: Param): string {
  const of = p.kind === "assign" ? p.left!.tsType ?? p.tsType : p.tsType;
  const named = p.kind === "assign" ? p.left! : p;
  const mark = optional(p) ? "?" : "";
  const props = keys(of);
  if (named.kind === "object" || (props && of?.kind === "typeLiteral")) {
    return capped(props ?? pattern(named).slice(2, -2).split(", ")) + mark;
  }
  return pattern(p) + mark;
}

/** A function's parameters, or a constant's short type; a type is named alone. */
export function short(name: string, d: Declaration): string {
  const def = d.def ?? {};
  if (d.kind === "function") return `${name}(${list((def.params ?? []).map(shortParam))})`;
  const t = def.tsType ? type(def.tsType) : "";
  return d.kind === "variable" && t && t.length <= SHORT_TYPE ? `${name}: ${t}` : name;
}

/** A doc's first sentence, on one line: up to a stop outside code, but "e.g." and "i.e.". */
export function firstSentence(doc: string | undefined): string {
  if (!doc) return "";
  const text = oneLine(doc.split(/\n\s*\n|\n```/)[0]);
  let inCode = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "`") inCode = !inCode;
    else if (!inCode && ".!?".includes(text[i]) && (i + 1 === text.length || text[i + 1] === " ")) {
      if (/(?:^|\W)(?:e\.g|i\.e)$/.test(text.slice(0, i))) continue;
      return text.slice(0, i + 1);
    }
  }
  return text;
}

/** At most `most` characters, cut at a word, never inside code. */
export function cut(text: string, most: number): string {
  if (text.length <= most) return text;
  let end = text.lastIndexOf(" ", most - 1);
  if (end <= 0) return "";
  let head = text.slice(0, end);
  while ((head.match(/`/g) ?? []).length % 2) {
    end = head.lastIndexOf("`");
    head = text.slice(0, end).trimEnd();
  }
  return head.replace(/[\s,;:(–-]+$/, "") + "…";
}

// ---------------------------------------------------------------------------
// The exports, from the code

/** Every entry point and what it exports, in `deno.json`'s order. */
export async function read(root = ROOT): Promise<Entry[]> {
  const deno = JSON.parse(readFileSync(join(root, "deno.json"), "utf8")) as {
    name: string;
    exports: Record<string, string>;
  };
  const files = Object.values(deno.exports);
  const out = new Deno.Command(Deno.execPath(), {
    args: ["doc", "--json", ...files],
    cwd: root,
    stdout: "piped",
    stderr: "piped",
  }).outputSync();
  if (!out.success) throw new Error(new TextDecoder().decode(out.stderr));
  const nodes = (JSON.parse(new TextDecoder().decode(out.stdout)) as {
    version: number;
    nodes: Record<string, { symbols: DocSymbol[] }>;
  }).nodes;
  // What a re-export points at, by where it's declared.
  const declared = new Map<string, Declaration[]>();
  const at = (where: { filename: string; line: number }) => `${where.filename}:${where.line}`;
  for (const node of Object.values(nodes)) {
    for (const symbol of node.symbols) {
      const own = symbol.declarations.filter((d) => d.kind !== "reference");
      if (own.length) declared.set(at(own[0].location), own);
    }
  }
  const entries: Entry[] = [];
  for (const [path, file] of Object.entries(deno.exports)) {
    const url = pathToFileURL(join(root, file)).href;
    const symbols = nodes[url]?.symbols ?? [];
    const named = new Map<string, Export>();
    for (const symbol of symbols) {
      let declarations = symbol.declarations;
      if (declarations[0]?.kind === "reference") {
        declarations = declared.get(at(declarations[0].def!.target!)) ?? [];
      }
      if (!declarations.length) continue;
      const key = at(declarations[0].location);
      named.set(symbol.isDefault ? "default" : symbol.name, {
        name: symbol.name,
        key,
        declarations,
      });
    }
    // A default that's a named export too is that export.
    const fallback = named.get("default");
    const same = fallback &&
      [...named.values()].find((e) => e !== fallback && e.key === fallback.key);
    if (same) {
      same.default = true;
      named.delete("default");
    } else if (fallback) fallback.name = "default";
    const exports = [...named.values()].sort((a, b) =>
      a.name === b.name
        ? 0
        : a.name === "default"
        ? -1
        : b.name === "default"
        ? 1
        : a.name < b.name
        ? -1
        : 1
    );
    entries.push({ spec: `pairz${path.slice(1)}`, file, exports });
  }
  await listedValues(root, entries);
  return entries;
}

/** The values of each constant that's a list of strings, from the module itself. */
async function listedValues(root: string, entries: Entry[]) {
  for (const entry of entries) {
    const lists = entry.exports.filter((e) =>
      e.declarations[0].kind === "variable" && e.declarations[0].def?.tsType?.kind === "array"
    );
    if (!lists.length) continue;
    const module = await import(pathToFileURL(join(root, entry.file)).href);
    for (const e of lists) {
      const value = module[e.name];
      if (Array.isArray(value) && value.length && value.every((v) => typeof v === "string")) {
        e.values = value;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// The two pages

/** Where each export is listed: the first entry point that has it, the runtime's and contracts first. */
function homes(entries: Entry[]): Map<string, string> {
  const rank = (e: Entry) => e.spec === "pairz" ? 0 : e.spec.endsWith("/contract") ? 1 : 2;
  const home = new Map<string, string>();
  for (const entry of [...entries].sort((a, b) => rank(a) - rank(b))) {
    for (const e of entry.exports) if (!home.has(e.key)) home.set(e.key, entry.spec);
  }
  return home;
}

const code = (text: string) => text.includes("`") ? `\`\` ${text} \`\`` : `\`${text}\``;
const isType = (e: Export) => ["typeAlias", "interface"].includes(e.declarations[0].kind);
const docOf = (e: Export) => e.declarations.find((d) => d.jsDoc?.doc)?.jsDoc?.doc;

/** The exports an entry point shares with others: whole entry points, or names from them. */
function shared(entry: Entry, entries: Entry[], home: Map<string, string>): string[] {
  const from = new Map<string, string[]>();
  for (const e of entry.exports) {
    const at = home.get(e.key)!;
    if (at !== entry.spec) from.set(at, [...from.get(at) ?? [], e.name]);
  }
  const lines: string[] = [];
  for (const [spec, names] of from) {
    const there = entries.find((e) => e.spec === spec)!;
    const all = there.exports.every((e) => home.get(e.key) !== spec || names.includes(e.name));
    lines.push(
      all
        ? `- Everything in ${code(spec)}.`
        : `- From ${code(spec)}: ${list(names.map((n) => code(n)))}.`,
    );
  }
  return lines;
}

const header = (title: string, description: string, order: number) =>
  `---\ntitle: "${title}"\ndescription: "${description}"\nsection: "Reference"\norder: ${order}\n---\n\n` +
  `<!-- Made by scripts/digest.ts from the code: run it again rather than edit this page. -->\n`;

/** A feature's entry points, `pairz/features/<name>[/web|/terminal|/contract]`: its name and part. */
const featureOf = (spec: string) => /^pairz\/features\/([^/]+)(\/\w+)?$/.exec(spec);

/** The digest, its docs' sentences cut at `most` characters. */
function digestAt(entries: Entry[], most: number): string {
  const home = homes(entries);
  const lines = [
    header(
      "The API in brief",
      "Every export of every entry point, a line each. Read it first; pairz docs <name> prints one export whole.",
      0,
    ),
    "# The API in brief",
    "",
    "Every export of every entry point, read from the code: a function with its parameters (an",
    "object's keys, `?` when optional), a constant with its type, and the types by name; then, as",
    "room allows, the first words of its doc. `pairz docs <name>` prints an export's whole signature",
    "and doc, and where the docs explain it. The [reference](reference.md) and the guides say how",
    "the pieces fit together.",
    "",
  ];
  /** An entry point's own exports, a line each, then its types and what it shares. */
  const listed = (group: Entry[], mark: (entry: Entry, e: Export) => string) => {
    const own = group.flatMap((entry) =>
      entry.exports.filter((e) => home.get(e.key) === entry.spec).map((e) => ({ entry, e }))
    );
    for (const { entry, e } of own.filter(({ e }) => !isType(e))) {
      const doc = cut(firstSentence(docOf(e)), most);
      const values = e.values ? ` Values: ${list(e.values)}.` : "";
      const said = `${doc}${values}`.trim();
      lines.push(
        `- ${code(short(e.name, e.declarations[0]))}${mark(entry, e)}${said ? `: ${said}` : ""}`,
      );
    }
    const types = own.filter(({ e }) => isType(e)).map(({ entry, e }) => e.name + mark(entry, e));
    if (types.length) lines.push(`- Types: ${list(types)}.`);
    const specs = new Set(group.map((entry) => entry.spec));
    for (const entry of group) {
      lines.push(
        ...shared(entry, entries, home).filter((line) =>
          ![...specs].some((spec) => line.includes(code(spec)))
        ),
      );
    }
    lines.push("");
  };
  for (const entry of entries.filter((entry) => !featureOf(entry.spec))) {
    lines.push(`## ${code(entry.spec)}`, "");
    listed([entry], (_, e) => e.default ? " (default)" : "");
  }
  lines.push(
    "## Features",
    "",
    "`pairz/features/<name>` default-exports the feature, and `/web` and `/terminal` its front ends",
    "where it has them. Each of them exports everything its `/contract` does too, listed with it.",
    "Each feature's page, in [features](reference/features.md), says what it keeps and does.",
    "",
  );
  const features = new Map<string, Entry[]>();
  for (const entry of entries) {
    const [, name] = featureOf(entry.spec) ?? [];
    if (name) features.set(name, [...features.get(name) ?? [], entry]);
  }
  for (const [name, group] of features) {
    const parts = group.map((entry) => featureOf(entry.spec)![2] ?? "").filter(Boolean);
    lines.push(
      `### ${code(`pairz/features/${name}`)}${parts.length ? `, ${list(parts.map(code))}` : ""}`,
      "",
    );
    listed(group, (entry, e) => {
      const part = featureOf(entry.spec)![2];
      const at = part && part !== "/contract" ? code(part) : "";
      return at || e.default ? ` (${list([at, e.default ? "default" : ""].filter(Boolean))})` : "";
    });
  }
  return lines.join("\n");
}

/** How long a doc's sentence may be, longest first, so the digest stays within its budget. */
const LENGTHS = [160, 120, 100, 80, 64, 48, 32, 24, 16, 0];

export function digest(entries: Entry[]): string {
  for (const most of LENGTHS) {
    const text = digestAt(entries, most);
    if (new TextEncoder().encode(text).length <= BUDGET || most === 0) return text;
  }
  throw new Error("unreachable");
}

const importOf = (entry: Entry, e: Export) =>
  e.name === "default"
    ? `import ${
      entry.spec.split("/").pop()!.replace(/\W(\w)/g, (_, c) => c.toUpperCase())
    } from "${entry.spec}";`
    : `import ${isType(e) ? "type " : ""}{ ${e.name} } from "${entry.spec}";`;

export function full(entries: Entry[]): string {
  const home = homes(entries);
  const lines = [
    "<!-- Made by scripts/digest.ts from the code: run it again rather than edit this page. -->",
    "",
    "# Every export",
    "",
    "Each export of each entry point, with its whole signature and doc, read from the code. Not for",
    "reading whole: `pairz docs <name>` prints one, and `docs/digest.md` lists them all.",
    "",
  ];
  for (const entry of entries) {
    lines.push(`## ${code(entry.spec)}`, "");
    for (const e of entry.exports) {
      if (home.get(e.key) !== entry.spec) continue;
      lines.push(`### ${e.name}`, "", "```ts", importOf(entry, e));
      if (e.default) lines.push(importOf(entry, { ...e, name: "default" }));
      for (const d of e.declarations) lines.push(signature(e.name, d));
      lines.push("```", "");
      const docs = [...new Set(e.declarations.map((d) => d.jsDoc?.doc?.trim()).filter(Boolean))];
      for (const doc of docs) lines.push(doc!, "");
      if (e.values) lines.push(`Values: ${list(e.values.map((v) => code(v)))}.`, "");
    }
    const also = shared(entry, entries, home);
    if (also.length) lines.push(...also, "");
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------

if (import.meta.main) {
  const check = Deno.args.includes("--check");
  const entries = await read();
  const pages: [string, string][] = [[DIGEST, digest(entries)], [EXPORTS, full(entries)]];
  const size = new TextEncoder().encode(pages[0][1]).length;
  if (size > BUDGET) {
    console.error(`${DIGEST} would be ${size} bytes, over its ${BUDGET}, even with no docs.`);
    Deno.exit(1);
  }
  const stale = pages.filter(([path, text]) =>
    !existsSync(join(ROOT, path)) ||
    readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n") !== text
  );
  if (check && stale.length) {
    console.error(
      `Stale: ${stale.map(([path]) => path).join(", ")}. Run: deno run -A scripts/digest.ts`,
    );
    Deno.exit(1);
  }
  if (!check) { for (const [path, text] of stale) writeFileSync(join(ROOT, path), text); }
  console.error(
    `${
      check
        ? "Up to date"
        : stale.length
        ? `Wrote ${stale.map(([p]) => p).join(", ")}`
        : "Nothing changed"
    }: ${DIGEST} is ${size} bytes.`,
  );
}
