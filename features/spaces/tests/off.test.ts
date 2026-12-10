/**
 * Settings change resources, never the feature list: a feature missing a setting it needs starts
 * with that part off, says so once at start, and offers nothing until it's set. Google sign-in
 * without a client id, email sign-in without the links, MCP's servers and web sites without the
 * links, memory extraction without its model.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import { createRuntime, defineFeature } from "../../../runtime/mod.ts";
import { describe } from "../../../runtime/describe.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models from "../../models/mod.ts";
import { chat, tool } from "../../chat/mod.ts";
import { memory } from "../../memory/mod.ts";
import { memoryExtraction } from "../../memory-extraction/mod.ts";
import { mcp } from "../../mcp/mod.ts";
import { webLines } from "../../web-lines/mod.ts";
import { spaces } from "../mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { email } from "../../email/mod.ts";
import { emailSignIn } from "../../email-sign-in/mod.ts";
import { googleSignIn } from "../../google-sign-in/mod.ts";
import { test } from "../../../testing/mod.ts";

test("each feature missing a setting starts with that part off, and says so once", async () => {
  const warned: string[] = [];
  const runtime = await createRuntime({
    store: memoryStore(),
    warn: (message) => void warned.push(message),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      email,
      emailSignIn,
      googleSignIn,
      memory,
      memoryExtraction,
      mcp,
      webLines,
      defineFeature({
        name: "app",
        resources: {
          tools: { hello: tool({ description: "Says hello", run: () => "hello" }) },
          mcp: { roadmap: { in: "roadmap", tools: { hello: {} } } },
          web: { site: { in: "visitors" } },
        },
        views: { "tool:hello": (call: { output: string }) => call.output },
      }),
    ],
  });
  try {
    const off = [
      "email",
      "google-sign-in",
      "email-sign-in",
      "memory-extraction",
      "mcp",
      "web-lines",
    ];
    for (const feature of off) {
      assertEquals(warned.filter((w) => w.startsWith(`${feature}: `)).length, 1, feature);
    }
    assert(warned.some((w) => w.startsWith("email-sign-in: off until the links resource")));
    // Nothing of theirs answers: the sign-in page offers neither, no MCP server is served, and no
    // web site lets a visitor in.
    for (const path of ["/google", "/signin/email"]) {
      const answer = await runtime.fetch(new Request(`http://localhost${path}`));
      assertEquals(answer.status, 404, path);
    }
    const served = await runtime.fetch(
      new Request("http://localhost/mcp/roadmap", { method: "POST", body: "{}" }),
    );
    assertEquals(served.status, 404);
    const arrived = await runtime.fetch(
      new Request("http://localhost/web/site", { method: "POST", body: "{}" }),
    );
    assertEquals(arrived.status, 404);
    await arrived.body?.cancel();
    // Described with a site and no links, it says what turns its sites on.
    const site = { ...webLines, resources: { ...webLines.resources, web: { site: { in: "v" } } } };
    assertEquals(
      (await describe(site)).check?.off,
      "its sites are off until the links resource ({ origin, secret }) is set: " +
        "visitors' cookies are signed with its secret",
    );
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
