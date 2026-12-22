/**
 * Renewing a sign-in (lib/session.ts), against a stand-in OAuth MCP server
 * that the runtime's fetch answers: an access token about to run out is
 * renewed with the refresh token, without asking anyone; when renewing can't
 * work (the server ended the sign-in, or there was never a refresh token),
 * the connection says it needs reconnecting, and why.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models from "../../models/mod.ts";
import { chat } from "../../chat/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { accounts } from "../../accounts/mod.ts";
import { webTools } from "../../webTools/mod.ts";
import { test } from "../../../testing/mod.ts";
import { mcpClient, type McpConnected } from "../mod.ts";

const ana: Actor = { kind: "person", id: "ana" };
const ORIGIN = "http://localhost:9561";
const MCP = `${ORIGIN}/mcp`;

/**
 * The server: its access tokens last 30 s (inside the app's minute of
 * margin, so each use renews one); `refresh: false` gives no refresh token;
 * `revoked` refuses the refresh token it gave. `grants` notes each token request.
 */
function authServer() {
  const state = { refresh: true, revoked: false, issued: 0, valid: new Set<string>() };
  const grants: string[] = [];
  const issue = () => {
    const access = `access-${++state.issued}`;
    state.valid.add(access);
    return {
      access_token: access,
      token_type: "Bearer",
      expires_in: 30,
      ...(state.refresh ? { refresh_token: "refresh-1" } : {}),
    };
  };
  const fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    if (url.pathname === "/.well-known/oauth-protected-resource") {
      return Response.json({ resource: MCP, authorization_servers: [ORIGIN] });
    }
    if (url.pathname === "/.well-known/oauth-authorization-server") {
      return Response.json({
        issuer: ORIGIN,
        authorization_endpoint: `${ORIGIN}/authorize`,
        token_endpoint: `${ORIGIN}/token`,
        registration_endpoint: `${ORIGIN}/register`,
        code_challenge_methods_supported: ["S256"],
      });
    }
    if (url.pathname === "/register") {
      return Response.json({ client_id: "registered" }, { status: 201 });
    }
    if (url.pathname === "/token") {
      const form = new URLSearchParams(String(init.body));
      const grant = form.get("grant_type")!;
      grants.push(grant);
      if (
        grant === "refresh_token" && (state.revoked || form.get("refresh_token") !== "refresh-1")
      ) {
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      }
      return Response.json(issue());
    }
    if (url.href !== MCP) return new Response(null, { status: 404 });
    const auth = new Headers(init.headers).get("authorization")?.replace(/^Bearer /, "");
    if (!auth || !state.valid.has(auth)) {
      return new Response(null, {
        status: 401,
        headers: {
          "www-authenticate":
            `Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource"`,
        },
      });
    }
    const body = JSON.parse(String(init.body ?? "{}"));
    const answer = (result: unknown) => Response.json({ jsonrpc: "2.0", id: body.id, result });
    if (body.method === "server/discover") return answer({ supportedVersions: ["2026-07-28"] });
    if (body.method === "tools/list") {
      return answer({ tools: [{ name: "whoami", inputSchema: { type: "object" } }] });
    }
    if (body.method === "tools/call") {
      return answer({ content: [{ type: "text", text: `ran whoami with ${auth}` }] });
    }
    return Response.json({ jsonrpc: "2.0", id: body.id, error: { code: -32601, message: "no" } });
  }) as typeof globalThis.fetch;
  /** Ends every access token given so far, as a server does when they run out. */
  const expire = () => state.valid.clear();
  return { fetch, state, grants, expire };
}

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  pglite: () => postgresStore({ url: ":memory:" }),
};

async function setup(store: () => Store | Promise<Store>) {
  const server = authServer();
  const rt = await createRuntime({
    store: await store(),
    fetch: server.fetch,
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      accounts,
      webTools,
      mcpClient,
      defineFeature({
        name: "app",
        actions: {
          "probe.connection": defineAction({
            input: { type: "object" },
            run: async (ctx, { connection }: { connection: string }) =>
              await ctx.as().db.collection("mcpConnection").findOne({ _id: connection }),
          }),
        },
        resources: {
          shared: { thread: {}, message: {} },
          agents: { north: { instructions: "Lead.", model: "fake/echo", default: true } },
          mcpClient: { url: "https://app.pairz.test", key: "a-test-key", loopback: true },
        },
      }),
    ],
  });
  /** Connects, and signs in as the person would: the code the server's page would give. */
  const signIn = async (name: string) => {
    const started = await rt.call<McpConnected>("mcp.connect", { url: MCP, name }, { actor: ana });
    assertEquals(started.status, "signing_in");
    const state = new URL(started.authorize!).searchParams.get("state");
    const done = await rt.call<McpConnected>("mcp.callback", { state, code: "good" }, {
      actor: ana,
    });
    assertEquals(done.status, "connected");
    return done.connection;
  };
  const use = (connection: string) =>
    rt.call<string>("mcp.use", { connection, tool: "whoami" }, { actor: ana });
  const doc = (connection: string) =>
    rt.call<Record<string, unknown>>("probe.connection", { connection });
  return { rt, server, signIn, use, doc };
}

const code = (work: Promise<unknown>) =>
  work.then(() => "none", (e) => (e as { code?: string }).code ?? String(e));

for (const [kind, store] of Object.entries(stores)) {
  test(`${kind}: a sign-in about to run out renews by itself, and one the server ended says so`, async () => {
    const { rt, server, signIn, use, doc } = await setup(store);
    try {
      const connection = await signIn("notes");
      const given = server.state.issued;
      const renewed = () => server.grants.filter((g) => g === "refresh_token").length;
      const before = renewed();
      // Runs out within the app's margin: renewed before the call, nobody asked.
      assertEquals(await use(connection), `ran whoami with access-${given + 1}`);
      assertEquals(renewed(), before + 1);
      // The server drops it early: refused, renewed once, and the call goes through.
      server.expire();
      assertStringIncludes(await use(connection), "ran whoami with access-");
      assertEquals((await doc(connection)).status, "connected");
      // The server ends the sign-in itself: renewing can't work, and the connection says why.
      server.state.revoked = true;
      server.expire();
      assertEquals(await code(use(connection)), "mcp_signin");
      const lost = await doc(connection);
      assertEquals([lost.status, lost.reason], ["needs_reconnect", "revoked"]);
      assertEquals(lost.problem, "notes ended this sign-in. Sign in again to keep using it.");
      // Signing in again clears it.
      server.state.revoked = false;
      const again = await rt.call<McpConnected>("mcp.authorize", { connection }, { actor: ana });
      const state = new URL(again.authorize!).searchParams.get("state");
      await rt.call("mcp.callback", { state, code: "good" }, { actor: ana });
      const back = await doc(connection);
      assertEquals([back.status, back.reason, back.problem], ["connected", undefined, undefined]);
      assertStringIncludes(await use(connection), "ran whoami with access-");
    } finally {
      await rt.close();
    }
  });

  test(`${kind}: a sign-in without a refresh token needs reconnecting once it runs out, and says so`, async () => {
    const { rt, server, signIn, use, doc } = await setup(store);
    try {
      server.state.refresh = false;
      const connection = await signIn("notes");
      assert((await use(connection)).startsWith("ran whoami with access-"));
      server.expire();
      assertEquals(await code(use(connection)), "mcp_signin");
      const lost = await doc(connection);
      assertEquals([lost.status, lost.reason], ["needs_reconnect", "expired_no_refresh"]);
      assertStringIncludes(String(lost.problem), "can't renew itself");
      assertEquals(server.grants.filter((g) => g === "refresh_token"), []);
    } finally {
      await rt.close();
    }
  });
}
