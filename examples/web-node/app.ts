/**
 * The app: its features and their resources, plain objects. An assistant in
 * every new space, conversations in spaces (each person's Personal space, and
 * the shared ones they join), agents people make (team), and what agents
 * remember (memory). Without `OPENAI_API_KEY`, it runs offline: the fake model
 * echoes, and hash embeddings match words.
 */
import process from "node:process";
import { defineFeature, type Features } from "../../runtime/mod.ts";
import { models } from "../../features/models/mod.ts";
import { chat, tool } from "../../features/chat/mod.ts";
import { history } from "../../features/history/mod.ts";
import { memory } from "../../features/memory/mod.ts";
import { team } from "@pairz/team";
import { spaces } from "../../features/spaces/mod.ts";
import { identity } from "../../features/identity/mod.ts";
import { contacts } from "../../features/contacts/mod.ts";

const apiKey = process.env.OPENAI_API_KEY;

const app = defineFeature({
  name: "web-node",
  resources: {
    provider: apiKey ? { openai: { apiKey } } : {},
    model: {
      main: apiKey ? { model: "openai/gpt-5.4-mini", effort: "low" } : "fake/echo",
      cheap: apiKey ? { model: "openai/gpt-5.4-mini", effort: "low" } : "fake/echo",
      transcribe: apiKey ? "openai/gpt-4o-mini-transcribe" : "fake/echo",
    },
    history: { summarizer: "cheap" },
    memory: {
      embedder: apiKey ? { model: "openai/text-embedding-3-small", dimensions: 512 } : "hash/words",
    },
    agents: {
      assistant: {
        default: true,
        instructions: "You are a concise, friendly assistant. Use tools when useful.",
        model: "main",
        tools: ["clock"],
      },
    },
    tools: {
      clock: tool({ description: "The current date and time.", run: () => new Date().toString() }),
    },
  },
});

/** Everything the server runs; the browser loads only the front ends (browser.tsx). */
export const features: Features = [
  models,
  chat,
  history,
  memory,
  spaces,
  identity,
  contacts,
  team,
  app,
];
