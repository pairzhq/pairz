/**
 * The copy of the MCP registry's list: made page by page, going on where it
 * stopped; then only what changed, each hour; what was taken down leaves the
 * search and is told of; and an org searches it through its directory. The
 * registry here is a stand-in, and nothing else is reached.
 */
import { assert, assertEquals } from "@std/assert";
import { createRuntime, defineAction, defineFeature, type Resources, type Store } from "pairz";
import { identity } from "pairz/features/identity";
import { memoryStore } from "pairz/stores/memory";
import { sqliteStore } from "pairz/stores/sqlite";
import { tempFile, test } from "pairz/testing";
import { directory, directoryMember } from "../mod.ts";

type Server = { name: string; status?: string; at: string } & Record<string, unknown>;

/** The registry: its servers in order, 2 to a page. */
function registry() {
  const servers: Server[] = [];
  const asked: URLSearchParams[] = [];
  const now = { fails: 0, to: undefined as string | undefined };
  const fetch = ((input: string) => {
    const url = new URL(input);
    asked.push(url.searchParams);
    if (now.to) {
      return Promise.resolve(new Response(null, { status: 302, headers: { location: now.to } }));
    }
    if (now.fails-- > 0) return Promise.resolve(new Response("busy", { status: 503 }));
    now.fails = 0;
    const since = url.searchParams.get("updated_since");
    const all = servers.filter((one) =>
      since ? one.at >= since : (one.status ?? "active") !== "deleted"
    );
    const from = Number(url.searchParams.get("cursor") ?? 0);
    return Promise.resolve(Response.json({
      servers: all.slice(from, from + 2).map(({ status = "active", at: _, ...server }) => ({
        server: { version: "1.0.0", ...server },
        _meta: { "io.modelcontextprotocol.registry/official": { status, isLatest: true } },
      })),
      metadata: { ...(from + 2 < all.length ? { nextCursor: String(from + 2) } : {}) },
    }));
  }) as typeof globalThis.fetch;
  return { servers, asked, now, fetch };
}

const remote = (url: string, type = "streamable-http") => ({ remotes: [{ type, url }] });
const OLD = "2026-01-01T00:00:00Z";
const resolve = () => Promise.resolve(["34.1.2.3"]);

const opened = async (
  store: Store,
  fetch: typeof globalThis.fetch,
  mcpRegistry: Record<string, unknown> | null = { resolve },
) =>
  await createRuntime({
    store,
    fetch,
    features: [
      identity,
      directory,
      defineFeature({
        name: "settings",
        actions: {
          "test.all": defineAction({
            input: { type: "object" },
            run: (ctx, { collection }: { collection: string }) =>
              ctx.db.collection(collection).find({}),
          }),
          // As if the last copy began a while ago.
          "test.later": defineAction({
            input: { type: "object" },
            run: (ctx) =>
              ctx.db.collection("mcpListingSync").updateMany({}, {
                $set: { began: "2026-06-01T00:00:00Z" },
              }),
          }),
        },
        resources: { directory: { ...(mcpRegistry ? { mcpRegistry } : {}) } } as Resources,
      }),
    ],
  });

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};

test("of many with the same word, the one called so is found first", async () => {
  const { servers, fetch } = registry();
  const more = remote("https://a.example.com/mcp");
  for (let i = 100; i < 420; i++) {
    servers.push({ name: `io.github.a${i}/lists`, description: "For mail", at: OLD, ...more });
  }
  servers.push({ name: "com.z/post", title: "Mail", at: OLD, ...more });
  servers.push({ name: "com.z/github", at: OLD, ...more });
  const rt = await opened(memoryStore(), fetch);
  try {
    assertEquals((await rt.call<{ whole: boolean }>("mcpListing.refresh", {})).whole, true);
    for (const [words, name] of [["mail", "com.z/post"], ["github", "com.z/github"]]) {
      const found = await rt.call<{ name: string }[]>("mcpListing.search", { words });
      assertEquals([found.length, found[0].name], [30, name]);
      assertEquals(new Set(found.map((one) => one.name)).size, 30);
    }
  } finally {
    await rt.close();
  }
});

for (const [kind, store] of Object.entries(stores)) {
  test(`${kind}: the registry's list is copied whole, page by page, then what changed`, async () => {
    const { servers, asked, now, fetch } = registry();
    servers.push(
      {
        name: "com.a/tickets",
        title: "Tick\u202eets",
        description: "Finds\ntickets",
        at: OLD,
        ...remote("https://a.example.com/mcp"),
      },
      { name: "com.b/local", at: OLD, packages: [{}] },
      { name: "com.c/plain", at: OLD, ...remote("http://c.example.com/mcp") },
      { name: "com.d/team", at: OLD, ...remote("https://{team}.example.com/mcp") },
      { name: "com.e/mail", title: "Mail", at: OLD, ...remote("https://e.example.com/mcp") },
    );
    // One page a run: the next goes on from there.
    const rt = await opened(await store(), fetch, { resolve, spend: 0 });
    try {
      const run = () => rt.call<{ kept: number; whole: boolean }>("mcpListing.refresh", {});
      const find = async (words: string) =>
        (await rt.call<{ name: string }[]>("mcpListing.search", { words })).map((o) => o.name);
      assertEquals((await run()).whole, false);
      assertEquals(await find("tickets"), ["com.a/tickets"]);
      now.fails = 1;
      const { warn } = console;
      console.warn = () => {};
      await run().finally(() => console.warn = warn);
      assertEquals((await run()).whole, false);
      assertEquals((await run()).whole, true);
      assertEquals(asked.map((one) => one.get("cursor")), [null, "2", "2", "4"]);
      assertEquals(await find("example"), [], "an address isn't a word of it");
      // Whoever is called so before who only says it, and the shortest first.
      assertEquals(await find("com"), ["com.e/mail", "com.a/tickets"]);
      assertEquals(await find("FIND tick"), ["com.a/tickets"]);
      assertEquals([await find("com.*"), await find("  ")], [[], []]);
      const [first] = await rt.call<Record<string, string>[]>("mcpListing.search", {
        words: "tickets",
      });
      assertEquals([first.title, first.description], ["Tickets", "Finds tickets"]);

      // Within the hour, nothing is asked.
      const before = asked.length;
      assertEquals(await run(), { kept: 0, whole: true });
      assertEquals(asked.length, before);
      // Then only what changed: one taken down, one that lost its address, a new one.
      const later = "2026-06-02T00:00:00Z";
      servers[0] = { ...servers[0], status: "deleted", at: later };
      servers[4] = { name: "com.e/mail", at: later };
      servers.push({ name: "com.f/new", at: later, ...remote("https://f.example.com/mcp") });
      await rt.call("test.later", {});
      assertEquals((await run()).kept, 2);
      assertEquals(asked.at(-1)!.get("updated_since"), "2026-05-31T23:55:00.000Z");
      assertEquals((await run()).kept, 1);
      assertEquals(await find("com"), ["com.f/new"]);
      assertEquals(
        await rt.call("mcpListing.gone", { names: ["com.a/tickets", "com.e/mail", "com.x/y"] }),
        ["com.a/tickets"],
      );
      // Back there, it's found again, and gone no more.
      servers[0] = { ...servers[0], status: "active", at: "2026-06-03T00:00:00Z" };
      await rt.call("test.later", {});
      await run();
      await run();
      assertEquals(await find("tickets"), ["com.a/tickets"]);
      assertEquals(await rt.call("mcpListing.gone", { names: ["com.a/tickets"] }), []);
    } finally {
      await rt.close();
    }
  });
}

test("what changed while the registry didn't answer isn't missed once it does", async () => {
  const { servers, asked, now, fetch } = registry();
  const name = "com.a/tickets";
  servers.push({ name, at: OLD, ...remote("https://a.example.com/mcp") });
  const rt = await opened(memoryStore(), fetch);
  const { warn } = console;
  console.warn = () => {};
  try {
    await rt.call("mcpListing.refresh", {});
    await rt.call("test.later", {});
    // Taken down in the hour that's asked for as it's down itself.
    servers[0] = { ...servers[0], status: "deleted", at: "2026-06-01T00:30:00Z" };
    now.fails = 1;
    await rt.call("mcpListing.refresh", {});
    await rt.call("mcpListing.refresh", {});
    assertEquals(
      asked.slice(1).map((one) => one.get("updated_since")),
      ["2026-05-31T23:55:00.000Z", "2026-05-31T23:55:00.000Z"],
    );
    assertEquals(asked.map((one) => one.get("include_deleted")), [null, "true", "true"]);
    assertEquals(await rt.call("mcpListing.gone", { names: [name] }), [name]);
    // All of it read, the next waits its hour.
    await rt.call("mcpListing.refresh", {});
    assertEquals(asked.length, 3);
  } finally {
    console.warn = warn;
    await rt.close();
  }
});

test("an entry that makes no sense is passed by, and the rest of its page is kept", async () => {
  const entry = (name: unknown, url: unknown) => ({
    server: { name, version: "1.0.0", remotes: [null, { type: "streamable-http", url }] },
  });
  const servers = [
    null,
    {},
    entry(7, "https://a.example.com/mcp"),
    entry("com.a/no\u0000pe", "https://a.example.com/mcp"),
    entry("com.a/nowhere", "https://a.example.com/\u0000"),
    entry("com.a/fine", "https://a.example.com/mcp"),
  ];
  const fetch = (() => Promise.resolve(Response.json({ servers }))) as typeof globalThis.fetch;
  const rt = await opened(memoryStore(), fetch);
  try {
    assertEquals(await rt.call("mcpListing.refresh", {}), { kept: 2, whole: true });
    const found = await rt.call<{ name: string }[]>("mcpListing.search", { words: "com" });
    assertEquals(found.map(({ name }) => name), ["com.a/fine"]);
  } finally {
    await rt.close();
  }
});

test("an org searches its directory's copy, and a directory that keeps none says so", async () => {
  const { servers, asked, now, fetch } = registry();
  servers.push({ name: "com.a/tickets", at: OLD, ...remote("https://a.example.com/mcp") });
  const dir = await opened(memoryStore(), fetch);
  const off = await opened(memoryStore(), fetch, null);
  const inside = await opened(memoryStore(), fetch, {
    resolve: () => Promise.resolve(["10.0.0.1"]),
  });
  type Port = {
    mcpServers?(words: string): Promise<{ name: string }[]>;
    mcpGone?(names: string[]): Promise<string[]>;
  };
  const portOf = (rt: typeof dir) =>
    directoryMember(rt, { id: "o1", name: "Acme", kind: "team" }).resources!.directory as Port;
  const { warn } = console;
  console.warn = () => {};
  try {
    // An address inside, or a redirect to one, isn't reached.
    await inside.call("mcpListing.refresh", {});
    assertEquals(asked.length, 0);
    now.to = "https://169.254.169.254/latest";
    await dir.call("mcpListing.refresh", {});
    assertEquals(asked.length, 1);
    now.to = undefined;
    await dir.call("mcpListing.refresh", {});
    const port = portOf(dir);
    assertEquals((await port.mcpServers!("tick")).map(({ name }) => name), ["com.a/tickets"]);
    assertEquals(await port.mcpGone!(["com.a/tickets"]), []);
    // Kept by the directory's own code alone.
    await dir.call("mcpListing.search", { words: "tick" }, { actor: { kind: "person", id: "a" } })
      .then(() => assert(false), (error) => assertEquals(error.code, "forbidden"));

    assertEquals(await off.call("mcpListing.refresh", {}), { kept: 0, whole: false });
    assertEquals([portOf(off).mcpServers, portOf(off).mcpGone], [undefined, undefined]);
  } finally {
    console.warn = warn;
    await dir.close();
    await off.close();
    await inside.close();
  }
});
