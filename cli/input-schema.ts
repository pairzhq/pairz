/**
 * Build-time schemas for Actions, collections and their named queries, events, and the entries of a
 * resource kind's folder. The app's modules are type-checked, never loaded.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { execPath } from "node:process";
import { pathToFileURL } from "node:url";
import type ts from "typescript";
import { importMapHost } from "./import-map.ts";
import type { JSONSchema } from "../runtime/define.ts";

type TS = typeof ts;
type Schema = Exclude<JSONSchema, boolean> & { prefixItems?: Schema[] };
/**
 * An Action's or a resource entry's `input`, a collection's or an event's `schema`, and each named
 * query's `input`, by name.
 */
export type Generated = { schema?: JSONSchema; queries?: Record<string, JSONSchema> };
type Result = Generated & { error?: never } | { error: string; schema?: never; queries?: never };
type Source = { file: string; kind: "actions" | "collections" | "events" | "resources" };
type Options = { tsconfig?: string; ts?: TS };
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const order = (a: unknown, b: unknown) => compare(JSON.stringify(a), JSON.stringify(b));
type JSONType = Extract<Schema["type"], string>;
/** A `type` list's order when the union isn't written out. */
const KINDS = ["string", "number", "integer", "boolean", "object", "array"];
/** Keywords that apply to `null` too: `T | null` keeps them in T's own `anyOf` branch. */
const EVERY_TYPE = ["enum", "const", "anyOf", "oneOf", "allOf", "not", "$ref", "if"];

async function appCompiler(file: string): Promise<TS> {
  try {
    const fromApp = createRequire(resolve(file));
    if ("Deno" in globalThis) {
      // createRequire on Deno may find a compiler cached for the CLI's own module graph.
      // Look from the Action instead. A Deno app may keep its npm packages in the global cache.
      for (let dir = dirname(resolve(file));; dir = dirname(dir)) {
        const local = join(dir, "node_modules", "typescript");
        if (existsSync(join(local, "package.json"))) return fromApp(local);
        if (dirname(dir) === dir) break;
      }
      // Ask the app's resolver about its npm devDependency or import map (including JSONC).
      const graph = JSON.parse(
        execFileSync(execPath, ["info", "--json", "--frozen", "typescript"], {
          cwd: dirname(resolve(file)),
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        }),
      );
      // The graph may hold more than TypeScript: a JSX import source the config names (React).
      const pkg = (graph.modules ?? []).map((m: { npmPackage?: string }) =>
        graph.npmPackages?.[m.npmPackage ?? ""]
      ).find((p: { name?: string } | undefined) => p?.name === "typescript");
      if (!pkg) throw new Error("No app TypeScript installation");
      return (await import(`npm:typescript@${pkg.version}`)).default;
    }
    const entry = fromApp.resolve("typescript");
    return (await import(pathToFileURL(entry).href)).default;
  } catch (cause) {
    throw new Error(
      "Add typescript as a devDependency of the app to generate schemas from types.",
      {
        cause,
      },
    );
  }
}

function literal(type: ts.Type, { api, checker }: Reader) {
  if (type.isStringLiteral() || type.isNumberLiteral()) return type.value;
  if (type.flags & api.TypeFlags.BooleanLiteral) {
    return checker.typeToString(type) === "true";
  }
  if (type.flags & api.TypeFlags.Null) return null;
  return undefined;
}

type Reader = ReturnType<typeof reader>;

function reader(api: TS, program: ts.Program) {
  const checker = program.getTypeChecker();
  const standard = (symbol: ts.Symbol) =>
    symbol.declarations?.some((d) => program.isSourceFileDefaultLibrary(d.getSourceFile()));
  function symbolAt(node: ts.Node) {
    const symbol = checker.getSymbolAtLocation(node);
    if (!symbol || !(symbol.flags & api.SymbolFlags.Alias)) return symbol;
    const target = checker.getAliasedSymbol(symbol);
    if (!target.declarations?.length) {
      // Follow re-exports to the actual missing import, also in the input's nested types.
      const seen = new Set<ts.Symbol>();
      let alias: ts.Symbol | undefined = symbol;
      while (alias && !seen.has(alias)) {
        seen.add(alias);
        let at: ts.Node | undefined = alias.declarations?.[0];
        while (at && !api.isImportDeclaration(at) && !api.isExportDeclaration(at)) at = at.parent;
        const specifier = at?.moduleSpecifier;
        if (specifier && !checker.getSymbolAtLocation(specifier)) {
          const file = specifier.getSourceFile();
          const { line, character } = file.getLineAndCharacterOfPosition(specifier.getStart(file));
          throw new Error(
            `${file.fileName}:${line + 1}:${character + 1} cannot resolve import ${
              specifier.getText(file)
            }`,
          );
        }
        alias = checker.getImmediateAliasedSymbol(alias);
        if (alias && !(alias.flags & api.SymbolFlags.Alias)) break;
      }
    }
    return target;
  }
  return { api, checker, standard, symbolAt };
}

/** Where `constValue` found a value that isn't a literal: its keys, and its type. */
type Miss = { path: string[]; type?: ts.Type };

/**
 * Read a singleton type (the value of an `as const` schema) without evaluating any initializer.
 * A value that isn't a literal gives `undefined`, and `miss` says which one.
 */
function constValue(type: ts.Type, at: ts.Node, r: Reader, miss: Miss = { path: [] }): unknown {
  const value = literal(type, r);
  if (value !== undefined) return value;
  if (r.checker.isTupleType(type)) {
    const items = [];
    for (const [i, item] of r.checker.getTypeArguments(type as ts.TypeReference).entries()) {
      miss.path.push(String(i));
      const v = constValue(item, at, r, miss);
      if (v === undefined) return undefined;
      miss.path.pop();
      items.push(v);
    }
    return items;
  } else if (
    !type.isClassOrInterface() && type.flags & r.api.TypeFlags.Object &&
    type.getCallSignatures().length === 0 && !r.checker.getIndexInfosOfType(type).length
  ) {
    const entries = [];
    for (const field of [...type.getProperties()].sort((a, b) => compare(a.name, b.name))) {
      const child = r.checker.getTypeOfSymbolAtLocation(field, at);
      miss.path.push(field.name);
      // A widened or computed value can still be used through its inferred TypeScript shape.
      if (
        !field.declarations?.some((d) =>
          r.api.isPropertyAssignment(d) ||
          r.api.isShorthandPropertyAssignment(d) || r.api.isPropertySignature(d)
        )
      ) {
        miss.type = child;
        return undefined;
      }
      const v = constValue(child, at, r, miss);
      if (v === undefined) return undefined;
      miss.path.pop();
      entries.push([field.name, v]);
    }
    return Object.fromEntries(entries);
  }
  miss.type = type;
  return undefined;
}

/**
 * Follow aliases to the collection's literal schema. Project simple closed objects field by field.
 * `Infer<typeof X>` of an `X` that isn't a literal (`as const`, every value literal) is an error:
 * its TypeScript type would lose what the schema says (whole numbers, bounds, formats).
 */
function collectionSchema(
  node: ts.TypeNode,
  r: Reader,
  path: string,
  seen = new Set<ts.Node>(),
): Schema | undefined {
  const { api, checker } = r;
  if (!api.isTypeReferenceNode(node) || seen.has(node)) return;
  seen.add(node);
  const symbol = r.symbolAt(node.typeName);
  const args = node.typeArguments ?? [];
  if (!symbol) return;
  if (
    pairz(symbol, "Infer") && args[0] && api.isTypeQueryNode(args[0])
  ) {
    const value = checker.getTypeFromTypeNode(args[0]);
    const miss: Miss = { path: [] };
    const schema = constValue(value, args[0], r, miss);
    if (schema && typeof schema === "object" && !Array.isArray(schema)) return schema as Schema;
    if (schema === undefined && !(value.flags & api.TypeFlags.Any)) {
      const name = args[0].exprName.getText();
      const where = [name, ...miss.path].join(".");
      const read = miss.type ? checker.typeToString(miss.type) : "?";
      throw new Error(
        `${path}: Infer<typeof ${name}>: \`${where}\` isn't a literal (TypeScript reads it as ` +
          `\`${read}\`), so the schema's types and constraints would be lost: write it with ` +
          `literal values only, \`as const\` (\`const ${name} = { … } as const\`)`,
      );
    }
    return;
  }
  if (r.standard(symbol) && ["Partial", "Pick", "Omit"].includes(symbol.name) && args[0]) {
    const base = collectionSchema(args[0], r, path, seen);
    if (
      base?.type !== "object" || !base.properties || base.additionalProperties !== false ||
      Object.keys(base).some((k) =>
        !["type", "properties", "additionalProperties", "required", "description", "title"]
          .includes(k)
      )
    ) return;
    let keys: string[] = [];
    if (symbol.name !== "Partial") {
      if (!args[1]) return;
      const selection = checker.getTypeFromTypeNode(args[1]);
      const members = selection.isUnion() ? selection.types : [selection];
      if (!members.every((t) => t.isStringLiteral())) return;
      keys = members.map((t) => t.value);
    }
    const fields = Object.keys(base.properties).filter((key) =>
      symbol.name === "Partial" ||
      (symbol.name === "Pick" ? keys.includes(key) : !keys.includes(key))
    );
    const properties = Object.fromEntries(
      Object.entries(base.properties).filter(([key]) => fields.includes(key)),
    );
    const { required, ...rest } = base;
    const needed = symbol.name === "Partial" ? [] : required?.filter((k) => fields.includes(k));
    return { ...rest, properties, ...(needed?.length ? { required: needed } : {}) };
  }
  const alias = symbol.declarations?.find(api.isTypeAliasDeclaration);
  if (alias && !alias.typeParameters) return collectionSchema(alias.type, r, path, seen);
}

/** Pairz's own declaration of `name` (Infer, Json, NoFields): in its runtime's define module. */
const pairz = (symbol: ts.Symbol, name = symbol.name) =>
  symbol.name === name &&
  !!symbol.declarations?.some((d) =>
    /[/\\]runtime[/\\]define(?:\.d)?\.ts$/.test(d.getSourceFile().fileName)
  );

/**
 * A `/** … *\/` comment on the same line as the token before a declaration, right before it
 * (`{ a: string; /** @minimum 1 *\/ b?: number }`), as a description and tags: TypeScript reads
 * a comment after a token on its line as that token's, so the declaration has no JSDoc of its own.
 */
function sameLineDoc(
  symbol: ts.Symbol,
  { api }: Reader,
): { description: string; tags: { name: string; value: string }[] } | undefined {
  for (const declaration of symbol.declarations ?? []) {
    const text = declaration.getSourceFile().text;
    const start = declaration.getStart();
    const comment = (api.getTrailingCommentRanges(text, declaration.pos) ?? []).findLast((c) =>
      c.kind === api.SyntaxKind.MultiLineCommentTrivia && text.startsWith("/**", c.pos) &&
      !text.startsWith("/**/", c.pos) && !/\n/.test(text.slice(c.end, start))
    );
    if (!comment) continue;
    // Read as TypeScript reads a JSDoc: on a declaration of its own.
    const file = api.createSourceFile(
      "doc.ts",
      `${text.slice(comment.pos, comment.end)}\ntype _ = 0;`,
      api.ScriptTarget.Latest,
      true,
    );
    const [doc] = api.getJSDocCommentsAndTags(file.statements[0]).filter(api.isJSDoc);
    if (!doc) continue;
    return {
      description: api.getTextOfJSDocComment(doc.comment) ?? "",
      tags: (doc.tags ?? []).map((tag) => ({
        name: tag.tagName.text,
        // `@type {integer}` holds its value as a type expression, not a comment.
        value: api.isJSDocTypeTag(tag)
          ? tag.typeExpression.getText(file)
          : (api.getTextOfJSDocComment(tag.comment) ?? "").trim(),
      })),
    };
  }
}

function documented(
  schema: Schema,
  symbol: ts.Symbol | undefined,
  r: Reader,
  path: string,
): Schema {
  if (!symbol || r.standard(symbol)) return schema;
  let description = r.api.displayPartsToString(symbol.getDocumentationComment(r.checker));
  let found = symbol.getJsDocTags(r.checker).map(({ name, text }) => ({
    name,
    value: r.api.displayPartsToString(text).trim(),
  }));
  if (!description && !found.length) {
    const same = sameLineDoc(symbol, r);
    if (same) [description, found] = [same.description, same.tags];
  }
  const tags: Record<string, unknown> = description ? { description } : {};
  for (const { name, value } of found) {
    const invalid = () => {
      throw new Error(`${path}: invalid @${name} ${value}`);
    };
    if (
      [
        "minimum",
        "maximum",
        "exclusiveMinimum",
        "exclusiveMaximum",
        "minLength",
        "maxLength",
        "minItems",
        "maxItems",
      ].includes(name)
    ) {
      const n = Number(value);
      if (
        !value || !Number.isFinite(n) ||
        (/(Length|Items)$/.test(name) && (!Number.isInteger(n) || n < 0))
      ) invalid();
      tags[name] = name === "minItems"
        ? Math.max(n, schema.minItems ?? 0)
        : name === "maxItems"
        ? Math.min(n, schema.maxItems ?? Infinity)
        : n;
    } else if (name === "pattern" || name === "format") {
      if (name === "pattern") {
        try {
          new RegExp(value, "u");
        } catch {
          invalid();
        }
      }
      tags[name] = value;
    } else if (name === "uniqueItems") {
      if (!["", "true", "false"].includes(value)) invalid();
      tags[name] = value !== "false";
    } else if (name === "default" || name === "examples") {
      let parsed: unknown;
      try {
        parsed = JSON.parse(value);
      } catch {
        if (name === "examples") invalid();
        parsed = value;
      }
      if (name === "examples" && !Array.isArray(parsed)) invalid();
      tags[name] = parsed;
    } else if (name === "integer" || (name === "type" && /^\{?integer\}?$/.test(value))) {
      // An integer constraint also applies when the property's type includes null.
      if (schema.type === "number") tags.type = "integer";
      else if (Array.isArray(schema.type) && schema.type.includes("number")) {
        tags.type = schema.type.map((t) => t === "number" ? "integer" : t);
      } else tags.multipleOf = 1;
    }
  }
  return { ...schema, ...tags };
}

function unresolved(type: ts.Type, api: TS): boolean {
  return !!(type.flags & api.TypeFlags.Instantiable) ||
    (type.isUnionOrIntersection() && type.types.some((t) => unresolved(t, api)));
}

function hasLocalRef(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, child]) =>
    (key === "$ref" || key === "$recursiveRef" || key === "$dynamicRef") &&
      typeof child === "string" && child.startsWith("#") || hasLocalRef(child)
  );
}

/**
 * The parameters of the generic aliases a node is inside, each bound to the node written for it
 * where the alias is used, with that node's own scope.
 */
type Scope = ReadonlyMap<ts.Symbol, readonly [ts.TypeNode, Scope]>;
const NONE: Scope = new Map();

function converter(r: Reader, input: ts.TypeNode, document: boolean) {
  const { api, checker } = r;
  const F = api.TypeFlags;
  const active = new Set<ts.Type>();
  // Schemas embedded as written (`Infer<typeof schema>`): a union never merges one into a type list.
  const asWritten = new WeakSet<Schema>();
  let embedded = 0;
  // When each `Infer<typeof …>` was last read, by the count of conversions started.
  const reached = new Map<ts.Node, number>();
  let started = 0;

  /** What's written for the generic alias's parameter a node names, if it names one. */
  const argument = (node: ts.Node, scope: Scope) => {
    const symbol = api.isTypeReferenceNode(node) && checker.getSymbolAtLocation(node.typeName);
    return symbol ? scope.get(symbol) : undefined;
  };
  /** A node, through the parameters it names, as written for them. */
  function bound(node: ts.TypeNode, scope: Scope): [ts.TypeNode, Scope] {
    for (let at = argument(node, scope); at; at = argument(node, scope)) [node, scope] = at;
    return [node, scope];
  }
  /** Whether a node names a parameter the scope binds: its type is then the generic one. */
  const binds = (node: ts.Node, scope: Scope): boolean =>
    !!argument(node, scope) ||
    !!api.forEachChild(node, (child) => binds(child, scope) || undefined);

  /**
   * An alias as its body, but Pairz's own (Infer, Json, NoFields). A generic one's parameters are
   * bound to the arguments written, unless it's in a declaration file (the standard library's
   * `Partial`, `Readonly`…) or a mapped type: TypeScript reads those.
   */
  function expand(node: ts.TypeReferenceNode, scope: Scope): [ts.TypeNode, Scope] | undefined {
    const symbol = r.symbolAt(node.typeName);
    const alias = symbol?.declarations?.find(api.isTypeAliasDeclaration);
    if (!symbol || !alias || pairz(symbol)) return;
    const params = alias.typeParameters;
    if (!params) return [alias.type, NONE];
    const args = node.typeArguments;
    if (
      alias.getSourceFile().isDeclarationFile || api.isMappedTypeNode(alias.type) ||
      args?.length !== params.length
    ) return;
    return [
      alias.type,
      new Map(params.map((p, i) => [checker.getSymbolAtLocation(p.name)!, [args[i], scope]])),
    ];
  }

  /** The `Infer<typeof …>` a node writes, through the parameters it names. */
  function infers(node: ts.Node, scope: Scope, found: ts.TypeReferenceNode[] = []) {
    const at = argument(node, scope);
    if (at) return infers(...at, found);
    if (api.isTypeReferenceNode(node)) {
      const symbol = r.symbolAt(node.typeName);
      if (
        symbol && pairz(symbol, "Infer") &&
        node.typeArguments?.[0]?.kind === api.SyntaxKind.TypeQuery
      ) {
        found.push(node);
      }
    }
    api.forEachChild(node, (child) => void infers(child, scope, found));
    return found;
  }

  function convert(type: ts.Type, path: string, at?: ts.TypeNode, outer = NONE): Schema {
    if (type.aliasSymbol && pairz(type.aliasSymbol, "Json")) return {};
    if (active.has(type)) throw new Error(`${path}: recursive type ${checker.typeToString(type)}`);
    active.add(type);
    const start = ++started;
    try {
      const [node, inner] = at ? bound(at, outer) : [undefined, outer];
      // A mapped or intersected property can have a different type than its declaration.
      // Only reuse that declaration's schema when it still describes this value. An optional one
      // adds `undefined`; to a type TypeScript can't read (an `Infer` without its types), `any`.
      // In a generic alias, a node naming its parameters has the generic type: it's as written.
      const declared = node && checker.getTypeFromTypeNode(node);
      const matches = declared === type || (declared && type.isUnion() &&
        checker.getNullableType(declared, F.Undefined) === type) ||
        (declared && declared.flags & F.Any && type.flags & F.Any) || (node && binds(node, inner));
      let [written, scope] = [matches ? node : undefined, inner];
      const names = new Set<ts.Symbol>();
      // Primitive aliases disappear from the checked type. Read their docs from the annotation.
      while (written) {
        [written, scope] = bound(written, scope);
        if (
          api.isParenthesizedTypeNode(written) ||
          (api.isTypeOperatorNode(written) && written.operator === api.SyntaxKind.ReadonlyKeyword)
        ) {
          written = written.type;
          continue;
        }
        // `T | undefined` says what `field?: T` does: the value is a T.
        const defined = api.isUnionTypeNode(written) &&
          written.types.filter((t) => t.kind !== api.SyntaxKind.UndefinedKeyword);
        if (defined && defined.length === 1) {
          written = defined[0];
          continue;
        }
        if (!api.isTypeReferenceNode(written)) break;
        const name = r.symbolAt(written.typeName);
        // Any JSON value, on purpose: no constraint (where `unknown` is an error).
        if (name && pairz(name, "Json")) return {};
        // No fields, as the runtime's own input for an Action that takes none.
        if (name && pairz(name, "NoFields")) {
          return { type: "object", properties: {}, additionalProperties: false };
        }
        if (!name || names.has(name)) break;
        names.add(name);
        const body = expand(written, scope);
        if (!body) break;
        [written, scope] = body;
      }
      const read = new Set<ts.Node>();
      const kept = written && collectionSchema(written, r, path, read);
      for (const infer of read) reached.set(infer, started);
      // The description of Infer itself describes the helper, not the input.
      if (kept && written && api.isTypeReferenceNode(written)) {
        const helper = r.symbolAt(written.typeName);
        if (helper) names.delete(helper);
      }
      let schema = kept ?? shape(type, path, written, scope);
      // A literal with fragment references is a schema resource of its own. A relative id
      // preserves its base directory and keeps two embedded copies independently addressable.
      if (kept && node !== input && !kept.$id && hasLocalRef(kept)) {
        schema = { ...kept, $id: `./pairz-embedded-${++embedded}` };
      }
      if (
        document && path === "schema" && schema.properties &&
        Object.hasOwn(schema.properties, "_id")
      ) {
        // The owner validates the fields after stripping the top-level _id.
        // Nested ids and Action inputs are ordinary user fields.
        const field = type.getProperty("_id");
        if (field) {
          const id = checker.getTypeOfSymbolAtLocation(field, input);
          const parts = id.isUnion() ? id.types : [id];
          if (
            !parts.some((p) => p.flags & F.String) ||
            parts.some((p) => !(p.flags & (F.String | F.Undefined)))
          ) {
            throw new Error("schema._id: use string or omit the runtime's id");
          }
        }
        const { _id, ...properties } = schema.properties;
        const { required, ...rest } = schema;
        const fields = required?.filter((name) => name !== "_id");
        schema = { ...rest, properties, ...(fields?.length ? { required: fields } : {}) };
      }
      const resolved = type.aliasSymbol ?? type.symbol;
      if (!kept && resolved) names.add(resolved);
      for (const name of [...names].reverse()) schema = documented(schema, name, r, path);
      if (kept) asWritten.add(schema);
      // An embedded schema written here that this conversion didn't read would leave what it
      // says out: an error, never a wider schema.
      for (const lost of written ? infers(written, scope) : []) {
        if ((reached.get(lost) ?? 0) >= start) continue;
        collectionSchema(lost, r, path); // One that isn't `as const` says so.
        throw new Error(
          `${path}: ${lost.getText()} is in a type gen reads from TypeScript (an intersection, a ` +
            `mapped type, a generic interface, a union another member covers), which would lose ` +
            `what its schema says`,
        );
      }
      return schema;
    } finally {
      active.delete(type);
    }
  }

  /**
   * A union that isn't only literals, its members in the order written (sorted when the union
   * isn't written out, as through a generic): kinds alone (`string`, `Record<string, unknown>`,
   * `Json[]`, `null`) are one `type` list, null last; `T | null` is `type: [T, "null"]` with T's
   * constraints beside it, unless T is an object or an embedded schema; anything else is an
   * `anyOf`.
   */
  function union(
    members: (ts.Type | "boolean")[],
    path: string,
    node: ts.TypeNode | undefined,
    scope: Scope,
  ): Schema {
    // An alias of a union, generic or not, is its members.
    const leaves = (n: ts.TypeNode, scope: Scope): [ts.TypeNode, Scope][] => {
      [n, scope] = bound(n, scope);
      if (api.isParenthesizedTypeNode(n)) return leaves(n.type, scope);
      if (api.isUnionTypeNode(n)) return n.types.flatMap((t) => leaves(t, scope));
      const body = api.isTypeReferenceNode(n) && expand(n, scope);
      const inner = body ? leaves(...body) : [];
      return inner.length > 1 ? inner : [[n, scope]];
    };
    const nodes = node ? leaves(node, scope) : [];
    const places = members.map((m) =>
      nodes.findIndex(([n]) =>
        m === "boolean"
          ? n.kind === api.SyntaxKind.BooleanKeyword
          : checker.getTypeFromTypeNode(n) === m
      )
    );
    const written = places.every((at) => at >= 0);
    const parts = members.map((m, i) => ({
      at: places[i],
      schema: m === "boolean"
        ? { type: "boolean" as const }
        : convert(m, path, ...nodes[places[i]] ?? [undefined, scope]),
    }));
    const schemas = written
      ? parts.sort((a, b) => a.at - b.at).map((p) => p.schema)
      : parts.map((p) => p.schema).sort(order);
    const kindOf = (s: Schema) =>
      Object.keys(s).length === 1 && typeof s.type === "string" && !asWritten.has(s)
        ? s.type
        : undefined;
    const kinds = schemas.map(kindOf);
    if (kinds.every((k) => k) && new Set(kinds).size === kinds.length) {
      const named = (kinds as string[]).filter((k) => k !== "null");
      if (!written) named.sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b));
      return { type: [...named, ...named.length < kinds.length ? ["null"] : []] as JSONType[] };
    }
    const [inner, ...more] = schemas.filter((s) => kindOf(s) !== "null");
    if (
      !more.length && schemas.length === 2 && typeof inner.type === "string" &&
      inner.type !== "object" && !asWritten.has(inner) &&
      !Object.keys(inner).some((k) => EVERY_TYPE.includes(k))
    ) return { ...inner, type: [inner.type, "null"] };
    return { anyOf: schemas };
  }

  function shape(type: ts.Type, path: string, node: ts.TypeNode | undefined, scope: Scope): Schema {
    const fail = (reason: string): never => {
      throw new Error(`${path}: ${reason}`);
    };
    if (type.flags & F.Boolean) return { type: "boolean" };
    const value = literal(type, r);
    if (value === null) return { type: "null" };
    // A string literal is an enum of one, typed, as a union of them is.
    if (typeof value === "string") return { type: "string", enum: [value] };
    if (value !== undefined) return { const: value };
    if (type.flags & F.String) return { type: "string" };
    if (type.flags & F.Number) return { type: "number" };
    if (type.isUnion()) {
      const variants = type.types.filter((t) => !(t.flags & F.Undefined));
      if (variants.length === 1) return convert(variants[0], path, node, scope);
      // The checker spells `boolean` as `false | true`: an optional or nullable one is a boolean.
      const boolean = variants.filter((t) => t.flags & F.BooleanLiteral).length === 2;
      const others = boolean ? variants.filter((t) => !(t.flags & F.BooleanLiteral)) : variants;
      if (boolean && !others.length) return { type: "boolean" };
      const values = others.map((t) => literal(t, r));
      if (!boolean && values.every((v) => v !== undefined)) {
        const strings = values.every((v) => typeof v === "string");
        return { ...(strings ? { type: "string" as const } : {}), enum: values.sort(order) };
      }
      return union([...boolean ? ["boolean" as const] : [], ...others], path, node, scope);
    }
    if (type.getCallSignatures().length || type.getConstructSignatures().length) {
      return fail("functions cannot be sent as JSON");
    }
    const members = type.isIntersection() ? type.types : [type];
    if (members.some((t) => t.symbol?.name === "Date" && r.standard(t.symbol))) {
      return fail("Date cannot be sent as JSON: use `string` with `/** @format date-time */`");
    }
    if (type.isIntersection()) {
      if (!type.types.every((t) => t.flags & F.Object)) {
        return fail(`unsupported intersection ${checker.typeToString(type)}`);
      }
      for (const member of type.types) {
        if ((member.symbol?.flags ?? 0) & api.SymbolFlags.Class) {
          return fail(`class instance ${checker.typeToString(member)}`);
        }
      }
    } else if (!(type.flags & F.Object)) {
      const reason = type.flags & F.Instantiable ? "unresolved generic" : "unsupported type";
      return fail(`${reason} ${checker.typeToString(type)}`);
    }
    if (checker.isTupleType(type)) {
      const tuple = type as ts.TupleTypeReference;
      const { fixedLength, minLength, elementFlags } = tuple.target;
      const args = checker.getTypeArguments(tuple);
      if (elementFlags.slice(fixedLength).some((f) => f !== api.ElementFlags.Rest)) {
        return fail("tuple needs a fixed prefix followed by an optional rest");
      }
      const elements = node && api.isTupleTypeNode(node) ? node.elements : [];
      const prefixItems = args.slice(0, fixedLength).map((t, i) => {
        const element = elements[i];
        const annotation =
          element && (api.isNamedTupleMember(element) || api.isOptionalTypeNode(element))
            ? element.type
            : element;
        return convert(t, `${path}[${i}]`, annotation, scope);
      });
      return {
        type: "array",
        ...(prefixItems.length ? { prefixItems } : {}),
        minItems: minLength,
        ...(args.length > fixedLength
          ? { items: convert(args[fixedLength], `${path}[]`) }
          : { maxItems: fixedLength }),
      };
    }
    if (checker.isArrayType(type)) {
      const itemNode = node &&
        (api.isArrayTypeNode(node)
          ? node.elementType
          : api.isTypeReferenceNode(node)
          ? node.typeArguments?.[0]
          : undefined);
      const items = convert(
        checker.getTypeArguments(type as ts.TypeReference)[0],
        `${path}[]`,
        itemNode,
        scope,
      );
      // An array of any JSON value (`Json[]`) is just an array.
      return { type: "array", ...(Object.keys(items).length ? { items } : {}) };
    }
    if ((type.symbol?.flags ?? 0) & api.SymbolFlags.Class) {
      return fail(`class instance ${checker.typeToString(type)}`);
    }
    if (
      type.aliasTypeArguments?.some((t) => unresolved(t, api)) ||
      (node && api.isMappedTypeNode(node) && node.typeParameter.constraint &&
        unresolved(checker.getTypeFromTypeNode(node.typeParameter.constraint), api))
    ) {
      return fail(`unresolved generic ${checker.typeToString(type)}`);
    }
    const entries = [];
    const required = [];
    for (const field of [...type.getProperties()].sort((a, b) => compare(a.name, b.name))) {
      if (field.escapedName.toString().startsWith("__@")) {
        return fail(`symbol property ${field.name}`);
      }
      const at = field.valueDeclaration ?? field.declarations?.[0] ?? input;
      const child = checker.getTypeOfSymbolAtLocation(field, at);
      const fieldPath = `${path}.${field.name}`;
      const annotation = at && (api.isPropertySignature(at) || api.isPropertyDeclaration(at))
        ? at.type
        : undefined;
      entries.push([
        field.name,
        documented(convert(child, fieldPath, annotation, scope), field, r, fieldPath),
      ]);
      if (
        !(field.flags & api.SymbolFlags.Optional) &&
        !(child.isUnion() && child.types.some((t) => t.flags & F.Undefined))
      ) required.push(field.name);
    }
    const indexes = checker.getIndexInfosOfType(type);
    if (indexes.some((i) => !(i.keyType.flags & F.String))) {
      return fail("only string index signatures can be generated");
    }
    // A Record's keys alone (`Record<string, T>`) have no `properties`; `{}` keeps them empty.
    const named = entries.length || !indexes.length
      ? { properties: Object.fromEntries(entries) }
      : {};
    // `[key: string]: unknown` (or `& Record<string, unknown>`) leaves it open: any other field.
    if (indexes.length && indexes[0].type.flags & F.Unknown) {
      return { type: "object", ...named, ...(required.length ? { required } : {}) };
    }
    // `Record<string, never>`: no field at all (an Action that takes nothing).
    if (indexes.length && indexes[0].type.flags & F.Never) {
      return {
        type: "object",
        ...named,
        ...(required.length ? { required } : {}),
        additionalProperties: false,
      };
    }
    return {
      type: "object",
      ...named,
      ...(required.length ? { required } : {}),
      additionalProperties: indexes.length
        ? convert(
          indexes[0].type,
          `${path}[*]`,
          indexes[0].declaration?.type ??
            (node && api.isTypeReferenceNode(node) && r.symbolAt(node.typeName)?.name === "Record"
              ? node.typeArguments?.[1]
              : undefined),
          scope,
        )
        : false,
    };
  }
  return convert;
}

/** Each named query's `input` from its typed params, as an Action's from `run`'s. */
function querySchemas(object: ts.Type, at: ts.Node, r: Reader) {
  const { api, checker } = r;
  const queries = object.getProperty("queries");
  if (!queries) return;
  const schemas: Record<string, Schema> = {};
  const defs = checker.getTypeOfSymbolAtLocation(queries, at).getProperties();
  for (const query of [...defs].sort((a, b) => compare(a.name, b.name))) {
    const def = checker.getTypeOfSymbolAtLocation(query, at);
    // A bare function, or the run of { run, allow }. An explicit input wins.
    const run = def.getCallSignatures().length ? query : def.getProperty("run");
    if (!run || def.getProperty("input")) continue;
    const signatures = checker.getTypeOfSymbolAtLocation(run, at).getCallSignatures();
    const decl = signatures.length === 1 ? signatures[0].getDeclaration() : undefined;
    const params = decl?.parameters.filter((p) => p.name.getText() !== "this")[1];
    // Untyped params are any, as the runtime's QueryFn declares them.
    const type = params?.type && checker.getTypeFromTypeNode(params.type);
    if (!params?.type || !type || type.flags & api.TypeFlags.Any) continue;
    const path = `queries.${query.name}.input`;
    try {
      schemas[query.name] = converter(r, params.type, false)(type, path, params.type);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(message.startsWith(path) ? message : `${path}: ${message}`);
    }
  }
  return Object.keys(schemas).length ? schemas : undefined;
}

/**
 * A collection's schema from defineCollection's document type, or an event's from defineEvent's
 * data type: an object either way. An event's `_id`, if it has one, is a field like any other.
 */
function documentSchema(call: ts.CallExpression, r: Reader, kind: "collections" | "events") {
  const { api, checker } = r;
  const type = call.typeArguments?.[0];
  const [factory, what] = kind === "collections"
    ? ["defineCollection", "a document"]
    : ["defineEvent", "an event's data"];
  if (!type) throw new Error(`schema: give ${factory} the type of ${what} or a schema`);
  const doc = checker.getTypeFromTypeNode(type);
  const members = doc.isUnion() ? doc.types : [doc];
  if (
    members.some((t) =>
      !(t.flags & (api.TypeFlags.Object | api.TypeFlags.Intersection)) ||
      checker.isArrayType(t) || checker.isTupleType(t)
    )
  ) {
    throw new Error(`schema: ${what} must be an object`);
  }
  return converter(r, type, kind === "collections")(doc, "schema", type);
}

/**
 * A resource entry's `input` (`resources/<kind>/<name>.ts`), whatever the kind: the type of its
 * `run`'s first parameter, when it gives one and no `input`. The entry is the object as written, or
 * the one a call wraps (`helper({ … })`).
 */
function entryInput(definition: ts.Expression, r: Reader): Generated | undefined {
  const { checker } = r;
  const object = checker.getTypeAtLocation(definition);
  const run = object.getProperty("run");
  if (!run || object.getProperty("input")) return;
  const signatures = checker.getTypeOfSymbolAtLocation(run, definition).getCallSignatures();
  const decl = signatures.length === 1 ? signatures[0].getDeclaration() : undefined;
  const input = decl?.parameters.filter((p) => p.name.getText() !== "this")[0];
  if (!input?.type) return;
  return {
    schema: converter(r, input.type, false)(
      checker.getTypeFromTypeNode(input.type),
      "input",
      input.type,
    ),
  };
}

function declarationSchema(
  source: ts.SourceFile,
  kind: Source["kind"],
  r: Reader,
): Generated | undefined {
  const { api, checker } = r;
  const module = checker.getSymbolAtLocation(source);
  const symbol = module && checker.getExportsOfModule(module).find((s) => s.name === "default");
  const exported = symbol &&
    (symbol.flags & api.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol)
      .valueDeclaration;
  const collection = kind === "collections";
  const key = collection || kind === "events" ? "schema" : "input";
  const initial = exported &&
    (api.isExportAssignment(exported)
      ? exported.expression
      : api.isVariableDeclaration(exported)
      ? exported.initializer
      : undefined);
  // A resource entry may be a function or a class (a web component): no object, no input.
  if (!initial && kind === "resources") return;
  if (!initial) throw new Error(`${key}: expected a default export`);
  let expr = initial;
  const seen = new Set<ts.Expression>();
  while (!seen.has(expr)) {
    seen.add(expr);
    if (
      api.isAsExpression(expr) || api.isSatisfiesExpression(expr) ||
      api.isParenthesizedExpression(expr)
    ) expr = expr.expression;
    else if (api.isIdentifier(expr)) {
      const decl = r.symbolAt(expr)?.valueDeclaration;
      if (!decl || !api.isVariableDeclaration(decl) || !decl.initializer) break;
      expr = decl.initializer;
    } else break;
  }
  const call = api.isCallExpression(expr) ? expr : undefined;
  const definition = call?.arguments[0] ?? expr;
  if (kind === "resources") return entryInput(definition, r);
  const factory = collection
    ? "defineCollection"
    : kind === "events"
    ? "defineEvent"
    : "defineAction";
  const object = checker.getTypeAtLocation(definition);
  const explicit = !!object.getProperty(key);
  if (
    call && r.symbolAt(call.expression)?.name !== factory && call.expression.getText() !== factory
  ) {
    // Existing factories can return complete declarations of their own.
    if (explicit || checker.getTypeAtLocation(call).getProperty(key)) return;
    throw new Error(`${key}: expected ${factory}({...}) or a declaration object`);
  }
  // An event written as an object ({ schema } satisfies EventDef) has its schema.
  if (kind === "events") {
    return explicit || !call ? undefined : { schema: documentSchema(call, r, kind) };
  }
  if (collection) {
    // A plain { indexes } extends an earlier collection.
    const schema = explicit || !call ? undefined : documentSchema(call, r, kind);
    const queries = querySchemas(object, definition, r);
    return schema || queries
      ? { ...(schema && { schema }), ...(queries && { queries }) }
      : undefined;
  }
  if (explicit) return;
  const run = object.getProperty("run");
  const signatures = run && checker.getTypeOfSymbolAtLocation(run, expr).getCallSignatures();
  const decl = signatures?.length === 1 && signatures[0].getDeclaration();
  if (!decl) throw new Error("input: expected a single run signature");
  const input = decl.parameters.filter((p) => p.name.getText() !== "this")[1];
  if (!input) return;
  if (!input.type) throw new Error("input: declare the type of run's second parameter");
  return {
    schema: converter(r, input.type, false)(
      checker.getTypeFromTypeNode(input.type),
      "input",
      input.type,
    ),
  };
}

/** Read Action input annotations, collection and event type arguments, query params and the
 * first parameter of a resource entry's run with one app TypeScript program. Results use the
 * supplied file paths. Explicit schemas and declarations needing none are skipped.
 */
export async function schemasFromTypes(
  sources: readonly Source[],
  options: Options = {},
): Promise<Map<string, Result | undefined>> {
  const files = sources.map((s) => s.file);
  const results = new Map<string, Result | undefined>();
  if (!files.length) return results;
  const api = options.ts ?? await appCompiler(options.tsconfig ?? files[0]);
  const config = options.tsconfig
    ? resolve(options.tsconfig)
    : api.findConfigFile(dirname(resolve(files[0])), api.sys.fileExists);
  let compilerOptions: ts.CompilerOptions = { module: api.ModuleKind.NodeNext, types: [] };
  let ambient: string[] = [];
  if (config) {
    const read = api.readConfigFile(config, api.sys.readFile);
    const parsed = api.parseJsonConfigFileContent(
      read.config ?? {},
      api.sys,
      dirname(config),
      {},
      config,
    );
    const error = read.error ?? parsed.errors.find((d) => d.code !== 18003);
    if (error) {
      throw new Error(`${config}: ${api.flattenDiagnosticMessageText(error.messageText, "\n")}`);
    }
    compilerOptions = { ...compilerOptions, ...parsed.options };
    ambient = parsed.fileNames.filter((f) => /\.d\.[cm]?ts$/.test(f));
  }
  compilerOptions = { ...compilerOptions, strictNullChecks: true, noEmit: true };
  const program = api.createProgram(
    [...files.map((f) => resolve(f)).sort(), ...ambient],
    compilerOptions,
    importMapHost(api, files, compilerOptions),
  );
  const r = reader(api, program);
  for (const { file, kind } of sources) {
    const key = kind === "actions" || kind === "resources" ? "input" : "schema";
    try {
      const source = program.getSourceFile(resolve(file));
      if (!source) throw new Error(`${key}: cannot read the file`);
      const syntax = program.getSyntacticDiagnostics(source)[0];
      if (syntax) {
        throw new Error(`${key}: ${api.flattenDiagnosticMessageText(syntax.messageText, "\n")}`);
      }
      results.set(file, declarationSchema(source, kind, r));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const hint = kind === "actions"
        ? "write `input` by hand for this Action"
        : kind === "resources"
        ? "write `input` by hand for this entry"
        : kind === "events"
        ? "write `schema` by hand for this event"
        : message.startsWith("queries.")
        ? "write `input` by hand for this query"
        : "write `schema` by hand for this collection";
      results.set(file, { error: `${file}: ${message}; ${hint}` });
    }
  }
  return results;
}

/** Read only Action inputs. Each result is keyed by the supplied Action path. */
export function inputSchemas(
  files: readonly string[],
  options: Options = {},
): Promise<Map<string, Result | undefined>> {
  return schemasFromTypes(files.map((file) => ({ file, kind: "actions" })), options);
}
