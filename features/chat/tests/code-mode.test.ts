/**
 * `run_code` in a turn (lib/run-code.ts, processors/chat.turn.ts): past the threshold, an
 * agent's JavaScript calls the tools marked `code`, each call on the record and its own entry in
 * the step, and only what the code returns comes back to the model. What isn't `code`, or would
 * wait on a person, fails there without running; a runaway ends at its limit; a stop ends it at
 * once; the server's environment turns it off. On memory and PGlite.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { type Actor, createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models, { type LlmAdapter, type LlmMessage, type LlmRequest } from "../../models/mod.ts";
import { type Approval, ask, chat, type Message, type Step, tool } from "../mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { test } from "../../../testing/mod.ts";
import process from "node:process";

const ana: Actor = { kind: "person", id: "ana" };
const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  pglite: () => postgresStore({ url: ":memory:" }),
};

/** What the agent's code is, by the last word ana says. */
const CODE: Record<string, string> = {
  chain: `const moons = await tools.list_moons({});
    const big = moons.filter((m) => m.km > 3000).slice(0, 2);
    const seen = await Promise.all(big.map((m) => tools.moon_detail({ name: m.name })));
    return seen.filter((m) => m.water).map((m) => m.name);`,
  forbidden: `const said = [];
    for (const name of ["post_note", "launch"]) {
      try { await tools[name]({}); said.push("ran " + name); } catch (e) { said.push(e.message); }
    }
    return said;`,
  loop: `for (;;) await tools.check({});`,
  stop: `for (;;) await tools.tick({});`,
  spin: `while (true) {}`,
};

for (const [store, make] of Object.entries(stores)) {
  test(`${store}: run_code chains tools, each call a step, and only its result comes back`, async () => {
    await setup(make, async (s) => {
      const thread = await s.say("chain");
      // Offered past the threshold: the always one, and the three.
      assertEquals(s.sent[0].tools?.map((t) => t.name), [
        "check",
        "search_tools",
        "call_tool",
        "run_code",
      ]);
      // It names the always-offered tool it can call too, and its time: 2 min by default.
      assertStringIncludes(s.sent[0].tools!.at(-1)!.description, "and check");
      assertStringIncludes(s.sent[0].tools!.at(-1)!.description, "At most 120 s,");
      const step = await s.step(thread);
      const [run] = step.toolCalls as Step[];
      assertEquals(run.name, "run_code");
      // Only the filtered result back to the model.
      assertEquals(run.output, JSON.stringify({ result: ["europa"] }));
      assertEquals(s.said(), `tool said: ${run.output}`);
      // Each inner call its own entry, on the record by its own id.
      assertEquals(run.calls?.map((c) => [c.id, c.name]), [
        [`${step._id}:0:1`, "list_moons"],
        [`${step._id}:0:2`, "moon_detail"],
        [`${step._id}:0:3`, "moon_detail"],
      ]);
      assertEquals(run.calls?.[1].input, { name: "io" });
      assertEquals(JSON.parse(run.calls![2].output), { name: "europa", water: true });
    });
  });

  test(`${store}: in run_code, a tool not marked code, or one that asks for a yes, fails without running`, async () => {
    await setup(make, async (s) => {
      const thread = await s.say("forbidden");
      const [run] = (await s.step(thread)).toolCalls as Step[];
      const [note, launch] = JSON.parse(run.output).result as string[];
      assertStringIncludes(note, `run_code can't call "post_note"`);
      assertStringIncludes(note, "call_tool");
      assertStringIncludes(launch, "This can't run inside run_code: it needs a yes to launch");
      assertStringIncludes(launch, "call_tool");
      // Neither ran; nobody was asked; the turn didn't wait.
      assertEquals(s.notes, []);
      assertEquals(s.fired, []);
      assertEquals(await s.pending(), []);
      assert(s.said().startsWith("tool said:"));
      // Both attempts show in the step.
      assertEquals(run.calls?.map((c) => c.name), ["post_note", "launch"]);
    });
  });

  test(`${store}: run_code's call limit stops a runaway loop`, async () => {
    await setup(make, async (s) => {
      const thread = await s.say("loop");
      const [run] = (await s.step(thread)).toolCalls as Step[];
      assertEquals(run.output, "Error: More than 50 tool calls in one run.");
      assertEquals(run.calls?.length, 50);
    });
  });

  test(`${store}: Stop during run_code ends it, and nothing more runs`, async () => {
    await setup(make, async (s) => {
      const { thread } = await s.rt.call<{ thread: string }>("chat.send", {
        text: "stop",
        in: s.space,
      }, { actor: ana });
      for (let i = 0; i < 200 && s.ticks.length < 3; i++) {
        await new Promise((r) => setTimeout(r, 10));
      }
      assert(s.ticks.length >= 3, `ticks: ${s.ticks.length}`);
      await s.rt.call("chat.stop", { thread }, { actor: ana });
      await s.rt.idle();
      const after = s.ticks.length;
      await new Promise((r) => setTimeout(r, 300));
      assertEquals(s.ticks.length, after);
      assert(after < 50, `ticks: ${after}`);
    });
  });

  test(`${store}: run_code's time is the app's codeMs, kept within 5 s and 10 min`, async () => {
    // Too short: 5 s, said and kept (a loop that never awaits, cut off there).
    await setup(make, async (s) => {
      const started = Date.now();
      const thread = await s.say("spin");
      assertStringIncludes(s.sent[0].tools!.at(-1)!.description, "At most 5 s,");
      const [run] = (await s.step(thread)).toolCalls as Step[];
      assertEquals(run.output, "Error: It ran past 5 s.");
      const took = Date.now() - started;
      assert(took >= 5000 && took < 15000, `took ${took} ms`);
    }, { codeMs: 1000 });
    // Too long: 10 min.
    await setup(make, async (s) => {
      await s.say("hi");
      assertStringIncludes(s.sent[0].tools!.at(-1)!.description, "At most 600 s,");
    }, { codeMs: 3_600_000 });
  });

  test(`${store}: PAIRZ_RUN_CODE=off takes run_code away, at the next turn, codeMs or not`, async () => {
    for (const toolSearch of [{}, { codeMs: 60_000 }]) {
      await setup(make, async (s) => {
        process.env.PAIRZ_RUN_CODE = "off";
        try {
          await s.say("chain");
          assertEquals(s.sent[0].tools?.map((t) => t.name), ["check", "search_tools", "call_tool"]);
          assertStringIncludes(s.said(), 'Unknown tool "run_code"');
          assertEquals(s.moons, 0);
        } finally {
          delete process.env.PAIRZ_RUN_CODE;
        }
      }, toolSearch);
    }
  });

  test(`${store}: toolSearch.code: false takes run_code away, codeMs or not`, async () => {
    await setup(make, async (s) => {
      await s.say("chain");
      assertEquals(s.sent[0].tools?.map((t) => t.name), ["check", "search_tools", "call_tool"]);
      assertStringIncludes(s.said(), 'Unknown tool "run_code"');
      assertEquals(s.moons, 0);
    }, { code: false, codeMs: 60_000 });
  });
}

type Setup = {
  rt: Awaited<ReturnType<typeof createRuntime>>;
  space: string;
  sent: LlmRequest[];
  notes: string[];
  fired: string[];
  ticks: number[];
  moons: number;
  say(said: string): Promise<string>;
  step(thread: string): Promise<Message>;
  said(): string;
  pending(): Promise<Approval[]>;
};

async function setup(
  make: () => Store | Promise<Store>,
  fn: (s: Setup) => Promise<void>,
  toolSearch: { code?: boolean; codeMs?: number } = {},
) {
  const sent: LlmRequest[] = [];
  const s = { sent, notes: [], fired: [], ticks: [], moons: 0 } as unknown as Setup;
  let words = "";
  const script: LlmAdapter = {
    async *generate(request) {
      sent.push(request);
      const last = request.messages.at(-1)!;
      if (last.role === "tool") {
        words = `tool said: ${text(last)}`;
        yield { type: "text", text: words };
        return;
      }
      const code = CODE[text(last).split(" ").at(-1)!];
      if (code) {
        yield {
          type: "tool_call",
          call: { id: `c${sent.length}`, name: "run_code", input: { code } },
        };
      } else yield { type: "text", text: "ok" };
    },
  };
  const moons = [
    { name: "io", km: 3643 },
    { name: "europa", km: 3122 },
    { name: "callisto", km: 4821 },
    { name: "tiny", km: 10 },
  ];
  const app = defineFeature({
    name: "app",
    resources: {
      provider: { s: { adapter: "s" } },
      chat: { toolSearch: { above: 2, ...toolSearch } },
      agents: {
        north: {
          instructions: "n",
          model: "s/north",
          default: true,
          tools: ["check", "list_moons", "moon_detail", "launch", "post_note", "tick"],
        },
      },
      tools: {
        check: tool({
          description: "Checks the weather.",
          always: true,
          code: true,
          run: () => Promise.resolve("clear"),
        }),
        list_moons: tool({
          description: "Lists the moons, with their size in km.",
          code: true,
          run: () => {
            s.moons++;
            return Promise.resolve(moons);
          },
        }),
        moon_detail: tool({
          description: "One moon's detail: whether it has water.",
          code: true,
          run: (input: { name?: string }) =>
            Promise.resolve({ name: input.name, water: input.name === "europa" }),
        }),
        launch: tool({
          description: "Launches the rocket, once Ana says yes.",
          code: true,
          run: async (_input, ctx) => {
            const said = await ask(ctx, {
              owner: "ana",
              for: "ana",
              agent: ctx.agent,
              thread: ctx.thread,
              ...(ctx.in ? { in: ctx.in } : {}),
              work: "launch",
              on: "rocket",
              detail: "the rocket",
              answers: ["once", "deny"],
              doing: "launch the rocket",
              question: "May I launch the rocket?",
            });
            if (said !== true) return said;
            s.fired.push(ctx.callId);
            return "launched";
          },
        }),
        post_note: tool({
          description: "Posts a note for the team.",
          run: (_input, ctx) => {
            s.notes.push(ctx.callId);
            return Promise.resolve("posted");
          },
        }),
        tick: tool({
          description: "Ticks, slowly.",
          code: true,
          run: async () => {
            s.ticks.push(Date.now());
            await new Promise((r) => setTimeout(r, 20));
            return "tick";
          },
        }),
      },
    },
    adapters: { llm: { s: script } },
  });
  const rt = await createRuntime({
    store: await make(),
    features: [models, chat, spaces, identity, contacts, app],
  });
  try {
    const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
    Object.assign(s, {
      rt,
      space,
      say: async (said: string) => {
        sent.length = 0;
        const { thread } = await rt.call<{ thread: string }>("chat.send", {
          text: said,
          in: space,
        }, { actor: ana });
        await rt.idle();
        return thread;
      },
      step: async (thread: string) =>
        (await rt.query<Message[]>("message.history", { thread }, { actor: ana }))
          .find((m) => (m.toolCalls as Step[] | undefined)?.length)!,
      said: () => words,
      pending: () => rt.query<Approval[]>("approval.pending", {}, { actor: ana }),
    });
    await fn(s);
  } finally {
    await rt.close();
  }
}
