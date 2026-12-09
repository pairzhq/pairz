import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import type { JSONSchema } from "../runtime/define.ts";
import type { Generated } from "./input-schema.ts";
import type { PackageName } from "./legacy.ts";

const primitives = [
  "collections",
  "actions",
  "events",
  "processors",
  "schedules",
  "resources",
  "routes",
  "adapters",
  "views",
] as const;
type Primitive = typeof primitives[number];
type Entry = { file: string; kind: Primitive; key: string; port?: string };
type Host = "mod" | "web" | "terminal";
type Folder = {
  name: string;
  source: string;
  /** Each host's own fields: `feature.ts`, `feature.web.ts`, `feature.terminal.ts`. */
  fields: Partial<Record<Host, string>>;
  entries: Record<Host, Entry[]>;
};

function entries(dir: string) {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  );
}

function invalid(file: string): never {
  throw new Error(
    `Unexpected declaration ${file}. Keep one default export per file and put shared code in lib/.`,
  );
}

/** Views and resources in a host's folder (`views/web/`, `resources/terminal/`) are that host's. */
const hostOf = (kind: Primitive, folder?: string): Host | undefined =>
  (kind === "views" || kind === "resources") && (folder === "web" || folder === "terminal")
    ? folder
    : undefined;

function scan(folder: Folder, kind: Primitive, parts: string[] = []) {
  const dir = join(folder.source, kind, ...parts);
  for (const item of entries(dir)) {
    const file = join(dir, item.name);
    const nested = kind === "views" ||
      !parts.length && (kind === "adapters" || hostOf(kind, item.name));
    if (item.isDirectory() && nested) {
      scan(folder, kind, [...parts, item.name]);
      continue;
    }
    const host = hostOf(kind, parts[0]) ?? "mod";
    const prefix = host === "mod" ? parts : parts.slice(1);
    const extension = host === "mod" ? /\.ts$/ : /\.tsx?$/;
    if (!item.isFile() || !extension.test(item.name) || item.name.endsWith(".d.ts")) invalid(file);
    const stem = item.name.replace(extension, "");
    if (!stem || (kind === "actions" && !/^[^.]+(?:\.[^.]+)+$/.test(stem))) invalid(file);
    if (kind === "adapters" && parts.length !== 1) invalid(file);
    const key = kind === "routes"
      ? "/" + stem
      : kind === "views"
      ? [...prefix, stem].join(":")
      : stem;
    const entry = {
      file,
      kind,
      key,
      port: kind === "adapters" ? parts[0] : undefined,
    };
    if (
      folder.entries[host].some((e) =>
        e.kind === kind && e.port === entry.port && e.key === entry.key
      )
    ) {
      throw new Error(`${file}: duplicate ${kind} name "${entry.key}".`);
    }
    folder.entries[host].push(entry);
  }
}

/** Reads the declarations of each feature the app still assembles by filename. */
export function folders(root: string): Folder[] {
  const features = join(root, "features");
  if (!existsSync(features)) return [];
  return entries(features).filter((p) => p.isDirectory()).flatMap(({ name }) => {
    const source = join(features, name);
    if (existsSync(join(source, "mod.ts"))) return [];
    const folder: Folder = {
      name,
      source,
      fields: {},
      entries: { mod: [], web: [], terminal: [] },
    };
    for (const item of entries(source)) {
      const file = join(source, item.name);
      if (
        item.name === "lib" && item.isDirectory() || item.name === "contract.ts" && item.isFile()
      ) continue;
      const fields = /^feature(?:\.(web|terminal))?\.ts$/.exec(item.name);
      if (fields && item.isFile()) folder.fields[(fields[1] ?? "mod") as Host] = file;
      else if (item.isDirectory() && primitives.includes(item.name as Primitive)) {
        scan(folder, item.name as Primitive);
      } else invalid(file);
    }
    return [folder];
  });
}

/** Turns a relative filesystem path into an import, with forward slashes on Windows. */
export function specifier(path: string): string {
  const portable = path.replaceAll("\\", "/");
  if (/[#?%]/.test(portable)) {
    throw new Error(`A module filename cannot contain #, ? or %: ${path}`);
  }
  return portable.startsWith("../") ? portable : "./" + portable;
}

// In a JS object literal this key needs brackets to remain an own property.
const literal = (schema: JSONSchema) =>
  JSON.stringify(schema, null, 2).replace(/^(\s*)"__proto__":/gm, '$1["__proto__"]:');
const indent = (text: string, by: string) => text.split("\n").map((line) => by + line);

/** Makes the three host modules in memory. Ejection changes only where their imports start. */
export function modules(
  folder: Folder,
  dest: string,
  schemas: ReadonlyMap<string, Generated>,
  pkg: PackageName = "pairz",
): Map<string, string> {
  const from = JSON.stringify(pkg);
  const files = new Map<string, string>();
  for (const host of ["mod", "web", "terminal"] as const) {
    const imports = [`import { defineFeature } from ${from};`];
    const props = [
      `  name: ${JSON.stringify(host === "mod" ? folder.name : folder.name + "-" + host)},`,
    ];
    const add = (id: string, file: string) =>
      imports.push(`import ${id} from ${JSON.stringify(specifier(relative(dest, file)))};`);
    if (folder.fields[host]) {
      add("feature", folder.fields[host]);
      props.push("  ...feature,");
    }
    const groups = new Map<string, string[]>();
    const ports = new Map<string, string[]>();
    const documents: string[] = [];
    let queried = false;
    const bindings = new Set<string>();
    for (const entry of folder.entries[host]) {
      const words = [entry.port, entry.key].filter(Boolean).join(" ").match(/[a-zA-Z0-9]+/g) ?? [];
      const base = entry.kind.slice(0, -1) +
        words.map((word) => word[0].toUpperCase() + word.slice(1)).join("");
      let id = base;
      for (let suffix = 2; bindings.has(id); suffix++) id = base + suffix;
      bindings.add(id);
      add(id, entry.file);
      const group = entry.port ? ports : groups;
      const key = entry.port ?? entry.kind;
      const lines = group.get(key) ?? [];
      const { schema, queries } = schemas.get(entry.file) ?? {};
      const name = JSON.stringify(entry.key);
      if (schema === undefined && !queries) lines.push(`${name}: ${id},`);
      else {
        const key = entry.kind === "actions" ? "input" : "schema";
        lines.push(`${name}: {`, `  ...${id},`);
        if (schema !== undefined) lines.push(...indent(`${key}: ${literal(schema)},`, "  "));
        if (queries) {
          // A query's params schema, on the query as written (a function or { run, allow }).
          lines.push("  queries: {", `    ...${id}.queries,`);
          for (const [query, input] of Object.entries(queries)) {
            const named = JSON.stringify(query);
            lines.push(
              ...indent(
                `${named}: withInput(${id}.queries?.[${named}], ${literal(input)}),`,
                "    ",
              ),
            );
          }
          lines.push("  },");
          queried = true;
        }
        lines.push("},");
        if (entry.kind === "collections" && schema !== undefined) {
          documents.push(`      ${name}: DocumentOf<typeof ${id}>;`);
        }
      }
      group.set(key, lines);
    }
    if (ports.size) {
      groups.set(
        "adapters",
        [...ports].flatMap(([port, lines]) => [
          `${JSON.stringify(port)}: {`,
          ...lines.map((line) => "  " + line),
          "},",
        ]),
      );
    }
    for (const [kind, lines] of groups) {
      props.push(
        `  ${kind}: {`,
        ...lines.map((line) => "    " + line),
        "  },",
      );
    }
    const types: string[] = [];
    const named = [
      ...documents.length ? ["DocumentOf"] : [],
      ...queried ? ["JSONSchema", "QueryDef"] : [],
    ];
    if (named.length) imports.push(`import type { ${named.join(", ")} } from ${from};`);
    if (documents.length) {
      types.push(
        `declare module ${from} {`,
        "  interface AppDocuments {",
        `    ${JSON.stringify(folder.name)}: {`,
        ...documents,
        "    };",
        "  }",
        "}",
        "",
      );
    }
    if (queried) {
      types.push(
        "// A named query, as a function or { run, allow }, with its params' schema.",
        "const withInput = (query: QueryDef | undefined, input: JSONSchema): QueryDef =>",
        '  typeof query === "function" ? { run: query, input } : { ...query!, input };',
        "",
      );
    }
    files.set(
      join(dest, host + ".ts"),
      [...imports, "", ...types, "export default defineFeature({", ...props, "});", ""].join("\n"),
    );
  }
  return files;
}
