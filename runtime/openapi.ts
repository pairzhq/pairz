/**
 * The REST API as an OpenAPI 3.1 document (`GET /api/openapi.json`, see
 * api.ts): what one caller may use, as `GET /api/` says it (`Reach`), each
 * way in an operation, for tools that read OpenAPI (a client made from it,
 * a model's tools, a page of the API's reference).
 *
 * - **Its schemas are the app's own,** JSON Schema 2020-12 as the runtime
 *   checks them (`jsonSchemaDialect` says so), taken as they are: an Action's
 *   input, a query's params, an event's data, and a collection's documents
 *   without their private fields.
 * - **QUERY** has no field of its own in OpenAPI 3.1 (3.2 adds one): each
 *   read that takes it says so in its description.
 * - **Who calls** (`securitySchemes`): a developer key
 *   (`Authorization: Bearer`), or the session's cookie, from the app's own
 *   page. Someone signed out is shown only what's open to them.
 * - **Errors** are the API's: `{ error: { code, message, detail? } }`, by
 *   status class; the runtime's own refusals before the API (another site,
 *   a store lost) say `{ error: "<words>" }`.
 *
 * Its `info.version` is a fingerprint of the rest: it changes when what this
 * caller may use does.
 *
 * Limits: a private field is taken out where the schema's `properties` name
 * it (through an array's `items`); a schema's own `$ref` (`#/$defs/…`) is
 * kept as written, so it resolves only in a tool that takes each schema as
 * a resource of its own; and the session's cookie is named as Pairz's
 * sign-in keeps it (`session`, as the app renames it).
 */
import type { Reach } from "./api.ts";
import { cookieName } from "./cookies.ts";
import { canonical, fingerprintOf, type Registry } from "./registry.ts";

type Doc = Record<string, unknown>;

/** The cookie a person's session from the app's own page is kept in. */
const SESSION = "session";

const JSON_TYPE = "application/json";
const STREAM = "text/event-stream";

/** The API's errors, as `failed` (api.ts) says them, and the runtime's before it. */
const ERROR: Doc = {
  type: "object",
  required: ["error"],
  properties: {
    error: {
      anyOf: [
        {
          type: "object",
          required: ["code", "message"],
          properties: {
            code: {
              type: "string",
              description:
                "What went wrong: `invalid`, `unauthorized`, `forbidden`, `not_found`… or the app's own (`username_taken`).",
            },
            message: {
              type: "string",
              description: "In words: only what's meant for this caller.",
            },
            detail: {
              type: "object",
              additionalProperties: { type: "string" },
              description: 'What it\'s about, when the failure says (`{ "field": "price" }`).',
            },
          },
        },
        {
          type: "string",
          description:
            "Said before the API answers: a request from another site (403), a server that lost its store (503).",
        },
      ],
    },
  },
};

const FAILURES = {
  "4XX": { $ref: "#/components/responses/Refused" },
  "5XX": { $ref: "#/components/responses/Failed" },
};

const INSERTED: Doc = {
  type: "object",
  properties: { acknowledged: { type: "boolean" }, insertedId: { type: "string" } },
};
const UPDATED: Doc = {
  type: "object",
  properties: {
    acknowledged: { type: "boolean" },
    matchedCount: { type: "integer" },
    modifiedCount: { type: "integer" },
    upsertedCount: { type: "integer" },
    upsertedId: { type: ["string", "null"] },
  },
};
const DELETED: Doc = {
  type: "object",
  properties: { acknowledged: { type: "boolean" }, deletedCount: { type: "integer" } },
};
const UPDATE: Doc = {
  type: "object",
  description: "An update document (`$set`, `$inc`…), or plain fields to set.",
};

const WATCH = " With `Accept: text/event-stream` it's watched: the result, then each new " +
  "one after a commit that changes it, as server-sent events.";

const plain = (value: unknown): value is Doc =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** A JSON answer, and a watch's stream when the caller may hold one. */
const answered = (description: string, schema: unknown = {}, stream = false) => ({
  description,
  content: {
    [JSON_TYPE]: { schema },
    ...(stream ? { [STREAM]: { schema: { type: "string" } } } : {}),
  },
});

/** A JSON body: required when said, or when its schema requires fields. */
const body = (schema: unknown, required?: boolean) => ({
  required: required ?? (plain(schema) && Array.isArray(schema.required) &&
    schema.required.length > 0),
  content: { [JSON_TYPE]: { schema } },
});

/** A search parameter that is JSON. */
const jsonParam = (name: string, description: string, schema: unknown = { type: "object" }) => ({
  name,
  in: "query",
  description,
  content: { [JSON_TYPE]: { schema } },
});

const FILTER = jsonParam("filter", "Which documents: a MongoDB filter.");
const UPSERT = {
  name: "upsert",
  in: "query",
  description: "Inserts one when none matches.",
  schema: { type: "boolean" },
};

/**
 * A schema without the fields at these dot paths, wherever a subschema names one at its depth:
 * the schema's own `properties`, its array's `items`, each of its `anyOf`, `oneOf` and `allOf`,
 * what a local `$ref` points at (`$defs`); and down through `additionalProperties`, for a key no
 * `properties` names.
 */
function without(schema: unknown, paths: string[]): unknown {
  if (!paths.length || !plain(schema)) return schema;
  const copy = structuredClone(schema);
  /** What says what a value at one depth is: a schema, with the resource its `$ref`s are in. */
  const alike = (node: unknown, root: Doc, found: [Doc, Doc][] = [], seen = new Set()) => {
    if (!plain(node) || seen.has(node)) return found;
    seen.add(node);
    if (typeof node.$id === "string") root = node;
    found.push([node, root]);
    for (const key of ["anyOf", "oneOf", "allOf"]) {
      for (const branch of Array.isArray(node[key]) ? node[key] : []) {
        alike(branch, root, found, seen);
      }
    }
    if (plain(node.items)) alike(node.items, root, found, seen);
    if (typeof node.$ref === "string" && node.$ref.startsWith("#")) {
      const target = node.$ref.slice(2).split("/").filter(Boolean).reduce<unknown>(
        (at, part) =>
          plain(at) ? at[decodeURIComponent(part).replace(/~1/g, "/").replace(/~0/g, "~")] : at,
        root,
      );
      alike(target, root, found, seen);
    }
    return found;
  };
  for (const path of paths) {
    const parts = path.split(".");
    let level = alike(copy, copy);
    for (const part of parts.slice(0, -1)) {
      level = level.flatMap(([node, root]) =>
        plain(node.properties) && Object.hasOwn(node.properties, part)
          ? alike(node.properties[part], root)
          : alike(node.additionalProperties, root)
      );
    }
    const last = parts.at(-1)!;
    for (const [node] of level) {
      if (!plain(node.properties) || !Object.hasOwn(node.properties, last)) continue;
      delete node.properties[last];
      if (Array.isArray(node.required)) {
        node.required = node.required.filter((name) => name !== last);
      }
    }
  }
  return copy;
}

/**
 * The OpenAPI document of what `reach` lets its caller use, on the app at
 * `site` (under `base`, if it has one).
 */
export async function openapi(
  reach: Reach,
  registry: Registry,
  at: { site: URL; base: string },
): Promise<Doc> {
  const anonymous = reach.actor.kind === "anonymous";
  // Nobody holds a stream anonymously: a watch is for someone signed in.
  const streams = reach.events !== undefined;
  const watch = streams ? WATCH : "";
  const paths: Record<string, Doc> = {};
  const schemas: Doc = { Error: ERROR };
  const tags = new Set<string>();
  const operation = (tag: string, id: string, rest: Doc): Doc => {
    tags.add(tag);
    return { operationId: `${tag}.${id}`, tags: [tag], ...rest };
  };

  for (const action of reach.actions) {
    paths[action.path] = {
      post: operation("actions", action.name, {
        summary: action.name,
        ...(action.description ? { description: action.description } : {}),
        parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
        ...(action.input ? { requestBody: body(action.input) } : {}),
        responses: { "200": answered("What the Action answered."), ...FAILURES },
      }),
    };
  }

  for (const c of reach.collections) {
    const def = registry.collections[c.name];
    const key = c.name.replace(/[^\w.-]/g, "_");
    schemas[key] = without(def.schema, def.private ?? []);
    const doc = { $ref: `#/components/schemas/${key}` };
    const many: Doc = {};
    const one: Doc = {};
    const op = (id: string, rest: Doc) => operation("collections", `${c.name}.${id}`, rest);
    if (c.read) {
      many.get = op("find", {
        summary: `Find in ${c.name}`,
        description: "The documents that match `filter` where you reach; with `count=true`, " +
          "how many match. Or QUERY, with `{ filter, sort, limit, skip, count }` as the " +
          `JSON body.${watch}`,
        parameters: [
          FILTER,
          jsonParam("sort", "The order: `{ field: 1 }` ascending, `-1` descending."),
          { name: "limit", in: "query", schema: { type: "integer", minimum: 0 } },
          { name: "skip", in: "query", schema: { type: "integer", minimum: 0 } },
          { name: "count", in: "query", schema: { type: "boolean" } },
        ],
        responses: {
          "200": answered(
            "The documents; with `count=true`, how many.",
            { anyOf: [{ type: "array", items: doc }, { type: "integer", minimum: 0 }] },
            streams,
          ),
          ...FAILURES,
        },
      });
      one.get = op("findById", {
        summary: `One of ${c.name}, by id`,
        description: `404 when it isn't there, or not where you reach.${watch}`,
        responses: { "200": answered("The document.", doc, streams), ...FAILURES },
      });
    }
    if (c.write) {
      const first = "The first that matches `filter`.";
      many.post = op("insertOne", {
        summary: `Insert into ${c.name}`,
        requestBody: body(doc, true),
        responses: {
          "201": {
            description: "Inserted: `Location` says where.",
            headers: { Location: { schema: { type: "string" } } },
            content: { [JSON_TYPE]: { schema: INSERTED } },
          },
          ...FAILURES,
        },
      });
      many.patch = op("updateOne", {
        summary: `Update one in ${c.name}`,
        description: first,
        parameters: [FILTER, UPSERT],
        requestBody: body(UPDATE, true),
        responses: { "200": answered("As MongoDB answers.", UPDATED), ...FAILURES },
      });
      many.put = op("replaceOne", {
        summary: `Replace one in ${c.name}`,
        description: first,
        parameters: [FILTER, UPSERT],
        requestBody: body(doc, true),
        responses: { "200": answered("As MongoDB answers.", UPDATED), ...FAILURES },
      });
      many.delete = op("deleteOne", {
        summary: `Delete one from ${c.name}`,
        description: first,
        parameters: [FILTER],
        responses: { "200": answered("As MongoDB answers.", DELETED), ...FAILURES },
      });
      one.patch = op("updateById", {
        summary: `Update one of ${c.name}, by id`,
        parameters: [UPSERT],
        requestBody: body(UPDATE, true),
        responses: { "200": answered("As MongoDB answers.", UPDATED), ...FAILURES },
      });
      one.put = op("replaceById", {
        summary: `Replace one of ${c.name}, by id`,
        parameters: [UPSERT],
        requestBody: body(doc, true),
        responses: { "200": answered("As MongoDB answers.", UPDATED), ...FAILURES },
      });
      one.delete = op("deleteById", {
        summary: `Delete one of ${c.name}, by id`,
        responses: { "200": answered("As MongoDB answers.", DELETED), ...FAILURES },
      });
    }
    paths[c.path] = many;
    paths[`${c.path}/{id}`] = {
      parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
      ...one,
    };
  }

  for (const q of reach.queries) {
    const params = q.input ?? { type: "object" };
    const about = q.description ? `${q.description} ` : "";
    paths[q.path] = {
      get: operation("queries", q.name, {
        summary: q.name,
        description: `${about}Or QUERY, or POST, with the params as the JSON body.${watch}`,
        parameters: [jsonParam("params", "The query's params.", params)],
        responses: { "200": answered("What the query answers.", {}, streams), ...FAILURES },
      }),
      post: operation("queries", `${q.name}.post`, {
        summary: q.name,
        ...(q.description ? { description: q.description } : {}),
        requestBody: body(params),
        responses: { "200": answered("What the query answers."), ...FAILURES },
      }),
    };
  }

  for (const v of reach.views) {
    paths[v.path] = {
      get: operation("views", v.name, {
        summary: v.name,
        description:
          `What the View shows of \`item\`, for you. Or QUERY, with the item as the JSON body.${watch}`,
        parameters: [jsonParam("item", "What it shows.", {})],
        responses: { "200": answered("What it shows.", {}, streams), ...FAILURES },
      }),
    };
  }

  if (reach.events) {
    paths[reach.events.path] = {
      get: operation("events", "follow", {
        summary: "Follow what happens",
        description: "Server-sent events, as they commit: changes to the documents you reach, " +
          "and the outcomes of your own calls. Each event's `id` is its place in the log.",
        responses: {
          "200": {
            description: "The events, as they come.",
            content: { [STREAM]: { schema: { type: "string" } } },
          },
          ...FAILURES,
        },
      }),
    };
  }
  for (const e of reach.emits) {
    paths[e.path] = {
      post: operation("events", e.type, {
        summary: `Emit ${e.type}`,
        ...(e.description ? { description: e.description } : {}),
        requestBody: body(e.schema ?? { type: "object" }),
        responses: { "204": { description: "Emitted." }, ...FAILURES },
      }),
    };
  }

  const components = {
    schemas,
    parameters: {
      IdempotencyKey: {
        name: "Idempotency-Key",
        in: "header",
        description: "The call's id, yours: sent again, it answers what the first call did, " +
          "without doing it twice.",
        schema: { type: "string", minLength: 1, maxLength: 200, pattern: "^[\\x21-\\x7e]+$" },
      },
    },
    responses: {
      Refused: {
        description: "Refused, by its code: `invalid` 400, `unauthorized` 401 (with " +
          "`WWW-Authenticate`), `forbidden` 403, `not_found` 404, `method` 405 (with `Allow`), " +
          "`duplicate_key` and `id_conflict` 409, `too_large` 413, the app's own 422 (or the " +
          "status it says), `too_many` 429.",
        content: { [JSON_TYPE]: { schema: { $ref: "#/components/schemas/Error" } } },
      },
      Failed: {
        description: "It failed on the server's side: a 500 says nothing of why; a 503 is to " +
          "try again (`Retry-After`).",
        content: { [JSON_TYPE]: { schema: { $ref: "#/components/schemas/Error" } } },
      },
    },
    securitySchemes: {
      key: {
        type: "http",
        scheme: "bearer",
        description: "A developer key: `Authorization: Bearer <key>`. Its scope says what it " +
          "may use.",
      },
      session: {
        type: "apiKey",
        in: "cookie",
        name: cookieName(at.site, registry.resources, SESSION),
        description: "A person's session, from the app's own page. A request from another " +
          "site with it is refused.",
      },
    },
  };
  const title = (registry.resources.page as { title?: unknown } | undefined)?.title;
  const who = anonymous ? "someone signed out" : `${reach.actor.kind} ${reach.actor.id}`;
  return {
    openapi: "3.1.0",
    jsonSchemaDialect: "https://json-schema.org/draft/2020-12/schema",
    info: {
      title: typeof title === "string" && title ? title : at.site.host,
      version: await fingerprintOf(canonical({ paths, components })),
      description: `What ${who} may use of the app's REST API. \`GET /api/\` says the same.`,
    },
    servers: [{ url: `${at.site.origin}${at.base}` }],
    security: anonymous ? [{}, { key: [] }, { session: [] }] : [{ key: [] }, { session: [] }],
    tags: [...tags].map((name) => ({ name })),
    paths,
    components,
  };
}
