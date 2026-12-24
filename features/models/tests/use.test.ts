/**
 * Who hears a model's use is waited for, so what it records goes with its job; one failing harms
 * nothing. And before any call, of any port, the org's limits are asked: told what the use will
 * be and whose, never asked for what the app doesn't pay for.
 */
import { assertEquals, assertRejects } from "@std/assert";
import { type Actor, createRuntime, defineAction, defineFeature } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models, { type Embedding, type Transcript } from "../mod.ts";
import { unfunded, used } from "../lib/use.ts";
import { test } from "../../../testing/mod.ts";

const use = { type: "llm", subject: "fake/echo", quantities: { input: 1 } };

test("a use's listeners are waited for, and one that fails leaves the others and the call alone", async () => {
  const heard: string[] = [];
  const quiet = console.error;
  console.error = () => {};
  try {
    await used({
      resources: {
        modelUse: {
          slow: {
            used: async () => {
              await new Promise((resolve) => setTimeout(resolve, 20));
              heard.push("slow");
            },
          },
          broken: { used: () => Promise.reject(new Error("no")) },
          quick: { used: () => void heard.push("quick") },
        },
      },
    }, use);
  } finally {
    console.error = quiet;
  }
  assertEquals(heard, ["quick", "slow"]);
});

test("embeddings and transcription ask the org's limits first, from jobs and reads alike", async () => {
  const asked: { type: string; subject: string; tags: Record<string, string> }[] = [];
  let ok = false;
  const embed = { model: "hash/w", input: ["hello"], tags: { purpose: "memory" } };
  const app = defineFeature({
    name: "app",
    resources: {
      spending: { check: "test.check" },
      // A person's own plan: the app doesn't pay for it.
      provider: { plan: { adapter: "fake", catalog: false, tags: { paid: "subscription" } } },
      agents: {},
    },
    actions: {
      "test.embed": defineAction({
        allow: () => true,
        input: { type: "object" },
        run: async (ctx) => void await ctx.call("embeddings.embed", embed),
      }),
      "test.check": defineAction({
        input: { type: "object" },
        record: false,
        run: (_ctx, input) => {
          asked.push(input as typeof asked[number]);
          return ok ? { ok } : { ok, why: "credits", message: "Out of credits." };
        },
      }),
    },
    collections: {
      text: {
        schema: { type: "object", properties: { text: { type: "string" } } },
        queries: {
          vectors: async (_texts, _params, ctx) =>
            (await ctx.call<Embedding>("embeddings.embed", embed)).vectors.length,
        },
      },
    },
  });
  const runtime = await createRuntime({ store: memoryStore(), features: [models, app] });
  const sam: Actor = {
    kind: "agent",
    id: "sam",
    for: { kind: "person", id: "ana" },
    in: "s1",
  };
  const audio = { audio: btoa("abc"), type: "audio/webm" };
  try {
    const refused = await assertRejects(() => runtime.call("embeddings.embed", embed));
    assertEquals([unfunded(refused), (refused as Error).message], ["credits", "Out of credits."]);
    const unheard = await assertRejects(() =>
      runtime.call("transcription.transcribe", { model: "fake/ear", ...audio })
    );
    assertEquals(unfunded(unheard), "credits");
    assertEquals(asked.splice(0), [
      { type: "embeddings", subject: "hash/w", tags: { purpose: "memory" } },
      { type: "transcription", subject: "fake/ear", tags: {} },
    ]);
    // Out of credits, one on a person's plan next in the list goes on.
    const heard = await runtime.call<Transcript>("transcription.transcribe", {
      model: ["fake/ear", "plan/ear"],
      ...audio,
    });
    assertEquals(heard.text, "(A recording, 3 bytes.)");
    // From a read too; and with room, both go.
    await assertRejects(() => runtime.query("text.vectors"), Error, "Out of credits.");
    ok = true;
    assertEquals(await runtime.query("text.vectors"), 1);
    assertEquals((await runtime.call<Embedding>("embeddings.embed", embed)).vectors.length, 1);
    // Tagged as it'll be recorded: whose it is, and where.
    asked.length = 0;
    await runtime.call("test.embed", {}, { actor: sam });
    assertEquals(asked.map((one) => one.tags), [
      { agent: "sam", space: "s1", person: "ana", purpose: "memory" },
    ]);
  } finally {
    await runtime.close();
  }
});
