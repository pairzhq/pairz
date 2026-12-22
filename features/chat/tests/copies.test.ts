/**
 * An agent's copies, and work that ends later: what went wrong when North ran a
 * copy of itself in a subthread (22 Dec 2026).
 *
 * - A turn a job's end wakes answers whoever the run that started the job
 *   answered, not nobody (lib/delivery.ts `askedOf`).
 * - Word an agent sends along the way, to a run waiting on its answer, doesn't
 *   start another run of the waiting agent: it reads it as it resumes.
 * - A later answer to what a run asked, waiting (it went on with an earlier
 *   one), still reaches it, and what it then says goes on up to whoever it was
 *   working for.
 * - A brief to a copy reads as its lead's ask in the subthread, and the copy's
 *   answer as the copy's, labelled `<agent> · <subthread>`, where the lead is.
 *
 * Agents run a scripted model; a job is a tool whose end the system tells, as
 * the computers feature does (`chat.notice`, with the run that started it).
 */
import { assert, assertEquals } from "@std/assert";
import { createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import { type Agent, chat, type ChatSettings, type Message, type Step, tool } from "../mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";

type Move = string | {
  text?: string;
  send?: Record<string, unknown>[];
  use?: { name: string; input?: Record<string, unknown> }[];
};
type Script = (seen: { messages: LlmMessage[]; last: LlmMessage; turn: number }) => Move;

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: memoryStore,
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
};

const each = (name: string, fn: (make: () => Store | Promise<Store>) => Promise<void>) => {
  for (const [store, make] of Object.entries(stores)) test(`${store}: ${name}`, () => fn(make));
};

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

/**
 * `job`: a job that ends a moment after its call, told as the computers feature tells one: a
 * notice from the system, at home, replying to the call, naming the run that started it.
 */
const job = tool({
  description: "Starts a job; you're told when it ends.",
  run: async (_input: Record<string, unknown>, ctx) => {
    await ctx.as().schedule("chat.notice", {
      of: `job:${ctx.callId}`,
      replyTo: ctx.callId,
      run: ctx.turn,
      agent: ctx.agent,
      thread: ctx.thread,
      ...(ctx.in ? { in: ctx.in } : {}),
      hops: ctx.hops ?? 0,
      text: "Job check ended, with exit code 0: the claim held.",
      via: { kind: "job", name: "check" },
    }, { at: Date.now() + 150, id: `job:${ctx.callId}` });
    return "Started job check: you'll be told when it ends.";
  },
});

async function start(
  make: () => Store | Promise<Store>,
  cast: Record<string, Omit<Agent, "instructions" | "model"> & { script: Script }>,
  settings: ChatSettings = {},
) {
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
      tools: { job },
    },
    adapters: { llm: { script } },
  });
  const store = await make();
  const runtime = await createRuntime({ store, features: [models, chat, app], executors: 2 });
  const history = (thread: string) => runtime.query<Message[]>("message.history", { thread });
  const send = async (input: Record<string, unknown>) => {
    const sent = await runtime.call<{ thread: string; message: string }>("chat.send", input);
    await runtime.idle();
    return sent;
  };
  /** Each agent's runs: those its turns started, not resumed (`turn`), with where and why. */
  const runs = async (agent: string) =>
    (await store.events(0))
      .filter((e) => e.type === "turn.requested" && e.data.agent === agent && !e.data.turn)
      .map((e) => ({
        thread: e.data.thread as string,
        trigger: e.data.trigger as string,
        notified: !!e.data.notified,
      }));
  /** Until `check` holds (a job's end comes on its timer), or fails after a while. */
  const until = async (check: () => Promise<boolean>, what: string) => {
    for (let i = 0; i < 300; i++) {
      await runtime.idle();
      if (await check()) return;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`Never: ${what}`);
  };
  return { runtime, calls, send, history, runs, until };
}

each("a turn a job's end wakes answers whoever its run was answering", async (make) => {
  const { runtime, send, history, until } = await start(make, {
    helper: {
      tools: ["job"],
      script: ({ last }) => {
        const said = text(last);
        if (said === "ana: check the claim") return { use: [{ name: "job" }] };
        if (said.includes("the claim held")) return "The claim held.";
        return "Started the check; results soon.";
      },
    },
  });
  const { thread, message } = await send({
    text: "check the claim",
    from: "ana",
    to: ["helper"],
  });
  await until(
    async () => (await history(thread)).some((m) => m.text === "The claim held."),
    "the result",
  );
  const said = await history(thread);
  const first = said.find((m) => m.text === "Started the check; results soon.")!;
  const result = said.find((m) => m.text === "The claim held.")!;
  // Both answer Ana's message, to her: the result too, not nobody.
  assertEquals([first.to, first.replyTo], [["ana"], message]);
  assertEquals([result.to, result.replyTo], [["ana"], message]);
  await runtime.close();
});

each(
  "word along the way doesn't start another run of an agent waiting on its sender",
  async (make) => {
    const { runtime, calls, send, history, runs } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ last }) => {
          const said = text(last);
          if (said === "ana: go") return { send: [{ to: "helper", text: "Check it." }] };
          return `Lead: ${said}`;
        },
      },
      helper: {
        tools: ["send_message"],
        script: ({ turn }) =>
          turn === 0
            ? { send: [{ to: "lead", text: "Quick update: halfway.", mode: "notify" }] }
            : "Checked.",
      },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
    const said = await history(thread);
    // One run of the lead: ana's. The update didn't start another beside the one waiting.
    assertEquals((await runs("lead")).length, 1);
    // It read the update as it resumed, with the answer, and answered Ana once.
    const resumed = calls.filter((c) => c.agent === "lead").at(-1)!;
    assert(resumed.messages.some((m) => text(m).includes("Quick update: halfway.")));
    assertEquals(said.filter((m) => m.from === "lead" && m.to.includes("ana")).length, 1);
    assertEquals(said.at(-1)!.text, "Lead: helper: Checked.");
    await runtime.close();
  },
);

each(
  "a copy asks an agent who sends word, answers early, and finishes after a job: the lead gets " +
    "the result, the brief runs once, and nothing runs twice",
  async (make) => {
    const BRIEF = "Your lead (you, in the main conversation) asks: Check the claim.";
    const { runtime, calls, send, history, runs, until } = await start(make, {
      lead: {
        tools: ["send_message"],
        script: ({ last, messages }) => {
          const said = text(last);
          if (said === "ana: go") {
            return { send: [{ to: "lead", text: "Check the claim.", in: "subthread" }] };
          }
          // The copy, given the brief: it asks the helper.
          if (said === BRIEF) return { send: [{ to: "helper", text: "Run the check." }] };
          // The copy, with what the helper answered.
          if (messages.some((m) => text(m) === BRIEF)) return `Copy: ${said}`;
          // The lead, with what its copy answered.
          return `Lead: ${said}`;
        },
      },
      helper: {
        tools: ["send_message", "job"],
        script: ({ last, turn }) => {
          const said = text(last);
          if (said.includes("the claim held")) return "The claim held.";
          if (turn === 0) {
            return {
              send: [{ to: "lead", text: "Quick update: running it.", mode: "notify" }],
              use: [{ name: "job" }],
            };
          }
          return "Started; results soon.";
        },
      },
    });
    const { thread } = await send({ text: "go", from: "ana", to: ["lead"] });
    const main = () => history(thread);
    await until(
      async () =>
        (await main()).some((m) => m.to.includes("ana") && /claim held/.test(m.text ?? "")),
      "the result, to Ana",
    );
    const said = await main();
    const brief = said.find((m) => m.text === "Check the claim.")!;
    const sub = brief.subthread!;
    // The lead was told it handed the brief to its copy, by name.
    const step = said.find((m) => m.from === "lead" && m.private)!;
    assert(
      String((step.toolCalls as Step[])[0].output).startsWith(
        `Handed to your copy (lead · Check the claim.) in a new subthread, ${sub}: `,
      ),
    );
    // The brief ran once: one run of the copy took it on, no run read it as its own task again,
    // and the helper's word along the way started no run: the lead's runs are Ana's and the copy's.
    assertEquals(
      calls.filter((c) => c.agent === "lead" && text(c.messages.at(-1)!) === BRIEF).length,
      1,
    );
    const fresh = (await runs("lead")).filter((r) => !r.notified);
    assertEquals(fresh.map((r) => r.thread), [thread, sub]);
    // The result went up: the helper answered the copy's ask, the copy its lead's brief, and the
    // lead Ana; each is labelled as whose it is.
    const there = await history(sub);
    const result = there.find((m) => m.text === "The claim held.")!;
    const ask = there.find((m) => m.text === "Run the check.")!;
    assertEquals([result.to, result.replyTo], [["lead"], ask._id]);
    const relayed = there.find((m) => m.from === "lead" && /claim held/.test(m.text ?? ""))!;
    assertEquals([relayed.to, relayed.replyTo], [["lead"], brief._id]);
    const last = said.filter((m) => m.to.includes("ana")).at(-1)!;
    assertEquals(
      last.text,
      `Lead: [in subthread ${sub}] lead · Check the claim. (your copy): Copy: helper: The claim held.`,
    );
    await runtime.close();
  },
);
