/**
 * The catalog (lib/catalog.ts) and the org's policy (lib/policy.ts), against
 * a stand-in MCP server that the runtime's fetch answers, which notes every
 * request and the sign-in it came with: an entry waiting for the org's yes,
 * refused, or whose address changed, reaches nothing, and neither does adding
 * one; each person's agents use their own sign-in, never another's; an org's
 * server is never a guest's; an entry's tools are an allow list a person only
 * narrows; `off` takes a space's away; `shared` is a space manager's service
 * account.
 */
import { assert, assertEquals } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { routines } from "../../routines/mod.ts";
import { chat, sourcedTools } from "../../chat/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { accounts } from "../../accounts/mod.ts";
import { webTools } from "../../webTools/mod.ts";
import { test, TEST_ACTOR, testWho } from "../../../testing/mod.ts";
import { mcpClient, type McpConnected, type McpPending } from "../mod.ts";

const person = (id: string): Actor => ({ kind: "person", id });
const ana = person("ana"); // the org's owner
const bob = person("bob"); // a member
const gus = person("gus"); // a guest
const agentFor = (who: Actor, space: string): Actor => ({
  kind: "agent",
  id: "north",
  for: who,
  in: space,
});

const SERVER = "http://localhost:9555/mcp";
const MOVED = "http://localhost:9556/mcp";
const NOWHERE = "https://nowhere.invalid/mcp";
const LIST = "mcp_servers_to_connect";
/** A server with more tools than a connection offers (64), after one it can't take. */
const BIG = "http://localhost:9559/mcp";
const NOT_LOADED = "mcp_tools_not_loaded";
/** Servers that ask for a sign-in: one registers clients itself (DCR), one reads the app's document (CIMD). */
const SIGNIN = { dynamic: "http://localhost:9557/mcp", document: "http://localhost:9558/mcp" };
const issuerOf = (url: string) =>
  Object.values(SIGNIN).map((u) => new URL(u).origin).find((o) => url.startsWith(o));

type Reached = { url: string; auth: string | null }[];

/** A 2026-07-28 MCP server with two tools; each request noted, with its sign-in. */
function server(reached: Reached) {
  // deno-lint-ignore require-await -- it answers as fetch does: a promise.
  return (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input instanceof Request ? input.url : input);
    const auth = new Headers(init.headers).get("authorization");
    reached.push({ url, auth });
    const issuer = issuerOf(url);
    if (issuer) {
      const mcp = `${issuer}/mcp`;
      const path = new URL(url).pathname;
      if (path === "/.well-known/oauth-protected-resource") {
        return Response.json({ resource: mcp, authorization_servers: [issuer] });
      }
      if (path === "/.well-known/oauth-authorization-server") {
        return Response.json({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          code_challenge_methods_supported: ["S256"],
          ...(mcp === SIGNIN.dynamic
            ? { registration_endpoint: `${issuer}/register` }
            : { client_id_metadata_document_supported: true }),
        });
      }
      if (path === "/register") return Response.json({ client_id: "registered" }, { status: 201 });
      if (url === mcp && !auth) {
        return new Response(null, {
          status: 401,
          headers: {
            "www-authenticate":
              `Bearer resource_metadata="${issuer}/.well-known/oauth-protected-resource"`,
          },
        });
      }
      if (url !== mcp) return new Response(null, { status: 404 });
    }
    const body = JSON.parse(String(init.body ?? "{}"));
    const answer = (result: unknown) => Response.json({ jsonrpc: "2.0", id: body.id, result });
    if (body.method === "server/discover") return answer({ supportedVersions: ["2026-07-28"] });
    if (body.method === "tools/list" && url === BIG) {
      const many = Array.from({ length: 70 }, (_, i) => ({
        name: `t${String(i).padStart(2, "0")}`,
        inputSchema: { type: "object" },
      }));
      return answer({ tools: [{ name: "broken", inputSchema: { type: "array" } }, ...many] });
    }
    if (body.method === "tools/list") {
      return answer({
        tools: ["whoami", "wipe"].map((name) => ({
          name,
          description: name,
          inputSchema: { type: "object" },
        })),
      });
    }
    if (body.method === "tools/call") {
      return answer({ content: [{ type: "text", text: `ran ${body.params.name}` }] });
    }
    return Response.json({ jsonrpc: "2.0", id: body.id, error: { code: -32601, message: "no" } });
  }) as typeof fetch;
}

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  pglite: () => postgresStore({ url: ":memory:" }),
};

type Rt = Awaited<ReturnType<typeof createRuntime>>;

/** roles false: an app without orgs (nobody holds an org role). */
async function setup(store: () => Store | Promise<Store>, { roles = true } = {}) {
  const reached: Reached = [];
  // "runner" calls the org's whoami, then says it's done.
  let moves = 0;
  const script: LlmAdapter = {
    async *generate() {
      if (moves++ % 2 === 0) {
        yield { type: "tool_call", call: { id: `c${moves}`, name: "org_whoami", input: {} } };
      } else yield { type: "text", text: "done" };
    },
  };
  const rt = await createRuntime({
    store: await store(),
    fetch: server(reached),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      accounts,
      webTools,
      mcpClient,
      routines,
      testWho,
      defineFeature({
        name: "app",
        actions: {
          // A connection as rc.84 made it: no catalog entry.
          "probe.uncatalog": defineAction({
            input: { type: "object" },
            run: async (ctx, input: { connection: string }) => {
              const db = ctx.as().db;
              const doc = await db.collection("mcpConnection").findOne({ _id: input.connection });
              await db.collection("mcpServer").deleteOne({ _id: doc!.server as string });
              await db.collection("mcpConnection").updateOne({ _id: input.connection }, {
                $unset: { server: "" },
              });
              return {};
            },
          }),
          // What one of those tools says it is.
          "probe.describe": defineAction({
            input: { type: "object" },
            run: async (ctx, input: { space: string; for: string; tool: string }) =>
              (await sourcedTools(ctx.as(agentFor(person(input.for), input.space)), {
                agent: "north",
                thread: "t",
              }))[input.tool]?.description ?? null,
          }),
          // The tools an agent's turn is offered, where it works, for whom it works.
          "probe.tools": defineAction({
            input: { type: "object" },
            run: async (ctx, input: { space: string; for: string }) =>
              Object.keys(
                await sourcedTools(ctx.as(agentFor(person(input.for), input.space)), {
                  agent: "north",
                  thread: "t",
                }),
              ).sort(),
          }),
        },
        resources: {
          shared: { thread: {}, message: {} },
          provider: { script: { adapter: "script" } },
          agents: {
            north: { instructions: "Lead.", model: "fake/echo", default: true },
            runner: { instructions: "Run.", model: "script/runner" },
          },
          mcpClient: { url: "https://app.pairz.test", key: "a-test-key", loopback: true },
        },
        adapters: { llm: { script } },
      }),
    ],
  });
  if (roles) {
    await rt.call("org.join", { person: "ana", role: "owner" });
    await rt.call("org.join", { person: "bob" });
    await rt.call("org.join", { person: "gus", role: "guest" });
  }
  const { space: launch } = await rt.call<{ space: string }>("space.create", { name: "Launch" }, {
    actor: ana,
  });
  // Trusted code seats people (a person would invite them).
  for (const who of ["bob", "gus"]) {
    await rt.call("member.set", {
      space: launch,
      member: { kind: "person", id: who },
      role: "editor",
    });
  }
  return { rt, reached, launch };
}

const offered = (rt: Rt, space: string, who: string) =>
  rt.call<string[]>("probe.tools", { space, for: who });
const code = (work: Promise<unknown>) =>
  work.then(() => "none", (e) => (e as { code?: string }).code ?? String(e));
/** A request from outside, as `who`, to the REST API. */
const outside = (rt: Rt, who: Actor, path: string, init: RequestInit = {}) =>
  rt.fetch(
    new Request(`http://localhost/api/${path}`, {
      ...init,
      headers: { [TEST_ACTOR]: JSON.stringify(who), "content-type": "application/json" },
    }),
  );
const use = (rt: Rt, connection: string, tool: string, actor: Actor) =>
  rt.call<string>("mcp.use", { connection, tool }, { actor });

for (const [kind, store] of Object.entries(stores)) {
  test(`${kind}: a space's server waits for the org's yes, and nothing reaches it until someone connects`, async () => {
    const { rt, reached, launch } = await setup(store);
    try {
      assertEquals(await rt.call("mcp.policy", {}, { actor: bob }), { spaces: "approval" });
      const asked = await rt.call<McpPending>("mcp.connect", {
        url: NOWHERE,
        name: "notes",
        space: launch,
      }, { actor: bob });
      assertEquals(asked.status, "pending");
      // A private address is refused at once, without waiting, and without a lookup.
      for (const url of ["https://10.0.0.8/mcp", "https://metadata.google.internal/mcp"]) {
        assertEquals(
          await code(
            rt.call("mcp.connect", { url, name: "inside", space: launch }, { actor: bob }),
          ),
          "forbidden",
        );
      }
      // Waiting: not offered, not even as one to connect.
      assertEquals(await offered(rt, launch, "bob"), []);
      // Only who runs the org sees what waits, and answers.
      assertEquals(await code(rt.call("mcp.pending", {}, { actor: bob })), "forbidden");
      assertEquals(
        await code(rt.call("mcp.approve", { server: asked.server, yes: true }, { actor: bob })),
        "forbidden",
      );
      const waiting = await rt.call<{ server: string; url: string }[]>("mcp.pending", {}, {
        actor: ana,
      });
      assertEquals(waiting.map((w) => [w.server, w.url]), [[asked.server, NOWHERE]]);
      await rt.call("mcp.approve", { server: asked.server, yes: false }, { actor: ana });
      assertEquals(await rt.call("mcp.pending", {}, { actor: ana }), []);

      // Asked again, at a reachable address; approved with one tool of two.
      const again = await rt.call<McpPending>("mcp.connect", {
        url: SERVER,
        name: "notes",
        space: launch,
      }, { actor: bob });
      assertEquals(again.status, "pending");
      await rt.call("mcp.approve", { server: again.server, yes: true, tools: ["whoami"] }, {
        actor: ana,
      });
      assertEquals(reached, []);
      // Approved, not connected: one tool says where to connect it, for anyone in the space.
      assertEquals(await offered(rt, launch, "bob"), [LIST]);
      assertEquals(await offered(rt, launch, "gus"), [LIST]);
      const connected = await rt.call<McpConnected>("mcp.connect", {
        server: again.server,
        token: "bobs-token",
      }, { actor: bob });
      assertEquals(connected.status, "connected");
      assert(reached.length > 0 && !reached.some((r) => r.url !== SERVER));
      // The entry's limit: only what it allows is offered, or called.
      assertEquals(await offered(rt, launch, "bob"), ["notes_whoami"]);
      assertEquals(
        await use(rt, connected.connection, "whoami", agentFor(bob, launch)),
        "ran whoami",
      );
      assertEquals(await code(use(rt, connected.connection, "wipe", bob)), "not_found");
      // A person narrows it further; never wider.
      await rt.call("mcp.set", { connection: connected.connection, toolsOff: ["whoami"] }, {
        actor: bob,
      });
      assertEquals(await offered(rt, launch, "bob"), []);
      assertEquals(
        await code(use(rt, connected.connection, "whoami", agentFor(bob, launch))),
        "not_found",
      );
      await rt.call("mcp.set", { connection: connected.connection, toolsOff: [] }, { actor: bob });
      // Gus's turn never borrows Bob's sign-in.
      assertEquals(await offered(rt, launch, "gus"), [LIST]);
      assertEquals(
        await code(use(rt, connected.connection, "whoami", agentFor(gus, launch))),
        "not_found",
      );

      // A changed address waits again: nothing reaches it, and the old one's tools go.
      const before = reached.length;
      const moved = await rt.call<McpPending>("mcp.connect", {
        url: MOVED,
        name: "notes",
        space: launch,
      }, { actor: bob });
      assertEquals([moved.status, reached.length], ["pending", before]);
      assert(!reached.some((r) => r.url === MOVED));
      assertEquals(await offered(rt, launch, "bob"), []);
      // Who runs the org adds a space's without waiting.
      const own = await rt.call<McpConnected>("mcp.connect", {
        url: SERVER,
        name: "docs",
        space: launch,
        token: "anas-token",
      }, { actor: ana });
      assertEquals(own.status, "connected");
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: an org's server: each member connects their own, in every space; never a guest's`, async () => {
    const { rt, reached, launch } = await setup(store);
    try {
      const entry = { url: SERVER, name: "org", space: "*", tools: ["*"] };
      assertEquals(await code(rt.call("mcp.add", entry, { actor: bob })), "forbidden");
      const { server: org } = await rt.call<{ server: string }>("mcp.add", entry, { actor: ana });
      // Added, holding no sign-in: nothing reached.
      assertEquals(reached, []);
      const { space: bobs } = await rt.call<{ space: string }>("space.personal", {}, {
        actor: bob,
      });
      assertEquals(await offered(rt, launch, "bob"), [LIST]);
      assertEquals(await offered(rt, bobs, "bob"), [LIST]);
      // A guest: not offered, not seen, can't connect it.
      assertEquals(await offered(rt, launch, "gus"), []);
      const seen = await rt.call<{ server: string }[]>("mcp.servers", {}, { actor: gus });
      assert(!seen.some((s) => s.server === org));
      assertEquals(
        await code(rt.call("mcp.connect", { server: org }, { actor: gus })),
        "not_found",
      );
      // Not shared: each connects their own.
      assertEquals(
        await code(rt.call("mcp.connect", { server: org, shared: true }, { actor: ana })),
        "forbidden",
      );
      const bobsOrg = await rt.call<McpConnected>("mcp.connect", {
        server: org,
        token: "bobs-token",
      }, { actor: bob });
      assertEquals(await offered(rt, launch, "bob"), ["org_whoami", "org_wipe"]);
      assertEquals(await offered(rt, bobs, "bob"), ["org_whoami", "org_wipe"]);
      reached.length = 0;
      assertEquals(
        await use(rt, bobsOrg.connection, "whoami", agentFor(bob, launch)),
        "ran whoami",
      );
      assert(reached.length > 0 && !reached.some((r) => r.auth !== "Bearer bobs-token"));
      // Ana, who added it, hasn't connected it: her turns don't get Bob's.
      assertEquals(await offered(rt, launch, "ana"), [LIST]);
      assertEquals(
        await code(use(rt, bobsOrg.connection, "whoami", agentFor(ana, launch))),
        "not_found",
      );
      // The org narrows it: what it leaves out is no tool, for anyone.
      await rt.call("mcp.add", { ...entry, tools: ["whoami"] }, { actor: ana });
      assertEquals(await offered(rt, launch, "bob"), ["org_whoami"]);
      assertEquals(await code(use(rt, bobsOrg.connection, "wipe", bob)), "not_found");
      // Removed: so are the connections to it.
      await rt.call("mcp.remove", { server: org }, { actor: ana });
      assertEquals(await offered(rt, launch, "bob"), []);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: off takes away a space's servers, connected and shared too, and leaves the org's`, async () => {
    const { rt, launch } = await setup(store);
    try {
      assertEquals(
        await code(rt.call("mcp.policy", { spaces: "allowed" }, { actor: bob })),
        "forbidden",
      );
      await rt.call("mcp.policy", { spaces: "allowed" }, { actor: ana });
      // Allowed: a member connects without waiting.
      const notes = await rt.call<McpConnected>("mcp.connect", {
        url: SERVER,
        name: "notes",
        space: launch,
        token: "bobs-token",
      }, { actor: bob });
      assertEquals(notes.status, "connected");
      // A service account: its space's managers only, and then anyone's in the space.
      assertEquals(
        await code(
          rt.call("mcp.set", { connection: notes.connection, shared: true }, { actor: bob }),
        ),
        "forbidden",
      );
      await rt.call("mcp.connect", {
        url: SERVER,
        name: "svc",
        space: launch,
        token: "service-token",
        shared: true,
      }, { actor: ana });
      const org = await rt.call<{ server: string }>("mcp.add", {
        url: SERVER,
        name: "org",
        space: "*",
        tools: ["*"],
      }, { actor: ana });
      await rt.call("mcp.connect", { server: org.server, token: "t" }, { actor: bob });
      assertEquals(await offered(rt, launch, "bob"), [
        "notes_whoami",
        "notes_wipe",
        "org_whoami",
        "org_wipe",
        "svc_whoami",
        "svc_wipe",
      ]);
      await rt.call("mcp.policy", { spaces: "off" }, { actor: ana });
      assertEquals(await offered(rt, launch, "bob"), ["org_whoami", "org_wipe"]);
      assertEquals(await code(use(rt, notes.connection, "whoami", bob)), "not_found");
      for (const actor of [bob, ana]) {
        assertEquals(
          await code(
            rt.call("mcp.connect", { url: SERVER, name: "more", space: launch }, { actor }),
          ),
          "forbidden",
        );
      }
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: connections from before the catalog work on, and wait for the org's yes or no`, async () => {
    const { rt, launch } = await setup(store);
    try {
      await rt.call("mcp.policy", { spaces: "allowed" }, { actor: ana });
      const made: string[] = [];
      for (const name of ["old", "older"]) {
        const { connection } = await rt.call<McpConnected>("mcp.connect", {
          url: SERVER,
          name,
          space: launch,
          token: "bobs-token",
        }, { actor: bob });
        await rt.call("probe.uncatalog", { connection });
        made.push(connection);
      }
      const [old, older] = made;
      await rt.call("mcp.policy", { spaces: "approval" }, { actor: ana });
      // Not cut off by approval: they work as they did.
      assertEquals(await offered(rt, launch, "bob"), [
        "old_whoami",
        "old_wipe",
        "older_whoami",
        "older_wipe",
      ]);
      // Seen by who runs the org, as existing.
      const waiting = await rt.call<{ connection?: string; status: string }[]>("mcp.pending", {}, {
        actor: ana,
      });
      assertEquals(
        waiting.map((w) => `${w.connection} ${w.status}`).sort(),
        [`${old} existing`, `${older} existing`].sort(),
      );
      assertEquals(
        await code(rt.call("mcp.approve", { connection: old, yes: true }, { actor: bob })),
        "forbidden",
      );
      // Yes: into the catalog, with the tools it may offer. No: gone.
      await rt.call("mcp.approve", { connection: old, yes: true, tools: ["whoami"] }, {
        actor: ana,
      });
      await rt.call("mcp.approve", { connection: older, yes: false }, { actor: ana });
      assertEquals(await rt.call("mcp.pending", {}, { actor: ana }), []);
      assertEquals(await offered(rt, launch, "bob"), ["old_whoami"]);
      assertEquals(await code(use(rt, older, "whoami", bob)), "not_found");
      const seen = await rt.call<{ name: string; connected: boolean }[]>("mcp.servers", {}, {
        actor: bob,
      });
      assertEquals(seen.map((s) => `${s.name} ${s.connected}`), ["old true"]);
      // Off: theirs go too.
      await rt.call("mcp.policy", { spaces: "off" }, { actor: ana });
      assertEquals(await offered(rt, launch, "bob"), []);
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: the catalog and its policy are never written, or read, from outside`, async () => {
    const { rt, launch } = await setup(store);
    try {
      await rt.call("mcp.add", { url: SERVER, name: "org", space: "*", tools: ["*"] }, {
        actor: ana,
      });
      const bodies: [string, Record<string, unknown>][] = [
        ["mcpPolicy", { _id: "org", spaces: "allowed" }],
        ["mcpServer", {
          in: launch,
          name: "x",
          url: SERVER,
          status: "approved",
          tools: ["*"],
          by: "ana",
        }],
      ];
      for (const [collection, body] of bodies) {
        // Not even the org's owner.
        const wrote = await outside(rt, ana, `collections/${collection}`, {
          method: "POST",
          body: JSON.stringify(body),
        });
        assertEquals(wrote.status, 403, `${collection}: ${await wrote.text()}`);
        const read = await outside(rt, ana, `collections/${collection}`);
        const listed = read.ok ? await read.json() as unknown[] : [];
        console.log(`${collection} read from outside:`, read.status, listed.length);
        assert(read.status < 500 && listed.length === 0, collection);
      }
      assertEquals(await rt.call("mcp.policy", {}, { actor: ana }), { spaces: "approval" });
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: approval waits only where someone can give it: without org roles, a server connects`, async () => {
    for (const roles of [false, true]) {
      const { rt, reached, launch } = await setup(store, { roles });
      try {
        const policy = roles ? "approval" : "allowed";
        assertEquals(await rt.call("mcp.policy", {}, { actor: bob }), { spaces: policy });
        const done = await rt.call<McpConnected | McpPending>("mcp.connect", {
          url: SERVER,
          name: "notes",
          space: launch,
        }, { actor: bob });
        assertEquals(done.status, roles ? "pending" : "connected");
        assertEquals(reached.length > 0, !roles);
      } finally {
        await rt.close();
      }
    }
  });

  test(`${kind}: tools a server lists past the limit, or unusable, are counted and said`, async () => {
    const { rt, launch } = await setup(store, { roles: false });
    try {
      const done = await rt.call<McpConnected>("mcp.connect", {
        url: BIG,
        name: "big",
        space: launch,
      }, { actor: bob });
      // 71 listed: the broken one skipped, 64 kept, the last 6 past the limit.
      assertEquals(done.tools?.length, 64);
      assertEquals(done.notLoaded, { limit: 6, unusable: 1 });
      const tools = await offered(rt, launch, "bob");
      assertEquals(tools.filter((t) => t.startsWith("big_")).length, 64);
      assert(tools.includes(NOT_LOADED));
      const said = await rt.call<string>("probe.describe", {
        space: launch,
        for: "bob",
        tool: NOT_LOADED,
      });
      assert(said.includes("big, 7 tools not loaded"), said);
      assert(said.includes("6 past the most") && said.includes("1 unusable"), said);
      // A server with all its tools loaded says nothing of the kind.
      const small = await rt.call<McpConnected>("mcp.connect", {
        url: SERVER,
        name: "notes",
        space: launch,
      }, { actor: bob });
      assertEquals(small.notLoaded, undefined);
      await rt.call("mcp.disconnect", { connection: done.connection }, { actor: bob });
      assert(!(await offered(rt, launch, "bob")).includes(NOT_LOADED));
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: a routine's turn calls with its owner's sign-in, never another's`, async () => {
    const { rt, reached, launch } = await setup(store);
    try {
      const entry = { url: SERVER, name: "org", space: "*", tools: ["*"] };
      const { server } = await rt.call<{ server: string }>("mcp.add", entry, { actor: ana });
      for (const [who, token] of [[ana, "anas-token"], [bob, "bobs-token"]] as const) {
        await rt.call("mcp.connect", { server, token }, { actor: who });
      }
      await rt.call("member.set", {
        space: launch,
        member: { kind: "agent", id: "runner" },
        role: "editor",
      });
      for (const [who, token] of [[bob, "bobs-token"], [ana, "anas-token"]] as const) {
        const { routine } = await rt.call<{ routine: string }>("routine.create", {
          in: launch,
          agent: "runner",
          text: "Who am I there?",
          schedule: { kind: "daily", time: "09:00" },
        }, { actor: who });
        reached.length = 0;
        const ran = await rt.call<{ outcome: string }>("routine.run", { routine }, {
          actor: who,
        });
        await rt.idle();
        assertEquals(ran.outcome, "sent");
        // It called the server, and only ever as its owner.
        assert(reached.length > 0);
        assertEquals([...new Set(reached.map((r) => r.auth))], [`Bearer ${token}`]);
      }
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: an entry's client is the one signed in with, even where the server would register (DCR) or read (CIMD) its own`, async () => {
    const { rt, reached } = await setup(store);
    try {
      for (const [how, url] of Object.entries(SIGNIN)) {
        const { server } = await rt.call<{ server: string }>("mcp.add", {
          url,
          name: `corp-${how}`,
          space: "*",
          tools: ["*"],
          clientId: "the-orgs-app",
          clientSecret: "the-orgs-secret",
        }, { actor: ana });
        const started = await rt.call<McpConnected>("mcp.connect", { server }, { actor: bob });
        assertEquals([how, started.status, started.registration], [how, "signing_in", "typed"]);
        assertEquals(
          new URL(started.authorize!).searchParams.get("client_id"),
          "the-orgs-app",
          how,
        );
      }
      assert(!reached.some((r) => r.url.endsWith("/register")), "registered a client");
    } finally {
      await rt.close();
    }
  });
}
