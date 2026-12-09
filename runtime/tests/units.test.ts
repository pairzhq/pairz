/**
 * Units behind one address (`runtimes(open, { unitOf }).fetch`): the ways
 * a request names its unit (`atPath`, `byHost`, `byCookie`), tried in
 * order; the request handed to that unit's runtime with the base it came
 * under, its page saying that base, its socket too; a 404 for no unit, a
 * way's refusal by its code. And a store per unit, two ways: a SQLite file
 * per unit, a PostgreSQL tenant per unit over one pool (PGlite, and a
 * server with PAIRZ_TEST_POSTGRES_URL).
 */
import { assertEquals } from "@std/assert";
import {
  atPath,
  byCookie,
  byHost,
  createRuntime,
  defineAction,
  defineFeature,
  failure,
  type Feature,
  findUnit,
  type Runtime,
  runtimes,
  type Store,
} from "../mod.ts";
import { connect } from "../client.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { schemaName } from "../../stores/tests/pooled.ts";
import { webPage } from "../../hosts/web/server.ts";
import { listen } from "../../hosts/web/node/serve.ts";
import { env, tempDir, test, testWho, ticketFor } from "../../testing/mod.ts";

/** A unit's app: notes, kept in its store, and a route that says where it was reached. */
const notes: Feature = defineFeature({
  name: "notes",
  collections: { note: { schema: { type: "object", properties: { text: { type: "string" } } } } },
  actions: {
    "note.add": defineAction({
      input: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      run: async (ctx, input: { text: string }) => {
        await ctx.db.collection("note").insertOne({ text: input.text });
        return { ok: true };
      },
    }),
    "note.list": defineAction({
      allow: () => true,
      input: { type: "object" },
      run: async (ctx) => (await ctx.db.collection("note").find({})).map((n) => n.text),
    }),
    "who.ami": defineAction({
      allow: () => true,
      input: { type: "object" },
      run: (ctx) => ({ actor: ctx.actor }),
    }),
  },
  routes: {
    "/notes": async (request, { runtime }) =>
      request.method === "POST"
        ? Response.json(await runtime.call("note.add", await request.json()))
        : Response.json(await runtime.call("note.list", {})),
    "/where": (request, { base }) => Response.json({ path: new URL(request.url).pathname, base }),
  },
});

/** The page, so a unit's page says its base. */
const page: Feature = defineFeature({
  name: "page",
  resources: { page: { code: { entry: "app.js", files: { "app.js": "" } } } },
});

const unitOf = (store: (id: string) => Store | Promise<Store>) => async (id: string) =>
  await createRuntime({ store: await store(id), features: [notes, testWho, webPage, page] });

const ask = async (
  units: { fetch(r: Request): Promise<Response> },
  url: string,
  init?: RequestInit,
) => await units.fetch(new Request(url, init));

const configOf = async (response: Response) =>
  JSON.parse((await response.text()).match(/<script id="pairz-config"[^>]*>([^<]*)</)![1]);

test("ways: by path, by host, by cookie, tried in order; ids a request names are checked", async () => {
  const ways = [
    atPath("/o"),
    byHost((host) => (host === "shop.example" ? "shop" : undefined)),
    byCookie("unit", "/o"),
  ];
  const find = (url: string, headers: Record<string, string> = {}) =>
    findUnit(new Request(url, { headers }), ways);
  assertEquals(await find("http://app.example/o/acme"), { id: "acme", base: "/o/acme" });
  assertEquals(await find("http://app.example/o/acme/x/y?z=1"), { id: "acme", base: "/o/acme" });
  assertEquals(await find("http://shop.example:8080/x"), { id: "shop", base: "/" });
  assertEquals(await find("http://app.example/x", { cookie: "a=1; __Host-unit=beta" }), {
    id: "beta",
    base: "/o/beta",
  });
  // The first that finds one wins: the path before the cookie.
  assertEquals(await find("http://app.example/o/acme", { cookie: "unit=beta" }), {
    id: "acme",
    base: "/o/acme",
  });
  // An id a request names is one a file name holds, or none.
  assertEquals(await find("http://app.example/o/..%2Fetc"), undefined);
  assertEquals(await find("http://app.example/o/"), undefined);
  assertEquals(await find("http://app.example/x", { cookie: "unit=../x" }), undefined);
  assertEquals(await find("http://app.example/x"), undefined);
  // An id alone is a unit at the root.
  assertEquals(await findUnit(new Request("http://a/"), () => "one"), { id: "one", base: "/" });
});

test("units.fetch: each unit its runtime and store, reached under the base it came by", async () => {
  const opened: string[] = [];
  const units = runtimes(async (id) => {
    opened.push(id);
    return id === "nobody" ? undefined : await unitOf(() => memoryStore())(id);
  }, {
    unitOf: [
      atPath("/o"),
      byHost((host) => (host === "acme.example" ? "acme" : undefined)),
      byCookie("unit", "/o"),
      (request) => {
        if (new URL(request.url).pathname === "/closed") {
          throw failure("forbidden", "This one is closed.", { public: true });
        }
        return undefined;
      },
    ],
  });
  try {
    const added = await ask(units, "http://app.example/o/acme/notes", {
      method: "POST",
      body: JSON.stringify({ text: "acme's" }),
    });
    assertEquals(added.status, 200);
    await ask(units, "http://app.example/o/beta/notes", {
      method: "POST",
      body: JSON.stringify({ text: "beta's" }),
    });
    // Each unit its own store; the same unit by its host, or by the cookie.
    assertEquals(await (await ask(units, "http://app.example/o/acme/notes")).json(), ["acme's"]);
    assertEquals(await (await ask(units, "http://acme.example/notes")).json(), ["acme's"]);
    assertEquals(
      await (await ask(units, "http://app.example/notes", { headers: { cookie: "unit=beta" } }))
        .json(),
      ["beta's"],
    );
    assertEquals(opened, ["acme", "beta"]);

    // Routes see the path within the base, and the base it came by.
    assertEquals(await (await ask(units, "http://app.example/o/acme/where")).json(), {
      path: "/where",
      base: "/o/acme",
    });
    assertEquals(await (await ask(units, "http://acme.example/where")).json(), {
      path: "/where",
      base: "",
    });
    // A page says the base it came by, so its socket and the addresses it shows follow it.
    const html = { headers: { accept: "text/html" } };
    assertEquals(await configOf(await ask(units, "http://app.example/o/acme/", html)), {
      base: "/o/acme",
    });
    assertEquals(await configOf(await ask(units, "http://acme.example/", html)), {});
    assertEquals(
      await configOf(
        await ask(units, "http://app.example/x", {
          headers: { ...html.headers, cookie: "unit=acme" },
        }),
      ),
      { base: "/o/acme" },
    );

    // A unit the caller found itself, at a base it says.
    assertEquals(
      await (await units.fetch(new Request("http://app.example/where"), "beta")).json(),
      { path: "/where", base: "" },
    );

    // No unit, or one open says isn't: 404. A way's refusal: its code.
    assertEquals((await ask(units, "http://app.example/x")).status, 404);
    assertEquals((await ask(units, "http://app.example/o/nobody/notes")).status, 404);
    const closed = await ask(units, "http://app.example/closed");
    assertEquals(closed.status, 403);
    assertEquals(await closed.json(), { error: "This one is closed." });
  } finally {
    await units.close();
  }
});

test("units.fetch: a unit's socket, through the pool, under its base", async () => {
  const units = runtimes(unitOf(() => memoryStore()), { unitOf: atPath("/o") });
  const listener = await listen(units.fetch);
  const ana = { kind: "person", id: "ana" } as const;
  const clients: ReturnType<typeof connect>[] = [];
  try {
    for (const id of ["acme", "beta"]) {
      const runtime = (await units.get(id))!;
      await runtime.call("note.add", { text: `${id}'s` });
      const client = connect({
        transport: {
          type: "websocket",
          config: {
            url: `ws://127.0.0.1:${listener.port}/o/${id}/oxian`,
            allowInsecureLoopback: true,
          },
        },
        ticket: () => ticketFor(runtime, ana),
        features: [],
      });
      clients.push(client);
      await client.ready;
      assertEquals(await client.call("who.ami", {}), { actor: ana });
      assertEquals(await client.call("note.list", {}), [`${id}'s`]);
    }
  } finally {
    await Promise.all(clients.map((c) => c.close().catch(() => {})));
    await listener.shutdown();
    await units.close();
  }
});

/** Two units' notes, apart, and still there once every runtime closed and opened again. */
async function apart(open: (id: string) => Promise<Runtime>) {
  let units = runtimes(open, { unitOf: atPath("/s") });
  const add = (id: string, text: string) =>
    ask(units, `http://app.example/s/${id}/notes`, {
      method: "POST",
      body: JSON.stringify({ text }),
    });
  const list = async (id: string) =>
    await (await ask(units, `http://app.example/s/${id}/notes`)).json();
  try {
    await add("north", "n1");
    await add("south", "s1");
    await add("north", "n2");
    assertEquals(await list("north"), ["n1", "n2"]);
    assertEquals(await list("south"), ["s1"]);
  } finally {
    await units.close();
  }
  units = runtimes(open, { unitOf: atPath("/s") });
  try {
    assertEquals(await list("north"), ["n1", "n2"]);
    assertEquals(await list("south"), ["s1"]);
  } finally {
    await units.close();
  }
}

test("a store per unit: a SQLite file each", async () => {
  const dir = tempDir();
  // An id a request names is one a file name holds (UNIT_ID).
  await apart(unitOf((id) => sqliteStore({ path: `${dir}/${id}.sqlite` })));
});

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");

for (const [name, url] of [["pglite", ":memory:"], ...(POSTGRES ? [["postgres", POSTGRES]] : [])]) {
  test(`a store per unit: a PostgreSQL tenant each, over one pool (${name})`, async () => {
    const pool = await postgresPool({ url: url!, writes: 2, reads: 2 });
    const schema = schemaName();
    try {
      await apart(unitOf((id) => postgresStore({ pool, schema, tenant: id })));
    } finally {
      for (const tenant of ["north", "south"]) {
        await (await postgresStore({ pool, schema, tenant })).drop().catch(() => {});
      }
      await pool.close();
    }
  });
}
