/**
 * Conversations, for agents (chat's `list_conversations` and
 * `read_conversation`): an agent lists the other conversations of the space
 * it works in and reads one, as its person may, people by their profiles'
 * names, without agents' private steps. From a shared space, another space's
 * conversations stay out, but for its person's own Personal space (read
 * only; never another person's, nor from a chat shared with a contact);
 * from the person's Personal space, which reaches
 * every space they do, another space's are listed with `in` and read by id.
 */
import { assert, assertMatch, assertNotMatch } from "@std/assert";
import { type Actor, createRuntime, defineFeature } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { chat, type Message } from "../mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { test } from "../../../testing/mod.ts";
import { join } from "../../spaces/tests/join.ts";

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };
const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

/** What the tools answered, in order. */
let outputs: string[] = [];

/** "list [in]" calls list_conversations, "read <id>" read_conversation; then it says "done". */
const script: LlmAdapter = {
  async *generate({ messages }) {
    const last = messages.at(-1)!;
    if (last.role === "tool") {
      outputs.push(text(last));
      yield { type: "text", text: "done" };
      return;
    }
    const said = text(messages.filter((m) => !text(m).startsWith("<context")).at(-1)!);
    const list = said.match(/list(?: (\S+))?$/);
    const read = said.match(/read (\S+)$/);
    const call = list
      ? { name: "list_conversations", input: list[1] ? { in: list[1] } : {} }
      : read
      ? { name: "read_conversation", input: { conversation: read[1] } }
      : undefined;
    if (call) yield { type: "tool_call", call: { id: crypto.randomUUID(), ...call } };
    else yield { type: "text", text: `heard: ${said.slice(-40)}` };
  },
};

test("an agent lists and reads conversations: its space's from anywhere, others' from Personal", async () => {
  outputs = [];
  const rt = await createRuntime({
    store: memoryStore(),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      defineFeature({
        name: "app",
        resources: {
          shared: { thread: {}, message: { drew: true } },
          provider: { s: { adapter: "s" } },
          agents: {
            lead: {
              instructions: "I lead.",
              model: "s/one",
              default: true,
              tools: ["list_conversations", "read_conversation"],
            },
          },
        },
        adapters: { llm: { s: script } },
      }),
    ],
  });
  try {
    const { space: launch } = await rt.call<{ space: string }>("space.create", {
      name: "Launch",
    }, { actor: ana });
    const { space: personal } = await rt.call<{ space: string }>("space.personal", {}, {
      actor: ana,
    });
    // Ana's profile says her name: transcripts say it, not her id.
    await rt.call("person.set", { person: "ana", email: "ana@example.com", name: "Ana Lima" });
    await rt.idle();
    const say = async (space: string, said: string, thread?: string) => {
      const sent = await rt.call<{ thread: string }>(
        "chat.send",
        thread ? { thread, text: said } : { in: space, text: said },
        { actor: ana },
      );
      await rt.idle();
      return sent.thread;
    };
    const pricing = await say(launch, "Pricing: we settled on 12 a month");
    const secret = await say(personal, "My private plans for the weekend");
    const here = await say(launch, "list");

    const [listed] = outputs.splice(0);
    assertMatch(listed, new RegExp(pricing));
    assertMatch(listed, /Pricing: we settled on 12 a month/);
    assertNotMatch(listed, new RegExp(secret), "another space's conversation is listed");
    assertNotMatch(listed, new RegExp(here), "its own conversation is listed");

    await say(launch, `read ${pricing}`, here);
    const [read] = outputs.splice(0);
    assertMatch(read, /\] Ana Lima → lead: Pricing: we settled on 12 a month/);
    assertMatch(read, /lead → Ana Lima: heard/);
    // The tool call this agent made there was a private step: never shown.
    assertNotMatch(read, /list_conversations/);

    // From Launch, Ana's run reads her own Personal space too (read only): what's hers, she may
    // ask for anywhere.
    await say(launch, `read ${secret}`, here);
    assertMatch(outputs.splice(0)[0], /My private plans for the weekend/);
    await say(launch, `list ${personal}`, here);
    assertMatch(outputs.splice(0)[0], new RegExp(secret));
    // But no other space of hers: Finance stays out of Launch's work.
    const { space: finance } = await rt.call<{ space: string }>("space.create", {
      name: "Finance",
    }, { actor: ana });
    const budget = await say(finance, "The budget is 10k");
    await say(launch, `list ${finance}`, here);
    assertMatch(outputs.splice(0)[0], /You can't read the space/);
    await say(launch, `read ${budget}`, here);
    assertMatch(outputs.splice(0)[0], /No conversation .* that you can read/);

    // Bob's run in Launch never reaches Ana's Personal space.
    await join(rt, launch, bob, "editor", ana);
    const bobs = (await rt.call<{ thread: string }>("chat.send", { in: launch, text: "hi" }, {
      actor: bob,
    })).thread;
    await rt.idle();
    outputs.splice(0);
    const asBob = async (said: string) => {
      await rt.call("chat.send", { thread: bobs, text: said }, { actor: bob });
      await rt.idle();
      return outputs.splice(0)[0];
    };
    assertMatch(await asBob(`read ${secret}`), /No conversation .* that you can read/);
    assertMatch(await asBob(`list ${personal}`), /You can't read the space/);

    // Nor does Ana's, in a chat shared with an outside contact: Maria would read what it says.
    await rt.call("contact.start", {
      id: "c-maria-001",
      in: launch,
      via: "whatsapp",
      name: "Maria",
    });
    const { thread: maria } = await rt.call<{ thread: string }>("contact.chat", {
      contact: "c-maria-001",
      in: launch,
    });
    await say(launch, `read ${secret}`, maria);
    assertMatch(outputs.splice(0)[0], /No conversation .* that you can read/);
    await say(launch, `list ${personal}`, maria);
    assertMatch(outputs.splice(0)[0], /You can't read the space/);

    // In her Personal space her agents reach all she does: its own without `in`, Launch's with it,
    // and one of Launch's by its id.
    const mine = await say(personal, "list");
    const [own] = outputs.splice(0);
    assertMatch(own, new RegExp(secret));
    assertNotMatch(own, new RegExp(pricing), "another space's, unasked");
    await say(personal, `list ${launch}`, mine);
    assertMatch(outputs.splice(0)[0], new RegExp(pricing));
    await say(personal, `read ${pricing}`, mine);
    const [there] = outputs.splice(0);
    assertMatch(there, new RegExp(`Conversation ${pricing} \\(in space ${launch}\\)`));
    assertMatch(there, /Pricing: we settled on 12 a month/);
  } finally {
    await rt.close();
  }
});

test("an agent lists this conversation's subthreads, by id, before the space's other conversations", async () => {
  outputs = [];
  const rt = await createRuntime({
    store: memoryStore(),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      defineFeature({
        name: "app",
        resources: {
          provider: { s: { adapter: "s" } },
          agents: {
            lead: {
              instructions: "I lead.",
              model: "s/one",
              default: true,
              tools: ["list_conversations"],
            },
          },
        },
        adapters: { llm: { s: script } },
      }),
    ],
  });
  try {
    const { space: launch } = await rt.call<{ space: string }>("space.create", {
      name: "Launch",
    }, { actor: ana });
    const sent = (input: Record<string, unknown>) =>
      rt.call<{ thread: string }>("chat.send", input, { actor: ana }).then(async (r) => {
        await rt.idle();
        return r.thread;
      });
    const here = await sent({ in: launch, text: "Pricing first" });
    const other = await sent({ in: launch, text: "Hiring next" });
    const said = await rt.query<Message[]>("message.history", { thread: here }, { actor: ana });
    const answer = said.find((m) => m.from === "lead")!;
    // A reply under the lead's answer opens a subthread there.
    const sub = await sent({ under: answer._id, text: "Why 12?" });
    // A fork of it hangs from a message too, but it's another conversation, not a subthread.
    const { thread: fork } = await rt.call<{ thread: string }>("chat.fork", {
      thread: here,
      message: answer._id,
    }, { actor: ana });
    // And one in it, under the reply that opened it.
    const why = (await rt.query<Message[]>("message.history", { thread: sub }, { actor: ana }))
      .find((m) => m.text === "Why 12?")!;
    const nested = await sent({ under: why._id, text: "And 13?" });
    await sent({ thread: here, text: "list" });
    const [listed] = outputs.splice(0);
    // Every level, latest first: each says what it hangs from, and the nested one where it is.
    assertMatch(listed, new RegExp(`^Subthreads of this conversation:\n- ${nested} · `));
    assertMatch(
      listed,
      new RegExp(`\n  hangs from: Why 12\\?\n  inside: “[^”\n]+”\n  opened: And 13\\?\n`),
    );
    assertMatch(listed, new RegExp(`\n- ${sub} · 2 messages[^\n]*\n  hangs from: `));
    assertMatch(listed, /\n  opened: Why 12\?\n/);
    assertMatch(listed, new RegExp(`Other conversations:\n- ${other}`));
    assert(!listed.split("Other conversations:")[0].includes(fork), listed);
  } finally {
    await rt.close();
  }
});
