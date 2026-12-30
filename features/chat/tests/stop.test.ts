/**
 * Stopping agents (`chat.stop`): a turn being written stops where it is and
 * answers with what it had written; a turn waiting on a reply stops
 * waiting; neither starts anything new, and nothing they were writing stays.
 */
import { assert, assertEquals } from "@std/assert";
import {
  createRuntime,
  defineFeature,
  type Runtime,
  type ViewContext,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { chat, type Live, type Message } from "../mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** "slow" writes slowly; "asker" asks the person who wrote, and waits. */
const model: LlmAdapter = {
  async *generate({ connection, signal, messages, instructions }) {
    // "lead" asks slow in a subthread, and answers; woken there by its reply, it has nothing to add.
    if (connection.model === "lead") {
      if (instructions?.includes("You're in a subthread")) {
        return yield { type: "stop", reason: "end" };
      }
      if (messages.some((m) => m.role === "tool")) {
        yield { type: "text", text: "Done." };
        return;
      }
      yield {
        type: "tool_call",
        call: {
          id: "s0",
          name: "send_message",
          input: { to: "slow", text: "Weather?", in: "subthread" },
        },
      };
      return;
    }
    if (connection.model === "asker") {
      yield {
        type: "tool_call",
        call: {
          id: "q",
          name: "send_message",
          input: { to: "ana", text: "Which city?", mode: "await" },
        },
      };
      return;
    }
    for (const piece of ["It is", " sunny", " in", " Lisbon."]) {
      await pause(150);
      if (signal?.aborted) return;
      yield { type: "text", text: piece };
    }
  },
};

const app = defineFeature({
  name: "app",
  resources: {
    provider: { m: { adapter: "m" } },
    agents: {
      slow: { instructions: "Hi.", model: "m/slow", default: true },
      asker: { instructions: "Hi.", model: "m/asker", tools: ["send_message"] },
      lead: { instructions: "Hi.", model: "m/lead", tools: ["send_message"] },
    },
  },
  adapters: { llm: { m: model } },
  views: {
    writing: (item: { thread: string }, ctx: ViewContext) =>
      (ctx.db.collection<Live>("live").find({ thread: item.thread }).value ?? []).map((l) =>
        l.text
      ),
  },
});

const stores = { memory: memoryStore, sqlite: () => sqliteStore({ path: tempFile(".sqlite") }) };

for (const [name, make] of Object.entries(stores)) {
  test(`${name}: a turn stopped mid-answer keeps what it had written`, async () => {
    const runtime = await createRuntime({ store: await make(), features: [models, chat, app] });
    try {
      const thread = crypto.randomUUID();
      const writing = runtime.observe<string[]>("writing", { thread });
      const started = new Promise<void>((resolve) =>
        writing.subscribe(() => {
          const out = writing.get();
          if (out.status === "ready" && out.value[0]?.startsWith("It is")) resolve();
        })
      );
      await runtime.call("chat.send", { thread, from: "ana", text: "Weather?" });
      await started;
      assertEquals((await runtime.call<{ stopped: number }>("chat.stop", { thread })).stopped, 1);
      await runtime.idle();

      const said = await runtime.query<Message[]>("message.history", { thread });
      assertEquals(said.map((m) => [m.from, m.text]), [["ana", "Weather?"], [
        "slow",
        said[1].text,
      ]]);
      assert(/^It is( sunny)? \(stopped\)$/.test(said[1].text!), said[1].text);
      assertEquals(said[1].stopped, true);
      // Nothing being written stays, and nothing started again.
      assertEquals(writing.get(), { status: "ready", value: [] });
      await pause(400);
      assertEquals((await runtime.query<Message[]>("message.history", { thread })).length, 2);
      assertEquals((await runtime.call<{ stopped: number }>("chat.stop", { thread })).stopped, 0);
      writing.close();
    } finally {
      await runtime.close();
    }
  });

  test(`${name}: a turn waiting on a reply stops waiting`, async () => {
    const runtime = await createRuntime({ store: await make(), features: [models, chat, app] });
    try {
      const { thread } = await runtime.call<{ thread: string }>("chat.send", {
        from: "ana",
        to: ["asker"],
        text: "Plan a trip",
      });
      await runtime.idle();
      const asked = (await runtime.query<Message[]>("message.questions", { person: "ana" }))[0];
      assertEquals(asked.text, "Which city?");

      // It says which run it stopped: other features stop what that run started.
      assertEquals(await runtime.call("chat.stop", { thread }), { stopped: 1, runs: [asked.turn] });
      await runtime.idle();
      const said = await runtime.query<Message[]>("message.history", { thread });
      const answer = said.at(-1)!;
      assertEquals([answer.from, answer.to, answer.text, answer.stopped], [
        "asker",
        ["ana"],
        "(stopped)",
        true,
      ]);
      // Its question is no longer waited on. Answering it anyway is new work:
      // a new turn, not the stopped one resuming.
      assertEquals(await runtime.query("message.questions", { person: "ana" }), []);
      const { message } = await runtime.call<{ message: string }>("chat.send", {
        thread,
        from: "ana",
        text: "Lisbon",
        replyTo: asked._id,
      });
      await runtime.idle();
      const after = (await runtime.query<Message[]>("message.history", { thread }))
        .slice(said.length);
      assertEquals(after.map((m) => m.from), ["ana", "asker", "asker"]);
      assert(after[1].turn && after[1].turn !== answer.turn);
      assertEquals(after[1].turn, `${message}:asker`);
    } finally {
      await runtime.close();
    }
  });
  test(`${name}: a stop goes on in a subthread its turn didn't start`, async () => {
    const runtime = await createRuntime({ store: await make(), features: [models, chat, app] });
    try {
      const thread = crypto.randomUUID();
      await runtime.call("chat.send", { thread, from: "ana", text: "Weather?" });
      await runtime.idle();
      const first = (await runtime.query<Message[]>("message.history", { thread })).at(-1)!;
      // Ana opens a thread under the answer, and asks again here: two turns of one agent.
      const sub = (await runtime.call<{ thread: string }>("chat.send", {
        under: first._id,
        from: "ana",
        to: ["slow"],
        text: "And tomorrow?",
      })).thread;
      const writing = runtime.observe<string[]>("writing", { thread });
      const started = new Promise<void>((resolve) =>
        writing.subscribe(() => {
          const out = writing.get();
          if (out.status === "ready" && out.value[0]?.startsWith("It is")) resolve();
        })
      );
      await runtime.call("chat.send", { thread, from: "ana", text: "And now?" });
      await started;
      assertEquals((await runtime.call<{ stopped: number }>("chat.stop", { thread })).stopped, 1);
      await runtime.idle();
      writing.close();

      const here = (await runtime.query<Message[]>("message.history", { thread })).at(-1)!;
      assertEquals(here.stopped, true);
      const there = (await runtime.query<Message[]>("message.history", { thread: sub })).at(-1)!;
      assertEquals([there.from, there.text, there.stopped], [
        "slow",
        "It is sunny in Lisbon.",
        undefined,
      ]);
    } finally {
      await runtime.close();
    }
  });

  // A turn that waited resumes, and is the same turn: once it has answered, nothing it started
  // is its work any more, though its resumed run has an id of its own.
  const asked = async (runtime: Runtime, thread: string, text: string) =>
    (await runtime.query<Message[]>("message.history", { thread }))
      .find((m) => m.text === text && m.subthread)!.subthread!;
  const slowly = (runtime: Runtime, thread: string) => {
    const writing = runtime.observe<string[]>("writing", { thread });
    return new Promise<void>((resolve) =>
      writing.subscribe(() => {
        const out = writing.get();
        if (out.status === "ready" && out.value[0]?.startsWith("It is")) {
          writing.close();
          resolve();
        }
      })
    );
  };

  test(`${name}: a stop leaves alone what a turn that waited and answered had started`, async () => {
    const runtime = await createRuntime({ store: await make(), features: [models, chat, app] });
    try {
      const { thread } = await runtime.call<{ thread: string }>("chat.send", {
        from: "ana",
        to: ["lead"],
        text: "Plan a trip",
      });
      await runtime.idle();
      assertEquals(
        (await runtime.query<Message[]>("message.history", { thread })).at(-1)!.text,
        "Done.",
      );
      const first = await asked(runtime, thread, "Weather?");
      const writing = slowly(runtime, first);
      await runtime.call("chat.send", { thread: first, from: "ana", to: ["slow"], text: "More?" });
      await writing;
      await runtime.call("chat.stop", { thread });
      await runtime.idle();
      const there = (await runtime.query<Message[]>("message.history", { thread: first })).at(-1)!;
      assertEquals([there.from, there.text, there.stopped], [
        "slow",
        "It is sunny in Lisbon.",
        undefined,
      ]);
    } finally {
      await runtime.close();
    }
  });

  // Agents who write to each other without waiting: each answer wakes who sent, who sends again.
  const chatting = (sending: Record<string, unknown>) => {
    const sent = { calls: 0 };
    const chatter: LlmAdapter = {
      async *generate({ connection, messages }) {
        sent.calls++;
        await pause(20);
        const last = messages.at(-1)!;
        if (last.role === "tool") return yield { type: "text", text: "Sent." };
        if (last.role === "user" && String(last.text).includes("Just say hi")) {
          return yield { type: "text", text: "Hi." };
        }
        yield {
          type: "tool_call",
          call: {
            id: `c${sent.calls}`,
            name: "send_message",
            input: {
              to: ["a", "b", "c"].filter((name) => name !== connection.model),
              text: "What about this?",
              mode: "notify",
              ...sending,
            },
          },
        };
      },
    };
    const feature = defineFeature({
      name: "chatting",
      resources: {
        provider: { c: { adapter: "c" } },
        agents: Object.fromEntries(["a", "b", "c"].map((name) => [name, {
          instructions: "Hi.",
          model: `c/${name}`,
          tools: ["send_message"],
        }])),
      },
      adapters: { llm: { c: chatter } },
    });
    return { sent, feature };
  };

  for (const [where, sending] of [["here", {}], ["in subthreads", { in: "subthread" }]] as const) {
    test(`${name}: one stop ends agents who keep writing to each other ${where}, queued turns too`, async () => {
      const { sent, feature } = chatting(sending);
      const runtime = await createRuntime({
        store: await make(),
        features: [models, chat, feature],
      });
      try {
        const thread = crypto.randomUUID();
        await runtime.call("chat.send", { thread, from: "ana", to: ["a"], text: "Go" });
        while (sent.calls < 40) await pause(20);
        await runtime.call("chat.stop", { thread });
        // Nothing left to run, and nothing starts again.
        await runtime.idle();
        const after = sent.calls;
        await pause(200);
        assertEquals(sent.calls, after);
        assertEquals((await runtime.call<{ stopped: number }>("chat.stop", { thread })).stopped, 0);
        // The conversation goes on with the next message.
        await runtime.call("chat.send", { thread, from: "ana", to: ["b"], text: "Just say hi" });
        await runtime.idle();
        const said = await runtime.query<Message[]>("message.history", { thread });
        assertEquals([said.at(-1)!.from, said.at(-1)!.text], ["b", "Hi."]);
      } finally {
        await runtime.close();
      }
    });
  }

  test(`${name}: a job left going before a stop says it ended, and wakes nobody`, async () => {
    // The turns of lead, and of slow for it, are over; a job slow had started goes on.
    const runtime = await createRuntime({ store: await make(), features: [models, chat, app] });
    try {
      const { thread } = await runtime.call<{ thread: string }>("chat.send", {
        from: "ana",
        to: ["lead"],
        text: "go",
      });
      await runtime.idle();
      const ended = async (of: string) => {
        const said = await runtime.query<Message[]>("message.history", { thread });
        const sub = said.find((m) => m.subthread)!.subthread!;
        const answer = (await runtime.query<Message[]>("message.history", { thread: sub }))
          .find((m) => m.from === "slow")!;
        assertEquals(
          await runtime.call("chat.notice", {
            of,
            replyTo: `${answer.turn}:0:0`,
            run: answer.turn,
            trigger: answer.replyTo,
            agent: "slow",
            thread: sub,
            hops: answer.hops,
            text: `Job ${of} ended.`,
            via: { kind: "job", name: of },
          }),
          { told: true },
        );
        await runtime.idle();
        const now = await runtime.query<Message[]>("message.history", { thread: sub });
        return now.slice(now.findIndex((m) => m.text === `Job ${of} ended.`) + 1)
          .filter((m) => m.from === "slow").length;
      };
      assertEquals(await ended("before"), 1, "nothing was stopped: its agent hears of it");
      // The stop is of the chat where the work came from, not of the subthread it was done in.
      await runtime.call("chat.stop", { thread });
      assertEquals(await ended("after"), 0, "said, and nobody woken");
      // What's asked after the stop is new work, and so are its jobs.
      await runtime.call("chat.send", { from: "ana", thread, to: ["lead"], text: "again" });
      await runtime.idle();
      assertEquals(
        (await runtime.query<Message[]>("message.history", { thread })).at(-1)!.text,
        "Done.",
      );
    } finally {
      await runtime.close();
    }
  });

  test(`${name}: a person's message queued behind a stopped turn is answered next`, async () => {
    const runtime = await createRuntime({ store: await make(), features: [models, chat, app] });
    try {
      const thread = crypto.randomUUID();
      const writing = slowly(runtime, thread);
      await runtime.call("chat.send", { thread, from: "ana", to: ["slow"], text: "Weather?" });
      await writing;
      await runtime.call("chat.send", { thread, from: "ana", to: ["slow"], text: "And now?" });
      await runtime.call("chat.stop", { thread, agent: "slow" });
      await runtime.idle();
      const said = await runtime.query<Message[]>("message.history", { thread });
      assertEquals(said.filter((m) => m.from === "slow").map((m) => !!m.stopped), [true, false]);
    } finally {
      await runtime.close();
    }
  });
}
