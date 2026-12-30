/**
 * What's said to an agent goes to it right away: while it works, into its next response; when it
 * doesn't (paused, waiting on a reply, too), it wakes once and reads all that's waiting. Its answer
 * answers everyone it read, so nobody waits for one that never comes.
 */
import { assert, assertEquals } from "@std/assert";
import {
  type Actor,
  type Context,
  createRuntime,
  defineFeature,
  type Filter,
  type FindOptions,
  type Runtime,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { chat, type Message } from "../mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";

type Send = { to: string | string[]; text: string; mode?: "await" | "notify" };
/** An agent's next response: its words ("": none), what it sends, or a step of its own (`WORK`). */
type Move = string | Send[] | typeof WORK;
const WORK = { work: true } as const;
/** What it does next, from what it's sent. `n` counts its responses. */
type Script = (seen: { n: number; last: string; all: string }) => Move | Promise<Move>;

const ana = { kind: "person", id: "ana" };
const bob = { kind: "person", id: "bob" };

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
const each = (name: string, fn: (open: () => Store | Promise<Store>) => Promise<void>) => {
  for (const [store, make] of Object.entries(stores)) test(`${store}: ${name}`, () => fn(make()));
};

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";
const gate = () => Promise.withResolvers<void>();
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Waits for what's written, and a moment more: what it starts is queued just after its commit. */
const until = async (ready: () => boolean | Promise<boolean>, what: string) => {
  for (let i = 0; i < 1_000; i++) {
    if (await ready()) return await pause(200);
    await pause(10);
  }
  throw new Error(`Never came: ${what}`);
};

/** A chat of these agents, on a store. */
async function start(store: Store, cast: Record<string, Script>) {
  const calls: { agent: string; all: string }[] = [];
  const script: LlmAdapter = {
    async *generate({ connection, messages }) {
      const agent = connection.model;
      const all = messages.map(text).join("\n");
      calls.push({ agent, all });
      const n = calls.filter((c) => c.agent === agent).length;
      const move = await cast[agent]({ n, last: text(messages.at(-1)!), all });
      if (typeof move === "string") {
        if (move) yield { type: "text", text: move };
        return yield { type: "stop", reason: "end" };
      }
      if ("work" in move) {
        yield { type: "tool_call", call: { id: `${agent}${n}`, name: "work", input: {} } };
        return yield { type: "stop", reason: "end" };
      }
      for (const [i, input] of move.entries()) {
        yield { type: "tool_call", call: { id: `${agent}${n}.${i}`, name: "send_message", input } };
      }
      yield { type: "stop", reason: "end" };
    },
  };
  const runtime = await createRuntime({
    store,
    // Every read goes to the store, where a test may hold one.
    cache: false,
    features: [
      models,
      chat,
      defineFeature({
        name: "cast",
        resources: {
          provider: { script: { adapter: "script" } },
          agents: Object.fromEntries(
            Object.keys(cast).map((name) => [name, {
              instructions: `You are ${name}.`,
              model: `script/${name}`,
              tools: ["send_message", "work"],
            }]),
          ),
          tools: {
            work: { description: "Works.", input: { type: "object" }, run: () => "Worked." },
          },
        },
        adapters: { llm: { script } },
        actions: {
          "cast.write": {
            input: { type: "object" },
            run: async (ctx: Context, input: { messages: Message[] }) => {
              await ctx.as().db.collection("message").insertMany(input.messages);
            },
          },
        },
      }),
    ],
  });
  return {
    runtime,
    calls,
    of: (agent: string) => calls.filter((c) => c.agent === agent),
    say: async (to: string, words: string, actor: Actor = ana) =>
      await runtime.call("chat.send", { thread: "t", to: [to], text: words }, { actor }),
    messages: async () => await store.find("message", {}, { sort: { at: 1 } }) as Message[],
  };
}

/** Nobody waits: every run that did was answered, and is over. */
const nobodyWaits = (messages: Message[]) =>
  assertEquals(
    messages.filter((m) => m.awaits?.length && !messages.some((r) => r._id === `${m.turn}:reply`)),
    [],
  );
const answersOf = (messages: Message[], agent: string) =>
  messages.filter((m) => m.from === agent && m._id === `${m.turn}:reply`)
    .map((m) => [m.to, m.silent ? "" : m.text]);

each(
  "messages that come while an agent works go into its next response, together",
  async (open) => {
    const busy = gate(), sent = gate();
    const { runtime, of, say, messages } = await start(await open(), {
      west: async ({ n, all }) => {
        if (n === 1) return [{ to: "south", text: "Go on.", mode: "notify" }];
        if (n === 2) {
          busy.resolve();
          await sent.promise;
          return WORK;
        }
        return ["Found 1", "Found 2", "Found 3"].every((w) => all.includes(w))
          ? "Got all 3."
          : "No.";
      },
      south: async ({ n }) => {
        if (n > 1) return "";
        await busy.promise;
        return [1, 2, 3].map((i) => ({ to: "west", text: `Found ${i}`, mode: "notify" as const }));
      },
    });
    await say("west", "go");
    await until(
      async () => (await messages()).some((m) => m.text === "Found 3"),
      "South's three messages",
    );
    sent.resolve();
    await runtime.idle();
    const all = await messages();
    // One answer, to Ana and to South, once: none of the three starts a turn of its own.
    assertEquals(answersOf(all, "west"), [[["ana", "south"], "Got all 3."]]);
    assertEquals(of("west").length, 3);
    nobodyWaits(all);
    await runtime.close();
  },
);

each("one answer goes to every agent waiting on it, and each goes on", async (open) => {
  const both = gate();
  const asks: Script = ({ all }) =>
    all.includes("It's ready.")
      ? "The lead says it's ready."
      : [{ to: "lead", text: "Is it ready?" }];
  const { runtime, of, say, messages } = await start(await open(), {
    lead: async ({ n }) => {
      if (n > 1) return "It's ready.";
      await both.promise;
      return WORK;
    },
    a: asks,
    b: asks,
  });
  await say("lead", "go");
  for (const name of ["a", "b"]) {
    await say(name, "ask the lead");
    await until(
      async () => (await messages()).some((m) => m.from === name && m.text === "Is it ready?"),
      `${name} asks`,
    );
  }
  both.resolve();
  await runtime.idle();
  const all = await messages();
  assertEquals(answersOf(all, "lead")[0], [["ana", "a", "b"], "It's ready."]);
  assertEquals(of("lead").length, 2);
  for (const name of ["a", "b"]) {
    assertEquals(answersOf(all, name), [[["ana"], "The lead says it's ready."]]);
  }
  nobodyWaits(all);
  await runtime.close();
});

each("agents who ask each other at once both get an answer", async (open) => {
  const asks = (other: string): Script => ({ last }) =>
    last.startsWith("ana")
      ? [{ to: other, text: `What do you say, ${other}?` }]
      : last.includes("What do you say")
      ? "I say yes."
      : "We agree.";
  const { runtime, say, messages } = await start(await open(), {
    east: asks("west"),
    west: asks("east"),
  });
  await say("east", "agree with west");
  await say("west", "agree with east");
  await runtime.idle();
  const all = await messages();
  for (const name of ["east", "west"]) {
    assert(answersOf(all, name).some(([to]) => to!.includes("ana")), `${name} answers Ana`);
  }
  nobodyWaits(all);
  await runtime.close();
});

each("several messages wake a paused agent once, and what it paused goes on", async (open) => {
  const asked = gate(), first = gate(), release = gate(), answer = gate();
  const { runtime, of, say, messages } = await start(await open(), {
    west: async ({ last, all }) => {
      if (last === "ana: plan it") return [{ to: "east", text: "Which day?" }];
      if (last.includes("Monday")) return "Monday it is.";
      if (!all.includes("Three?")) {
        first.resolve();
        await release.promise;
        return WORK;
      }
      return "Yes to all.";
    },
    east: async () => {
      asked.resolve();
      await answer.promise;
      return "Monday.";
    },
  });
  await say("west", "plan it");
  await asked.promise;
  await say("west", "One?");
  await first.promise;
  await say("west", "Two?");
  await say("west", "Three?");
  await pause(200);
  release.resolve();
  await until(
    async () => (await messages()).some((m) => m.text === "Yes to all."),
    "the answer to the three",
  );
  answer.resolve();
  await runtime.idle();
  const all = await messages();
  assertEquals(answersOf(all, "west"), [[["ana"], "Yes to all."], [["ana"], "Monday it is."]]);
  assertEquals(of("west").length, 4);
  nobodyWaits(all);
  await runtime.close();
});

each("another person's message isn't taken in: it's done with what's theirs", async (open) => {
  const busy = gate(), sent = gate();
  const { runtime, say, messages } = await start(await open(), {
    west: async ({ n, all }) => {
      if (n === 1) {
        busy.resolve();
        await sent.promise;
        return WORK;
      }
      return all.includes("Mine too?") ? "To Bob." : "To Ana.";
    },
  });
  await say("west", "go");
  await busy.promise;
  await say("west", "Mine too?", bob);
  await say("west", "And this?");
  await pause(200);
  sent.resolve();
  await runtime.idle();
  assertEquals(answersOf(await messages(), "west").map(([to]) => to), [["ana"], ["bob"]]);
  await runtime.close();
});

each("a run that fails tells everyone it had read", async (open) => {
  const busy = gate(), sent = gate();
  const { runtime, say, messages } = await start(await open(), {
    lead: async ({ n }) => {
      if (n === 1) {
        busy.resolve();
        await sent.promise;
      }
      if (n < 3) return WORK;
      throw Object.assign(new Error("down"), { code: "provider_error", status: 400 });
    },
    a: ({ n }) => n === 1 ? [{ to: "lead", text: "Is it ready?" }] : "Too bad.",
  });
  await say("lead", "go");
  await busy.promise;
  await say("a", "ask the lead");
  await until(async () => (await messages()).some((m) => m.text === "Is it ready?"), "the ask");
  await say("lead", "And?");
  await pause(200);
  sent.resolve();
  await runtime.idle();
  const all = await messages();
  const [answer] = all.filter((m) => m.from === "lead" && m.failed);
  assertEquals(answer.to, ["ana", "a"]);
  assertEquals(answersOf(all, "a"), [[["ana"], "Too bad."]]);
  assertEquals(all.filter((m) => m.from === "lead" && m.failed).length, 1);
  nobodyWaits(all);
  await runtime.close();
});

each("what a run read is still answered after a restart, once", async (open) => {
  const busy = gate(), sent = gate(), last = gate();
  let down = false;
  const lead: Script = async ({ n }) => {
    if (down) return "Back, and ready.";
    if (n === 1) {
      busy.resolve();
      await sent.promise;
    }
    if (n < 3) return WORK;
    last.resolve();
    // Its server goes down as it writes.
    return await new Promise<string>(() => {});
  };
  const cast: Record<string, Script> = {
    lead,
    a: ({ all }) => all.includes("Back") ? "Good." : [{ to: "lead", text: "Is it ready?" }],
  };
  const before = await start(await open(), cast);
  await before.say("lead", "go");
  await busy.promise;
  await before.say("a", "ask the lead");
  await until(
    async () => (await before.messages()).some((m) => m.text === "Is it ready?"),
    "the ask",
  );
  sent.resolve();
  await last.promise;
  down = true;
  await (before.runtime as Runtime).close();
  const after = await start(await open(), cast);
  await after.runtime.idle();
  const all = await after.messages();
  assertEquals(answersOf(all, "lead"), [[["ana", "a"], "Back, and ready."]]);
  assertEquals(answersOf(all, "a"), [[["ana"], "Good."]]);
  nobodyWaits(all);
  await after.runtime.close();
});

each("a message taken in as its run is stopped is answered all the same", async (open) => {
  // Stop finds West paused, and reads what it wrote. Before it goes on, West resumes and takes in
  // what East asks; Stop then answers for West, without East's question.
  const store = await open();
  const read = gate(), release = gate(), resumed = gate(), asked = gate(), took = gate();
  let armed = "";
  const held = new Proxy(store, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      if (typeof value !== "function") return value;
      if (prop !== "find") return value.bind(target);
      return async (collection: string, filter?: Filter, options?: FindOptions) => {
        const found = await target.find(collection, filter, options);
        if (armed && filter?.turn === armed && !filter.took) {
          armed = "";
          read.resolve();
          await release.promise;
        }
        return found;
      };
    },
  });
  const { runtime, say, messages } = await start(held, {
    west: async ({ n }) => {
      if (n === 1) return [{ to: "ana", text: "Which day?", mode: "await" }];
      if (n === 2) {
        resumed.resolve();
        await asked.promise;
        return WORK;
      }
      if (n === 3) return WORK;
      if (n === 4) {
        took.resolve();
        await pause(500);
      }
      return "Yes, East.";
    },
    east: ({ n }) => n === 1 ? [{ to: "west", text: "Can I start?" }] : "West answered.",
  });
  await say("west", "plan it");
  await runtime.idle();
  const question = (await messages()).find((m) => m.text === "Which day?")!;
  armed = question.turn!;
  const stopping = runtime.call("chat.stop", { thread: "t", agent: "west" }, { actor: ana });
  await read.promise;
  await runtime.call("chat.send", { thread: "t", text: "Monday", replyTo: question._id }, {
    actor: ana,
  });
  await resumed.promise;
  await say("east", "ask west");
  await until(async () => (await messages()).some((m) => m.text === "Can I start?"), "the ask");
  asked.resolve();
  await took.promise;
  release.resolve();
  await stopping;
  await runtime.idle();
  const all = await messages();
  const ask = all.find((m) => m.text === "Can I start?")!;
  assert(all.some((m) => m.from === "west" && m.took?.includes(ask._id)), "West had read it");
  assertEquals(answersOf(all, "east").map(([to]) => to), [["ana"]]);
  nobodyWaits(all);
  await runtime.close();
});

each("an answer a reply came during stands when its agent adds nothing", async (open) => {
  const writing = gate(), replied = gate();
  const { runtime, say, messages } = await start(await open(), {
    west: async ({ n }) => {
      if (n === 1) return [{ to: "east", text: "Look into it.", mode: "notify" }];
      if (n > 2) return "";
      writing.resolve();
      await replied.promise;
      return "It's done.";
    },
    east: async () => {
      await writing.promise;
      return "Looked.";
    },
  });
  await say("west", "go");
  await until(async () => answersOf(await messages(), "east").length === 1, "East's reply");
  replied.resolve();
  await runtime.idle();
  assertEquals(answersOf(await messages(), "west"), [[["ana"], "It's done."]]);
  await runtime.close();
});

each("a run that read a reply before it ended waits and goes on as any other", async (open) => {
  // The answer it held back has a number of its own: the steps after it number on.
  const writing = gate(), replied = gate();
  const { runtime, say, messages } = await start(await open(), {
    west: async ({ n }) => {
      if (n === 1) return [{ to: "east", text: "Look into it.", mode: "notify" }];
      if (n === 2) {
        writing.resolve();
        await replied.promise;
        return "Nearly.";
      }
      if (n === 3) return [{ to: "east", text: "Sure?" }];
      return n === 4 ? WORK : "It's done.";
    },
    east: async ({ n }) => {
      if (n > 1) return "Sure.";
      await writing.promise;
      return "Looked.";
    },
  });
  await say("west", "go");
  await until(async () => answersOf(await messages(), "east").length === 1, "East's reply");
  replied.resolve();
  await runtime.idle();
  const all = await messages();
  assertEquals(all.filter((m) => m.failed), []);
  assertEquals(answersOf(all, "west"), [[["ana"], "It's done."]]);
  nobodyWaits(all);
  await runtime.close();
});

each("people don't read that an agent told another it had nothing to say", async (open) => {
  const { runtime, say, messages } = await start(await open(), {
    west: ({ n }) => n === 1 ? [{ to: "east", text: "All good.", mode: "notify" }] : "Done.",
    east: () => "",
  });
  await say("west", "go");
  await runtime.idle();
  assert((await messages()).some((m) => m.from === "east" && m.silent), "East ended so");
  const read = await runtime.query<Message[]>("message.conversation", { thread: "t" }, {
    actor: ana,
  });
  assertEquals(read.filter((m) => m.silent), []);
  assert(read.some((m) => m.text === "Done."));
  await runtime.close();
});

each("Stop reads as much whatever was said before", async (open) => {
  const store = await open();
  let reads = 0;
  const counted = new Proxy(store, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      if (typeof value !== "function") return value;
      if (prop === "find" || prop === "findOne") reads++;
      return value.bind(target);
    },
  });
  const { runtime } = await start(counted, { west: () => "Done." });
  await runtime.call("chat.send", { thread: "t", to: [], text: "Hi." }, { actor: ana });
  // What agents sent each other, taken in by the run at work: no turn of its own answered it.
  const said = async (from: number, to: number) =>
    await runtime.call("cast.write", {
      messages: Array.from({ length: to - from }, (_, i) => ({
        _id: `old${from + i}`,
        thread: "t",
        from: "east",
        to: ["west"],
        text: "All good.",
        mode: "notify",
        step: "e:east:0",
        turn: "e:east",
        home: { thread: "t", trigger: "x", hops: 0 },
        hops: 1,
        at: new Date(1_700_000_000_000 + from + i).toISOString(),
      })),
    });
  const stop = async () => {
    const before = reads;
    await runtime.call("chat.stop", { thread: "t" }, { actor: ana });
    return reads - before;
  };
  await said(0, 2);
  const first = await stop();
  await said(2, 200);
  assertEquals(await stop(), first);
  await runtime.close();
});
