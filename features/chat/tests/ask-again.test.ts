/**
 * A call that asks its person, and runs again once they answer: asking is a
 * send (`question`, or `ask` for a yes on a card), its turn waits for the
 * reply, and, resumed, runs the call again with the same input, as
 * `<callId>:again`, before its model goes on: on a yes, or any answer to a
 * plain question. On a no, or words typed to the card, it doesn't run, and
 * the agent is told so. No answer costs a model call of its own. On memory,
 * SQLite and PGlite.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Runtime,
  type Store,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { sqliteStore } from "../../../stores/sql/sqlite/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../models/mod.ts";
import {
  type Approval,
  ask,
  chat,
  type Message,
  question,
  ranAgain,
  type Step,
  tool,
} from "../mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { tempFile, test } from "../../../testing/mod.ts";

const ana: Actor = { kind: "person", id: "ana" };
const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  sqlite: () => sqliteStore({ path: tempFile(".sqlite") }),
  pglite: () => postgresStore({ url: ":memory:" }),
};

type Kit = {
  rt: Runtime;
  /** Model calls, and each tool's runs (its `callId`s). */
  calls(): number;
  runs: Record<string, string[]>;
  say(said: string): Promise<string>;
  pending(): Promise<Approval[]>;
  /** What Ana let agents do, still there to use. */
  grants(): Promise<Record<string, unknown>[]>;
  history(thread: string): Promise<Message[]>;
  /** What the agent said last, to Ana. */
  last(thread: string): Promise<string>;
};

async function kit(
  make: () => Store | Promise<Store>,
  fn: (k: Kit) => Promise<void>,
  /** Whether the launch tool's View fails, as the turn shows its result to its model. */
  failView?: () => boolean,
) {
  let calls = 0;
  const runs: Record<string, string[]> = { launch: [], check: [] };
  // "launch" and "check" call their tools; told what its tools came to, it says so.
  const script: LlmAdapter = {
    async *generate({ messages }) {
      calls++;
      const last = messages.at(-1)!;
      if (last.role === "tool") {
        const results = messages.slice(messages.findLastIndex((m) => m.role === "assistant") + 1);
        yield { type: "text", text: `tool said: ${results.map(text).join(" | ")}` };
        return;
      }
      const name = text(last).match(/(launch|check)$/)?.[1];
      // "launch twice": the same call, twice, in one step.
      if (/launch twice$/.test(text(last))) {
        for (const n of ["a", "b"]) {
          yield { type: "tool_call", call: { id: `c${calls}${n}`, name: "launch", input: {} } };
        }
      } else if (name) yield { type: "tool_call", call: { id: `c${calls}`, name, input: {} } };
      else yield { type: "text", text: "ok" };
    },
  };
  const app = defineFeature({
    name: "app",
    resources: {
      provider: { s: { adapter: "s" } },
      agents: {
        north: { instructions: "n", model: "s/north", default: true, tools: ["launch", "check"] },
      },
      tools: {
        // Needs Ana's yes, on a card.
        launch: tool({
          description: "Launches the rocket, once Ana says yes.",
          run: async (_input, ctx) => {
            runs.launch.push(ctx.callId);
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
            return said === true ? "launched" : said;
          },
        }),
        // Needs only Ana's answer.
        check: tool({
          description: "Checks with Ana.",
          run: async (_input, ctx) => {
            runs.check.push(ctx.callId);
            if (ranAgain(ctx)) return "Ana answered";
            await question(ctx, { to: "ana", text: "Which one?" });
            return "asked Ana";
          },
        }),
      },
    },
    views: {
      "tool:launch": (step: Step) => {
        if (failView?.()) throw new Error("the view failed after the tool ran");
        return step.output;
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
    const history = (thread: string) =>
      rt.query<Message[]>("message.history", { thread }, { actor: ana });
    await fn({
      rt,
      calls: () => calls,
      runs,
      say: async (said) => {
        const { thread } = await rt.call<{ thread: string }>("chat.send", {
          text: said,
          in: space,
        }, { actor: ana });
        await rt.idle();
        return thread;
      },
      pending: () => rt.query<Approval[]>("approval.pending", {}, { actor: ana }),
      grants: () => rt.query<Record<string, unknown>[]>("grant.mine", {}, { actor: ana }),
      history,
      last: async (thread) =>
        (await history(thread)).filter((m) => m.from === "north" && !m.private).at(-1)?.text ?? "",
    });
  } finally {
    await rt.close();
  }
}

for (const [store, make] of Object.entries(stores)) {
  test(`${store}: a yes runs the call again, with no model call of its own`, async () => {
    await kit(make, async (k) => {
      const thread = await k.say("launch");
      const [asked] = await k.pending();
      // Its call's own request: by its id, the step's first call (`<run>:<step>:<i>`).
      assertEquals([asked.work, asked.doing], ["launch", "launch the rocket"]);
      assert(asked.call?.endsWith(":0:0") && asked.question === `${asked.call}:question`);
      assertEquals(k.calls(), 1);
      // The question is the agent's, to Ana, and its step waits on it.
      const q = (await k.history(thread)).find((m) => m._id === asked.question)!;
      assertEquals([q.from, q.to, q.text], ["north", ["ana"], "May I launch the rocket?"]);

      await k.rt.call("chat.approve", { approval: asked._id, answer: "once" }, { actor: ana });
      await k.rt.idle();
      // Run again, once, as `<callId>:again`: the yes let it. One model call to go on.
      assertEquals(k.runs.launch, [asked.call, `${asked.call}:again`]);
      assertEquals(k.calls(), 2);
      assertEquals(await k.pending(), []);
      assertEquals(await k.last(thread), "tool said: launched");
      // The calls that asked, again, are a step of their own, after the yes.
      const again = (await k.history(thread)).find((m) =>
        (m.toolCalls as Step[] | undefined)?.some((c) => c.id === "c1:again")
      )!;
      assertEquals((again.toolCalls as Step[])[0].output, "launched");
    });
  });

  test(`${store}: two calls asking the same in one step: each yes once is its own call's`, async () => {
    await kit(make, async (k) => {
      const thread = await k.say("launch twice");
      const asked = await k.pending();
      assertEquals(asked.length, 2);
      for (const a of asked) {
        await k.rt.call("chat.approve", { approval: a._id, answer: "once" }, { actor: ana });
      }
      await k.rt.idle();
      // Each ran again on its own yes, which it used up: none is left for a later launch.
      assertEquals(
        k.runs.launch.toSorted(),
        [...asked.map((a) => a.call!), ...asked.map((a) => `${a.call}:again`)].toSorted(),
      );
      assertEquals(await k.grants(), []);
      assertEquals(await k.last(thread), "tool said: launched | launched");
      // A later launch asks again.
      await k.say("launch");
      assertEquals((await k.pending()).length, 1);
    });
  });

  test(`${store}: a yes once clicked twice is one yes`, async () => {
    await kit(make, async (k) => {
      const thread = await k.say("launch");
      const [asked] = await k.pending();
      const answered = await Promise.all(
        [1, 2].map(() =>
          k.rt.call<{ answered: boolean }>("chat.approve", {
            approval: asked._id,
            answer: "once",
          }, { actor: ana })
        ),
      );
      assertEquals(answered.map((a) => a.answered).toSorted(), [false, true]);
      await k.rt.idle();
      assertEquals(k.runs.launch, [asked.call, `${asked.call}:again`]);
      assertEquals(await k.grants(), []);
      assertEquals(await k.last(thread), "tool said: launched");
    });
  });

  test(`${store}: a turn that fails for good after its call asked leaves no card to answer`, async () => {
    let fails = 3;
    await kit(make, async (k) => {
      const thread = await k.say("launch");
      assert((await k.last(thread)).includes("failed"));
      // Its card went with it: a yes now would run nothing.
      assertEquals(await k.pending(), []);
      assertEquals(k.runs.launch.length, 1);
    }, () => fails-- > 0);
  });

  test(`${store}: a no doesn't run the call again, and the agent is told`, async () => {
    await kit(make, async (k) => {
      const thread = await k.say("launch");
      const [asked] = await k.pending();
      await k.rt.call("chat.approve", { approval: asked._id, answer: "deny" }, { actor: ana });
      await k.rt.idle();
      assertEquals(k.runs.launch.length, 1);
      assertEquals(k.calls(), 2);
      assertEquals(
        await k.last(thread),
        "tool said: No: ana said no to launch the rocket: the rocket",
      );
    });
  });

  test(`${store}: words typed to the card aren't a yes: the call doesn't run`, async () => {
    await kit(make, async (k) => {
      const thread = await k.say("launch");
      const [asked] = await k.pending();
      await k.rt.call("chat.send", {
        thread,
        to: ["north"],
        text: "not now",
        replyTo: asked.question,
      }, { actor: ana });
      await k.rt.idle();
      assertEquals(k.runs.launch.length, 1);
      assertEquals(k.calls(), 2);
      assertEquals(await k.pending(), []);
      assertStringIncludes(await k.last(thread), 'Not run: ana answered "not now"');
    });
  });

  test(`${store}: any answer to a plain question runs the call again`, async () => {
    await kit(make, async (k) => {
      const thread = await k.say("check");
      const q = (await k.history(thread)).find((m) => m.from === "north" && m.to.includes("ana"))!;
      assertEquals([q.text, k.calls()], ["Which one?", 1]);
      await k.rt.call("chat.send", { thread, to: ["north"], text: "the red one", replyTo: q._id }, {
        actor: ana,
      });
      await k.rt.idle();
      const [first] = k.runs.check;
      assertEquals(k.runs.check, [first, `${first}:again`]);
      assertEquals(q._id, `${first}:question`);
      assertEquals(k.calls(), 2);
      assertEquals(await k.last(thread), "tool said: Ana answered");
    });
  });
}
