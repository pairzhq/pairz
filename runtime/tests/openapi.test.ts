/**
 * The REST API's OpenAPI document (`GET /api/openapi.json`, runtime/openapi.ts):
 * a well-formed OpenAPI 3.1 document, checked field by field (no validator
 * is a dependency), of what its caller may use, as `GET /api/` says it:
 * someone anonymous sees only what's open to them, a person what lets them
 * in, a key only its scope. A collection's schema comes without its private
 * fields.
 */
import { assert, assertEquals, assertMatch } from "@std/assert";
import {
  type Actor,
  contacts,
  createRuntime,
  defineAction,
  defineCollection,
  defineFeature,
  type Feature,
  people,
  type Runtime,
} from "../mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { SESSION } from "../../features/identity/contract.ts";
import { test, TEST_ACTOR, testWho } from "../../testing/mod.ts";

type Doc = Record<string, unknown>;

const ana: Actor = { kind: "person", id: "ana" };
const cleo: Actor = { kind: "contact", id: "cleo" };
/** A key of Ana's that reads notes and sees their count. */
const reader: Actor = { ...ana, key: "k2", scope: { read: ["note"], view: ["note.count"] } };

/**
 * Notes: each person reads and writes their own (a private field kept
 * from everyone outside); a board anyone reads; a log no rule speaks for.
 * Actions for anyone, for people, for contacts, and the system's.
 */
const notes = defineFeature({
  name: "notes",
  collections: {
    note: defineCollection({
      schema: {
        type: "object",
        properties: {
          owner: { type: "string" },
          text: { type: "string" },
          secret: { type: "string" },
          meta: {
            type: "object",
            properties: { pin: { type: "string" }, tag: { type: "string" } },
          },
        },
        required: ["owner", "text", "secret"],
      },
      private: ["secret", "meta.pin"],
      queries: {
        mine: {
          allow: people,
          description: "My notes, by text.",
          input: { type: "object", properties: { text: { type: "string" } } },
          run: (notes) => notes.find({}),
        },
      },
    }),
    board: defineCollection({
      schema: { type: "object", properties: { text: { type: "string" } } },
      queries: { latest: { allow: () => true, run: (board) => board.find({}) } },
    }),
    log: defineCollection({ schema: { type: "object", properties: { what: { type: "string" } } } }),
  },
  guard: (actor, { collection, access }) => {
    if (collection === "board") return access === "read" ? {} : undefined;
    if (collection !== "note") return undefined;
    return actor.kind === "person" ? { owner: actor.id } : { _id: { $in: [] } };
  },
  events: {
    "note.seen": {
      description: "Someone saw a note.",
      schema: { type: "object", properties: { note: { type: "string" } }, required: ["note"] },
      allow: people,
    },
  },
  actions: {
    "board.hello": defineAction({
      allow: () => true,
      description: "Says hello to anyone.",
      input: { type: "object", properties: { name: { type: "string" } } },
      run: () => "hello",
    }),
    "note.add": defineAction({
      allow: people,
      description: "Adds a note.",
      input: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      run: () => null,
    }),
    "note.reply": defineAction({
      allow: contacts,
      input: { type: "object" },
      run: () => null,
    }),
    "note.put": defineAction({ input: { type: "object" }, run: () => null }),
  },
  views: { "note.count": () => "0 notes" },
});

async function setup(
  fn: (s: { rt: Runtime; get(actor: Actor | null, path?: string): Promise<Doc> }) => Promise<void>,
  features: Feature[] = [],
) {
  const rt = await createRuntime({ store: memoryStore(), features: [notes, testWho, ...features] });
  try {
    await fn({
      rt,
      get: async (actor, path = "/api/openapi.json") => {
        const response = await rt.fetch(
          new Request(`http://localhost${path}`, {
            headers: actor ? { [TEST_ACTOR]: JSON.stringify(actor) } : {},
          }),
        );
        assertEquals(response.status, 200, path);
        assertMatch(response.headers.get("content-type")!, /^application\/json/);
        return await response.json();
      },
    });
  } finally {
    await rt.close();
  }
}

const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

/** A JSON pointer's value in `doc` (`#/components/schemas/Error`). */
function at(doc: unknown, pointer: string): unknown {
  return pointer.slice(2).split("/").map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"))
    .reduce<unknown>((node, part) => (node as Doc | undefined)?.[part], doc);
}

/** Every `$ref` in `node`, outside the app's own schemas (which keep theirs). */
function refs(node: unknown, found: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((item) => refs(item, found));
  else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (key === "$ref" && typeof value === "string") found.push(value);
      else refs(value, found);
    }
  }
  return found;
}

/**
 * What OpenAPI 3.1 requires of a document, checked by hand: its version and
 * info; each path an absolute template whose parameters are declared; each
 * operation's responses, by status, each with a description; unique
 * operation ids; parameters with a place, and a schema or a content; every
 * `$ref` found; every security requirement a scheme it declares.
 */
function assertOpenApi(doc: Doc) {
  assertMatch(String(doc.openapi), /^3\.1\.\d+$/);
  assertEquals(doc.jsonSchemaDialect, "https://json-schema.org/draft/2020-12/schema");
  const info = doc.info as Doc;
  assert(typeof info.title === "string" && info.title, "info.title");
  assert(typeof info.version === "string" && info.version, "info.version");
  for (const server of doc.servers as Doc[]) assert(new URL(String(server.url)), "a server's url");
  const ids = new Set<string>();
  const parameter = (p: Doc, where: string) => {
    const real = (p.$ref ? at(doc, String(p.$ref)) : p) as Doc;
    assert(real && typeof real.name === "string", `${where}: a parameter's name`);
    assert(["query", "header", "path", "cookie"].includes(String(real.in)), `${where}: in`);
    assert(("schema" in real) !== ("content" in real), `${where}: a schema or a content`);
    if (real.in === "path") assertEquals(real.required, true, `${where}: a path's is required`);
    return real;
  };
  for (const [path, item] of Object.entries(doc.paths as Record<string, Doc>)) {
    assertMatch(path, /^\//);
    const shared = ((item.parameters ?? []) as Doc[]).map((p) => parameter(p, path));
    const operations = Object.entries(item).filter(([key]) => METHODS.includes(key));
    assert(operations.length, `${path}: an operation`);
    for (const [method, operation] of operations as [string, Doc][]) {
      const where = `${method.toUpperCase()} ${path}`;
      assert(typeof operation.operationId === "string", `${where}: operationId`);
      assert(!ids.has(operation.operationId as string), `${where}: a unique operationId`);
      ids.add(operation.operationId as string);
      const own = ((operation.parameters ?? []) as Doc[]).map((p) => parameter(p, where));
      for (const [, name] of path.matchAll(/\{([^}]+)\}/g)) {
        assert(
          [...shared, ...own].some((p) => p.in === "path" && p.name === name),
          `${where}: {${name}} declared`,
        );
      }
      if (operation.requestBody) {
        assert(Object.keys((operation.requestBody as Doc).content as Doc).length, where);
      }
      const responses = Object.entries(operation.responses as Doc);
      assert(responses.length, `${where}: responses`);
      for (const [status, response] of responses as [string, Doc][]) {
        assertMatch(status, /^(default|[1-5](\d\d|XX))$/, where);
        const real = (response.$ref ? at(doc, String(response.$ref)) : response) as Doc;
        assert(typeof real?.description === "string", `${where} ${status}: a description`);
      }
      for (const requirement of (operation.security ?? []) as Doc[]) {
        for (const name of Object.keys(requirement)) {
          assert((at(doc, "#/components/securitySchemes") as Doc)[name]);
        }
      }
    }
  }
  const schemes = (doc.components as Doc).securitySchemes as Record<string, Doc>;
  for (const [name, scheme] of Object.entries(schemes)) {
    assert(
      ["apiKey", "http", "mutualTLS", "oauth2", "openIdConnect"].includes(String(scheme.type)),
    );
    if (scheme.type === "apiKey") {
      assert(scheme.name && ["query", "header", "cookie"].includes(String(scheme.in)), name);
    }
    if (scheme.type === "http") assert(scheme.scheme, name);
  }
  for (const requirement of doc.security as Doc[]) {
    for (const name of Object.keys(requirement)) assert(schemes[name], `security: ${name}`);
  }
  // Every reference the document makes is in it (the app's schemas keep theirs as written).
  const { schemas: _, ...rest } = doc.components as Doc;
  for (const ref of refs({ paths: doc.paths, components: rest })) {
    assertMatch(ref, /^#\//);
    assert(at(doc, ref) !== undefined, `${ref} is in the document`);
  }
}

const operationsOf = (doc: Doc) =>
  Object.entries(doc.paths as Record<string, Doc>).flatMap(([path, item]) =>
    Object.keys(item).filter((key) => METHODS.includes(key)).map((method) =>
      `${method.toUpperCase()} ${path}`
    )
  ).sort();

test("openapi: a well-formed OpenAPI 3.1 document of what a person may use", async () => {
  await setup(async ({ get }) => {
    const doc = await get(ana);
    assertOpenApi(doc);
    assertEquals(doc.servers, [{ url: "http://localhost" }]);
    assertEquals(operationsOf(doc), [
      "DELETE /api/collections/note",
      "DELETE /api/collections/note/{id}",
      "GET /api/collections/board",
      "GET /api/collections/board/{id}",
      "GET /api/collections/note",
      "GET /api/collections/note/{id}",
      "GET /api/events",
      "GET /api/queries/board.latest",
      "GET /api/queries/note.mine",
      "GET /api/views/note.count",
      "PATCH /api/collections/note",
      "PATCH /api/collections/note/{id}",
      "POST /api/actions/board.hello",
      "POST /api/actions/note.add",
      "POST /api/collections/note",
      "POST /api/events/note.seen",
      "POST /api/queries/board.latest",
      "POST /api/queries/note.mine",
      "PUT /api/collections/note",
      "PUT /api/collections/note/{id}",
    ]);
    const paths = doc.paths as Record<string, Record<string, Doc>>;
    // An Action: its input as the body, its id as `Idempotency-Key`.
    const add = paths["/api/actions/note.add"].post;
    assertEquals(add.description, "Adds a note.");
    assertEquals(add.parameters, [{ $ref: "#/components/parameters/IdempotencyKey" }]);
    assertEquals(add.requestBody, {
      required: true,
      content: {
        "application/json": {
          schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
        },
      },
    });
    assertEquals(Object.keys(add.responses as Doc), ["200", "4XX", "5XX"]);
    // A collection's documents, without their private fields.
    const schemas = (doc.components as Doc).schemas as Doc;
    assertEquals(schemas.note, {
      type: "object",
      properties: {
        owner: { type: "string" },
        text: { type: "string" },
        meta: { type: "object", properties: { tag: { type: "string" } } },
      },
      required: ["owner", "text"],
    });
    assert(!JSON.stringify(doc).includes("secret"));
    assert(!JSON.stringify(doc).includes("pin"));
    // A read says QUERY, and how it's watched.
    const find = paths["/api/collections/note"].get;
    assertMatch(String(find.description), /QUERY, with `\{ filter, sort, limit, skip, count \}`/);
    assertEquals(
      Object.keys(((find.responses as Doc)["200"] as Doc).content as Doc),
      ["application/json", "text/event-stream"],
    );
    assertEquals(
      paths["/api/queries/note.mine"].get.parameters,
      [{
        name: "params",
        in: "query",
        description: "The query's params.",
        content: {
          "application/json": {
            schema: { type: "object", properties: { text: { type: "string" } } },
          },
        },
      }],
    );
    // An event it may emit, with its data's schema.
    assertEquals(
      (paths["/api/events/note.seen"].post.requestBody as Doc).content,
      {
        "application/json": {
          schema: { type: "object", properties: { note: { type: "string" } }, required: ["note"] },
        },
      },
    );
    // The errors the API sends, and who may call.
    const error = schemas.Error as { properties: { error: { anyOf: Doc[] } } };
    assertEquals(
      error.properties.error.anyOf[0].required as string[],
      ["code", "message"],
    );
    const components = doc.components as Doc;
    assertEquals((components.securitySchemes as Doc).key, {
      type: "http",
      scheme: "bearer",
      description:
        "A developer key: `Authorization: Bearer <key>`. Its scope says what it may use.",
    });
    // The cookie Pairz's sign-in keeps a session in, as the site names it.
    assertEquals(((components.securitySchemes as Doc).session as Doc).name, SESSION);
    assertEquals(doc.security, [{ key: [] }, { session: [] }]);
    // The same caller, the same document; what it may use changes its version.
    assertEquals(await get(ana), doc);
    assert((await get(reader)).info !== doc.info);
    assert(
      ((await get(reader)).info as Doc).version !== (doc.info as Doc).version,
      "another reach, another version",
    );
  });
});

test("openapi: a private field is gone wherever the schema says it: a branch, a $ref, a record's values", async () => {
  const pin = { type: "string" } as const;
  const vault = defineFeature({
    name: "vault",
    collections: {
      card: defineCollection({
        schema: {
          type: "object",
          properties: {
            holder: {
              anyOf: [
                { type: "object", properties: { name: { type: "string" }, pin } },
                { type: "null" },
              ],
            },
            kind: {
              oneOf: [
                { type: "object", properties: { pin } },
                { allOf: [{ type: "object", properties: { pin, note: { type: "string" } } }] },
              ],
            },
            linked: { $ref: "#/$defs/Linked" },
            tags: {
              type: "object",
              additionalProperties: {
                type: "object",
                properties: { pin, label: { type: "string" } },
              },
            },
          },
          $defs: { Linked: { type: "object", properties: { id: { type: "string" }, pin } } },
        },
        private: ["holder.pin", "kind.pin", "linked.pin", "tags.home.pin"],
      }),
    },
    guard: () => ({}),
  });
  await setup(async ({ get }) => {
    const schemas = ((await get(ana)).components as Doc).schemas as Doc;
    assertEquals(schemas.card, {
      type: "object",
      properties: {
        holder: {
          anyOf: [{ type: "object", properties: { name: { type: "string" } } }, { type: "null" }],
        },
        kind: {
          oneOf: [
            { type: "object", properties: {} },
            { allOf: [{ type: "object", properties: { note: { type: "string" } } }] },
          ],
        },
        linked: { $ref: "#/$defs/Linked" },
        tags: {
          type: "object",
          additionalProperties: { type: "object", properties: { label: { type: "string" } } },
        },
      },
      $defs: { Linked: { type: "object", properties: { id: { type: "string" } } } },
    });
  }, [vault]);
});

test("openapi: someone anonymous sees only what's open to them; a key, only its scope", async () => {
  await setup(async ({ get, rt }) => {
    const nobody = await get(null);
    assertOpenApi(nobody);
    assertEquals(operationsOf(nobody), [
      "GET /api/collections/board",
      "GET /api/collections/board/{id}",
      "GET /api/queries/board.latest",
      "GET /api/views/note.count",
      "POST /api/actions/board.hello",
      "POST /api/queries/board.latest",
    ]);
    // No stream for them: nothing's watched, nothing followed. Calls may go signed out.
    const board = (nobody.paths as Record<string, Record<string, Doc>>)["/api/collections/board"];
    assertEquals(
      Object.keys(((board.get.responses as Doc)["200"] as Doc).content as Doc),
      ["application/json"],
    );
    assertEquals(nobody.security, [{}, { key: [] }, { session: [] }]);
    // `GET /api/` still tells them how to be someone.
    const reference = await rt.fetch(new Request("http://localhost/api/"));
    assertEquals(reference.status, 401);
    // A key: what its scope lists, and what a rule speaks for. It emits nothing.
    const keyed = await get(reader);
    assertOpenApi(keyed);
    assertEquals(operationsOf(keyed), [
      "GET /api/collections/note",
      "GET /api/collections/note/{id}",
      "GET /api/events",
      "GET /api/views/note.count",
    ]);
    // A contact: what lets contacts in, not what lets people in; the same in `GET /api/`.
    const theirs = await get(cleo);
    assertEquals(
      operationsOf(theirs).filter((op) => op.includes("/actions/")),
      ["POST /api/actions/board.hello", "POST /api/actions/note.reply"],
    );
    const listed = await get(cleo, "/api/");
    assertEquals(
      (listed.actions as { name: string }[]).map((a) => a.name),
      ["board.hello", "note.reply"],
    );
    assertEquals(listed.emits, []);
    assertEquals(
      ((await get(ana, "/api/")).emits as Doc[]).map((e) => e.type),
      ["note.seen"],
    );
  });
});

test("openapi: the server is the app's address, under its base; only GET", async () => {
  const base = defineFeature({ name: "base", resources: { page: { base: "/o/acme" } } });
  await setup(async ({ get, rt }) => {
    const doc = await get(ana, "/o/acme/api/openapi.json");
    assertEquals(doc.servers, [{ url: "http://localhost/o/acme" }]);
    const posted = await rt.fetch(
      new Request("http://localhost/o/acme/api/openapi.json", {
        method: "POST",
        headers: { [TEST_ACTOR]: JSON.stringify(ana) },
      }),
    );
    assertEquals([posted.status, posted.headers.get("allow")], [405, "GET"]);
  }, [base]);
});
