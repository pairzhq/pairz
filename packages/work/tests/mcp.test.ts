/**
 * Workflows' and documents' tools on an MCP server: each has its `tool:<name>` View (what a model
 * outside reads of a call), so a server offering them starts.
 */
import { assertEquals } from "@std/assert";
import { createRuntime, defineFeature } from "pairz";
import { memoryStore } from "pairz/stores/memory";
import { models } from "pairz/features/models";
import { chat } from "pairz/features/chat";
import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
import { mcp } from "pairz/features/mcp";
import { test } from "pairz/testing";
import { documents, workflows } from "../mod.ts";

test("an MCP server offers workflows' and documents' tools", async () => {
  const line = defineFeature({
    name: "line",
    resources: {
      links: { origin: "https://app.example", secret: "a-secret-for-signing-links-0123456789-abc" },
      mcp: {
        roadmap: {
          in: "roadmap",
          tools: { list_workflows: {}, read_workflow: {}, list_documents: {}, read_document: {} },
        },
        // A public server offers only tools that only read: these do.
        open: {
          in: "roadmap",
          public: true,
          tools: { list_workflows: {}, read_workflow: {}, list_documents: {}, read_document: {} },
        },
      },
    },
  });
  const runtime = await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, contacts, mcp, workflows, documents, line],
  });
  try {
    // It started: without a tool's View, the MCP server refuses to (its check).
    assertEquals(Object.keys(runtime.describe().resources.mcp ?? {}), ["roadmap", "open"]);
  } finally {
    await runtime.close();
  }
});
