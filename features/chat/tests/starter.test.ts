/**
 * A space starts with its starter when the server's `chat` settings name one:
 * a shared space made by a person lists "general" at once, a channel its
 * default agent answers in, made once however often it's asked for (a page
 * opening it after changes nothing). A Personal space doesn't, nor does any
 * space when the settings name none.
 */
import { assertEquals } from "@std/assert";
import { type Actor, createRuntime, defineFeature, type Runtime } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { chat, type Thread } from "../mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { test } from "../../../testing/mod.ts";
import { starterOf } from "../lib/threads.ts";

const ana: Actor = { kind: "person", id: "ana" };

const answers: LlmAdapter = {
  async *generate() {
    yield { type: "text", text: "noted" };
  },
};

const app = (starter?: string) =>
  defineFeature({
    name: "app",
    resources: {
      provider: { e: { adapter: "e" } },
      agents: { lead: { instructions: "Help.", model: "e/lead", default: true } },
      ...(starter ? { chat: { channels: true, starter } } : {}),
    },
    adapters: { llm: { e: answers } },
  });

const probe = defineFeature({
  name: "probe",
  views: {
    thread: (
      filter: Record<string, unknown> | undefined,
      ctx: { db: { collection(n: string): { find(f: unknown): { value?: unknown } } } },
    ) => ctx.db.collection("thread").find(filter ?? {}).value ?? [],
  },
});

/** The threads in a space, as Ana reads them on a page, once nothing's left to run. */
async function threadsIn(runtime: Runtime, space: string): Promise<Thread[]> {
  await runtime.idle();
  const seen = runtime.observe<Thread[]>("thread", { in: space }, { actor: ana });
  const output = await seen.ready;
  seen.close();
  return output.status === "ready" ? output.value : [];
}

test("a shared space starts with its starter, made once", async () => {
  const runtime = await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, probe, app("general")],
  });
  try {
    const { space } = await runtime.call<{ space: string }>("space.create", { name: "Launch" }, {
      actor: ana,
    });
    const [made, ...more] = await threadsIn(runtime, space);
    assertEquals(more, []);
    assertEquals(
      [made?._id, made?.title, made?.channel, made?.starter, made?.agents],
      [starterOf(space), "general", true, true, ["lead"]],
    );
    // A page opening it after finds the same one.
    const opened = await runtime.call<{ thread: string }>("chat.open", {
      in: space,
      title: "general",
      channel: true,
      starter: true,
    }, { actor: ana });
    assertEquals(opened.thread, starterOf(space));
    assertEquals((await threadsIn(runtime, space)).length, 1);
  } finally {
    await runtime.close();
  }
});

test("until someone writes in it, a starter is with who answers the space's new chats", async () => {
  const scout = defineFeature({
    name: "scout",
    resources: { agents: { scout: { instructions: "Look.", model: "e/scout" } } },
  });
  const runtime = await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, probe, app("general"), scout],
  });
  try {
    const { space } = await runtime.call<{ space: string }>("space.create", { name: "Launch" }, {
      actor: ana,
    });
    const answering = async (agent: string) => {
      await runtime.call("space.agent", { space, agent }, { actor: ana });
      return (await threadsIn(runtime, space))[0].agents;
    };
    await threadsIn(runtime, space);
    await runtime.call("member.set", {
      space,
      member: { kind: "agent", id: "scout" },
      role: "editor",
    }, { actor: ana });
    assertEquals(await answering("scout"), ["scout"]);
    await runtime.call("chat.send", { thread: starterOf(space), text: "Hi" }, { actor: ana });
    await runtime.idle();
    // Now it's a conversation, with whom it was with.
    assertEquals(await answering("lead"), ["scout"]);
  } finally {
    await runtime.close();
  }
});

test("no starter for a Personal space, nor where the settings name none", async () => {
  const named = await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, probe, app("general")],
  });
  try {
    const { space } = await named.call<{ space: string }>("space.personal", {}, { actor: ana });
    assertEquals(await threadsIn(named, space), []);
  } finally {
    await named.close();
  }
  const none = await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, probe, app()],
  });
  try {
    const { space } = await none.call<{ space: string }>("space.create", { name: "Launch" }, {
      actor: ana,
    });
    assertEquals(await threadsIn(none, space), []);
  } finally {
    await none.close();
  }
});
