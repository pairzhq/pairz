/**
 * What needs no server: addresses a person gives that the app won't fetch,
 * the app's own OAuth routes as they're served, and the app's own MCP server
 * (the `mcp` feature) beside the client.
 */
import { assertEquals, assertRejects } from "@std/assert";
import { type Actor, createRuntime, defineFeature } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models from "../../models/mod.ts";
import { chat } from "../../chat/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { accounts } from "../../accounts/mod.ts";
import { webTools } from "../../webTools/mod.ts";
import { test, TEST_ACTOR, testWho } from "../../../testing/mod.ts";
import { said, setup } from "../../mcp/tests/setup.ts";
import { mcpClient } from "../mod.ts";

const ana: Actor = { kind: "person", id: "ana" };

test("private and plain-http addresses are never fetched; the app's OAuth routes answer", async () => {
  const fetched: string[] = [];
  const rt = await createRuntime({
    store: memoryStore(),
    fetch: ((url: string) => {
      fetched.push(String(url));
      return Promise.resolve(new Response("no", { status: 500 }));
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
      testWho,
      defineFeature({
        name: "app",
        resources: {
          shared: { thread: {}, message: {} },
          agents: { north: { instructions: "Lead.", model: "fake/echo", default: true } },
          mcpClient: { url: "https://app.pairz.test", key: "k" },
        },
      }),
    ],
  });
  try {
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    for (
      const url of [
        "http://example.com/mcp",
        "http://localhost:9002/mcp",
        "https://127.0.0.1/mcp",
        "https://169.254.169.254/latest",
        "https://10.0.0.8/mcp",
        "https://[::1]/mcp",
        "https://metadata.google.internal/",
      ]
    ) {
      await assertRejects(
        () => rt.call("mcp.connect", { url, name: "x", space }, { actor: ana }),
        Error,
      );
    }
    assertEquals(fetched, []);
    const document = await rt.fetch(new Request("https://app.pairz.test/oauth/mcp-client.json"));
    const body = await document.json();
    console.log("client metadata:", JSON.stringify(body));
    assertEquals(body.client_id, "https://app.pairz.test/oauth/mcp-client.json");
    const back = await rt.fetch(
      new Request("https://app.pairz.test/mcp-client/callback?state=nope&code=x", {
        headers: { [TEST_ACTOR]: JSON.stringify(ana) },
      }),
    );
    console.log("callback with an unknown state:", back.status, back.headers.get("location"));
    assertEquals([back.status, back.headers.get("location")], [
      302,
      "/space/personal%3Aana?tab=tools&mcp=failed",
    ]);
  } finally {
    await rt.close();
  }
});

test("an app serves MCP and uses outside MCP servers: mcp.call is the server's, mcp.use the client's", async () => {
  await setup(async (s) => {
    const served = await s.call("search", { to: "Rio" }, { session: "conv-1" });
    assertEquals(said(served), "2 trips: Rio 10:30, Rio 14:00");
    await assertRejects(
      () => s.runtime.call("mcp.use", { connection: "none", tool: "whoami" }, { actor: ana }),
      Error,
      "No such connection here",
    );
  }, {
    features: [
      accounts,
      webTools,
      mcpClient,
      defineFeature({
        name: "client",
        resources: { mcpClient: { url: "https://app.pairz.test", key: "k" } },
      }),
    ],
  });
});
