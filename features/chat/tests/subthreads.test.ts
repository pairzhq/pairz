/**
 * Subthreads by choice, and visible: `send_message` goes in the conversation
 * unless the agent asks for a subthread, channels too; from a subthread,
 * `in: "parent"` posts in the thread it hangs from, through the same send;
 * and an agent always knows where it is: a line in its prompt in a
 * subthread, a marker where the subthread starts, and a label on what was
 * written elsewhere. Agents run a scripted model.
 */
import { assert, assertEquals, assertMatch } from "@std/assert";
import { createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import {
  type Agent,
  chat,
  type ChatSettings,
  type Message,
  type Step,
  type Tool,
  tool,
} from "../mod.ts";
import { MAIN, STARTS } from "../lib/places.ts";
import { sendTool } from "../lib/send.ts";
import { tempFile, test } from "../../../testing/mod.ts";

type Move = string | {
  text?: string;
  send?: Record<string, unknown>[];
  use?: { name: string; input?: Record<string, unknown> }[];
};
/** An agent's next move, from what it sees (`last`: its latest message). */
type Script = (seen: { messages: LlmMessage[]; last: LlmMessage; turn: number }) => Move;

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};

const each = (name: string, fn: (make: () => Store | Promise<Store>) => Promise<void>) => {
  for (const [store, make] of Object.entries(stores)) test(`${store}: ${name}`, () => fn(make));
};

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

async function start(
  make: () => Store | Promise<Store>,
  cast: Record<string, Omit<Agent, "instructions" | "model"> & { script: Script }>,
  settings: ChatSettings = {},
  tools: Record<string, Tool> = {},
) {
  /** Every model call: whose, what it was told (instructions) and what it saw. */
  const calls: { agent: string; instructions?: string; messages: LlmMessage[] }[] = [];
  const script: LlmAdapter = {
    async *generate({ connection, messages, instructions }) {
      const agent = connection.model;
      const turn = calls.filter((c) => c.agent === agent).length;
      const move = cast[agent].script({ messages, last: messages.at(-1)!, turn });
      calls.push({ agent, instructions, messages });
      if (typeof move === "string") return yield { type: "text", text: move };
      if (move.text) yield { type: "text", text: move.text };
      for (const [i, input] of (move.send ?? []).entries()) {
        yield { type: "tool_call", call: { id: `c${turn}.${i}`, name: "send_message", input } };
      }
      for (const [i, { name, input }] of (move.use ?? []).entries()) {
        yield { type: "tool_call", call: { id: `u${turn}.${i}`, name, input: input ?? {} } };
      }
    },
  };
  const app = defineFeature({
    name: "cast",
    resources: {
      provider: { script: { adapter: "script" } },
      agents: Object.fromEntries(
        Object.entries(cast).map(([name, { script: _, ...agent }]) => [
          name,
          { instructions: `You are ${name}.`, model: `script/${name}`, ...agent },
        ]),
      ),
      chat: settings,
      tools,
    },
    adapters: { llm: { script } },
  });
  const store = await make();
  const runtime = await createRuntime({ store, features: [models, chat, app], executors: 2 });
  const send = async (input: Record<string, unknown>) => {
    const sent = await runtime.call<{ thread: string; message: string }>("chat.send", input);
    await runtime.idle();
    return sent;
  };
  const history = (thread: string) => runtime.query<Message[]>("message.history", { thread });
  /** The threads each agent's turns were asked for in, in order. */
  const turns = async (agent: string) =>
    (await store.events(0))
      .filter((e) => e.type === "turn.requested" && e.data.agent === agent)
      .map((e) => e.data.thread as string);
  return { runtime, store, calls, send, history, turns };
}

test("send_message says the conversation is the default, and a subthread only by choice", () => {
  const tool = sendTool([["east", { instructions: "", model: "m" }]], [], true);
  assert(!tool.description.includes("side work"), tool.description);
  assertMatch(tool.description, /Left out, it's thread: here, in this conversation/);
  assertMatch(tool.description, /subthread, only if you choose to/);
  assertMatch(tool.description, /parent, from a subthread: the thread it hangs from/);
  // Channels still keep new threads for when someone asks.
  assertMatch(tool.description, /start a new_thread only when someone asks for one/);
  const place = (tool.input as { properties: { in: { enum: string[] } } }).properties.in;
  assertEquals(place.enum, ["thread", "subthread", "parent", "new_thread"]);
});

each("a message goes in the conversation by default, in channels too", async (make) => {
  const { runtime, store, calls, send, history, turns } = await start(make, {
    lead: {
      tools: ["send_message"],
      script: ({ turn, last }) =>
        turn === 0 ? { send: [{ to: "helper", text: "Check the numbers." }] } : `ok: ${text(last)}`,
    },
    helper: { script: () => "numbers ok" },
  }, { channels: true });
  const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
  const said = await history(thread);
  const asked = said.find((m) => m.text === "Check the numbers.")!;
  assertEquals([asked.thread, asked.subthread], [thread, undefined]);
  // The helper answered here, and nothing was labelled: it's all this conversation.
  assertEquals(await turns("helper"), [thread]);
  assertEquals(said.at(-1)!.text, "ok: helper: numbers ok");
  // No subthread was made, and nobody was told of one.
  assertEquals(await store.find("thread", { fork: true }), []);
  assert(calls.every((c) => !c.instructions?.includes("You're in a subthread")));
  // Only an agent that sends is told how to reach the others.
  const told = (agent: string) =>
    calls.filter((c) => c.agent === agent).map((c) => !!c.instructions?.includes(MAIN));
  assertEquals([told("lead"), told("helper")], [[true, true], [false]]);
  await runtime.close();
});

each(
  'in: "subthread" opens one: the agent there is told where it is, and the marker shows where it starts',
  async (make) => {
    const { runtime, calls, send, history, turns } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ turn, last }) =>
          turn === 0
            ? { send: [{ to: "helper", text: "Check the numbers.", in: "subthread" }] }
            : `Done: ${text(last)}`,
      },
      helper: { tools: ["send_message"], script: ({ turn }) => `numbers ok (${turn})` },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"], title: "Launch" });
    const asked = (await history(thread)).find((m) => m.text === "Check the numbers.")!;
    assert(asked.subthread);
    assertEquals(await turns("helper"), [asked.subthread]);
    const [first] = calls.filter((c) => c.agent === "helper");
    // The line in its prompt: where it is, what opened it, and how to post up.
    assertMatch(
      first.instructions!,
      /You're in a subthread of "Launch", opened from lead's message "Check the numbers."\. Your answers stay in it\. Messages before "\[subthread starts here\]" are from the thread it hangs from\. To post in the thread it hangs from, send_message with in: "parent"\./,
    );
    // What it inherited, then the marker, before the message that opened it.
    assertEquals(first.messages.map(text), ["ana → lead: go", STARTS, "lead: Check the numbers."]);
    // The lead, back home, isn't in a subthread: it's told it's in the main conversation, where
    // the helper doesn't read; the reply says where it was written. The helper isn't told so.
    const lead = calls.filter((c) => c.agent === "lead");
    assert(lead.every((c) => !c.instructions?.includes("You're in a subthread")));
    assert(lead.every((c) => c.instructions?.includes(MAIN)));
    assert(!first.instructions!.includes(MAIN));
    assertEquals(
      text(lead[1].messages.at(-1)!),
      `[in subthread ${asked.subthread} "Check the numbers."] helper: numbers ok (0)`,
    );
    // Later in the subthread the marker stays where it starts.
    await send({ thread: asked.subthread, text: "@helper and the tax?", from: "ana" });
    const again = calls.filter((c) => c.agent === "helper")[1].messages.map(text);
    assertEquals(again, [
      "ana → lead: go",
      STARTS,
      "lead: Check the numbers.",
      "numbers ok (0)",
      "ana: @helper and the tax?",
    ]);
    await runtime.close();
  },
);

each(
  'in: "parent" posts in the thread a subthread hangs from: who it\'s for runs there, and the reply comes back to the subthread',
  async (make) => {
    const { calls, runtime, send, history, turns } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ turn, last }) =>
          turn === 0
            ? { send: [{ to: "helper", text: "Check the numbers.", in: "subthread" }] }
            : `Done: ${text(last)}`,
      },
      helper: {
        tools: ["send_message"],
        script: ({ turn, last }) =>
          turn === 0
            ? { send: [{ to: "scout", text: "What's the total?", in: "parent" }] }
            : `Total: ${text(last)}`,
      },
      scout: { script: () => "42" },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
    const main = await history(thread);
    const asked = main.find((m) => m.text === "Check the numbers.")!;
    // Said in the main thread, by the helper working in the subthread; the scout answered there.
    const up = main.find((m) => m.text === "What's the total?")!;
    assertEquals([up.thread, up.from, up.to, up.subthread], [
      thread,
      "helper",
      ["scout"],
      undefined,
    ]);
    assertEquals(await turns("scout"), [thread]);
    assertEquals(main.find((m) => m.replyTo === up._id)?.from, "scout");
    // What the helper was told, and where its run resumed: in the subthread, with the reply
    // labelled.
    const step = (await history(asked.subthread!)).find((m) => m.from === "helper" && m.private)!;
    assertMatch(
      String((step.toolCalls as Step[])[0].output),
      /^Sent to scout in the thread this subthread hangs from/,
    );
    assertEquals(new Set(await turns("helper")), new Set([asked.subthread]));
    const resumed = calls.filter((c) => c.agent === "helper")[1];
    assertEquals(text(resumed.messages.at(-1)!), "[in the main conversation] scout: 42");
    // And the lead got the helper's answer, from the subthread.
    assertEquals(
      main.at(-1)!.text,
      `Done: [in subthread ${asked.subthread} "Check the numbers."] helper: Total: ` +
        "[in the main conversation] scout: 42",
    );
    await runtime.close();
  },
);

each('in: "parent" outside a subthread is refused, and nothing is sent', async (make) => {
  const { runtime, send, history, turns } = await start(make, {
    lead: {
      tools: ["send_message"],
      script: ({ turn, last }) =>
        turn === 0
          ? { send: [{ to: "helper", text: "Check.", in: "parent" }] }
          : `Told: ${text(last)}`,
    },
    helper: { script: () => "checked" },
  });
  const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
  const said = await history(thread);
  assertEquals(said.filter((m) => m.text === "Check.").length, 0);
  assertEquals(await turns("helper"), []);
  assertEquals(
    said.at(-1)!.text,
    "Told: Not sent: you're not in a subthread, and in: parent posts in the thread a " +
      "subthread hangs from. To post here, leave in out.",
  );
  await runtime.close();
});

/** The id of the subthread a text names (`[subthread <id>]`, a send's result), if any. */
const subIn = (said: string) => said.match(/subthread,? ([^\s;,"\]]+:sub)/)?.[1];

/** `said`, after `ms`. */
const wait = (ms: number, said: string) =>
  new Promise<string>((r) => setTimeout(() => r(said), ms));

/** Every message of `a` is `b`'s, in order, from the start: `b` only grew at its end. */
function grewFrom(a: LlmMessage[], b: LlmMessage[]) {
  // Where a request's cache point is (its end, `cache`) is the request's, not what it says.
  const said = (list: LlmMessage[]) => list.map(({ cache: _, ...m }) => m);
  assert(a.length <= b.length, `shrank: ${a.length} → ${b.length}`);
  assertEquals(said(b.slice(0, a.length)), said(a));
}

each(
  "a subthread an agent opens shows by its id: on its message for others, in the sender's result",
  async (make) => {
    const { runtime, calls, send, history } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ turn, last }) =>
          turn === 0
            ? { send: [{ to: "helper", text: "Check the numbers.", in: "subthread" }] }
            : `Done: ${text(last)}`,
      },
      helper: { script: () => "numbers ok" },
      scout: { script: ({ turn }) => `seen ${turn}` },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
    const sub = (await history(thread)).find((m) => m.text === "Check the numbers.")!.subthread!;
    // The lead's step says where it went.
    const step = (await history(thread)).find((m) => m.from === "lead" && m.private)!;
    assertEquals(subIn(String((step.toolCalls as Step[])[0].output)), sub);
    // Another agent here reads the message with the subthread hanging from it.
    await send({ thread, text: "@scout anything?", from: "ana" });
    const [seen] = calls.filter((c) => c.agent === "scout").map((c) => c.messages.map(text));
    assert(seen.includes(`lead → helper: Check the numbers. [subthread ${sub}]`), seen.join("\n"));
    // In the subthread itself, the message that opened it has no mark: its line says where it is.
    const there = calls.find((c) => c.agent === "helper")!.messages.map(text);
    assert(there.includes("lead: Check the numbers."), there.join("\n"));
    await runtime.close();
  },
);

each(
  "a subthread a person opens under an older message shows by its first reply, where it came: " +
    "what agents were sent before stays as it was",
  async (make) => {
    const { runtime, calls, send, history } = await start(make, {
      lead: { script: ({ turn }) => `plan v${turn}` },
      scout: { script: ({ turn }) => `noted ${turn}` },
    });
    const { thread } = await send({ text: "@lead plan it", from: "ana" });
    await send({ thread, text: "@scout keep an eye", from: "ana" });
    const plan = (await history(thread)).find((m) => m.text === "plan v0")!;
    // A reply under the lead's plan, now that the scout has read it: a subthread opens.
    const { thread: sub } = await send({ under: plan._id, text: "why v0?", from: "ana" });
    await send({ thread, text: "@scout and now?", from: "ana" });
    const scout = calls.filter((c) => c.agent === "scout");
    // The scout's second prompt starts as its first did, and says where the reply came, after.
    grewFrom(scout[0].messages, scout[1].messages);
    assertEquals(scout[0].instructions, scout[1].instructions);
    const later = scout[1].messages.map(text);
    // The message it hangs from is as it was: no mark on it.
    assert(later.includes("lead → ana: plan v0"), later.join("\n"));
    // Only that it started, and who: what's said there stays there.
    assert(
      later.includes(`[in subthread ${sub} "plan v0"] ana started this subthread.`),
      later.join("\n"),
    );
    assertEquals(later.filter((t) => t.includes("why v0?")), []);
    // The message says which reply it was, in that reply's own commit.
    assertEquals(
      (await history(thread)).find((m) => m._id === plan._id)!.firstReply,
      (
        await history(sub)
      ).find((m) => m.text === "why v0?")!._id,
    );
    await runtime.close();
  },
);

each(
  "send_message with a subthread's id says something there: who it's for answers there, and " +
    "the reply comes back",
  async (make) => {
    const { runtime, calls, send, history, turns } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ turn, messages, last }) => {
          if (turn === 0) {
            return { send: [{ to: "helper", text: "Check the numbers.", in: "subthread" }] };
          }
          if (turn === 2) {
            const sub = messages.map(text).map(subIn).find(Boolean)!;
            return { send: [{ to: "helper", text: "And the tax?", thread: sub }] };
          }
          return `Done: ${text(last)}`;
        },
      },
      helper: { script: ({ turn }) => `helper ${turn}` },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
    const sub = (await history(thread)).find((m) => m.text === "Check the numbers.")!.subthread!;
    await send({ thread, text: "@lead the tax too", from: "ana" });
    const tax = (await history(sub)).find((m) => m.text === "And the tax?")!;
    assertEquals([tax.thread, tax.from, tax.to, tax.mode], [sub, "lead", ["helper"], "await"]);
    assertEquals(await turns("helper"), [sub, sub]);
    // The helper read it there, after what it said before.
    const helper = calls.filter((c) => c.agent === "helper");
    assertEquals(helper[1].messages.slice(-2).map(text), ["helper 0", "lead: And the tax?"]);
    // The lead's result said where; its answer has the reply, labelled.
    const step = (await history(thread)).filter((m) => m.from === "lead" && m.private).at(-1)!;
    assertEquals(
      String((step.toolCalls as Step[])[0].output),
      `Sent to helper in subthread ${sub}; you'll have the reply before you continue.`,
    );
    assertEquals(
      (await history(thread)).at(-1)!.text,
      `Done: [in subthread ${sub} "Check the numbers."] helper: helper 1`,
    );
    await runtime.close();
  },
);

each(
  "an agent sends itself work in subthreads: other runs of it take each on, beside each other, " +
    "and their answers come back to it",
  async (make) => {
    const { runtime, calls, send, history, turns } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ messages, last }) => {
          const said = text(last);
          // A run of it given a task: it does it.
          const task = said.match(
            /^Your lead \(you, in the main conversation\) asks: Research (\w+)$/,
          )?.[1];
          if (task) return `${task} done`;
          // Its first run, asked by ana: two tasks, in parallel.
          if (said === "ana: go") {
            return {
              send: [
                { to: "lead", text: "Research A", in: "subthread" },
                { to: "lead", text: "Research B", in: "subthread" },
              ],
            };
          }
          // Back with both answers.
          return `Both: ${messages.slice(-2).map(text).join(" | ")}`;
        },
      },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
    const main = await history(thread);
    const [a, b] = ["Research A", "Research B"].map((t) => main.find((m) => m.text === t)!);
    assertEquals([a.from, a.to, a.mode], ["lead", ["lead"], "await"]);
    // A run of it in each subthread, and its first again here, once both answered.
    assertEquals(new Set(await turns("lead")), new Set([thread, a.subthread, b.subthread]));
    const copy = calls.find((c) =>
      text(c.messages.at(-1)!) === "Your lead (you, in the main conversation) asks: Research A"
    )!;
    // It reads the task as sent to it, after what it inherited and the marker; its line says
    // it's its own message.
    assertEquals(copy.messages.at(-2)!, { role: "user", text: STARTS });
    assertMatch(copy.instructions!, /opened from your message "Research A"/);
    // The answers went to it, back home, labelled with where they were written.
    const answers = (await history(a.subthread!)).filter((m) => m.replyTo === a._id);
    assertEquals(answers.map((m) => [m.from, m.to, m.text]), [["lead", ["lead"], "A done"]]);
    // Both came back, each labelled with where it was written, in the order they finished: the
    // two runs go beside each other, so either may be first.
    const both = String(
      main.length < (await history(thread)).length
        ? (await history(thread)).at(-1)!.text
        : main.at(-1)!.text,
    );
    assertMatch(both, /^Both: /);
    assertEquals(both.slice("Both: ".length).split(" | ").sort(), [
      `[in subthread ${a.subthread}] lead · Research A (your copy): A done`,
      `[in subthread ${b.subthread}] lead · Research B (your copy): B done`,
    ]);
    // Its first run's prompt only grew: what it had been sent stayed as it was.
    const first = calls.filter((c) =>
      c.agent === "lead" && c.instructions === calls[0].instructions
    );
    grewFrom(first[0].messages, first.at(-1)!.messages);
    await runtime.close();
  },
);

each(
  "messaging yourself here is still refused",
  async (make) => {
    const { runtime, send, history, turns } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ turn, last }) =>
          turn === 0 ? { send: [{ to: "lead", text: "Note to self." }] } : `Told: ${text(last)}`,
      },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
    const said = await history(thread);
    assertEquals(said.filter((m) => m.text === "Note to self.").length, 0);
    assertEquals(await turns("lead"), [thread]);
    assertMatch(said.at(-1)!.text!, /^Told: Not sent: you can't message yourself here\./);
    await runtime.close();
  },
);

each(
  "a run in a subthread an agent opened reads the same conversation whenever the step that " +
    "opened it commits: not that step, nor what it did beside the message",
  async (make) => {
    const { runtime, calls, send } = await start(
      make,
      {
        lead: {
          tools: ["send_message", "slow"],
          script: ({ last, messages }) => {
            const said = text(last);
            // The run in the subthread asks a helper, and resumes with its reply.
            if (said === "Your lead (you, in the main conversation) asks: Research A") {
              return { send: [{ to: "helper", text: "help me" }] };
            }
            if (
              messages.some((m) =>
                text(m) === "Your lead (you, in the main conversation) asks: Research A"
              )
            ) return "A done";
            // Its first run sends it, beside a slow tool: its step commits once that's back.
            if (said === "ana: go") {
              return {
                send: [{ to: "lead", text: "Research A", in: "subthread" }],
                use: [{ name: "slow" }],
              };
            }
            return `Back: ${said}`;
          },
        },
        // The helper takes longer: the run in the subthread resumes after the step committed.
        helper: {
          tools: ["slower"],
          script: ({ turn }) => turn === 0 ? { use: [{ name: "slower" }] } : "helped",
        },
      },
      {},
      {
        slow: tool({ description: "Takes a while", run: () => wait(200, "slow done") }),
        slower: tool({ description: "Takes longer", run: () => wait(400, "slower done") }),
      },
    );
    await send({ text: "go", from: "ana", to: ["lead"] });
    const there = calls.filter((c) =>
      c.agent === "lead" &&
      c.messages.some((m) =>
        text(m) === "Your lead (you, in the main conversation) asks: Research A"
      )
    );
    assertEquals(there.length, 2);
    // Its second prompt starts as its first did, and neither has the step that sent it.
    grewFrom(there[0].messages, there[1].messages);
    for (const c of there) {
      const inherited = c.messages.slice(0, c.messages.findIndex((m) => text(m) === STARTS));
      assertEquals(inherited.filter((m) => "toolCalls" in m && m.toolCalls?.length), []);
    }
    await runtime.close();
  },
);

each(
  "an agent may send itself work in a thread its subthread hangs from, at any level: a run of " +
    "it waiting there doesn't stop it",
  async (make) => {
    const { runtime, send, history } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ last, messages }) => {
          const said = text(last);
          if (said === "ana: go") return { send: [{ to: "lead", text: "Outer", in: "subthread" }] };
          if (said.endsWith(": Outer")) {
            return { send: [{ to: "lead", text: "Inner", in: "subthread" }] };
          }
          // In the inner one: back to the outer one, by its id, and to the top, by in: parent
          // twice over (its own parent first).
          if (said.endsWith(": Inner")) {
            const outer = JSON.stringify(messages).match(/in a new subthread, ([^\s;"]+:sub)/)?.[1];
            return { send: [{ to: "lead", text: "Up there", thread: outer }] };
          }
          if (said.endsWith(": Up there")) {
            return { send: [{ to: "lead", text: "Up top", in: "parent" }] };
          }
          if (said.endsWith(": Up top")) return "top done";
          return `Back: ${said}`;
        },
      },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
    const main = await history(thread);
    const outer = main.find((m) => m.text === "Outer")!.subthread!;
    const there = (await history(outer)).find((m) => m.text === "Up there")!;
    assertEquals([there.from, there.to, there.mode], ["lead", ["lead"], "await"]);
    const top = main.find((m) => m.text === "Up top")!;
    assertEquals([top.thread, top.from, top.to], [thread, "lead", ["lead"]]);
    // Each was answered, and every run of it finished: the first one too, last.
    assertEquals(main.find((m) => m.replyTo === top._id)!.text, "top done");
    assert((await history(outer)).some((m) => m.replyTo === there._id), "Up there unanswered");
    assertMatch(
      main.at(-1)!.text!,
      /^Back: \[in subthread \S+\] lead · Outer \(your copy\): Back:/,
    );
    await runtime.close();
  },
);
