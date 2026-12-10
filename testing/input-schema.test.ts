import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { inputSchemas, schemasFromTypes } from "../cli/input-schema.ts";
import { validator } from "../runtime/mod.ts";
import { productSchema } from "./fixtures/input-schema/contracts.ts";
import { runtime, tempDir, test } from "./mod.ts";

const fixture = (name: string) =>
  fileURLToPath(new URL(`./fixtures/input-schema/${name}.ts`, import.meta.url));
const order = fixture("order.place");
const product = fixture("product.edit");

type Results = Awaited<ReturnType<typeof inputSchemas>>;
function generated(results: Results, file: string) {
  const result = results.get(file);
  assert.ok(result?.schema && typeof result.schema === "object", result?.error);
  return result.schema;
}

test("one program reads the Actions, their imports, descriptions and constraints in a stable order", async () => {
  const explicit = fixture("explicit");
  const empty = fixture("no-parameter");
  const files = [order, product, explicit, empty];
  let programs = 0;
  const results = await inputSchemas(files, {
    ts: {
      ...ts,
      createProgram: new Proxy(ts.createProgram, {
        apply(target, receiver, args) {
          programs++;
          return Reflect.apply(target, receiver, args);
        },
      }),
    },
  });
  assert.equal(programs, 1);
  for (const skipped of [explicit, empty]) {
    assert.ok(results.has(skipped));
    assert.equal(results.get(skipped), undefined);
  }
  // Resolve TypeScript from the app on the second pass, with a different file order.
  const again = await inputSchemas(files.toReversed());
  for (const file of files) {
    assert.equal(JSON.stringify(results.get(file)), JSON.stringify(again.get(file)));
  }

  const schema = generated(results, order);
  assert.equal(schema.description, "An order placed for a customer.");
  assert.deepEqual(schema.required, [
    "approved",
    "customerId",
    "delivery",
    "discount",
    "lines",
    "priority",
  ]);
  assert.equal(schema.additionalProperties, false);
  const fields = schema.properties!;
  assert.deepEqual(Object.keys(fields), Object.keys(fields).sort());
  assert.deepEqual(fields.customerId, {
    type: "string",
    description: "Who placed the order.",
    minLength: 2,
    maxLength: 6,
    pattern: "^[A-Z]+$",
    examples: ["AC", "WEST"],
  });
  assert.deepEqual(fields.lines, {
    type: "array",
    description: "Each product once.",
    minItems: 1,
    maxItems: 3,
    uniqueItems: true,
    items: {
      type: "object",
      additionalProperties: false,
      required: ["quantity", "sku"],
      properties: {
        name: { type: "string" },
        sku: { ...fields.customerId as object, description: "The customer's account code." },
        quantity: {
          type: "integer",
          description: "Units on this line.",
          minimum: 1,
          maximum: 20,
          default: 1,
        },
      },
    },
  });
  assert.deepEqual(fields.ratio, { type: "number", exclusiveMinimum: 0, exclusiveMaximum: 1 });
  assert.deepEqual(fields.cents, { type: "integer" });
  assert.deepEqual(fields.receipt, { type: "string", format: "email" });
  assert.deepEqual(fields.priority, { enum: [1, 2, 3] });
  assert.deepEqual(fields.prepaid, { const: true });
  assert.deepEqual(fields.approved, { type: "boolean" });
  assert.deepEqual(fields.rush, { type: "boolean" });
  // `T | null` is `type: [T, "null"]`, its constraints beside it.
  assert.deepEqual(fields.gift, { type: ["boolean", "null"] });
  assert.deepEqual(fields.coupon, { type: ["string", "null"], maxLength: 40 });
  assert.deepEqual(fields.seats, { type: ["integer", "null"], minimum: 0 });
  assert.deepEqual(fields.tags, { type: ["array", "null"], items: { type: "string" } });
  // String literals carry their type, one of them an enum of one.
  assert.deepEqual(fields.status, { type: "string", enum: ["draft", "sent"] });
  assert.deepEqual(fields.channel, { type: "string", enum: ["web"] });
  // Any JSON value, on purpose: no constraint.
  assert.deepEqual(fields.extras, {});
  assert.deepEqual(fields.history, { type: "array" });
  assert.deepEqual(fields.canceled, { type: "null" });
  // A Record's keys alone: no `properties`.
  assert.deepEqual(fields.weights, { type: "object", additionalProperties: { type: "number" } });

  const p = generated(results, product).properties!;
  assert.deepEqual(p.original, productSchema);
  assert.deepEqual(p.key, {
    ...productSchema,
    properties: { code: productSchema.properties.code },
    required: ["code"],
  });
  const { required: _, ...base } = productSchema;
  assert.deepEqual(p.patch, {
    ...base,
    properties: { price: productSchema.properties.price, note: productSchema.properties.note },
  });
});

test("the runtime's Action input check accepts and refuses the generated shapes", async () => {
  const schema = generated(await inputSchemas([order]), order);
  const check = validator(schema, 'action "order.place" input');
  const line = { sku: "AB", quantity: 1 };
  const sample = {
    customerId: "AC",
    lines: [line],
    delivery: { kind: "collect", location: "west" },
    priority: 2,
    approved: false,
    discount: null,
  };
  check(sample);
  check({
    ...sample,
    discount: 0.5,
    delivery: { kind: "ship", postalCode: "12345" },
    counts: ["red", 1, 2],
    window: ["2026-11-24T12:00:00Z"],
    marker: [],
    reason: "requested",
    weights: { box: 2 },
  });
  for (
    const changes of [
      { extra: true },
      { customerId: "lowercase" },
      { lines: [] },
      { lines: [line, line] },
      { lines: [{ ...line, quantity: 1.5 }] },
      { lines: [{ ...line, quantity: 0 }] },
      { lines: [{ ...line, quantity: 21 }] },
      { lines: [{ ...line, discontinued: true }] },
      { approved: 0 },
      { delivery: { kind: "ship", location: "west" } },
      { delivery: { kind: "collect" } },
      { priority: 5 },
      { weights: { box: "large" } },
      { cents: 2.3 },
      { ratio: 1 },
      { window: [] },
      { window: ["yesterday"] },
      { counts: ["red", "two"] },
      { window: Array(3).fill("2026-11-24T12:00:00Z") },
      { marker: [1] },
      { prepaid: false },
    ]
  ) {
    assert.throws(
      () => check({ ...sample, ...changes }),
      { code: "invalid" },
      JSON.stringify(changes),
    );
  }
  const { customerId: _, ...missing } = sample;
  assert.throws(() => check(missing), { code: "invalid" });
});

test("a type the generator cannot represent names its Action, property and reason", async () => {
  const dir = tempDir();
  const cases = [
    ["() => void", "functions"],
    ["symbol", "symbol"],
    ["bigint", "bigint"],
    ["T", "generic"],
    ["Partial<T>", "generic"],
    ["{ [K in keyof T]: number }", "generic"],
    ["any", "any"],
    ["unknown", "unknown"],
    ["Product<number>", "class instance"],
    ["Date", "class instance"],
    ["Recursive", "recursive"],
    ["never", "never"],
    ["undefined", "undefined"],
    ["Record<number, string>", "index signatures"],
  ];
  const files = cases.map(([type], i) => {
    const path = join(dir, `action-${i}.ts`);
    writeFileSync(
      path,
      `class Product<T> { code!: T; } class Date {} interface Recursive { next: Recursive }
      export default {run<T>(_ctx: unknown, _input: {lines: {field: ${type}}[]}) {}};`,
    );
    return path;
  });
  const results = await inputSchemas(files, { ts });
  for (const [i, file] of files.entries()) {
    const message = results.get(file)?.error ?? "";
    for (
      const part of [
        file,
        "input.lines[].field",
        cases[i][1],
        "write `input` by hand for this Action",
      ]
    ) {
      assert.ok(message.includes(part), message);
    }
  }
});

test("Date names the JSON string annotation for Action inputs and collection fields", async () => {
  const dir = tempDir();
  const action = join(dir, "order.place.ts");
  const collection = join(dir, "order.ts");
  writeFileSync(action, "export default { run(_ctx: unknown, input: { at: Date }) {} }");
  writeFileSync(
    collection,
    "interface Order { at: Date }; export default defineCollection<Order>({})",
  );
  const results = await schemasFromTypes([{ file: action, kind: "actions" }, {
    file: collection,
    kind: "collections",
  }], { ts });
  for (const [file, path] of [[action, "input.at"], [collection, "schema.at"]]) {
    const error = results.get(file)?.error ?? "";
    assert.ok(error.includes(file) && error.includes(path), error);
    assert.ok(error.includes("use `string` with `/** @format date-time */`"), error);
  }
});

test("collections keep nested ids, omit the runtime id, and respect explicit declarations", async () => {
  const dir = tempDir();
  const collection = join(dir, "order.ts");
  const explicit = join(dir, "product.ts");
  const action = join(dir, "order.place.ts");
  writeFileSync(
    collection,
    `type Order = { _id: string; line: { _id: number } };
    export default defineCollection<Order>({});`,
  );
  writeFileSync(
    explicit,
    "export default defineCollection<{ at: Date }>({ schema: { type: 'object' } })",
  );
  writeFileSync(
    action,
    "export default { input: {type: 'object'}, run(_ctx: unknown, date: Date) {} }",
  );
  const results = await schemasFromTypes([{ file: collection, kind: "collections" }, {
    file: explicit,
    kind: "collections",
  }, { file: action, kind: "actions" }], { ts });
  const schema = generated(results, collection);
  assert.deepEqual(schema.required, ["line"]);
  assert.deepEqual(Object.keys(schema.properties!), ["line"]);
  assert.deepEqual(schema.properties!.line, {
    type: "object",
    properties: { _id: { type: "number" } },
    required: ["_id"],
    additionalProperties: false,
  });
  assert.equal(results.get(explicit), undefined);
  assert.equal(results.get(action), undefined);
});

test("an index signature of unknown leaves a document or an input open; of never, closes one with no field", async () => {
  const dir = tempDir();
  const collection = join(dir, "contact.ts");
  const action = join(dir, "contact.note.ts");
  writeFileSync(
    collection,
    `interface Contact { in: string; name?: string; [key: string]: unknown }
    export default defineCollection<Contact>({});`,
  );
  writeFileSync(
    action,
    `export default { run(_ctx: unknown, input: {
      contact: string;
      meta?: Record<string, unknown>;
      context?: { id: string } & Record<string, unknown>;
    }) {} }`,
  );
  const nothing = join(dir, "contact.ping.ts");
  const empty = join(dir, "contact.touch.ts");
  writeFileSync(nothing, "export default { run(_ctx: unknown, _: Record<string, never>) {} }");
  writeFileSync(empty, "export default { run(_ctx: unknown, _: {}) {} }");
  const results = await schemasFromTypes([
    { file: collection, kind: "collections" },
    {
      file: action,
      kind: "actions",
    },
    { file: nothing, kind: "actions" },
    { file: empty, kind: "actions" },
  ], { ts });
  // An Action that takes nothing: Record<string, never>. `{}` keeps its empty properties.
  assert.deepEqual(generated(results, nothing), { type: "object", additionalProperties: false });
  assert.deepEqual(generated(results, empty), {
    type: "object",
    properties: {},
    additionalProperties: false,
  });
  const document = generated(results, collection);
  assert.deepEqual(document, {
    type: "object",
    properties: { in: { type: "string" }, name: { type: "string" } },
    required: ["in"],
  });
  const input = generated(results, action);
  assert.equal(input.additionalProperties, false);
  assert.deepEqual(input.properties!.meta, { type: "object" });
  assert.deepEqual(input.properties!.context, {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
  });
  const check = validator(document, "contact");
  check({ in: "s-1", via: "whatsapp", seen: 3 });
  assert.throws(() => check({ name: "Ana" }), { code: "invalid" });
});

test("a named query's typed params give its input, as run's do an Action's; untyped or explicit ones none", async () => {
  const dir = tempDir();
  const typed = join(dir, "order.ts");
  const explicit = join(dir, "line.ts");
  const failing = join(dir, "invoice.ts");
  writeFileSync(
    typed,
    `type Order = { customer: string };
    export default defineCollection<Order>({ queries: {
      all: (orders) => orders,
      loose: (_orders, params: any) => params,
      byCustomer: (_orders, params: Pick<Order, "customer">) => params,
      latest: {
        allow: () => true,
        run(this: void, _orders: unknown, { limit }: {
          /** @minimum 1 */
          limit?: number;
        }) {
          return limit;
        },
      },
      written: { input: { type: "object" }, run: (_orders, params: { at: Date }) => params },
    } });`,
  );
  const since = "queries: { since: (_lines, params: { at: string }) => params }";
  writeFileSync(
    explicit,
    `export default defineCollection({ schema: { type: "object" }, ${since} })`,
  );
  writeFileSync(
    failing,
    `export default defineCollection<{ n: number }>({ ${since.replace("string", "Date")} })`,
  );
  const results = await schemasFromTypes(
    [typed, explicit, failing].map((file) => ({ file, kind: "collections" as const })),
    { ts },
  );
  const order = results.get(typed);
  assert.ok(order?.schema, order?.error);
  assert.deepEqual(Object.keys(order.queries ?? {}), ["byCustomer", "latest"]);
  assert.deepEqual(order.queries?.latest, {
    type: "object",
    properties: { limit: { type: "number", minimum: 1 } },
    additionalProperties: false,
  });
  // An explicit schema is the collection's own; its queries' params still get theirs.
  assert.deepEqual(results.get(explicit), {
    queries: {
      since: {
        type: "object",
        properties: { at: { type: "string" } },
        required: ["at"],
        additionalProperties: false,
      },
    },
  });
  const error = results.get(failing)?.error ?? "";
  assert.ok(error.includes(`${failing}: queries.since.input.at: Date`), error);
  assert.ok(error.endsWith("write `input` by hand for this query"), error);
});

test("a supplied tsconfig resolves app path aliases and preserves nullable types", async () => {
  const dir = tempDir();
  const config = join(dir, "tsconfig.app.json");
  writeFileSync(
    config,
    JSON.stringify({ compilerOptions: { paths: { "app/*": ["./*"] }, strictNullChecks: false } }),
  );
  writeFileSync(join(dir, "customer.ts"), "export interface Customer { name: string | null }");
  const file = join(dir, "order.ts");
  writeFileSync(
    file,
    'import type { Customer } from "app/customer"; export default {run(_ctx: unknown, input: Customer) {}}',
  );
  const schema = generated(await inputSchemas([file], { ts, tsconfig: config }), file);
  const check = validator(schema, "customer");
  check({ name: null });
  check({ name: "Ana" });
  assert.throws(() => check({ name: 2 }), { code: "invalid" });
});

test("an app missing TypeScript gets its installation instruction", async () => {
  const file = join(tempDir(), "order.ts");
  await assert.rejects(inputSchemas([file]), /typescript as a devDependency of the app/);
});

test({
  name: "Deno resolves the app's compiler from its import map without node_modules",
  ignore: runtime !== "deno",
  async fn() {
    const dir = tempDir();
    writeFileSync(
      join(dir, "deno.jsonc"),
      JSON.stringify({
        imports: {
          typescript: `npm:typescript@${ts.version}`,
          schemaTypes: "npm:@cfworker/json-schema@4.1.1",
        },
        lock: false,
      }),
    );
    const file = join(dir, "order.ts");
    writeFileSync(
      file,
      'import type {SchemaDraft} from "schemaTypes"; export default {run(_ctx: unknown, draft: SchemaDraft) {}}',
    );
    assert.deepEqual(generated(await inputSchemas([file]), file), {
      type: "string",
      enum: ["2019-09", "2020-12", "4", "7"],
    });
  },
});

test("an embedded Infer keeps local references rooted at its own schema", async () => {
  const file = join(tempDir(), "mail.ts");
  const define = fileURLToPath(new URL("../runtime/define.ts", import.meta.url)).replaceAll(
    "\\",
    "/",
  );
  writeFileSync(
    file,
    `import type { Infer } from ${JSON.stringify(define)};
    const schema = {
      type: "object",
      properties: { text: { $ref: "#/$defs/text" } },
      required: ["text"],
      $defs: { text: { type: "string", minLength: 2 } },
    } as const;
    type Body = Infer<typeof schema>;
    export default { run(_: unknown, input: { body: Body; copies: Body[] }) {} }`,
  );
  const schema = generated(await inputSchemas([file], { ts }), file);
  const check = validator(schema, "mail");
  check({ body: { text: "ok" }, copies: [{ text: "also ok" }] });
  assert.throws(() => check({ body: { text: "x" }, copies: [] }), { code: "invalid" });
  assert.throws(() => check({ body: { text: "ok" }, copies: [{ text: "x" }] }), {
    code: "invalid",
  });
});

test("Deno import-map aliases resolve relative to the map and name missing imports at their site", async () => {
  const dir = tempDir();
  writeFileSync(join(dir, "deno.jsonc"), '{ /* app */ "importMap": "./imports.json" }');
  writeFileSync(
    join(dir, "imports.json"),
    JSON.stringify({ imports: { "app/": "./", "contract": "./customer.ts" } }),
  );
  writeFileSync(join(dir, "customer.ts"), "export type Customer = {name:string}");
  const file = join(dir, "order.ts");
  for (const specifier of ["contract", "app/customer.ts", "app/missing.ts"]) {
    writeFileSync(
      file,
      `import type { Customer } from "${specifier}";\nexport default {run(_: unknown, input: Customer) {}}`,
    );
    const result = await inputSchemas([file], { ts });
    if (specifier.includes("missing")) {
      assert.match(result.get(file)?.error ?? "", /order\.ts:1:\d+.*app\/missing\.ts/);
    } else {
      assert.deepEqual(generated(result, file).properties, { name: { type: "string" } });
    }
  }
  writeFileSync(
    join(dir, "customer.ts"),
    'import type { Name } from "app/missing.ts"; export type Customer = {name: Name};',
  );
  writeFileSync(
    file,
    'import type { Customer } from "contract"; export default {run(_: unknown, input: Customer) {}}',
  );
  assert.match(
    (await inputSchemas([file], { ts })).get(file)?.error ?? "",
    /customer\.ts:1:\d+.*app\/missing\.ts/,
  );
});

test("a bare name the import map sends to a .ts file is read without allowImportingTsExtensions", async () => {
  // A package's `pairz`, its workspace's runtime: a value import of it used to crash TypeScript.
  const dir = tempDir();
  writeFileSync(join(dir, "deno.json"), JSON.stringify({ imports: { kit: "./kit/mod.ts" } }));
  mkdirSync(join(dir, "kit"));
  writeFileSync(
    join(dir, "kit/mod.ts"),
    "export const defineAction = <T>(def: T) => def;\nexport type Customer = { name: string };",
  );
  const file = join(dir, "order.ts");
  writeFileSync(
    file,
    `import { type Customer, defineAction } from "kit";
    export default defineAction({ run(_: unknown, input: Customer) {} });`,
  );
  assert.deepEqual(generated(await inputSchemas([file], { ts }), file).properties, {
    name: { type: "string" },
  });
});

test({
  name: "Deno reads an npm package's types through its own dependencies, from Deno's cache",
  ignore: runtime !== "deno",
  async fn() {
    // json-schema-to-ts declares `types` without `exports`, and imports ts-algebra.
    const dir = tempDir();
    writeFileSync(
      join(dir, "deno.json"),
      JSON.stringify({ imports: { schemaTypes: "npm:json-schema-to-ts@3.1.1" }, lock: false }),
    );
    const file = join(dir, "routine.post.ts");
    writeFileSync(
      file,
      `import type { FromSchema } from "schemaTypes";
      const POST = { enum: ["new", "same"] } as const;
      export default { run(_: unknown, input: { post?: FromSchema<typeof POST> }) {} }`,
    );
    assert.deepEqual(generated(await inputSchemas([file], { ts }), file).properties, {
      post: { type: "string", enum: ["new", "same"] },
    });
  },
});

test("an optional field typed Infer<typeof schema> gets that schema, as a required one does", async () => {
  const define = fileURLToPath(new URL("../runtime/define.ts", import.meta.url)).replaceAll(
    "\\",
    "/",
  );
  // With the app's types resolved (its deno.json), and without them (`Infer` is then `any`).
  for (const config of [true, false]) {
    const dir = tempDir();
    if (config) {
      writeFileSync(
        join(dir, "deno.json"),
        JSON.stringify({
          imports: { "json-schema-to-ts": "npm:json-schema-to-ts@3.1.1" },
          lock: false,
        }),
      );
    }
    const head = `import type { Infer } from ${JSON.stringify(define)};
    const POST = { enum: ["new", "same"] } as const;
    type Post = Infer<typeof POST>;`;
    const action = join(dir, "routine.create.ts");
    const collection = join(dir, "routine.ts");
    writeFileSync(
      action,
      `${head}
      export default { run(_: unknown, input: { post?: Infer<typeof POST>; again?: Post | undefined;
        always: Infer<typeof POST> }) {} }`,
    );
    writeFileSync(
      collection,
      `${head}
      interface Routine { post?: Post; [field: string]: unknown }
      export default defineCollection<Routine>({});`,
    );
    const results = await schemasFromTypes([
      { file: action, kind: "actions" },
      { file: collection, kind: "collections" },
    ], { ts });
    const post = { enum: ["new", "same"] };
    assert.deepEqual(generated(results, action), {
      type: "object",
      properties: { again: post, always: post, post },
      required: ["always"],
      additionalProperties: false,
    }, `with deno.json: ${config}`);
    assert.deepEqual(generated(results, collection), {
      type: "object",
      properties: { post },
    }, `with deno.json: ${config}`);
  }
});

test("Infer<typeof schema> of a schema it can't read as literals fails, naming the value, rather than losing its constraints", async () => {
  const define = fileURLToPath(new URL("../runtime/define.ts", import.meta.url)).replaceAll(
    "\\",
    "/",
  );
  const dir = tempDir();
  const action = join(dir, "seats.book.ts");
  const collection = join(dir, "seat.ts");
  const computed = join(dir, "seats.hold.ts");
  const head = `import type { Infer } from ${JSON.stringify(define)};
    const SEATS = { type: "integer", minimum: 1, maximum: 9 };
    type Seats = Infer<typeof SEATS>;`;
  writeFileSync(
    action,
    `${head}\n    export default { run(_: unknown, input: { seats: Seats }) {} }`,
  );
  writeFileSync(
    collection,
    `${head}\n    interface Seat { _id: string; seats: Infer<typeof SEATS> }
    export default defineCollection<Seat>({});`,
  );
  // `as const`, but a value TypeScript doesn't read as a literal: a product, a variable.
  writeFileSync(
    computed,
    `import type { Infer } from ${JSON.stringify(define)};
    const HOLD = { type: "integer", maximum: 60 * 60 } as const;
    export default { run(_: unknown, input: { hold: Infer<typeof HOLD> }) {} }`,
  );
  const described = join(dir, "seats.note.ts");
  writeFileSync(
    described,
    `import type { Infer } from ${JSON.stringify(define)};
    const words = ["Up", "to", "an", "hour"].join(" ");
    const NOTE = { type: "string", description: words } as const;
    export default { run(_: unknown, input: { note: Infer<typeof NOTE> }) {} }`,
  );
  const results = await schemasFromTypes([
    { file: action, kind: "actions" },
    { file: collection, kind: "collections" },
    { file: computed, kind: "actions" },
    { file: described, kind: "actions" },
  ], { ts });
  for (const [file, at] of [[action, "input.seats"], [collection, "schema.seats"]]) {
    assert.match(
      results.get(file)?.error ?? "",
      new RegExp(
        `${at}: Infer<typeof SEATS>: \`SEATS.maximum\` isn't a literal \\(TypeScript reads it as ` +
          `\`number\`\\).*\`as const\``,
      ),
    );
  }
  assert.match(
    results.get(computed)?.error ?? "",
    /input\.hold: Infer<typeof HOLD>: `HOLD\.maximum` isn't a literal \(TypeScript reads it as `number`\)/,
  );
  assert.match(
    results.get(described)?.error ?? "",
    /input\.note: Infer<typeof NOTE>: `NOTE\.description` isn't a literal \(TypeScript reads it as `string`\)/,
  );
});

test("unions: kinds are one type list; an object or embedded schema with null, an anyOf; in the order written", async () => {
  // Each expected schema is one Pairz's features wrote by hand (`required` sorted, as gen sorts it).
  const dir = tempDir();
  writeFileSync(
    join(dir, "deno.json"),
    JSON.stringify({
      imports: { "json-schema-to-ts": "npm:json-schema-to-ts@3.1.1" },
      lock: false,
    }),
  );
  const json = fileURLToPath(new URL("../runtime/define.ts", import.meta.url)).replaceAll(
    "\\",
    "/",
  );
  const files: Record<string, string> = {
    // models' `models.efforts` and `embeddings.embed`: a model is a string, settings or a list.
    "models.efforts.ts": `type ModelInput = string | Record<string, unknown> | Json[];
      export default { run(_: unknown, input: { model: ModelInput }) {} }`,
    "embeddings.embed.ts": `export default { run(_: unknown, input: {
        model: string | Record<string, unknown>;
        /** @minItems 1 */
        input: string[];
        tags?: Record<string, string>;
      }) {} }`,
    // terminal's `shell.set`: what's open, or null; a list or null.
    "shell.set.ts":
      `type Open = { kind: string; item: Record<string, unknown>; [field: string]: unknown };
      export default { run(_: unknown, input: {
        person: string;
        open?: Open | null;
        listed?: string[] | null;
        space?: string | null;
      }) {} }`,
    // whatsapp's `whatsapp.set`: null, or a template whose params are in order or by name.
    "whatsapp.set.ts": `/** @maxLength 1024 */
      type Param = string;
      /** @maxItems 100 */
      type InOrder = Param[];
      type Template = {
        /** @minLength 1 */
        template: string;
        params?: InOrder | Record<string, Param>;
        /** @maxItems 20 */
        components?: Record<string, unknown>[];
      };
      export default { run(_: unknown, input: {
        number: string;
        agent?: string | null;
        language?: "en" | "pt";
        fallback?: null | Template;
      }) {} }`,
    // chat's `chat.archive`: a schema constant stays as written, its own branch beside null.
    "chat.archive.ts": `const LATEST = { type: "string", minLength: 1 } as const;
      export default { run(_: unknown, input: {
        /** @minLength 1 */
        thread: string;
        archived: boolean;
        latest?: Infer<typeof LATEST> | null;
      }) {} }`,
    // team's `agent` collection: its tools, a list or what the org added and took away.
    "agent.ts": `interface Agent {
        name: string;
        tools?: string[] | { add?: string[]; remove?: string[] };
        [field: string]: unknown;
      }
      export default defineCollection<Agent>({});`,
    // Not written out (a mapped type): kinds in their usual order, null last.
    "mapped.ts": `type Mapped = { [K in "value"]: null | number | string };
      export default { run(_: unknown, input: Mapped) {} }`,
  };
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(
      join(dir, name),
      `import type { Infer, Json } from ${JSON.stringify(json)};\n${text}`,
    );
  }
  const results = await schemasFromTypes(
    Object.keys(files).map((name) => ({
      file: join(dir, name),
      kind: name === "agent.ts" ? "collections" as const : "actions" as const,
    })),
    { ts },
  );
  const schema = (name: string) => generated(results, join(dir, name));
  const tags = { type: "object", additionalProperties: { type: "string" } };
  assert.deepEqual(schema("models.efforts.ts"), {
    type: "object",
    properties: { model: { type: ["string", "object", "array"] } },
    required: ["model"],
    additionalProperties: false,
  });
  assert.deepEqual(schema("embeddings.embed.ts"), {
    type: "object",
    properties: {
      model: { type: ["string", "object"] },
      input: { type: "array", items: { type: "string" }, minItems: 1 },
      tags,
    },
    required: ["input", "model"],
    additionalProperties: false,
  });
  assert.deepEqual(schema("shell.set.ts"), {
    type: "object",
    properties: {
      person: { type: "string" },
      open: {
        anyOf: [
          {
            type: "object",
            properties: { kind: { type: "string" }, item: { type: "object" } },
            required: ["item", "kind"],
          },
          { type: "null" },
        ],
      },
      listed: { type: ["array", "null"], items: { type: "string" } },
      space: { type: ["string", "null"] },
    },
    required: ["person"],
    additionalProperties: false,
  });
  const param = { type: "string", maxLength: 1024 };
  assert.deepEqual(schema("whatsapp.set.ts").properties, {
    number: { type: "string" },
    agent: { type: ["string", "null"] },
    language: { type: "string", enum: ["en", "pt"] },
    fallback: {
      anyOf: [
        { type: "null" },
        {
          type: "object",
          properties: {
            template: { type: "string", minLength: 1 },
            params: {
              anyOf: [
                { type: "array", items: param, maxItems: 100 },
                { type: "object", additionalProperties: param },
              ],
            },
            components: { type: "array", items: { type: "object" }, maxItems: 20 },
          },
          required: ["template"],
          additionalProperties: false,
        },
      ],
    },
  });
  assert.deepEqual(schema("chat.archive.ts"), {
    type: "object",
    properties: {
      thread: { type: "string", minLength: 1 },
      archived: { type: "boolean" },
      latest: { anyOf: [{ type: "string", minLength: 1 }, { type: "null" }] },
    },
    required: ["archived", "thread"],
    additionalProperties: false,
  });
  assert.deepEqual(schema("agent.ts"), {
    type: "object",
    properties: {
      name: { type: "string" },
      tools: {
        anyOf: [
          { type: "array", items: { type: "string" } },
          {
            type: "object",
            properties: {
              add: { type: "array", items: { type: "string" } },
              remove: { type: "array", items: { type: "string" } },
            },
            additionalProperties: false,
          },
        ],
      },
    },
    required: ["name"],
  });
  assert.deepEqual(schema("mapped.ts").properties, {
    value: { type: ["string", "number", "null"] },
  });
});

test("an alias, generic or of a union, keeps what its arguments' schemas and tags say; one gen can't read fails", async () => {
  const dir = tempDir();
  writeFileSync(
    join(dir, "deno.json"),
    JSON.stringify({
      imports: { "json-schema-to-ts": "npm:json-schema-to-ts@3.1.1" },
      lock: false,
    }),
  );
  const define = fileURLToPath(new URL("../runtime/define.ts", import.meta.url)).replaceAll(
    "\\",
    "/",
  );
  const write = (name: string, source: string) => {
    const path = join(dir, `${name}.ts`);
    writeFileSync(
      path,
      `import type { Infer } from ${JSON.stringify(define)};
      const INT = { type: "integer", minimum: 1 } as const;
      const TXT = { type: "string", minLength: 3 } as const;
      const WIDE = { type: "integer", minimum: 1 };
      const OBJ = {
        type: "object",
        properties: { b: { type: "string", maxLength: 2 } },
        additionalProperties: false,
      } as const;
      /** @maxLength 4 */
      type Code = string;
      type Nullable<T> = T | null;
      type Box<T> = { value: T; maybe: Nullable<T> };
      type Either = Infer<typeof INT> | Code;
      interface Held<T> { value: T }
      export default { run(_: unknown, input: ${source}) {} };`,
    );
    return path;
  };
  const kept = write(
    "kept",
    "{ e: Either | null; f: Nullable<Code>; g: Nullable<Infer<typeof TXT>>; h: Box<Infer<typeof TXT>> }",
  );
  const wide = write("wide", "{ a: Nullable<Infer<typeof WIDE>> }");
  const held = write("held", "{ a: Held<Infer<typeof TXT>> }");
  const joined = write("joined", "{ a: Infer<typeof OBJ> & { c: string } }");
  const results = await schemasFromTypes(
    [kept, wide, held, joined].map((file) => ({ file, kind: "actions" as const })),
    { ts },
  );
  const txt = { type: "string", minLength: 3 };
  assert.deepEqual(generated(results, kept).properties, {
    e: {
      anyOf: [{ type: "integer", minimum: 1 }, { type: "string", maxLength: 4 }, { type: "null" }],
    },
    f: { type: ["string", "null"], maxLength: 4 },
    g: { anyOf: [txt, { type: "null" }] },
    h: {
      type: "object",
      properties: { maybe: { anyOf: [txt, { type: "null" }] }, value: txt },
      required: ["maybe", "value"],
      additionalProperties: false,
    },
  });
  // Never a wider schema: one that isn't `as const` says so; one gen reads TypeScript's type
  // around (a generic interface, an intersection) names the field.
  assert.match(
    results.get(wide)?.error ?? "",
    /input\.a: Infer<typeof WIDE>: `WIDE\.minimum` isn't/,
  );
  for (const [file, name] of [[held, "TXT"], [joined, "OBJ"]]) {
    assert.match(
      results.get(file)?.error ?? "",
      new RegExp(`input\\.a: Infer<typeof ${name}> is in a type gen reads from TypeScript`),
    );
  }
});

test("NoFields is an input with no field, as an Action without an input parameter gets", async () => {
  const dir = tempDir();
  const define = fileURLToPath(new URL("../runtime/define.ts", import.meta.url)).replaceAll(
    "\\",
    "/",
  );
  const head = `import type { NoFields } from ${JSON.stringify(define)};\n`;
  const empty = join(dir, "computer.engines.ts");
  const nested = join(dir, "computer.claim.ts");
  writeFileSync(empty, `${head}export default { run(_ctx: unknown, _: NoFields) {} }`);
  writeFileSync(
    nested,
    `${head}export default { run(_ctx: unknown, input: { names?: NoFields; at: string }) {} }`,
  );
  const results = await inputSchemas([empty, nested], { ts });
  const none = { type: "object", properties: {}, additionalProperties: false };
  assert.deepEqual(generated(results, empty), none);
  assert.deepEqual(generated(results, nested).properties, { names: none, at: { type: "string" } });
  const check = validator(generated(results, empty), "computer.engines");
  check({});
  assert.throws(() => check({ any: 1 }), { code: "invalid" });
});

test("a doc comment on the line of the token before its field is the field's: tags and words", async () => {
  const dir = tempDir();
  const action = join(dir, "order.split.ts");
  writeFileSync(
    action,
    `export default {
      run(_ctx: unknown, input: {
        lines: { sku: string; /** @minimum 1 */ quantity?: number };
        note: { /** What's said. @maxLength 3 */ text: string };
        size: string; /** The size's own, after it: not the next field's. */
        weight: number;
        boxes: number; /** @type {integer} */ crates: number;
      }) {},
    };`,
  );
  const results = await inputSchemas([action], { ts });
  const fields = generated(results, action).properties as Record<string, Record<string, unknown>>;
  assert.deepEqual(
    (fields.lines.properties as Record<string, unknown>).quantity,
    { type: "number", minimum: 1 },
  );
  assert.deepEqual(
    (fields.note.properties as Record<string, unknown>).text,
    { type: "string", description: "What's said.", maxLength: 3 },
  );
  assert.deepEqual(fields.weight, { type: "number" });
  assert.deepEqual(fields.crates, { type: "integer" });
});

test("an event's data type gives its schema, closed unless an index signature opens it", async () => {
  const dir = tempDir();
  const define = fileURLToPath(new URL("../runtime/define.ts", import.meta.url)).replaceAll(
    "\\",
    "/",
  );
  const head = `import { defineEvent, type EventDef } from ${JSON.stringify(define)};\n`;
  const write = (name: string, source: string) => {
    const path = join(dir, `${name}.ts`);
    writeFileSync(path, head + source);
    return path;
  };
  const closed = write(
    "order.shipped",
    `// Not a description: a line comment.
    type Shipped = {
      // Its own id is a field like any other.
      _id: string;
      /** Who shipped it. */
      by: string;
      /** @integer @minimum 1 */
      boxes: number;
      carrier: "post" | "courier";
      note?: string;
    };
    export default defineEvent<Shipped>({ description: "An order shipped" });`,
  );
  const open = write(
    "turn.requested",
    `export default defineEvent<{
      thread: string;
      /** @integer */
      hops: number;
      [field: string]: unknown;
    }>({ description: "A turn is to be taken" });`,
  );
  const explicit = write(
    "order.paid",
    "export default defineEvent({ schema: { type: 'object' } });",
  );
  const written = write(
    "order.lost",
    "const lost: EventDef = { schema: { type: 'object' } };\nexport default lost;",
  );
  const untyped = write("order.found", "export default defineEvent({ description: 'Found' });");
  const scalar = write("order.count", "export default defineEvent<string>({});");
  const results = await schemasFromTypes(
    [closed, open, explicit, written, untyped, scalar].map((file) => ({ file, kind: "events" })),
    { ts },
  );
  assert.deepEqual(generated(results, closed), {
    type: "object",
    properties: {
      _id: { type: "string" },
      boxes: { type: "integer", minimum: 1 },
      by: { type: "string", description: "Who shipped it." },
      carrier: { type: "string", enum: ["courier", "post"] },
      note: { type: "string" },
    },
    required: ["_id", "boxes", "by", "carrier"],
    additionalProperties: false,
  });
  assert.deepEqual(generated(results, open), {
    type: "object",
    properties: { hops: { type: "integer" }, thread: { type: "string" } },
    required: ["hops", "thread"],
  });
  // Written by hand, with defineEvent or as an object: left as it is.
  assert.equal(results.get(explicit), undefined);
  assert.equal(results.get(written), undefined);
  const hint = "write `schema` by hand for this event";
  assert.match(
    results.get(untyped)?.error ?? "",
    /schema: give defineEvent the type of an event's data or a schema/,
  );
  assert.match(results.get(scalar)?.error ?? "", /schema: an event's data must be an object/);
  for (const file of [untyped, scalar]) assert.ok(results.get(file)?.error?.endsWith(hint));
});

test("a resource entry's input comes from its run's typed first parameter, whatever its kind", async () => {
  const dir = tempDir();
  const write = (name: string, source: string) => {
    const path = join(dir, `${name}.ts`);
    writeFileSync(path, source);
    return path;
  };
  // A helper that passes its entry through, as chat's tool() does.
  const helper = "const entry = <I>(def: { description: string; run(input: I, ctx: unknown): " +
    "unknown }) => def;\n";
  const wrapped = write(
    "book",
    `${helper}type Booking = {
      // The trip's code.
      trip: string;
      /** @minimum 1 */
      seats: number;
      note?: string;
    };
    export default entry({ description: "Books seats", run: (input: Booking, _ctx) => input.seats });`,
  );
  const plain = write(
    "greet",
    `export default {
      description: "Greets someone",
      run(input: { name: string; [field: string]: unknown }, _ctx: unknown) { return input.name; },
    };`,
  );
  const empty = write(
    "hang_up",
    `${helper}export default entry({ description: "Hangs up", run(_: Record<string, never>) {} });`,
  );
  const explicit = write(
    "search",
    `export default { input: { type: "object" }, run(input: { q: string }) { return input.q; } };`,
  );
  const untyped = write(
    "ping",
    `${helper}export default entry({ description: "Pings", run: (_input, _ctx) => "pong" });`,
  );
  const settings = write("helper", `export default { model: "fake/echo" };`);
  const dated = write("later", "export default { run(input: { at: Date }) {} };");
  const results = await schemasFromTypes(
    [wrapped, plain, empty, explicit, untyped, settings, dated].map((file) => ({
      file,
      kind: "resources" as const,
    })),
    { ts },
  );
  assert.deepEqual(generated(results, wrapped), {
    type: "object",
    properties: {
      note: { type: "string" },
      seats: { type: "number", minimum: 1 },
      trip: { type: "string" },
    },
    required: ["seats", "trip"],
    additionalProperties: false,
  });
  assert.deepEqual(generated(results, plain), {
    type: "object",
    properties: { name: { type: "string" } },
    required: ["name"],
  });
  assert.deepEqual(generated(results, empty), { type: "object", additionalProperties: false });
  // An input written by hand, a run without a type, no run at all: nothing to write.
  for (const file of [explicit, untyped, settings]) assert.equal(results.get(file), undefined);
  const message = results.get(dated)?.error ?? "";
  for (const part of [dated, "input.at", "Date", "write `input` by hand for this entry"]) {
    assert.ok(message.includes(part), message);
  }
});

test("a resource entry that default-exports a function or a class, a web component, is left alone", async () => {
  const dir = tempDir();
  const write = (name: string, source: string) => {
    const path = join(dir, name);
    writeFileSync(path, source);
    return path;
  };
  const entries = [
    write(
      "Panel.tsx",
      "export default function Panel(props: { name: string }) { return <div>{props.name}</div>; }",
    ),
    write("greet.ts", "export default function greet(input: { name: string }) { return input; }"),
    write("Thing.ts", "export default class Thing { run(input: { name: string }) {} }"),
    write("named.ts", "function named(input: { name: string }) {}\nexport default named;"),
  ];
  const results = await schemasFromTypes(
    entries.map((file) => ({ file, kind: "resources" as const })),
    { ts },
  );
  for (const file of entries) assert.equal(results.get(file), undefined, file);
});
