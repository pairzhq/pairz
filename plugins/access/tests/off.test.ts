/**
 * Settings change resources, never the plugin list: a plugin missing a setting it needs starts
 * with that part off, says so once at start, and offers nothing until it's set. Google sign-in
 * without a client id, email sign-in without the links, MCP's servers without the links, memory
 * extraction without its model.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import { createRuntime, definePlugin } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models from "../../models/mod.ts";
import { chat, tool } from "../../agents/chat/mod.ts";
import { memory, memoryExtraction } from "../../agents/memory/mod.ts";
import { mcp } from "../../interfaces/mcp/mod.ts";
import { access, email, emailSignIn } from "../mod.ts";
import { googleSignIn } from "../google/mod.ts";
import { test } from "../../../testing/mod.ts";

test("each plugin missing a setting starts with that part off, and says so once", async () => {
  const warned: string[] = [];
  const runtime = await createRuntime({
    store: memoryStore(),
    warn: (message) => void warned.push(message),
    plugins: [
      models,
      chat,
      ...access,
      email,
      emailSignIn,
      googleSignIn,
      memory,
      memoryExtraction,
      mcp,
      definePlugin({
        name: "app",
        resources: {
          tools: { hello: tool({ description: "Says hello", run: () => "hello" }) },
          mcp: { roadmap: { in: "roadmap", tools: { hello: {} } } },
        },
        views: { "tool:hello": (call: { output: string }) => call.output },
      }),
    ],
  });
  try {
    for (const plugin of ["email", "google-sign-in", "email-sign-in", "memory-extraction", "mcp"]) {
      assertEquals(warned.filter((w) => w.startsWith(`${plugin}: `)).length, 1, plugin);
    }
    assert(warned.some((w) => w.startsWith("email-sign-in: off until the links resource")));
    // Nothing of theirs answers: the sign-in page offers neither, and no MCP server is served.
    for (const path of ["/google", "/signin/email"]) {
      const answer = await runtime.fetch(new Request(`http://localhost${path}`));
      assertEquals(answer.status, 404, path);
    }
    const served = await runtime.fetch(
      new Request("http://localhost/mcp/roadmap", { method: "POST", body: "{}" }),
    );
    assertEquals(served.status, 404);
    // An email sign-in Action says it's off, to whoever calls it.
    await assertRejects(
      () => runtime.call("email.invite", { email: "bo@example.com" }),
      Error,
      "Email sign-in is off here.",
    );
  } finally {
    await runtime.close();
  }
});
