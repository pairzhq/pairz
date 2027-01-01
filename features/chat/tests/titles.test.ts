/**
 * Titles as agents give them: to a thread as they open it (send_message's
 * `title`), and later (`rename_conversation`), here or by its id, whoever
 * titled it before: the latest stands, a person's or an agent's. Only as the
 * person they work for could, asking them first where the title would show
 * what not everyone there reaches. A new title changes nothing an agent was
 * already sent.
 */
import { assert, assertEquals, assertMatch, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Runtime,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { identity } from "../../identity/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { join } from "../../spaces/tests/join.ts";
import { type Approval, chat, type Thread } from "../mod.ts";

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };
const eve: Actor = { kind: "person", id: "eve" };
const carla: Actor = { kind: "contact", id: "c-carla-01" };

/** A place to keep things, opened each time it's called. */
const stores: Record<string, () => () => Store | Promise<Store>> = {
  memory: () => {
    const store = memoryStore();
    return () => store;
  },
  sqlite: () => {
    const path = tempFile(".sqlite");
    return () => sqliteStore({ path });
  },
};

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

type Call = { agent: string; instructions?: string; messages: LlmMessage[]; tools: string[] };

type Setup = {
  rt: Runtime;
  shop: string;
  calls: Call[];
  /** Says it as `who`, and waits until nothing runs: the thread it went in. */
  say(said: string, where: { in?: string; thread?: string }, who?: Actor): Promise<string>;
  /** What the last tool call answered. */
  told(): string;
  titled(thread: string): Promise<string | undefined>;
  /** The newest thread hanging from one of `thread`'s messages. */
  under(thread: string): Promise<Thread>;
};

/** Shop, where Bob writes and Eve only reads. Lead does as it's told: `send {…}`, `rename {…}`. */
async function setup(store: Store, fn: (s: Setup) => Promise<void>) {
  const calls: Call[] = [];
  const script: LlmAdapter = {
    async *generate({ connection, messages, instructions, tools }) {
      const last = messages.findLast((m) => !text(m).startsWith("<context"))!;
      calls.push({
        agent: connection.model,
        instructions,
        messages,
        tools: (tools ?? []).map((t) => t.name),
      });
      const asked = last.role === "user" && text(last).match(/(send|rename) (\{.*\})/s);
      if (!asked) return yield { type: "text", text: "Done." };
      yield {
        type: "tool_call",
        call: {
          id: `c${calls.length}`,
          name: asked[1] === "send" ? "send_message" : "rename_conversation",
          input: JSON.parse(asked[2]),
        },
      };
    },
  };
  const rt = await createRuntime({
    store,
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      defineFeature({
        name: "app",
        resources: {
          shared: { thread: {}, message: {} },
          provider: { s: { adapter: "s" } },
          agents: {
            lead: {
              instructions: "I lead.",
              model: "s/lead",
              default: true,
              tools: ["send_message"],
            },
            scout: { instructions: "I look.", model: "s/scout", default: true },
          },
        },
        adapters: { llm: { s: script } },
        actions: { all: { run: (ctx) => ctx.as().db.collection<Thread>("thread").find({}) } },
      }),
    ],
  });
  try {
    const { space: shop } = await rt.call<{ space: string }>("space.create", { name: "Shop" }, {
      actor: ana,
    });
    await join(rt, shop, bob, "editor", ana);
    await join(rt, shop, eve, "viewer", ana);
    const threads = () => rt.call<Thread[]>("all", {});
    await fn({
      rt,
      shop,
      calls,
      say: async (said, where, who = ana) => {
        const sent = await rt.call<{ thread: string }>("chat.send", {
          text: `@lead ${said}`,
          ...where,
        }, { actor: who });
        await rt.idle();
        return sent.thread;
      },
      told: () =>
        text(
          calls.filter((c) => c.agent === "lead").at(-1)!.messages.findLast((m) =>
            m.role === "tool"
          )!,
        ),
      titled: async (id) => (await threads()).find((t) => t._id === id)?.title,
      under: async (id) =>
        (await threads()).filter((t) => t.parent?.thread === id)
          .sort((a, b) => a.at < b.at ? 1 : -1)[0],
    });
  } finally {
    await rt.close();
  }
}

const each = (name: string, fn: (s: Setup) => Promise<void>) => {
  for (const [kind, place] of Object.entries(stores)) {
    test(`${kind}: ${name}`, async () => await setup(await place()(), fn));
  }
};

const send = (input: Record<string, unknown>) =>
  `send ${JSON.stringify({ to: "scout", text: "Draft the page.", ...input })}`;
const rename = (input: Record<string, unknown>) => `rename ${JSON.stringify(input)}`;

each("an agent titles a thread as it opens it; without one, it's called as before", async (s) => {
  const channel = await s.say(send({ in: "subthread", title: " Pricing\n page  copy " }), {
    in: s.shop,
  });
  const sub = await s.under(channel);
  assertEquals([sub.fork, sub.title], [true, "Pricing page copy"]);
  await s.say(send({ in: "subthread" }), { thread: channel });
  assertEquals((await s.under(channel)).title, undefined);
  await s.say(send({ in: "new_thread", title: "Launch week" }), { thread: channel });
  assertEquals((await s.under(channel)).title, "Launch week");
  await s.say(send({ in: "new_thread" }), { thread: channel });
  assertEquals((await s.under(channel)).title, "Draft the page.");
  // Longer than a title may be, it's cut, not refused: the message goes.
  await s.say(send({ in: "subthread", title: "x".repeat(200) }), { thread: channel });
  assertEquals((await s.under(channel)).title?.length, 120);
  // A message that opens no thread has none to title: it's told so, and nothing goes.
  await s.say(send({ title: "Pricing" }), { thread: channel });
  assertStringIncludes(s.told(), "Not sent: title is for a thread your message opens.");
  await s.say(send({ thread: sub._id, title: "Pricing" }), { thread: channel });
  assertStringIncludes(s.told(), "Not sent: title is for a thread your message opens.");
  assertEquals(await s.titled(sub._id), "Pricing page copy");
});

each("agents and people rename the same threads, and the latest stands", async (s) => {
  const channel = await s.say(send({ in: "subthread", title: "Draft" }), { in: s.shop });
  const sub = (await s.under(channel))._id;
  const byBob = (thread: string, title: string) =>
    s.rt.call("chat.rename", { thread, title }, { actor: bob });
  await byBob(sub, "Bob's words");
  assertEquals(await s.titled(sub), "Bob's words");
  // From the channel, by its id; then from within it, saying none.
  await s.say(rename({ thread: sub, title: "Pricing copy" }), { thread: channel });
  assertEquals([s.told(), await s.titled(sub)], ['Titled it "Pricing copy".', "Pricing copy"]);
  await s.say(rename({ title: "Pricing, final" }), { thread: sub });
  assertEquals(await s.titled(sub), "Pricing, final");
  await byBob(sub, "Prices");
  assertEquals(await s.titled(sub), "Prices");
  // Any conversation is the same, one a person named too.
  await byBob(channel, "Launch");
  await s.say(rename({ title: "Launch plan" }), { thread: channel });
  assertEquals(await s.titled(channel), "Launch plan");
  // Where agents find them.
  const listed = await s.rt.query<Thread[]>("thread.recent", { under: channel }, { actor: bob });
  assertEquals(listed.map((t) => t.title), ["Prices"]);
});

each("an agent renames only what the person it works for could", async (s) => {
  const channel = await s.say("hello", { in: s.shop });
  const rename = (actor: Actor, thread = channel) =>
    s.rt.call("chat.rename", { thread, title: "Mine" }, { actor })
      .then(() => "done", (e) => (e as { code?: string }).code);
  const lead = (person: Actor): Actor => ({ kind: "agent", id: "lead", for: person });
  assertEquals(await rename(lead(eve)), "forbidden");
  assertEquals(await rename(lead({ kind: "person", id: "zoe" })), "not_found");
  assertEquals(await s.titled(channel), undefined);
  assertEquals(await rename(lead(bob)), "done");
  // Working for a contact, it isn't offered, nor let: their chat keeps its people's title.
  await s.rt.call("contact.start", { id: carla.id, in: s.shop, via: "whatsapp", name: "Carla" });
  const { thread: carlas } = await s.rt.call<{ thread: string }>("contact.chat", {
    contact: carla.id,
    in: s.shop,
  });
  await s.rt.call("chat.send", { thread: carlas, text: "where's my order?" }, { actor: carla });
  await s.rt.idle();
  const offered = (c: Call) => c.tools.includes("rename_conversation");
  assertEquals([s.calls[0], s.calls.at(-1)!].map(offered), [true, false]);
  assertEquals(await rename(lead(carla), carlas), "forbidden");
  assertEquals(await s.titled(carlas), "Carla");
});

each(
  "a title that would show another space this one's work waits for its person's yes",
  async (s) => {
    const channel = await s.say("hello", { in: s.shop });
    const { space: personal } = await s.rt.call<{ space: string }>("space.personal", {}, {
      actor: ana,
    });
    await s.say(rename({ thread: channel, title: "Sell before March" }), { in: personal });
    assertEquals(await s.titled(channel), undefined);
    const [asked] = await s.rt.query<Approval[]>("approval.pending", {}, { actor: ana });
    assertEquals([asked.work, asked.name, asked.preview], ["share", "Shop", "Sell before March"]);
    await s.rt.call("chat.approve", { approval: asked._id, answer: "once" }, { actor: ana });
    await s.rt.idle();
    assertEquals(await s.titled(channel), "Sell before March");
  },
);

each(
  "a new title changes nothing an agent was sent: its next prompt goes on from the last",
  async (s) => {
    const channel = await s.say(send({ in: "subthread", title: "Draft" }), { in: s.shop });
    const sub = (await s.under(channel))._id;
    await s.say("and the footer?", { thread: sub });
    const before = s.calls.at(-1)!;
    for (const thread of [channel, sub]) {
      await s.rt.call("chat.rename", { thread, title: "Another" }, { actor: bob });
    }
    await s.say("and the header?", { thread: sub });
    const after = s.calls.at(-1)!;
    assertEquals([after.instructions, after.tools], [before.instructions, before.tools]);
    // (`cache` marks where the newest prompt may be kept: it moves on with each.)
    const sent = (c: Call) =>
      c.messages.map(({ cache: _, ...m }: LlmMessage & { cache?: true }) => m);
    assertEquals(sent(after).slice(0, before.messages.length), sent(before));
    assertMatch(
      after.instructions!,
      new RegExp(`You're in a subthread of conversation ${channel}`),
    );
  },
);

for (const [kind, place] of Object.entries(stores)) {
  test(`${kind}: threads that said whether an agent might name them no longer do`, async () => {
    const open = place();
    const old = { ...chat, upgrades: [] };
    const features = (chat: typeof old) => [
      models,
      chat,
      defineFeature({
        name: "app",
        resources: {
          provider: { m: { adapter: "m" } },
          agents: { lead: { instructions: "I lead.", model: "m/x" } },
        },
        adapters: { llm: { m: { async *generate() {} } } },
        actions: { all: { run: (ctx) => ctx.as().db.collection<Thread>("thread").find({}) } },
      }),
    ];
    const before = await createRuntime({ store: await open(), features: features(old) });
    await before.call("all", {});
    await before.close();
    const store = await open();
    const { epoch } = await store.open();
    const at = "2026-12-31T10:00:00.000Z";
    await store.transaction(epoch, async (tx) => {
      await tx.insert("thread", [
        { _id: "run", title: "Prices, Nov 2", renamable: true, at },
        { _id: "chat", title: "Launch", at },
      ]);
    });
    const runtime = await createRuntime({ store, features: features(chat as typeof old) });
    const now = await runtime.call<Thread[]>("all", {});
    assertEquals(
      now.map((t) => [t._id, t.title, "renamable" in t]).sort(),
      [["chat", "Launch", false], ["run", "Prices, Nov 2", false]],
    );
    assert(now.every((t) => t.at === at));
    await runtime.close();
  });
}
