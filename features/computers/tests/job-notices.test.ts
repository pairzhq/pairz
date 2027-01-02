/**
 * A job an agent starts in a chat tells it when it ends: by the system, in
 * that chat (a notice replying to the call that started it), with how it
 * ended and the end of its output, and the agent takes a turn for its
 * person. Not when it stopped the job itself, nor when it said not to; when
 * its person stops it from the panel, it's told it was stopped; a stop of
 * the run that started it stops it, telling nobody; and a computer that went
 * offline meanwhile, once back, says the job is gone. The real computer
 * program, over the web host's socket.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { readFile } from "node:fs/promises";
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
import { type Computer, computers, type Desk } from "../mod.ts";
import { tools } from "../lib/tools.ts";
import { startComputer } from "../lib/program/computer.ts";
import type { Job } from "../lib/workloads.ts";
import { host, tempDir, test } from "../../../testing/mod.ts";

const ana: Actor = { kind: "person", id: "ana" };

const app = defineFeature({
  name: "app",
  resources: {
    shared: { thread: {}, message: {} },
    agents: {
      assistant: {
        instructions: "Hi.",
        model: "fake/echo",
        default: true,
        tools: ["start_job", "stop_job", "list_jobs"],
      },
    },
  },
  actions: {
    // A tool, as an agent's turn would run it (`turn`: with a turn to ask in, and be told in).
    "test.tool": defineAction({
      input: {
        type: "object",
        properties: {
          tool: { type: "string" },
          thread: { type: "string" },
          input: { type: "object" },
          turn: { type: "boolean" },
          // The tool call's id, when the test asks the same call again (a retried step).
          callId: { type: "string" },
          // The turn it's in, when the test says which (a stop tells finished turns from others).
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
          // Each call its own, in a turn of its own: what a job's call says is its home.
          callId: input.callId ?? crypto.randomUUID(),
          ...(input.turn
            ? { ask: () => "asked", turn: input.turnId ?? crypto.randomUUID(), hops: 0 }
            : {}),
        } as ToolContext),
    }),
    // A turn's answer, as it ends: the turn is over.
    "test.over": defineAction({
      input: {
        type: "object",
        properties: { thread: { type: "string" }, turn: { type: "string" } },
      },
      allow: () => true,
      run: (ctx, input) =>
        ctx.as().db.collection("message").insertOne({
          _id: `${input.turn}:reply`,
          thread: input.thread!,
          from: "assistant",
          text: "done",
          to: ["ana"],
          at: new Date().toISOString(),
        }),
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
    // What the chat holds, and the jobs kept, for the test to look at.
    "test.records": defineAction({
      input: { type: "object", properties: { collection: { type: "string" } } },
      run: (ctx, input) => ctx.as().db.collection(input.collection!).find({}),
    }),
  },
});

async function until(check: () => Promise<boolean>, what: string, tries = 1_000) {
  for (let i = 0; i < tries && !await check(); i++) await new Promise((r) => setTimeout(r, 10));
  assert(await check(), what);
}

// bash's commands; the wait itself is the same on Windows.
test({
  name: "a job tells its agent in the chat when it ends, as the system, and the agent answers",
  ignore: process.platform === "win32",
  fn: async () => {
    const rt = await createRuntime({
      store: memoryStore(),
      features: [models, chat, spaces, identity, contacts, computers, app],
      transports: [{ type: "websocket", config: { path: "/oxian" } }],
    });
    const listener = await host(rt.hypervisor);
    const options = {
      url: `http://127.0.0.1:${new URL(String(listener.url)).port}`,
      root: join(tempDir(), "Computer"),
      statePath: join(tempDir(), "computer.json"),
      chromium: null,
      log: () => {},
    };
    let computer: Awaited<ReturnType<typeof startComputer>> | undefined;
    try {
      const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
      const { thread } = await rt.call<{ thread: string }>("chat.send", {
        text: "hello",
        in: space,
      }, { actor: ana });
      await rt.idle();
      const tool = <R = unknown>(
        name: string,
        input: Record<string, unknown>,
        turn = true,
        callId?: string,
        turnId?: string,
      ) =>
        rt.call<R>("test.tool", { tool: name, thread, input, turn, callId, turnId }, {
          actor: ana,
        });
      const records = <T>(collection: string) => rt.call<T[]>("test.records", { collection });
      const told = async (name: string) =>
        (await records<Message>("message")).filter((m) =>
          m.thread === thread && m.via?.kind === "job" && m.via.name === name
        );

      const { code } = await rt.call<{ code: string }>("computer.code", {}, { actor: ana });
      computer = await startComputer({ ...options, code });
      await computer.ready;
      const mine = () => rt.query<Computer[]>("computer.mine", {}, { actor: ana });
      await until(async () => (await mine())[0]?.online === true, "it came");
      // Jobs, always: asked once, outside a turn.
      await tool("start_job", { command: "true" }, false);
      const [asked] = await rt.query<Approval[]>("approval.pending", {}, { actor: ana });
      await rt.call("chat.approve", { approval: asked._id, answer: "always" }, { actor: ana });

      // A build: its answer says it'll be told; when it ends, it is, by the system, and it answers.
      const build = await tool<Job & { note?: string }>("start_job", {
        command: "sleep 0.3; echo built; echo warned >&2; exit 3",
        name: "build",
      });
      assertStringIncludes(build.note ?? "", "You'll be told in this chat when it ends");
      await until(async () => (await told("build")).length === 1, "it was told");
      const [notice] = await told("build");
      assertEquals([notice.from, notice.to], ["system", ["assistant"]]);
      assertStringIncludes(notice.text!, `Job "build" (${build.id}) ended after`);
      assertStringIncludes(notice.text!, "with exit code 3.");
      assertStringIncludes(notice.text!, "Its output ended with:\n```\nbuilt\n```");
      assertStringIncludes(notice.text!, "Its errors ended with:\n```\nwarned\n```");
      // It replies to the call that started the job; its turn, the agent's at home, answers it.
      assertEquals(
        notice.replyTo,
        (await records<{ _id: string; name: string }>("job"))
          .find((j) => j.name === "build")?._id,
      );
      await until(
        async () =>
          (await records<Message>("message")).some((m) =>
            m.from === "assistant" && m.replyTo === "test"
          ),
        "the agent answered",
      );

      // One it stops itself, and one it said not to be told of: neither tells it.
      const nap = await tool<Job>("start_job", { command: "sleep 30", name: "nap" });
      const quiet = await tool<Job & { note?: string }>("start_job", {
        command: "exit 0",
        name: "quiet",
        notify: false,
      });
      assertEquals(quiet.note, undefined);
      assertEquals((await tool<Job>("stop_job", { id: nap.id })).running, false);
      // A job ending after them is told, so theirs would have been by now.
      await tool("start_job", { command: "sleep 0.2", name: "after" });
      await until(async () => (await told("after")).length === 1, "the later one was told");
      assertEquals([(await told("nap")).length, (await told("quiet")).length], [0, 0]);

      // Ana stops one from her panel: it's told it was stopped.
      const server = await tool<Job>("start_job", { command: "sleep 30", name: "server" });
      const [desk] = await rt.query<Desk[]>("desk.here", { in: space }, { actor: ana });
      await rt.call("computer.work", {
        desk: desk._id,
        work: "jobs.stop",
        input: { id: server.id },
        as: "agent:assistant",
      }, { actor: ana });
      await until(async () => (await told("server")).length === 1, "the stop was told");
      assertStringIncludes(
        (await told("server"))[0].text!,
        `Job "server" (${server.id}) was stopped`,
      );

      // Stop: a job of a turn still going (waiting on Ana) stops with it, silently (cancelled,
      // nobody woken); one of a turn that's over goes on (it has its own stop), as does one kept
      // running.
      const running = crypto.randomUUID(), over = crypto.randomUUID();
      const doomed = await tool<Job>(
        "start_job",
        { command: "sleep 30", name: "doomed" },
        true,
        undefined,
        running,
      );
      const kept = await tool<Job>(
        "start_job",
        { command: "sleep 30", name: "kept" },
        true,
        undefined,
        over,
      );
      const served = await tool<Job>(
        "start_job",
        { command: "sleep 30", name: "served", keep: true },
        true,
        undefined,
        running,
      );
      await rt.call("test.over", { thread, turn: over });
      await rt.call("test.parked", { thread, turn: running });
      const stopped = await rt.call<{ runs: string[] }>("chat.stop", { thread }, { actor: ana });
      assertEquals(stopped.runs, [running]);
      const jobs = () =>
        rt.call<Job[]>("computer.work", {
          desk: desk._id,
          work: "jobs.list",
          input: {},
          as: "agent:assistant",
        }, { actor: ana });
      const runningNow = async (id: string) => (await jobs()).find((j) => j.id === id)?.running;
      await until(
        async () => await runningNow(doomed.id) === false,
        "the stopped turn's job stopped",
      );
      await new Promise((r) => setTimeout(r, 300));
      assertEquals(
        [await runningNow(kept.id), await runningNow(served.id)],
        [true, true],
        "the finished turn's job and the kept one go on",
      );
      assertEquals((await told("doomed")).length, 0, "nobody woken");
      await tool("stop_job", { id: kept.id });
      await tool("stop_job", { id: served.id });

      // The computer stops while a job runs (its jobs with it); back, the job's gone: told so.
      const long = await tool<Job>("start_job", { command: "sleep 30", name: "long" });
      // And one whose step is asked again once the computer's back (its first answer lost): the
      // computer has forgotten it by then, and it's never started again.
      const runs = join(tempDir(), "runs.txt");
      const retried = { command: `echo ran >> ${runs}; sleep 30`, name: "retried" };
      await tool<Job>("start_job", retried, true, "retried-call");
      await until(
        () => readFile(runs, "utf8").then((ran) => ran === "ran\n", () => false),
        "it ran",
      );
      await computer.stop();
      await until(async () => (await mine())[0]?.online === false, "it went");
      assertEquals((await told("long")).length, 0, "not while it's away");
      computer = await startComputer(options);
      await computer.ready;
      await until(async () => (await told("long")).length === 1, "told once it was back");
      assertStringIncludes(
        (await told("long"))[0].text!,
        `Job "long" (${long.id}) is no longer on the computer`,
      );
      await until(async () => (await told("retried")).length === 1, "the first start told");
      const again = await tool<Job & { note?: string }>("start_job", retried, true, "retried-call");
      assertStringIncludes(again.note ?? "", "You'll be told in this chat when it ends");
      await new Promise((r) => setTimeout(r, 500));
      assertEquals(await readFile(runs, "utf8"), "ran\n", "it started once");
      assertStringIncludes((await told("retried"))[0].text!, "is no longer on the computer");
      assertEquals((await told("retried")).length, 1, "told once");
      // Every job its agent was to be told of is over, with how it went.
      const outcomes = await records<{ name: string; ended?: string }>("job");
      assertEquals(Object.fromEntries(outcomes.map((j) => [j.name, j.ended])), {
        build: "failed",
        nap: "stopped",
        after: "succeeded",
        server: "stopped",
        doomed: "cancelled",
        kept: "stopped",
        long: "unknown",
        retried: "unknown",
      });
    } finally {
      await computer?.stop();
      await listener.shutdown();
      await rt.close();
    }
  },
});
