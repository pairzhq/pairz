/**
 * A command still running when the agent's terminal call answers comes back
 * when it ends: by the system, in that chat (a notice replying to the call),
 * with how it ended and the end of its output, and the agent takes a turn.
 * Not when it saw the end itself (its own look, or its interrupt); a stop of
 * the run interrupts it, telling nobody; a command done in its first answer
 * keeps nothing. The real computer program, over the web host's socket. And a
 * computer whose program is older than the terminal's wait keeps no job.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { join } from "node:path";
import process from "node:process";
import { type Actor, createRuntime, defineAction, defineFeature } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models from "../../models/mod.ts";
import { chat, type ToolContext } from "../../chat/mod.ts";
import { placeIn } from "../../chat/contract.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import type { Approval, Message } from "../../chat/mod.ts";
import { awaitOf } from "../../chat/lib/awaits.ts";
import { type Computer, computers } from "../mod.ts";
import type { Job } from "../collections/job.ts";
import { tools } from "../lib/tools.ts";
import { startComputer } from "../lib/program/computer.ts";
import { type TerminalResult, WORK } from "../lib/workloads.ts";
import { fakeComputer, host, tempDir, test } from "../../../testing/mod.ts";

const ana: Actor = { kind: "person", id: "ana" };

const app = defineFeature({
  name: "app",
  resources: {
    shared: { thread: {}, message: {} },
    agents: {
      assistant: { instructions: "Hi.", model: "fake/echo", default: true, tools: ["terminal"] },
    },
  },
  actions: {
    // A tool, as an agent's turn would run it (`turn`: with a turn to tell it in).
    "test.tool": defineAction({
      input: {
        type: "object",
        properties: {
          tool: { type: "string" },
          thread: { type: "string" },
          input: { type: "object" },
          turn: { type: "boolean" },
          callId: { type: "string" },
          turnId: { type: "string" },
        },
      },
      allow: () => true,
      run: async (ctx, input) =>
        tools[input.tool!].run(input.input ?? {}, {
          ...await ctx.as().db.collection<{ _id: string; in?: string[] }>("thread")
            .findOne({ _id: input.thread! })
            .then((t) => t?.in ? ctx.as({ ...ctx.actor!, in: placeIn(t) }) : ctx),
          agent: "assistant",
          thread: input.thread!,
          trigger: "test",
          callId: input.callId ?? crypto.randomUUID(),
          ...(input.turn
            ? { ask: () => "asked", turn: input.turnId ?? crypto.randomUUID(), hops: 0 }
            : {}),
        } as ToolContext),
    }),
    // A turn waiting on Ana's answer to its question, as a turn's step parks (a stop finds it).
    "test.parked": defineAction({
      input: {
        type: "object",
        properties: { thread: { type: "string" }, turn: { type: "string" } },
      },
      allow: () => true,
      run: async (ctx, input) => {
        const messages = ctx.as().db.collection("message");
        const [thread, turn, at] = [input.thread!, input.turn!, new Date().toISOString()];
        const step = `${turn}:0`, asked = `${step}:0:question`;
        await messages.insertOne({
          _id: asked,
          thread,
          from: "assistant",
          to: ["ana"],
          text: "Which one?",
          turn,
          mode: "await",
          step,
          home: { thread, trigger: "test", hops: 0 },
          at,
        });
        await messages.insertOne({
          _id: step,
          thread,
          from: "assistant",
          to: [],
          text: "",
          private: true,
          turn,
          toolCalls: [],
          awaits: [awaitOf(asked, "ana")],
          at,
        });
      },
    }),
    "test.records": defineAction({
      input: { type: "object", properties: { collection: { type: "string" } } },
      run: (ctx, input) => ctx.as().db.collection(input.collection!).find({}),
    }),
  },
});

type Rt = Awaited<ReturnType<typeof createRuntime>>;

async function until(check: () => Promise<boolean>, what: string, tries = 1_000) {
  for (let i = 0; i < tries && !await check(); i++) await new Promise((r) => setTimeout(r, 10));
  assert(await check(), what);
}

/** What a test does in Ana's chat: the agent's tools, what it's told, the jobs kept. */
async function chatOf(rt: Rt) {
  const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
  const { thread } = await rt.call<{ thread: string }>("chat.send", {
    text: "hello",
    in: space,
  }, { actor: ana });
  await rt.idle();
  const tool = <R = unknown>(
    name: string,
    input: Record<string, unknown>,
    options: { turn?: boolean; callId?: string; turnId?: string } = {},
  ) =>
    rt.call<R>("test.tool", { tool: name, thread, input, turn: options.turn ?? true, ...options }, {
      actor: ana,
    });
  const records = <T>(collection: string) => rt.call<T[]>("test.records", { collection });
  const told = async (command: string) =>
    (await records<Message>("message")).filter((m) =>
      m.thread === thread && m.via?.kind === "terminal" && m.via.name === command
    );
  const mine = () => rt.query<Computer[]>("computer.mine", {}, { actor: ana });
  // Commands, always: asked once, outside a turn.
  const approve = async () => {
    await tool("terminal", { command: "true" }, { turn: false });
    const [asked] = await rt.query<Approval[]>("approval.pending", {}, { actor: ana });
    await rt.call("chat.approve", { approval: asked._id, answer: "always" }, { actor: ana });
  };
  return { thread, tool, records, told, mine, approve };
}

/** Ana's chat, with the computer program connected to her space. */
async function withProgram(
  fn: (chat: Awaited<ReturnType<typeof chatOf>>, rt: Rt) => Promise<void>,
) {
  const rt = await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, contacts, computers, app],
    transports: [{ type: "websocket", config: { path: "/oxian" } }],
  });
  const listener = await host(rt.hypervisor);
  let computer: Awaited<ReturnType<typeof startComputer>> | undefined;
  try {
    const it = await chatOf(rt);
    const { code } = await rt.call<{ code: string }>("computer.code", {}, { actor: ana });
    computer = await startComputer({
      url: `http://127.0.0.1:${new URL(String(listener.url)).port}`,
      root: join(tempDir(), "Computer"),
      statePath: join(tempDir(), "computer.json"),
      chromium: null,
      log: () => {},
      code,
    });
    await computer.ready;
    await until(async () => (await it.mine())[0]?.online === true, "it came");
    await it.approve();
    await fn(it, rt);
  } finally {
    await computer?.stop();
    await listener.shutdown();
    await rt.close();
  }
}

// bash's commands; the wait itself is the same on Windows.
const posix = (name: string, fn: () => Promise<void>) =>
  test({ name, ignore: process.platform === "win32", fn });

posix("a command still running when its call answers is told at home when it ends", async () => {
  await withProgram(async ({ tool, told, records }, rt) => {
    // Done within its first answer, the common case: answered as it was, and nothing kept.
    const quick = await tool<TerminalResult & { note?: string }>("terminal", {
      command: "echo quick",
    });
    assertEquals([quick.state, quick.stdout, quick.note], ["idle", "quick\n", undefined]);
    assertEquals(await records("job"), []);

    // Still running: its answer says it'll be told.
    const command = "echo one; sleep 1.5; echo two; echo oops >&2; exit 3";
    const long = await tool<TerminalResult & { note?: string }>("terminal", { command }, {
      callId: "long-call",
      turnId: "long-run",
    });
    assertEquals(long.state, "running");
    assertStringIncludes(long.note ?? "", "You'll be told in this chat when it ends");
    // When it ends, it is: by the system, at home, replying to the call that started it.
    await until(async () => (await told(command)).length === 1, "it was told");
    const [notice] = await told(command);
    assertEquals([notice.from, notice.to, notice.replyTo], ["system", ["assistant"], "long-call"]);
    assertStringIncludes(
      notice.text!,
      `Command "${command}" (commandId ${long.commandId}) ended after`,
    );
    assertStringIncludes(notice.text!, "with exit code 3.");
    // The end of what it wrote: all of it here, the first answer's part too.
    assertStringIncludes(notice.text!, "Its output ended with:\n```\none\ntwo\n```");
    assertStringIncludes(notice.text!, "Its errors ended with:\n```\noops\n```");
    // The agent wakes there, and answers what the run that started it was asked.
    await until(
      async () =>
        (await records<Message>("message")).some((m) =>
          m.from === "assistant" && m.replyTo === "test"
        ),
      "the agent answered",
    );
    const [job] = await records<Job>("job");
    assertEquals(
      [job._id, job.kind, job.id, job.run, job.call, job.ended],
      ["long-call", "terminal", long.commandId, "long-run", "long-call", "failed"],
    );
    // Told once, however often it's watched.
    await rt.call("computer.watch", { job: job._id });
    assertEquals((await told(command)).length, 1);
  });
});

posix("no notice when the agent saw the end itself: its own look, or its interrupt", async () => {
  await withProgram(async ({ tool, told, records }) => {
    // It looks again while it's running, and that look answers it done.
    const looked = "sleep 1.5; echo done";
    const first = await tool<TerminalResult>("terminal", { command: looked });
    assertEquals(first.state, "running");
    const seen = await tool<TerminalResult>("terminal", { commandId: first.commandId });
    assertEquals([seen.state, seen.stdout, seen.exitCode], ["idle", "done\n", 0]);

    // It interrupts one.
    const stopped = "sleep 30";
    const nap = await tool<TerminalResult>("terminal", { command: stopped });
    assertEquals(nap.state, "running");
    const interrupted = await tool<TerminalResult>("terminal", {
      commandId: nap.commandId,
      operation: "interrupt",
    });
    assertEquals([interrupted.state, interrupted.interrupted], ["idle", true]);

    // One that ends after them is told, so theirs would have been by now.
    const after = "sleep 1.2";
    assertEquals((await tool<TerminalResult>("terminal", { command: after })).state, "running");
    await until(async () => (await told(after)).length === 1, "the later one was told");
    assertEquals([(await told(looked)).length, (await told(stopped)).length], [0, 0]);
    const outcomes = await records<Job>("job");
    assertEquals(Object.fromEntries(outcomes.map((j) => [j.name, j.ended])), {
      [looked]: "succeeded",
      [stopped]: "stopped",
      [after]: "succeeded",
    });
  });
});

posix("a stop of the run that started a command interrupts it, telling nobody", async () => {
  await withProgram(async ({ thread, tool, told, records }, rt) => {
    const command = "sleep 30";
    const running = crypto.randomUUID();
    const nap = await tool<TerminalResult>("terminal", { command }, { turnId: running });
    assertEquals(nap.state, "running");
    await rt.call("test.parked", { thread, turn: running });
    const stopped = await rt.call<{ runs: string[] }>("chat.stop", { thread }, { actor: ana });
    assertEquals(stopped.runs, [running]);
    // Interrupted on the computer, as the agent would.
    await until(async () => {
      const now = await tool<TerminalResult>("terminal", { commandId: nap.commandId });
      return now.state === "idle" && now.interrupted === true;
    }, "the stopped run's command was interrupted");
    const [job] = await records<Job>("job");
    assertEquals(job.ended, "cancelled");
    await new Promise((r) => setTimeout(r, 300));
    assertEquals((await told(command)).length, 0, "nobody woken");
  });
});

posix(
  "two runs of the agent, in two threads, use the terminal at once: neither sees nor types into " +
    "the other's commands, and a busy shell refuses a new one",
  async () => {
    await withProgram(async ({ tool }, rt) => {
      type Answer = TerminalResult & { error?: { code: string; message: string } };
      const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
      const { thread: other } = await rt.call<{ thread: string }>("chat.send", {
        text: "and here",
        in: space,
      }, { actor: ana });
      await rt.idle();
      // The same agent's run in the other thread (its subthread, say).
      const there = (input: Record<string, unknown>) =>
        rt.call<Answer>("test.tool", { tool: "terminal", thread: other, input, turn: true }, {
          actor: ana,
        });
      const here = (input: Record<string, unknown>) => tool<Answer>("terminal", input);
      // At once: here, a command waiting on its input; there, commands of its own.
      const [waiting, side] = await Promise.all([
        here({ command: 'read -r name; echo "here got $name"' }),
        there({ command: "mkdir -p side && cd side && echo side ran" }),
      ]);
      assertEquals(waiting.state, "running");
      assertEquals([side.state, side.stdout, side.cwd], ["idle", "side ran\n", "side"]);
      // There, a new command runs: it isn't refused, nor typed into the `read` here.
      assertEquals((await there({ command: "echo still mine" })).stdout, "still mine\n");
      // Nor can it see or answer this one's command.
      const peek = await there({ commandId: waiting.commandId, stdin: "intruder\n" });
      assertEquals(peek.error?.code, "not_found");
      // Here, a new command while one runs is refused, never typed into it.
      const busy = await here({ command: "echo second" });
      assertEquals(busy.error?.code, "busy");
      assertStringIncludes(busy.error!.message, waiting.commandId);
      const answered = await here({ commandId: waiting.commandId, stdin: "Ada\n" });
      assertEquals([answered.state, answered.stdout], ["idle", "here got Ada\n"]);
      assertEquals((await here({ command: "pwd" })).cwd, ".");
      assertEquals((await there({ command: "pwd" })).cwd, "side");
    });
  },
);

test("a computer whose program is older than the terminal's wait: as before, no job", async () => {
  const topic = `terminal-notices-test.${crypto.randomUUID()}`;
  const rt = await createRuntime({
    store: memoryStore(),
    features: [models, chat, spaces, identity, contacts, computers, app],
    transports: [{ type: "in-process", config: { topic } }],
  });
  let computer: ReturnType<typeof fakeComputer> | undefined;
  try {
    const { tool, records, mine, approve } = await chatOf(rt);
    const still: TerminalResult = {
      state: "running",
      commandId: "c1",
      stdout: "",
      stderr: "",
      stdoutTruncated: false,
      stderrTruncated: false,
      exitCode: null,
      timedOut: false,
      durationMs: 1000,
      cwd: ".",
    };
    const { code } = await rt.call<{ code: string }>("computer.code", {}, { actor: ana });
    // Its terminal answers a command still running; it serves no wait.
    computer = fakeComputer(topic, `code:${code}`, {
      workloads: {
        [WORK.terminal]: async ({ input }) => {
          await new Response(input).text();
          return new TextEncoder().encode(JSON.stringify(still));
        },
      },
    });
    await computer.worker.ready;
    await until(async () => (await mine())[0]?.online === true, "it came");
    await approve();
    // Answered as it always was: no note, no job, nothing watched.
    assertEquals(await tool("terminal", { command: "npm test" }), still);
    await rt.idle();
    assertEquals(await records("job"), []);
    assertEquals(computer.asked.filter((a) => a.work === WORK.terminalWait), []);
  } finally {
    await computer?.worker.stop().catch(() => {});
    await rt.close();
  }
});
