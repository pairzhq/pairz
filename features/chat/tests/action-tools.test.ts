/**
 * A tool can be an Action, by name (`tools: { add_note: { action: "note.add" } }`):
 * the model is offered it with the Action's description and input, without
 * the schema written twice, and calling it calls the Action, as the agent,
 * for its person. One that names no Action stops the runtime from starting.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineAction,
  defineCollection,
  defineFeature,
  failure,
  type Feature,
  people,
  personOf,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models, { type LlmAdapter, type LlmRequest } from "../../models/mod.ts";
import { chat, tool } from "../mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { test } from "../../../testing/mod.ts";

const ana: Actor = { kind: "person", id: "ana" };

const notes = (tools: Record<string, unknown>, moves: unknown[], sent: LlmRequest[]): Feature => {
  const script: LlmAdapter = {
    async *generate(request) {
      sent.push(request);
      const move = moves.shift() ?? "ok";
      if (typeof move === "string") yield { type: "text", text: move };
      else {yield {
          type: "tool_call",
          call: { id: `c${sent.length}`, ...(move as object) } as never,
        };}
    },
  };
  return defineFeature({
    name: "notes",
    collections: {
      note: defineCollection({
        schema: {
          type: "object",
          properties: { text: { type: "string" }, in: { type: "string" } },
        },
      }),
    },
    actions: {
      "note.add": defineAction({
        description: "Adds a note to this space",
        input: {
          type: "object",
          properties: { text: { type: "string" } },
          required: ["text"],
          additionalProperties: false,
        },
        allow: people,
        run: async (ctx, { text }) => {
          const { insertedId } = await ctx.db.collection("note").insertOne({ text, in: ctx.in });
          return { note: insertedId };
        },
      }),
      // Nobody may: an agent calling it is refused by the runtime.
      "note.lock": defineAction({
        description: "Locks the notes",
        allow: () => false,
        run: () => "locked",
      }),
    },
    adapters: { llm: { s: script } },
    resources: {
      shared: { note: {} },
      provider: { s: { adapter: "s", apiKey: "k" } },
      tools,
      agents: {
        helper: {
          instructions: "Keep notes.",
          model: "s/helper",
          default: true,
          tools: ["add_note"],
        },
      },
    },
  });
};

test("a tool that is an Action: offered with its words and input, called as the agent", async () => {
  const sent: LlmRequest[] = [];
  const moves = [{ name: "add_note", input: { text: "milk" } }, "Noted."];
  const store = memoryStore();
  const rt = await createRuntime({
    store,
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      notes({ add_note: { action: "note.add" } }, moves, sent),
    ],
    warn: false,
  });
  try {
    await rt.call("org.join", { person: "ana", role: "owner" });
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    await rt.call("chat.send", { in: space, text: "Note milk." }, { actor: { ...ana, in: space } });
    await rt.idle();
    // Offered with the Action's description and input.
    const offered = sent[0].tools?.find((t) => t.name === "add_note");
    assertEquals(offered?.description, "Adds a note to this space");
    assertEquals((offered?.input as { required: string[] }).required, ["text"]);
    // Called as the agent, for Ana, where her chat is.
    const made = (await store.events(0)).find((e) => e.type === "note.created");
    assertEquals([made?.actor?.kind, personOf(made?.actor)], ["agent", "ana"]);
    assertEquals((made?.data.doc as { text: string; in: string }).in, space);
    assert(sent.length >= 2, "the model was asked again with the tool's result");
  } finally {
    await rt.close();
  }
});

test("a tool's own description speaks for its Action; one that names no Action doesn't start", async () => {
  const sent: LlmRequest[] = [];
  const rt = await createRuntime({
    store: memoryStore(),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      notes({ add_note: { action: "note.add", description: "Writes down what to remember" } }, [
        "ok",
      ], sent),
    ],
    warn: false,
  });
  try {
    await rt.call("org.join", { person: "ana", role: "owner" });
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    await rt.call("chat.send", { in: space, text: "Hi." }, { actor: { ...ana, in: space } });
    await rt.idle();
    const offered = sent[0].tools?.find((t) => t.name === "add_note");
    assertEquals(offered?.description, "Writes down what to remember");
  } finally {
    await rt.close();
  }
  await assertRejects(
    () =>
      createRuntime({
        store: memoryStore(),
        features: [
          models,
          chat,
          spaces,
          identity,
          contacts,
          notes({ add_note: { action: "note.ad" } }, [], []),
        ],
        warn: false,
      }),
    Error,
    `is the Action "note.ad", which no feature declares`,
  );
});

test("a tool's hand-written input takes no field it doesn't name, unless it says so", async () => {
  const sent: LlmRequest[] = [];
  const ran: unknown[] = [];
  const moves = [{ name: "add_note", input: { text: "milk", column: "done" } }, "Sorry."];
  const add_note = tool({
    description: "Adds a note",
    // Not closed by hand: it's closed as it's offered and checked.
    input: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
    run: (input) => {
      ran.push(input);
      return "Added.";
    },
  });
  const rt = await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, contacts, notes({ add_note }, moves, sent)],
    warn: false,
  });
  try {
    await rt.call("org.join", { person: "ana", role: "owner" });
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    await rt.call("chat.send", { in: space, text: "Note milk." }, { actor: { ...ana, in: space } });
    await rt.idle();
    const offered = sent[0].tools?.find((t) => t.name === "add_note");
    assertEquals(
      (offered?.input as { additionalProperties?: boolean }).additionalProperties,
      false,
    );
    // The stray field is refused before the tool runs, and the model is told which.
    assertEquals(ran, []);
    const told = sent[1].messages.at(-1) as { text?: string };
    assert(told.text?.includes("column"), told.text);
  } finally {
    await rt.close();
  }
});

test("a tool's failure tells the model a public failure's words, and of anything else only that it failed", async () => {
  const sent: LlmRequest[] = [];
  const moves = [
    { name: "leaky", input: {} },
    { name: "refusing", input: {} },
    "Sorry.",
  ];
  const leaky = tool({
    description: "Breaks inside",
    offer: true,
    run: () => {
      throw new Error("connect ECONNREFUSED 10.0.0.7:5432 (user app_owner)");
    },
  });
  const refusing = tool({
    description: "Refuses",
    offer: true,
    run: () => {
      throw failure("invalid", "Name the board first.", { public: true });
    },
  });
  const rt = await createRuntime({
    store: memoryStore(),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      notes({ add_note: { action: "note.add" }, leaky, refusing }, moves, sent),
    ],
    warn: false,
  });
  const errors = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => void logged.push(args);
  try {
    await rt.call("org.join", { person: "ana", role: "owner" });
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    await rt.call("chat.send", { in: space, text: "Go." }, { actor: { ...ana, in: space } });
    await rt.idle();
    const told = sent.slice(1).map((r) => (r.messages.at(-1) as { text?: string }).text ?? "");
    assert(told.every((t) => !t.includes("ECONNREFUSED")), told.join(" | "));
    assert(
      told.some((t) => t.includes("Something went wrong running that tool")),
      told.join(" | "),
    );
    assert(told.some((t) => t.includes("Name the board first.")), told.join(" | "));
    // What wasn't told is logged, with the tool's name.
    assert(logged.some((args) => String(args.join(" ")).includes("leaky")));
  } finally {
    console.error = errors;
    await rt.close();
  }
});

test("the runtime's refusals of a call reach the model in their words: who may call it, its input", async () => {
  const sent: LlmRequest[] = [];
  const moves = [
    { name: "lock", input: {} },
    { name: "add_number", input: {} },
    "Sorry.",
  ];
  // Calls an Action with input its schema refuses, as a tool's own code might.
  const add_number = tool({
    description: "Adds a number as a note",
    offer: true,
    run: (_input, ctx) => ctx.call("note.add", { text: 5 }),
  });
  const rt = await createRuntime({
    store: memoryStore(),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      notes(
        {
          add_note: { action: "note.add" },
          lock: { action: "note.lock", offer: true },
          add_number,
        },
        moves,
        sent,
      ),
    ],
    warn: false,
  });
  try {
    await rt.call("org.join", { person: "ana", role: "owner" });
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    await rt.call("chat.send", { in: space, text: "Go." }, { actor: { ...ana, in: space } });
    await rt.idle();
    const told = sent.slice(1).map((r) => (r.messages.at(-1) as { text?: string }).text ?? "");
    assert(told.some((t) => /may not call "note\.lock"/.test(t)), told.join(" | "));
    assert(
      told.some((t) => t.includes('action "note.add" input') && t.includes("text")),
      told.join(" | "),
    );
    assert(told.every((t) => !t.includes("Something went wrong")), told.join(" | "));
  } finally {
    await rt.close();
  }
});
