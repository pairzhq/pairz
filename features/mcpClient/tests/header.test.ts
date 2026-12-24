/**
 * The header a key goes in, for servers that don't take it as a bearer
 * token: the entry says which and how it's written, the key is each person's,
 * sealed with their connection, and neither a header the protocol uses nor a
 * key that can't be one gets anywhere, or is repeated.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { type Actor, createRuntime, defineFeature } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { test } from "../../../testing/mod.ts";
import models from "../../models/mod.ts";
import { chat } from "../../chat/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { accounts } from "../../accounts/mod.ts";
import { webTools } from "../../webTools/mod.ts";
import { mcpClient, type McpConnected } from "../mod.ts";
import { headerSaid } from "../lib/header.ts";
import { plainMcp } from "./fixtures/plainMcp.ts";

const ana: Actor = { kind: "person", id: "ana" };
const URL_ = "http://localhost:9561/mcp";

test("a key goes in the header its server names, as it writes it, and nowhere else", async () => {
  const plain = plainMcp();
  const seen: Record<string, string | null>[] = [];
  const store = memoryStore();
  const rt = await createRuntime({
    store,
    fetch: ((input: string, init?: RequestInit) => {
      const request = new Request(input, init);
      seen.push({
        authorization: request.headers.get("authorization"),
        key: request.headers.get("x-api-key"),
      });
      // It lets in whoever brings the key where it wants it.
      return request.headers.get("x-api-key") === "Token s3cret"
        ? plain.handle(request)
        : Promise.resolve(new Response(null, { status: 401 }));
    }) as typeof fetch,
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
        resources: {
          shared: { thread: {}, message: {} },
          agents: { north: { instructions: "Lead.", model: "fake/echo", default: true } },
          mcpClient: { url: "https://app.pairz.test", key: "a-test-key", loopback: true },
        },
      }),
    ],
  });
  try {
    await rt.call("org.join", { person: "ana", role: "owner" });
    const { space } = await rt.call<{ space: string }>("space.create", { name: "Launch" }, {
      actor: ana,
    });
    const add = (more: Record<string, unknown> = {}) =>
      rt.call<{ server: string }>("mcp.add", {
        url: URL_,
        name: "search",
        space,
        tools: ["echo"],
        ...more,
      }, { actor: ana });
    const connect = (server: string, token: string) =>
      rt.call<McpConnected>("mcp.connect", { server, token }, { actor: ana });
    const { server } = await add({ header: { name: "X-API-Key", format: "Token {key}" } });
    const connected = await connect(server, " s3cret\n");
    assertEquals(connected.status, "connected");
    assert(seen.every((one) => one.authorization === null), "it's sent once, in its own header");
    assertEquals(seen.at(-1)!.key, "Token s3cret");
    await rt.call("mcp.refresh", { connection: connected.connection }, { actor: ana });
    assertEquals(seen.at(-1), { authorization: null, key: "Token s3cret" });

    // Asked for again with no word of it, it's as it was; the list says it takes a key, not which.
    const here = async () =>
      (await rt.call<{ integrations: { header?: unknown; state: string }[] }>("mcp.here", {
        space,
      }, { actor: ana })).integrations[0];
    await add({ tools: ["echo", "add"] });
    assertEquals((await here()).header, { name: "X-API-Key", format: "Token {key}" });
    assertEquals((await here()).state, "ready");
    // In another header, the keys there were are for the old one.
    await add({ header: { name: "X-Token" } });
    assertEquals((await here()).state, "needs_you");

    // A key that can't be one isn't said back, nor kept.
    const refused = await connect(server, "s3cret\r\nHost: evil").then(() => "", (e) => e.message);
    assertStringIncludes(refused, "copy it again");
    assert(!refused.includes("s3cret"));
    const kept = JSON.stringify([
      await store.find("mcpServer", {}),
      await store.find("mcpConnection", {}),
      await store.events(0),
    ]);
    assert(!kept.includes("s3cret"), "sealed, and never on the record");
  } finally {
    await rt.close();
  }
});

test("a header the protocol uses, or a format with no place for the key, is refused", () => {
  const refused = (header: { name: string; format?: string }) => {
    try {
      headerSaid(header);
      return false;
    } catch {
      return true;
    }
  };
  for (const name of ["Host", "content-type", "Mcp-Session-Id", "Cookie", "X Key", "X\r\nY", ""]) {
    assert(refused({ name }), name);
  }
  for (const format of ["Bearer", "{key} {key}", "a\n{key}", " {key}"]) {
    assert(refused({ name: "X-Key", format }), format);
  }
  assertEquals(headerSaid({ name: "Authorization", format: "Bearer {key}" }), {
    name: "Authorization",
    format: "Bearer {key}",
  });
  assertEquals(headerSaid({ name: "X-Key", format: "{key}" }), { name: "X-Key" });
});
